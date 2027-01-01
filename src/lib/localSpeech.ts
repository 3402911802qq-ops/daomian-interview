/**
 * 离线实时语音识别：使用 Vosk 的小型中文流式模型，在 Web Worker / WASM 中本地运行。
 * 音频不会上传到任何服务器；首次进入视频面试时加载模型，之后复用于每一轮回答。
 */

const VOSK_SCRIPT_PATH = 'vendor/vosk.js';
// GitHub 的单文件上传/API 有限制，模型以两个分片随项目分发，在浏览器内无损拼接后交给 Vosk。
const MODEL_PARTS = ['models/model.tar.gz.part1', 'models/model.tar.gz.part2'];

let scriptPromise: Promise<void> | null = null;
let modelPromise: Promise<VoskModel> | null = null;

async function fetchModelArchive(): Promise<string> {
  const urls = MODEL_PARTS.map((part) => new URL(part, document.baseURI).href);
  const responses = await Promise.all(urls.map((url) => fetch(url)));
  if (responses.some((response) => !response.ok)) {
    const failed = responses.find((response) => !response.ok);
    throw new Error(`离线语音模型读取失败（${failed?.status ?? '网络错误'}）。`);
  }
  const chunks = await Promise.all(responses.map((response) => response.arrayBuffer()));
  const total = chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0);
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(new Uint8Array(chunk), offset);
    offset += chunk.byteLength;
  }
  const blob = new Blob([merged], { type: 'application/gzip' });
  return URL.createObjectURL(blob);
}

function loadVoskScript(): Promise<void> {
  if (typeof window !== 'undefined' && window.Vosk) return Promise.resolve();
  if (scriptPromise) return scriptPromise;
  scriptPromise = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = new URL(VOSK_SCRIPT_PATH, document.baseURI).href;
    script.async = true;
    script.onload = () => {
      if (window.Vosk) resolve();
      else {
        scriptPromise = null;
        reject(new Error('离线语音引擎已加载，但没有找到可用的识别接口。'));
      }
    };
    script.onerror = () => {
      scriptPromise = null;
      reject(new Error('语音识别引擎加载失败，请检查应用文件是否完整。'));
    };
    document.head.appendChild(script);
  });
  return scriptPromise;
}

/** 预加载离线中文语音模型。重复调用共享同一个加载 Promise。 */
export function loadLocalSpeechModel(): Promise<VoskModel> {
  if (modelPromise) return modelPromise;
  modelPromise = (async () => {
    await loadVoskScript();
    if (!window.Vosk) throw new Error('当前环境不支持本地语音识别。');
    const modelUrl = await fetchModelArchive();
    try {
      return await window.Vosk.createModel(modelUrl, -1);
    } finally {
      // 模型加载完成后数据已经复制到 Worker 的虚拟文件系统，可以释放 Blob URL。
      URL.revokeObjectURL(modelUrl);
    }
  })().catch((error) => {
    modelPromise = null;
    throw error;
  });
  return modelPromise;
}

/**
 * Vosk 的中文结果会按词用空格分隔（例如“首单 转化率 从 百分之十二”）。
 * 去掉中文及中英混排之间多余的空白，只保留英文单词之间的空格。
 */
export function cleanRecognizedText(raw: string): string {
  return raw
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/(?<=[^\x00-\x7f])\s+/g, '')
    .replace(/\s+(?=[^\x00-\x7f])/g, '');
}

export function joinTranscript(left: string, right: string): string {
  const a = left.trim();
  const b = right.trim();
  if (!a) return b;
  if (!b) return a;
  // 中文片段直接相连；英文单词之间补一个空格。
  return /[A-Za-z0-9]$/.test(a) && /^[A-Za-z0-9]/.test(b) ? `${a} ${b}` : `${a}${b}`;
}

export interface LocalSpeechUpdate {
  /** 已确认的识别结果，不含临时结果。 */
  finalText: string;
  /** 当前尚未确认的临时结果，会随着说话不断变化。 */
  partialText: string;
}

export interface LocalSpeechCallbacks {
  onUpdate: (update: LocalSpeechUpdate) => void;
  onError?: (message: string) => void;
}

/**
 * 一次“聆听回答”的流式识别会话。
 * 每一轮回答创建新实例；底层模型缓存复用；音频来自摄像头的同一个 MediaStream。
 */
export class LocalSpeechSession {
  private readonly model: VoskModel;
  private readonly audioContext: AudioContext;
  private readonly stream: MediaStream;
  private readonly callbacks: LocalSpeechCallbacks;
  private recognizer: VoskRecognizer | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private processor: ScriptProcessorNode | null = null;
  private silentGain: GainNode | null = null;
  private finals: string[] = [];
  private partial = '';
  private capturing = false;
  private disposed = false;
  private errored = false;
  private finalWaiters: (() => void)[] = [];

  constructor(
    model: VoskModel,
    audioContext: AudioContext,
    stream: MediaStream,
    callbacks: LocalSpeechCallbacks,
  ) {
    this.model = model;
    this.audioContext = audioContext;
    this.stream = stream;
    this.callbacks = callbacks;
  }

  get finalText(): string {
    return this.finals.join('');
  }

  get combinedText(): string {
    return joinTranscript(this.finalText, this.partial);
  }

  async start(): Promise<void> {
    if (this.capturing || this.disposed) return;
    if (this.audioContext.state === 'suspended') {
      await this.audioContext.resume();
    }

    const recognizer = new this.model.KaldiRecognizer(this.audioContext.sampleRate);
    this.recognizer = recognizer;
    recognizer.on('partialresult', (message) => {
      if (this.disposed) return;
      this.partial = cleanRecognizedText(message.result.partial || '');
      this.emit();
    });
    recognizer.on('result', (message) => {
      if (this.disposed) return;
      const text = cleanRecognizedText(message.result.text || '');
      this.partial = '';
      if (text) this.finals.push(text);
      this.emit();
      this.notifyFinal();
    });
    recognizer.on('error', (message) => {
      if (this.disposed) return;
      this.callbacks.onError?.(message.error || '语音识别出现错误。');
    });

    const source = this.audioContext.createMediaStreamSource(this.stream);
    // ScriptProcessorNode 虽已标记为废弃，但兼容性稳定，适合本地 Electron / 浏览器环境。
    const processor = this.audioContext.createScriptProcessor(4096, 1, 1);
    const silentGain = this.audioContext.createGain();
    silentGain.gain.value = 0;
    processor.onaudioprocess = (event) => {
      if (!this.capturing || !this.recognizer || this.disposed) return;
      try {
        this.recognizer.acceptWaveform(event.inputBuffer);
      } catch (error) {
        if (!this.errored) {
          this.errored = true;
          this.callbacks.onError?.(
            error instanceof Error ? error.message : '音频处理出现异常。',
          );
        }
      }
    };
    source.connect(processor);
    processor.connect(silentGain);
    silentGain.connect(this.audioContext.destination);

    this.source = source;
    this.processor = processor;
    this.silentGain = silentGain;
    this.capturing = true;
  }

  /** 结束本轮并取回尾部尚未确认的识别结果（用于手动发送）。 */
  async stopAndFlush(timeoutMs = 1400): Promise<string> {
    if (this.disposed) return this.finalText;
    this.disconnectCapture();
    if (!this.recognizer) return this.finalText;

    const finalBefore = this.finals.length;
    try {
      this.recognizer.retrieveFinalResult();
    } catch {
      // 识别器可能已经结束，直接返回已有结果。
    }
    await this.waitForNextFinal(finalBefore, timeoutMs);
    this.partial = '';
    this.emit();
    this.disposeRecognizer();
    return this.finalText;
  }

  /** 立即中止本轮，不等待尾部结果。保留已确认的最终文本供上层读取。 */
  abort(): void {
    if (this.disposed) return;
    this.disconnectCapture();
    this.partial = '';
    this.emit();
    this.disposeRecognizer();
  }

  private emit(): void {
    this.callbacks.onUpdate({
      finalText: this.finalText,
      partialText: this.partial,
    });
  }

  private notifyFinal(): void {
    const waiters = this.finalWaiters.splice(0);
    for (const resolve of waiters) resolve();
  }

  private waitForNextFinal(previousCount: number, timeoutMs: number): Promise<void> {
    if (this.finals.length > previousCount) return Promise.resolve();
    return new Promise<void>((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        resolve();
      };
      const timer = window.setTimeout(finish, timeoutMs);
      this.finalWaiters.push(finish);
    });
  }

  private disconnectCapture(): void {
    this.capturing = false;
    if (this.processor) {
      this.processor.onaudioprocess = null;
    }
    try {
      this.source?.disconnect();
    } catch {
      // ignore
    }
    try {
      this.processor?.disconnect();
    } catch {
      // ignore
    }
    try {
      this.silentGain?.disconnect();
    } catch {
      // ignore
    }
    this.source = null;
    this.processor = null;
    this.silentGain = null;
  }

  private disposeRecognizer(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.notifyFinal();
    try {
      this.recognizer?.remove();
    } catch {
      // ignore
    }
    this.recognizer = null;
  }
}

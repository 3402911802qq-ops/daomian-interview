/** 面试官语音播报：使用系统自带的中文语音，离线可用。 */

let voicesPromise: Promise<SpeechSynthesisVoice[]> | null = null;
let cachedVoices: SpeechSynthesisVoice[] = [];

export function isSpeechSynthesisSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

/** 等待系统语音列表就绪（Electron / Chromium 首次调用时列表可能异步返回）。 */
export function loadSystemVoices(): Promise<SpeechSynthesisVoice[]> {
  if (!isSpeechSynthesisSupported()) return Promise.resolve([]);
  if (voicesPromise) return voicesPromise;
  voicesPromise = new Promise<SpeechSynthesisVoice[]>((resolve) => {
    const synth = window.speechSynthesis;
    const existing = synth.getVoices();
    if (existing.length > 0) {
      cachedVoices = existing;
      resolve(existing);
      return;
    }
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      cachedVoices = synth.getVoices();
      resolve(cachedVoices);
    };
    synth.addEventListener('voiceschanged', finish, { once: true });
    window.setTimeout(finish, 2500);
  });
  return voicesPromise;
}

export function pickChineseVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  const chinese = voices.filter((voice) => /^zh([-_]|$)/i.test(voice.lang));
  if (chinese.length === 0) return null;
  const preferred = chinese.find((voice) => /Huihui|Xiaoxiao|Xiaoyi|Yaoyao|Tingting/i.test(voice.name));
  if (preferred) return preferred;
  return chinese.find((voice) => voice.default) ?? chinese[0];
}

function sanitizeForSpeech(text: string): string {
  return text
    .replace(/[「」『』“”"]/g, '')
    .replace(/[#*_`>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface SpeakHandlers {
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (message: string) => void;
}

/**
 * 朗读一段中文文本，返回取消函数。
 * 结束回调只会触发一次；被主动取消或新语音打断时不会错误地触发 onEnd。
 */
export function speakChinese(text: string, handlers: SpeakHandlers = {}): () => void {
  if (!isSpeechSynthesisSupported()) {
    handlers.onEnd?.();
    return () => undefined;
  }
  const content = sanitizeForSpeech(text);
  if (!content) {
    handlers.onEnd?.();
    return () => undefined;
  }

  const synth = window.speechSynthesis;
  let cancelled = false;
  let started = false;
  let finished = false;
  const finish = () => {
    if (cancelled || finished) return;
    finished = true;
    window.clearTimeout(watchdog);
    handlers.onEnd?.();
  };

  synth.cancel();
  const availableVoices = cachedVoices.length > 0 ? cachedVoices : synth.getVoices();
  const utterance = new SpeechSynthesisUtterance(content);
  utterance.lang = 'zh-CN';
  utterance.rate = 1.02;
  utterance.pitch = 1;
  utterance.volume = 1;
  const voice = pickChineseVoice(availableVoices);
  if (voice) utterance.voice = voice;

  utterance.onstart = () => {
    if (cancelled) return;
    started = true;
    handlers.onStart?.();
  };
  utterance.onend = () => finish();
  utterance.onerror = (event) => {
    if (cancelled) return;
    if (event.error !== 'canceled' && event.error !== 'interrupted') {
      handlers.onError?.(event.error || '语音播报失败');
    }
    finish();
  };

  // 系统语音偶尔不会触发 onend，使用宽裕的超时作为兜底，避免阻塞麦克风。
  const watchdog = window.setTimeout(
    () => {
      if (!cancelled && !finished) finish();
    },
    Math.max(9000, content.length * 420 + 4000),
  );
  // 如果系统由于自动播放策略迟迟没有开始朗读，不应让面试一直停在“说话中”。
  window.setTimeout(() => {
    if (!cancelled && !started) finish();
  }, 2600);

  synth.speak(utterance);

  return () => {
    cancelled = true;
    window.clearTimeout(watchdog);
    try {
      synth.cancel();
    } catch {
      // ignore
    }
  };
}

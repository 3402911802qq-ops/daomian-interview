import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type KeyboardEvent,
} from 'react';
import {
  AlertCircle,
  AudioLines,
  Brain,
  Camera,
  CameraOff,
  Clock,
  Handshake,
  Keyboard,
  LayoutGrid,
  LoaderCircle,
  MapPin,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  Store,
  TrendingUp,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  DIMENSIONS,
  LEVEL_NAMES,
  ROLES,
  ROUND_LABELS,
} from '../data/roles';
import {
  closeEarly,
  getCurrentPrompt,
  modeLabel,
  submitAnswer,
  type SubmitOptions,
} from '../engine/interview';
import { generateAiTurn, isAiConfigured } from '../engine/ai';
import {
  LocalSpeechSession,
  joinTranscript,
  loadLocalSpeechModel,
} from '../lib/localSpeech';
import {
  loadSystemVoices,
  pickChineseVoice,
  speakChinese,
} from '../lib/tts';
import { charCount } from '../lib/utils';
import type {
  ActiveInterview,
  AiSettings,
  RoleId,
} from '../types';
import { ConfirmDialog } from '../components/ConfirmDialog';
import type { ToastTone } from '../components/Toast';
import { MessageBubble } from './InterviewView';

interface VideoInterviewViewProps {
  session: ActiveInterview;
  settings: AiSettings;
  onSessionChange: (session: ActiveInterview) => void;
  onComplete: (session: ActiveInterview, options?: { skipAi?: boolean }) => Promise<void>;
  onToast: (message: string, tone?: ToastTone) => void;
  onCancelSetup: () => void;
}

const ROLE_ICONS: Record<RoleId, ComponentType<{ size?: number }>> = {
  'user-growth': TrendingUp,
  'merchant-ops': Store,
  'city-ops': MapPin,
  'product-ops': LayoutGrid,
  bd: Handshake,
};

const AUTO_SEND_SILENCE_MS = 3000;
const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

type VoiceUiState = 'idle' | 'starting' | 'listening' | 'processing' | 'error';
type InputMode = 'voice' | 'keyboard';
type TtsQueueItem = { id: string; text: string };

function formatClock(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(seconds / 60);
  return `${String(minutes).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

function mapMediaError(error: unknown): string {
  const name = error instanceof DOMException ? error.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return '摄像头或麦克风权限未开启。请允许「到面」访问设备后重试，或在 Windows 隐私设置中开放摄像头与麦克风权限。';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return '没有检测到可用的摄像头或麦克风，请连接设备后重试。';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return '摄像头或麦克风可能正被其他程序占用，请关闭占用设备的程序后重试。';
  }
  if (name === 'OverconstrainedError') {
    return '当前设备不支持所请求的音视频参数，请重试或仅使用麦克风。';
  }
  return error instanceof Error ? error.message : '无法访问摄像头与麦克风，请检查设备后重试。';
}

function mapSpeechError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error || '');
  if (/AudioContext|sampleRate|not allowed/i.test(message)) {
    return '音频采集启动失败，请重新进入或改用键盘输入。';
  }
  if (/wasm|worker|memory|fetch/i.test(message)) {
    return '离线语音模型加载或运行失败，请改用键盘输入。';
  }
  return message || '语音识别暂时不可用，请重试或改用键盘。';
}

export function VideoInterviewView({
  session,
  settings,
  onSessionChange,
  onComplete,
  onToast,
  onCancelSetup,
}: VideoInterviewViewProps) {
  const role = ROLES[session.config.role];
  const RoleIcon = ROLE_ICONS[session.config.role];
  const isFinished = session.pendingPrompt === undefined;
  const currentFocus = session.memoryProfile?.weakest
    ? DIMENSIONS[session.memoryProfile.weakest].label
    : null;
  const lastMessage = session.messages[session.messages.length - 1];

  const [ready, setReady] = useState(false);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [mediaMode, setMediaMode] = useState<'video' | 'audio' | null>(null);
  const [requesting, setRequesting] = useState(true);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [modelStatus, setModelStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [modelError, setModelError] = useState<string | null>(null);
  const [ttsChecked, setTtsChecked] = useState(false);
  const [ttsAvailable, setTtsAvailable] = useState(false);
  const [voiceName, setVoiceName] = useState('');
  const [speakerEnabled, setSpeakerEnabled] = useState(true);
  const [cameraOn, setCameraOn] = useState(true);
  const [micMuted, setMicMuted] = useState(false);
  const [inputMode, setInputMode] = useState<InputMode>('voice');
  const [voiceState, setVoiceState] = useState<VoiceUiState>('idle');
  const [voiceFinal, setVoiceFinal] = useState('');
  const [voicePartial, setVoicePartial] = useState('');
  const [speechNotice, setSpeechNotice] = useState<string | null>(null);
  const [keyboardDraft, setKeyboardDraft] = useState('');
  const [ttsSpeaking, setTtsSpeaking] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [pendingAnswer, setPendingAnswer] = useState<string | null>(null);
  const [showEndConfirm, setShowEndConfirm] = useState(false);
  const [now, setNow] = useState(Date.now());

  const videoRef = useRef<HTMLVideoElement>(null);
  const chatRef = useRef<HTMLDivElement>(null);
  const mountedRef = useRef(false);
  const mediaRequestIdRef = useRef(0);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const modelRef = useRef<VoskModel | null>(null);
  const modelStatusRef = useRef(modelStatus);
  const speechSessionRef = useRef<LocalSpeechSession | null>(null);
  const listenRunRef = useRef(0);
  const baseFinalRef = useRef('');
  const finalRef = useRef('');
  const partialRef = useRef('');
  const keyboardDraftRef = useRef('');
  const inputModeRef = useRef<InputMode>('voice');
  const readyRef = useRef(false);
  const thinkingRef = useRef(false);
  const lastVoiceActivityRef = useRef(0);
  const autoSendTimerRef = useRef<number | undefined>(undefined);
  const submittingRef = useRef(false);
  const aiFailedRef = useRef(false);

  const ttsQueueRef = useRef<TtsQueueItem[]>([]);
  const spokenIdsRef = useRef<Set<string>>(new Set());
  const speechRunRef = useRef(0);
  const ttsCancelRef = useRef<(() => void) | null>(null);
  const ttsAbortRef = useRef<(() => void) | null>(null);
  const ttsBusyRef = useRef(false);

  const clearAutoTimer = useCallback(() => {
    if (autoSendTimerRef.current !== undefined) {
      window.clearTimeout(autoSendTimerRef.current);
      autoSendTimerRef.current = undefined;
    }
  }, []);

  useEffect(() => {
    inputModeRef.current = inputMode;
  }, [inputMode]);

  useEffect(() => {
    readyRef.current = ready;
  }, [ready]);

  useEffect(() => {
    thinkingRef.current = thinking;
  }, [thinking]);

  useEffect(() => {
    modelStatusRef.current = modelStatus;
  }, [modelStatus]);

  // ---------------------------------------------------------------------------
  // 摄像头 / 麦克风 / 离线语音模型 / 系统中文语音：只在进入视频面试时占用资源
  // ---------------------------------------------------------------------------

  const acquireMedia = useCallback(async (withVideo: boolean) => {
    const requestId = ++mediaRequestIdRef.current;
    setRequesting(true);
    setMediaError(null);
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('当前环境不支持摄像头与麦克风访问，请使用键盘输入。');
      }
      const nextStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
        video: withVideo
          ? {
              width: { ideal: 1280 },
              height: { ideal: 720 },
              frameRate: { ideal: 30 },
              facingMode: 'user',
            }
          : false,
      });
      if (!mountedRef.current || requestId !== mediaRequestIdRef.current) {
        nextStream.getTracks().forEach((track) => track.stop());
        return;
      }

      const previousStream = mediaStreamRef.current;
      mediaStreamRef.current = nextStream;
      if (previousStream) previousStream.getTracks().forEach((track) => track.stop());
      setStream(nextStream);
      setMediaMode(withVideo ? 'video' : 'audio');
      setCameraOn(withVideo);

      const previousContext = audioContextRef.current;
      if (previousContext) {
        try {
          await previousContext.close();
        } catch {
          // ignore
        }
      }
      if (!mountedRef.current || requestId !== mediaRequestIdRef.current) return;
      audioContextRef.current = new AudioContext();
    } catch (error) {
      if (mountedRef.current && requestId === mediaRequestIdRef.current) {
        setMediaError(mapMediaError(error));
      }
    } finally {
      if (mountedRef.current && requestId === mediaRequestIdRef.current) {
        setRequesting(false);
      }
    }
  }, []);

  const retryModel = useCallback(async () => {
    if (!mountedRef.current) return;
    setModelStatus('loading');
    setModelError(null);
    try {
      const model = await loadLocalSpeechModel();
      if (!mountedRef.current) return;
      modelRef.current = model;
      setModelStatus('ready');
    } catch (error) {
      if (!mountedRef.current) return;
      setModelStatus('error');
      setModelError(error instanceof Error ? error.message : '离线语音模型加载失败。');
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    void acquireMedia(true);

    void loadLocalSpeechModel()
      .then((model) => {
        if (!mountedRef.current) return;
        modelRef.current = model;
        setModelStatus('ready');
      })
      .catch((error) => {
        if (!mountedRef.current) return;
        setModelStatus('error');
        setModelError(error instanceof Error ? error.message : '离线语音模型加载失败。');
      });

    void loadSystemVoices()
      .then((voices) => {
        if (!mountedRef.current) return;
        const voice = pickChineseVoice(voices);
        setTtsAvailable(Boolean(voice));
        setVoiceName(voice?.name ?? '');
        if (!voice) setSpeakerEnabled(false);
      })
      .catch(() => {
        if (!mountedRef.current) return;
        setTtsAvailable(false);
        setSpeakerEnabled(false);
      })
      .finally(() => {
        if (mountedRef.current) setTtsChecked(true);
      });

    return () => {
      mountedRef.current = false;
      mediaRequestIdRef.current += 1;
      clearAutoTimer();
      speechRunRef.current += 1;
      const cancel = ttsCancelRef.current;
      ttsCancelRef.current = null;
      cancel?.();
      const abortSpeech = ttsAbortRef.current;
      ttsAbortRef.current = null;
      abortSpeech?.();
      ttsQueueRef.current = [];
      ttsBusyRef.current = false;
      try {
        window.speechSynthesis?.cancel();
      } catch {
        // ignore
      }
      listenRunRef.current += 1;
      const activeSpeech = speechSessionRef.current;
      speechSessionRef.current = null;
      activeSpeech?.abort();
      const context = audioContextRef.current;
      audioContextRef.current = null;
      if (context) {
        try {
          void context.close();
        } catch {
          // ignore
        }
      }
      const media = mediaStreamRef.current;
      mediaStreamRef.current = null;
      media?.getTracks().forEach((track) => track.stop());
    };
  }, [acquireMedia, clearAutoTimer]);

  useEffect(() => {
    const video = videoRef.current;
    stream?.getVideoTracks().forEach((track) => {
      track.enabled = cameraOn;
    });
    if (!video) return;
    if (stream && cameraOn && mediaMode === 'video') {
      if (video.srcObject !== stream) video.srcObject = stream;
      void video.play().catch(() => undefined);
    } else {
      video.srcObject = null;
    }
  }, [stream, cameraOn, mediaMode]);

  useEffect(() => {
    stream?.getAudioTracks().forEach((track) => {
      track.enabled = !micMuted;
    });
  }, [stream, micMuted]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const element = chatRef.current;
    if (!element) return;
    element.scrollTo({ top: element.scrollHeight, behavior: 'smooth' });
  }, [session.messages.length, pendingAnswer, thinking, ttsSpeaking, ready]);

  // ---------------------------------------------------------------------------
  // 面试官语音播报（每道新题自动朗读；排队顺序：记忆提示 → 当前问题）
  // ---------------------------------------------------------------------------

  const cancelSpeech = useCallback(() => {
    speechRunRef.current += 1;
    ttsQueueRef.current = [];
    const cancel = ttsCancelRef.current;
    ttsCancelRef.current = null;
    cancel?.();
    const abort = ttsAbortRef.current;
    ttsAbortRef.current = null;
    abort?.();
    ttsBusyRef.current = false;
    setTtsSpeaking(false);
    try {
      window.speechSynthesis?.cancel();
    } catch {
      // ignore
    }
  }, []);

  const runSpeechQueue = useCallback(async () => {
    if (ttsBusyRef.current) return;
    ttsBusyRef.current = true;
    setTtsSpeaking(true);
    const runId = ++speechRunRef.current;
    while (speechRunRef.current === runId) {
      const item = ttsQueueRef.current.shift();
      if (!item) break;
      await new Promise<void>((resolve) => {
        let settled = false;
        const done = () => {
          if (settled) return;
          settled = true;
          if (ttsAbortRef.current === done) ttsAbortRef.current = null;
          resolve();
        };
        ttsAbortRef.current = done;
        ttsCancelRef.current = speakChinese(item.text, { onEnd: done });
      });
    }
    if (speechRunRef.current === runId) {
      ttsBusyRef.current = false;
      ttsCancelRef.current = null;
      ttsAbortRef.current = null;
      setTtsSpeaking(false);
    }
  }, []);

  useEffect(() => {
    if (!ready) return;
    const speakable = session.messages.filter(
      (message) => message.kind === 'memory' || message.kind === 'question',
    );
    const fresh = speakable.filter((message) => !spokenIdsRef.current.has(message.id));
    if (fresh.length === 0) return;
    for (const message of fresh) spokenIdsRef.current.add(message.id);
    if (fresh.some((message) => message.kind === 'question')) {
      setVoiceState((state) => (state === 'error' ? 'idle' : state));
      setSpeechNotice(null);
    }
    if (!speakerEnabled || !ttsAvailable) return;
    for (const message of fresh) {
      ttsQueueRef.current.push({ id: message.id, text: message.content });
    }
    void runSpeechQueue();
  }, [ready, session.messages, speakerEnabled, ttsAvailable, runSpeechQueue]);

  // ---------------------------------------------------------------------------
  // 离线流式语音识别：每轮回答一个会话；面试官说话时麦克风不启动，避免回声被识别
  // ---------------------------------------------------------------------------

  const startListening = useCallback(async () => {
    if (speechSessionRef.current) return;
    const model = modelRef.current;
    const audioContext = audioContextRef.current;
    const media = mediaStreamRef.current;
    if (!model || !audioContext || !media) return;

    const runId = ++listenRunRef.current;
    setSpeechNotice(null);
    setVoiceState('starting');
    const speech = new LocalSpeechSession(model, audioContext, media, {
      onUpdate: ({ finalText: segmentFinal, partialText }) => {
        if (listenRunRef.current !== runId) return;
        const fullFinal = joinTranscript(baseFinalRef.current, segmentFinal);
        finalRef.current = fullFinal;
        partialRef.current = partialText;
        if (partialText || segmentFinal) lastVoiceActivityRef.current = Date.now();
        setVoiceFinal(fullFinal);
        setVoicePartial(partialText);
      },
      onError: (message) => {
        if (listenRunRef.current !== runId) return;
        setSpeechNotice(message);
      },
    });
    speechSessionRef.current = speech;
    try {
      await speech.start();
      if (listenRunRef.current !== runId) {
        speech.abort();
        if (speechSessionRef.current === speech) speechSessionRef.current = null;
        return;
      }
      setVoiceState('listening');
    } catch (error) {
      if (listenRunRef.current !== runId) {
        speech.abort();
        return;
      }
      if (speechSessionRef.current === speech) speechSessionRef.current = null;
      setVoiceState('error');
      setSpeechNotice(mapSpeechError(error));
    }
  }, []);

  useEffect(() => {
    const shouldListen =
      ready &&
      !thinking &&
      !isFinished &&
      inputMode === 'voice' &&
      !micMuted &&
      modelStatus === 'ready' &&
      !ttsSpeaking &&
      !ttsBusyRef.current &&
      !submittingRef.current;

    if (!shouldListen) {
      if (speechSessionRef.current) {
        const active = speechSessionRef.current;
        speechSessionRef.current = null;
        listenRunRef.current += 1;
        active.abort();
        setVoiceState('idle');
      }
      return;
    }
    if (
      speechSessionRef.current ||
      voiceState === 'starting' ||
      voiceState === 'listening' ||
      voiceState === 'error' ||
      voiceState === 'processing'
    ) {
      return;
    }
    void startListening();
  }, [
    ready,
    thinking,
    isFinished,
    inputMode,
    micMuted,
    modelStatus,
    ttsSpeaking,
    voiceState,
    startListening,
  ]);

  const handleToggleSpeaker = () => {
    if (!ttsAvailable) return;
    if (speakerEnabled) {
      setSpeakerEnabled(false);
      cancelSpeech();
    } else {
      setSpeakerEnabled(true);
      onToast('面试官语音已开启，下一题会用语音提问。', 'info');
    }
  };

  const handleToggleCamera = () => {
    if (mediaMode !== 'video' || !stream) return;
    setCameraOn((value) => !value);
  };

  const handleToggleMic = () => {
    if (!ready || thinking || inputMode !== 'voice') return;
    if (micMuted) {
      setVoiceState('idle');
      setMicMuted(false);
      return;
    }
    clearAutoTimer();
    const active = speechSessionRef.current;
    if (active) {
      const combined = joinTranscript(baseFinalRef.current, active.combinedText);
      speechSessionRef.current = null;
      listenRunRef.current += 1;
      active.abort();
      baseFinalRef.current = combined;
      finalRef.current = combined;
      partialRef.current = '';
      setVoiceFinal(combined);
      setVoicePartial('');
    }
    setVoiceState('idle');
    setMicMuted(true);
  };

  const handleUseKeyboard = () => {
    if (inputMode === 'keyboard' || thinking) return;
    clearAutoTimer();
    const active = speechSessionRef.current;
    let combined: string;
    if (active) {
      combined = joinTranscript(baseFinalRef.current, active.combinedText);
      speechSessionRef.current = null;
      listenRunRef.current += 1;
      active.abort();
    } else {
      combined = joinTranscript(finalRef.current, partialRef.current);
    }
    keyboardDraftRef.current = combined;
    setKeyboardDraft(combined);
    baseFinalRef.current = '';
    finalRef.current = '';
    partialRef.current = '';
    setVoiceFinal('');
    setVoicePartial('');
    setVoiceState('idle');
    setSpeechNotice(null);
    setInputMode('keyboard');
  };

  const handleUseVoice = () => {
    if (inputMode === 'voice' || thinking || modelStatus !== 'ready') return;
    const draft = keyboardDraftRef.current;
    baseFinalRef.current = draft;
    finalRef.current = draft;
    partialRef.current = '';
    lastVoiceActivityRef.current = 0;
    setVoiceFinal(draft);
    setVoicePartial('');
    keyboardDraftRef.current = '';
    setKeyboardDraft('');
    setSpeechNotice(null);
    setVoiceState('idle');
    setMicMuted(false);
    setInputMode('voice');
  };

  // ---------------------------------------------------------------------------
  // 回答提交：与文字面试共用同一套评分 / AI / 归档状态机
  // ---------------------------------------------------------------------------

  const handleSend = useCallback(
    async (source: 'manual' | 'auto' = 'manual') => {
      if (submittingRef.current || thinkingRef.current || !readyRef.current) return;
      submittingRef.current = true;
      clearAutoTimer();
      let text = '';
      let submitted = false;
      try {
        if (inputModeRef.current === 'keyboard') {
          if (source === 'auto') return;
          text = keyboardDraftRef.current.trim();
          if (!text) {
            onToast('还没有输入回答。', 'info');
            return;
          }
        } else {
          const active = speechSessionRef.current;
          if (active) {
            const base = baseFinalRef.current;
            speechSessionRef.current = null;
            listenRunRef.current += 1;
            setVoiceState('processing');
            const segmentFinal = await active.stopAndFlush();
            const full = joinTranscript(base, segmentFinal);
            baseFinalRef.current = full;
            finalRef.current = full;
            partialRef.current = '';
            setVoiceFinal(full);
            setVoicePartial('');
            text = full.trim();
          } else {
            text = joinTranscript(finalRef.current, partialRef.current).trim();
          }
          if (!text) {
            setVoiceState('idle');
            onToast('还没有识别到语音，请开始说话，或切换到键盘输入。', 'info');
            return;
          }
        }

        // 先把回答作为候选人的消息气泡展示出来，清空实时转写区；如果提交失败再恢复文本。
        setVoiceFinal('');
        setVoicePartial('');
        partialRef.current = '';
        setKeyboardDraft('');
        keyboardDraftRef.current = '';
        setPendingAnswer(text);
        setThinking(true);
        thinkingRef.current = true;

        const prompt = getCurrentPrompt(session);
        const mainQuestion = session.plan[prompt.roundIndex];
        const options: SubmitOptions = {};
        let usedAi = false;

        if (session.config.mode === 'ai' && isAiConfigured(settings)) {
          try {
            const aiResult = await generateAiTurn(settings, {
              config: session.config,
              prompt: {
                kind: prompt.kind,
                roundIndex: prompt.roundIndex,
                prompt: prompt.prompt,
                focus: prompt.focus,
                tags: prompt.tags,
                hasFollowUp: prompt.kind === 'main' && Boolean(mainQuestion.followUp),
                title: prompt.title,
              },
              answer: text,
              mainPrompt: mainQuestion.prompt,
              memory: session.memoryProfile,
              historyBrief: session.answers.map((item) => ({
                question: item.prompt,
                answer: item.answer,
              })),
            });
            options.evaluation = aiResult.evaluation;
            options.reaction = aiResult.reaction;
            if (aiResult.probe) options.nextQuestionPrompt = aiResult.probe;
            usedAi = true;
          } catch (error) {
            aiFailedRef.current = true;
            const detail = error instanceof Error ? error.message : '未知错误';
            onToast(`AI 响应异常，已自动切换本地评估继续：${detail}`, 'warning');
          }
        }

        if (!usedAi) await delay(450);
        const result = submitAnswer(session, text, options);
        submitted = true;
        setPendingAnswer(null);

        baseFinalRef.current = '';
        finalRef.current = '';
        partialRef.current = '';
        lastVoiceActivityRef.current = 0;
        setVoiceFinal('');
        setVoicePartial('');
        keyboardDraftRef.current = '';
        setKeyboardDraft('');
        setVoiceState('idle');
        setSpeechNotice(null);

        onSessionChange(result.session);
        if (result.finished) {
          await delay(650);
          await onComplete(result.session, { skipAi: aiFailedRef.current });
        }
      } catch (error) {
        setPendingAnswer(null);
        if (!submitted) {
          if (inputModeRef.current === 'keyboard') {
            keyboardDraftRef.current = text;
            setKeyboardDraft(text);
          } else {
            baseFinalRef.current = text;
            finalRef.current = text;
            partialRef.current = '';
            setVoiceFinal(text);
            setVoicePartial('');
          }
        }
        onToast(error instanceof Error ? error.message : '提交回答时出现问题，请重试。', 'error');
      } finally {
        submittingRef.current = false;
        thinkingRef.current = false;
        setThinking(false);
        if (!submitted && inputModeRef.current === 'voice' && modelStatusRef.current === 'ready') {
          setVoiceState('idle');
        }
      }
    },
    [session, settings, onSessionChange, onComplete, onToast, clearAutoTimer],
  );

  const handleSendRef = useRef(handleSend);
  useEffect(() => {
    handleSendRef.current = handleSend;
  }, [handleSend]);

  // 当本轮语音已经形成完整结果、且停顿超过 3 秒时自动发送。
  useEffect(() => {
    clearAutoTimer();
    if (
      !ready ||
      inputMode !== 'voice' ||
      micMuted ||
      voiceState !== 'listening' ||
      ttsSpeaking ||
      thinking ||
      voicePartial.trim().length > 0 ||
      charCount(voiceFinal) < 6
    ) {
      return;
    }
    if (Date.now() - lastVoiceActivityRef.current > AUTO_SEND_SILENCE_MS + 700) return;
    autoSendTimerRef.current = window.setTimeout(() => {
      autoSendTimerRef.current = undefined;
      void handleSendRef.current('auto');
    }, AUTO_SEND_SILENCE_MS);
    return clearAutoTimer;
  }, [voiceFinal, voicePartial, voiceState, ready, inputMode, micMuted, ttsSpeaking, thinking, clearAutoTimer]);

  // ---------------------------------------------------------------------------
  // 进入面试间 / 结束面试
  // ---------------------------------------------------------------------------

  const handleEnterRoom = () => {
    if (!stream || modelStatus === 'loading' || !ttsChecked) return;
    const useKeyboardFirst = modelStatus === 'error';
    if (useKeyboardFirst) {
      inputModeRef.current = 'keyboard';
      setInputMode('keyboard');
      setMicMuted(true);
    } else {
      inputModeRef.current = 'voice';
      setInputMode('voice');
      setMicMuted(false);
    }
    setVoiceState('idle');
    setVoiceFinal('');
    setVoicePartial('');
    baseFinalRef.current = '';
    finalRef.current = '';
    partialRef.current = '';
    readyRef.current = true;
    setReady(true);
    onSessionChange({ ...session, startedAt: Date.now() });
  };

  const handleRequestEnd = () => {
    if (!ready) {
      onCancelSetup();
      return;
    }
    if (thinking || submittingRef.current) return;
    if (session.answers.length === 0) {
      onToast('至少完成一轮回答后再结束面试，这样报告才有依据。', 'info');
      return;
    }
    setShowEndConfirm(true);
  };

  const handleConfirmEnd = async () => {
    setShowEndConfirm(false);
    if (thinking || submittingRef.current) return;
    clearAutoTimer();
    cancelSpeech();
    const active = speechSessionRef.current;
    if (active) {
      speechSessionRef.current = null;
      listenRunRef.current += 1;
      active.abort();
    }
    const closed = closeEarly(session);
    submittingRef.current = true;
    thinkingRef.current = true;
    setThinking(true);
    setPendingAnswer(null);
    setVoiceState('idle');
    onSessionChange(closed);
    try {
      await delay(300);
      await onComplete(closed, { skipAi: aiFailedRef.current });
    } catch (error) {
      onToast(error instanceof Error ? error.message : '结束面试时出现问题。', 'error');
    } finally {
      submittingRef.current = false;
      thinkingRef.current = false;
      setThinking(false);
    }
  };

  const handleKeyboardKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      if (event.nativeEvent.isComposing) return;
      event.preventDefault();
      void handleSend('manual');
    }
  };

  // ---------------------------------------------------------------------------
  // UI 派生数据
  // ---------------------------------------------------------------------------

  const latestQuestion = useMemo(() => {
    for (let i = session.messages.length - 1; i >= 0; i -= 1) {
      if (session.messages[i].kind === 'question') return session.messages[i].content;
    }
    return '';
  }, [session.messages]);

  const elapsedSeconds = Math.max(0, (now - session.startedAt) / 1000);
  const progressWidth = useMemo(() => {
    if (isFinished) return 100;
    const value =
      ((session.roundIndex + (session.awaitingFollowUp ? 0.55 : 0.35)) / session.plan.length) * 100;
    return Math.min(96, Math.max(6, value));
  }, [isFinished, session.awaitingFollowUp, session.plan.length, session.roundIndex]);

  const combinedVoice = joinTranscript(voiceFinal, voicePartial);
  const canSend =
    ready &&
    !thinking &&
    voiceState !== 'processing' &&
    (inputMode === 'keyboard' ? keyboardDraft.trim().length > 0 : combinedVoice.trim().length > 0);

  let voiceStatus = '准备开始聆听…';
  let voiceTone = 'idle';
  if (!ready) {
    voiceStatus = '等待开始面试';
  } else if (thinking) {
    voiceStatus = isFinished ? '正在整理评估并归档…' : '面试官正在思考你的回答…';
    voiceTone = 'thinking';
  } else if (ttsSpeaking) {
    voiceStatus = '面试官正在说话…';
    voiceTone = 'speaking';
  } else if (inputMode === 'keyboard') {
    voiceStatus = '键盘输入模式';
    voiceTone = 'idle';
  } else if (micMuted) {
    voiceStatus = '语音已暂停，可继续说话或发送已有内容';
    voiceTone = 'paused';
  } else if (modelStatus === 'error') {
    voiceStatus = '语音模型暂不可用，请使用键盘输入';
    voiceTone = 'error';
  } else if (voiceState === 'starting') {
    voiceStatus = '正在打开麦克风…';
    voiceTone = 'starting';
  } else if (voiceState === 'processing') {
    voiceStatus = '正在整理最后一句…';
    voiceTone = 'thinking';
  } else if (voiceState === 'error') {
    voiceStatus = '语音识别暂时不可用，可重试或改用键盘';
    voiceTone = 'error';
  } else if (voiceState === 'listening') {
    voiceStatus = voicePartial
      ? '正在识别你的语音…'
      : combinedVoice.trim()
        ? '已识别到回答，继续说话或停顿等待发送'
        : '正在聆听你的回答…';
    voiceTone = 'listening';
  }

  let voicePlaceholder = '请直接用语音回答，说完停顿约 3 秒会自动发送，也可以点击发送。';
  if (!ready) voicePlaceholder = '开始面试后，你的语音会实时转成文字。';
  else if (thinking) {
    voicePlaceholder = isFinished ? '正在整理评估并归档…' : '面试官正在思考，请稍候…';
  }
  else if (ttsSpeaking) voicePlaceholder = '面试官正在提问，请稍候…';
  else if (micMuted) voicePlaceholder = '语音已暂停。点击「继续语音」接着说，或直接发送已有内容。';
  else if (modelStatus === 'error') voicePlaceholder = '离线语音模型加载失败，请切换到键盘输入。';
  else if (voiceState === 'starting') voicePlaceholder = '正在打开麦克风…';
  else if (voiceState === 'processing') voicePlaceholder = '正在整理最后一句…';
  else if (voiceState === 'error') voicePlaceholder = '语音识别遇到问题，可点击「重试语音」或改用键盘。';
  else if (voiceState === 'listening' && !combinedVoice && !ttsSpeaking) {
    voicePlaceholder = '请直接用语音回答，说完停顿约 3 秒会自动发送，也可以点击发送。';
  }

  const interviewerStatus = !ready
    ? '等待开始'
    : thinking
      ? isFinished
        ? '正在整理评估'
        : '正在思考'
      : ttsSpeaking
        ? '正在提问'
        : voiceState === 'listening'
          ? '正在听你说'
          : inputMode === 'keyboard'
            ? '等待你的回答'
            : '在线';

  const gateCanStart = Boolean(stream) && modelStatus !== 'loading' && ttsChecked;
  const gateStatusText = !stream
    ? requesting
      ? '正在检测设备…'
      : '设备未连接'
    : mediaError
      ? '设备需要处理'
      : '准备好了，就开始视频面试';

  return (
    <main className="interview-page video-interview-page">
      <section className="interview-shell video-shell" aria-label="视频面试对话">
        <header className="interview-top">
          <div className="interview-identity">
            <span className="interview-role-icon">
              <RoleIcon size={20} />
            </span>
            <div>
              <span className="kicker">{role.english} INTERVIEW · VIDEO</span>
              <h1>
                {role.name}
                <small>
                  {LEVEL_NAMES[session.config.level]} · {ROUND_LABELS[session.config.rounds]} · 视频面试
                </small>
              </h1>
            </div>
          </div>
          <div className="interview-top-actions">
            <span className={`engine-badge ${session.config.mode === 'ai' ? 'is-ai' : ''}`}>
              {session.config.mode === 'ai' ? <Sparkles size={13} /> : null}
              {modeLabel(session.config.mode)}
            </span>
            <button
              type="button"
              className="end-button"
              onClick={handleRequestEnd}
              disabled={thinking || (ready && voiceState === 'processing')}
            >
              <X size={15} aria-hidden="true" />
              结束面试
            </button>
          </div>
        </header>

        <div className="progress-strip">
          <div className="progress-info">
            <span className="progress-label">面试进度</span>
            <strong>
              第 {session.roundIndex + 1} / {session.plan.length} 轮
            </strong>
            {session.awaitingFollowUp && !isFinished && <span className="followup-tag">追问中</span>}
            {currentFocus && (
              <span className="memory-chip" title="面试官已读取长期记忆，本场会重点回访这个短板">
                <Brain size={12} aria-hidden="true" />
                记忆回访 · {currentFocus}
              </span>
            )}
          </div>
          <div className="progress-track" aria-hidden="true">
            <div className="progress-fill" style={{ width: `${progressWidth}%` }} />
          </div>
          <span className="elapsed">
            <Clock size={14} aria-hidden="true" />
            {ready ? formatClock(elapsedSeconds) : '--:--'}
          </span>
        </div>

        <div className="video-room">
          <aside className={`video-stage ${ready ? 'is-ready' : 'is-preflight'}`}>
            <video ref={videoRef} className="self-video" autoPlay playsInline muted />
            {(!cameraOn || mediaMode !== 'video') && (
              <div className="video-off">
                <span className="video-off-avatar">你</span>
                {ready && <p>摄像头已关闭</p>}
              </div>
            )}

            <div className="stage-topline">
              <span className="video-live-badge">
                <i className="live-dot" />
                {ready ? 'LIVE · 视频面试' : '设备检查'}
              </span>
              <span className="local-ai-badge">
                <ShieldCheck size={13} aria-hidden="true" />
                本地处理
              </span>
            </div>

            {ready && (
              <>
                <div className="self-tag">你</div>
                <div className="interviewer-tile">
                  <div
                    className={`interviewer-orb ${ttsSpeaking ? 'is-speaking' : ''} ${
                      thinking ? 'is-thinking' : ''
                    }`}
                  >
                    <span>面</span>
                  </div>
                  <div className="interviewer-tile-copy">
                    <span>到面面试官</span>
                    <strong>{interviewerStatus}</strong>
                  </div>
                  {(ttsSpeaking || thinking) && (
                    <span className="voice-wave" aria-hidden="true">
                      <i />
                      <i />
                      <i />
                      <i />
                      <i />
                    </span>
                  )}
                </div>

                {latestQuestion && (
                  <div className={`video-subtitle ${ttsSpeaking ? 'is-speaking' : ''}`}>
                    <span>{ttsSpeaking ? '面试官正在提问' : '当前问题'}</span>
                    <p>{latestQuestion}</p>
                  </div>
                )}

                <div className="call-controls" aria-label="视频面试控制">
                  <button
                    type="button"
                    className={`call-control ${!cameraOn ? 'is-off' : ''}`}
                    onClick={handleToggleCamera}
                    disabled={mediaMode !== 'video'}
                    aria-label={cameraOn ? '关闭摄像头' : '打开摄像头'}
                    title={cameraOn ? '关闭摄像头' : '打开摄像头'}
                  >
                    {cameraOn ? <Video size={18} /> : <VideoOff size={18} />}
                    <span>{cameraOn ? '摄像头' : '已关闭'}</span>
                  </button>
                  <button
                    type="button"
                    className={`call-control ${micMuted ? 'is-off' : ''}`}
                    onClick={handleToggleMic}
                    disabled={thinking || isFinished || inputMode !== 'voice'}
                    aria-label={micMuted ? '继续语音回答' : '暂停语音回答'}
                    title={micMuted ? '继续语音回答' : '暂停语音回答'}
                  >
                    {micMuted ? <MicOff size={18} /> : <Mic size={18} />}
                    <span>{micMuted ? '继续语音' : '暂停语音'}</span>
                  </button>
                  <button
                    type="button"
                    className={`call-control ${!speakerEnabled ? 'is-off' : ''}`}
                    onClick={handleToggleSpeaker}
                    disabled={!ttsAvailable}
                    aria-label={speakerEnabled ? '关闭面试官语音' : '开启面试官语音'}
                    title={speakerEnabled ? '关闭面试官语音' : '开启面试官语音'}
                  >
                    {speakerEnabled ? <Volume2 size={18} /> : <VolumeX size={18} />}
                    <span>面试官语音</span>
                  </button>
                </div>
              </>
            )}

            {!ready && (
              <div className="video-gate">
                <div className="video-gate-card">
                  <span className="kicker">VIDEO INTERVIEW · 设备检查</span>
                  <h2>{gateStatusText}</h2>
                  {mediaError ? (
                    <p className="video-gate-error">
                      <AlertCircle size={16} aria-hidden="true" />
                      {mediaError}
                    </p>
                  ) : (
                    <p className="video-gate-lead">
                      面试官会用中文语音提问，你的回答会实时转成文字。请确认画面与麦克风正常，再开始面试。
                    </p>
                  )}

                  <div className="device-status-list">
                    <span
                      className={`device-chip ${
                        mediaMode === 'video' && stream ? 'ok' : mediaError ? 'error' : 'loading'
                      }`}
                    >
                      {requesting ? <LoaderCircle size={15} className="spin" /> : <Camera size={15} />}
                      摄像头
                      <b>
                        {mediaMode === 'video' && stream
                          ? '已连接'
                          : mediaMode === 'audio' && stream
                            ? '仅用麦克风'
                            : requesting
                              ? '检测中'
                              : '未连接'}
                      </b>
                    </span>
                    <span
                      className={`device-chip ${stream ? 'ok' : mediaError ? 'error' : 'loading'}`}
                    >
                      {requesting ? <LoaderCircle size={15} className="spin" /> : <Mic size={15} />}
                      麦克风
                      <b>{stream ? '已连接' : requesting ? '检测中' : '未连接'}</b>
                    </span>
                    <span
                      className={`device-chip ${
                        modelStatus === 'ready' ? 'ok' : modelStatus === 'error' ? 'error' : 'loading'
                      }`}
                    >
                      {modelStatus === 'loading' ? (
                        <LoaderCircle size={15} className="spin" />
                      ) : (
                        <AudioLines size={15} />
                      )}
                      离线语音模型
                      <b>
                        {modelStatus === 'ready'
                          ? '已就绪'
                          : modelStatus === 'loading'
                            ? '加载中'
                            : '加载失败'}
                      </b>
                    </span>
                    <span
                      className={`device-chip ${
                        !ttsChecked ? 'loading' : ttsAvailable ? 'ok' : 'error'
                      }`}
                    >
                      {!ttsChecked ? <LoaderCircle size={15} className="spin" /> : <Volume2 size={15} />}
                      中文语音
                      <b>{!ttsChecked ? '检测中' : ttsAvailable ? '已就绪' : '不可用'}</b>
                    </span>
                  </div>

                  {modelStatus === 'error' && (
                    <p className="video-gate-error soft">
                      <AlertCircle size={16} aria-hidden="true" />
                      语音识别模型未能加载：{modelError || '未知错误'}。你仍可以进入后改用键盘回答。
                    </p>
                  )}

                  <div className="video-gate-actions">
                    {mediaError ? (
                      <>
                        <button
                          type="button"
                          className="btn-primary"
                          onClick={() => void acquireMedia(true)}
                          disabled={requesting}
                        >
                          <RotateCcw size={16} aria-hidden="true" />
                          重新检测设备
                        </button>
                        <button
                          type="button"
                          className="btn-secondary"
                          onClick={() => void acquireMedia(false)}
                          disabled={requesting}
                        >
                          <Mic size={16} aria-hidden="true" />
                          仅用麦克风继续
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        className="btn-primary"
                        onClick={handleEnterRoom}
                        disabled={!gateCanStart}
                      >
                        {requesting || modelStatus === 'loading' || !ttsChecked ? (
                          <LoaderCircle size={16} className="spin" aria-hidden="true" />
                        ) : mediaMode === 'audio' ? (
                          <Mic size={16} aria-hidden="true" />
                        ) : (
                          <Video size={16} aria-hidden="true" />
                        )}
                        {requesting || modelStatus === 'loading' || !ttsChecked
                          ? '正在准备…'
                          : modelStatus === 'error'
                            ? '以键盘输入继续'
                            : mediaMode === 'audio'
                              ? '开始语音面试'
                              : '开始视频面试'}
                      </button>
                    )}
                    {modelStatus === 'error' && !mediaError && (
                      <button type="button" className="btn-secondary" onClick={() => void retryModel()}>
                        <RotateCcw size={16} aria-hidden="true" />
                        重新加载模型
                      </button>
                    )}
                    <button type="button" className="btn-secondary" onClick={onCancelSetup}>
                      返回设置
                    </button>
                  </div>

                  <p className="video-privacy">
                    <ShieldCheck size={14} aria-hidden="true" />
                    摄像头画面不会录制、保存或上传；语音识别在本机离线完成，只有最终回答文字会进入面试记录。
                    {ttsAvailable && voiceName ? ` 面试官语音：${voiceName.split(' - ')[0]}。` : ''}
                  </p>
                </div>
              </div>
            )}
          </aside>

          <section className="video-side" aria-label="实时对话与语音回答">
            <div className="video-side-head">
              <div>
                <span className="kicker">LIVE TRANSCRIPT</span>
                <h2>实时对话</h2>
              </div>
              <span className={`video-state-pill tone-${voiceTone}`}>
                <i />
                {ttsSpeaking
                  ? '面试官说话中'
                  : thinking
                    ? '面试官思考中'
                    : voiceState === 'listening'
                      ? '正在聆听'
                      : ready
                        ? '对话进行中'
                        : '等待开始'}
              </span>
            </div>

            <div className="chat-scroll video-chat-scroll" ref={chatRef} aria-live="polite">
              <div className="chat-inner">
                {session.messages.map((message) => (
                  <MessageBubble key={message.id} message={message} />
                ))}
                {pendingAnswer && (
                  <div className="message-row candidate">
                    <div className="message-body">
                      <div className="bubble candidate-bubble">{pendingAnswer}</div>
                    </div>
                  </div>
                )}
                {thinking && (
                  <div className="message-row interviewer typing-row">
                    <div className="avatar" aria-hidden="true">
                      面
                    </div>
                    <div className="message-body">
                      <div className="typing-bubble">
                        <span className="typing-dots" aria-hidden="true">
                          <i />
                          <i />
                          <i />
                        </span>
                        <span>
                          {isFinished
                            ? '正在整理评估、归档面试记录…'
                            : '面试官正在结合你的回答思考…'}
                        </span>
                      </div>
                    </div>
                  </div>
                )}
                {!thinking && isFinished && lastMessage?.kind === 'closing' && (
                  <div className="closing-action">
                    <button
                      type="button"
                      className="btn-primary"
                      onClick={() => onComplete(session, { skipAi: aiFailedRef.current })}
                    >
                      查看评估报告
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="voice-composer">
              <div className="voice-status-row">
                <span className={`voice-status tone-${voiceTone}`}>
                  <i />
                  {voiceStatus}
                </span>
                <div className="voice-mode-actions">
                  {inputMode === 'voice' && voiceState === 'error' && (
                    <button
                      type="button"
                      className="voice-text-button"
                      onClick={() => {
                        setSpeechNotice(null);
                        setVoiceState('idle');
                      }}
                    >
                      重试语音
                    </button>
                  )}
                  {inputMode === 'voice' ? (
                    <button
                      type="button"
                      className="voice-text-button"
                      onClick={handleUseKeyboard}
                      disabled={thinking || !ready}
                    >
                      <Keyboard size={14} aria-hidden="true" />
                      改用键盘
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="voice-text-button"
                      onClick={handleUseVoice}
                      disabled={thinking || !ready || modelStatus !== 'ready'}
                      title={modelStatus !== 'ready' ? '离线语音模型不可用' : '切换为语音回答'}
                    >
                      <Mic size={14} aria-hidden="true" />
                      改用语音
                    </button>
                  )}
                </div>
              </div>

              {inputMode === 'voice' ? (
                <div
                  className={`live-transcript ${voiceState === 'listening' ? 'is-listening' : ''} ${
                    voicePartial ? 'has-partial' : ''
                  }`}
                  aria-live="polite"
                >
                  <div className="transcript-head">
                    <span>
                      <AudioLines size={14} aria-hidden="true" />
                      实时转写
                    </span>
                    {voiceState === 'listening' && (
                      <span className="listening-indicator">
                        <i />
                        聆听中
                      </span>
                    )}
                    {micMuted && ready && <span className="transcript-paused">已暂停</span>}
                  </div>
                  {combinedVoice ? (
                    <p className="transcript-text">
                      {voiceFinal}
                      {voicePartial && <span className="interim">{voicePartial}</span>}
                      {voiceState === 'listening' && <span className="voice-caret" aria-hidden="true" />}
                    </p>
                  ) : (
                    <p className="transcript-placeholder">{voicePlaceholder}</p>
                  )}
                </div>
              ) : (
                <textarea
                  className="voice-keyboard-input"
                  value={keyboardDraft}
                  onChange={(event) => {
                    keyboardDraftRef.current = event.target.value;
                    setKeyboardDraft(event.target.value);
                  }}
                  onKeyDown={handleKeyboardKeyDown}
                  placeholder="也可以在这里打字回答，按 Enter 发送…"
                  rows={3}
                  disabled={thinking || isFinished || !ready}
                  aria-label="视频面试键盘回答"
                />
              )}

              {speechNotice && (
                <p className="speech-notice" role="status">
                  <AlertCircle size={13} aria-hidden="true" />
                  {speechNotice}
                </p>
              )}

              <div className="voice-footer">
                <span className="voice-hint">
                  {inputMode === 'voice'
                    ? voiceState === 'listening' && voiceFinal && !voicePartial
                      ? '已识别到文字，停顿约 3 秒自动发送；继续说话可取消，切换键盘可校对。'
                      : '回答会实时转成文字，识别可能有少量误差，可切换键盘校对后发送；停顿约 3 秒会自动发送。'
                    : 'Enter 发送 · Shift + Enter 换行'}
                </span>
                <button
                  type="button"
                  className="btn-primary voice-send"
                  onClick={() => void handleSend('manual')}
                  disabled={!canSend}
                >
                  {thinking || voiceState === 'processing' ? (
                    <LoaderCircle size={16} className="spin" aria-hidden="true" />
                  ) : (
                    <Send size={16} aria-hidden="true" />
                  )}
                  {voiceState === 'processing' ? '整理中…' : '发送回答'}
                </button>
              </div>
            </div>
          </section>
        </div>
      </section>

      {showEndConfirm && (
        <ConfirmDialog
          title="要结束这场视频面试吗？"
          description={`目前已作答 ${session.answers.length} 次。结束后会关闭摄像头与麦克风，并根据已完成的回答生成评估报告、归档到记忆库。`}
          confirmLabel="结束并查看报告"
          cancelLabel="继续面试"
          tone="danger"
          onConfirm={() => void handleConfirmEnd()}
          onCancel={() => setShowEndConfirm(false)}
        />
      )}
    </main>
  );
}

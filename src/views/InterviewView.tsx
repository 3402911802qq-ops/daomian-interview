import { useEffect, useMemo, useRef, useState, type ComponentType, type KeyboardEvent } from 'react';
import {
  ArrowUp,
  Brain,
  Clock,
  Handshake,
  LayoutGrid,
  MapPin,
  MessageSquareText,
  Sparkles,
  Store,
  TrendingUp,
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
import {
  generateAiTurn,
  isAiConfigured,
} from '../engine/ai';
import { charCount } from '../lib/utils';
import type {
  ActiveInterview,
  AiSettings,
  ChatMessage,
  QuestionType,
  RoleId,
} from '../types';
import { ConfirmDialog } from '../components/ConfirmDialog';
import type { ToastTone } from '../components/Toast';

interface InterviewViewProps {
  session: ActiveInterview;
  settings: AiSettings;
  onSessionChange: (session: ActiveInterview) => void;
  onComplete: (session: ActiveInterview, options?: { skipAi?: boolean }) => Promise<void>;
  onToast: (message: string, tone?: ToastTone) => void;
}

const ROLE_ICONS: Record<RoleId, ComponentType<{ size?: number }>> = {
  'user-growth': TrendingUp,
  'merchant-ops': Store,
  'city-ops': MapPin,
  'product-ops': LayoutGrid,
  bd: Handshake,
};

const TYPE_LABELS: Record<QuestionType, string> = {
  intro: '开场',
  resume: '经历深挖',
  method: '专业判断',
  case: '案例实战',
  scenario: '场景应对',
  reflect: '复盘与判断',
};

const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function formatClock(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(seconds / 60);
  return `${String(minutes).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

export function MessageBubble({ message }: { message: ChatMessage }) {
  if (message.role === 'candidate') {
    return (
      <div className="message-row candidate">
        <div className="message-body">
          <div className="bubble candidate-bubble">{message.content}</div>
        </div>
      </div>
    );
  }

  let label = '面试官';
  if (message.kind === 'question') {
    label = `${message.round ? `第 ${message.round} 轮 · ` : ''}${message.qType ? TYPE_LABELS[message.qType] : '提问'}`;
  } else if (message.kind === 'memory') {
    label = '面试官记忆';
  } else if (message.kind === 'closing') {
    label = '面试结束';
  }

  return (
    <div className={`message-row interviewer kind-${message.kind}`}>
      <div className="avatar" aria-hidden="true">
        面
      </div>
      <div className="message-body">
        <div className="message-label">
          {message.kind === 'memory' && <Brain size={13} aria-hidden="true" />}
          {label}
        </div>
        <div className="bubble interviewer-bubble">{message.content}</div>
      </div>
    </div>
  );
}

export function InterviewView({
  session,
  settings,
  onSessionChange,
  onComplete,
  onToast,
}: InterviewViewProps) {
  const [draft, setDraft] = useState('');
  const [thinking, setThinking] = useState(false);
  const [pendingAnswer, setPendingAnswer] = useState<string | null>(null);
  const [showEndConfirm, setShowEndConfirm] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [composing, setComposing] = useState(false);
  const aiFailedRef = useRef(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const composingRef = useRef(false);

  const role = ROLES[session.config.role];
  const RoleIcon = ROLE_ICONS[session.config.role];
  const currentFocus = session.memoryProfile?.weakest
    ? DIMENSIONS[session.memoryProfile.weakest].label
    : null;
  const isFinished = session.pendingPrompt === undefined;
  const lastMessage = session.messages[session.messages.length - 1];
  const finalizing = thinking && isFinished;

  const progressWidth = useMemo(() => {
    if (isFinished) return 100;
    const value =
      ((session.roundIndex + (session.awaitingFollowUp ? 0.55 : 0.35)) / session.plan.length) * 100;
    return Math.min(96, Math.max(6, value));
  }, [isFinished, session.awaitingFollowUp, session.plan.length, session.roundIndex]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const element = textareaRef.current;
    if (!element) return;
    element.style.height = 'auto';
    element.style.height = `${Math.min(element.scrollHeight, 168)}px`;
  }, [draft]);

  useEffect(() => {
    const element = scrollRef.current;
    if (!element) return;
    element.scrollTo({ top: element.scrollHeight, behavior: 'smooth' });
  }, [session.messages.length, pendingAnswer, thinking]);

  const handleCompositionStart = () => {
    composingRef.current = true;
    setComposing(true);
  };
  const handleCompositionEnd = () => {
    composingRef.current = false;
    setComposing(false);
  };

  const handleSubmit = async () => {
    const answer = draft.trim();
    if (!answer || thinking || isFinished) return;
    setDraft('');
    setPendingAnswer(answer);
    setThinking(true);

    try {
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
            answer,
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

      if (!usedAi) await delay(480);
      const result = submitAnswer(session, answer, options);
      setPendingAnswer(null);
      onSessionChange(result.session);

      if (result.finished) {
        await delay(650);
        await onComplete(result.session, { skipAi: aiFailedRef.current });
      }
    } catch (error) {
      setPendingAnswer(null);
      onToast(error instanceof Error ? error.message : '提交回答时出现问题，请重试。', 'error');
    } finally {
      setThinking(false);
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      if (event.nativeEvent.isComposing || composingRef.current) return;
      event.preventDefault();
      void handleSubmit();
    }
  };

  const handleRequestEnd = () => {
    if (thinking) return;
    if (session.answers.length === 0) {
      onToast('至少完成一轮回答后再结束面试，这样报告才有依据。', 'info');
      return;
    }
    setShowEndConfirm(true);
  };

  const handleConfirmEnd = async () => {
    setShowEndConfirm(false);
    if (thinking) return;
    const closed = closeEarly(session);
    setThinking(true);
    setPendingAnswer(null);
    onSessionChange(closed);
    try {
      await delay(350);
      await onComplete(closed, { skipAi: aiFailedRef.current });
    } catch (error) {
      onToast(error instanceof Error ? error.message : '结束面试时出现问题。', 'error');
    } finally {
      setThinking(false);
    }
  };

  const elapsedSeconds = Math.max(0, (now - session.startedAt) / 1000);

  return (
    <main className="interview-page">
      <section className="interview-shell" aria-label="模拟面试对话">
        <header className="interview-top">
          <div className="interview-identity">
            <span className="interview-role-icon">
              <RoleIcon size={20} />
            </span>
            <div>
              <span className="kicker">{role.english} INTERVIEW</span>
              <h1>
                {role.name}
                <small>
                  {LEVEL_NAMES[session.config.level]} · {ROUND_LABELS[session.config.rounds]}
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
              disabled={thinking}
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
            {formatClock(elapsedSeconds)}
          </span>
        </div>

        <div className="chat-scroll" ref={scrollRef} aria-live="polite">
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
                      {finalizing
                        ? '正在整理评估、归档面试记录…'
                        : currentFocus
                          ? '面试官正在结合你的回答思考…'
                          : '面试官正在思考…'}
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

        <footer className="composer">
          <div className="composer-box">
            <textarea
              ref={textareaRef}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={handleKeyDown}
              onCompositionStart={handleCompositionStart}
              onCompositionEnd={handleCompositionEnd}
              placeholder={
                isFinished
                  ? '本场面试已结束，评估报告正在生成…'
                  : '用你的真实经历回答，越具体越有帮助…'
              }
              rows={1}
              maxLength={5000}
              disabled={thinking || isFinished}
              aria-label="输入你的回答"
            />
            <button
              type="button"
              className="send-button"
              onClick={() => void handleSubmit()}
              disabled={thinking || isFinished || !draft.trim()}
              aria-label="发送回答"
              title="发送回答（Enter）"
            >
              <ArrowUp size={20} aria-hidden="true" />
            </button>
          </div>
          <div className="composer-meta">
            <span className="composer-tip">
              <MessageSquareText size={13} aria-hidden="true" />
              Enter 发送 · Shift + Enter 换行{composing ? ' · 正在输入中文' : ''}
            </span>
            <span>{charCount(draft)} 字</span>
          </div>
        </footer>
      </section>

      {showEndConfirm && (
        <ConfirmDialog
          title="要结束这场面试吗？"
          description={`目前已作答 ${session.answers.length} 次。结束后会根据已完成的回答生成评估报告，并自动归档到记忆库，未完成的轮次不会继续追问。`}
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

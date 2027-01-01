import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type DragEvent,
} from 'react';
import {
  ArrowRight,
  Bot,
  Brain,
  Check,
  Clock,
  FileText,
  Handshake,
  LayoutGrid,
  Lock,
  MapPin,
  MessageSquareText,
  Sparkles,
  Store,
  TrendingUp,
  Upload,
  Video,
  WandSparkles,
} from 'lucide-react';
import { QUESTION_BANK } from '../data/questions';
import {
  DIMENSIONS,
  LEVELS,
  LEVEL_NAMES,
  ROLES,
  ROLE_LIST,
  ROUND_OPTIONS,
} from '../data/roles';
import { SAMPLE_RESUME } from '../data/sampleResume';
import { INTERVIEW_TIME_HINT } from '../engine/interview';
import { charCount } from '../lib/utils';
import { RESUME_ACCEPT, extractResumeText } from '../lib/parseResume';
import type {
  AiSettings,
  EngineMode,
  InterviewConfig,
  InterviewMode,
  LevelId,
  MemoryProfile,
  RoleId,
  RoundCount,
} from '../types';
import type { ToastTone } from '../components/Toast';

interface SetupViewProps {
  settings: AiSettings;
  profile: MemoryProfile;
  onStart: (config: InterviewConfig) => void;
  onOpenSettings: () => void;
  onToast: (message: string, tone?: ToastTone) => void;
}

const ROLE_ICONS: Record<RoleId, ComponentType<{ size?: number; strokeWidth?: number }>> = {
  'user-growth': TrendingUp,
  'merchant-ops': Store,
  'city-ops': MapPin,
  'product-ops': LayoutGrid,
  bd: Handshake,
};

const MAX_RESUME_CHARS = 10000;

export function SetupView({ settings, profile, onStart, onOpenSettings, onToast }: SetupViewProps) {
  const [resume, setResume] = useState('');
  const [role, setRole] = useState<RoleId>('user-growth');
  const [level, setLevel] = useState<LevelId>('junior');
  const [rounds, setRounds] = useState<RoundCount>(5);
  const [mode, setMode] = useState<EngineMode>('local');
  const [interviewMode, setInterviewMode] = useState<InterviewMode>('text');
  const [uploading, setUploading] = useState(false);
  const [uploadName, setUploadName] = useState('');
  const [uploadError, setUploadError] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);

  const aiConfigured = Boolean(settings.baseUrl && settings.model && settings.apiKey);

  useEffect(() => {
    if (mode === 'ai' && !aiConfigured) setMode('local');
  }, [aiConfigured, mode]);

  const previewQuestion = useMemo(() => {
    if (profile.weakest === 'execution') return QUESTION_BANK[role].scenario[0];
    return QUESTION_BANK[role].case[0];
  }, [profile.weakest, role]);

  const previewFocus = useMemo(
    () =>
      Object.entries(previewQuestion.focus)
        .sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0))
        .slice(0, 2)
        .map(([key]) => DIMENSIONS[key as keyof typeof DIMENSIONS].shortLabel),
    [previewQuestion],
  );

  const handleFile = async (file: File) => {
    if (uploading) return;
    setUploading(true);
    setUploadError('');
    try {
      const text = await extractResumeText(file);
      const clipped = text.slice(0, MAX_RESUME_CHARS);
      setResume(clipped);
      setUploadName(file.name);
      if (Array.from(text).length > MAX_RESUME_CHARS) {
        onToast(`简历较长，已保留前 ${MAX_RESUME_CHARS} 字，建议精简到一页纸。`, 'info');
      } else {
        onToast('简历已解析，可以开始面试了。', 'success');
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : '文件读取失败，请重试。';
      setUploadError(message);
      setUploadName('');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    dragDepth.current = 0;
    setDragActive(false);
    const file = event.dataTransfer.files?.[0];
    if (file) void handleFile(file);
  };

  const handleStart = () => {
    if (uploading) return;
    if (mode === 'ai' && !aiConfigured) {
      onToast('请先完成 AI 配置，再启用 AI 增强模式。', 'info');
      onOpenSettings();
      return;
    }
    onStart({ resume: resume.trim(), role, level, rounds, mode, interviewMode });
  };

  const previewIcon = ROLE_ICONS[role];
  const PreviewIcon = previewIcon;

  return (
    <main className="page-container setup-page">
      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow">
            <span className="eyebrow-line" />
            O2O 岗位 · 模拟面试
          </div>
          <h1>
            把下一场面试，
            <br />
            <span className="hero-em">提前练一遍。</span>
          </h1>
          <p className="hero-lede">
            从你的简历出发，像真实面试一样被连续追问。结束后自动归档，生成能力报告，并把面试里的高光写回简历。
          </p>
          <div className="hero-points">
            <span>
              <MessageSquareText size={16} aria-hidden="true" />
              追问式面试
            </span>
            <span>
              <Video size={16} aria-hidden="true" />
              视频语音对话
            </span>
            <span>
              <Brain size={16} aria-hidden="true" />
              每场都有记忆
            </span>
            <span>
              <FileText size={16} aria-hidden="true" />
              简历同步进化
            </span>
          </div>
        </div>

        <aside className="hero-stage" aria-label="面试示例预览">
          <div className="stage-glow" aria-hidden="true" />
          <div className="preview-card">
            <div className="preview-top">
              <span className="preview-live">
                <i className="live-dot" />
                模拟面试官
              </span>
              <span className="preview-round">示例 · 业务案例</span>
            </div>
            <div className="preview-role">
              <span className="preview-role-icon">
                <PreviewIcon size={17} strokeWidth={1.9} />
              </span>
              {ROLES[role].name} · {LEVEL_NAMES[level]}
            </div>
            <blockquote className="preview-question">“{previewQuestion.prompt}”</blockquote>
            <div className="preview-focus">
              <span>考察重点</span>
              <div>
                {previewFocus.map((item) => (
                  <i key={item}>{item}</i>
                ))}
              </div>
            </div>
            <div className="preview-progress" aria-hidden="true">
              {Array.from({ length: rounds }).map((_, index) => (
                <span
                  key={index}
                  className={index < 2 ? 'done' : index === 2 ? 'active' : ''}
                />
              ))}
            </div>
          </div>
          <div className="stage-note">
            <span className="stage-note-icon">
              {profile.sessionCount > 0 ? <Brain size={16} /> : <Sparkles size={16} />}
            </span>
            {profile.sessionCount > 0 && profile.weakest ? (
              <span>
                面试官已记住你上场的短板：
                <strong>{DIMENSIONS[profile.weakest].shortLabel}</strong>
              </span>
            ) : (
              <span>本场结束后自动归档，下一场面试官会记得你</span>
            )}
          </div>
        </aside>
      </section>

      <section className="setup-card" aria-labelledby="setup-title">
        <div className="setup-head">
          <div>
            <span className="kicker">SETUP</span>
            <h2 id="setup-title">设置本场面试</h2>
          </div>
          <span className="estimate-chip">
            <Clock size={15} aria-hidden="true" />
            {INTERVIEW_TIME_HINT[rounds]}
          </span>
        </div>

        <div className="setup-grid">
          <div className="resume-col">
            <div className="field-label-row">
              <label htmlFor="resume-input">你的简历</label>
              <span>{charCount(resume) > 0 ? `${charCount(resume)} 字` : '选填 · 建议提供'}</span>
            </div>
            <div
              className={`resume-box ${dragActive ? 'is-dragging' : ''} ${uploadError ? 'has-error' : ''}`}
              onDragEnter={(event) => {
                event.preventDefault();
                dragDepth.current += 1;
                setDragActive(true);
              }}
              onDragOver={(event) => event.preventDefault()}
              onDragLeave={(event) => {
                event.preventDefault();
                dragDepth.current -= 1;
                if (dragDepth.current <= 0) setDragActive(false);
              }}
              onDrop={handleDrop}
            >
              <textarea
                id="resume-input"
                value={resume}
                onChange={(event) => {
                  setResume(event.target.value);
                  setUploadError('');
                  if (uploadName) setUploadName('');
                }}
                maxLength={MAX_RESUME_CHARS}
                placeholder={'把简历粘贴在这里，或直接把文件拖进来。\n\n面试官会从简历里挑一段经历深挖，所以请保留真实的经历描述和数据。'}
                spellCheck={false}
                aria-describedby="resume-help"
              />
              {dragActive && (
                <div className="drop-overlay">
                  <Upload size={22} />
                  松开鼠标，读取简历
                </div>
              )}
            </div>
            <div className="resume-actions">
              <div className="resume-action-left">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept={RESUME_ACCEPT}
                  className="visually-hidden"
                  id="resume-file"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) void handleFile(file);
                  }}
                />
                <label htmlFor="resume-file" className={`btn-secondary btn-small ${uploading ? 'is-disabled' : ''}`}>
                  {uploading ? (
                    <span className="mini-spinner" aria-hidden="true" />
                  ) : (
                    <Upload size={15} aria-hidden="true" />
                  )}
                  {uploading ? '正在读取…' : '上传简历'}
                </label>
                <span className="file-types">PDF / DOCX / TXT / MD</span>
                <button
                  type="button"
                  className="text-button"
                  onClick={() => {
                    setResume(SAMPLE_RESUME);
                    setRole('user-growth');
                    setLevel('junior');
                    setUploadError('');
                    setUploadName('');
                    onToast('已填入示例简历，可以直接体验完整流程。', 'info');
                  }}
                >
                  <WandSparkles size={14} aria-hidden="true" />
                  填入示例
                </button>
              </div>
              {uploadName && (
                <span className="upload-ok">
                  <Check size={14} aria-hidden="true" />
                  {uploadName}
                </span>
              )}
            </div>
            {uploadError ? (
              <p className="field-error" role="alert">
                {uploadError}
              </p>
            ) : (
              <p className="field-help" id="resume-help">
                <Lock size={13} aria-hidden="true" />
                简历只保存在当前浏览器；仅当你选择 AI 增强时，才会发送给你配置的模型服务。
              </p>
            )}
          </div>

          <div className="options-col">
            <div className="option-block">
              <div className="field-label-row">
                <span className="field-label">目标岗位</span>
                <span>主要面试 O2O 岗位</span>
              </div>
              <div className="role-options" role="group" aria-label="选择目标岗位">
                {ROLE_LIST.map((item) => {
                  const Icon = ROLE_ICONS[item.id];
                  const selected = role === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={`role-option ${selected ? 'is-selected' : ''}`}
                      aria-pressed={selected}
                      onClick={() => setRole(item.id)}
                      title={item.tagline}
                    >
                      <Icon size={18} strokeWidth={1.8} aria-hidden="true" />
                      <span>{item.name}</span>
                      {selected && <Check size={14} className="role-check" aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="option-pair">
              <div className="option-block">
                <div className="field-label-row">
                  <span className="field-label">经验层级</span>
                </div>
                <div className="choice-grid" role="group" aria-label="选择经验层级">
                  {LEVELS.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className={`choice-card ${level === item.id ? 'is-selected' : ''}`}
                      aria-pressed={level === item.id}
                      onClick={() => setLevel(item.id)}
                    >
                      <strong>{item.name}</strong>
                      <span>{item.hint}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div className="option-block">
                <div className="field-label-row">
                  <span className="field-label">面试时长</span>
                </div>
                <div className="choice-grid" role="group" aria-label="选择面试轮数">
                  {ROUND_OPTIONS.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className={`choice-card ${rounds === item.id ? 'is-selected' : ''}`}
                      aria-pressed={rounds === item.id}
                      onClick={() => setRounds(item.id)}
                    >
                      <strong>{item.name}</strong>
                      <span>{item.hint}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="option-block">
              <div className="field-label-row">
                <span className="field-label">面试方式</span>
                <span>{interviewMode === 'video' ? '摄像头 + 实时语音' : '键盘输入'}</span>
              </div>
              <div className="engine-options interview-mode-options" role="group" aria-label="选择面试方式">
                <button
                  type="button"
                  className={`engine-option mode-option ${interviewMode === 'text' ? 'is-selected' : ''}`}
                  aria-pressed={interviewMode === 'text'}
                  onClick={() => setInterviewMode('text')}
                >
                  <span className="engine-icon">
                    <MessageSquareText size={19} aria-hidden="true" />
                  </span>
                  <span>
                    <strong>文字面试</strong>
                    <small>键盘输入，专注内容与逻辑</small>
                  </span>
                </button>
                <button
                  type="button"
                  className={`engine-option mode-option ${interviewMode === 'video' ? 'is-selected' : ''}`}
                  aria-pressed={interviewMode === 'video'}
                  onClick={() => setInterviewMode('video')}
                >
                  <span className="engine-icon">
                    <Video size={19} aria-hidden="true" />
                  </span>
                  <span>
                    <strong>
                      视频面试 <em className="mode-badge-live">实时语音</em>
                    </strong>
                    <small>摄像头 + 离线语音识别与播报</small>
                  </span>
                </button>
              </div>
            </div>

            <div className="option-block">
              <div className="field-label-row">
                <span className="field-label">面试引擎</span>
                <button type="button" className="inline-settings-link" onClick={onOpenSettings}>
                  <Sparkles size={13} aria-hidden="true" />
                  {aiConfigured ? '管理 AI 配置' : '配置 AI 增强（可选）'}
                </button>
              </div>
              <div className="engine-options" role="group" aria-label="选择面试引擎">
                <button
                  type="button"
                  className={`engine-option ${mode === 'local' ? 'is-selected' : ''}`}
                  aria-pressed={mode === 'local'}
                  onClick={() => setMode('local')}
                >
                  <span className="engine-icon">
                    <Bot size={19} aria-hidden="true" />
                  </span>
                  <span>
                    <strong>本地引擎</strong>
                    <small>无需配置，数据不出浏览器</small>
                  </span>
                </button>
                <button
                  type="button"
                  className={`engine-option ${mode === 'ai' ? 'is-selected' : ''}`}
                  aria-pressed={mode === 'ai'}
                  onClick={() => {
                    if (!aiConfigured) {
                      onToast('先完成 AI 配置，再启用增强模式。', 'info');
                      onOpenSettings();
                      return;
                    }
                    setMode('ai');
                  }}
                >
                  <span className="engine-icon">
                    <Sparkles size={19} aria-hidden="true" />
                  </span>
                  <span>
                    <strong>AI 增强 {!aiConfigured && <em>需配置</em>}</strong>
                    <small>更自然的追问与个性化复盘</small>
                  </span>
                </button>
              </div>
            </div>

            <button type="button" className="btn-primary start-button" onClick={handleStart} disabled={uploading}>
              <span>{interviewMode === 'video' ? '开始视频面试' : '开始模拟面试'}</span>
              <ArrowRight size={19} aria-hidden="true" />
            </button>
            <p className="start-hint">
              <Lock size={13} aria-hidden="true" />
              {interviewMode === 'video'
                ? '摄像头与麦克风仅在本机使用 · 不录制、不上传 · 语音识别离线完成'
                : '本场记录仅保存在本机，可随时结束 · 结束后自动归档并生成报告'}
            </p>
          </div>
        </div>
      </section>

      <section className="setup-footnote" aria-label="使用流程">
        <div>
          <span>01</span>
          <strong>像真实面试一样回答</strong>
          <p>面试官会顺着你的回答追问，每轮最多追问一次。</p>
        </div>
        <div>
          <span>02</span>
          <strong>自动归档，形成记忆</strong>
          <p>每场都有能力报告，下一场开场前会自动调取你的短板。</p>
        </div>
        <div>
          <span>03</span>
          <strong>把表现写回简历</strong>
          <p>结合回答中的真实数字改写简历，缺少的证据会明确标注。</p>
        </div>
      </section>

      <p className="landing-disclaimer">
        {ROLE_LABELS_SUMMARY} · 本工具用于面试练习，评估由 {profile.sessionCount > 0 ? '长期记忆与 ' : ''}规则引擎生成，不等同于真实企业的录用决定。
      </p>
    </main>
  );
}

const ROLE_LABELS_SUMMARY = ROLE_LIST.map((item) => item.shortName).join(' / ');

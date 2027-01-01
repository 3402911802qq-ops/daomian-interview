import { useMemo, useState, type ComponentType } from 'react';
import {
  ArrowRight,
  BookOpen,
  Brain,
  ChevronRight,
  Clock,
  Download,
  FileJson,
  FileText,
  Gauge,
  Handshake,
  History,
  LayoutGrid,
  MapPin,
  MessageSquareText,
  ShieldCheck,
  Sparkles,
  Store,
  Target,
  Trash2,
  TrendingUp,
  Video,
} from 'lucide-react';
import {
  DIMENSIONS,
  DIMENSION_LIST,
  ROLES,
} from '../data/roles';
import {
  buildMemoryProfile,
  buildMemoryRecall,
  getKnowledgeCards,
} from '../engine/memory';
import {
  downloadMemoryMarkdown,
  serializeArchives,
} from '../lib/export';
import {
  downloadText,
  formatDate,
  formatDuration,
  formatShortDate,
} from '../lib/utils';
import type {
  InterviewArchive,
  MemoryProfile,
  RoleId,
} from '../types';
import { ConfirmDialog } from '../components/ConfirmDialog';
import type { ToastTone } from '../components/Toast';

interface MemoryViewProps {
  archives: InterviewArchive[];
  profile: MemoryProfile;
  onOpenArchive: (archive: InterviewArchive) => void;
  onDelete: (id: string) => void;
  onClearAll: () => void;
  onStart: () => void;
  onToast: (message: string, tone?: ToastTone) => void;
}

const ROLE_ICONS: Record<RoleId, ComponentType<{ size?: number; strokeWidth?: number }>> = {
  'user-growth': TrendingUp,
  'merchant-ops': Store,
  'city-ops': MapPin,
  'product-ops': LayoutGrid,
  bd: Handshake,
};

type ConfirmTarget = { type: 'one'; archive: InterviewArchive } | { type: 'all' } | null;

function TrendChart({ trend }: { trend: MemoryProfile['trend'] }) {
  const points = trend.slice(-8);
  if (points.length === 0) return null;
  const width = 360;
  const height = 122;
  const top = 20;
  const bottom = 86;
  const left = 28;
  const right = width - 28;
  const minScore = 30;
  const maxScore = 100;
  const xAt = (index: number) =>
    points.length === 1 ? width / 2 : left + ((right - left) * index) / (points.length - 1);
  const yAt = (score: number) => {
    const clamped = Math.max(minScore, Math.min(maxScore, score));
    return bottom - ((clamped - minScore) / (maxScore - minScore)) * (bottom - top);
  };
  const coords = points.map((point, index) => ({
    x: xAt(index),
    y: yAt(point.score),
    ...point,
  }));
  const polyline = coords.map((point) => `${point.x},${point.y}`).join(' ');
  const areaPath =
    coords.length > 1
      ? `M ${coords[0].x} ${bottom} L ${coords.map((point) => `${point.x} ${point.y}`).join(' L ')} L ${coords[coords.length - 1].x} ${bottom} Z`
      : '';
  const labelEvery = points.length > 5 ? 2 : 1;

  return (
    <svg
      className="trend-svg"
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={`最近得分趋势：${points.map((point) => `${formatShortDate(point.date)} ${point.score} 分`).join('，')}`}
    >
      <defs>
        <linearGradient id="trend-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#2d7a5d" stopOpacity="0.25" />
          <stop offset="100%" stopColor="#2d7a5d" stopOpacity="0.02" />
        </linearGradient>
      </defs>
      <line x1={left} y1={bottom} x2={right} y2={bottom} className="trend-baseline" />
      {areaPath && <path d={areaPath} fill="url(#trend-fill)" />}
      {coords.length > 1 && <polyline points={polyline} className="trend-line" />}
      {coords.map((point, index) => (
        <g key={`${point.date}-${index}`}>
          <circle cx={point.x} cy={point.y} r="4.5" className="trend-dot" />
          <text x={point.x} y={point.y - 11} textAnchor="middle" className="trend-score">
            {point.score}
          </text>
          {index % labelEvery === 0 && (
            <text x={point.x} y={height - 8} textAnchor="middle" className="trend-date">
              {formatShortDate(point.date)}
            </text>
          )}
        </g>
      ))}
    </svg>
  );
}

export function MemoryView({
  archives,
  profile,
  onOpenArchive,
  onDelete,
  onClearAll,
  onStart,
  onToast,
}: MemoryViewProps) {
  const [confirmTarget, setConfirmTarget] = useState<ConfirmTarget>(null);
  const cards = useMemo(() => getKnowledgeCards(profile), [profile]);
  const recallLine = useMemo(() => buildMemoryRecall(profile), [profile]);

  const handleExportMarkdown = () => {
    downloadMemoryMarkdown(archives, profile);
    onToast('记忆档案已导出为 Markdown。', 'success');
  };

  const handleExportJson = () => {
    const date = formatDate(new Date().toISOString(), false).replace(/\./g, '-');
    downloadText(
      `到面面试记忆备份-${date}.json`,
      serializeArchives(archives),
      'application/json;charset=utf-8',
    );
    onToast('全部面试记录已备份为 JSON。', 'success');
  };

  const handleConfirm = () => {
    if (!confirmTarget) return;
    if (confirmTarget.type === 'one') {
      onDelete(confirmTarget.archive.id);
      onToast('这场面试已从记忆库移除。', 'success');
    } else {
      onClearAll();
      onToast('全部面试记忆已清空。', 'success');
    }
    setConfirmTarget(null);
  };

  return (
    <main className="page-container memory-page">
      <div className="page-heading">
        <div>
          <span className="kicker">MEMORY LIBRARY</span>
          <h1>面试记忆库</h1>
          <p>每一次回答都被记住，每一次重来都有依据。</p>
        </div>
        {archives.length > 0 && (
          <div className="heading-actions">
            <button type="button" className="btn-secondary btn-small" onClick={handleExportMarkdown}>
              <Download size={15} aria-hidden="true" />
              导出记忆档案
            </button>
            <button type="button" className="btn-ghost btn-small" onClick={handleExportJson}>
              <FileJson size={15} aria-hidden="true" />
              备份 JSON
            </button>
          </div>
        )}
      </div>

      {archives.length === 0 || !profile.weakest ? (
        <section className="memory-empty">
          <div className="memory-empty-art" aria-hidden="true">
            <span className="orbit orbit-one" />
            <span className="orbit orbit-two" />
            <span className="orbit orbit-three" />
            <span className="orbit-core">
              <Brain size={30} />
            </span>
            <span className="orbit-chip chip-a">
              <MessageSquareText size={14} />
              回答
            </span>
            <span className="orbit-chip chip-b">
              <Gauge size={14} />
              能力
            </span>
            <span className="orbit-chip chip-c">
              <FileText size={14} />
              简历
            </span>
          </div>
          <span className="kicker">NO MEMORY YET</span>
          <h2>你的面试官，还没有记忆。</h2>
          <p>
            完成第一场模拟面试后，这里会记录你的回答、得分与复盘，并在下一场开场时提醒面试官回访你的短板。
          </p>
          <button type="button" className="btn-primary" onClick={onStart}>
            开始第一场面试
            <ArrowRight size={17} aria-hidden="true" />
          </button>
          <div className="empty-flow">
            <span>
              <b>01</b> 面试过程归档
            </span>
            <i aria-hidden="true">→</i>
            <span>
              <b>02</b> 能力短板记忆
            </span>
            <i aria-hidden="true">→</i>
            <span>
              <b>03</b> 下一场重点回访
            </span>
          </div>
        </section>
      ) : (
        <>
          <section className="stat-grid" aria-label="记忆概览">
            <div className="stat-tile">
              <span className="stat-icon">
                <History size={18} aria-hidden="true" />
              </span>
              <div className="stat-label">模拟场次</div>
              <div className="stat-value">
                {profile.sessionCount}
                <small>场</small>
              </div>
              <p>{profile.latestScore !== null ? `最近一场 ${profile.latestScore} 分` : '等待第一场'}</p>
            </div>
            <div className="stat-tile">
              <span className="stat-icon warm">
                <Gauge size={18} aria-hidden="true" />
              </span>
              <div className="stat-label">平均得分</div>
              <div className="stat-value">
                {profile.avgScore}
                <small>分</small>
              </div>
              <p>
                {profile.scoreDelta === null
                  ? '完成两场后查看变化'
                  : profile.scoreDelta > 0
                    ? `较上一场 +${profile.scoreDelta} 分`
                    : profile.scoreDelta < 0
                      ? `较上一场 ${profile.scoreDelta} 分`
                      : '与上一场持平'}
              </p>
            </div>
            <div className="stat-tile">
              <span className="stat-icon">
                <MessageSquareText size={18} aria-hidden="true" />
              </span>
              <div className="stat-label">累计作答</div>
              <div className="stat-value">
                {profile.totalAnswers}
                <small>次</small>
              </div>
              <p>累计回答约 {profile.totalChars} 字</p>
            </div>
            <div className="stat-tile stat-focus">
              <span className="stat-icon warm">
                <Target size={18} aria-hidden="true" />
              </span>
              <div className="stat-label">当前最该补强</div>
              <div className="stat-value stat-value-text">
                {DIMENSIONS[profile.weakest].shortLabel}
              </div>
              <p>
                {profile.weakestStreak >= 2
                  ? `连续 ${profile.weakestStreak} 场待突破`
                  : '下一场面试官会重点回访'}
              </p>
            </div>
          </section>

          <div className="memory-grid">
            <section className="card ability-card">
              <div className="card-heading">
                <div>
                  <span className="kicker">ABILITY AVERAGE</span>
                  <h2>能力均值</h2>
                </div>
                <span className="card-note">跨 {profile.sessionCount} 场</span>
              </div>
              <div className="ability-bars">
                {DIMENSION_LIST.map((info) => {
                  const value = profile.dimensionAverages[info.key];
                  return (
                    <div className="ability-row" key={info.key}>
                      <span className="ability-label">{info.label}</span>
                      <div className="ability-track" aria-hidden="true">
                        <div
                          className={`ability-fill ${profile.weakest === info.key ? 'is-weak' : ''}`}
                          style={{ width: `${Math.max(4, value)}%` }}
                        />
                      </div>
                      <strong className={profile.weakest === info.key ? 'is-weak' : ''}>
                        {value}
                      </strong>
                    </div>
                  );
                })}
              </div>
              <div className="trend-block">
                <div className="trend-head">
                  <span>近几场得分</span>
                  <small>分数越高越好</small>
                </div>
                <TrendChart trend={profile.trend} />
              </div>
            </section>

            <section className="card recall-card">
              <div className="card-heading">
                <div>
                  <span className="kicker">INTERVIEWER MEMORY</span>
                  <h2>面试官记忆</h2>
                </div>
                <span className="round-icon success">
                  <Brain size={18} aria-hidden="true" />
                </span>
              </div>
              <ul className="insight-timeline">
                {profile.insights.map((insight, index) => (
                  <li key={index}>
                    <span className="timeline-dot" aria-hidden="true" />
                    <p>{insight}</p>
                  </li>
                ))}
              </ul>
              {recallLine && (
                <div className="next-focus">
                  <span>下一场开场时，面试官会这样说</span>
                  <blockquote>“{recallLine}”</blockquote>
                </div>
              )}
            </section>
          </div>

          {cards.length > 0 && (
            <section className="knowledge-section">
              <div className="section-heading">
                <div>
                  <span className="kicker">FROM MEMORY TO METHOD</span>
                  <h2>把记忆变成方法</h2>
                </div>
                <p>根据你当前最薄弱的两个维度，自动生成下一阶段的复习卡片。</p>
              </div>
              <div className="knowledge-grid">
                {cards.map((card, index) => (
                  <article className={`knowledge-card ${index === 0 ? 'is-featured' : ''}`} key={card.dimension}>
                    <div className="knowledge-top">
                      <span className="knowledge-icon">
                        <BookOpen size={19} aria-hidden="true" />
                      </span>
                      <div>
                        <small>
                          {DIMENSIONS[card.dimension].label} · 当前均值{' '}
                          {profile.dimensionAverages[card.dimension]}
                        </small>
                        <h3>{card.title}</h3>
                      </div>
                    </div>
                    <p className="knowledge-formula">{card.formula}</p>
                    <p className="knowledge-content">{card.content}</p>
                  </article>
                ))}
              </div>
            </section>
          )}

          <section className="history-section">
            <div className="section-heading">
              <div>
                <span className="kicker">ARCHIVE</span>
                <h2>面试档案</h2>
              </div>
              <p>共 {archives.length} 场 · 点击可回看完整报告与逐题复盘</p>
            </div>
            <div className="history-list">
              {archives.map((archive) => {
                const role = ROLES[archive.role];
                const Icon = ROLE_ICONS[archive.role];
                const gap = archive.report.gaps[0];
                const date = new Date(archive.createdAt);
                return (
                  <article className="history-item" key={archive.id}>
                    <button
                      type="button"
                      className="history-main"
                      onClick={() => onOpenArchive(archive)}
                    >
                      <span className="history-date">
                        <strong>{formatShortDate(archive.createdAt)}</strong>
                        <small>{Number.isNaN(date.getFullYear()) ? '' : date.getFullYear()}</small>
                      </span>
                      <span className="history-icon">
                        <Icon size={19} strokeWidth={1.8} />
                      </span>
                      <span className="history-body">
                        <span className="history-title-row">
                          <strong>{role.name}</strong>
                          <span className={`tier-dot tier-${archive.report.verdict.tier}`}>
                            {archive.report.verdict.label}
                          </span>
                          {archive.mode === 'ai' && (
                            <span className="mini-ai-tag">
                              <Sparkles size={11} aria-hidden="true" />
                              AI
                            </span>
                          )}
                          {archive.interviewMode === 'video' && (
                            <span className="mini-video-tag">
                              <Video size={11} aria-hidden="true" />
                              视频
                            </span>
                          )}
                        </span>
                        <span className="history-headline">{archive.report.verdict.headline}</span>
                        <span className="history-meta">
                          <span>
                            <Clock size={12} aria-hidden="true" />
                            {formatDuration(archive.durationSec)}
                          </span>
                          <span>
                            完成 {archive.report.completedRounds} / {archive.report.plannedRounds} 轮
                          </span>
                          {gap && <span className="history-weak">待补强 · {DIMENSIONS[gap.key].shortLabel}</span>}
                        </span>
                      </span>
                      <span className="history-score">
                        <strong>{archive.report.overall}</strong>
                        <small>分</small>
                      </span>
                      <ChevronRight className="history-chevron" size={18} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="history-delete"
                      onClick={() => setConfirmTarget({ type: 'one', archive })}
                      aria-label={`删除 ${formatDate(archive.createdAt)} 的${role.name}面试记录`}
                      title="删除这条记录"
                    >
                      <Trash2 size={16} />
                    </button>
                  </article>
                );
              })}
            </div>
          </section>

          <div className="memory-foot">
            <p>
              <ShieldCheck size={14} aria-hidden="true" />
              所有记忆只保存在当前浏览器，不会自动上传。更换设备或清理浏览器前，请先导出备份。
            </p>
            <button type="button" className="text-button danger" onClick={() => setConfirmTarget({ type: 'all' })}>
              清空全部记忆
            </button>
          </div>
        </>
      )}

      {confirmTarget && (
        <ConfirmDialog
          title={confirmTarget.type === 'one' ? '删除这场面试记忆？' : '清空全部面试记忆？'}
          description={
            confirmTarget.type === 'one'
              ? `将移除 ${formatDate(confirmTarget.archive.createdAt)} 的「${ROLES[confirmTarget.archive.role].name}」模拟面试，包括问答记录、能力报告与简历改写稿。此操作无法撤销。`
              : `将移除全部 ${archives.length} 场面试记忆，包括所有问答、报告、长期记忆与简历改写稿。此操作无法撤销，建议先导出备份。`
          }
          confirmLabel={confirmTarget.type === 'one' ? '确认删除' : '确认清空'}
          tone="danger"
          onConfirm={handleConfirm}
          onCancel={() => setConfirmTarget(null)}
        />
      )}
    </main>
  );
}

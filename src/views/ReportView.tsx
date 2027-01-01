import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Brain,
  CheckCircle2,
  ChevronDown,
  Clock,
  Download,
  FileText,
  Lightbulb,
  MessageSquareText,
  Sparkles,
  Target,
  WandSparkles,
} from 'lucide-react';
import {
  DIMENSIONS,
  LEVEL_NAMES,
  ROLES,
  ROUND_LABELS,
} from '../data/roles';
import { modeLabel } from '../engine/interview';
import { downloadReportMarkdown } from '../lib/export';
import { formatDate, formatDuration } from '../lib/utils';
import type { InterviewArchive, QAItem } from '../types';
import { RadarChart } from '../components/RadarChart';

interface ReportViewProps {
  archive: InterviewArchive;
  source: 'fresh' | 'memory';
  onOpenResume: () => void;
  onOpenMemory: () => void;
  onStartAgain: () => void;
}

const RING_RADIUS = 52;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

function ReviewItem({ item, defaultOpen }: { item: QAItem; defaultOpen: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <article className={`review-item ${open ? 'is-open' : ''}`}>
      <button
        type="button"
        className="review-summary"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
      >
        <span className="review-number">{String(item.round).padStart(2, '0')}</span>
        <span className="review-item-heading">
          <small>
            第 {item.round} 轮 · {item.kind === 'followup' ? '面试官追问' : '主问题'}
          </small>
          <strong>{item.title}</strong>
        </span>
        <span className={`review-score ${item.evaluation.score >= 72 ? 'is-good' : ''}`}>
          <strong>{item.evaluation.score}</strong>
          <small>分</small>
        </span>
        <span className="review-chevron" aria-hidden="true">
          <ChevronDown size={18} />
        </span>
      </button>
      {open && (
        <div className="review-body">
          <div className="qa-block qa-question">
            <span className="qa-label">面试官提问</span>
            <p>{item.prompt}</p>
          </div>
          <div className="qa-block qa-answer">
            <span className="qa-label">你的回答</span>
            <p>{item.answer}</p>
          </div>
          <div className="feedback-grid">
            <div className="feedback-box good">
              <h4>
                <CheckCircle2 size={15} aria-hidden="true" />
                亮点
              </h4>
              <ul>
                {item.evaluation.strengths.map((text, index) => (
                  <li key={index}>{text}</li>
                ))}
              </ul>
            </div>
            <div className="feedback-box improve">
              <h4>
                <Target size={15} aria-hidden="true" />
                可以更好
              </h4>
              <ul>
                {item.evaluation.improvements.map((text, index) => (
                  <li key={index}>{text}</li>
                ))}
              </ul>
            </div>
          </div>
          {item.coach && item.coach.length > 0 && (
            <div className="coach-box">
              <div className="coach-title">
                <Lightbulb size={16} aria-hidden="true" />
                参考思路
              </div>
              <ul>
                {item.coach.map((text, index) => (
                  <li key={index}>{text}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </article>
  );
}

export function ReportView({
  archive,
  source,
  onOpenResume,
  onOpenMemory,
  onStartAgain,
}: ReportViewProps) {
  const { report } = archive;
  const role = ROLES[archive.role];
  const revision = archive.resumeRevision;
  const needsCheck = revision?.changes.filter((item) => item.needsCheck).length ?? 0;

  return (
    <main className="page-container report-page">
      <div className="report-toolbar">
        <button
          type="button"
          className="back-button"
          onClick={source === 'memory' ? onOpenMemory : onStartAgain}
        >
          <ArrowLeft size={16} aria-hidden="true" />
          {source === 'memory' ? '返回记忆库' : '返回开始页'}
        </button>
        <span className="archive-saved">
          <CheckCircle2 size={14} aria-hidden="true" />
          已自动归档
        </span>
        <button
          type="button"
          className="btn-secondary btn-small toolbar-export"
          onClick={() => downloadReportMarkdown(archive)}
        >
          <Download size={15} aria-hidden="true" />
          导出报告
        </button>
      </div>

      <section className={`report-hero tier-${report.verdict.tier}`}>
        <div className="score-wrap">
          <div className="score-ring">
            <svg viewBox="0 0 120 120" role="img" aria-label={`综合得分 ${report.overall} 分`}>
              <defs>
                <linearGradient id="score-gradient" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#f0b45a" />
                  <stop offset="100%" stopColor="#e59a2c" />
                </linearGradient>
              </defs>
              <circle cx="60" cy="60" r={RING_RADIUS} className="score-track" />
              <circle
                cx="60"
                cy="60"
                r={RING_RADIUS}
                className="score-progress"
                strokeDasharray={RING_CIRCUMFERENCE}
                strokeDashoffset={RING_CIRCUMFERENCE * (1 - report.overall / 100)}
                transform="rotate(-90 60 60)"
              />
            </svg>
            <div className="score-center">
              <span className="score-number">{report.overall}</span>
              <span className="score-total">/ 100</span>
            </div>
          </div>
          <span className="score-caption">本场综合得分</span>
        </div>

        <div className="report-hero-main">
          <div className="eyebrow">INTERVIEW REPORT · {formatDate(archive.createdAt)}</div>
          <div className="verdict-row">
            <span className={`verdict-badge tier-${report.verdict.tier}`}>{report.verdict.label}</span>
            <span className="hero-meta">
              {role.name} · {LEVEL_NAMES[archive.level]} · {ROUND_LABELS[archive.rounds]} ·{' '}
              {modeLabel(archive.mode)}
              {archive.interviewMode === 'video' ? ' · 视频面试' : ''}
            </span>
          </div>
          <h1>{report.verdict.headline}</h1>
          <p className="verdict-summary">{report.verdict.summary}</p>
          <div className="report-facts">
            <span>
              <Clock size={14} aria-hidden="true" />
              {formatDuration(report.durationSec)}
            </span>
            <span>
              <MessageSquareText size={14} aria-hidden="true" />
              完成 {report.completedRounds} / {report.plannedRounds} 轮 · {report.totalAnswers} 次作答
            </span>
            <span>
              <FileText size={14} aria-hidden="true" />
              约 {report.totalChars} 字
            </span>
            {report.earlyEnded && <span className="fact-tag warn">提前结束</span>}
            {report.aiSummaryUsed && (
              <span className="fact-tag ai">
                <Sparkles size={12} aria-hidden="true" />
                AI 复盘
              </span>
            )}
          </div>
        </div>
      </section>

      <div className="report-grid radar-layout">
        <section className="card radar-card">
          <div className="card-heading">
            <div>
              <span className="kicker">CAPABILITY MAP</span>
              <h2>能力图谱</h2>
            </div>
            <span className="card-note">五维评估</span>
          </div>
          <RadarChart dimensions={report.dimensions} />
        </section>

        <section className="card dimensions-card">
          <div className="card-heading">
            <div>
              <span className="kicker">DIMENSIONS</span>
              <h2>逐项解读</h2>
            </div>
            <span className="card-note">满分 100</span>
          </div>
          <div className="dimension-list">
            {report.dimensions.map((item) => (
              <div className="dimension-row" key={item.key}>
                <div className="dimension-head">
                  <div>
                    <strong>{DIMENSIONS[item.key].label}</strong>
                    <span>{DIMENSIONS[item.key].description}</span>
                  </div>
                  <b className={`dimension-score verdict-${item.verdict}`}>{item.score}</b>
                </div>
                <div className="dimension-track" aria-hidden="true">
                  <div
                    className={`dimension-fill verdict-${item.verdict}`}
                    style={{ width: `${Math.max(4, item.score)}%` }}
                  />
                </div>
                <p>{item.comment}</p>
              </div>
            ))}
          </div>
        </section>
      </div>

      <div className="report-two-col">
        <section className="card insight-card strengths-card">
          <div className="card-heading">
            <div>
              <span className="kicker">KEEP DOING</span>
              <h2>你做得好的地方</h2>
            </div>
            <span className="round-icon success">
              <CheckCircle2 size={18} aria-hidden="true" />
            </span>
          </div>
          <div className="insight-list">
            {report.strengths.map((item) => (
              <div className="insight-item" key={item.key}>
                <span className="insight-chip">{DIMENSIONS[item.key].shortLabel}</span>
                <h3>{item.title}</h3>
                <p>{item.detail}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="card insight-card gaps-card">
          <div className="card-heading">
            <div>
              <span className="kicker">BREAK THROUGH</span>
              <h2>下一步的突破口</h2>
            </div>
            <span className="round-icon warm">
              <Target size={18} aria-hidden="true" />
            </span>
          </div>
          <div className="insight-list">
            {report.gaps.map((item) => (
              <div className="insight-item" key={item.key}>
                <span className="insight-chip warm">{DIMENSIONS[item.key].shortLabel}</span>
                <h3>{item.title}</h3>
                <p>{item.detail}</p>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className="card next-steps-card">
        <div className="card-heading">
          <div>
            <span className="kicker">NEXT ROUND</span>
            <h2>下一次，这样练</h2>
          </div>
          <span className="round-icon neutral">
            <Brain size={18} aria-hidden="true" />
          </span>
        </div>
        <ol className="next-steps">
          {report.nextSteps.map((step, index) => (
            <li key={index}>
              <span>{String(index + 1).padStart(2, '0')}</span>
              <p>{step}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="resume-cta">
        <div className="resume-cta-icon" aria-hidden="true">
          <WandSparkles size={25} />
        </div>
        <div className="resume-cta-copy">
          <span className="kicker">RESUME, UPGRADED</span>
          <h2>简历，也该同步升级了。</h2>
          <p>
            {revision
              ? `已基于本场表现生成 ${revision.changes.length} 处修改对照、${revision.suggestions.length} 条建议${needsCheck ? `，其中 ${needsCheck} 处需要你核对或补充真实数据` : ''}。`
              : '已基于本场表现生成简历修改建议，去简历工坊查看。'}
          </p>
        </div>
        <button type="button" className="btn-primary resume-cta-button" onClick={onOpenResume}>
          查看简历修改稿
          <ArrowRight size={17} aria-hidden="true" />
        </button>
      </section>

      <section className="card review-card">
        <div className="card-heading review-heading">
          <div>
            <span className="kicker">ANSWER REVIEW</span>
            <h2>逐题复盘</h2>
          </div>
          <span className="card-note">共 {archive.answers.length} 次作答 · 点击展开</span>
        </div>
        <div className="review-list">
          {archive.answers.map((item, index) => (
            <ReviewItem key={item.id} item={item} defaultOpen={index === 0} />
          ))}
        </div>
      </section>

      <div className="report-bottom-actions">
        <button type="button" className="btn-secondary" onClick={onOpenMemory}>
          <Brain size={16} aria-hidden="true" />
          查看面试记忆
        </button>
        <button type="button" className="btn-primary" onClick={onStartAgain}>
          再练一场
          <ArrowRight size={16} aria-hidden="true" />
        </button>
      </div>

      <p className="report-disclaimer">
        本报告由「{archive.mode === 'ai' && report.generatedBy === 'ai' ? 'AI 增强' : '本地规则引擎'}」生成，用于面试练习与自我提升参考，不等同于真实企业的录用决定。记忆点：{archive.memoryNote}
      </p>
    </main>
  );
}

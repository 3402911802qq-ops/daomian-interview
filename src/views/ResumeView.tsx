import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileText,
  Lightbulb,
  LoaderCircle,
  Quote,
  Save,
  Sparkles,
  WandSparkles,
} from 'lucide-react';
import { DIMENSIONS, ROLES } from '../data/roles';
import { revisionContextLine } from '../engine/resume';
import {
  downloadRevisedResumeDocx,
} from '../lib/export';
import {
  copyToClipboard,
  downloadText,
  formatDate,
} from '../lib/utils';
import type {
  InterviewArchive,
  ResumeChange,
  ResumeSuggestion,
} from '../types';
import type { ToastTone } from '../components/Toast';

interface ResumeViewProps {
  archive: InterviewArchive | null;
  archives: InterviewArchive[];
  onSelectArchive: (id: string) => void;
  onSaveText: (id: string, text: string) => void;
  onBackToReport: () => void;
  onStart: () => void;
  onToast: (message: string, tone?: ToastTone) => void;
}

const CHANGE_KIND_LABEL: Record<ResumeChange['kind'], string> = {
  enrich: '写回面试结果',
  rewrite: '优化表达',
  target: '对齐目标岗位',
  placeholder: '待补充证据',
};

function tagClass(tag: ResumeSuggestion['tag']): string {
  if (tag === '高优先') return 'high';
  if (tag === '加分项') return 'bonus';
  return 'normal';
}

export function ResumeView({
  archive,
  archives,
  onSelectArchive,
  onSaveText,
  onBackToReport,
  onStart,
  onToast,
}: ResumeViewProps) {
  const revision = archive?.resumeRevision ?? null;
  const [draftText, setDraftText] = useState(revision?.revisedText ?? '');
  const [dirty, setDirty] = useState(false);
  const [exporting, setExporting] = useState(false);
  const activeId = archive?.id ?? null;

  useEffect(() => {
    setDraftText(revision?.revisedText ?? '');
    setDirty(false);
    // 仅在切换面试档案时重置编辑器；同一档案的 AI 后台更新由下方 effect 处理。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId]);

  useEffect(() => {
    if (!dirty && revision) setDraftText(revision.revisedText);
  }, [dirty, revision]);

  const needsCheck = useMemo(
    () => revision?.changes.filter((item) => item.needsCheck).length ?? 0,
    [revision],
  );

  if (!archive || !revision) {
    return (
      <main className="page-container resume-page">
        <div className="page-heading">
          <div>
            <span className="kicker">RESUME STUDIO</span>
            <h1>简历工坊</h1>
            <p>把面试里的高光，变成简历上的证据。</p>
          </div>
        </div>
        <section className="resume-empty">
          <div className="resume-empty-art" aria-hidden="true">
            <span className="paper-sheet back" />
            <span className="paper-sheet front">
              <i />
              <i />
              <i className="short" />
              <i />
              <i className="accent" />
              <i className="short" />
            </span>
            <span className="resume-empty-spark">
              <WandSparkles size={22} />
            </span>
          </div>
          <span className="kicker">NO INTERVIEW YET</span>
          <h2>先完成一场面试，再来改简历。</h2>
          <p>
            我们会根据你的真实回答找出简历里缺什么、哪些高光还没有写上去，再给你一份可继续编辑的改写稿和具体建议。
          </p>
          <button type="button" className="btn-primary" onClick={onStart}>
            开始第一场面试
            <ArrowRight size={17} aria-hidden="true" />
          </button>
          <div className="resume-empty-points">
            <span>
              <CheckCircle2 size={15} aria-hidden="true" />
              不虚构数字与职责
            </span>
            <span>
              <CheckCircle2 size={15} aria-hidden="true" />
              待补充处清晰标记
            </span>
            <span>
              <CheckCircle2 size={15} aria-hidden="true" />
              支持导出 Word
            </span>
          </div>
        </section>
      </main>
    );
  }

  const role = ROLES[archive.role];
  const datePart = formatDate(archive.createdAt, false).replace(/[^0-9]/g, '');
  const filenameBase = `改写版简历-${role.shortName}-${datePart}`;
  const targetGapLabels = archive.report.gaps.map((gap) => DIMENSIONS[gap.key].shortLabel);

  const handleSave = () => {
    if (!draftText.trim()) {
      onToast('改写稿不能为空，请先补充内容。', 'warning');
      return;
    }
    onSaveText(archive.id, draftText);
    setDirty(false);
    onToast('修改已保存，导出时会使用当前版本。', 'success');
  };

  const handleCopy = async () => {
    const ok = await copyToClipboard(draftText);
    onToast(ok ? '改写稿已复制到剪贴板。' : '复制失败，请手动选中文本复制。', ok ? 'success' : 'error');
  };

  const handleDownloadMarkdown = () => {
    downloadText(`${filenameBase}.md`, draftText, 'text/markdown;charset=utf-8');
    onToast('已导出 Markdown 版本。', 'success');
  };

  const handleDownloadDocx = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      await downloadRevisedResumeDocx(draftText, `${filenameBase}.docx`);
      onToast('Word 简历已导出，【】中的占位内容会以橙色标记。', 'success');
    } catch {
      onToast('导出 Word 失败，请稍后重试或先导出 Markdown。', 'error');
    } finally {
      setExporting(false);
    }
  };

  return (
    <main className="page-container resume-page">
      <div className="resume-topline">
        <button type="button" className="back-button" onClick={onBackToReport}>
          <ArrowLeft size={16} aria-hidden="true" />
          返回本场评估报告
        </button>
      </div>

      <div className="page-heading resume-heading">
        <div>
          <span className="kicker">RESUME STUDIO</span>
          <h1>简历工坊</h1>
          <p>把面试里的高光，变成简历上的证据。</p>
        </div>
        <div className="heading-actions">
          <button type="button" className="btn-ghost btn-small" onClick={() => void handleCopy()}>
            <Copy size={15} aria-hidden="true" />
            复制
          </button>
          <button type="button" className="btn-ghost btn-small" onClick={handleDownloadMarkdown}>
            <Download size={15} aria-hidden="true" />
            Markdown
          </button>
          <button
            type="button"
            className="btn-primary btn-small"
            onClick={() => void handleDownloadDocx()}
            disabled={exporting}
          >
            {exporting ? <LoaderCircle size={15} className="spin" /> : <FileText size={15} aria-hidden="true" />}
            {exporting ? '正在导出…' : '导出 Word'}
          </button>
        </div>
      </div>

      <section className="resume-context">
        <div className="context-score">
          <strong>{archive.report.overall}</strong>
          <small>本场得分</small>
        </div>
        <div className="context-main">
          <div className="context-tags">
            <span className="context-role">{role.name}</span>
            <span>{formatDate(archive.createdAt)}</span>
            <span className={`revision-source ${revision.generatedBy === 'ai' ? 'is-ai' : ''}`}>
              {revision.generatedBy === 'ai' ? (
                <>
                  <Sparkles size={12} aria-hidden="true" />
                  AI 改写
                </>
              ) : (
                '本地引擎改写'
              )}
            </span>
          </div>
          <p>{revisionContextLine(revision)}</p>
          <div className="context-stats">
            <span>修改 {revision.changes.length} 处</span>
            <span>建议 {revision.suggestions.length} 条</span>
            <span className={needsCheck > 0 ? 'warn' : ''}>待核实 {needsCheck} 处</span>
            <span>重点改进：{targetGapLabels.join('、')}</span>
          </div>
        </div>
        {archives.length > 1 && (
          <label className="archive-select">
            <span>切换依据的面试</span>
            <select value={archive.id} onChange={(event) => onSelectArchive(event.target.value)}>
              {archives.map((item) => (
                <option key={item.id} value={item.id}>
                  {formatDate(item.createdAt, false)} · {ROLES[item.role].shortName} · {item.report.overall} 分
                </option>
              ))}
            </select>
          </label>
        )}
      </section>

      <div className="resume-grid">
        <section className="card changes-panel">
          <div className="card-heading">
            <div>
              <span className="kicker">WHAT CHANGED</span>
              <h2>改了什么</h2>
            </div>
            <span className="card-note">{revision.changes.length} 处对照</span>
          </div>
          {revision.changes.length === 0 ? (
            <div className="changes-empty">
              <CheckCircle2 size={20} aria-hidden="true" />
              <p>这份简历的结构和表达已经比较扎实，本场没有逐句改动。建议重点看右侧建议，把面试里新补充的证据写进去。</p>
            </div>
          ) : (
            <div className="change-list">
              {revision.changes.map((change) => (
                <article className={`change-card kind-${change.kind}`} key={change.id}>
                  <div className="change-top">
                    <span className={`change-kind kind-${change.kind}`}>
                      {CHANGE_KIND_LABEL[change.kind]}
                    </span>
                    {change.needsCheck && (
                      <span className="needs-check">
                        <AlertCircle size={13} aria-hidden="true" />
                        待核实
                      </span>
                    )}
                  </div>
                  <div className="change-before">
                    <span>原文</span>
                    <p>{change.before}</p>
                  </div>
                  <div className="change-arrow" aria-hidden="true">
                    <ArrowDown size={15} />
                  </div>
                  <div className="change-after">
                    <span>改为</span>
                    <p>{change.after}</p>
                  </div>
                  <p className="change-reason">
                    <Lightbulb size={14} aria-hidden="true" />
                    {change.reason}
                  </p>
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="card editor-panel">
          <div className="editor-head">
            <div>
              <span className="kicker">YOUR NEW RESUME</span>
              <h2>改写稿</h2>
            </div>
            <span className={`save-state ${dirty ? 'is-dirty' : ''}`}>
              {dirty ? (
                <>
                  <AlertCircle size={13} aria-hidden="true" />
                  有未保存修改
                </>
              ) : (
                <>
                  <Check size={13} aria-hidden="true" />
                  已保存
                </>
              )}
            </span>
          </div>
          <div className="editor-notice">
            <AlertCircle size={15} aria-hidden="true" />
            <p>
              <strong>【】</strong> 内是待补充信息，请用真实数据替换；写入的经历与数字来自你的简历或本场面试回答，请再次核对口径与个人贡献，不要虚构。
            </p>
          </div>
          <textarea
            className="resume-editor"
            value={draftText}
            onChange={(event) => {
              setDraftText(event.target.value);
              setDirty(event.target.value !== revision.revisedText);
            }}
            spellCheck={false}
            aria-label="简历改写稿，可直接编辑"
          />
          <div className="editor-foot">
            <span>{Array.from(draftText).length} 字 · 可直接在左侧修改后保存</span>
            <button type="button" className="btn-primary btn-small" onClick={handleSave} disabled={!dirty}>
              <Save size={15} aria-hidden="true" />
              保存修改
            </button>
          </div>
        </section>
      </div>

      <div className="resume-lower-grid">
        <section className="card suggestions-panel">
          <div className="card-heading">
            <div>
              <span className="kicker">ADVICE</span>
              <h2>给你的建议</h2>
            </div>
            <span className="card-note">结合本场面试表现</span>
          </div>
          <div className="suggestion-list">
            {revision.suggestions.map((item, index) => (
              <article className="suggestion-item" key={item.id}>
                <span className="suggestion-index">{String(index + 1).padStart(2, '0')}</span>
                <div className="suggestion-body">
                  <div className="suggestion-title-row">
                    <h3>{item.title}</h3>
                    <span className={`suggestion-tag tag-${tagClass(item.tag)}`}>{item.tag}</span>
                  </div>
                  <p>{item.detail}</p>
                </div>
              </article>
            ))}
          </div>
        </section>

        <div className="resume-side">
          <section className="card keyword-panel">
            <div className="card-heading compact">
              <div>
                <span className="kicker">JOB KEYWORDS</span>
                <h2>岗位关键词</h2>
              </div>
            </div>
            <div className="keyword-group">
              <span className="keyword-label">原简历已出现</span>
              <div className="keyword-chips">
                {revision.matchedKeywords.length > 0 ? (
                  revision.matchedKeywords.map((keyword) => (
                    <span className="keyword-chip matched" key={keyword}>
                      <Check size={12} aria-hidden="true" />
                      {keyword}
                    </span>
                  ))
                ) : (
                  <span className="muted-text">暂未匹配到岗位关键词</span>
                )}
              </div>
            </div>
            <div className="keyword-group">
              <span className="keyword-label">原简历未出现，可结合真实经历补充</span>
              <div className="keyword-chips">
                {revision.missingKeywords.length > 0 ? (
                  revision.missingKeywords.map((keyword) => (
                    <span className="keyword-chip missing" key={keyword}>
                      {keyword}
                    </span>
                  ))
                ) : (
                  <span className="muted-text">目标岗位关键词覆盖得不错</span>
                )}
              </div>
            </div>
            <p className="keyword-note">
              关键词只是筛选线索。只补充你真实做过、能讲出例子的内容，不要把不熟悉的词堆进技能栏。
            </p>
          </section>

          <section className="card evidence-panel">
            <div className="card-heading compact">
              <div>
                <span className="kicker">INTERVIEW GEMS</span>
                <h2>面试高光素材</h2>
              </div>
              <Quote size={18} aria-hidden="true" className="quote-icon" />
            </div>
            {revision.evidenceToAdd.length > 0 ? (
              <>
                <p className="evidence-lead">这些带数字的结果你在面试里提到过，但还没有写进简历：</p>
                <ul className="evidence-list">
                  {revision.evidenceToAdd.map((item, index) => (
                    <li key={index}>{item}</li>
                  ))}
                </ul>
                <p className="keyword-note">挑选与目标岗位最相关的 1–2 条，补到对应经历下即可。</p>
              </>
            ) : (
              <div className="evidence-done">
                <CheckCircle2 size={18} aria-hidden="true" />
                <p>本场带数字的结果已经尽量写回简历，没有遗留的高光素材。</p>
              </div>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}

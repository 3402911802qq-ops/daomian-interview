import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Header } from './components/Header';
import { SettingsModal } from './components/SettingsModal';
import { Toast, type ToastState, type ToastTone } from './components/Toast';
import { MemoryView } from './views/MemoryView';
import { InterviewView } from './views/InterviewView';
import { ReportView } from './views/ReportView';
import { ResumeView } from './views/ResumeView';
import { SetupView } from './views/SetupView';
import { VideoInterviewView } from './views/VideoInterviewView';
import {
  applyReportEnhancement,
  generateAiReportEnhancement,
  generateAiResumeRevision,
  isAiConfigured,
} from './engine/ai';
import { startInterview } from './engine/interview';
import { buildMemoryProfile } from './engine/memory';
import { buildReport } from './engine/report';
import { buildLocalResumeRevision } from './engine/resume';
import {
  DEFAULT_SETTINGS,
  clearActiveInterview,
  loadActiveInterview,
  loadArchives,
  loadSettings,
  saveActiveInterview,
  saveArchives,
  saveSettings,
} from './lib/storage';
import type {
  ActiveInterview,
  AiSettings,
  AppView,
  InterviewArchive,
  InterviewConfig,
} from './types';

type ReportSource = 'fresh' | 'memory';

export default function App() {
  const [boot] = useState(() => {
    const restored = loadActiveInterview();
    return {
      active: restored,
      view: (restored ? 'interview' : 'setup') as AppView,
    };
  });
  const [view, setView] = useState<AppView>(boot.view);
  const [active, setActive] = useState<ActiveInterview | null>(boot.active);
  const [archives, setArchives] = useState<InterviewArchive[]>(() => loadArchives());
  const [settings, setSettings] = useState<AiSettings>(() => loadSettings());
  const [selectedArchiveId, setSelectedArchiveId] = useState<string | null>(null);
  const [reportSource, setReportSource] = useState<ReportSource>('fresh');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);

  const profile = useMemo(() => buildMemoryProfile(archives), [archives]);
  const selectedArchive = useMemo(
    () => archives.find((item) => item.id === selectedArchiveId) ?? archives[0] ?? null,
    [archives, selectedArchiveId],
  );
  const aiConfigured = isAiConfigured(settings);

  const showToast = useCallback((message: string, tone: ToastTone = 'info') => {
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToast({ id, message, tone });
    const ttl = tone === 'error' || tone === 'warning' ? 6500 : 4000;
    toastTimer.current = window.setTimeout(() => {
      setToast((current) => (current?.id === id ? null : current));
    }, ttl);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
    };
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [view]);

  useEffect(() => {
    if (view === 'interview' && active) saveActiveInterview(active);
  }, [active, view]);

  const updateArchives = useCallback(
    (updater: (previous: InterviewArchive[]) => InterviewArchive[]) => {
      setArchives((previous) => {
        const next = updater(previous);
        try {
          saveArchives(next);
        } catch {
          showToast(
            '本地存储空间不足，最新记录可能没有成功写入。请先导出备份，再删除部分旧记录。',
            'error',
          );
        }
        return next;
      });
    },
    [showToast],
  );

  const handleStart = useCallback(
    (config: InterviewConfig) => {
      const session = startInterview(config, profile);
      setActive(session);
      setReportSource('fresh');
      setView('interview');
      saveActiveInterview(session);
    },
    [profile],
  );

  const handleComplete = useCallback(
    async (session: ActiveInterview, options?: { skipAi?: boolean }) => {
      const endedAt = Date.now();
      const baseReport = buildReport(session, { endedAt });
      let finalReport = baseReport;
      let skipAi =
        Boolean(options?.skipAi) ||
        session.config.mode !== 'ai' ||
        !isAiConfigured(settings);

      if (!skipAi) {
        try {
          const enhancement = await generateAiReportEnhancement(settings, {
            config: session.config,
            answers: session.answers,
            report: baseReport,
          });
          finalReport = applyReportEnhancement(baseReport, enhancement);
        } catch (error) {
          skipAi = true;
          const detail = error instanceof Error ? error.message : '未知错误';
          showToast(`AI 复盘没有完成，已使用本地评估报告：${detail}`, 'warning');
        }
      }

      const createdAt = new Date().toISOString();
      const localRevision = buildLocalResumeRevision({
        resume: session.config.resume,
        role: session.config.role,
        answers: session.answers,
        report: finalReport,
        createdAt,
      });

      const archive: InterviewArchive = {
        id: session.id,
        createdAt,
        role: session.config.role,
        level: session.config.level,
        rounds: session.config.rounds,
        mode: session.config.mode,
        interviewMode: session.config.interviewMode === 'video' ? 'video' : 'text',
        durationSec: Math.max(1, Math.round((endedAt - session.startedAt) / 1000)),
        resume: session.config.resume,
        messages: session.messages,
        answers: session.answers,
        report: finalReport,
        memoryNote: finalReport.memoryNote,
        resumeRevision: localRevision,
      };

      updateArchives((previous) => [archive, ...previous.filter((item) => item.id !== archive.id)]);
      clearActiveInterview();
      setActive(null);
      setSelectedArchiveId(archive.id);
      setReportSource('fresh');
      setView('report');

      if (!skipAi) {
        // 先让候选人看到报告，再在后台用 AI 精修简历表达；失败时保留本地改写稿。
        void (async () => {
          try {
            const aiRevision = await generateAiResumeRevision(settings, {
              resume: session.config.resume,
              role: session.config.role,
              level: session.config.level,
              answers: session.answers,
              report: finalReport,
              createdAt,
            });
            updateArchives((previous) =>
              previous.map((item) =>
                item.id === archive.id ? { ...item, resumeRevision: aiRevision } : item,
              ),
            );
            showToast('AI 简历改写已完成，可以到简历工坊查看。', 'success');
          } catch (error) {
            const detail = error instanceof Error ? error.message : '未知错误';
            showToast(`AI 简历改写没有完成，已保留本地改写稿：${detail}`, 'warning');
          }
        })();
      }
    },
    [settings, showToast, updateArchives],
  );

  const handleOpenArchive = useCallback((archive: InterviewArchive) => {
    setSelectedArchiveId(archive.id);
    setReportSource('memory');
    setView('report');
  }, []);

  const handleDeleteArchive = useCallback(
    (id: string) => {
      updateArchives((previous) => previous.filter((item) => item.id !== id));
      setSelectedArchiveId((current) => (current === id ? null : current));
    },
    [updateArchives],
  );

  const handleClearAll = useCallback(() => {
    updateArchives(() => []);
    setSelectedArchiveId(null);
  }, [updateArchives]);

  const handleSaveResumeText = useCallback(
    (id: string, text: string) => {
      updateArchives((previous) =>
        previous.map((item) =>
          item.id === id
            ? {
                ...item,
                resumeRevision: {
                  ...item.resumeRevision,
                  revisedText: text,
                },
              }
            : item,
        ),
      );
    },
    [updateArchives],
  );

  const handleSaveSettings = useCallback(
    (next: AiSettings) => {
      setSettings(next);
      saveSettings(next);
      setSettingsOpen(false);
      showToast(
        isAiConfigured(next)
          ? 'AI 配置已保存到当前浏览器，可以在开始面试时启用 AI 增强。'
          : '配置已保存。',
        'success',
      );
    },
    [showToast],
  );

  const handleClearSettings = useCallback(() => {
    const empty = { ...DEFAULT_SETTINGS };
    setSettings(empty);
    saveSettings(empty);
    setSettingsOpen(false);
    showToast('AI 配置已清除，之后将默认使用本地引擎。', 'success');
  }, [showToast]);

  const handleNavigate = useCallback((nextView: AppView) => {
    setView(nextView);
  }, []);

  const interviewActive = view === 'interview' && active !== null;

  let content: ReactNode;
  if (view === 'interview' && active) {
    content =
      active.config.interviewMode === 'video' ? (
        <VideoInterviewView
          session={active}
          settings={settings}
          onSessionChange={setActive}
          onComplete={handleComplete}
          onToast={showToast}
          onCancelSetup={() => {
            setActive(null);
            clearActiveInterview();
            setView('setup');
          }}
        />
      ) : (
        <InterviewView
          session={active}
          settings={settings}
          onSessionChange={setActive}
          onComplete={handleComplete}
          onToast={showToast}
        />
      );
  } else if (view === 'report' && selectedArchive) {
    content = (
      <ReportView
        archive={selectedArchive}
        source={reportSource}
        onOpenResume={() => setView('resume')}
        onOpenMemory={() => setView('memory')}
        onStartAgain={() => setView('setup')}
      />
    );
  } else if (view === 'memory') {
    content = (
      <MemoryView
        archives={archives}
        profile={profile}
        onOpenArchive={handleOpenArchive}
        onDelete={handleDeleteArchive}
        onClearAll={handleClearAll}
        onStart={() => setView('setup')}
        onToast={showToast}
      />
    );
  } else if (view === 'resume') {
    content = (
      <ResumeView
        archive={selectedArchive}
        archives={archives}
        onSelectArchive={setSelectedArchiveId}
        onSaveText={handleSaveResumeText}
        onBackToReport={() => setView('report')}
        onStart={() => setView('setup')}
        onToast={showToast}
      />
    );
  } else {
    content = (
      <SetupView
        settings={settings}
        profile={profile}
        onStart={handleStart}
        onOpenSettings={() => setSettingsOpen(true)}
        onToast={showToast}
      />
    );
  }

  return (
    <div className={`app view-${view}`}>
      <Header
        view={view}
        archiveCount={archives.length}
        interviewActive={interviewActive}
        aiConfigured={aiConfigured}
        onNavigate={handleNavigate}
        onOpenSettings={() => setSettingsOpen(true)}
      />
      {content}
      {settingsOpen && (
        <SettingsModal
          settings={settings}
          onClose={() => setSettingsOpen(false)}
          onSave={handleSaveSettings}
          onClear={handleClearSettings}
        />
      )}
      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}

import { FileText, History, MessageSquareText, Settings, Sparkles } from 'lucide-react';
import type { AppView } from '../types';

interface HeaderProps {
  view: AppView;
  archiveCount: number;
  interviewActive: boolean;
  aiConfigured: boolean;
  onNavigate: (view: AppView) => void;
  onOpenSettings: () => void;
}

const NAV_ITEMS: { view: AppView; label: string; icon: typeof MessageSquareText }[] = [
  { view: 'setup', label: '开始面试', icon: MessageSquareText },
  { view: 'memory', label: '记忆库', icon: History },
  { view: 'resume', label: '简历工坊', icon: FileText },
];

export function Header({
  view,
  archiveCount,
  interviewActive,
  aiConfigured,
  onNavigate,
  onOpenSettings,
}: HeaderProps) {
  const activeNav = view === 'report' || view === 'interview' ? 'memory' : view;

  return (
    <header className="app-header">
      <div className="header-inner">
        <button
          type="button"
          className="brand"
          onClick={() => onNavigate('setup')}
          aria-label="到面首页"
          disabled={interviewActive}
        >
          <span className="brand-mark" aria-hidden="true">
            到
            <i />
          </span>
          <span className="brand-copy">
            <span className="brand-name">到面</span>
            <span className="brand-sub">O2O 面试模拟器</span>
          </span>
        </button>

        {interviewActive ? (
          <div className="header-focus">
            <span className="pulse-dot" />
            面试进行中
          </div>
        ) : (
          <nav className="main-nav" aria-label="主导航">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.view}
                  type="button"
                  className={`nav-item ${activeNav === item.view ? 'is-active' : ''}`}
                  aria-current={activeNav === item.view ? 'page' : undefined}
                  onClick={() => onNavigate(item.view)}
                >
                  <Icon size={16} strokeWidth={1.9} aria-hidden="true" />
                  <span>{item.label}</span>
                  {item.view === 'memory' && archiveCount > 0 && (
                    <span className="nav-count" aria-label={`${archiveCount} 场归档`}>
                      {archiveCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        )}

        <div className="header-actions">
          {aiConfigured && (
            <span className="ai-ready" title="AI 增强已配置，可在开始面试时选择启用">
              <Sparkles size={13} aria-hidden="true" />
              AI 已就绪
            </span>
          )}
          <button
            type="button"
            className="icon-button"
            onClick={onOpenSettings}
            aria-label="AI 增强设置"
            title="AI 增强设置"
          >
            <Settings size={19} strokeWidth={1.8} />
          </button>
        </div>
      </div>
    </header>
  );
}

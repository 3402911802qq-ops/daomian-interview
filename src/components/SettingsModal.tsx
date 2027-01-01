import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  LoaderCircle,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import {
  AI_PRESETS,
  isAiConfigured,
  testAiConnection,
} from '../engine/ai';
import type { AiSettings } from '../types';

interface SettingsModalProps {
  settings: AiSettings;
  onClose: () => void;
  onSave: (settings: AiSettings) => void;
  onClear: () => void;
}

interface TestState {
  tone: 'success' | 'error';
  message: string;
}

export function SettingsModal({ settings, onClose, onSave, onClear }: SettingsModalProps) {
  const [draft, setDraft] = useState<AiSettings>(settings);
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testState, setTestState] = useState<TestState | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', handleKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  const update = (field: keyof AiSettings, value: string) => {
    setDraft((current) => ({ ...current, [field]: value }));
    setError('');
    setTestState(null);
  };

  const applyPreset = (preset: (typeof AI_PRESETS)[number]) => {
    setDraft((current) => ({
      ...current,
      baseUrl: preset.baseUrl,
      model: preset.model,
    }));
    setError('');
    setTestState(null);
  };

  const handleTest = async () => {
    if (!isAiConfigured(draft)) {
      setTestState({ tone: 'error', message: '请先填写完整的 Base URL、模型和 API Key。' });
      return;
    }
    setTesting(true);
    setTestState(null);
    try {
      const reply = await testAiConnection(draft);
      setTestState({
        tone: 'success',
        message: `连接成功，模型回复：${reply || 'OK'}`,
      });
    } catch (err) {
      setTestState({
        tone: 'error',
        message: err instanceof Error ? err.message : '连接失败，请检查配置。',
      });
    } finally {
      setTesting(false);
    }
  };

  const handleSave = () => {
    const hasAny = draft.baseUrl.trim() || draft.model.trim() || draft.apiKey.trim();
    if (hasAny && !isAiConfigured(draft)) {
      setError('请把 Base URL、模型和 API Key 填写完整；如果不想使用 AI，请点击“清除配置”。');
      return;
    }
    onSave({
      baseUrl: draft.baseUrl.trim(),
      model: draft.model.trim(),
      apiKey: draft.apiKey.trim(),
    });
  };

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="modal-card settings-card" role="dialog" aria-modal="true" aria-labelledby="settings-title">
        <button type="button" className="modal-close" onClick={onClose} aria-label="关闭设置">
          <X size={18} />
        </button>
        <div className="modal-heading">
          <span className="modal-icon">
            <Sparkles size={20} />
          </span>
          <div>
            <span className="kicker">OPTIONAL · AI ENHANCEMENT</span>
            <h2 id="settings-title">连接你自己的 AI 模型</h2>
          </div>
        </div>
        <p className="modal-lead">
          不配置也能完整使用。启用 AI 增强后，面试官会生成更自然的反馈和追问，并基于完整对话优化复盘与简历表达。
        </p>

        <div className="preset-row" aria-label="快速填入服务商模板">
          <span className="field-hint">填入模板</span>
          {AI_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className={`preset-chip ${draft.baseUrl === preset.baseUrl ? 'is-selected' : ''}`}
              onClick={() => applyPreset(preset)}
              title={preset.note}
            >
              {preset.name}
            </button>
          ))}
        </div>

        <div className="settings-form">
          <label className="field">
            <span>API Base URL</span>
            <input
              type="url"
              value={draft.baseUrl}
              onChange={(event) => update('baseUrl', event.target.value)}
              placeholder="https://api.deepseek.com/v1"
              autoComplete="off"
              spellCheck={false}
            />
            <small>需兼容 OpenAI Chat Completions，一般以 /v1 结尾。</small>
          </label>
          <label className="field">
            <span>模型名称</span>
            <input
              type="text"
              value={draft.model}
              onChange={(event) => update('model', event.target.value)}
              placeholder="deepseek-chat"
              autoComplete="off"
              spellCheck={false}
            />
            <small>模板中的模型名仅作示例，请以服务商当前可用模型为准。</small>
          </label>
          <label className="field">
            <span>API Key</span>
            <div className="secret-input">
              <KeyRound size={16} aria-hidden="true" />
              <input
                type={showKey ? 'text' : 'password'}
                value={draft.apiKey}
                onChange={(event) => update('apiKey', event.target.value)}
                placeholder="sk-..."
                autoComplete="new-password"
                spellCheck={false}
              />
              <button
                type="button"
                className="secret-toggle"
                onClick={() => setShowKey((value) => !value)}
                aria-label={showKey ? '隐藏 API Key' : '显示 API Key'}
                title={showKey ? '隐藏 Key' : '显示 Key'}
              >
                {showKey ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </label>
        </div>

        <div className="privacy-note">
          <ShieldCheck size={17} aria-hidden="true" />
          <p>
            Key 只保存在当前浏览器，不会上传到本项目的服务器。AI 模式下，简历与回答会由浏览器直接发送给你配置的服务商；本地引擎模式不向外发送任何内容。
          </p>
        </div>

        {testState && (
          <div className={`inline-status ${testState.tone}`} role="status">
            {testState.tone === 'success' && <CheckCircle2 size={16} aria-hidden="true" />}
            <span>{testState.message}</span>
          </div>
        )}
        {error && (
          <div className="inline-status error" role="alert">
            {error}
          </div>
        )}

        <div className="modal-footer settings-footer">
          <div className="footer-left">
            <button
              type="button"
              className="btn-secondary btn-small"
              onClick={handleTest}
              disabled={testing}
            >
              {testing ? <LoaderCircle size={15} className="spin" /> : null}
              {testing ? '正在测试…' : '测试连接'}
            </button>
            {(settings.apiKey || draft.apiKey) && (
              <button type="button" className="text-button subtle" onClick={onClear}>
                清除配置
              </button>
            )}
          </div>
          <div className="footer-right">
            <button type="button" className="btn-ghost" onClick={onClose}>
              取消
            </button>
            <button type="button" className="btn-primary" onClick={handleSave}>
              保存配置
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

import type { ActiveInterview, AiSettings, InterviewArchive } from '../types';

export const ARCHIVES_KEY = 'daomian.archives.v1';
export const SETTINGS_KEY = 'daomian.settings.v1';
export const ACTIVE_KEY = 'daomian.active.v1';

function canUseStorage(): boolean {
  try {
    return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
  } catch {
    return false;
  }
}

export function loadArchives(): InterviewArchive[] {
  if (!canUseStorage()) return [];
  try {
    const raw = window.localStorage.getItem(ARCHIVES_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return (parsed as InterviewArchive[])
      .filter(
        (item) =>
          item &&
          typeof item.id === 'string' &&
          typeof item.createdAt === 'string' &&
          item.report &&
          typeof item.report.overall === 'number' &&
          Array.isArray(item.answers),
      )
      .map((item) => ({
        ...item,
        interviewMode: item.interviewMode === 'video' ? ('video' as const) : ('text' as const),
      }))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  } catch {
    return [];
  }
}

export function saveArchives(archives: InterviewArchive[]): void {
  if (!canUseStorage()) return;
  window.localStorage.setItem(ARCHIVES_KEY, JSON.stringify(archives));
}

export const DEFAULT_SETTINGS: AiSettings = {
  baseUrl: '',
  model: '',
  apiKey: '',
};

export function loadSettings(): AiSettings {
  if (!canUseStorage()) return { ...DEFAULT_SETTINGS };
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<AiSettings>;
    return {
      baseUrl: typeof parsed.baseUrl === 'string' ? parsed.baseUrl : '',
      model: typeof parsed.model === 'string' ? parsed.model : '',
      apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : '',
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: AiSettings): void {
  if (!canUseStorage()) return;
  window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

export function loadActiveInterview(): ActiveInterview | null {
  if (!canUseStorage()) return null;
  try {
    const raw = window.localStorage.getItem(ACTIVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ActiveInterview;
    if (
      parsed &&
      typeof parsed.id === 'string' &&
      parsed.config &&
      Array.isArray(parsed.plan) &&
      parsed.plan.length > 0 &&
      Array.isArray(parsed.messages) &&
      Array.isArray(parsed.answers) &&
      typeof parsed.roundIndex === 'number' &&
      parsed.pendingPrompt !== undefined
    ) {
      return {
        ...parsed,
        config: {
          ...parsed.config,
          interviewMode: parsed.config.interviewMode === 'video' ? 'video' : 'text',
        },
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveActiveInterview(session: ActiveInterview): void {
  if (!canUseStorage()) return;
  try {
    window.localStorage.setItem(ACTIVE_KEY, JSON.stringify(session));
  } catch {
    // 进行中的草稿无法写入时不阻断面试，正式归档时仍会单独提示存储异常。
  }
}

export function clearActiveInterview(): void {
  if (!canUseStorage()) return;
  try {
    window.localStorage.removeItem(ACTIVE_KEY);
  } catch {
    // ignore
  }
}

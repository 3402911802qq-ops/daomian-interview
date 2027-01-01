import {
  DIMENSIONS,
  DIMENSION_LIST,
  LEVEL_NAMES,
  ROLES,
} from '../data/roles';
import {
  DIMENSION_KEYS,
  type AiSettings,
  type AnswerEvaluation,
  type DimensionKey,
  type Focus,
  type InterviewArchive,
  type InterviewConfig,
  type InterviewReport,
  type MemoryProfile,
  type QAItem,
  type ReportGap,
  type ReportStrength,
  type ResumeChange,
  type ResumeRevision,
  type ResumeSuggestion,
  type VerdictTier,
} from '../types';
import { clamp, createId } from '../lib/utils';
import { buildLocalResumeRevision, extractResultClauses } from './resume';
import { extractMetricExpressions, evaluateAnswer } from './evaluate';

export interface AiPreset {
  id: string;
  name: string;
  baseUrl: string;
  model: string;
  note: string;
}

export const AI_PRESETS: AiPreset[] = [
  {
    id: 'deepseek',
    name: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    model: 'deepseek-chat',
    note: '国内访问友好，OpenAI 兼容接口。',
  },
  {
    id: 'openai',
    name: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
    note: '使用 OpenAI 官方接口，需要可访问的网络。',
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    model: 'openai/gpt-4o-mini',
    note: '一个 Key 调用多家模型，模型名可自行替换。',
  },
];

export type ChatRole = 'system' | 'user' | 'assistant';
export interface ChatMessagePayload {
  role: ChatRole;
  content: string;
}

export function isAiConfigured(settings: AiSettings | null | undefined): boolean {
  return Boolean(settings?.baseUrl?.trim() && settings?.model?.trim() && settings?.apiKey?.trim());
}

export function chatCompletionsUrl(baseUrl: string): string {
  const trimmed = baseUrl.trim().replace(/\/+$/, '');
  if (/\/chat\/completions$/i.test(trimmed)) return trimmed;
  return `${trimmed}/chat/completions`;
}

export class AiRequestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AiRequestError';
  }
}

/** 调用任意 OpenAI Chat Completions 兼容接口。 */
export async function requestChat(
  settings: AiSettings,
  messages: ChatMessagePayload[],
  options: { temperature?: number; maxTokens?: number; timeoutMs?: number } = {},
): Promise<string> {
  if (!isAiConfigured(settings)) {
    throw new AiRequestError('还没有完成 AI 配置，请先填写 Base URL、模型和 API Key。');
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? 60000);
  let response: Response;
  try {
    response = await fetch(chatCompletionsUrl(settings.baseUrl), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${settings.apiKey.trim()}`,
      },
      body: JSON.stringify({
        model: settings.model.trim(),
        messages,
        temperature: options.temperature ?? 0.35,
        max_tokens: options.maxTokens ?? 900,
        stream: false,
      }),
      signal: controller.signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new AiRequestError('AI 服务响应超时，请稍后重试或换一个更快的模型。');
    }
    throw new AiRequestError(
      '无法连接到 AI 服务。请检查 Base URL、网络，或确认服务商允许浏览器跨域调用。',
    );
  } finally {
    clearTimeout(timeout);
  }

  let payload: unknown = null;
  const text = await response.text();
  try {
    payload = JSON.parse(text);
  } catch {
    payload = null;
  }
  if (!response.ok) {
    const detail =
      payload && typeof payload === 'object'
        ? ((payload as { error?: { message?: string } }).error?.message ?? text.slice(0, 180))
        : text.slice(0, 180);
    throw new AiRequestError(`AI 服务返回 ${response.status}${detail ? `：${detail}` : ''}`);
  }
  const content = (payload as { choices?: { message?: { content?: string } }[] } | null)
    ?.choices?.[0]?.message?.content;
  if (typeof content !== 'string' || !content.trim()) {
    throw new AiRequestError('AI 返回了空内容，请检查模型名称或服务配置。');
  }
  return content.trim();
}

/** 从模型输出里稳健地提取 JSON 对象（兼容 ```json 代码块与前后说明文字）。 */
export function extractJson<T = unknown>(raw: string): T {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = (fenced ? fenced[1] : raw).trim();
  try {
    return JSON.parse(candidate) as T;
  } catch {
    const first = candidate.indexOf('{');
    const last = candidate.lastIndexOf('}');
    if (first >= 0 && last > first) {
      return JSON.parse(candidate.slice(first, last + 1)) as T;
    }
    throw new Error('模型输出中未找到有效的 JSON 对象。');
  }
}

function asStringArray(value: unknown, max = 4): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, max);
}

function asText(value: unknown, maxLength = 1200): string {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

export async function testAiConnection(settings: AiSettings): Promise<string> {
  const reply = await requestChat(
    settings,
    [
      { role: 'system', content: '你是一个连接测试助手，只回复“OK”。' },
      { role: 'user', content: '请回复 OK' },
    ],
    { maxTokens: 20, temperature: 0, timeoutMs: 30000 },
  );
  return reply.slice(0, 80);
}

export interface AiPrompt {
  kind: 'main' | 'followup';
  roundIndex: number;
  prompt: string;
  focus: Focus;
  tags?: string[];
  hasFollowUp?: boolean;
  title?: string;
}

export interface AiTurnResult {
  evaluation: AnswerEvaluation;
  reaction: string;
  probe: string;
}

export interface AiTurnInput {
  config: InterviewConfig;
  prompt: AiPrompt;
  answer: string;
  mainPrompt: string;
  memory: MemoryProfile | null;
  historyBrief: { question: string; answer: string }[];
}

function focusLabel(focus: Focus): string {
  return DIMENSION_LIST.filter((item) => (focus[item.key] ?? 0) > 0)
    .map((item) => `${item.label}(${item.key}) ${Math.round((focus[item.key] ?? 0) * 100)}%`)
    .join('，');
}

function transcriptBrief(history: { question: string; answer: string }[]): string {
  if (history.length === 0) return '（这是第一个回答）';
  return history
    .slice(-3)
    .map((item, index) => `【此前问答 ${index + 1}】\n问：${item.question.slice(0, 300)}\n答：${item.answer.slice(0, 500)}`)
    .join('\n');
}

function normalizeAiEvaluation(
  parsed: unknown,
  prompt: AiPrompt,
  localFallback: AnswerEvaluation,
): AnswerEvaluation {
  const root = (parsed ?? {}) as Record<string, unknown>;
  const evaluation = (root.evaluation ?? root) as Record<string, unknown>;
  const rawDimensions = (evaluation.dimensions ?? {}) as Record<string, unknown>;
  const dimensions = {} as Record<DimensionKey, number>;
  for (const key of DIMENSION_KEYS) {
    const value = Number(rawDimensions[key]);
    if (!Number.isFinite(value)) {
      throw new Error('AI 评分缺少必要的维度。');
    }
    dimensions[key] = Math.round(clamp(value, 0, 100));
  }
  const focus = prompt.focus;
  const totalWeight = DIMENSION_KEYS.reduce((sum, key) => sum + (focus[key] ?? 0), 0) || 1;
  const weighted = DIMENSION_KEYS.reduce(
    (sum, key) => sum + dimensions[key] * (focus[key] ?? 0),
    0,
  );
  const score = Math.round(clamp(weighted / totalWeight, 0, 100));
  const strengths = asStringArray(evaluation.strengths, 3);
  const improvements = asStringArray(evaluation.improvements, 3);
  if (strengths.length === 0 || improvements.length === 0) {
    throw new Error('AI 反馈缺少亮点或改进建议。');
  }
  const primaryDimension = [...DIMENSION_KEYS].sort(
    (a, b) => (focus[b] ?? 0) - (focus[a] ?? 0),
  )[0];
  return {
    ...localFallback,
    score,
    dimensions,
    primaryDimension,
    strengths,
    improvements,
    coaching: DIMENSIONS[primaryDimension].tip,
    source: 'ai',
  };
}

/** 对当前回答做 AI 评估，并生成面试官口语化反馈和一个可选追问。 */
export async function generateAiTurn(
  settings: AiSettings,
  input: AiTurnInput,
): Promise<AiTurnResult> {
  const { config, prompt, answer, mainPrompt, memory, historyBrief } = input;
  const role = ROLES[config.role];
  const localFallback = evaluateAnswer(
    { prompt: prompt.prompt, focus: prompt.focus, tags: prompt.tags ?? [] },
    answer,
  );
  const focusText = focusLabel(prompt.focus);
  const pendingFollowUp = prompt.kind === 'main' && prompt.hasFollowUp;
  const memoryText = memory?.sessionCount
    ? `长期记忆：候选人已完成 ${memory.sessionCount} 场模拟，当前相对短板是「${memory.weakest ? DIMENSIONS[memory.weakest].label : '未知'}」。`
    : '长期记忆：这是候选人的第一场模拟面试。';
  const system = [
    '你是一位资深 O2O 行业面试官兼面试教练，风格专业、克制、有追问深度。',
    `目标岗位：${role.name}；经验层级：${LEVEL_NAMES[config.level]}；本场共 ${config.rounds} 轮；当前是第 ${prompt.roundIndex + 1} 轮${prompt.kind === 'followup' ? '的追问' : ''}。`,
    memoryText,
    `当前题目：${prompt.prompt}`,
    `轮次考察重点：${focusText}。`,
    pendingFollowUp
      ? '这是本轮主问题。请评估回答，并在 probe 中给出一个顺着回答追问的问题；如果回答的细节已经足够充分，probe 可以为空。'
      : '这是追问。请评估回答，probe 固定为空字符串。',
    '评估要求：',
    '1. 从 logic(逻辑与表达)、data(数据与量化)、business(O2O业务理解)、execution(落地推进)、reflection(复盘成长) 五个维度分别打 0-100 的整数分。严格但有建设性；回答长不等于高分，要看是否切题、有具体动作、有结果、有复盘。',
    '2. score 使用所给轮次考察重点加权计算，不要脱离维度分随意给分。',
    '3. strengths 给 1-3 条，具体指出候选人说对了什么；improvements 给 1-3 条，可执行、不空泛。禁止因为模板偏好而忽略回答里真实出现的内容。',
    '4. reaction 是面试官的即时口头反馈，1-2 句中文，自然、克制、有温度，不报分数，不直接复述题目，不提“AI”。reaction 只评价或承接回答，不要说“我想再追问”“让我追问一下”之类预告，追问由单独的 probe 字段承接。',
    '5. probe 必须是单个问题，顺着候选人刚才的回答追问细节或判断依据，不要另起话题，不要编造候选人没说过的事实。',
    '6. 只输出一个合法 JSON 对象，不要 Markdown 代码块，不要额外解释。',
    'JSON 结构：{"evaluation":{"score":0,"dimensions":{"logic":0,"data":0,"business":0,"execution":0,"reflection":0},"strengths":[""],"improvements":[""]},"reaction":"","probe":""}',
  ].join('\n');

  const user = [
    `【本轮主问题】${mainPrompt}`,
    `【当前需要回答的问题】${prompt.prompt}`,
    `【候选人回答】${answer}`,
    `【此前对话摘要】\n${transcriptBrief(historyBrief)}`,
    '请基于以上内容输出 JSON。注意：reaction 和 probe 中不要复述整段评分，不要把多个问题揉成一个问题。',
  ].join('\n\n');

  const raw = await requestChat(
    settings,
    [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
    { maxTokens: 1100, temperature: 0.35 },
  );
  let parsed: unknown;
  try {
    parsed = extractJson<Record<string, unknown>>(raw);
  } catch {
    throw new AiRequestError('AI 返回的格式无法解析，已切换到本地评估。');
  }
  const root = parsed as Record<string, unknown>;
  const evaluation = normalizeAiEvaluation(root, prompt, localFallback);
  const reaction = asText(root.reaction, 360) || '我记下了你的回答，我们继续往下聊。';
  const probe = prompt.kind === 'followup' ? '' : asText(root.probe, 360);
  return { evaluation, reaction, probe };
}

export interface AiReportEnhancement {
  headline?: string;
  summary?: string;
  strengths?: ReportStrength[];
  gaps?: ReportGap[];
  nextSteps?: string[];
  memoryNote?: string;
}

function validDimensionKey(value: unknown): value is DimensionKey {
  return typeof value === 'string' && (DIMENSION_KEYS as readonly string[]).includes(value);
}

/** 只采纳结构合法的 AI 复盘内容，分数与结论等级仍由本地可解释规则给出。 */
export function normalizeReportEnhancement(raw: unknown): AiReportEnhancement {
  const root = (raw ?? {}) as Record<string, unknown>;
  const result: AiReportEnhancement = {};
  const headline = asText(root.headline, 60);
  const summary = asText(root.summary, 600);
  const memoryNote = asText(root.memoryNote, 160);
  if (headline) result.headline = headline;
  if (summary) result.summary = summary;
  if (memoryNote) result.memoryNote = memoryNote;

  if (Array.isArray(root.strengths)) {
    const strengths = root.strengths
      .map((item) => item as Record<string, unknown>)
      .filter((item) => validDimensionKey(item.key) && asText(item.title) && asText(item.detail))
      .slice(0, 2)
      .map((item) => ({
        key: item.key as DimensionKey,
        title: asText(item.title, 40),
        detail: asText(item.detail, 260),
      }));
    if (strengths.length > 0) result.strengths = strengths;
  }
  if (Array.isArray(root.gaps)) {
    const gaps = root.gaps
      .map((item) => item as Record<string, unknown>)
      .filter((item) => validDimensionKey(item.key) && asText(item.title) && asText(item.detail))
      .slice(0, 2)
      .map((item) => ({
        key: item.key as DimensionKey,
        title: asText(item.title, 40),
        detail: asText(item.detail, 260),
      }));
    if (gaps.length > 0) result.gaps = gaps;
  }
  const nextSteps = asStringArray(root.nextSteps, 3);
  if (nextSteps.length > 0) result.nextSteps = nextSteps.map((item) => item.slice(0, 260));
  return result;
}

export function applyReportEnhancement(
  report: InterviewReport,
  enhancement: AiReportEnhancement,
): InterviewReport {
  return {
    ...report,
    verdict: {
      ...report.verdict,
      headline: enhancement.headline ?? report.verdict.headline,
      summary: enhancement.summary ?? report.verdict.summary,
    },
    strengths: enhancement.strengths ?? report.strengths,
    gaps: enhancement.gaps ?? report.gaps,
    nextSteps: enhancement.nextSteps ?? report.nextSteps,
    memoryNote: enhancement.memoryNote ?? report.memoryNote,
    aiSummaryUsed: true,
  };
}

export interface AiReportInput {
  config: InterviewConfig;
  answers: QAItem[];
  report: InterviewReport;
}

/** 面试结束后做一次整体复盘，让建议更贴合候选人真实说过的内容。 */
export async function generateAiReportEnhancement(
  settings: AiSettings,
  input: AiReportInput,
): Promise<AiReportEnhancement> {
  const { config, answers, report } = input;
  const role = ROLES[config.role];
  const transcript = answers
    .map(
      (item, index) =>
        `【第 ${item.round} 轮·${item.title}（${item.kind === 'followup' ? '追问' : '主问题'}）】\n问：${item.prompt}\n答：${item.answer}\n维度分：${JSON.stringify(item.evaluation.dimensions)}`,
    )
    .join('\n\n')
    .slice(0, 9000);
  const system = [
    '你是一位资深 O2O 面试官与复盘教练。请基于候选人的完整回答和已有维度评分，生成一份具体、克制、不套话的中文复盘。',
    `目标岗位：${role.name}；经验层级：${LEVEL_NAMES[config.level]}；总体评分：${report.overall}；系统结论：${report.verdict.label}。`,
    '要求：',
    '1. summary 用 2-3 句概括本场表现，必须提到候选人真实讲过的亮点或具体缺口，并给出下一步方向；不要报出新的分数。',
    '2. strengths 给 2 条，gaps 给 2 条，key 必须取自 logic、data、business、execution、reflection，且与维度分最低/最高的方向保持一致。每条 title 简短有力，detail 必须引用或概括候选人真实说过的内容，不能编造经历。',
    '3. nextSteps 给 3 条可执行的训练动作，结合本场最弱的维度，具体到“练什么、怎么练、怎么验证”。',
    '4. headline 是一句不超过 24 字的鼓励式结论，不能夸大，不能承诺录用。memoryNote 用一句话告诉下一次面试官要重点回访什么。',
    '5. 只输出合法 JSON，不要 Markdown 代码块。',
    'JSON 结构：{"headline":"","summary":"","strengths":[{"key":"logic","title":"","detail":""}],"gaps":[{"key":"data","title":"","detail":""}],"nextSteps":["","",""],"memoryNote":""}',
  ].join('\n');
  const user = [
    `【已有维度评估】${JSON.stringify(report.dimensions.map((item) => ({ key: item.key, label: DIMENSIONS[item.key].label, score: item.score })))}`,
    `【完整问答】\n${transcript || '（暂无回答）'}`,
    '请输出 JSON。',
  ].join('\n\n');
  const raw = await requestChat(
    settings,
    [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
    { maxTokens: 1500, temperature: 0.4 },
  );
  return normalizeReportEnhancement(extractJson<Record<string, unknown>>(raw));
}

export interface AiResumeInput {
  resume: string;
  role: InterviewArchive['role'];
  level: InterviewArchive['level'];
  answers: QAItem[];
  report: InterviewReport;
  createdAt: string;
}

function normalizeTag(value: unknown): ResumeSuggestion['tag'] {
  if (value === '高优先' || value === '建议' || value === '加分项') return value;
  return '建议';
}

function normalizeChangeKind(value: unknown): ResumeChange['kind'] {
  if (value === 'enrich' || value === 'rewrite' || value === 'target' || value === 'placeholder') {
    return value;
  }
  return 'rewrite';
}

/** 让 AI 在本地改写的基础上做更自然的表达，但仍严格校验结构与事实边界。 */
export async function generateAiResumeRevision(
  settings: AiSettings,
  input: AiResumeInput,
): Promise<ResumeRevision> {
  const local = buildLocalResumeRevision(input);
  const role = ROLES[input.role];
  const transcript = input.answers
    .map((item) => `问：${item.prompt}\n答：${item.answer}`)
    .join('\n\n')
    .slice(0, 7000);
  const system = [
    '你是一位擅长 O2O 运营岗位的资深简历顾问。请根据候选人的简历、本场面试报告和回答，给出可以直接使用的简历改写稿与建议。',
    `目标岗位：${role.name}；经验层级：${LEVEL_NAMES[input.level]}；本场得分：${input.report.overall}；失分维度：${input.report.gaps.map((gap) => DIMENSIONS[gap.key].label).join('、')}。`,
    '事实边界（必须严格遵守）：',
    '1. 不得编造任何经历、职责、数字、公司、工具或结果。只允许使用简历原文和候选人在面试中亲口说过的内容（可在回答里寻找量化结果写回对应经历）。',
    '2. 简历中缺少结果数据时，用【补充成果：……】占位，保留在改写稿里，并在 changes 中把 needsCheck 设为 true。',
    '3. 不擅自把“参与/协助”改成“主导/负责人”；可以使用“统筹、协同推进、深度参与、联动”等不放大职责的表达。',
    '4. 保留原有版式与章节顺序，只做必要的补充、压缩和顺序优化。若没有提供简历，可生成一页式提纲并标注需要补充的内容。',
    '5. 建议要对应本场面试暴露的短板、简历中缺失的关键证据和目标岗位关键词。中文输出，具体、可执行、不空泛。',
    '只输出合法 JSON，不要 Markdown 代码块。changes 给 3-8 条最关键的修改对照，suggestions 给 3-6 条。',
    'JSON 结构：{"revisedText":"完整改写后的简历纯文本","changes":[{"before":"原句","after":"改写后","reason":"为什么改","needsCheck":true,"kind":"enrich|rewrite|target|placeholder"}],"suggestions":[{"title":"","detail":"","tag":"高优先|建议|加分项"}],"matchedKeywords":[""],"missingKeywords":[""],"evidenceToAdd":[""]}',
  ].join('\n');
  const user = [
    `【原始简历】\n${input.resume.trim() || '（候选人本场未提供简历）'}`,
    `【本场面试报告摘要】${input.report.verdict.summary}\n优势：${input.report.strengths.map((item) => item.detail).join(' ')}\n待提升：${input.report.gaps.map((item) => item.detail).join(' ')}\n下一步：${input.report.nextSteps.join(' ')}`,
    `【候选人面试回答】\n${transcript || '（暂无回答）'}`,
    `【本地规则已识别的参考信息】\n匹配关键词：${local.matchedKeywords.join('、') || '无'}\n缺失关键词：${local.missingKeywords.join('、') || '无'}\n面试中的量化素材：${local.evidenceToAdd.join(' / ') || '无'}`,
    '请输出 JSON。revisedText 必须是完整简历，不要只给修改片段；不要在简历正文里写“根据面试表现”之类的元说明。',
  ].join('\n\n');

  const raw = await requestChat(
    settings,
    [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
    { maxTokens: 3200, temperature: 0.3, timeoutMs: 90000 },
  );
  const parsed = extractJson<Record<string, unknown>>(raw);
  const revisedText = asText(parsed.revisedText, 14000);
  if (!revisedText || Array.from(revisedText).length < 40) {
    throw new AiRequestError('AI 返回的简历内容不完整，已保留本地改写稿。');
  }

  const changes: ResumeChange[] = Array.isArray(parsed.changes)
    ? parsed.changes
        .map((item) => item as Record<string, unknown>)
        .filter((item) => asText(item.before) && asText(item.after))
        .slice(0, 8)
        .map((item) => ({
          id: createId('change'),
          before: asText(item.before, 500),
          after: asText(item.after, 700),
          reason: asText(item.reason, 240) || '结合本场面试表现优化表达。',
          needsCheck: Boolean(item.needsCheck),
          kind: normalizeChangeKind(item.kind),
        }))
    : [];
  const suggestions: ResumeSuggestion[] = Array.isArray(parsed.suggestions)
    ? parsed.suggestions
        .map((item) => item as Record<string, unknown>)
        .filter((item) => asText(item.title) && asText(item.detail))
        .slice(0, 6)
        .map((item) => ({
          id: createId('sug'),
          title: asText(item.title, 60),
          detail: asText(item.detail, 400),
          tag: normalizeTag(item.tag),
        }))
    : [];

  return {
    generatedBy: 'ai',
    targetRole: input.role,
    archivedAt: input.createdAt,
    revisedText,
    changes: changes.length > 0 ? changes : local.changes,
    suggestions: suggestions.length > 0 ? suggestions : local.suggestions,
    matchedKeywords: asStringArray(parsed.matchedKeywords, 24).length
      ? asStringArray(parsed.matchedKeywords, 24)
      : local.matchedKeywords,
    missingKeywords: asStringArray(parsed.missingKeywords, 12).length
      ? asStringArray(parsed.missingKeywords, 12)
      : local.missingKeywords,
    evidenceToAdd: asStringArray(parsed.evidenceToAdd, 5).length
      ? asStringArray(parsed.evidenceToAdd, 5)
      : local.evidenceToAdd,
  };
}

/** 只在调试/测试中使用：将模型可能返回的结论等级转成中文。 */
export function verdictTierLabel(tier: VerdictTier): string {
  return { strong: '强烈推荐', pass: '推荐进入下一轮', hold: '潜力待定', not_yet: '暂不推荐' }[tier];
}

/** 便于后续扩展：用 AI 从面试回答中生成额外的简历素材（暂未用于 UI）。 */
export function findNewEvidenceInAnswers(answers: QAItem[]): string[] {
  const results: string[] = [];
  for (const item of answers) {
    for (const sentence of item.answer.split(/[。！？!?\n]+/)) {
      const cleaned = sentence.trim();
      if (extractMetricExpressions(cleaned).length > 0 && extractResultClauses(cleaned).length > 0) {
        results.push(cleaned);
      }
    }
  }
  return Array.from(new Set(results)).slice(0, 6);
}

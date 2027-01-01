export const DIMENSION_KEYS = ['logic', 'data', 'business', 'execution', 'reflection'] as const;
export type DimensionKey = (typeof DIMENSION_KEYS)[number];

export const ROLE_IDS = ['user-growth', 'merchant-ops', 'city-ops', 'product-ops', 'bd'] as const;
export type RoleId = (typeof ROLE_IDS)[number];

export type LevelId = 'campus' | 'junior' | 'senior';
export type RoundCount = 4 | 5 | 6;
export type EngineMode = 'local' | 'ai';
export type InterviewMode = 'text' | 'video';
export type QuestionType = 'intro' | 'resume' | 'method' | 'case' | 'scenario' | 'reflect';

export type Focus = Partial<Record<DimensionKey, number>>;

export interface FollowUp {
  prompt: string;
  focus?: Focus;
  title?: string;
}

export interface Question {
  id: string;
  type: QuestionType;
  title: string;
  prompt: string;
  focus: Focus;
  tags: string[];
  followUp?: FollowUp;
  /** 参考思路，仅在面试结束后展示。 */
  coach: string[];
}

export interface InterviewConfig {
  role: RoleId;
  level: LevelId;
  rounds: RoundCount;
  mode: EngineMode;
  /** 默认文字面试；video 表示摄像头 + 实时语音对话。 */
  interviewMode?: InterviewMode;
  resume: string;
}

export type MessageKind = 'question' | 'answer' | 'reaction' | 'closing' | 'memory';

export interface ChatMessage {
  id: string;
  role: 'interviewer' | 'candidate';
  kind: MessageKind;
  content: string;
  round?: number;
  qType?: QuestionType;
}

export interface AnswerSignals {
  length: number;
  numericCount: number;
  metricTermCount: number;
  domainHits: number;
  actionCount: number;
  ownershipCount: number;
  reflectionCount: number;
  structureCount: number;
  causalCount: number;
  hasData: boolean;
  hasOwnership: boolean;
  hasReflection: boolean;
  hasStructure: boolean;
}

export interface AnswerEvaluation {
  score: number;
  dimensions: Record<DimensionKey, number>;
  primaryDimension: DimensionKey;
  strengths: string[];
  improvements: string[];
  coaching: string;
  signals: AnswerSignals;
  /** 由 AI 生成时为 ai，本地规则引擎为 local。 */
  source: 'local' | 'ai';
}

export interface QAItem {
  id: string;
  questionId: string;
  round: number;
  kind: 'main' | 'followup';
  type: QuestionType;
  title: string;
  prompt: string;
  answer: string;
  focus: Focus;
  coach?: string[];
  evaluation: AnswerEvaluation;
}

export type VerdictTier = 'strong' | 'pass' | 'hold' | 'not_yet';
export type DimensionVerdict = 'strong' | 'steady' | 'focus';

export interface DimensionAssessment {
  key: DimensionKey;
  score: number;
  verdict: DimensionVerdict;
  comment: string;
}

export interface ReportStrength {
  key: DimensionKey;
  title: string;
  detail: string;
}

export interface ReportGap {
  key: DimensionKey;
  title: string;
  detail: string;
}

export interface InterviewReport {
  overall: number;
  verdict: {
    tier: VerdictTier;
    label: string;
    headline: string;
    summary: string;
  };
  dimensions: DimensionAssessment[];
  strengths: ReportStrength[];
  gaps: ReportGap[];
  nextSteps: string[];
  completedRounds: number;
  plannedRounds: number;
  totalAnswers: number;
  totalChars: number;
  durationSec: number;
  earlyEnded: boolean;
  generatedBy: 'local' | 'ai';
  memoryNote: string;
  aiSummaryUsed?: boolean;
}

export interface ResumeChange {
  id: string;
  before: string;
  after: string;
  reason: string;
  needsCheck: boolean;
  kind: 'enrich' | 'rewrite' | 'target' | 'placeholder';
}

export interface ResumeSuggestion {
  id: string;
  title: string;
  detail: string;
  tag: '高优先' | '建议' | '加分项';
  dimension?: DimensionKey;
}

export interface ResumeRevision {
  generatedBy: 'local' | 'ai';
  targetRole: RoleId;
  archivedAt: string;
  revisedText: string;
  changes: ResumeChange[];
  suggestions: ResumeSuggestion[];
  matchedKeywords: string[];
  missingKeywords: string[];
  evidenceToAdd: string[];
  error?: string;
}

export interface InterviewArchive {
  id: string;
  createdAt: string;
  role: RoleId;
  level: LevelId;
  rounds: RoundCount;
  mode: EngineMode;
  interviewMode: InterviewMode;
  durationSec: number;
  resume: string;
  messages: ChatMessage[];
  answers: QAItem[];
  report: InterviewReport;
  memoryNote: string;
  resumeRevision: ResumeRevision;
}

export interface MemoryProfile {
  sessionCount: number;
  avgScore: number;
  totalAnswers: number;
  totalChars: number;
  dimensionAverages: Record<DimensionKey, number>;
  weakest: DimensionKey | null;
  strongest: DimensionKey | null;
  weakestStreak: number;
  strongestStreak: number;
  latestScore: number | null;
  scoreDelta: number | null;
  trend: { date: string; score: number; role: RoleId }[];
  roleCounts: Partial<Record<RoleId, number>>;
  insights: string[];
  nextFocus: string | null;
}

export interface KnowledgeCard {
  dimension: DimensionKey;
  title: string;
  content: string;
  formula: string;
}

export interface AiSettings {
  baseUrl: string;
  model: string;
  apiKey: string;
}

export interface ActiveInterview {
  id: string;
  config: InterviewConfig;
  plan: Question[];
  messages: ChatMessage[];
  answers: QAItem[];
  roundIndex: number;
  awaitingFollowUp: boolean;
  startedAt: number;
  memoryNote: string;
  memoryProfile: MemoryProfile | null;
  pendingPrompt?: {
    qType: QuestionType;
    title: string;
    focus: Focus;
    coach?: string[];
    followUpOf?: string;
  };
}

export type AppView = 'setup' | 'interview' | 'report' | 'memory' | 'resume';

import { QUESTION_BANK, type RoleQuestionBank } from '../data/questions';
import { ROLES, type RoleInfo } from '../data/roles';
import {
  type ActiveInterview,
  type AnswerEvaluation,
  type ChatMessage,
  type DimensionKey,
  type EngineMode,
  type FollowUp,
  type Focus,
  type InterviewConfig,
  type LevelId,
  type MemoryProfile,
  type QAItem,
  type Question,
  type QuestionType,
  type RoleId,
  type RoundCount,
} from '../types';
import { charCount, createId, truncate } from '../lib/utils';
import { buildMemoryRecall } from './memory';
import { buildReaction, evaluateAnswer, shouldAskFollowUp } from './evaluate';

export const INTERVIEW_TIME_HINT: Record<RoundCount, string> = {
  4: '约 10 分钟',
  5: '约 15 分钟',
  6: '约 20 分钟',
};

const INTRO_MOTIVATION: Record<RoleId, string> = {
  'user-growth': '为什么想做 O2O 用户增长',
  'merchant-ops': '为什么想做商家运营',
  'city-ops': '为什么想做城市运营',
  'product-ops': '为什么想做产品运营',
  bd: '为什么想做商务拓展',
};

export function buildIntroQuestion(role: RoleId, level: LevelId): Question {
  const info: RoleInfo = ROLES[role];
  const levelHint =
    level === 'campus'
      ? '校招或实习经历都可以，项目、社团和兼职里能体现能力的部分也算。'
      : level === 'junior'
        ? '不用按简历逐条念，我更想听你自己的思考和具体动作。'
        : '除了经历本身，也说说你对这个岗位和业务的理解。';
  return {
    id: `${role}-intro`,
    type: 'intro',
    title: '开场自我介绍',
    prompt: `你好，我是今天「${info.name}」岗位的面试官。先花 1–2 分钟做个自我介绍：重点讲讲你和这个岗位最相关的一段经历，再聊聊你${INTRO_MOTIVATION[role]}。${levelHint}`,
    focus: { logic: 0.3, execution: 0.25, reflection: 0.15, data: 0.15, business: 0.15 },
    tags: ['自我介绍', '经历', '优势', '为什么', '动机', 'o2o', ...info.keywords.slice(0, 10)],
    followUp: {
      prompt:
        '谢谢你的介绍。能不能挑其中一件具体的事，按「当时的目标—你做的动作—最后的结果」再讲得具体一点？如果有数据，请带上关键数字。',
      focus: { execution: 0.3, data: 0.25, logic: 0.2, reflection: 0.15, business: 0.1 },
    },
    coach: [
      '用一句话说清你是谁、最相关的能力标签是什么，不要逐条背简历。',
      '只挑 1–2 段最匹配岗位的经历，用「背景—动作—结果」讲出证据。',
      '最后回扣岗位动机：你为什么想做 O2O，为什么是这类业务和这个岗位。',
    ],
  };
}

const RESUME_ACTION_HINTS = [
  '负责', '主导', '牵头', '参与', '策划', '搭建', '推进', '落地', '优化', '运营', '设计',
  '制定', '组织', '执行', '跟进', '协同', '配合', '分析', '谈判', '拓展', '维护', '管理',
];

/**
 * 从简历中挑一行最值得深挖的经历，优先选择包含行动词与岗位关键词的要点。
 * 只做文本选择，不修改任何事实。
 */
export function pickResumeHighlight(resume: string, role: RoleId): string | null {
  const keywords = ROLES[role].keywords.map((item) => item.toLowerCase());
  const lines = resume
    .split(/\r?\n/)
    .map((line) => line.replace(/^[\s\-•*·●○▪▫]+/, '').trim())
    .filter((line) => {
      if (charCount(line) < 14 || charCount(line) > 220) return false;
      if (/^(个人简介|自我评价|工作经历|项目经历|实习经历|教育经历|技能|技能与证书|证书|求职意向)/.test(line)) {
        return false;
      }
      if (/^[\d\s.%–—-]+$/.test(line)) return false;
      return true;
    });

  if (lines.length === 0) return null;
  let best = lines[0];
  let bestScore = -1;

  for (const line of lines) {
    const lower = line.toLowerCase();
    const actionHits = RESUME_ACTION_HINTS.filter((word) => line.includes(word)).length;
    const roleHits = keywords.filter((word) => lower.includes(word)).length;
    const hasNumbers = /\d/.test(line);
    let score = Math.min(actionHits, 4) * 2 + Math.min(roleHits, 4) * 1.5 + (hasNumbers ? 1 : 0);
    if (/^(负责|主导|牵头|策划|搭建|推进)/.test(line)) score += 2;
    if (charCount(line) >= 26) score += 1;
    // 联系方式、邮箱等显然不是经历描述。
    if (/(电话|邮箱|微信|@\w+\.)/i.test(line)) score -= 8;
    if (score > bestScore) {
      bestScore = score;
      best = line;
    }
  }
  return truncate(best, 58);
}

export function buildResumeQuestion(role: RoleId, resume: string): Question {
  const info = ROLES[role];
  const highlight = pickResumeHighlight(resume, role);
  const prompt = highlight
    ? `我看到你简历里写了「${highlight}」。请挑其中最有代表性的一件事，讲讲你当时的目标、具体动作，以及最后可量化的结果。`
    : '我看你还没有提供简历，没关系。请挑一段你最有代表性的 O2O 相关经历（实习、项目、校园实践都可以），讲讲当时的目标、你的具体动作和最终结果。';
  const tags = [
    '目标', '动作', '结果', '数据', '负责', '提升', '复盘', 'o2o', ...info.keywords.slice(0, 8),
  ];
  if (highlight) {
    tags.push(highlight.slice(0, 24));
  }
  return {
    id: 'resume-deep-dive',
    type: 'resume',
    title: '简历经历深挖',
    prompt,
    focus: { execution: 0.35, data: 0.25, logic: 0.2, reflection: 0.2 },
    tags,
    followUp: {
      prompt:
        '为了把这件事讲实，我想再具体一点：当时的基线是多少，你的动作带来了什么变化？如果记不清精确数字，也可以说说你当时用什么过程指标判断效果。',
      focus: { data: 0.4, execution: 0.2, logic: 0.2, reflection: 0.2 },
    },
    coach: [
      '先交代背景和目标，让面试官知道这件事为什么重要、你被要求做到什么。',
      '把「我们」换成「我」：你具体负责哪一段，先做了什么，如何推动别人配合，遇到什么卡点。',
      '最后给出结果与归因：用基线—动作—变化的数字说话，并说明哪些贡献是你个人的。',
    ],
  };
}

type Category = keyof RoleQuestionBank;

const TEMPLATE_OFFSETS: Record<Category, number> = {
  method: 0,
  case: 0,
  scenario: 0,
  reflect: 1,
};

const BASE_TEMPLATES: Record<RoundCount, Category[]> = {
  4: ['case', 'reflect'],
  5: ['method', 'case', 'reflect'],
  6: ['method', 'case', 'scenario', 'reflect'],
};

function buildCategoryTemplate(rounds: RoundCount, weak: DimensionKey | null): Category[] {
  if (rounds === 4) {
    if (weak === 'logic') return ['method', 'reflect'];
    if (weak === 'execution') return ['scenario', 'reflect'];
    return ['case', 'reflect'];
  }
  if (rounds === 5 && weak === 'execution') {
    return ['scenario', 'case', 'reflect'];
  }
  return [...BASE_TEMPLATES[rounds]];
}

function pickCategoryQuestion(
  role: RoleId,
  category: Category,
  weak: DimensionKey | null,
  variation: number,
): Question {
  const pool = QUESTION_BANK[role][category];
  const rotated = (variation + TEMPLATE_OFFSETS[category]) % pool.length;
  if (!weak) return pool[rotated];

  let bestIndex = rotated;
  let bestFocus = pool[rotated].focus[weak] ?? 0;
  for (const offset of [0, 1]) {
    const index = (rotated + offset) % pool.length;
    const focus = pool[index].focus[weak] ?? 0;
    if (focus > bestFocus + 0.0001) {
      bestFocus = focus;
      bestIndex = index;
    }
  }
  return pool[bestIndex];
}

/**
 * 生成主问题计划。记弱项只改变选题权重和目标，不伪造候选人的经历。
 * 每一轮最多有一个追问，是否触发由回答质量决定。
 */
export function buildPlan(
  config: Pick<InterviewConfig, 'role' | 'level' | 'rounds' | 'resume'>,
  memory: MemoryProfile | null,
): Question[] {
  const weak = memory?.weakest ?? null;
  const variation = (memory?.sessionCount ?? 0) % 2;
  const intro = buildIntroQuestion(config.role, config.level);
  const resume = buildResumeQuestion(config.role, config.resume);
  const categories = buildCategoryTemplate(config.rounds, weak);

  return [
    intro,
    resume,
    ...categories.map((category) => pickCategoryQuestion(config.role, category, weak, variation)),
  ];
}

export interface CurrentPrompt {
  questionId: string;
  kind: 'main' | 'followup';
  type: QuestionType;
  title: string;
  prompt: string;
  focus: Focus;
  tags: string[];
  coach?: string[];
  roundIndex: number;
}

export function getCurrentPrompt(session: ActiveInterview): CurrentPrompt {
  const main = session.plan[session.roundIndex];
  if (!main) {
    throw new Error('当前面试没有可用的题目。');
  }
  if (session.awaitingFollowUp && main.followUp) {
    return {
      questionId: main.id,
      kind: 'followup',
      type: main.type,
      title: main.followUp.title ?? `追问 · ${main.title}`,
      prompt: main.followUp.prompt,
      focus: main.followUp.focus ?? main.focus,
      tags: main.tags,
      roundIndex: session.roundIndex,
    };
  }
  return {
    questionId: main.id,
    kind: 'main',
    type: main.type,
    title: main.title,
    prompt: main.prompt,
    focus: main.focus,
    tags: main.tags,
    coach: main.coach,
    roundIndex: session.roundIndex,
  };
}

export function startInterview(
  config: InterviewConfig,
  memory: MemoryProfile | null,
): ActiveInterview {
  const plan = buildPlan(config, memory);
  const memoryNote = buildMemoryRecall(memory) ?? '';
  const first = plan[0];
  const messages: ChatMessage[] = [];
  if (memoryNote) {
    messages.push({
      id: createId('msg'),
      role: 'interviewer',
      kind: 'memory',
      content: memoryNote,
    });
  }
  messages.push({
    id: createId('msg'),
    role: 'interviewer',
    kind: 'question',
    content: first.prompt,
    round: 1,
    qType: first.type,
  });

  return {
    id: createId('session'),
    config,
    plan,
    messages,
    answers: [],
    roundIndex: 0,
    awaitingFollowUp: false,
    startedAt: Date.now(),
    memoryNote,
    memoryProfile: memory,
    pendingPrompt: {
      qType: first.type,
      title: first.title,
      focus: first.focus,
      coach: first.coach,
    },
  };
}

export const EARLY_CLOSING_MESSAGE =
  '好的，我们提前结束这次模拟面试。已经完成的部分会完整归档，下面给你一份基于现有回答的评估。';

export interface SubmitOptions {
  evaluation?: AnswerEvaluation;
  reaction?: string;
  nextQuestionPrompt?: string;
  closingMessage?: string;
}

export interface SubmitResult {
  session: ActiveInterview;
  finished: boolean;
  evaluation: AnswerEvaluation;
  answer: QAItem;
}

/**
 * 提交一次回答并推进面试状态机。
 * 本地模式直接调用；AI 模式可以传入评估、即时反应与个性化后的题面，控制流仍由这里保证稳定。
 */
export function submitAnswer(
  session: ActiveInterview,
  rawAnswer: string,
  options: SubmitOptions = {},
): SubmitResult {
  const answerText = rawAnswer.trim();
  if (!answerText) {
    throw new Error('回答不能为空。');
  }
  const current = getCurrentPrompt(session);
  const mainQuestion = session.plan[session.roundIndex];
  const focusQuestion = session.awaitingFollowUp && mainQuestion.followUp ? mainQuestion.followUp : mainQuestion;
  const evaluation =
    options.evaluation ?? evaluateAnswer(focusQuestion, answerText, current.focus);

  const answerItem: QAItem = {
    id: createId('qa'),
    questionId: current.questionId,
    round: session.roundIndex + 1,
    kind: current.kind,
    type: current.type,
    title: current.title,
    prompt: current.prompt,
    answer: answerText,
    focus: current.focus,
    coach: current.kind === 'main' ? current.coach : undefined,
    evaluation,
  };

  const messages: ChatMessage[] = [
    ...session.messages,
    {
      id: createId('msg'),
      role: 'candidate',
      kind: 'answer',
      content: answerText,
      round: session.roundIndex + 1,
    },
  ];
  const answers = [...session.answers, answerItem];

  const shouldFollowUp =
    current.kind === 'main' &&
    mainQuestion.followUp !== undefined &&
    shouldAskFollowUp(mainQuestion, answerText, evaluation);

  if (shouldFollowUp && mainQuestion.followUp) {
    const followUp: FollowUp = mainQuestion.followUp;
    const reaction = options.reaction?.trim() || buildReaction(evaluation, 'followup');
    const promptText = options.nextQuestionPrompt?.trim() || followUp.prompt;
    const title = followUp.title ?? `追问 · ${mainQuestion.title}`;
    messages.push({
      id: createId('msg'),
      role: 'interviewer',
      kind: 'reaction',
      content: reaction,
      round: session.roundIndex + 1,
    });
    messages.push({
      id: createId('msg'),
      role: 'interviewer',
      kind: 'question',
      content: promptText,
      round: session.roundIndex + 1,
      qType: mainQuestion.type,
    });
    return {
      session: {
        ...session,
        messages,
        answers,
        awaitingFollowUp: true,
        pendingPrompt: {
          qType: mainQuestion.type,
          title,
          focus: followUp.focus ?? mainQuestion.focus,
        },
      },
      finished: false,
      evaluation,
      answer: answerItem,
    };
  }

  const isLastRound = session.roundIndex + 1 >= session.plan.length;
  if (isLastRound) {
    const closing =
      options.closingMessage?.trim() || buildReaction(evaluation, 'closing');
    messages.push({
      id: createId('msg'),
      role: 'interviewer',
      kind: 'closing',
      content: closing,
      round: session.roundIndex + 1,
    });
    return {
      session: {
        ...session,
        messages,
        answers,
        awaitingFollowUp: false,
        pendingPrompt: undefined,
      },
      finished: true,
      evaluation,
      answer: answerItem,
    };
  }

  const nextIndex = session.roundIndex + 1;
  const nextMain = session.plan[nextIndex];
  const reaction = options.reaction?.trim() || buildReaction(evaluation, 'next');
  const promptText = options.nextQuestionPrompt?.trim() || nextMain.prompt;
  messages.push({
    id: createId('msg'),
    role: 'interviewer',
    kind: 'reaction',
    content: reaction,
    round: session.roundIndex + 1,
  });
  messages.push({
    id: createId('msg'),
    role: 'interviewer',
    kind: 'question',
    content: promptText,
    round: nextIndex + 1,
    qType: nextMain.type,
  });

  return {
    session: {
      ...session,
      messages,
      answers,
      roundIndex: nextIndex,
      awaitingFollowUp: false,
      pendingPrompt: {
        qType: nextMain.type,
        title: nextMain.title,
        focus: nextMain.focus,
        coach: nextMain.coach,
      },
    },
    finished: false,
    evaluation,
    answer: answerItem,
  };
}

/** 提前手动结束时，给对话补一条收尾消息，保证归档里的过程完整。 */
export function closeEarly(session: ActiveInterview): ActiveInterview {
  const last = session.messages[session.messages.length - 1];
  if (last?.kind === 'closing') return session;
  return {
    ...session,
    messages: [
      ...session.messages,
      {
        id: createId('msg'),
        role: 'interviewer',
        kind: 'closing',
        content: EARLY_CLOSING_MESSAGE,
        round: session.roundIndex + 1,
      },
    ],
    pendingPrompt: undefined,
  };
}

export function modeLabel(mode: EngineMode): string {
  return mode === 'ai' ? 'AI 增强' : '本地引擎';
}

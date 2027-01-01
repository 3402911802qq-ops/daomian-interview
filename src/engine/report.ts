import {
  DIMENSIONS,
  DIMENSION_LIST,
  DIMENSION_VERDICT_COMMENT,
  LEVEL_NAMES,
  ROLES,
} from '../data/roles';
import {
  DIMENSION_KEYS,
  type ActiveInterview,
  type DimensionAssessment,
  type DimensionKey,
  type DimensionVerdict,
  type InterviewReport,
  type ReportGap,
  type ReportStrength,
  type VerdictTier,
} from '../types';
import { charCount } from '../lib/utils';

const VERDICTS: Record<
  VerdictTier,
  { label: string; headline: string; advice: string }
> = {
  strong: {
    label: '强烈推荐',
    headline: '表现扎实，可以自信地走进下一轮。',
    advice: '你的回答已经具备较强的业务感和落地细节，继续保持，同时把优势沉淀成稳定的表达模板。',
  },
  pass: {
    label: '推荐进入下一轮',
    headline: '已经具备不错的竞争力，再把短板补成证据。',
    advice: '基础能力过关。下一步不是泛泛准备，而是针对最弱的维度补 1–2 个能被追问的真实故事。',
  },
  hold: {
    label: '潜力待定',
    headline: '有基础，但还需要更有力的回答来证明自己。',
    advice: '建议先不要急着投递，把本场被追问的地方重新准备一遍，再用下一场模拟验证提升。',
  },
  not_yet: {
    label: '暂不推荐',
    headline: '先别急着投递，把核心经历重新打磨一遍。',
    advice: '当前回答还偏模糊、缺少个人动作和结果。先按报告重写一段核心经历，再挑战同一岗位。',
  },
};

function verdictTier(score: number): VerdictTier {
  if (score >= 82) return 'strong';
  if (score >= 72) return 'pass';
  if (score >= 60) return 'hold';
  return 'not_yet';
}

function dimensionVerdict(score: number): DimensionVerdict {
  if (score >= 76) return 'strong';
  if (score >= 62) return 'steady';
  return 'focus';
}

function aggregateDimensions(session: ActiveInterview): Record<DimensionKey, number> {
  const result = {} as Record<DimensionKey, number>;
  for (const key of DIMENSION_KEYS) {
    let weighted = 0;
    let totalWeight = 0;
    for (const item of session.answers) {
      const weight = item.focus[key] ?? 0;
      if (weight >= 0.1) {
        weighted += item.evaluation.dimensions[key] * weight;
        totalWeight += weight;
      }
    }
    // 若某个维度在所有题目中的权重都很低，则退回使用所有大于 0 的权重。
    if (totalWeight === 0) {
      for (const item of session.answers) {
        const weight = item.focus[key] ?? 0;
        if (weight > 0) {
          weighted += item.evaluation.dimensions[key] * weight;
          totalWeight += weight;
        }
      }
    }
    result[key] = totalWeight > 0 ? Math.round(weighted / totalWeight) : 0;
  }
  return result;
}

export interface BuildReportOptions {
  endedAt?: number;
  earlyEnded?: boolean;
}

/** 把逐题评估聚合为整场报告。此函数不读写存储，方便 AI 与本地共用。 */
export function buildReport(
  session: ActiveInterview,
  options: BuildReportOptions = {},
): InterviewReport {
  if (session.answers.length === 0) {
    throw new Error('至少完成一轮回答后才能生成报告。');
  }
  const endedAt = options.endedAt ?? Date.now();
  const rawDimensions = aggregateDimensions(session);
  const dimensions: DimensionAssessment[] = DIMENSION_LIST.map((info) => {
    const score = rawDimensions[info.key];
    const verdict = dimensionVerdict(score);
    return {
      key: info.key,
      score,
      verdict,
      comment: DIMENSION_VERDICT_COMMENT[info.key][verdict],
    };
  });

  const overall = Math.round(
    DIMENSION_LIST.reduce((sum, info) => sum + rawDimensions[info.key] * info.weight, 0),
  );
  const tier = verdictTier(overall);
  const verdict = VERDICTS[tier];

  const ranked = [...dimensions].sort((a, b) => b.score - a.score);
  const strengths: ReportStrength[] = ranked.slice(0, 2).map((item) => {
    const info = DIMENSIONS[item.key];
    return { key: item.key, title: info.strengthTitle, detail: info.strengthDetail };
  });
  const gaps: ReportGap[] = [...dimensions]
    .sort((a, b) => a.score - b.score)
    .slice(0, 2)
    .map((item) => {
      const info = DIMENSIONS[item.key];
      return { key: item.key, title: info.gapTitle, detail: info.gapDetail };
    });

  const completedRounds = Math.max(...session.answers.map((item) => item.round));
  const lastMessage = session.messages[session.messages.length - 1];
  const earlyEnded =
    options.earlyEnded ?? (lastMessage?.kind === 'closing' && lastMessage.content.includes('提前结束'));
  const top = ranked[0];
  const runnerUp = ranked[1];
  const gapOne = gaps[0];
  const gapTwo = gaps[1];
  const summaryPrefix = earlyEnded
    ? `本场提前结束，以下结论基于已完成的 ${completedRounds} 轮回答。`
    : '';
  const summary = `${summaryPrefix}你在「${DIMENSIONS[top.key].label}」上表现最突出（${top.score} 分），「${DIMENSIONS[runnerUp.key].label}」也相对稳健；当前最需要补强的是「${DIMENSIONS[gapOne.key].label}」${gapTwo ? `和「${DIMENSIONS[gapTwo.key].label}」` : ''}。${verdict.advice}`;

  const nextSteps: string[] = [
    `优先补强「${DIMENSIONS[gapOne.key].label}」：${DIMENSIONS[gapOne.key].tip}`,
    `同步打磨「${DIMENSIONS[gapTwo.key].label}」：${DIMENSIONS[gapTwo.key].tip}`,
    `用本场得分较低的两道题各重写一个「背景—动作—结果—复盘」故事，下一场模拟时重点验证是否还会被追问。`,
  ];

  const usedAi = session.answers.some((item) => item.evaluation.source === 'ai');
  return {
    overall,
    verdict: {
      tier,
      label: verdict.label,
      headline: verdict.headline,
      summary,
    },
    dimensions,
    strengths,
    gaps,
    nextSteps,
    completedRounds,
    plannedRounds: session.plan.length,
    totalAnswers: session.answers.length,
    totalChars: session.answers.reduce((sum, item) => sum + charCount(item.answer), 0),
    durationSec: Math.max(1, Math.round((endedAt - session.startedAt) / 1000)),
    earlyEnded,
    generatedBy: usedAi ? 'ai' : 'local',
    memoryNote: `下一场面试官会重点关注「${DIMENSIONS[gapOne.key].label}」${gapTwo ? `与「${DIMENSIONS[gapTwo.key].label}」` : ''}。`,
  };
}

export function reportContextLine(session: ActiveInterview): string {
  const role = ROLES[session.config.role].name;
  const level = LEVEL_NAMES[session.config.level];
  return `${role} · ${level}`;
}

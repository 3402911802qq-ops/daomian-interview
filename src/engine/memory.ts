import { DIMENSION_LIST, DIMENSIONS, ROLES } from '../data/roles';
import {
  DIMENSION_KEYS,
  type DimensionKey,
  type InterviewArchive,
  type KnowledgeCard,
  type MemoryProfile,
} from '../types';

const round1 = (value: number) => Math.round(value * 10) / 10;

function lowestDimension(scores: Record<DimensionKey, number>): DimensionKey {
  return [...DIMENSION_KEYS].sort((a, b) => scores[a] - scores[b])[0];
}

function highestDimension(scores: Record<DimensionKey, number>): DimensionKey {
  return [...DIMENSION_KEYS].sort((a, b) => scores[b] - scores[a])[0];
}

/** 从归档记录中聚合出跨场次的长期记忆。 */
export function buildMemoryProfile(archives: InterviewArchive[]): MemoryProfile {
  const sorted = [...archives].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
  );
  const sessionCount = sorted.length;

  if (sessionCount === 0) {
    return {
      sessionCount: 0,
      avgScore: 0,
      totalAnswers: 0,
      totalChars: 0,
      dimensionAverages: { logic: 0, data: 0, business: 0, execution: 0, reflection: 0 },
      weakest: null,
      strongest: null,
      weakestStreak: 0,
      strongestStreak: 0,
      latestScore: null,
      scoreDelta: null,
      trend: [],
      roleCounts: {},
      insights: [],
      nextFocus: null,
    };
  }

  const dimensionAverages = {} as Record<DimensionKey, number>;
  for (const key of DIMENSION_KEYS) {
    const total = sorted.reduce((sum, archive) => {
      const dimension = archive.report.dimensions.find((item) => item.key === key);
      return sum + (dimension?.score ?? 0);
    }, 0);
    dimensionAverages[key] = round1(total / sessionCount);
  }

  const avgScore = round1(
    sorted.reduce((sum, archive) => sum + archive.report.overall, 0) / sessionCount,
  );
  const weakest = lowestDimension(dimensionAverages);
  const strongest = highestDimension(dimensionAverages);

  const archiveWeakest = sorted.map((archive) => {
    const scores = Object.fromEntries(
      archive.report.dimensions.map((item) => [item.key, item.score]),
    ) as Record<DimensionKey, number>;
    return lowestDimension(scores);
  });
  const archiveStrongest = sorted.map((archive) => {
    const scores = Object.fromEntries(
      archive.report.dimensions.map((item) => [item.key, item.score]),
    ) as Record<DimensionKey, number>;
    return highestDimension(scores);
  });

  let weakestStreak = 0;
  for (let i = archiveWeakest.length - 1; i >= 0; i -= 1) {
    if (archiveWeakest[i] === weakest) weakestStreak += 1;
    else break;
  }
  let strongestStreak = 0;
  for (let i = archiveStrongest.length - 1; i >= 0; i -= 1) {
    if (archiveStrongest[i] === strongest) strongestStreak += 1;
    else break;
  }

  const latestScore = sorted[sessionCount - 1].report.overall;
  const previousScore = sessionCount >= 2 ? sorted[sessionCount - 2].report.overall : null;
  const scoreDelta = previousScore === null ? null : latestScore - previousScore;

  const roleCounts: MemoryProfile['roleCounts'] = {};
  for (const archive of sorted) {
    roleCounts[archive.role] = (roleCounts[archive.role] ?? 0) + 1;
  }

  const weakInfo = DIMENSIONS[weakest];
  const strongInfo = DIMENSIONS[strongest];
  const insights: string[] = [];
  insights.push(
    sessionCount === 1
      ? `已完成第一场模拟面试，得分 ${latestScore} 分。`
      : `已完成 ${sessionCount} 场模拟面试，平均 ${avgScore} 分，最近一场 ${latestScore} 分。`,
  );
  if (scoreDelta !== null) {
    if (scoreDelta > 0) insights.push(`最近一场较上一场提升 ${scoreDelta} 分，进步正在发生。`);
    else if (scoreDelta < 0) insights.push(`最近一场较上一场下降 ${Math.abs(scoreDelta)} 分，先复盘失分点再继续。`);
    else insights.push('最近两场分数持平，说明能力在巩固，下一步要突破薄弱项。');
  }
  if (weakestStreak >= 2) {
    insights.push(`连续 ${weakestStreak} 场在「${weakInfo.label}」上得分最低，这是下一阶段最值得优先突破的短板。`);
  } else if (strongestStreak >= 2) {
    insights.push(`连续 ${strongestStreak} 场在「${strongInfo.label}」上保持相对优势，可以把它提炼成你的面试标签。`);
  } else {
    insights.push(`相对优势是「${strongInfo.label}」，优先补强「${weakInfo.label}」。`);
  }

  return {
    sessionCount,
    avgScore,
    totalAnswers: sorted.reduce((sum, archive) => sum + archive.answers.length, 0),
    totalChars: sorted.reduce(
      (sum, archive) =>
        sum + archive.answers.reduce((chars, item) => chars + Array.from(item.answer).length, 0),
      0,
    ),
    dimensionAverages,
    weakest,
    strongest,
    weakestStreak,
    strongestStreak,
    latestScore,
    scoreDelta,
    trend: sorted.map((archive) => ({
      date: archive.createdAt,
      score: archive.report.overall,
      role: archive.role,
    })),
    roleCounts,
    insights,
    nextFocus: `下一场面试官会重点追问「${weakInfo.label}」：${weakInfo.card.formula}。`,
  };
}

/** 下一场面试开场前，面试官从长期记忆中调取的一段话。 */
export function buildMemoryRecall(profile: MemoryProfile | null): string | null {
  if (!profile || !profile.weakest || profile.sessionCount === 0) return null;
  const weak = DIMENSIONS[profile.weakest];
  const scope =
    profile.weakestStreak >= 2
      ? `连续 ${profile.weakestStreak} 场`
      : profile.sessionCount === 1
        ? '上一场'
        : '最近几场';
  const opener =
    profile.avgScore >= 80
      ? '我先调出了你的面试记忆，整体基础不错。'
      : '在开始前，我先调出了你的面试记忆。';
  return `${opener}${scope}在「${weak.label}」上还有提升空间，今天我会重点追问这一点。不用紧张，把判断依据和过程讲清楚就好。`;
}

/**
 * 当前最该掌握的知识卡片：按长期平均分从低到高取两张。
 * 它们是“记忆”的延伸——记录第 2 步是记住，第 3 步是给出下一次可练的方法。
 */
export function getKnowledgeCards(profile: MemoryProfile): KnowledgeCard[] {
  if (profile.sessionCount === 0 || !profile.weakest) return [];
  return DIMENSION_LIST.map((item) => ({
    dimension: item.key,
    score: profile.dimensionAverages[item.key],
    card: item.card,
  }))
    .sort((a, b) => a.score - b.score)
    .slice(0, 2)
    .map((item) => item.card);
}

export function getRoleLabel(role: InterviewArchive['role']): string {
  return ROLES[role].name;
}

import { DIMENSIONS } from '../data/roles';
import {
  DIMENSION_KEYS,
  type AnswerEvaluation,
  type DimensionKey,
  type Focus,
  type FollowUp,
  type Question,
} from '../types';

const clamp = (value: number, min = 0, max = 100) => Math.max(min, Math.min(max, value));
const unique = (items: string[]) => Array.from(new Set(items));

function countDistinct(text: string, terms: string[]): number {
  const lower = text.toLowerCase();
  return terms.filter((term) => lower.includes(term.toLowerCase())).length;
}

function matchCount(text: string, regex: RegExp): number {
  const matches = text.match(regex);
  return matches ? unique(matches).length : 0;
}

/** 把日期等非业务数字遮掉，避免“2024 年”被误当成量化结果。 */
function maskNonMetricNumbers(text: string): string {
  return text
    .replace(/(?:19|20)\d{2}\s*年(?:度)?/g, ' ')
    .replace(/\d{1,2}\s*月(?:份)?/g, ' ')
    .replace(/\d{1,2}\s*[日号]/g, ' ')
    .replace(/\d{1,2}\s*[:：]\s*\d{2}/g, ' ')
    .replace(/\d+\s*年(?:以上)?(?:工作|经验|从业|就读|毕业)?/g, ' ')
    .replace(
      /(?:做了|用了|持续|经过|历时|干了|花了|等待)\s*\d+(?:\.\d+)?\s*个?\s*(?:天|周|个月|月|小时|分钟)/g,
      ' ',
    );
}

/** 提取带有业务含义的数字表达，如 30%、5 个百分点、3 家、从 18% 到 26%。 */
export function extractMetricExpressions(text: string): string[] {
  const masked = maskNonMetricNumbers(text);
  const found: string[] = [];
  const unitPattern =
    /(?:\d+(?:\.\d+)?\s*(?:%|％|个百分点|pp|万|亿|千|百|元|块|单|人|次|家|个|天|周|个月|月|年|倍|分钟|小时|公里|km|克|件|户|位|条|场|轮|分|秒|点|所|款|套|台|辆|份|张|笔|座))/gi;
  const rangePattern =
    /(?:从\s*)?\d+(?:\.\d+)?\s*(?:%|％)?\s*(?:提升|增长|上涨|提高|下降|降低|下滑|涨|跌|减少|增加|到|至|变)\s*(?:了|到|至)?\s*\d+(?:\.\d+)?\s*(?:%|％|个百分点|pp)?/gi;
  const qualitativePattern = /(?:翻倍|翻了一番|腰斩|减半|[一二两三四五六七八九十半]\s*(?:成|倍))/g;

  for (const pattern of [unitPattern, rangePattern, qualitativePattern]) {
    const matches = masked.match(pattern);
    if (matches) found.push(...matches.map((item) => item.replace(/\s+/g, '').toLowerCase()));
  }
  return unique(found);
}

const METRIC_TERMS = [
  'gmv', 'roi', 'cac', 'ltv', 'take rate', 'ctr', 'cvr', 'dau', 'mau', 'uv', 'pv', 'nps',
  '转化率', '转化', '复购率', '复购', '留存率', '留存', '核销率', '核销', '客单价', '客单',
  '履约率', '履约', '渗透率', '渗透', '活跃度', '月活', '订单量', '单量', '市占率', '市占',
  '毛利率', '利润率', '坪效', '人效', '动销率', '动销', '退款率', '退款', '投诉率', '投诉',
  '满意度', '获客成本', '补贴率', '频次', '上线率', '激活率', '目标达成', '完成率', '续费率',
  '续费', '首单', '次日留存', '7日留存', '30日留存', '复购周期', '回收期', '成本', '预算',
  '收入', '利润', '占比', '漏斗', '客诉', '复访', '转介绍', '转化成本', '产出',
];

const DATA_METHOD_TERMS = [
  '口径', '基线', '对照', '对照组', 'a/b', 'ab test', 'ab测试', '实验', '假设', '验证', '归因',
  '分层', '拆解', '漏斗', '同比', '环比', '投入产出', '收益', '样本', '显著性', '先行指标', '护栏',
  '监控', '预警', '回收期', '基准', '增量', '去重', '分母', '分子', '统计周期', '数据',
];

const DOMAIN_TERMS = [
  'o2o', '线上', '线下', '到店', '到家', '本地生活', '门店', '商家', '商户', '用户', '骑手',
  '履约', '核销', '团购', '外卖', '即时零售', '闪购', '商圈', '地推', '私域', '社群', '会员',
  '复购', '留存', '拉新', '转化', '补贴', '优惠券', '发券', '领券', '用券', '品类', '供给',
  '需求', '双边', '平台', '客诉', '评分', '评价', '退款', '客服', '运力', '配送', '探店', '直播',
  '种草', '市占', '竞对', '竞争对手', '流量', '曝光', '点击', '进店', '首单', '动销', '签约',
  'bd', '客户', '经营', '权益', '商家端', '用户端', '场景', '频次', '客单价', 'gmv', 'roi',
  'cac', 'ltv', '成本', '利润', '效率', '体验',
];

const ADVANCED_TERMS = [
  '双边', '供给侧', '需求侧', '履约', '复购', '留存', 'ltv', 'cac', 'roi', '单位经济', '密度',
  '频次', '客单价', 'gmv', '市占', '竞争', '壁垒', '用户体验', '商家价值', '平台收益', '成本',
  '效率', '补贴效率', '交叉销售', '品类结构', '分层', '试验', '实验', '灰度', '归因', '长期',
  '短期', '生态', '飞轮', '增量', '利润', '现金流', '回收期', 'take rate', '渗透', '单位模型',
  '北极星', '护栏', '优先级', '取舍', '权衡', '资源', '风险', '预算', '转化',
];

const STRUCTURE_TERMS = [
  '首先', '其次', '再次', '然后', '最后', '第一', '第二', '第三', '一是', '二是', '三是',
  '一方面', '另一方面', '总之', '总的来说', '结论', '优先级', '拆解', '分两步', '分三步',
  '分为', '拆成', '先看', '再看', '逐层', '第一步', '第二步', '第三步', '步骤', '先做', '再做',
  '然后做', '接着', '最终', '关键', '核心是',
];

const CAUSAL_TERMS = [
  '因为', '所以', '因此', '导致', '从而', '进而', '但是', '不过', '同时', '如果', '那么',
  '意味着', '取决于', '原因', '在于', '通过', '用来', '为了', '否则', '相比', '对比',
  '而不是', '不仅', '而且', '取舍', '权衡', '会带来', '影响',
];

const ACTION_VERBS = [
  '负责', '主导', '牵头', '参与', '协助', '配合', '策划', '设计', '搭建', '制定', '推进',
  '落地', '协调', '联动', '谈判', '拜访', '执行', '优化', '迭代', '测试', '实验', '培训',
  '召回', '触达', '地推', '上线', '管控', '跟踪', '跟进', '梳理', '拆解', '分析', '排查',
  '诊断', '定位', '建立', '组织', '发起', '完成', '推动', '整合', '调整', '谈', '签', '跑',
  '做', '写', '联系', '维护', '复盘', '汇报', '拉齐', '对齐', '输出', '监控', '盯', '调度',
  '配置', '盘点', '扫街', '沟通', '开发', '拓展', '激活', '分群', '灰度', '验证', '收集',
  '访谈', '回访', '复访', '带教', '赋能', '改进', '安排', '分配', '落实', '督促', '争取',
];

const CROSS_TEAM_TERMS = [
  '协同', '联动', '跨部门', '协调', '配合', '拉齐', '对齐', '产研', '产品', '研发', '设计',
  '市场', '销售', 'bd', '客服', '运营', '商家', '仓库', '配送', '骑手', '财务', '法务',
  '上级', '总部', '团队', '业务方', '技术',
];

const SEQUENCE_TERMS = [
  '先', '然后', '接着', '最后', '首先', '其次', '再', '第一步', '第二步', '上线前',
  '首月', '首周', '第一周', '前7天', '前 7 天', '前30天', '前 30 天', '每天', '每周',
  '48小时', '48 小时', '3天', '3 天', '月底', '当周', '当天', '第一时间', '分阶段',
];

const OUTCOME_TERMS = [
  '结果', '最终', '达成', '提升', '降低', '增长', '下降', '完成', '上线', '落地', '产出',
  '复购', '转化', '核销', '盈利', '签约', '节省', '缩短', '带来',
];

const REFLECTION_TERMS = [
  '复盘', '反思', '总结', '教训', '收获', '沉淀', '如果重来', '如果再来', '下一次', '下次',
  '改进', '优化方向', '迭代', '不足', '问题出在', '归因', '意识到', '学到', '成长',
  '方法论', 'sop', '机制', '后来改', '后来调整', '回顾', '不足之处', '做得不够',
];

const DEPTH_TERMS = [
  '为什么', '原因', '根源', '本质', '假设', '验证', '取舍', '权衡', 'trade-off', '长期',
  '短期', '提前', '预警', '止损', '指标', '机制', '流程', '可复用', '迁移', '边界',
  '系统性', '结构化', '延迟满足', '即时满足', '归因', '对照', '变量', '条件',
];

const FUTURE_TERMS = [
  '如果重来', '如果再来', '下一次', '下次', '后来', '改为', '调整为', '改成', '建立',
  '沉淀', '形成机制', '提前', '止损', '预警', '避免', '复现', '复用',
];

const OWNERSHIP_REGEX =
  /我(?:负责|主导|牵头|推动|搭建|制定|设计|策划|独立|带着|带团队|跟进|落地|协调|谈|执行|发起|组织|完成|优化|复盘|主动|提出|发现|拉齐|对齐|调整|把|主导做|推动做|先|具体)/g;

function sentenceCount(text: string): number {
  return text
    .split(/[。！？!?；;\n]+/)
    .map((item) => item.trim())
    .filter((item) => Array.from(item).length >= 4).length;
}

function lengthBonus(length: number): number {
  if (length < 25) return 0;
  if (length < 50) return 4;
  if (length < 100) return 8;
  if (length < 180) return 11;
  return 14;
}

function computeSignals(text: string, questionTags: string[] = []) {
  const trimmed = text.trim();
  const length = Array.from(trimmed).length;
  const numericExpressions = extractMetricExpressions(trimmed);
  const numericCount = numericExpressions.length;
  const metricTermCount = countDistinct(trimmed, METRIC_TERMS);
  const dataMethodCount = countDistinct(trimmed, DATA_METHOD_TERMS);
  const domainHits = countDistinct(trimmed, DOMAIN_TERMS);
  const advancedCount = countDistinct(trimmed, ADVANCED_TERMS);
  const actionCount = countDistinct(trimmed, ACTION_VERBS);
  const ownershipCount = matchCount(trimmed, OWNERSHIP_REGEX);
  const reflectionCount = countDistinct(trimmed, REFLECTION_TERMS);
  const depthCount = countDistinct(trimmed, DEPTH_TERMS);
  const futureCount = countDistinct(trimmed, FUTURE_TERMS);
  const structureCount =
    countDistinct(trimmed, STRUCTURE_TERMS) + (/先[^。！？!?\n]{1,24}再/.test(trimmed) ? 1 : 0);
  const causalCount = countDistinct(trimmed, CAUSAL_TERMS);
  const crossTeamCount = countDistinct(trimmed, CROSS_TEAM_TERMS);
  const sequenceCount = countDistinct(trimmed, SEQUENCE_TERMS);
  const outcomeCount = countDistinct(trimmed, OUTCOME_TERMS);
  const tagHits = countDistinct(trimmed, questionTags);
  const sentences = sentenceCount(trimmed);

  return {
    trimmed,
    length,
    numericExpressions,
    numericCount,
    metricTermCount,
    dataMethodCount,
    domainHits,
    advancedCount,
    actionCount,
    ownershipCount,
    reflectionCount,
    depthCount,
    futureCount,
    structureCount,
    causalCount,
    crossTeamCount,
    sequenceCount,
    outcomeCount,
    tagHits,
    sentences,
  };
}

function resolveFocus(focus: Focus | undefined): Array<{ key: DimensionKey; weight: number }> {
  return DIMENSION_KEYS.map((key) => ({ key, weight: focus?.[key] ?? 0 })).sort(
    (a, b) => b.weight - a.weight,
  );
}

export interface QuestionLike {
  prompt?: string;
  focus?: Focus;
  tags?: string[];
}

/**
 * 本地规则评估：基于回答长度、结构词、数字表达、O2O 关键词、行动词与复盘信号给出可解释的估分。
 * 它是离线可用的练习反馈，不等同于真实面试官的最终判断。
 */
export function evaluateAnswer(
  question: QuestionLike,
  answer: string,
  focusOverride?: Focus,
): AnswerEvaluation {
  const questionTags = Array.isArray(question.tags) ? question.tags : [];
  const focus = focusOverride ?? question.focus;
  const s = computeSignals(answer, questionTags);
  const focusRanked = resolveFocus(focus);
  const primaryDimension = focusRanked[0]?.key ?? 'logic';
  const shortCap = s.length < 12 ? 35 : s.length < 25 ? 48 : 100;

  let logic =
    40 +
    lengthBonus(s.length) +
    Math.min(s.sentences, 5) * 2 +
    Math.min(s.structureCount, 5) * 4 +
    Math.min(s.causalCount, 6) * 2;
  if (s.length >= 80 && s.structureCount >= 2) logic += 4;
  if (s.tagHits >= 2) logic += 2;
  logic = clamp(logic, 0, 100);

  let data =
    36 +
    Math.min(s.numericCount, 6) * 5 +
    Math.min(s.metricTermCount, 7) * 3 +
    Math.min(s.dataMethodCount, 6) * 3;
  if (s.numericCount >= 2 && s.metricTermCount >= 2) data += 4;
  if (s.numericCount === 0) data = Math.min(data, 66);
  data = clamp(data, 0, 100);

  let business =
    36 +
    Math.min(s.domainHits, 8) * 4 +
    Math.min(s.advancedCount, 8) * 3 +
    Math.min(s.tagHits, 4) * 2;
  if (s.domainHits === 0) business = Math.min(business, 52);
  business = clamp(business, 0, 100);

  let execution =
    36 +
    Math.min(s.actionCount, 8) * 4 +
    Math.min(s.ownershipCount, 3) * 4 +
    Math.min(s.crossTeamCount, 4) * 2 +
    Math.min(s.sequenceCount, 4) * 2 +
    (s.numericCount >= 1 ? 2 : 0) +
    Math.min(s.outcomeCount, 3) * 2;
  if (s.actionCount === 0) execution = Math.min(execution, 48);
  execution = clamp(execution, 0, 100);

  let reflection =
    38 +
    Math.min(s.reflectionCount, 6) * 5 +
    Math.min(s.depthCount, 6) * 3 +
    Math.min(s.futureCount, 4) * 3;
  if (s.reflectionCount === 0) reflection = Math.min(reflection, 48);
  if (s.reflectionCount >= 2 && s.futureCount >= 1) reflection += 4;
  reflection = clamp(reflection, 0, 100);

  const dimensions: Record<DimensionKey, number> = {
    logic: Math.round(Math.min(logic, shortCap)),
    data: Math.round(Math.min(data, shortCap)),
    business: Math.round(Math.min(business, shortCap)),
    execution: Math.round(Math.min(execution, shortCap)),
    reflection: Math.round(Math.min(reflection, shortCap)),
  };

  const totalWeight = focusRanked.reduce((sum, item) => sum + item.weight, 0) || 1;
  const weighted = focusRanked.reduce(
    (sum, item) => sum + dimensions[item.key] * item.weight,
    0,
  );
  const score = Math.round(clamp(weighted / totalWeight, 0, 100));

  const strengths: string[] = [];
  const improvements: string[] = [];
  const addStrength = (value: string) => {
    if (!strengths.includes(value)) strengths.push(value);
  };
  const addImprovement = (value: string) => {
    if (!improvements.includes(value)) improvements.push(value);
  };

  for (const { key, weight } of focusRanked) {
    if (weight <= 0) continue;
    switch (key) {
      case 'logic':
        if (s.structureCount >= 2 && s.length >= 70) {
          addStrength('表达有层次，能顺着一条主线把观点和事实接起来。');
        } else if (s.length >= 120) {
          addStrength('内容比较完整，能看出你做过多角度思考。');
        } else if (s.length >= 35) {
          addStrength('回应比较直接，能抓住问题本身。');
        } else {
          addImprovement('先用一句话给出结论，再按「判断—拆解—动作—结果」分点展开。');
        }
        if (s.structureCount < 2 && weight >= 0.15) {
          addImprovement('用「第一、第二、第三」或「首先、其次、最后」让层次更明显。');
        }
        if (s.length < 60) {
          addImprovement('展开到 2–3 个要点，每个要点配一个具体例子，不要只给结论。');
        }
        break;
      case 'data':
        if (s.numericCount >= 2 && s.metricTermCount >= 1) {
          addStrength('能用具体数字说明结果，比只说“提升了”更可信。');
        } else if (s.metricTermCount >= 2) {
          addStrength('有指标意识，知道用业务指标来衡量问题。');
        }
        if (s.numericCount === 0) {
          addImprovement('补充关键数字：原来是多少、变化到多少、统计周期和口径是什么。');
          if (s.tagHits === 0) addImprovement('至少说出一个核心指标，例如转化率、复购率、核销率或 ROI。');
        } else if (s.numericCount === 1) {
          addImprovement('只有一个数字还不够，补充基线、对照或时间窗口会让结果更有说服力。');
        }
        if (s.dataMethodCount < 2 && weight >= 0.2) {
          addImprovement('说明你如何验证或归因，例如分层对比、A/B 实验或投入产出测算。');
        }
        break;
      case 'business':
        if (s.domainHits >= 4 && s.advancedCount >= 2) {
          addStrength('能把动作放回 O2O 的用户、商家和履约链路里思考。');
        } else if (s.domainHits >= 2) {
          addStrength('有 O2O 场景意识，能结合门店、用户或商家来谈。');
        }
        if (s.domainHits < 3) {
          addImprovement('多说一层业务影响：这个动作分别改变了用户、商家或平台的什么指标。');
        }
        if (s.advancedCount < 3 && weight >= 0.2) {
          addImprovement('补充背后的业务判断：为什么先做这件事，它会带来什么连锁反应，代价是什么。');
        }
        break;
      case 'execution':
        if (s.actionCount >= 4 && s.ownershipCount >= 1) {
          addStrength('动作比较具体，也能听出你个人在其中负责了什么。');
        } else if (s.actionCount >= 3) {
          addStrength('做事有步骤感，不是只停留在想法层面。');
        }
        if (s.ownershipCount === 0) {
          addImprovement('把“我们”换成“我”：说清你具体负责哪一步、如何推动别人配合。');
        }
        if (s.actionCount < 3 && weight >= 0.15) {
          addImprovement('再具体一点：你最先做了什么、怎么协同、卡点如何解决。');
        }
        if (s.crossTeamCount === 0 && s.sequenceCount === 0 && weight >= 0.2) {
          addImprovement('补充推进节奏和协同对象，例如先做什么、和谁拉齐、多久复盘一次。');
        }
        break;
      case 'reflection':
        if (s.reflectionCount >= 2 && s.futureCount >= 1) {
          addStrength('有复盘意识，能从结果反推原因，并说出下一次怎么改。');
        } else if (s.reflectionCount >= 1) {
          addStrength('注意到了复盘，说明你不只是埋头做事。');
        }
        if (s.reflectionCount === 0) {
          addImprovement('结尾补一句复盘：问题出在哪、下次会怎么改、用什么指标提前预警。');
        }
        if (s.futureCount === 0 && weight >= 0.2) {
          addImprovement('把反思落到下一次行动：具体改哪一步、怎么验证改进有效。');
        }
        if (s.depthCount < 2 && weight >= 0.25) {
          addImprovement('再往深处归因：是目标、策略、执行还是外部变量出了问题，依据是什么。');
        }
        break;
    }
  }

  if (strengths.length === 0) {
    if (s.numericCount > 0) addStrength('回答里有数字意识，愿意用结果来支撑观点。');
    else if (s.actionCount > 0) addStrength('能联系到具体做法，不是空谈概念。');
    else strengths.push('正面回应了问题，态度是开放的。');
  }
  if (improvements.length === 0) {
    if (s.length < 160) {
      addImprovement('可以再补充一个具体例子，让面试官更有画面感。');
    } else {
      addImprovement('信息量已经不错，下一步可以压缩到 3 个要点，让主线更突出。');
    }
  }

  // 建议已按面试官最关心的维度排序，追问和报告里会优先展示最相关的一条。
  return {
    score,
    dimensions,
    primaryDimension,
    strengths: strengths.slice(0, 3),
    improvements: improvements.slice(0, 3),
    coaching: DIMENSIONS[primaryDimension].tip,
    signals: {
      length: s.length,
      numericCount: s.numericCount,
      metricTermCount: s.metricTermCount,
      domainHits: s.domainHits,
      actionCount: s.actionCount,
      ownershipCount: s.ownershipCount,
      reflectionCount: s.reflectionCount,
      structureCount: s.structureCount,
      causalCount: s.causalCount,
      hasData: s.numericCount > 0,
      hasOwnership: s.ownershipCount > 0,
      hasReflection: s.reflectionCount > 0,
      hasStructure: s.structureCount > 0,
    },
    source: 'local',
  };
}

/** 根据回答质量决定是否触发一次追问，让面试更接近真实对话。 */
export function shouldAskFollowUp(
  question: Question,
  answer: string,
  evaluation: AnswerEvaluation,
): boolean {
  if (!question.followUp) return false;
  const length = Array.from(answer.trim()).length;
  if (length < 20) return true;
  if (evaluation.score < 66) return true;
  if (evaluation.primaryDimension === 'data' && evaluation.signals.numericCount === 0) return true;
  if (evaluation.primaryDimension === 'business' && evaluation.signals.domainHits < 3) return true;
  if (evaluation.primaryDimension === 'execution' && evaluation.signals.ownershipCount === 0) return true;
  if (evaluation.primaryDimension === 'reflection' && evaluation.signals.reflectionCount === 0) return true;
  if (
    evaluation.primaryDimension === 'logic' &&
    evaluation.signals.structureCount === 0 &&
    evaluation.signals.length >= 60
  ) {
    return true;
  }
  return false;
}

/** 生成面试官的即时反应，不提前泄露分数。 */
export function buildReaction(
  evaluation: AnswerEvaluation,
  next: 'followup' | 'next' | 'closing',
): string {
  const strength = evaluation.strengths[0] ?? '我听到了你的思路。';
  const improvement = evaluation.improvements[0] ?? '可以再举一个具体例子。';
  if (next === 'followup') {
    if (evaluation.score >= 74) {
      return `这一点讲得比较清楚。${strength} 我想顺着里面的细节再追一步，看看你的判断是怎么做出来的。`;
    }
    return `我先接住你刚才的思路。为了把它讲得更实，我想再追问一个细节。`;
  }
  if (next === 'closing') {
    return '好的，今天的问题就到这里。谢谢你认真回答每一个问题，我会把刚才的记录整理成评估，并归档到你的面试记忆库。';
  }
  if (evaluation.score >= 82) {
    return `这一点讲得很扎实。${strength}`;
  }
  if (evaluation.score >= 68) {
    return `我记下了。${strength} 如果还能再往前一步：${improvement}`;
  }
  return `我记下了你的思路。这里有一个小建议：${improvement} 我们继续往下聊。`;
}

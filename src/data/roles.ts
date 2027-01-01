import type { DimensionKey, KnowledgeCard, LevelId, RoleId, RoundCount } from '../types';

export interface RoleInfo {
  id: RoleId;
  name: string;
  shortName: string;
  english: string;
  tagline: string;
  description: string;
  keywords: string[];
  focusAreas: string[];
}

export const ROLES: Record<RoleId, RoleInfo> = {
  'user-growth': {
    id: 'user-growth',
    name: '用户增长运营',
    shortName: '用户增长',
    english: 'GROWTH',
    tagline: '拉新、转化、留存与复购',
    description: '用权益、内容和渠道把用户拉进来，再让他们愿意反复下单。',
    keywords: [
      '拉新',
      '留存',
      '复购',
      '转化率',
      '获客成本',
      'CAC',
      'LTV',
      'ROI',
      '私域',
      '社群',
      '会员',
      '用户分层',
      '补贴',
      '核销率',
      'A/B测试',
      '首单',
    ],
    focusAreas: ['增长漏斗', '用户分层', '补贴效率', '私域复购'],
  },
  'merchant-ops': {
    id: 'merchant-ops',
    name: '商家运营',
    shortName: '商家运营',
    english: 'MERCHANT',
    tagline: '供给、动销与商家经营',
    description: '让商家愿意上线、会经营、能赚钱，把供给质量做厚。',
    keywords: [
      '商家运营',
      '商户',
      '动销率',
      'GMV',
      '供给',
      '商家分层',
      '履约',
      '评分',
      '经营诊断',
      '上线率',
      '核销率',
      '品类',
      '培训',
      'BD协同',
      '活动运营',
      '复购',
    ],
    focusAreas: ['商家分层', '动销提升', '经营诊断', '供给质量'],
  },
  'city-ops': {
    id: 'city-ops',
    name: '城市运营',
    shortName: '城市运营',
    english: 'CITY',
    tagline: '城市冷启动、增长与单位经济',
    description: '在局部市场里同时管好用户、供给、履约和利润。',
    keywords: [
      '城市运营',
      '单量',
      '市占',
      '冷启动',
      '城市模型',
      '单位经济模型',
      '履约时效',
      '运力',
      '补贴效率',
      'ROI',
      '商圈',
      '复购',
      '供给密度',
      '竞对',
      '利润',
      '增长',
    ],
    focusAreas: ['城市冷启动', '单位经济', '竞争策略', '履约体验'],
  },
  'product-ops': {
    id: 'product-ops',
    name: '产品运营',
    shortName: '产品运营',
    english: 'PRODUCT',
    tagline: '功能渗透、需求洞察与实验',
    description: '把用户问题和业务目标翻译成可验证的产品运营动作。',
    keywords: [
      '产品运营',
      '用户增长',
      '漏斗',
      '埋点',
      '转化率',
      '留存',
      'A/B测试',
      '需求分析',
      '用户访谈',
      '灰度',
      '版本迭代',
      '数据指标',
      '功能渗透',
      '实验',
      'MVP',
      '用户反馈',
    ],
    focusAreas: ['功能渗透', '需求洞察', '实验设计', '跨团队协同'],
  },
  bd: {
    id: 'bd',
    name: '商务拓展 BD',
    shortName: '商务拓展',
    english: 'BUSINESS',
    tagline: '签约、激活与长期合作',
    description: '找到对的商家，谈下合作，并让它真正运转起来。',
    keywords: [
      '商务拓展',
      '签约',
      '商家拓展',
      '商户',
      '谈判',
      '拜访',
      '转化率',
      '动销',
      '上线率',
      'GMV',
      '合作方案',
      '渠道',
      '客户关系',
      '商圈',
      '异议处理',
      'ROI',
    ],
    focusAreas: ['商圈拓展', '谈判沟通', '签约质量', '商家激活'],
  },
};

export const ROLE_LIST: RoleInfo[] = Object.values(ROLES);

export const LEVELS: { id: LevelId; name: string; hint: string }[] = [
  { id: 'campus', name: '校招 / 实习', hint: '看重潜力和思维' },
  { id: 'junior', name: '1–3 年', hint: '看重独立执行' },
  { id: 'senior', name: '3–5 年', hint: '看重策略与业务判断' },
];

export const ROUND_OPTIONS: { id: RoundCount; name: string; hint: string }[] = [
  { id: 4, name: '快速热身', hint: '4 轮 · 10 分钟' },
  { id: 5, name: '标准模拟', hint: '5 轮 · 15 分钟' },
  { id: 6, name: '深度面', hint: '6 轮 · 20 分钟' },
];

export const LEVEL_NAMES: Record<LevelId, string> = {
  campus: '校招 / 实习',
  junior: '1–3 年',
  senior: '3–5 年',
};

export const ROUND_LABELS: Record<RoundCount, string> = {
  4: '快速热身',
  5: '标准模拟',
  6: '深度面',
};

export interface DimensionInfo {
  key: DimensionKey;
  label: string;
  shortLabel: string;
  english: string;
  description: string;
  weight: number;
  strengthTitle: string;
  strengthDetail: string;
  gapTitle: string;
  gapDetail: string;
  tip: string;
  card: KnowledgeCard;
}

export const DIMENSIONS: Record<DimensionKey, DimensionInfo> = {
  logic: {
    key: 'logic',
    label: '逻辑与表达',
    shortLabel: '逻辑表达',
    english: 'CLARITY',
    description: '结论是否清楚，层次是否分明，前后是否自洽。',
    weight: 0.2,
    strengthTitle: '表达有章法',
    strengthDetail: '你能让面试官较快跟上思路。继续坚持结论先行，再用要点和事实支撑。',
    gapTitle: '逻辑链条需要更清楚',
    gapDetail: '内容不少，但主线不够显性。先给判断，再分点展开，会更有说服力。',
    tip: '回答时先用一句话给结论，再按「背景—判断—动作—结果」展开；每次只讲一条主线，分点不超过三个。',
    card: {
      dimension: 'logic',
      title: '结构化表达骨架',
      formula: '结论 → 2–3 个要点 → 事实 → 回到目标',
      content: '先用一句话回答问题，再分点给出理由或动作，每个要点配一个事实或例子。',
    },
  },
  data: {
    key: 'data',
    label: '数据与量化',
    shortLabel: '数据量化',
    english: 'NUMBERS',
    description: '是否用指标、基线和结果说话，而不是只讲感受。',
    weight: 0.2,
    strengthTitle: '用数据说话',
    strengthDetail: '你会用数字交代结果和变化，这让经历更可信。下一场可以进一步说明口径与归因。',
    gapTitle: '量化证据还不够',
    gapDetail: '面试官听到了动作，却不太确定效果。下一次请带上基线、变化幅度和统计口径。',
    tip: '每个关键动作都配一个指标：基线、变化、口径。没有精确数据时，说明你当时用什么过程指标判断效果，以及大致量级。',
    card: {
      dimension: 'data',
      title: '数据表达四件套',
      formula: '基线 → 动作 → 变化 → 口径',
      content: '不要只说“提升明显”。说清原来多少、做了什么、变成多少、在什么时间范围和人群里统计。',
    },
  },
  business: {
    key: 'business',
    label: 'O2O 业务理解',
    shortLabel: '业务理解',
    english: 'BUSINESS',
    description: '是否理解用户、商家、履约与平台收益之间的联动。',
    weight: 0.25,
    strengthTitle: '有业务全局观',
    strengthDetail: '你能把动作放回 O2O 的链路里看，而不是只盯一个局部指标。这是很加分的业务感。',
    gapTitle: '业务视角还可再打开',
    gapDetail: '措施有了，但用户端、商家端和履约端的影响说得还不够。补上这一层，答案会更像业务负责人。',
    tip: '把问题放回 O2O 的双边结构：用户价值、商家价值、履约体验和平台收益。每提一个动作，至少讲清它影响了哪两端。',
    card: {
      dimension: 'business',
      title: 'O2O 双边视角',
      formula: '用户价值 × 商家价值 × 履约体验 × 平台收益',
      content: '任何动作都会在双边市场里产生连锁反应。分析时至少覆盖两端，并说明短期指标与长期体验的取舍。',
    },
  },
  execution: {
    key: 'execution',
    label: '落地与推进',
    shortLabel: '落地推进',
    english: 'EXECUTION',
    description: '动作是否具体，个人角色是否清晰，能否协同资源拿到结果。',
    weight: 0.2,
    strengthTitle: '落地有抓手',
    strengthDetail: '你的动作具体、个人角色清晰，面试官能看见你是怎么把事情推起来的。',
    gapTitle: '个人动作还不够具体',
    gapDetail: '目前更像在描述“我们做了什么”。说清你负责哪一段、先做什么、如何协同和解决卡点，会更有说服力。',
    tip: '把「我们做了」改成「我负责什么、先做什么、如何协同、卡点怎么解决」。用行动顺序代替职责罗列，让面试官看见你的个人杠杆。',
    card: {
      dimension: 'execution',
      title: '落地五问',
      formula: '目标 → 我的动作 → 协同对象 → 卡点 → 验证',
      content: '讲经历时，每个动作都回答这五个问题。重点不是做得多，而是你的个人动作如何改变了结果。',
    },
  },
  reflection: {
    key: 'reflection',
    label: '复盘与成长',
    shortLabel: '复盘成长',
    english: 'REFLECTION',
    description: '能否从结果中归因、提炼方法，并指导下一次行动。',
    weight: 0.15,
    strengthTitle: '复盘有深度',
    strengthDetail: '你不只停留在结果，还能归因、提炼方法并指导下一步。这是高潜候选人很重要的信号。',
    gapTitle: '复盘环节偏薄',
    gapDetail: '回答停在“做成了什么”。再补一句为什么成、哪里还能更好、下次如何提前发现，会更完整。',
    tip: '结果之后补上「归因—不足—下一次怎么改」，并说明你会用什么指标提前发现问题。把经验沉淀成可复用的方法。',
    card: {
      dimension: 'reflection',
      title: '复盘闭环',
      formula: '结果 → 归因 → 不足 → 改进 → 预警',
      content: '复盘不是自我批评，而是从结果倒推关键变量，形成下一次可执行、可验证的改进。',
    },
  },
};

export const DIMENSION_LIST: DimensionInfo[] = Object.values(DIMENSIONS);

export const DIMENSION_VERDICT_COMMENT: Record<
  DimensionKey,
  Record<'strong' | 'steady' | 'focus', string>
> = {
  logic: {
    strong: '主线清楚，能带着面试官走。',
    steady: '基本能讲明白，复杂问题上还可以更有层次。',
    focus: '先练“一句话结论 + 三个要点”的表达习惯。',
  },
  data: {
    strong: '有基线、有变化，数字用得比较自然。',
    steady: '有指标意识，关键结果还可以更具体。',
    focus: '每段经历至少补一个能说清口径的数据。',
  },
  business: {
    strong: '能同时看到用户、商家和平台的关系。',
    steady: '理解业务，但战略取舍和链条推演可以再深一层。',
    focus: '多练双边市场视角，别只停留在单点动作。',
  },
  execution: {
    strong: '动作具体，能体现你的个人推动力。',
    steady: '做过实事，但个人贡献和推进过程可以更突出。',
    focus: '把“我们”换成“我”，讲清动作顺序和协同。',
  },
  reflection: {
    strong: '会从结果反推原因，并沉淀成方法。',
    steady: '有复盘意识，可以再往归因和机制上走一步。',
    focus: '结尾养成习惯：归因、不足、下一步各说一句。',
  },
};

import { ROLES } from '../data/roles';
import {
  DIMENSION_KEYS,
  type DimensionKey,
  type InterviewReport,
  type QAItem,
  type ResumeChange,
  type ResumeRevision,
  type ResumeSuggestion,
  type RoleId,
} from '../types';
import { createId, truncate } from '../lib/utils';
import { extractMetricExpressions } from './evaluate';

export interface ResumeRevisionInput {
  resume: string;
  role: RoleId;
  answers: QAItem[];
  report: InterviewReport;
  createdAt?: string;
}

const OUTCOME_RE =
  /提升|提高|降低|增长|下降|下滑|增加|减少|节省|缩短|突破|翻倍|扭亏|盈利|做到|达到|带来|贡献|转化|复购|核销|gmv|roi|营收|利润|成本|签约|上线率|动销|留存|产出/i;

const COMMON_MATCH_WORDS = [
  '用户', '商家', '门店', '活动', '社群', '会员', '数据', '转化', '复购', '核销',
  '增长', '投放', '渠道', '产品', '功能', '运营', '平台', '订单', '履约', '签约',
  '地推', '拉新', '留存', '补贴', '权益', '价格', '销量', '成本', '利润', '项目',
  '新客', '老客', '首单', '私域', '流量', '曝光', '城市', '商圈', '品类', '供给',
];

const RESUME_ADVICE: Record<DimensionKey, { title: string; detail: string }> = {
  logic: {
    title: '把每条经历压缩成「结论—动作—结果」',
    detail: '删掉重复的职责描述，每条要点只保留一个核心贡献，把最有含金量的结果放在前面。面试官扫一眼就能抓住重点。',
  },
  data: {
    title: '给关键经历补上「基线—变化—口径」',
    detail: '挑 2–3 条最重要的经历，补上规模、动作和结果数字。没有精确数据时用估算量级并标注“约”，不要编造。',
  },
  business: {
    title: '让 O2O 的业务链路显性化',
    detail: '写清你面对的是用户端、商家端还是履约端，以及动作影响了哪两端。比如“商家联合券核销率提升…”，比“参与活动运营”更有信息量。',
  },
  execution: {
    title: '把“参与 / 配合”改成你的个人动作',
    detail: '每条要点至少包含一个具体动作和一个协同对象，体现你是如何推动事情的，而不是只罗列岗位职责。',
  },
  reflection: {
    title: '补一条可迁移的方法或复盘成果',
    detail: '如果曾沉淀 SOP、复盘机制或带教新人，单独写一条，证明你不只会执行，还能把经验变成组织能力。',
  },
};

const PLACEHOLDER_BY_CATEGORY: Record<string, string> = {
  data: '如覆盖 X 条数据 / X 个指标，推动 X 项优化，效率提升 Y%',
  community: '如覆盖用户 X 人，复购率从 X% 提升至 Y%',
  acquisition: '如带来新客 X 人，获客成本从 X 元降至 Y 元',
  campaign: '如参与用户 X 人，核销率从 X% 提升至 Y%，带动 GMV 达 Y 元',
  storefront: '如覆盖门店 X 家，店员引导率 / 核销率从 X% 提升至 Y%',
  merchant: '如签约或激活商家 X 家，带动 GMV 提升 Y%',
  product: '如功能渗透率从 X% 提升至 Y%，完成率提升 Z 个百分点',
  default: '如带来业务结果：核心指标从 X 提升至 Y（请填写真实数据）',
};

const ROLE_PLACEHOLDERS: Record<RoleId, string> = {
  'user-growth': '如带来新客 X 人，复购率从 X% 提升至 Y%',
  'merchant-ops': '如带动商家 X 家，动销率从 X% 提升至 Y%',
  'city-ops': '如覆盖 X 个商圈，单量提升 Y%，履约时效缩短 Z 分钟',
  'product-ops': '如功能使用率从 X% 提升至 Y%，完成率提升 Z 个百分点',
  bd: '如签约 X 家优质商家，上线率达到 Y%，带动 GMV 提升 Z%',
};

const CATEGORY_PATTERNS: { key: string; regex: RegExp }[] = [
  { key: 'data', regex: /数据|日报|报表|看板|埋点|指标|分析/g },
  { key: 'community', regex: /社群|私域|会员|复购|留存|活跃/g },
  { key: 'acquisition', regex: /拉新|地推|投放|渠道|裂变|获客|增长|新客/g },
  { key: 'campaign', regex: /活动|大促|发券|优惠券|核销|转化/g },
  { key: 'storefront', regex: /物料|店员|引导|培训|门店/g },
  { key: 'merchant', regex: /商家|门店|bd|签约|商户|供给|动销|团购/g },
  { key: 'product', regex: /产品|功能|上线|需求|迭代|体验|灰度/g },
];

function countOccurrences(text: string, regex: RegExp): number {
  const matches = text.toLowerCase().match(regex);
  return matches ? matches.length : 0;
}

function pickPlaceholder(content: string, role: RoleId): string {
  let bestKey = 'default';
  let bestCount = 0;
  for (const item of CATEGORY_PATTERNS) {
    const count = countOccurrences(content, item.regex);
    if (count > bestCount) {
      bestCount = count;
      bestKey = item.key;
    }
  }
  if (bestKey === 'default') return ROLE_PLACEHOLDERS[role];
  return PLACEHOLDER_BY_CATEGORY[bestKey];
}

/** 用更体现 ownership 的动词替换开头，不放大职责范围、不虚构事实。 */
export function strengthenOpening(content: string): string {
  const rules: { regex: RegExp; replace: string }[] = [
    { regex: /^主要负责/, replace: '统筹' },
    { regex: /^负责/, replace: '统筹' },
    { regex: /^主要参与/, replace: '深度参与' },
    { regex: /^参与/, replace: '深度参与' },
    { regex: /^协助(搭建|推进|完成|推动|策划|落地|跟进|运营|维护|管理|对接)/, replace: '协同$1' },
    { regex: /^协助负责/, replace: '协同推进' },
    { regex: /^协助/, replace: '协同推进' },
    { regex: /^帮助/, replace: '推动' },
    { regex: /^配合完成/, replace: '联动完成' },
    { regex: /^配合/, replace: '联动' },
  ];
  for (const rule of rules) {
    if (rule.regex.test(content)) {
      return content.replace(rule.regex, rule.replace);
    }
  }
  return content;
}

/** 从回答中提取带有数字和结果意味的句子，作为简历素材。 */
export function extractEvidenceSentences(answers: QAItem[]): string[] {
  const found: string[] = [];
  const seen = new Set<string>();
  const personalTypes = new Set(['intro', 'resume']);
  const personalExperienceHint = /有一次|当时|我曾经|我负责|我主导|我牵头|我策划|我搭建|我推动|我参与|我带着/;
  const hypotheticalHint = /如果|假设|假如|预期会|可能会|目标是|计划把/;
  for (const item of answers) {
    // 只从自我介绍、简历深挖，以及明确以亲身经历举例的复盘回答中提取素材。
    // 方法题、案例题、场景题里的数字通常是推演或假设，不应被当成候选人的真实成果。
    let sourceText = item.answer;
    if (!personalTypes.has(item.type)) {
      if (item.type !== 'reflect') continue;
      const personalStart = item.answer.search(personalExperienceHint);
      if (personalStart < 0) continue;
      // 复盘题常先讲通用判断、再举真实例子。只从“有一次 / 当时 / 我推动…”之后的个人例子中取证，
      // 避免把前面的分析框架和推演数字当成简历成果。
      sourceText = item.answer.slice(personalStart);
    }
    const sentences = sourceText
      .replace(/^[\s\-•*]+/gm, '')
      .split(/[\n。！？!?；;]+/)
      .map((sentence) => sentence.trim())
      .filter(Boolean);
    for (const rawSentence of sentences) {
      const cleaned = rawSentence.replace(/^我(?:们)?[，,、\s]*/, '').trim();
      const chars = Array.from(cleaned).length;
      if (chars < 10 || chars > 180) continue;
      if (hypotheticalHint.test(cleaned)) continue;
      const metrics = extractMetricExpressions(cleaned);
      if (metrics.length === 0) continue;
      if (metrics.length < 2 && !OUTCOME_RE.test(cleaned)) continue;
      const key = cleaned.replace(/[\s，,。！？!?；;]/g, '');
      if (!seen.has(key)) {
        seen.add(key);
        found.push(cleaned);
      }
    }
  }
  return found;
}

/** 从一句证据中挑出带指标的结果分句。 */
export function extractResultClauses(sentence: string): string[] {
  return sentence
    .split(/[，,；;]/)
    .map((clause) => clause.trim())
    .filter((clause) => extractMetricExpressions(clause).length > 0 && OUTCOME_RE.test(clause))
    .map((clause) =>
      clause
        .replace(/^(并且|并|最终|从而|使得?|让|带动|同时|成功|还|又)\s*/, '')
        .replace(/^我(?:们)?\s*/, '')
        .replace(/[。.!！]+$/, '')
        .trim(),
    )
    .filter(Boolean);
}

function cleanEvidence(sentence: string): string {
  return sentence
    .replace(/^我(?:们)?[，,、\s]*/, '')
    .replace(/[。；;]+$/, '')
    .trim();
}

function bigramSet(text: string): Set<string> {
  const chunks = text.toLowerCase().match(/[\u4e00-\u9fa5a-z0-9]+/g) ?? [];
  const grams = new Set<string>();
  for (const chunk of chunks) {
    const chars = Array.from(chunk);
    for (let i = 0; i < chars.length - 1; i += 1) {
      const gram = chars[i] + chars[i + 1];
      if (!/^\d+$/.test(gram)) grams.add(gram);
    }
  }
  return grams;
}

function matchScore(bullet: string, evidence: string, keywords: string[]): number {
  const bulletLower = bullet.toLowerCase();
  const evidenceLower = evidence.toLowerCase();
  const sharedKeywords = keywords.filter(
    (word) => bulletLower.includes(word.toLowerCase()) && evidenceLower.includes(word.toLowerCase()),
  ).length;
  const bulletGrams = bigramSet(bullet);
  const evidenceGrams = bigramSet(evidence);
  let sharedGrams = 0;
  for (const gram of bulletGrams) {
    if (evidenceGrams.has(gram)) sharedGrams += 1;
  }
  return sharedKeywords * 2.2 + sharedGrams * 0.35;
}

function matchKeywordsForRole(role: RoleId): string[] {
  return Array.from(new Set([...ROLES[role].keywords, ...COMMON_MATCH_WORDS]));
}

function rewriteWithEvidence(base: string, resultClauses: string[]): string {
  const trimmed = base.replace(/[。；;，,！!]+$/, '').trim();
  return `${trimmed}；结果：${resultClauses.join('，')}。`;
}

function evidenceSignature(sentence: string): string {
  const clauses = extractResultClauses(sentence);
  if (clauses.length === 0) {
    return sentence.replace(/[\s，,。！？!?；;]/g, '').toLowerCase();
  }
  return clauses
    .join('|')
    .replace(/新客(?:获客)?成本|获客成本/g, '获客成本')
    .replace(/[\s，,。！？!?；;]/g, '')
    .toLowerCase();
}

/**
 * 同一个结果可能在多轮回答里被重复提到。按“结果指纹”去重，并优先保留与简历要点最贴合的那一句，
 * 避免把同一个数字硬塞进多条不相关的经历。
 */
function selectEvidencePool(
  answers: QAItem[],
  resume: string,
  bullets: string[],
  keywords: string[],
): string[] {
  const groups = new Map<string, string[]>();
  for (const sentence of extractEvidenceSentences(answers)) {
    const signature = evidenceSignature(sentence);
    const group = groups.get(signature) ?? [];
    if (!group.includes(sentence)) group.push(sentence);
    groups.set(signature, group);
  }

  const chosen: string[] = [];
  for (const candidates of groups.values()) {
    let best = candidates[0];
    let bestScore = -1;
    for (const sentence of candidates) {
      const score =
        bullets.length > 0
          ? Math.max(...bullets.map((bullet) => matchScore(bullet, sentence, keywords))) +
            Array.from(sentence).length * 0.002
          : Array.from(sentence).length;
      if (score > bestScore) {
        bestScore = score;
        best = sentence;
      }
    }
    chosen.push(best);
  }

  const normalizedResume = resume.toLowerCase().replace(/\s+/g, '');
  return chosen.filter((sentence) => {
    const metrics = extractMetricExpressions(sentence);
    if (metrics.length === 0) return true;
    return !metrics.every((metric) => normalizedResume.includes(metric.replace(/\s+/g, '')));
  });
}

function applyTargetIntention(
  lines: string[],
  role: RoleId,
): { lines: string[]; change: ResumeChange | null } {
  const target = ROLES[role].name;
  const copy = [...lines];
  const existingIndex = copy.findIndex((line) => /^\s*(求职意向|应聘意向|意向岗位|目标岗位)\s*[：:]/.test(line));
  if (existingIndex >= 0) {
    const before = copy[existingIndex];
    const match = before.match(/^(\s*(?:求职意向|应聘意向|意向岗位|目标岗位)\s*[：:]\s*)([^｜|]*)(.*)$/);
    if (match) {
      const after = `${match[1]}${target}${match[3]}`;
      if (after.trim() === before.trim()) return { lines: copy, change: null };
      copy[existingIndex] = after;
      return {
        lines: copy,
        change: {
          id: createId('change'),
          before,
          after,
          reason: '把求职意向对齐到本场模拟的目标岗位，让筛选者第一眼看到方向。',
          needsCheck: false,
          kind: 'target',
        },
      };
    }
  }
  const firstNonEmpty = copy.findIndex((line) => line.trim().length > 0);
  const insertAt = firstNonEmpty >= 0 ? firstNonEmpty + 1 : 0;
  const targetLine = `求职意向：${target}`;
  copy.splice(insertAt, 0, targetLine);
  return {
    lines: copy,
    change: {
      id: createId('change'),
      before: '(简历开头未写求职意向)',
      after: targetLine,
      reason: '根据本场面试的目标岗位补充求职意向，方便筛选者快速识别。',
      needsCheck: false,
      kind: 'target',
    },
  };
}

function buildSuggestions(
  role: RoleId,
  report: InterviewReport,
  resume: string,
  missingKeywords: string[],
  evidenceToAdd: string[],
): ResumeSuggestion[] {
  const suggestions: ResumeSuggestion[] = [];
  const seenTitles = new Set<string>();
  const add = (item: ResumeSuggestion) => {
    if (seenTitles.has(item.title)) return;
    seenTitles.add(item.title);
    suggestions.push(item);
  };

  for (const gap of report.gaps) {
    const advice = RESUME_ADVICE[gap.key];
    add({
      id: createId('sug'),
      title: advice.title,
      detail: advice.detail,
      tag: '高优先',
      dimension: gap.key,
    });
  }

  if (missingKeywords.length > 0) {
    add({
      id: createId('sug'),
      title: '对齐目标岗位关键词',
      detail: `简历中暂未出现「${missingKeywords.slice(0, 5).join('、')}」等关键词。只补充你真实做过、能用例子证明的部分，把关键词自然写进经历，而不是堆在技能栏。`,
      tag: '建议',
    });
  }

  if (evidenceToAdd.length > 0) {
    add({
      id: createId('sug'),
      title: '把面试里的高光素材写回简历',
      detail: `你在本场面试中提到了 ${evidenceToAdd.length} 条还没有充分体现在简历里的量化结果。优先挑与目标岗位最相关的 1–2 条，补到对应经历下。`,
      tag: '加分项',
    });
  }

  const resumeLength = Array.from(resume).length;
  const generic =
    resumeLength === 0
      ? '先用一页纸写出 3 段最相关的经历，每段包含「我的动作 + 量化结果 + 复盘」。'
      : resumeLength > 1600
        ? '内容偏多，建议压缩到一页纸：只保留与目标岗位最相关的 3 段经历，每条不超过 2 行。'
        : '把最相关的经历放在最前面，每条先写结果或规模，再写动作，减少“负责日常事务”这类低信息量描述。';
  add({
    id: createId('sug'),
    title: '一页纸讲清三个证据',
    detail: generic,
    tag: '建议',
  });

  return suggestions.slice(0, 6);
}

function matchedRoleKeywords(role: RoleId, resume: string): { matched: string[]; missing: string[] } {
  const lower = resume.toLowerCase().replace(/\s+/g, '');
  const synonyms: Record<string, string[]> = {
    CAC: ['cac', '获客成本'],
    LTV: ['ltv', '生命周期价值', '用户终身价值'],
    ROI: ['roi', '投入产出', '投产比'],
    GMV: ['gmv', '成交总额', '交易额', '销售额', '营业额'],
    'A/B测试': ['a/b', 'ab测试', 'a/b测试', '对照实验'],
    'BD协同': ['bd', '商务拓展', '协同'],
    MVP: ['mvp', '最小可行'],
    '用户分层': ['用户分层', '人群分层', '分群'],
    '经营诊断': ['经营诊断', '商家诊断', '经营分析'],
    '冷启动': ['冷启动', '从0到1', '从 0 到 1', '0到1', '0 到 1'],
    '单位经济模型': ['单位经济', '单位模型', 'ue'],
    '异议处理': ['异议', '客诉处理', '拒绝处理'],
  };
  const matched: string[] = [];
  const missing: string[] = [];
  for (const keyword of ROLES[role].keywords) {
    const variants = synonyms[keyword] ?? [keyword.toLowerCase()];
    const compactVariants = variants.map((item) => item.toLowerCase().replace(/\s+/g, ''));
    const isMatched = compactVariants.some((variant) => lower.includes(variant));
    if (isMatched) matched.push(keyword);
    else missing.push(keyword);
  }
  return { matched, missing: missing.slice(0, 8) };
}

function buildScaffold(role: RoleId, evidence: string[]): string {
  const info = ROLES[role];
  const evidenceLines =
    evidence.length > 0
      ? evidence
          .slice(0, 3)
          .map((sentence) => `- ${truncate(cleanEvidence(sentence), 100)}`)
          .join('\n')
      : '- 【请补充：这段经历的目标、你的具体动作和量化结果】';
  return `【姓名】
求职意向：${info.name}
【电话｜邮箱｜所在城市】

个人简介
【用 2 行概括：你的经验年限 + 与${info.shortName}最相关的 2 项能力 + 1 个代表结果】

工作 / 项目经历
【公司或项目名称】｜【岗位】｜【起止时间】
${evidenceLines}
- 【请补充：另一段最能证明${info.shortName}能力的经历】

技能与证书
【只列出真实掌握的技能，例如：${info.keywords.slice(0, 4).join('、')}】`;
}

/**
 * 基于本场面试表现的本地简历改写：
 * 1. 对齐目标岗位；
 * 2. 把候选人在面试中亲口说出的量化结果写回相应经历；
 * 3. 对缺失结果的要点给出带标记的待补充占位；
 * 4. 用更有 ownership 的动词替换弱开头；
 * 5. 根据失分维度生成简历建议。
 * 原则：不虚构数字、不放大职责；所有占位与推断都由用户最终确认。
 */
export function buildLocalResumeRevision(input: ResumeRevisionInput): ResumeRevision {
  const { resume, role, answers, report } = input;
  const createdAt = input.createdAt ?? new Date().toISOString();
  const keywordState = matchedRoleKeywords(role, resume);
  const keywordMatches = matchKeywordsForRole(role);

  if (!resume.trim()) {
    const evidencePool = selectEvidencePool(answers, resume, [], keywordMatches);
    const scaffold = buildScaffold(role, evidencePool);
    return {
      generatedBy: 'local',
      targetRole: role,
      archivedAt: createdAt,
      revisedText: scaffold,
      changes: [
        {
          id: createId('change'),
          before: '(本场未提供简历)',
          after: '已生成面向目标岗位的简历提纲，并放入面试中提到的量化素材。',
          reason: '没有原始简历可供逐句修改，先提供一份可填写、可执行的结构。',
          needsCheck: true,
          kind: 'placeholder',
        },
      ],
      suggestions: buildSuggestions(role, report, resume, keywordState.missing, evidencePool),
      matchedKeywords: keywordState.matched,
      missingKeywords: keywordState.missing,
      evidenceToAdd: evidencePool.slice(0, 3),
    };
  }

  const normalizedInput = resume.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const rawLines = normalizedInput.split('\n');
  const targetResult = applyTargetIntention(rawLines, role);
  const lines = targetResult.lines;
  const changes: ResumeChange[] = [];
  if (targetResult.change) changes.push(targetResult.change);

  const bulletRegex = /^(\s*)([-•*·●○▪▫]|\d+[.、)])\s+(.*)$/;

  // 先找出所有要点，便于按顺序匹配证据。
  const bulletIndexes: number[] = [];
  lines.forEach((line, index) => {
    if (bulletRegex.test(line)) bulletIndexes.push(index);
  });
  const bulletContents = bulletIndexes
    .map((index) => lines[index].match(bulletRegex)?.[3] ?? '')
    .filter((content) => Array.from(content).length >= 8);
  const evidencePool = selectEvidencePool(answers, resume, bulletContents, keywordMatches);
  const evidenceUsable = evidencePool
    .map((sentence) => ({ sentence, clauses: extractResultClauses(sentence) }))
    .filter((item) => item.clauses.length > 0);
  const usedEvidence = new Set<string>();

  for (const index of bulletIndexes) {
    const line = lines[index];
    const match = line.match(bulletRegex);
    if (!match) continue;
    const [, indent, marker, content] = match;
    if (Array.from(content).length < 8) continue;
    if (/^(电话|邮箱|微信|地址|姓名)[：:]/.test(content)) continue;

    const strong = strengthenOpening(content);
    const originalHasMetric = extractMetricExpressions(content).length > 0;
    const resultClauses: string[] = [];
    let matchedEvidenceIndex = -1;

    if (!originalHasMetric) {
      let bestScore = 0;
      for (let e = 0; e < evidenceUsable.length; e += 1) {
        if (usedEvidence.has(evidenceUsable[e].sentence)) continue;
        const score = matchScore(content, evidenceUsable[e].sentence, keywordMatches);
        if (score > bestScore) {
          bestScore = score;
          matchedEvidenceIndex = e;
        }
      }
      if (matchedEvidenceIndex < 0 || bestScore < 4.2) {
        matchedEvidenceIndex = -1;
      } else {
        resultClauses.push(...evidenceUsable[matchedEvidenceIndex].clauses);
        if (resultClauses.length === 0) matchedEvidenceIndex = -1;
      }
    }

    let afterContent: string;
    let change: Omit<ResumeChange, 'id'>;

    if (matchedEvidenceIndex >= 0) {
      usedEvidence.add(evidenceUsable[matchedEvidenceIndex].sentence);
      afterContent = rewriteWithEvidence(strong, resultClauses);
      change = {
        before: content,
        after: afterContent,
        reason: '把你在本场面试中亲口说出的量化结果写回对应经历，让动作和结果形成闭环。请再次核对数字与口径。',
        needsCheck: false,
        kind: 'enrich',
      };
    } else if (!originalHasMetric) {
      const base = strong.replace(/[。；;，,！!\s]+$/, '');
      const hint = pickPlaceholder(base, role);
      afterContent = `${base}；【补充成果：${hint}】`;
      const dataGap = report.gaps.some((gap) => gap.key === 'data');
      change = {
        before: content,
        after: afterContent,
        reason: dataGap
          ? '本场面试官在“数据与量化”上给了提升建议，这段经历同样只有动作、缺少结果，建议补上基线、变化和口径。'
          : '这段经历有动作但缺少结果，补上一个关键指标会让它更可信。',
        needsCheck: true,
        kind: 'placeholder',
      };
    } else if (strong !== content) {
      afterContent = strong;
      change = {
        before: content,
        after: afterContent,
        reason: '用更有主动性的动词替换弱开头，体现你的个人 ownership，不改变职责范围。',
        needsCheck: false,
        kind: 'rewrite',
      };
    } else {
      continue;
    }

    const newLine = `${indent}${marker} ${afterContent}`;
    if (newLine.trim() === line.trim()) continue;
    lines[index] = newLine;
    changes.push({ id: createId('change'), ...change });
  }

  const revisedText = lines.join('\n');
  const revisedCompact = revisedText.toLowerCase().replace(/\s+/g, '');
  const evidenceToAdd = evidencePool
    .filter((sentence) => !usedEvidence.has(sentence))
    .filter((sentence) => {
      // 量化结果已经出现在改写稿里（例如首单转化率、成本变化已写进要点），就不再重复推荐。
      const metrics = extractResultClauses(sentence).flatMap((clause) =>
        extractMetricExpressions(clause),
      );
      if (metrics.length === 0) return true;
      return !metrics.every((metric) =>
        revisedCompact.includes(metric.replace(/\s+/g, '').toLowerCase()),
      );
    })
    .slice(0, 3)
    .map(cleanEvidence);

  return {
    generatedBy: 'local',
    targetRole: role,
    archivedAt: createdAt,
    revisedText,
    changes,
    suggestions: buildSuggestions(role, report, resume, keywordState.missing, evidenceToAdd),
    matchedKeywords: keywordState.matched,
    missingKeywords: keywordState.missing,
    evidenceToAdd,
  };
}

/** 用于 UI：从面试报告生成一句简历工坊的上下文说明。 */
export function revisionContextLine(revision: ResumeRevision): string {
  const target = ROLES[revision.targetRole];
  if (revision.generatedBy === 'ai') {
    return `AI 已结合本场面试表现与你的简历完成改写，目标岗位：${target.name}。请核对每一条事实与数字。`;
  }
  return `改写依据：本场「${target.name}」面试的能力评估。AI 未介入，所有内容由本地规则结合你的简历与回答生成。`;
}

/** 统计所有建议涉及的维度，便于调试。 */
export function suggestionDimensions(suggestions: ResumeSuggestion[]): DimensionKey[] {
  return DIMENSION_KEYS.filter((key) => suggestions.some((item) => item.dimension === key));
}

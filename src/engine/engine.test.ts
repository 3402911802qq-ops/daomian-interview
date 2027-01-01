import { afterEach, describe, expect, it, vi } from 'vitest';
import { QUESTION_BANK } from '../data/questions';
import { DIMENSIONS, ROLE_LIST } from '../data/roles';
import { SAMPLE_RESUME } from '../data/sampleResume';
import { DIMENSION_KEYS, ROLE_IDS, type InterviewArchive, type MemoryProfile } from '../types';
import {
  buildPlan,
  closeEarly,
  getCurrentPrompt,
  startInterview,
  submitAnswer,
} from './interview';
import { evaluateAnswer, extractMetricExpressions, shouldAskFollowUp } from './evaluate';
import { buildReport } from './report';
import { buildLocalResumeRevision, extractEvidenceSentences } from './resume';
import { buildMemoryProfile, buildMemoryRecall, getKnowledgeCards } from './memory';
import {
  applyReportEnhancement,
  chatCompletionsUrl,
  extractJson,
  generateAiResumeRevision,
  generateAiTurn,
  normalizeReportEnhancement,
} from './ai';

const config = {
  role: 'user-growth' as const,
  level: 'junior' as const,
  rounds: 5 as const,
  mode: 'local' as const,
  resume: SAMPLE_RESUME,
};

function finishSession(answers: string[]) {
  let session = startInterview(config, null);
  let index = 0;
  let guard = 0;
  while (guard < 30) {
    guard += 1;
    const answer = answers[index % answers.length];
    index += 1;
    const result = submitAnswer(session, answer);
    session = result.session;
    if (result.finished) break;
  }
  return session;
}

function archiveFromSession(session: ReturnType<typeof finishSession>): InterviewArchive {
  const report = buildReport(session, { endedAt: session.startedAt + 600_000 });
  const createdAt = new Date().toISOString();
  return {
    id: session.id,
    createdAt,
    role: session.config.role,
    level: session.config.level,
    rounds: session.config.rounds,
    mode: session.config.mode,
    interviewMode: session.config.interviewMode ?? 'text',
    durationSec: report.durationSec,
    resume: session.config.resume,
    messages: session.messages,
    answers: session.answers,
    report,
    memoryNote: report.memoryNote,
    resumeRevision: buildLocalResumeRevision({
      resume: session.config.resume,
      role: session.config.role,
      answers: session.answers,
      report,
      createdAt,
    }),
  };
}

describe('题库', () => {
  it('每个岗位都有方法、案例、场景、复盘题，且每题都有参考思路', () => {
    for (const role of ROLE_IDS) {
      const bank = QUESTION_BANK[role];
      for (const category of ['method', 'case', 'scenario', 'reflect'] as const) {
        expect(bank[category].length).toBeGreaterThanOrEqual(2);
        for (const question of bank[category]) {
          expect(question.prompt.length).toBeGreaterThan(15);
          expect(question.coach.length).toBeGreaterThanOrEqual(3);
          const weight = Object.values(question.focus).reduce((sum, value) => sum + (value ?? 0), 0);
          expect(weight).toBeGreaterThan(0.9);
          expect(weight).toBeLessThan(1.1);
          for (const key of Object.keys(question.focus)) {
            expect(DIMENSION_KEYS).toContain(key);
          }
        }
      }
    }
    expect(ROLE_LIST).toHaveLength(5);
  });

  it('4 / 5 / 6 轮计划长度正确，开场和简历题固定在最前', () => {
    for (const rounds of [4, 5, 6] as const) {
      const plan = buildPlan({ ...config, rounds }, null);
      expect(plan).toHaveLength(rounds);
      expect(plan[0].type).toBe('intro');
      expect(plan[1].type).toBe('resume');
      expect(new Set(plan.map((q) => q.id)).size).toBe(rounds);
      expect(plan[plan.length - 1].type).toBe('reflect');
    }
  });

  it('长期记忆里的短板会改变选题：执行弱时优先加入场景题', () => {
    const memory = buildMemoryProfile([]);
    memory.sessionCount = 2;
    memory.weakest = 'execution';
    const plan = buildPlan({ ...config, rounds: 5 }, memory);
    expect(plan.map((q) => q.type)).toContain('scenario');
    const executionFocus = Math.max(...plan.slice(2).map((q) => q.focus.execution ?? 0));
    expect(executionFocus).toBeGreaterThanOrEqual(0.3);
  });

  it('简历题会引用简历中的真实要点，无简历时优雅回退', () => {
    const withResume = buildPlan(config, null);
    expect(withResume[1].prompt).toContain('简历里写了');
    const withoutResume = buildPlan({ ...config, resume: '' }, null);
    expect(withoutResume[1].prompt).toContain('还没有提供简历');
  });
});

describe('本地评估与追问', () => {
  const question = QUESTION_BANK['user-growth'].case[0];
  const strongAnswer =
    '我会先确认复购口径和统计周期，然后分三步排查。第一，按首单渠道、品类、城市和新客类型分层，看是整体下滑还是结构性下滑。第二，拆解补贴退坡、履约体验和商品质量，检查退款率与客诉是否上升。第三，结合用户访谈和小流量实验验证。比如我会先拉出各渠道的 30 天复购率基线，对比补贴力度不同的用户组。如果发现某品类复购率从 32% 降到 24%，且差评率翻倍，我会先协同商家运营优化供给和履约，再用社群触达做召回，设定复购率、核销率和客诉率作为护栏指标，两周后复盘归因。预算有限时，我优先修履约和供给，因为这是复购的根因，而不是继续发券。';
  const weakAnswer = '我会让运营多发一点优惠券，然后看看数据有没有变好，再和商家沟通一下。';

  it('不会把年份当成业务数字', () => {
    expect(extractMetricExpressions('2024 年到 2025 年，我做了 3 个月')).toEqual([]);
    expect(extractMetricExpressions('复购率从 18% 提升到 26%，覆盖 3 家门店')).toEqual(
      expect.arrayContaining(['18%', '26%', '3家']),
    );
  });

  it('高质量回答显著高于空泛回答，且各维度有区分', () => {
    const strong = evaluateAnswer(question, strongAnswer);
    const weak = evaluateAnswer(question, weakAnswer);
    expect(strong.score).toBeGreaterThan(weak.score + 20);
    expect(strong.dimensions.data).toBeGreaterThan(weak.dimensions.data + 15);
    expect(strong.dimensions.business).toBeGreaterThan(weak.dimensions.business + 10);
    expect(strong.dimensions.execution).toBeGreaterThan(weak.dimensions.execution + 10);
    expect(strong.strengths.length).toBeGreaterThan(0);
    expect(strong.improvements.length).toBeGreaterThan(0);
    expect(strong.source).toBe('local');
  });

  it('空泛回答触发追问，优秀且具体的回答不触发', () => {
    const weakEval = evaluateAnswer(question, weakAnswer);
    const strongEval = evaluateAnswer(question, strongAnswer);
    expect(shouldAskFollowUp(question, weakAnswer, weakEval)).toBe(true);
    expect(shouldAskFollowUp(question, strongAnswer, strongEval)).toBe(false);
  });

  it('数字不足会触发针对性的数据追问', () => {
    const noNumber = evaluateAnswer(
      question,
      '我会先确认情况，再按渠道和品类分层分析，和商家一起优化供给和履约体验，同时关注复购、留存以及用户访谈，最后做实验验证效果，并复盘整个过程，形成可复用的方法。',
    );
    expect(shouldAskFollowUp(question, '我会先确认情况，再按渠道和品类分层分析，和商家一起优化供给和履约体验，同时关注复购、留存以及用户访谈，最后做实验验证效果，并复盘整个过程，形成可复用的方法。', noNumber)).toBe(true);
  });
});

describe('面试状态机', () => {
  it('开场包含面试官提问，提交回答后进入反应与下一题', () => {
    const session = startInterview(config, null);
    expect(session.plan).toHaveLength(5);
    expect(session.messages[0].role).toBe('interviewer');
    expect(session.messages[0].content).toContain('用户增长运营');
    const result = submitAnswer(session, '完全没有回答的细节');
    expect(result.finished).toBe(false);
    expect(result.session.answers).toHaveLength(1);
    expect(result.session.messages.at(-1)?.role).toBe('interviewer');
    expect(getCurrentPrompt(result.session).roundIndex).toBe(0);
  });

  it('每轮最多追问一次，结束后不会继续出题', () => {
    const session = finishSession(['我会先看数据，再和团队一起优化。']);
    expect(session.answers.length).toBeGreaterThan(5);
    expect(session.answers.length).toBeLessThanOrEqual(10);
    for (let round = 1; round <= 5; round += 1) {
      const followUps = session.answers.filter((item) => item.round === round && item.kind === 'followup');
      expect(followUps.length).toBeLessThanOrEqual(1);
    }
    expect(session.answers[session.answers.length - 1].round).toBe(5);
    expect(session.messages.at(-1)?.kind).toBe('closing');
    expect(session.pendingPrompt).toBeUndefined();
  });

  it('提前结束会补上收尾消息，报告标记为提前结束', () => {
    let session = startInterview(config, null);
    session = submitAnswer(session, '我先介绍一下自己，我有两年本地生活运营经验，负责过社群和拉新活动。').session;
    session = closeEarly(session);
    const report = buildReport(session, { endedAt: session.startedAt + 120_000 });
    expect(report.earlyEnded).toBe(true);
    expect(report.completedRounds).toBe(1);
    expect(report.plannedRounds).toBe(5);
    expect(report.totalAnswers).toBe(1);
    expect(session.messages.at(-1)?.kind).toBe('closing');
  });

  it('AI 覆盖项仍遵循状态机，可使用自定义追问文本', () => {
    const session = startInterview(config, null);
    const prompt = getCurrentPrompt(session);
    const evaluation = evaluateAnswer(prompt, '短回答');
    const result = submitAnswer(session, '短回答', {
      evaluation: { ...evaluation, source: 'ai', score: 20 },
      reaction: '我想再追问一句。',
      nextQuestionPrompt: '可以再具体说说你最骄傲的一个数字吗？',
    });
    expect(result.session.awaitingFollowUp).toBe(true);
    expect(result.session.messages.at(-1)?.content).toBe('可以再具体说说你最骄傲的一个数字吗？');
    expect(result.session.messages.at(-2)?.content).toBe('我想再追问一句。');
    expect(result.session.answers[0].evaluation.source).toBe('ai');
  });
});

describe('报告与记忆', () => {
  const answers = [
    '我有两年本地生活用户运营经验，主要负责上海区域拉新和社群复购。我策划商家联合券活动，通过社群分层触达，把首单转化率从 12% 提升到 19%，新客获客成本降低了 18%。我最想做 O2O 增长，因为它能直接影响线下门店的经营。',
    '我负责上海区域新客拉新，通过社群裂变和商家联合券，把首单转化率从 12% 提升到 19%，新客成本降低了 18%，活动覆盖 3 个高校商圈。复盘时我发现，真正有效的是分层触达而不是无差别发券，后来沉淀成了 SOP。',
    '首先确认复购口径，然后按渠道、品类和城市分层。接着看补贴力度、履约评分和用户访谈，找到是高补贴用户占比上升还是体验下降。最后做小流量实验，以复购率、核销率和客诉率作为护栏指标，两周后复盘。',
  ];

  it('完成整场面试后得到完整报告，分数在合理区间', () => {
    const session = finishSession(answers);
    const report = buildReport(session, { endedAt: session.startedAt + 600_000 });
    expect(report.overall).toBeGreaterThanOrEqual(40);
    expect(report.overall).toBeLessThanOrEqual(95);
    expect(report.dimensions).toHaveLength(5);
    expect(report.strengths).toHaveLength(2);
    expect(report.gaps).toHaveLength(2);
    expect(report.nextSteps).toHaveLength(3);
    expect(report.verdict.label.length).toBeGreaterThan(2);
    expect(report.generatedBy).toBe('local');
    expect(report.durationSec).toBeGreaterThan(0);
  });

  it('归档后形成长期记忆，下一次开场会调取并重点回访弱项', () => {
    const firstArchive = archiveFromSession(finishSession(answers));
    const profile = buildMemoryProfile([firstArchive]);
    expect(profile.sessionCount).toBe(1);
    expect(profile.weakest).not.toBeNull();
    expect(profile.insights.length).toBeGreaterThanOrEqual(2);
    expect(getKnowledgeCards(profile)).toHaveLength(2);
    const recall = buildMemoryRecall(profile);
    expect(recall).toContain('面试记忆');
    expect(recall).toContain(DIMENSIONS[profile.weakest!].label);

    const nextSession = startInterview(config, profile);
    expect(nextSession.memoryNote).toBe(recall);
    expect(nextSession.messages[0].kind).toBe('memory');
    expect(nextSession.messages[0].content).toBe(recall);
  });

  it('多场记忆会计算趋势、连续短板和角色计数', () => {
    const sessionA = finishSession(answers);
    const archiveA = archiveFromSession(sessionA);
    const archiveB: InterviewArchive = {
      ...archiveA,
      id: 'archive-b',
      createdAt: new Date(Date.now() + 86_400_000).toISOString(),
      report: {
        ...archiveA.report,
        overall: archiveA.report.overall + 6,
        dimensions: archiveA.report.dimensions.map((item) =>
          item.key === 'data' ? { ...item, score: 45 } : { ...item, score: 78 },
        ),
      },
    };
    const profile: MemoryProfile = buildMemoryProfile([archiveA, archiveB]);
    expect(profile.sessionCount).toBe(2);
    expect(profile.scoreDelta).toBe(6);
    expect(profile.weakest).toBe('data');
    expect(profile.weakestStreak).toBeGreaterThanOrEqual(1);
    expect(profile.roleCounts['user-growth']).toBe(2);
    expect(profile.trend).toHaveLength(2);
  });
});

describe('简历工坊', () => {
  it('从面试回答中找出量化素材', () => {
    const evidence = extractEvidenceSentences([
      {
        id: '1',
        questionId: 'q',
        round: 1,
        kind: 'main',
        type: 'resume',
        title: '经历',
        prompt: '问',
        answer:
          '我负责上海区域拉新。通过社群裂变和商家联合券，把首单转化率从 12% 提升到 19%，新客成本降低了 18%。另外我还做了用户访谈。',
        focus: { data: 1 },
        evaluation: evaluateAnswer({ focus: { data: 1 } }, ''),
      },
    ]);
    expect(evidence).toHaveLength(1);
    expect(evidence[0]).toContain('首单转化率从 12% 提升到 19%');
  });

  it('不会把方法题、案例题里的假设数字当成候选人的真实简历成果', () => {
    const focus = { data: 1 };
    const evaluation = evaluateAnswer({ focus }, '');
    const base = {
      id: '1',
      questionId: 'q',
      round: 2,
      kind: 'main' as const,
      title: '案例',
      prompt: '问',
      focus,
      evaluation,
    };
    const evidence = extractEvidenceSentences([
      {
        ...base,
        id: 'case',
        type: 'case',
        answer:
          '如果某品类复购率从 32% 降到 24%，差评率翻倍，我会先协同商家优化供给，再用社群召回，两周后复盘。',
      },
      {
        ...base,
        id: 'method',
        type: 'method',
        answer:
          '比如针对首单后 7 天未复购的用户推送第二单券，目标是 30 天复购率提升 5 个百分点，ROI 大于 1.5。',
      },
      {
        ...base,
        id: 'reflect-without-experience',
        type: 'reflect',
        answer: '通常可以设置 30 天复购率提升 5 个百分点作为护栏，同时把客诉率降低 2 个百分点作为目标。',
      },
      {
        ...base,
        id: 'reflect-with-experience',
        type: 'reflect',
        answer:
          '通常我会先拆指标，比如某品类复购率从 32% 降到 24%，如果继续发券可能无效。有一次大促，为了避免伤害长期体验，我推动了小流量实验。结果满减组首周单量只少 5%，但 30 天复购率高 11 个百分点，客诉率低了 4 个百分点。',
      },
    ]);
    expect(evidence).toHaveLength(1);
    expect(evidence[0]).toContain('30 天复购率高 11 个百分点');
    expect(evidence.join(' ')).not.toContain('32%');
    expect(evidence.join(' ')).not.toContain('ROI 大于 1.5');
  });

  it('基于面试表现改写简历：对齐岗位、写回面试数字、标记待补充项，不编造数据', () => {
    const session = finishSession([
      '我负责上海区域新客拉新，通过社群裂变和商家联合券，把首单转化率从 12% 提升到 19%，新客成本降低了 18%，活动覆盖 3 个高校商圈。复盘时我发现，真正有效的是分层触达而不是无差别发券，后来沉淀成了 SOP。',
      '我负责用户社群运营，按用户活跃分层推送权益，把社群复购率从 18% 提升到 26%，覆盖用户 5000 人。',
      '我会先拆指标再分层，设护栏指标并做小流量实验，最后复盘归因。',
    ]);
    const report = buildReport(session, { endedAt: session.startedAt + 600_000 });
    const revision = buildLocalResumeRevision({
      resume: SAMPLE_RESUME,
      role: 'user-growth',
      answers: session.answers,
      report,
      createdAt: new Date().toISOString(),
    });
    expect(revision.generatedBy).toBe('local');
    expect(revision.revisedText).toContain('求职意向：用户增长运营');
    expect(revision.revisedText).toContain('统筹');
    expect(revision.changes.some((item) => item.kind === 'enrich')).toBe(true);
    expect(revision.revisedText).toContain('结果：');
    expect(revision.revisedText).toContain('12%');
    expect(revision.revisedText).toContain('【补充成果：');
    expect(revision.changes.some((item) => item.needsCheck)).toBe(true);
    expect(revision.changes.length).toBeGreaterThan(2);
    expect(revision.suggestions.length).toBeGreaterThanOrEqual(3);
    expect(revision.suggestions[0].tag).toBe('高优先');
    expect(revision.matchedKeywords.length).toBeGreaterThan(0);
    expect(revision.missingKeywords.length).toBeGreaterThan(0);
    expect(revision.evidenceToAdd.every((item) => !item.includes('首单转化率从 12% 提升到 19%'))).toBe(
      true,
    );
    // 不允许把协助改成主导，也不允许把数字写成简历里原本没有的假数字。
    expect(revision.revisedText).not.toContain('主导上海');
    expect(revision.revisedText).not.toContain('主导搭建用户社群');
  });

  it('没有提供简历时生成可填写的岗位提纲', () => {
    const session = finishSession(['我会先拆指标，再分层实验，最后复盘归因。']);
    const report = buildReport(session);
    const revision = buildLocalResumeRevision({
      resume: '',
      role: 'bd',
      answers: session.answers,
      report,
    });
    expect(revision.revisedText).toContain('求职意向：商务拓展 BD');
    expect(revision.revisedText).toContain('【姓名】');
    expect(revision.changes[0].needsCheck).toBe(true);
    expect(revision.matchedKeywords).toHaveLength(0);
  });
});

describe('AI 辅助函数', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function mockAiContent(payload: unknown) {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => ({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ choices: [{ message: { content: JSON.stringify(payload) } }] }),
    }));
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
  }

  it('兼容带代码块或前后说明的 JSON 输出', () => {
    expect(extractJson('```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(extractJson('结果是：{"ok":true,"msg":"好"} 希望有帮助')).toEqual({ ok: true, msg: '好' });
  });

  it('正确拼接 Chat Completions 地址', () => {
    expect(chatCompletionsUrl('https://api.example.com/v1/')).toBe(
      'https://api.example.com/v1/chat/completions',
    );
    expect(chatCompletionsUrl('https://api.example.com/v1/chat/completions')).toBe(
      'https://api.example.com/v1/chat/completions',
    );
  });

  it('只采纳结构合法的 AI 复盘增强内容，不改变分数', () => {
    const enhancement = normalizeReportEnhancement({
      headline: '有业务感，继续补数据',
      summary: '你结合了真实经历。',
      strengths: [{ key: 'logic', title: '结构清晰', detail: '回答先总后分。' }, { key: 'nope', title: 'x', detail: 'y' }],
      gaps: [{ key: 'data', title: '补充口径', detail: '还缺少统计周期。' }],
      nextSteps: ['重写一题', '加一个数字', '再练一场'],
      memoryNote: '下次重点问数据',
    });
    const session = finishSession(['我会先拆指标，再分层实验，最后复盘归因。']);
    const report = buildReport(session);
    const merged = applyReportEnhancement(report, enhancement);
    expect(merged.overall).toBe(report.overall);
    expect(merged.verdict.headline).toBe('有业务感，继续补数据');
    expect(merged.strengths).toHaveLength(1);
    expect(merged.strengths[0].key).toBe('logic');
    expect(merged.gaps).toHaveLength(1);
    expect(merged.aiSummaryUsed).toBe(true);
    expect(merged.nextSteps).toHaveLength(3);
  });

  it('AI 逐轮评估会校验维度、按考察权重重算分数并返回追问', async () => {
    const fetchMock = mockAiContent({
      evaluation: {
        score: 99,
        dimensions: { logic: 80, data: 82, business: 88, execution: 76, reflection: 70 },
        strengths: ['能结合社群分层讲清动作', '有真实数据支撑'],
        improvements: ['再说明补贴口径', '补充对照组设计'],
      },
      reaction: '你讲清楚了分层触达的逻辑，数据也比较具体。',
      probe: '如果社群活跃度提升但复购没有变化，你会怎么判断问题？',
    });
    const session = startInterview(config, null);
    const prompt = getCurrentPrompt(session);
    const answer = '我会先把用户按活跃度和首单品类分为三层，再匹配不同的权益门槛，最后用核销率、复购率和客诉率做对照验证。';
    const result = await generateAiTurn(
      { baseUrl: 'https://api.example.com/v1', model: 'mock-model', apiKey: 'sk-mock' },
      {
        config,
        prompt: { ...prompt, kind: 'main', hasFollowUp: true },
        answer,
        mainPrompt: session.plan[prompt.roundIndex].prompt,
        memory: null,
        historyBrief: [],
      },
    );
    expect(result.evaluation.source).toBe('ai');
    expect(result.evaluation.dimensions).toEqual({
      logic: 80,
      data: 82,
      business: 88,
      execution: 76,
      reflection: 70,
    });
    const focus = prompt.focus;
    const expected = Math.round(
      DIMENSION_KEYS.reduce((sum, key) => sum + result.evaluation.dimensions[key] * (focus[key] ?? 0), 0) /
        DIMENSION_KEYS.reduce((sum, key) => sum + (focus[key] ?? 0), 0),
    );
    expect(result.evaluation.score).toBe(expected);
    expect(result.evaluation.score).not.toBe(99);
    expect(result.evaluation.strengths).toHaveLength(2);
    expect(result.reaction).toContain('分层触达');
    expect(result.probe).toContain('社群活跃度');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.example.com/v1/chat/completions');
    expect((init as RequestInit).headers).toMatchObject({ Authorization: 'Bearer sk-mock' });
    const requestBody = JSON.parse((init as RequestInit).body as string);
    expect(requestBody.model).toBe('mock-model');
    expect(requestBody.messages[0].content).toContain('O2O');
    expect(requestBody.messages[1].content).toContain(answer);
  });

  it('AI 返回缺失维度时抛出错误，由调用方降级到本地评估', async () => {
    mockAiContent({ evaluation: { score: 80, strengths: ['好'], improvements: ['改'] }, reaction: '好', probe: '' });
    const session = startInterview(config, null);
    const prompt = getCurrentPrompt(session);
    await expect(
      generateAiTurn(
        { baseUrl: 'https://api.example.com/v1', model: 'mock', apiKey: 'sk-mock' },
        {
          config,
          prompt: { ...prompt, kind: 'main', hasFollowUp: true },
          answer: '我会先拆解指标，再做分层实验。',
          mainPrompt: session.plan[prompt.roundIndex].prompt,
          memory: null,
          historyBrief: [],
        },
      ),
    ).rejects.toThrow(/维度/);
  });

  it('AI 简历改写会校验结构并保留目标岗位与事实边界字段', async () => {
    const payload = {
      revisedText:
        '林晓\n求职意向：用户增长运营\n\n工作经历\n青禾本地生活｜用户运营专员\n- 统筹上海区域新客拉新活动，把首单转化率从 12% 提升到 19%，新客成本降低 18%。\n- 协同搭建用户社群，日均触达用户；【补充成果：复购率从 X% 提升至 Y%】',
      changes: [
        {
          before: '负责上海区域新客拉新活动',
          after: '统筹上海区域新客拉新活动，把首单转化率从 12% 提升到 19%。',
          reason: '把面试中提到的结果写回经历。',
          needsCheck: false,
          kind: 'enrich',
        },
      ],
      suggestions: [{ title: '补上社群复购数据', detail: '用真实数据替换占位。', tag: '高优先' }],
      matchedKeywords: ['拉新', '社群'],
      missingKeywords: ['CAC', 'LTV'],
      evidenceToAdd: ['社群复购率从 18% 提升到 26%'],
    };
    const fetchMock = mockAiContent(payload);
    const session = finishSession([
      '我负责上海区域新客拉新，通过社群裂变和商家联合券，把首单转化率从 12% 提升到 19%，新客成本降低了 18%，活动覆盖 3 个高校商圈。',
    ]);
    const report = buildReport(session, { endedAt: session.startedAt + 600_000 });
    const revision = await generateAiResumeRevision(
      { baseUrl: 'https://api.example.com/v1', model: 'mock-model', apiKey: 'sk-mock' },
      {
        resume: SAMPLE_RESUME,
        role: 'user-growth',
        level: 'junior',
        answers: session.answers,
        report,
        createdAt: new Date().toISOString(),
      },
    );
    expect(revision.generatedBy).toBe('ai');
    expect(revision.targetRole).toBe('user-growth');
    expect(revision.revisedText).toContain('统筹上海区域新客拉新活动');
    expect(revision.revisedText).toContain('【补充成果：');
    expect(revision.changes[0]).toMatchObject({ kind: 'enrich', needsCheck: false });
    expect(revision.suggestions[0].tag).toBe('高优先');
    expect(revision.evidenceToAdd).toContain('社群复购率从 18% 提升到 26%');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const requestBody = JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string);
    expect(requestBody.messages[0].content).toContain('不得编造');
    expect(requestBody.messages[1].content).toContain('青禾本地生活');
  });
});

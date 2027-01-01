// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App';

beforeAll(() => {
  Object.defineProperty(window, 'scrollTo', { value: vi.fn(), writable: true });
  Object.defineProperty(HTMLElement.prototype, 'scrollTo', { value: vi.fn(), writable: true });
  Object.defineProperty(URL, 'createObjectURL', {
    value: vi.fn(() => 'blob:daomian-test'),
    writable: true,
  });
  Object.defineProperty(URL, 'revokeObjectURL', { value: vi.fn(), writable: true });
  Object.defineProperty(HTMLAnchorElement.prototype, 'click', {
    value: vi.fn(),
    writable: true,
  });
});

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const introAnswer =
  '我是林晓，有两年本地生活用户运营经验，核心标签是社群增长和复购运营。首先，我负责上海区域新客拉新，通过社群分层和商家联合券，把首单转化率从 12% 提升到 19%，新客成本降低 18%。其次，我搭建了 8 个用户社群，按活跃度分层触达，把社群复购率从 18% 提升到 26%。我之所以想做 O2O 用户增长，是因为线上运营能直接影响门店客流和经营，而我对这种双边业务很有热情。';

const resumeAnswer =
  '我负责上海区域新客拉新，核心目标是降低获客成本并提升首单转化。我先把用户按渠道和活跃度分成三类，针对社群用户设计分层权益，同时联动 3 家门店做联合券和店员引导。活动中我每天跟进曝光、领券和核销数据，及时调整券门槛。最终首单转化率从 12% 提升到 19%，新客成本降低 18%，活动覆盖 3 个高校商圈。复盘时我意识到，真正有效的是分层触达和门店承接，而不是无差别发券，后来我把它沉淀成一套 SOP，并在下一次活动中复用。';

const methodAnswer =
  '我会先把次月复购拆成三个部分：首单后是否产生第二单、第二单的间隔时长、以及不同人群的复购差异。首先按首单渠道、品类和城市分层，找出复购最低但订单占比最高的人群。其次分析原因，是商品供给不匹配、履约体验不好，还是权益触达不够。最后优先做一个高杠杆动作，比如针对首单后 7 天未复购的用户推送第二单券，并设对照组验证。指标上看 30 天复购率、核销率和客单价，同时设客诉率护栏，两周后复盘。';

const caseAnswer =
  '我会先确认复购口径和统计周期，然后分三步排查。第一，按首单渠道、品类、城市和新客类型分层，看是整体下滑还是结构性下滑。第二，拆解补贴退坡、履约体验和商品质量，检查退款率与客诉是否上升。第三，结合用户访谈和小流量实验验证。比如我会先拉出各渠道的 30 天复购率基线，对比补贴力度不同的用户组。如果发现某品类复购率从 32% 降到 24%，且差评率翻倍，我会先协同商家运营优化供给和履约，再用社群触达做召回，设定复购率、核销率和客诉率作为护栏指标，两周后复盘归因。预算有限时，我优先修履约和供给，因为这是复购的根因，而不是继续发券。';

const reflectAnswer =
  '我的判断是，增长动作如果伤害长期体验，就要设置边界和护栏。比如有一次大促，我们为了拉新准备给新客发大额无门槛券。首先我担心这会吸引只薅羊毛的用户，于是建议把无门槛券改成满减券并限定品类，同时用客诉率和退款率做护栏。其次我推动小流量实验，对比两组用户 30 天复购率和客诉率，结果满减组首周单量只少 5%，但 30 天复购率高 11 个百分点，客诉率低了 4 个百分点。最后我们保留了分层券机制。复盘时我意识到，取舍不能靠感觉，要用长期指标验证，后来我把这套护栏指标写进了活动评审清单，下一次大促前会提前做对照实验。';

const methodFollowUp =
  '如果预算只够做一个动作，我会优先做新客首单后的第二单转化，而不是继续拉新。首先，我会按首单品类和渠道分层，找出复购率最低但毛利为正的人群。其次，针对这批人设计 7 天内可用的第二单权益，并联动商家保证履约和库存。最后用小流量实验对照，观察 30 天复购率、核销率和补贴 ROI。如果 30 天复购率能提升 5 个百分点以上、ROI 大于 1.5，再扩大范围；否则停止。';

const resumeFollowUp =
  '当时的基线是首单转化率 12%，社群用户比整体低了 4 个百分点。我主要做了两件事：第一，把用户按活跃度和首单品类分成三层，分别匹配不同的券门槛；第二，联动 3 家门店做店员引导和核销培训。活动为期两周，最终社群首单转化率从 12% 提升到 19%，新客成本降低 18%，复购率提升 8 个百分点。复盘时我发现门店承接比券面额更关键，所以后来把店员培训和物料检查放进了上线前清单。';

const caseFollowUp =
  '如果只剩某个品类下滑，我会先确认这个品类在整体订单中的占比和下滑幅度，避免把局部问题当成整体问题。然后按城市、渠道、商家和用户分层，看是新客首单补贴减少、某个头部商家供给或履约出了问题，还是竞对做了针对性活动。接着查看这个品类的退款率、差评率和复购周期，并找 5 到 8 位用户做访谈。最后选一个最可能的假设做小流量验证，比如恢复部分商家供给或优化履约，并设复购率、客诉率和核销率作为护栏指标。';

const reflectFollowUp =
  '我会先把长期指标和短期指标一起摆出来，用 30 天复购率、客诉率和退款率做一个对照实验，让团队看到伤害体验的做法其实留不住用户。同时我会给出一个折中方案，比如把无门槛券改成限定品类的满减券，并设置预算上限和停止条件。实验结果显示复购率提升 11 个百分点、客诉率下降 4 个百分点，大家就更容易接受。最后我会把这些护栏指标写进活动评审清单，让取舍变成团队共同的规则。';

function pickAnswer(prompt: string): string {
  if (/做个自我介绍/.test(prompt)) return introAnswer;
  if (/挑其中一件具体的事|当时的目标—/.test(prompt)) return resumeAnswer;
  if (/简历里写了|最有代表性的一件事|还没有提供简历/.test(prompt)) return resumeAnswer;
  if (/预算只够做一个动作/.test(prompt)) return methodFollowUp;
  if (/次月复购率|怎么拆解这个问题/.test(prompt)) return methodAnswer;
  if (/某个品类/.test(prompt)) return caseFollowUp;
  if (/新客首单增长|复购率下降/.test(prompt)) return caseAnswer;
  if (/让团队接受你的取舍/.test(prompt)) return reflectFollowUp;
  if (/用户体验冲突/.test(prompt)) return reflectAnswer;
  if (/当时的基线是多少|记不清精确数字/.test(prompt)) return resumeFollowUp;
  return methodAnswer;
}

function storedArchives() {
  return JSON.parse(window.localStorage.getItem('daomian.archives.v1') ?? '[]');
}

const aiEngineOption = () => screen.getByRole('button', { name: /更自然的追问/ });
const localEngineOption = () => screen.getByRole('button', { name: /无需配置/ });

describe('到面 · 完整用户旅程', () => {
  it(
    '完成两场面试，自动归档、生成报告、改写简历并形成长期记忆',
    async () => {
      const user = userEvent.setup();
      render(<App />);

      // ---------- 开始页 ----------
      expect(
        screen.getByRole('heading', { name: /把下一场面试/ }),
      ).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /记忆库/ })).toBeInTheDocument();

      // 简历文件上传（TXT 路径）
      const sampleFile = new File(
        ['我的简历\n求职意向：用户增长运营\n- 负责社群运营，提升了用户活跃和复购。'],
        'resume.txt',
        { type: 'text/plain' },
      );
      const fileInput = document.querySelector('#resume-file') as HTMLInputElement;
      await user.upload(fileInput, sampleFile);
      await waitFor(() => {
        const value = (screen.getByLabelText('你的简历') as HTMLTextAreaElement).value;
        expect(value).toContain('负责社群运营');
      });

      await user.click(screen.getByRole('button', { name: /填入示例/ }));
      expect((screen.getByLabelText('你的简历') as HTMLTextAreaElement).value).toContain('林晓');
      expect(screen.getByText(/^\d+ 字$/)).toBeInTheDocument();

      // 选择岗位、经验、轮数
      await user.click(screen.getByRole('button', { name: /商家运营/ }));
      expect(screen.getByRole('button', { name: /商家运营/ })).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByText(/商家运营 · 1–3 年/)).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: /用户增长运营/ }));
      await user.click(screen.getByRole('button', { name: /标准模拟/ }));
      expect(screen.getByRole('button', { name: /标准模拟/ })).toHaveAttribute('aria-pressed', 'true');

      await user.click(screen.getByRole('button', { name: /开始模拟面试/ }));

      // ---------- 面试间 ----------
      expect(await screen.findByText('面试进行中')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: '记忆库' })).not.toBeInTheDocument();
      expect(screen.getByText('本地引擎')).toBeInTheDocument();

      let guard = 0;
      while (guard < 16) {
        guard += 1;
        await waitFor(
          () => {
            if (screen.queryByText('本场综合得分')) return;
            expect(screen.getByLabelText('输入你的回答')).toBeEnabled();
          },
          { timeout: 10000 },
        );
        if (screen.queryByText('本场综合得分')) break;

        const prompts = document.querySelectorAll('.message-row.interviewer.kind-question .bubble');
        const lastPrompt = prompts[prompts.length - 1]?.textContent ?? '';
        const answer = pickAnswer(lastPrompt);
        const textarea = screen.getByLabelText('输入你的回答') as HTMLTextAreaElement;
        const beforeCandidates = document.querySelectorAll('.message-row.candidate').length;
        fireEvent.change(textarea, { target: { value: answer } });
        expect(screen.getByRole('button', { name: '发送回答' })).toBeEnabled();
        await user.click(screen.getByRole('button', { name: '发送回答' }));
        await waitFor(() => {
          const count = document.querySelectorAll('.message-row.candidate').length;
          const reportVisible = Boolean(screen.queryByText('本场综合得分'));
          expect(count === beforeCandidates + 1 || reportVisible).toBe(true);
        });
      }

      // ---------- 报告 ----------
      expect(await screen.findByText('本场综合得分', {}, { timeout: 10000 })).toBeInTheDocument();
      expect(guard).toBeLessThan(16);
      expect(screen.getByText('能力图谱')).toBeInTheDocument();
      expect(screen.getByText('逐题复盘')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /查看简历修改稿/ })).toBeInTheDocument();
      expect(document.querySelectorAll('.dimension-row')).toHaveLength(5);

      await waitFor(() => {
        const saved = storedArchives();
        expect(saved).toHaveLength(1);
        expect(saved[0].answers.length).toBeGreaterThanOrEqual(5);
        expect(saved[0].messages.some((item: { kind: string }) => item.kind === 'closing')).toBe(true);
        expect(saved[0].report.dimensions).toHaveLength(5);
        expect(saved[0].resumeRevision.changes.length).toBeGreaterThan(1);
        expect(saved[0].resumeRevision.revisedText).toContain('结果：');
        expect(window.localStorage.getItem('daomian.active.v1')).toBeNull();
      });

      const firstArchive = storedArchives()[0];
      expect(firstArchive.report.overall).toBeGreaterThanOrEqual(60);
      expect(firstArchive.report.overall).toBeLessThanOrEqual(96);
      expect(firstArchive.answers.length).toBeGreaterThanOrEqual(5);
      expect(document.querySelectorAll('.review-item').length).toBe(firstArchive.answers.length);

      // ---------- 简历工坊 ----------
      await user.click(screen.getByRole('button', { name: /查看简历修改稿/ }));
      expect(await screen.findByRole('heading', { name: '简历工坊' })).toBeInTheDocument();
      const editor = screen.getByLabelText('简历改写稿，可直接编辑') as HTMLTextAreaElement;
      expect(editor.value).toContain('统筹');
      expect(editor.value).toContain('求职意向：用户增长运营');
      expect(editor.value).toContain('【补充成果：');
      expect(screen.getByText('改了什么')).toBeInTheDocument();
      expect(screen.getByText('给你的建议')).toBeInTheDocument();
      expect(screen.getByText('岗位关键词')).toBeInTheDocument();

      fireEvent.change(editor, {
        target: { value: `${editor.value}\n\n补充：独立负责复盘并沉淀 SOP。` },
      });
      expect(screen.getByText('有未保存修改')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: /保存修改/ }));
      expect(await screen.findByText('已保存')).toBeInTheDocument();
      await waitFor(() => {
        expect(storedArchives()[0].resumeRevision.revisedText).toContain('独立负责复盘并沉淀 SOP');
      });

      // 导出 Word（运行时验证 docx 生成路径）
      await user.click(screen.getByRole('button', { name: /导出 Word/ }));
      await waitFor(() => {
        expect(URL.createObjectURL).toHaveBeenCalled();
      });

      // ---------- 记忆库 ----------
      await user.click(screen.getByRole('button', { name: /记忆库/ }));
      expect(await screen.findByRole('heading', { name: '面试记忆库' })).toBeInTheDocument();
      expect(screen.getByText('跨 1 场')).toBeInTheDocument();
      expect(screen.getByText('面试官记忆')).toBeInTheDocument();
      expect(screen.getByText('把记忆变成方法')).toBeInTheDocument();
      expect(document.querySelectorAll('.history-item')).toHaveLength(1);
      expect(document.querySelectorAll('.knowledge-card')).toHaveLength(2);

      await user.click(document.querySelector('.history-main') as HTMLElement);
      expect(await screen.findByRole('button', { name: /返回记忆库/ })).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: /返回记忆库/ }));
      expect(await screen.findByRole('heading', { name: '面试记忆库' })).toBeInTheDocument();

      // ---------- 第二场：记忆被调取 ----------
      await user.click(screen.getByRole('button', { name: /开始面试/ }));
      expect(await screen.findByRole('heading', { name: /把下一场面试/ })).toBeInTheDocument();
      expect(screen.getByText(/面试官已记住你上场的短板/)).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: /填入示例/ }));
      await user.click(screen.getByRole('button', { name: /快速热身/ }));
      await user.click(screen.getByRole('button', { name: /开始模拟面试/ }));

      expect(await screen.findByText('面试官记忆')).toBeInTheDocument();
      const memoryBubble = document.querySelector('.kind-memory .bubble');
      expect(memoryBubble?.textContent).toContain('面试记忆');
      expect(screen.getByText(/记忆回访/)).toBeInTheDocument();
      expect(document.querySelectorAll('.message-row.interviewer.kind-question')).toHaveLength(1);

      // 回答开场题后手动提前结束
      await waitFor(() => expect(screen.getByLabelText('输入你的回答')).toBeEnabled());
      let secondPrompt = '';
      document.querySelectorAll('.message-row.interviewer.kind-question .bubble').forEach((node) => {
        secondPrompt = node.textContent ?? '';
      });
      fireEvent.change(screen.getByLabelText('输入你的回答'), {
        target: { value: pickAnswer(secondPrompt) },
      });
      await user.click(screen.getByRole('button', { name: '发送回答' }));
      await waitFor(
        () => {
          const endButton = screen.getByRole('button', { name: /结束面试/ });
          expect(endButton).toBeEnabled();
        },
        { timeout: 8000 },
      );
      await user.click(screen.getByRole('button', { name: /结束面试/ }));
      expect(await screen.findByText('要结束这场面试吗？')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: '结束并查看报告' }));
      expect(await screen.findByText('本场综合得分', {}, { timeout: 10000 })).toBeInTheDocument();
      expect(screen.getByText('提前结束')).toBeInTheDocument();
      expect(document.body.textContent).toContain('本场提前结束');

      await waitFor(() => {
        const saved = storedArchives();
        expect(saved).toHaveLength(2);
        expect(saved[0].report.earlyEnded).toBe(true);
        expect(saved[0].messages.at(-1).kind).toBe('closing');
        expect(saved[0].messages.some((item: { kind: string }) => item.kind === 'memory')).toBe(true);
      });

      // ---------- 长期记忆更新、删除、清空 ----------
      await user.click(screen.getByRole('button', { name: /记忆库/ }));
      expect(await screen.findByRole('heading', { name: '面试记忆库' })).toBeInTheDocument();
      expect(screen.getByText(/跨 2 场/)).toBeInTheDocument();
      expect(document.querySelectorAll('.history-item')).toHaveLength(2);

      const deleteButtons = screen.getAllByRole('button', { name: /删除.*面试记录/ });
      await user.click(deleteButtons[0]);
      expect(await screen.findByText('删除这场面试记忆？')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: '确认删除' }));
      await waitFor(() => {
        expect(storedArchives()).toHaveLength(1);
        expect(document.querySelectorAll('.history-item')).toHaveLength(1);
      });

      await user.click(screen.getByRole('button', { name: '清空全部记忆' }));
      expect(await screen.findByText('清空全部面试记忆？')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: '确认清空' }));
      expect(await screen.findByText('你的面试官，还没有记忆。')).toBeInTheDocument();
      await waitFor(() => {
        expect(storedArchives()).toHaveLength(0);
      });
    },
    60000,
  );

  it('AI 未配置时会引导打开设置，而不会误启用增强模式', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(aiEngineOption());
    expect(await screen.findByRole('heading', { name: '连接你自己的 AI 模型' })).toBeInTheDocument();
    expect(aiEngineOption()).toHaveAttribute('aria-pressed', 'false');
    expect(localEngineOption()).toHaveAttribute('aria-pressed', 'true');

    // 关闭设置弹窗
    await user.click(screen.getByRole('button', { name: '关闭设置' }));
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: '连接你自己的 AI 模型' })).not.toBeInTheDocument();
    });
  });

  it('设置弹窗可保存、测试并清除 AI 配置', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async () => {
      return new Response(
        JSON.stringify({ choices: [{ message: { content: 'OK' } }] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<App />);

    await user.click(screen.getByRole('button', { name: 'AI 增强设置' }));
    expect(await screen.findByRole('heading', { name: '连接你自己的 AI 模型' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'DeepSeek' }));
    const fields = screen.getAllByRole('textbox');
    const urlInput = fields.find((item) => (item as HTMLInputElement).value.includes('api.deepseek.com')) as HTMLInputElement;
    expect(urlInput).toBeTruthy();

    // API Key 使用密码输入框，单独通过 placeholder 定位
    const keyInput = screen.getByPlaceholderText('sk-...') as HTMLInputElement;
    await user.type(keyInput, 'sk-test-only');
    await user.click(screen.getByRole('button', { name: '测试连接' }));
    expect(await screen.findByText(/连接成功/)).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const body = JSON.parse((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    expect(body.model).toBe('deepseek-chat');
    expect(body.messages[0].content).toBeTruthy();
    expect(JSON.stringify(fetchMock.mock.calls[0])).toContain('Bearer sk-test-only');

    await user.click(screen.getByRole('button', { name: '保存配置' }));
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: '连接你自己的 AI 模型' })).not.toBeInTheDocument();
      const saved = JSON.parse(window.localStorage.getItem('daomian.settings.v1') ?? '{}');
      expect(saved.apiKey).toBe('sk-test-only');
      expect(saved.baseUrl).toBe('https://api.deepseek.com/v1');
    });
    expect(screen.getByText('AI 已就绪')).toBeInTheDocument();
    expect(aiEngineOption()).toHaveAttribute('aria-pressed', 'false');
    await user.click(aiEngineOption());
    expect(aiEngineOption()).toHaveAttribute('aria-pressed', 'true');

    await user.click(screen.getByRole('button', { name: 'AI 增强设置' }));
    await user.click(await screen.findByRole('button', { name: '清除配置' }));
    await waitFor(() => {
      expect(JSON.parse(window.localStorage.getItem('daomian.settings.v1') ?? '{}').apiKey).toBe('');
      expect(screen.queryByRole('heading', { name: '连接你自己的 AI 模型' })).not.toBeInTheDocument();
    });
    expect(localEngineOption()).toHaveAttribute('aria-pressed', 'true');
    vi.unstubAllGlobals();
  });

  it(
    'AI 增强模式贯通逐轮评估、追问、复盘增强与后台简历精修',
    async () => {
      window.localStorage.setItem(
        'daomian.settings.v1',
        JSON.stringify({
          baseUrl: 'https://api.example.com/v1',
          model: 'mock-model',
          apiKey: 'sk-mock',
        }),
      );
      let turnCalls = 0;
      let summaryCalls = 0;
      let resumeCalls = 0;
      const fetchMock = vi.fn(async (_url: unknown, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body ?? '{}'));
        const system = String(body.messages?.[0]?.content ?? '');
        let payload: unknown;
        if (system.includes('JSON 结构：{"evaluation"')) {
          turnCalls += 1;
          const lowFirst = turnCalls === 1;
          payload = {
            evaluation: {
              score: 80,
              dimensions: lowFirst
                ? { logic: 56, data: 58, business: 62, execution: 60, reflection: 54 }
                : { logic: 82, data: 81, business: 86, execution: 79, reflection: 75 },
              strengths: ['回答能结合用户和商家两端来谈。', '动作比较具体。'],
              improvements: ['补充数据口径和对照方式。'],
            },
            reaction: lowFirst
              ? '思路我听到了，我想先看一个更具体的例子。'
              : '这一点讲得比较扎实，我记下了。',
            probe: lowFirst ? '能再举一个具体例子，说明你个人在其中做了什么吗？' : '',
          };
        } else if (system.includes('复盘教练')) {
          summaryCalls += 1;
          payload = {
            headline: '业务感在线，下一步补足数据口径',
            summary: 'AI 复盘：你的业务理解扎实，能结合用户和商家两端思考；下一步重点补足数据口径和归因。',
            strengths: [
              { key: 'business', title: '业务视角完整', detail: '你能把动作放回用户与商家的链路里。' },
              { key: 'data', title: '有量化意识', detail: '你会用转化率和成本变化说明结果。' },
            ],
            gaps: [
              { key: 'reflection', title: '复盘再深一层', detail: '把经验沉淀成可复用的机制。' },
              { key: 'logic', title: '结论更前置', detail: '先给判断，再分点展开。' },
            ],
            nextSteps: ['重写一题并加上口径', '给每个动作配一个指标', '下一场验证是否还会被追问'],
            memoryNote: '下一次重点回访复盘与逻辑表达。',
          };
        } else if (system.includes('简历顾问')) {
          resumeCalls += 1;
          payload = {
            revisedText:
              '林晓\n求职意向：用户增长运营\n\nAI 改写稿\n- 统筹上海区域拉新活动，首单转化率从 12% 提升到 19%，新客成本降低 18%。\n- 独立负责社群分层触达与活动复盘。\n\n【补充成果：请补充社群复购率真实数据】',
            changes: [
              {
                before: '负责上海区域新客拉新活动',
                after: '统筹上海区域拉新活动，首单转化率从 12% 提升到 19%。',
                reason: '把面试中提到的结果写回经历。',
                needsCheck: false,
                kind: 'enrich',
              },
              {
                before: '协助搭建用户社群',
                after: '独立负责社群分层触达与活动复盘。【补充成果：请补充社群复购率真实数据】',
                reason: '补充动作与待核实结果。',
                needsCheck: true,
                kind: 'placeholder',
              },
            ],
            suggestions: [
              { title: '补充复盘方法论', detail: '把复盘沉淀写成一条独立要点。', tag: '高优先' },
              { title: '对齐关键词', detail: '补充留存与用户分层。', tag: '建议' },
              { title: '一页纸呈现', detail: '控制每条经历的行数。', tag: '加分项' },
            ],
            matchedKeywords: ['拉新', '社群'],
            missingKeywords: ['CAC', 'LTV'],
            evidenceToAdd: ['首单转化率从 12% 提升到 19%'],
          };
        } else {
          throw new Error(`Unexpected prompt: ${system.slice(0, 60)}`);
        }
        return new Response(
          JSON.stringify({ choices: [{ message: { content: JSON.stringify(payload) } }] }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      });
      vi.stubGlobal('fetch', fetchMock);

      const user = userEvent.setup();
      render(<App />);
      expect(screen.getByText('AI 已就绪')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: /填入示例/ }));
      await user.click(aiEngineOption());
      expect(aiEngineOption()).toHaveAttribute('aria-pressed', 'true');
      await user.click(screen.getByRole('button', { name: /快速热身/ }));
      await user.click(screen.getByRole('button', { name: /开始模拟面试/ }));

      expect(await screen.findByText('AI 增强')).toBeInTheDocument();

      let guard = 0;
      while (guard < 14) {
        guard += 1;
        await waitFor(
          () => {
            if (screen.queryByText('本场综合得分')) return;
            expect(screen.getByLabelText('输入你的回答')).toBeEnabled();
          },
          { timeout: 10000 },
        );
        if (screen.queryByText('本场综合得分')) break;
        const prompts = document.querySelectorAll('.message-row.interviewer.kind-question .bubble');
        const lastPrompt = prompts[prompts.length - 1]?.textContent ?? '';
        const before = document.querySelectorAll('.message-row.candidate').length;
        fireEvent.change(screen.getByLabelText('输入你的回答'), {
          target: { value: pickAnswer(lastPrompt) },
        });
        await user.click(screen.getByRole('button', { name: '发送回答' }));
        await waitFor(() => {
          expect(document.querySelectorAll('.message-row.candidate').length).toBe(before + 1);
        });
        if (guard === 1) {
          // 第一条回答分数偏低，状态机采用 AI 提供的 probe 作为追问。
          expect(await screen.findByText(/能再举一个具体例子/)).toBeInTheDocument();
        }
      }

      expect(await screen.findByText('本场综合得分', {}, { timeout: 12000 })).toBeInTheDocument();
      expect(guard).toBeLessThan(14);
      expect(turnCalls).toBeGreaterThanOrEqual(5);
      expect(summaryCalls).toBe(1);
      expect(await screen.findByText('AI 复盘')).toBeInTheDocument();
      expect(document.body.textContent).toContain('业务感在线，下一步补足数据口径');

      await waitFor(
        () => {
          const saved = storedArchives();
          expect(saved).toHaveLength(1);
          expect(saved[0].report.generatedBy).toBe('ai');
          expect(saved[0].report.aiSummaryUsed).toBe(true);
          expect(saved[0].resumeRevision.generatedBy).toBe('ai');
        },
        { timeout: 10000 },
      );
      expect(resumeCalls).toBe(1);
      expect(JSON.stringify(JSON.parse(localStorage.getItem('daomian.archives.v1') ?? '[]')[0].answers[0])).toContain('"source":"ai"');

      await user.click(screen.getByRole('button', { name: /查看简历修改稿/ }));
      expect(await screen.findByRole('heading', { name: '简历工坊' })).toBeInTheDocument();
      expect(screen.getByText('AI 改写')).toBeInTheDocument();
      const editor = screen.getByLabelText('简历改写稿，可直接编辑') as HTMLTextAreaElement;
      expect(editor.value).toContain('AI 改写稿');
      expect(editor.value).toContain('独立负责社群分层触达');
      expect(screen.getByText('待核实 1 处')).toBeInTheDocument();
      vi.unstubAllGlobals();
    },
    60000,
  );
});

import type { Question, RoleId } from '../types';

type Category = 'method' | 'case' | 'scenario' | 'reflect';
export type RoleQuestionBank = Record<Category, Question[]>;

/**
 * 本地面试题库：每个岗位 8 道主问题，覆盖方法、案例、场景与复盘。
 * 每道主问题最多配一个追问；回答结束后会给出参考思路。
 */
export const QUESTION_BANK: Record<RoleId, RoleQuestionBank> = {
  'user-growth': {
    method: [
      {
        id: 'ug-method-retention',
        type: 'method',
        title: '复购拆解',
        prompt:
          'O2O 平台想提升新用户的次月复购率。你会怎么拆解这个问题、找到抓手？',
        focus: { business: 0.3, data: 0.25, logic: 0.2, execution: 0.15, reflection: 0.1 },
        tags: ['复购', '新用户', '留存', '拆解', '指标', '分层', '首单', '实验', '抓手'],
        followUp: {
          prompt: '如果预算只够做一个动作，你会选哪个？为什么是它？',
          focus: { logic: 0.25, business: 0.3, data: 0.2, execution: 0.15, reflection: 0.1 },
        },
        coach: [
          '先定义口径：复购是第几单、观察窗口多长、按什么口径去重。',
          '再分层定位：首单渠道、品类、城市、新客类型，看哪一层复购最弱、影响面最大。',
          '最后给抓手和验证：是供给匹配、履约体验还是权益触达问题，用小流量实验对照验证。',
        ],
      },
      {
        id: 'ug-method-subsidy',
        type: 'method',
        title: '真假增长',
        prompt:
          '做一次拉新活动，怎么判断它是真增长，而不是用补贴买来了短期订单？',
        focus: { data: 0.3, business: 0.25, logic: 0.2, reflection: 0.15, execution: 0.1 },
        tags: ['拉新', '补贴', 'CAC', 'LTV', 'ROI', '留存', '复购', '对照', '真实增长', '核销'],
        followUp: {
          prompt: '除了单量，你会给这次活动设哪些护栏指标？',
          focus: { data: 0.3, business: 0.3, reflection: 0.15, logic: 0.15, execution: 0.1 },
        },
        coach: [
          '看新客质量和留存：首单之后的 30/60 天复购、留存曲线，以及补贴退坡后的表现。',
          '算经济账：CAC、LTV、补贴 ROI，和自然增长或未补贴组做对照。',
          '设护栏：退款率、客诉、履约体验、商家承载，防止刷单或伤体验。',
        ],
      },
    ],
    case: [
      {
        id: 'ug-case-repurchase-drop',
        type: 'case',
        title: '复购下滑诊断',
        prompt:
          '某城市新客首单增长 30%，但 60 天复购率下降了 8 个百分点。你如何定位原因并给出动作？',
        focus: { data: 0.3, business: 0.3, logic: 0.15, execution: 0.15, reflection: 0.1 },
        tags: ['复购率', '首单', '新客', '分层', '渠道', '补贴', '品类', '口径', '诊断'],
        followUp: {
          prompt: '如果数据只显示某个品类在下滑，你会怎么继续验证？',
          focus: { data: 0.35, business: 0.25, logic: 0.15, execution: 0.15, reflection: 0.1 },
        },
        coach: [
          '先确认口径和结构：分母有没有变，拉新来源和品类结构是否偏移。',
          '再拆漏斗与人群：按渠道、首单品类、商家、补贴力度分层，看是老客流失还是新客质量下降。',
          '结合体验与定性：查退款、客诉、履约和商品体验，访谈用户，再用小实验验证优先动作。',
        ],
      },
      {
        id: 'ug-case-membership',
        type: 'case',
        title: '会员续费',
        prompt:
          '会员体系的付费会员续费率连续两个月下滑，你准备怎么诊断和改善？',
        focus: { data: 0.25, business: 0.3, logic: 0.15, execution: 0.15, reflection: 0.15 },
        tags: ['会员', '续费率', '权益', '触达', '复购', 'LTV', '定价', '分层', '核销', '留存'],
        followUp: {
          prompt: '提升续费，你会优先改权益、触达还是定价？说说你的判断依据。',
          focus: { business: 0.3, data: 0.25, reflection: 0.2, logic: 0.15, execution: 0.1 },
        },
        coach: [
          '拆到期人群和续费漏斗：谁能续、谁被触达、谁使用过权益、谁最终放弃。',
          '分析价值感知：权益使用率、省钱金额、使用频次、竞品替代和到期前体验。',
          '算权益成本与 LTV，分人群做召回或权益调整实验，不要先急着降价。',
        ],
      },
    ],
    scenario: [
      {
        id: 'ug-scenario-budget-cut',
        type: 'scenario',
        title: '预算减半',
        prompt: '预算砍半，但本月新客数不能降。你会怎么重新排优先级？',
        focus: { execution: 0.3, business: 0.25, data: 0.2, logic: 0.15, reflection: 0.1 },
        tags: ['预算', '新客', '渠道', 'CAC', 'ROI', '老带新', '私域', '优先级', '补贴', '止损'],
        followUp: {
          prompt: '如果只能保留一个渠道，你怎么选？怎么和团队解释这个取舍？',
          focus: { logic: 0.25, data: 0.25, business: 0.25, execution: 0.15, reflection: 0.1 },
        },
        coach: [
          '先拆渠道效率：CAC、转化率、首单后留存，区分该保、该削、该停的渠道。',
          '找低成本增量：老带新、私域、商家联合券、自然流量承接，而不是只靠加补贴。',
          '设护栏和止损线，和上级同步取舍逻辑，用周度数据快速调整。',
        ],
      },
      {
        id: 'ug-scenario-low-redemption',
        type: 'scenario',
        title: '联合券核销低',
        prompt:
          '商家联合发券活动上线后核销率很低，你到门店现场会先看什么？',
        focus: { execution: 0.3, business: 0.3, data: 0.2, logic: 0.1, reflection: 0.1 },
        tags: ['核销率', '门店', '领券', '门槛', '有效期', '店员', '曝光', '漏斗', '现场', '协同'],
        followUp: {
          prompt: '怎么在 48 小时内拉齐商家、产品和运营一起改？',
          focus: { execution: 0.4, logic: 0.2, business: 0.2, reflection: 0.1, data: 0.1 },
        },
        coach: [
          '现场走完用户路径：券在哪里、怎么领、门槛如何、店员是否知道、库存是否够。',
          '拆领券—进店—核销漏斗，对比不同门店与人群，区分规则问题、曝光问题和承接问题。',
          '拉齐 owner 和时限，先改最高杠杆的一环，小范围验证后再推广。',
        ],
      },
    ],
    reflect: [
      {
        id: 'ug-reflect-failed-campaign',
        type: 'reflect',
        title: '不理想的增长动作',
        prompt: '讲一次你做过但结果不理想的增长动作。问题出在哪，你后来改了什么？',
        focus: { reflection: 0.4, logic: 0.2, data: 0.2, execution: 0.2 },
        tags: ['复盘', '失败', '不理想', '归因', '改进', '增长', '教训', '指标', '止损'],
        followUp: {
          prompt: '如果重来一次，你会用什么指标提前止损？',
          focus: { reflection: 0.35, data: 0.3, logic: 0.2, business: 0.15 },
        },
        coach: [
          '讲清目标与假设，再坦诚结果差距，重点放在你的归因而不是外部借口。',
          '区分策略问题、执行问题和外部变化，说明你个人承担了什么、后来具体改了什么。',
          '给出可复用的机制或预警指标，让面试官看到你从一次失误里长出了方法。',
        ],
      },
      {
        id: 'ug-reflect-tradeoff',
        type: 'reflect',
        title: '增长与体验',
        prompt: '用户增长和用户体验冲突时，你怎么取舍？请举一个实际例子。',
        focus: { reflection: 0.3, business: 0.25, logic: 0.2, data: 0.15, execution: 0.1 },
        tags: ['用户体验', '增长', '取舍', '长期', '短期', '补贴', '频次', '信任', '例子'],
        followUp: {
          prompt: '你怎么让团队接受你的取舍？后来用什么指标验证它是对的？',
          focus: { reflection: 0.3, logic: 0.2, data: 0.2, business: 0.2, execution: 0.1 },
        },
        coach: [
          '先定义冲突：是短期单量、转化率与长期信任、复购之间的矛盾，还是局部与全局的矛盾。',
          '给出判断框架：用户长期价值、商家价值、平台收益与品牌信任，加上灰度或小步验证。',
          '用例子讲清取舍过程和护栏指标，展示你能对长期结果负责。',
        ],
      },
    ],
  },

  'merchant-ops': {
    method: [
      {
        id: 'mo-method-weak-supply',
        type: 'method',
        title: '薄弱商圈攻坚',
        prompt: '接手一个供给薄弱、动销率低的商圈，你的前 30 天会怎么打？',
        focus: { business: 0.3, execution: 0.25, logic: 0.2, data: 0.15, reflection: 0.1 },
        tags: ['商圈', '供给', '动销率', '商家分层', '头部', '腰部', '品类', '竞争', '30天', '目标'],
        followUp: {
          prompt: '前 7 天只做一件事，你会做什么？',
          focus: { execution: 0.35, business: 0.25, logic: 0.2, data: 0.1, reflection: 0.1 },
        },
        coach: [
          '先做经营体检：商圈供需、竞对、品类结构、商家分层和履约评分，找到主要矛盾。',
          '分类施策：头部树标杆、腰部提动销、尾部汰换或补充新供给。',
          '定 30 天节奏与指标：先诊断和选点，再集中资源打样板，最后复盘扩量。',
        ],
      },
      {
        id: 'mo-method-investment',
        type: 'method',
        title: '商家投入判断',
        prompt: '怎么判断一个商家值不值得投入更多流量和补贴？',
        focus: { data: 0.3, business: 0.3, logic: 0.15, reflection: 0.15, execution: 0.1 },
        tags: ['商家', '流量', '补贴', 'GMV', 'ROI', '复购', '履约', '评分', '潜力', '品类', 'LTV'],
        followUp: {
          prompt: '如果它的 GMV 很高，但退款率和差评也在上升，你还会继续投吗？',
          focus: { business: 0.35, data: 0.25, reflection: 0.2, logic: 0.1, execution: 0.1 },
        },
        coach: [
          '别只看 GMV：拆曝光、进店、转化、客单与复购，判断增长瓶颈和潜力。',
          '看经营质量：履约评分、退款、投诉、补贴 ROI、品类稀缺性和用户留存贡献。',
          '做试投与止损：设资源上限、观察期和退出条件，用增量而不是存量衡量效果。',
        ],
      },
    ],
    case: [
      {
        id: 'mo-case-gmv-drop',
        type: 'case',
        title: '重点商家下滑',
        prompt:
          '重点商家近 30 天 GMV 下滑 25%，商家情绪很大。你如何排查并安抚？',
        focus: { business: 0.25, data: 0.25, execution: 0.2, logic: 0.15, reflection: 0.15 },
        tags: ['GMV', '商家', '下滑', '流量', '转化', '客单', '评分', '竞对', '沟通', '安抚', '排查'],
        followUp: {
          prompt: '如果商家坚持认为是平台限流，你怎么回应？',
          focus: { logic: 0.25, business: 0.25, data: 0.25, reflection: 0.15, execution: 0.1 },
        },
        coach: [
          '先接住情绪并承诺反馈时间，再和商家一起看数据，而不是急着辩解。',
          '按 GMV 公式排查：流量、进店、转化、客单、复购，再看供给、评分、活动和竞对变化。',
          '把原因讲透明，给出可执行清单、责任人和复盘节点，过程持续同步。',
        ],
      },
      {
        id: 'mo-case-new-merchant',
        type: 'case',
        title: '新商家激活',
        prompt:
          '新签商家「签得多、活得少」，首月动销率只有 40%。你怎么提升激活？',
        focus: { data: 0.25, business: 0.25, execution: 0.25, logic: 0.15, reflection: 0.1 },
        tags: ['新签', '动销率', '激活', '首单', '首月', '建店', '培训', '流量扶持', '分层', '上线'],
        followUp: {
          prompt: '怎么设计新商家首月成长路径？每个阶段看什么指标？',
          focus: { execution: 0.3, business: 0.25, logic: 0.2, data: 0.15, reflection: 0.1 },
        },
        coach: [
          '先定义激活口径：首单、首周动销还是首月达到某单量，并把目标拆到阶段。',
          '分层找原因：不会建店、货盘不匹配、缺流量、履约跟不上还是意愿变化。',
          '做标准动作和陪跑：建店清单、首单任务、流量扶持、培训与复盘，并设阶段指标。',
        ],
      },
    ],
    scenario: [
      {
        id: 'mo-scenario-merchant-exit',
        type: 'scenario',
        title: '大促供给缺口',
        prompt: '大促前三天，核心商家临时退出活动，供给缺口很大。你怎么办？',
        focus: { execution: 0.35, business: 0.25, logic: 0.15, reflection: 0.15, data: 0.1 },
        tags: ['大促', '商家', '退出', '供给', '缺口', '备选', '补券', '会场', '协同', '优先级'],
        followUp: {
          prompt: '活动结束后，你会怎么避免同类问题再次发生？',
          focus: { reflection: 0.35, business: 0.2, execution: 0.2, logic: 0.15, data: 0.1 },
        },
        coach: [
          '先评估影响：缺什么品类、多大缺口、会影响哪些用户和会场。',
          '快速补位：备选商家、同类目联动、调整会场和权益，优先守住用户体验。',
          '跨团队明确 owner 和时限，事后建备份名单、提前锁供给和应急预案。',
        ],
      },
      {
        id: 'mo-scenario-complex-rules',
        type: 'scenario',
        title: '商家嫌规则复杂',
        prompt: '商家抱怨平台规则复杂、活动多但不赚钱，你怎么处理？',
        focus: { business: 0.25, execution: 0.25, reflection: 0.2, logic: 0.15, data: 0.15 },
        tags: ['规则', '活动', '不赚钱', '经营账', 'ROI', '简化', '培训', '商家', '诉求', '独家'],
        followUp: {
          prompt: '如果商家借此要求独家合作，你怎么谈？',
          focus: { business: 0.3, logic: 0.25, reflection: 0.2, execution: 0.15, data: 0.1 },
        },
        coach: [
          '先听具体诉求并分层：是不会算账、规则看不懂，还是活动确实亏钱。',
          '帮商家算经营账，简化报名和规则，用流量、工具、培训组合提升真实收益。',
          '对独家保持边界：用增量价值和阶段性试点谈判，不轻易承诺排他或无法兑现的资源。',
        ],
      },
    ],
    reflect: [
      {
        id: 'mo-reflect-merchant-win',
        type: 'reflect',
        title: '帮商家变好',
        prompt: '讲一次你帮商家提升经营结果的经历。你做对了什么？',
        focus: { reflection: 0.3, execution: 0.25, data: 0.2, logic: 0.15, business: 0.1 },
        tags: ['商家', '经营', '提升', '结果', '归因', '动作', '数据', '复盘', '方法'],
        followUp: {
          prompt: '结果里有多少能归因到你的动作？你怎么证明？',
          focus: { data: 0.3, reflection: 0.3, logic: 0.2, business: 0.1, execution: 0.1 },
        },
        coach: [
          '先交代商家背景和目标，再说你做的关键诊断和动作，不要写成工作职责。',
          '用前后数据和对照说明结果，同时区分平台资源、商家配合和你个人动作的贡献。',
          '最后提炼可复制的方法，说明这段经验能怎样迁移到新岗位。',
        ],
      },
      {
        id: 'mo-reflect-quality-vs-quantity',
        type: 'reflect',
        title: '签约数量与质量',
        prompt: 'BD 更关注签店数量，你更关注商家质量，目标冲突时你怎么办？',
        focus: { reflection: 0.3, business: 0.25, logic: 0.2, execution: 0.15, data: 0.1 },
        tags: ['BD', '签店', '数量', '质量', '冲突', 'KPI', '高质量', '供给', '考核', '沟通'],
        followUp: {
          prompt: '如果短期签店 KPI 压得很紧，你会怎么平衡？',
          focus: { reflection: 0.3, business: 0.25, logic: 0.2, execution: 0.15, data: 0.1 },
        },
        coach: [
          '先对齐共同目标：签约不是终点，有效供给和用户价值才是北极星。',
          '把质量前置到流程：签约标准、分层准入、试用期和上线陪跑，而不是事后补救。',
          '用数据说明劣质供给的成本，设计分层考核，并和 BD 一起找高意向商家。',
        ],
      },
    ],
  },

  'city-ops': {
    method: [
      {
        id: 'co-method-zero-to-one',
        type: 'method',
        title: '新城市 0 到 1',
        prompt: '要把一个新城市从 0 做到 1，前 90 天你会怎么规划？',
        focus: { business: 0.35, logic: 0.2, execution: 0.2, data: 0.15, reflection: 0.1 },
        tags: ['城市', '冷启动', '90天', '调研', '品类', '商圈', '供给', '履约', '模型', '里程碑'],
        followUp: {
          prompt: '第 30 天结束时，你最想看到的三个指标是什么？',
          focus: { data: 0.3, business: 0.3, logic: 0.15, execution: 0.15, reflection: 0.1 },
        },
        coach: [
          '先做市场选择：城市规模、竞争格局、品类切入点和目标商圈，不摊大饼。',
          '设计冷启动飞轮：供给密度、履约体验、用户获客与复购，三端冷启动有先后。',
          '搭城市模型和里程碑：单量、密度、成本、体验与单位经济，按 30/60/90 天设验证点。',
        ],
      },
      {
        id: 'co-method-city-health',
        type: 'method',
        title: '城市健康度',
        prompt: '怎么判断一个城市的业务是否健康，而不只是看单量？',
        focus: { business: 0.3, data: 0.3, logic: 0.2, reflection: 0.15, execution: 0.05 },
        tags: ['城市', '健康度', '单量', '利润', '单位经济', '客单', '补贴', '履约', '复购', '市占', '密度'],
        followUp: {
          prompt: '如果单量在涨、利润却在跌，你先查什么？',
          focus: { data: 0.35, business: 0.3, logic: 0.15, reflection: 0.1, execution: 0.1 },
        },
        coach: [
          '看规模与增长的质量：单量、活跃用户、复购和市占，而不是只盯总量。',
          '看单位经济：客单价、补贴率、履约成本、take rate、利润和回收期。',
          '看体验与供给：履约时效、评分、商家密度和品类结构，做城市间对标。',
        ],
      },
    ],
    case: [
      {
        id: 'co-case-volume-drop',
        type: 'case',
        title: '单量下滑归因',
        prompt:
          '你负责的城市单量连续两周下滑 15%，团队认为是天气原因。你怎么看？',
        focus: { data: 0.3, business: 0.25, logic: 0.2, execution: 0.1, reflection: 0.15 },
        tags: ['单量', '下滑', '天气', '归因', '口径', '同比', '环比', '品类', '商圈', '渠道', '竞对', '验证'],
        followUp: {
          prompt: '怎么验证到底是天气还是经营问题？',
          focus: { data: 0.35, business: 0.2, logic: 0.2, reflection: 0.15, execution: 0.1 },
        },
        coach: [
          '先定义下滑口径和范围，再拆结构：品类、商圈、渠道、新老客、时段。',
          '做多维对照：去年同期、周边城市、未受天气影响的区域，以及竞对动作。',
          '天气可能是解释变量，不是结论。用数据区分外部因素和自身经营问题，再定动作。',
        ],
      },
      {
        id: 'co-case-subsidy-stop',
        type: 'case',
        title: '补贴退坡',
        prompt: '新城市补贴一停，单量就掉 40%。你会怎么调整策略？',
        focus: { business: 0.3, data: 0.25, reflection: 0.2, logic: 0.15, execution: 0.1 },
        tags: ['城市', '补贴', '单量', '留存', '复购', '弹性', '单位经济', '精准补贴', '退坡', '实验'],
        followUp: {
          prompt: '怎么判断补贴应该继续、优化还是退出？',
          focus: { data: 0.3, business: 0.3, reflection: 0.2, logic: 0.1, execution: 0.1 },
        },
        coach: [
          '区分价格敏感和真实需求：看停补后的留存曲线、复购、客单与用户分层。',
          '从普补转向精准补：补新客首单、补高价值场景、补供给短板，设预算上限。',
          '用补贴弹性、单位经济和 LTV/CAC 设继续或退出条件，小范围实验而不是拍脑袋。',
        ],
      },
    ],
    scenario: [
      {
        id: 'co-scenario-price-war',
        type: 'scenario',
        title: '竞对补贴战',
        prompt: '竞对在你负责的城市发起大额补贴战，预算有限，你跟不跟？',
        focus: { business: 0.3, reflection: 0.2, logic: 0.2, data: 0.15, execution: 0.15 },
        tags: ['竞对', '补贴战', '城市', '预算', 'ROI', '守市场份额', '差异化', '供给', '长期', '汇报'],
        followUp: {
          prompt: '怎么说服总部追加资源，或者接受不跟进？',
          focus: { logic: 0.25, business: 0.3, data: 0.25, reflection: 0.1, execution: 0.1 },
        },
        coach: [
          '先判断竞对意图和自身底盘：它是抢份额、清库存还是试探，我们的优势品类和用户是谁。',
          '不全线硬拼：守高价值场景和核心供给，用差异化权益、会员和履约体验应对。',
          '算投入产出和止损线，用数据向上沟通资源方案和风险，关注长期壁垒。',
        ],
      },
      {
        id: 'co-scenario-rainstorm',
        type: 'scenario',
        title: '暴雨履约危机',
        prompt: '暴雨导致履约大面积超时，用户投诉激增。现场你会怎么指挥？',
        focus: { execution: 0.35, business: 0.2, logic: 0.15, reflection: 0.15, data: 0.15 },
        tags: ['暴雨', '履约', '超时', '投诉', '安全', '预案', '运力', '调度', '客服', '补偿', '复盘'],
        followUp: {
          prompt: '灾后你会怎么复盘和修复用户体验？',
          focus: { reflection: 0.3, execution: 0.2, business: 0.2, logic: 0.15, data: 0.15 },
        },
        coach: [
          '安全优先：分级预案、暂停或延长时效、保护骑手和门店，信息透明。',
          '调度资源：运力、商家备餐、客服和补偿联动，设专人盯核心指标，先止损再优化。',
          '灾后复盘：建预警线、SLA 和应急预案，主动触达受影响用户并修复信任。',
        ],
      },
    ],
    reflect: [
      {
        id: 'co-reflect-build-city',
        type: 'reflect',
        title: '资源不足下的破局',
        prompt: '讲一次你在资源不足的情况下，把一座城市或一个片区做起来的经历。',
        focus: { reflection: 0.3, execution: 0.25, business: 0.2, data: 0.15, logic: 0.1 },
        tags: ['城市', '片区', '资源不足', '冷启动', '结果', '决策', '策略', '复盘', '个人贡献'],
        followUp: {
          prompt: '最关键的一个决策是什么？如果当时选错了会怎样？',
          focus: { reflection: 0.35, logic: 0.2, business: 0.25, data: 0.1, execution: 0.1 },
        },
        coach: [
          '说清目标、约束和你的策略选择，让面试官看到你如何在资源有限时排序。',
          '用关键动作和过程指标证明你是怎么把局面推起来的，突出个人决策与贡献。',
          '交代结果和代价，并复盘最关键决策的假设、风险和可复用经验。',
        ],
      },
      {
        id: 'co-reflect-strategy-vs-execution',
        type: 'reflect',
        title: '策略还是执行',
        prompt: '结果没达预期时，你怎么判断是策略错了还是执行不到位？',
        focus: { reflection: 0.35, logic: 0.25, data: 0.15, business: 0.15, execution: 0.1 },
        tags: ['结果', '未达预期', '策略', '执行', '归因', '假设', '过程指标', '复盘', '例子'],
        followUp: {
          prompt: '举一个你亲身经历的例子，最后你怎么调整的？',
          focus: { reflection: 0.4, execution: 0.2, data: 0.15, logic: 0.15, business: 0.1 },
        },
        coach: [
          '先看目标拆解和关键假设是否成立，再看过程指标和关键动作是否做到位。',
          '区分方向问题和执行问题：是抓手不成立、资源不够，还是动作变形、节奏失控。',
          '用真实例子讲清判断过程、调整动作和学习沉淀，不要把所有问题都归为外部环境。',
        ],
      },
    ],
  },

  'product-ops': {
    method: [
      {
        id: 'po-method-low-adoption',
        type: 'method',
        title: '功能使用率低',
        prompt: '一个新上线的 O2O 功能，使用率很低，你怎么系统性排查？',
        focus: { logic: 0.25, data: 0.25, business: 0.2, execution: 0.15, reflection: 0.15 },
        tags: ['使用率', '功能', '漏斗', '曝光', '进入', '完成', '复用', '埋点', '访谈', '用户分层', '场景'],
        followUp: {
          prompt: '怎么判断这是产品问题，还是运营问题？',
          focus: { data: 0.25, business: 0.25, logic: 0.2, execution: 0.15, reflection: 0.15 },
        },
        coach: [
          '先明确目标用户和使用场景，再看曝光—进入—使用—完成—复用的全漏斗。',
          '按人群、入口、场景分层，看是不知道、不会用、不需要，还是用了但没解决问题。',
          '结合埋点、访谈和可用性测试定位，用小实验验证是产品问题还是运营触达问题。',
        ],
      },
      {
        id: 'po-method-feedback',
        type: 'method',
        title: '从反馈到需求',
        prompt: '怎么从大量用户反馈里，提炼出真正值得做的需求？',
        focus: { logic: 0.25, data: 0.2, business: 0.25, execution: 0.15, reflection: 0.15 },
        tags: ['用户反馈', '需求', '样本', '分类', '频次', '影响面', '严重度', '优先级', 'RICE', 'ICE', '验证', '产品经理'],
        followUp: {
          prompt: '怎么和产品经理对齐优先级？如果他不认同你的判断呢？',
          focus: { logic: 0.25, business: 0.25, data: 0.2, execution: 0.15, reflection: 0.15 },
        },
        coach: [
          '先处理样本偏差：反馈来自谁、是否代表目标用户、是高频还是极端个案。',
          '做分类与聚类：把用户说的方案还原成场景和问题，再评估影响面、严重度与频次。',
          '结合数据和业务目标排优先级，用 ICE/RICE 或最小验证和产品达成共识。',
        ],
      },
    ],
    case: [
      {
        id: 'po-case-funnel-drop',
        type: 'case',
        title: '点击高、完成低',
        prompt: '某功能上线后点击率 20%，但完成率只有 5%。你怎么定位并优化？',
        focus: { data: 0.3, logic: 0.2, business: 0.2, execution: 0.15, reflection: 0.15 },
        tags: ['点击率', '完成率', '漏斗', '流失', '可用性', '埋点', '用户访谈', '预期', '流程', '供给', '实验'],
        followUp: {
          prompt: '优化后你会用什么指标衡量成功？怎么排除其他因素？',
          focus: { data: 0.35, logic: 0.15, business: 0.2, reflection: 0.15, execution: 0.15 },
        },
        coach: [
          '先拆完成漏斗，定位流失发生在哪一步，再看分人群、入口、设备和场景的差异。',
          '定性验证：可用性测试、录屏、访谈、客服反馈，区分入口诱导、预期不符、流程复杂和供给不足。',
          '优先改最高杠杆节点，做小流量实验，并设定完成率、客诉、复购等成功与护栏指标。',
        ],
      },
      {
        id: 'po-case-reactivation',
        type: 'case',
        title: '老客召回',
        prompt: '设计一次老用户召回活动，怎么避免用户只领券不消费？',
        focus: { business: 0.25, data: 0.25, execution: 0.2, logic: 0.15, reflection: 0.15 },
        tags: ['召回', '老用户', '领券', '核销', '流失', '分层', '权益', '门槛', '触达', '承接', '复购', 'ROI'],
        followUp: {
          prompt: '召回成功后，怎么承接才能带来长期留存？',
          focus: { business: 0.3, data: 0.2, reflection: 0.2, execution: 0.15, logic: 0.15 },
        },
        coach: [
          '按流失原因和用户价值分层，不要给所有人发同一张券。',
          '让权益匹配消费场景：品类、门槛、有效期和供给推荐要能承接用户的真实需求。',
          '设核销、复购、客诉和 ROI 指标，做对照组；召回后关注第二次消费和长期留存。',
        ],
      },
    ],
    scenario: [
      {
        id: 'po-scenario-rush-launch',
        type: 'scenario',
        title: '一周上线大促',
        prompt: '业务方要求一周内上线一个没验证过的大促活动，资源还很紧。你怎么接？',
        focus: { execution: 0.3, logic: 0.2, business: 0.2, reflection: 0.15, data: 0.15 },
        tags: ['大促', '上线', 'MVP', '目标', '范围', '风险', '灰度', '回滚', '资源', '协同', 'owner'],
        followUp: {
          prompt: '怎么确保上线后不出大事故？',
          focus: { execution: 0.3, reflection: 0.2, data: 0.2, business: 0.15, logic: 0.15 },
        },
        coach: [
          '先澄清业务目标和成功指标，再砍范围做 MVP，区分必须有的和可以延后的。',
          '列风险清单和守护指标，明确 owner、时间表和依赖，资源不足就向上同步取舍。',
          '灰度上线、准备回滚和客服预案，实时盯盘，活动后复盘假设与效果。',
        ],
      },
      {
        id: 'po-scenario-three-teams',
        type: 'scenario',
        title: '三方目标冲突',
        prompt: '增长团队要曝光，商家运营要成交，产品团队要体验。你如何平衡？',
        focus: { business: 0.25, reflection: 0.2, logic: 0.2, execution: 0.2, data: 0.15 },
        tags: ['增长', '商家运营', '产品', '体验', '冲突', '北极星', '护栏指标', '人群', '场景', '灰度', '协同'],
        followUp: {
          prompt: '举一个你协调多方冲突的真实例子，你具体做了什么？',
          focus: { execution: 0.3, logic: 0.2, reflection: 0.25, business: 0.15, data: 0.1 },
        },
        coach: [
          '把三方拉回共同北极星和阶段目标，区分短期曝光与长期体验的边界。',
          '用分人群、分场景、分入口的方式做差异化，同时设客诉、复购、履约等护栏指标。',
          '通过小流量实验和透明沟通寻找平衡，用真实例子说明你的协调动作。',
        ],
      },
    ],
    reflect: [
      {
        id: 'po-reflect-data-insight',
        type: 'reflect',
        title: '从数据到行动',
        prompt: '讲一次你通过数据分析发现机会，并推动落地的经历。',
        focus: { data: 0.3, reflection: 0.25, execution: 0.2, business: 0.15, logic: 0.1 },
        tags: ['数据分析', '机会', '洞察', '落地', '推动', '结果', '指标', '复盘', '实验', '产品'],
        followUp: {
          prompt: '你的分析结论是怎么变成具体行动的？过程中遇到阻力了吗？',
          focus: { execution: 0.3, reflection: 0.25, business: 0.15, data: 0.15, logic: 0.15 },
        },
        coach: [
          '讲清当时的问题和背景，你分析了什么数据、发现了什么反直觉的洞察。',
          '说明洞察如何转化为产品/运营动作，你如何推动研发、设计或业务方落地。',
          '用结果和复盘闭环收尾：效果如何、归因是什么、方法能否复用。',
        ],
      },
      {
        id: 'po-reflect-rejected',
        type: 'reflect',
        title: '方案被否之后',
        prompt: '你提的方案被产品经理或研发否掉了，你怎么处理？',
        focus: { reflection: 0.35, logic: 0.2, business: 0.15, execution: 0.15, data: 0.15 },
        tags: ['方案', '被否', '产品经理', '研发', '分歧', '约束', '验证', '换位', '证据', '迭代', '复盘'],
        followUp: {
          prompt: '后来你怎么验证自己的想法？有没有需要放弃的时候？',
          focus: { reflection: 0.35, data: 0.2, logic: 0.2, execution: 0.15, business: 0.1 },
        },
        coach: [
          '先理解对方约束：技术成本、优先级、体验风险，而不是把否定当成不认可。',
          '澄清目标和分歧点，找最小验证方式，用数据或小实验替代争论。',
          '展示你如何迭代方案、何时坚持何时放弃，以及从中沉淀的协作方法。',
        ],
      },
    ],
  },

  bd: {
    method: [
      {
        id: 'bd-method-new-business-district',
        type: 'method',
        title: '陌生商圈拓店',
        prompt: '让你在一个陌生商圈签下 20 家优质门店，你会怎么打？',
        focus: { execution: 0.3, business: 0.25, logic: 0.2, data: 0.15, reflection: 0.1 },
        tags: ['商圈', '签约', '门店', '扫街', '转介绍', '目标画像', '分层', '拜访', '漏斗', '优质', '渠道'],
        followUp: {
          prompt: '怎么设计你的拜访和谈判节奏？一天跑几家、怎么排优先级？',
          focus: { execution: 0.35, logic: 0.2, business: 0.2, data: 0.15, reflection: 0.1 },
        },
        coach: [
          '先画商圈地图和目标画像：品类、客流、竞对入驻、经营质量和合作意愿。',
          '多渠道获客：扫街、转介绍、商圈关系、线上线索，用漏斗管理高意向商家。',
          '设计拜访节奏和价值主张，分层跟进，签下后关注上线和首单，而不是只拿到签字。',
        ],
      },
      {
        id: 'bd-method-win-win',
        type: 'method',
        title: '找到共同利益',
        prompt: '和商家谈合作时，你如何找到双方的共同利益？',
        focus: { business: 0.3, logic: 0.2, execution: 0.2, data: 0.15, reflection: 0.15 },
        tags: ['商家', '谈判', '共赢', '痛点', '客流', '利润', '曝光', '复购', 'ROI', '价值', '算账', '试点'],
        followUp: {
          prompt: '商家最关心什么？你会怎么用数据说服他？',
          focus: { business: 0.3, data: 0.25, logic: 0.2, execution: 0.15, reflection: 0.1 },
        },
        coach: [
          '先问清商家痛点和目标：缺客流、缺利润、缺曝光，还是缺复购与线上运营能力。',
          '把平台资源翻译成商家能算清的账：增量 GMV、获客成本、ROI、复购和品牌价值。',
          '用分层权益和小范围试点降低决策风险，关注长期合作而非单次签约。',
        ],
      },
    ],
    case: [
      {
        id: 'bd-case-activation-rate',
        type: 'case',
        title: '签约多、上线少',
        prompt: '你负责的区域签约数达标，但商家上线率只有 50%。你怎么处理？',
        focus: { execution: 0.25, business: 0.25, data: 0.2, logic: 0.15, reflection: 0.15 },
        tags: ['签约', '上线率', '激活', '建店', '培训', '交接', '首单', '考核', '质量', '运营协同'],
        followUp: {
          prompt: '这会不会影响你和团队的考核？你怎么推动大家重视上线质量？',
          focus: { reflection: 0.3, logic: 0.2, business: 0.2, execution: 0.2, data: 0.1 },
        },
        coach: [
          '区分签约与有效上线，拆上线漏斗：资料、建店、商品、培训、首单各卡在哪。',
          '分类原因：意愿变化、能力不足、流程繁琐、履约问题或运营交接断档。',
          '和运营一起设计交接与陪跑机制，把上线质量纳入考核，持续用数据跟踪。',
        ],
      },
      {
        id: 'bd-case-merchant-poached',
        type: 'case',
        title: '核心商家被挖走',
        prompt: '核心商家被竞对用更低的费率挖走了，你怎么挽回？',
        focus: { business: 0.25, reflection: 0.2, execution: 0.2, data: 0.15, logic: 0.2 },
        tags: ['核心商家', '竞对', '费率', '流失', '挽回', '痛点', '算账', '价值', '流量', '工具', '联合营销', '底线'],
        followUp: {
          prompt: '如果价格已经到底线，你还能提供什么价值？',
          focus: { business: 0.3, reflection: 0.2, logic: 0.2, execution: 0.15, data: 0.15 },
        },
        coach: [
          '先弄清真实流失原因，是费率、流量、服务还是关系，不要默认只是价格。',
          '帮双方算账：竞对低价是否可持续，我们的流量、工具、数据、联合营销能否带来增量。',
          '设计有边界的挽回方案和小范围试点，不盲目跟价；若无法挽回，复盘预警与商家分层。',
        ],
      },
    ],
    scenario: [
      {
        id: 'bd-scenario-month-end',
        type: 'scenario',
        title: '月底还差 40%',
        prompt: '月底还剩 3 天，签约目标还差 40%。你怎么冲？',
        focus: { execution: 0.35, logic: 0.15, business: 0.2, reflection: 0.15, data: 0.15 },
        tags: ['月底', '签约', '目标', '缺口', '漏斗', '高意向', '转介绍', '渠道', '质量', '底线', '冲刺'],
        followUp: {
          prompt: '会不会为了达标放松商家质量标准？签约后怎么保证有效？',
          focus: { reflection: 0.3, business: 0.25, execution: 0.2, logic: 0.15, data: 0.1 },
        },
        coach: [
          '先盘漏斗：高意向未签、已签未上线、转介绍和渠道资源，把时间压到最高转化的事上。',
          '集中资源打重点，必要时向上争取支持和加开渠道，但守住质量底线。',
          '将商家分层、快速跟进，签约后同步上线任务；事后复盘目标设置和过程管理。',
        ],
      },
      {
        id: 'bd-scenario-rejection',
        type: 'scenario',
        title: '当面被拒绝',
        prompt: '商家当面说「你们平台没效果，别来了」，你怎么应对？',
        focus: { logic: 0.2, execution: 0.25, business: 0.2, reflection: 0.2, data: 0.15 },
        tags: ['被拒绝', '异议', '商家', '效果', '倾听', '案例', '数据', '小切口', '二次拜访', '价值', '复盘'],
        followUp: {
          prompt: '第一次拜访被拒后，你的下一步是什么？',
          focus: { execution: 0.3, reflection: 0.2, logic: 0.2, business: 0.2, data: 0.1 },
        },
        coach: [
          '先不争辩，接住情绪并问具体问题：过去在哪个平台、什么品类、什么活动没效果。',
          '把泛泛的拒绝翻译成具体顾虑，用同行案例、数据和算账回应，找一个小切口合作。',
          '判断客户价值和二次拜访的必要性，留下有价值的资料或方案，并复盘自己的话术。',
        ],
      },
    ],
    reflect: [
      {
        id: 'bd-reflect-hardest-deal',
        type: 'reflect',
        title: '最难谈的合作',
        prompt: '讲一次你谈下的最难的合作。难在哪，你怎么破局？',
        focus: { reflection: 0.3, execution: 0.25, logic: 0.15, business: 0.2, data: 0.1 },
        tags: ['谈判', '合作', '难', '破局', '异议', '诉求', '让步', '结果', '复盘', '如果重来'],
        followUp: {
          prompt: '如果重来一次，你会改变哪一步？',
          focus: { reflection: 0.4, logic: 0.2, business: 0.15, execution: 0.15, data: 0.1 },
        },
        coach: [
          '先讲清对方为什么难谈、他的核心诉求和顾虑，再讲你的策略与让步边界。',
          '用具体的关键动作展示你如何破冰、建立信任、找到共同利益并推动决策。',
          '交代结果与后续合作，并诚实复盘哪一步可以更好，体现你的谈判成长。',
        ],
      },
      {
        id: 'bd-reflect-wolf-vs-relationship',
        type: 'reflect',
        title: '狼性与长期关系',
        prompt: '你如何看 BD 的「狼性」和长期客户关系之间的平衡？',
        focus: { reflection: 0.3, logic: 0.2, business: 0.2, execution: 0.15, data: 0.15 },
        tags: ['BD', '狼性', '长期', '客户关系', '结果', '诚信', '合作', '经营', '底线', '放弃', '例子'],
        followUp: {
          prompt: '有没有遇到过必须放弃一单的情况？你是怎么判断的？',
          focus: { reflection: 0.35, business: 0.2, logic: 0.2, execution: 0.15, data: 0.1 },
        },
        coach: [
          '狼性是目标感和拿下结果的韧劲，不是夸大承诺或透支商家信任。',
          '长期关系来自持续创造价值：让商家赚到钱、愿意复购和转介绍，才有续约与口碑。',
          '守住合规和品牌底线，用真实例子说明你何时坚持、何时放弃，以及如何平衡短期与长期。',
        ],
      },
    ],
  },
};

/** 按题目 id 查找题目。 */
export function getQuestionById(questionId: string): Question | null {
  for (const bank of Object.values(QUESTION_BANK)) {
    for (const group of Object.values(bank)) {
      const found = group.find((question) => question.id === questionId);
      if (found) return found;
    }
  }
  return null;
}

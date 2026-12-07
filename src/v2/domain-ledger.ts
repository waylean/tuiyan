import type { TopicDomain } from './research-pipeline';
import type { DeclarativeLedgerDef, MeterDef, NodeKind, NodeKindLabelDef } from './types';

/**
 * Tier-2 Domain-Native NodeKind Dictionary for all 10 specialized domains.
 * Prevents finance/corporate jargon from ever leaking into movies, politics, sports, or crisis worlds!
 */
export function getDomainNodeKindLabels(domain: TopicDomain): Partial<Record<NodeKind, NodeKindLabelDef>> {
  switch (domain) {
    case 'media_launch':
      return {
        hq: { label: '制片与宣发中枢', tip: '主导影片宣发节奏、营销预算投放与档期博弈的核心指挥部。' },
        hub: { label: '院线排片枢纽', tip: '决定全国黄金场次、IMAX 排片与票仓转化效率的高权重中枢。' },
        residential: { label: '观众口碑舆论场', tip: '首映影评、社交媒体热搜与路人盘观影意愿的扩散聚集区。' },
        industrial: { label: '衍生与票务渠道', tip: '票务平台预售、海外同步发行与联名商业化支撑链路。' },
        secret: { label: '档期与竞品变量点', tip: '同档期黑马竞品、口碑反转或突发舆情争议的策源地。' },
        military: { label: '发行与档期硬门槛', tip: '排片保底机制、分账政策与审查排期等硬性约束支点。' },
      };
    case 'politics':
      return {
        hq: { label: '执政与内阁中枢', tip: '掌握行政调度、政策发布与建制协调权的核心决策中心。' },
        hub: { label: '议会与制度枢纽', tip: '朝野博弈、法案表决与政治妥协的关键交汇点。' },
        residential: { label: '民意与街头广场', tip: '公众民调、选民情绪与街头动员的聚集扩散区。' },
        industrial: { label: '媒体与政策传导网', tip: '公共传播渠道、基层组织与政策落地支撑网络。' },
        secret: { label: '闭门斡旋与党内变量', tip: '派系倒戈、闭门交易或突发丑闻爆料的高杠杆策源地。' },
        military: { label: '司法与宪法裁判点', tip: '法院裁决、弹劾审查与强力维稳等制度硬约束支点。' },
      };
    case 'geopolitics':
      return {
        hq: { label: '战略决策指挥部', tip: '决定军事威慑边界、外交谈判底线与资源动员的最高中枢。' },
        hub: { label: '地缘交通与航运枢纽', tip: '关键海峡、港口与区域补给线，局部摩擦将迅速外溢至全球。' },
        residential: { label: '国际舆论与国内民意', tip: '反战呼声、民族情绪与国际社会态度的共振区域。' },
        industrial: { label: '能源与军工补给线', tip: '油气贸易、关键产业链与持续消耗能力的物质基础。' },
        secret: { label: '情报与秘密外交渠道', tip: '幕后斡旋、代理人动作与突发试探的隐蔽策源地。' },
        military: { label: '前沿威慑与防务阵地', tip: '直接部署军事力量、封锁线与冲突升级红线的强力支点。' },
      };
    case 'sports_match':
      return {
        hq: { label: '教练组与战术中枢', tip: '决定临场阵型调整、轮换策略与更衣室权威的核心节点。' },
        hub: { label: '核心赛场与关键对位', tip: '决定比赛走势的高权重对抗区，失误极易引发崩盘连锁。' },
        residential: { label: '球迷主场与舆论场', tip: '主场气势、媒体评论与外界期待形成的心理压强区。' },
        industrial: { label: '体能与替补板凳深度', tip: '伤病恢复、阵容厚度与连续赛程抗压能力的物质支撑。' },
        secret: { label: '更衣室与临场变数', tip: '核心球员心态、突发伤病或裁判尺度等高杠杆变量点。' },
        military: { label: '赛制规则与管理层红线', tip: '积分出线红线、足协/联盟决策与换帅考核的硬性支点。' },
      };
    case 'consumer_tech':
      return {
        hq: { label: '产品定义与发布中枢', tip: '主导新品定价策略、核心卖点叙事与发布节奏的指挥部。' },
        hub: { label: '渠道预售与锁单枢纽', tip: '线上首发、门店体验与大定转化率的关键交汇节点。' },
        residential: { label: '数码测评与用户社区', tip: 'KOL 实测、首批车主/机主反馈与口碑发酵聚集区。' },
        industrial: { label: '产线良率与供应链', tip: '核心元器件供给、工厂爬坡与交付周期的硬支撑节点。' },
        secret: { label: '竞品狙击与突发槽点', tip: '竞品降价截胡、品控翻车或隐性短板曝光的策源地。' },
        military: { label: '安全认证与合规门槛', tip: '能效/安全测试、质保召回与行业准入标准的硬约束点。' },
      };
    case 'real_estate':
      return {
        hq: { label: '政策与信贷调控中枢', tip: '决定房贷利率、限购松绑与保交楼力度的核心决策点。' },
        hub: { label: '核心片区交易枢纽', tip: '标杆楼盘成交量与二手房挂牌定价的风向标节点。' },
        residential: { label: '买方观望与刚需人群', tip: '居民购房预期、收入信心与置换意愿的群体聚集区。' },
        industrial: { label: '开发商库存与土拍供给', tip: '在售去化周期、新盘供应量与现金流承压的基础支点。' },
        secret: { label: '法拍与折价抛售信号', tip: '急售砸盘、中介降价暗线与债务展期博弈的敏感策源地。' },
        military: { label: '金融风控与银行审批线', tip: '按揭额度、LPR 利率与开发贷监管的硬约束支点。' },
      };
    case 'education_exam':
      return {
        hq: { label: '招录政策与院校中枢', tip: '决定扩招/缩招规模、考试大纲与录取门槛的核心中枢。' },
        hub: { label: '热门赛道报考枢纽', tip: '高报录比专业与头部岗位的激烈竞争交汇节点。' },
        residential: { label: '考生群体与备考社群', tip: '备考焦虑、志愿扎堆趋势与信息差传播的群体聚集区。' },
        industrial: { label: '就业市场与产业需求', tip: '校招岗位供给、行业景气度与学历回报率的基础支点。' },
        secret: { label: '调剂信息与隐性门槛', tip: '复试偏好、非公开招录动向与黑马冷门岗位的变量点。' },
        military: { label: '分数线与硬性资格线', tip: '国家线、进面比例与编制审批等不可逾越的硬约束点。' },
      };
    case 'tech_science':
      return {
        hq: { label: '核心研发实验室', tip: '主导技术路线突破、架构演进与关键里程碑的研发中枢。' },
        hub: { label: '开源生态与开发者枢纽', tip: '论文复现、生态工具与行业标准采纳的高权重扩散点。' },
        residential: { label: '行业社区与公众认知', tip: '技术圈讨论、媒体报道与社会接受度的聚集扩散区。' },
        industrial: { label: '算力与工程化基础设施', tip: '芯片集群、实验设备与规模化落地的物理底座支点。' },
        secret: { label: '前沿突破与路线风险点', tip: '未知技术瓶颈、颠覆性新范式或核心人才流动的策源地。' },
        military: { label: '伦理安全与合规审查点', tip: '安全红线测试、出口管制与行业监管审批的硬约束点。' },
      };
    case 'public_society':
      return {
        hq: { label: '事件主体与处置中枢', tip: '主导回应口径、现场处置与善后整改的核心责任节点。' },
        hub: { label: '传播与扩散枢纽', tip: '跨平台热搜、核心媒体跟进与事件定性的关键交汇点。' },
        residential: { label: '公众情绪与受影响群体', tip: '当事群众、消费者与普通市民信任度波动的聚集区。' },
        industrial: { label: '公共服务与保障体系', tip: '应急资源、基层运力与日常民生供给的基础支撑节点。' },
        secret: { label: '次生舆情与突发线索点', tip: '新证据曝光、回应翻车或次生风险发酵的高杠杆策源地。' },
        military: { label: '监管通报与法治介入点', tip: '权威调查结论、行政处罚与应急接管的硬约束支点。' },
      };
    case 'finance_biz':
    default:
      return {
        hq: { label: '公司治理与决策中枢', tip: '管理层与董事会核心决策中心，直接决定战略定力与资源调配。' },
        hub: { label: '资本与市场交易枢纽', tip: '机构资金定价与高关注度交汇点，局部冲击极易引发全局连锁波动。' },
        residential: { label: '员工与客户信心圈', tip: '核心人才留存、用户口碑与市场情绪聚集扩散区。' },
        industrial: { label: '供应链与产能底座', tip: '关键交付能力、成本结构与生态替代壁垒的物质支撑点。' },
        secret: { label: '资本博弈与闭门谈判点', tip: '低透明度高杠杆节点，常作为空头狙击、并购或策略反转的策源地。' },
        military: { label: '监管审查与合规红线', tip: '司法调查、监管机构与审计制度构成的强约束支点。' },
      };
  }
}

/**
 * Generates a domain-native, slider-parameterized Declarative Stock-Flow Ledger
 * (100% zero-eval AST formulas) for any of GenesisBox's 10 specialized domains.
 *
 * Notice: Every stock ID is strictly distinct from meter IDs (`m0`..`m3`) and every
 * expression uses only whitelisted AST variables & functions validated by `schema.ts`.
 */
export function buildDomainDeclarativeLedger(params: {
  domain: TopicDomain;
  title: string;
  meters: MeterDef[];
  avgShift: number; // -1..+1 slider pressure shift
  evidenceBalance: number; // -1..+1 live evidence sentiment balance
}): DeclarativeLedgerDef {
  const { domain, title, meters, avgShift, evidenceBalance } = params;
  const m0 = meters[0]?.id ?? 'stabilize_score';
  const m1 = meters[1]?.id ?? m0;
  const m2 = meters[2]?.id ?? m1;
  const bias = Math.max(-1, Math.min(1, avgShift * 0.65 + evidenceBalance * 0.35));

  switch (domain) {
    case 'media_launch': {
      const initPresale = Math.round(2.4 + (bias + 1) * 1.4); // 2.4..5.2 亿元
      const initScreen = Math.round(34 + bias * 8); // 26..42 %
      const initWom = Math.round(72 + bias * 10); // 62..82 分
      return {
        title: `${title.slice(0, 18)} · 票房与排片衰减账本`,
        summary: '用累计票房、院线排片占比与口碑指数逐日核算首周爆发力与长尾衰减红线。',
        stocks: [
          {
            id: 'box_office_yi',
            name: '累计票房估算',
            unit: '亿元',
            initial: initPresale,
            min: 0,
            max: 120,
            dailyDeltaExpr: `max(0.05, (screen_share_pct * 0.045) * (wom_score / 72) * (1 / (1 + day * 0.08)) + (${m0} - ${m1}) * 0.008 + seed_noise * 0.18)`,
            formulaNote: '单日票房 = 排片占比 × 口碑系数 × 档期自然衰减 + 正反口碑修正',
            threshold: 15,
            thresholdDirection: 'above',
            color: '#22c55e',
          },
          {
            id: 'screen_share_pct',
            name: '院线实时排片率',
            unit: '%',
            initial: initScreen,
            min: 2,
            max: 65,
            dailyDeltaExpr: `(wom_score - 68) * 0.06 - day * 0.04 + (${m0} - ${m1}) * 0.015 + seed_noise * 0.6`,
            formulaNote: '口碑高于 68 分获得院线加排，反之每日被竞品分流压缩排片',
            threshold: 15,
            thresholdDirection: 'below',
            color: '#eab308',
          },
          {
            id: 'wom_score',
            name: '全网口碑评分',
            unit: '分',
            initial: initWom,
            min: 30,
            max: 96,
            dailyDeltaExpr: `(${m0} - ${m1}) * 0.025 + seed_noise * 0.55`,
            formulaNote: '由核心正方破圈动能与差评/疲劳压力实时拉锯形成',
            threshold: 60,
            thresholdDirection: 'below',
            color: '#ff3b30',
          },
        ],
        derived: [
          {
            id: 'box_office_velocity',
            name: '排片产出效率',
            unit: '分',
            expr: 'round((box_office_yi * 10) / max(5, screen_share_pct) * 10)',
            formulaNote: '累计票房相对当前排片占比的产出效率指数',
          },
        ],
        triggers: [
          {
            id: 'screen_cut_line',
            label: '排片跌破 15% 警戒线',
            conditionExpr: 'screen_share_pct <= 15',
            once: true,
            headline: '院线实时排片跌穿 15% 红线，新片挤压导致长尾票房动能迅速熄火！',
            effects: { meterDelta: { [m1]: 8 } },
          },
          {
            id: 'box_office_breakout',
            label: '票房冲破 15 亿爆款线',
            conditionExpr: 'box_office_yi >= 15',
            once: true,
            headline: '累计票房突破 15 亿元大关，破圈效应带动院线主动追加黄金场次！',
            effects: { meterDelta: { [m0]: 8 } },
          },
        ],
      };
    }

    case 'politics': {
      const initCoalition = Math.round(51 + bias * 7);
      const initApproval = Math.round(44 + bias * 9);
      return {
        title: `${title.slice(0, 18)} · 席位与民意阈值账本`,
        summary: '用执政联盟稳固度、民调支持率与街头施压指数逐日核算制度过线风险。',
        stocks: [
          {
            id: 'coalition_votes_pct',
            name: '议会/建制联盟稳固度',
            unit: '%',
            initial: initCoalition,
            min: 10,
            max: 90,
            dailyDeltaExpr: `(${m0} - ${m1}) * 0.032 - (street_pressure > 65 ? 0.35 : 0) + seed_noise * 0.5`,
            formulaNote: '执政协商稳盘与在野施压/街头抗议的每日席位拉锯',
            threshold: 45,
            thresholdDirection: 'below',
            color: '#22c55e',
          },
          {
            id: 'public_approval_pct',
            name: '公众民调支持率',
            unit: '%',
            initial: initApproval,
            min: 8,
            max: 85,
            dailyDeltaExpr: `(${m0} - ${m1} - ${m2} * 0.35) * 0.025 + seed_noise * 0.65`,
            formulaNote: '受政策回应、危机处置与舆论发酵影响的每日民调波动',
            threshold: 30,
            thresholdDirection: 'below',
            color: '#e5e5e5',
          },
          {
            id: 'street_pressure',
            name: '街头与舆论施压指数',
            unit: '分',
            initial: Math.round(48 - bias * 8),
            min: 0,
            max: 100,
            dailyDeltaExpr: `(${m1} - ${m0}) * 0.04 + (public_approval_pct < 35 ? 0.4 : -0.15) + seed_noise * 0.8`,
            formulaNote: '民调跌破 35% 时触发抗议外溢加速',
            threshold: 75,
            thresholdDirection: 'above',
            color: '#ff3b30',
          },
        ],
        derived: [
          {
            id: 'governance_margin',
            name: '执政安全余量',
            unit: '分',
            expr: 'round(coalition_votes_pct + public_approval_pct * 0.5 - street_pressure * 0.65)',
            formulaNote: '联盟稳固度 + 0.5×民调 − 0.65×街头施压',
          },
        ],
        triggers: [
          {
            id: 'coalition_breach',
            label: '联盟跌穿 45% 关键少数线',
            conditionExpr: 'coalition_votes_pct <= 45',
            once: true,
            headline: '执政联盟稳固度跌破 45% 关键红线，摇摆派议员开始公开倒戈！',
            effects: { meterDelta: { [m1]: 9 } },
          },
        ],
      };
    }

    case 'geopolitics': {
      return {
        title: `${title.slice(0, 18)} · 冲突升级与外交缓冲账本`,
        summary: '量化军事摩擦烈度、外交斡旋缓冲垫与能源/航运外溢成本的实时演化。',
        stocks: [
          {
            id: 'escalation_idx',
            name: '冲突烈度指数',
            unit: '分',
            initial: Math.round(52 - bias * 9),
            min: 5,
            max: 100,
            dailyDeltaExpr: `(${m1} - ${m0}) * 0.045 + seed_noise * 0.9`,
            formulaNote: '升级压力与外交斡旋每日博弈形成的实时冲突烈度',
            threshold: 80,
            thresholdDirection: 'above',
            color: '#ff3b30',
          },
          {
            id: 'diplomatic_buffer',
            name: '外交停火缓冲垫',
            unit: '分',
            initial: Math.round(48 + bias * 9),
            min: 0,
            max: 100,
            dailyDeltaExpr: `(${m0} - ${m1}) * 0.04 - (escalation_idx > 75 ? 0.45 : 0) + seed_noise * 0.7`,
            formulaNote: '冲突烈度超过 75 分后将快速侵蚀斡旋渠道',
            threshold: 20,
            thresholdDirection: 'below',
            color: '#22c55e',
          },
          {
            id: 'energy_spillover_pct',
            name: '航运与能源溢价',
            unit: '%',
            initial: Math.round(14 - bias * 4),
            min: 0,
            max: 100,
            dailyDeltaExpr: `(escalation_idx - 45) * 0.035 + seed_noise * 0.6`,
            formulaNote: '冲突烈度超 45 分即推升全球能源与航运风险溢价',
            threshold: 35,
            thresholdDirection: 'above',
            color: '#eab308',
          },
        ],
        derived: [
          {
            id: 'deterrence_balance',
            name: '缓和净余量',
            unit: '分',
            expr: 'round(diplomatic_buffer - escalation_idx)',
            formulaNote: '外交缓冲 − 冲突烈度（低于 -30 进入高危升级区）',
          },
        ],
        triggers: [
          {
            id: 'geo_redline',
            label: '冲突烈度突破 80 高危线',
            conditionExpr: 'escalation_idx >= 80',
            once: true,
            headline: '冲突烈度突破 80 分高危红线，区域能源与航运保险费率骤然跳涨！',
            effects: { meterDelta: { [m1]: 8 } },
          },
        ],
      };
    }

    case 'consumer_tech': {
      return {
        title: `${title.slice(0, 18)} · 锁单量与产能交付账本`,
        summary: '用大定锁单量、产线交付良率与测评口碑核算新品发布后的真实市场兑现。',
        stocks: [
          {
            id: 'locked_orders_k',
            name: '累计锁单量',
            unit: '万台',
            initial: Math.round(8 + (bias + 1) * 5),
            min: 0,
            max: 120,
            dailyDeltaExpr: `max(0.1, (review_index / 70) * 0.85 * (1 / (1 + day * 0.06)) + (${m0} - ${m1}) * 0.012 + seed_noise * 0.2)`,
            formulaNote: '每日新增锁单由测评口碑与首发热度衰减曲线驱动',
            threshold: 25,
            thresholdDirection: 'above',
            color: '#22c55e',
          },
          {
            id: 'delivery_yield_pct',
            name: '产能交付兑现率',
            unit: '%',
            initial: Math.round(74 + bias * 8),
            min: 20,
            max: 100,
            dailyDeltaExpr: `(${m0} - ${m1}) * 0.025 + seed_noise * 0.5`,
            formulaNote: '反映供应链爬坡与交付周期稳定性',
            threshold: 55,
            thresholdDirection: 'below',
            color: '#eab308',
          },
          {
            id: 'review_index',
            name: '真实测评口碑',
            unit: '分',
            initial: Math.round(74 + bias * 9),
            min: 20,
            max: 98,
            dailyDeltaExpr: `(${m0} - ${m1}) * 0.03 + seed_noise * 0.6`,
            formulaNote: '实测续航/品控反馈与竞品狙击形成的动态口碑',
            threshold: 58,
            thresholdDirection: 'below',
            color: '#ff3b30',
          },
        ],
        derived: [
          {
            id: 'backlog_pressure',
            name: '交付承压指数',
            unit: '分',
            expr: 'round((locked_orders_k * 2.5) - delivery_yield_pct * 0.5)',
            formulaNote: '锁单增长快于产能爬坡时产生等车退订风险',
          },
        ],
        triggers: [
          {
            id: 'tech_breakout',
            label: '锁单突破 25 万台爆款线',
            conditionExpr: 'locked_orders_k >= 25',
            once: true,
            headline: '累计锁单量冲破 25 万台，形成显著品类虹吸效应！',
            effects: { meterDelta: { [m0]: 7 } },
          },
        ],
      };
    }

    case 'real_estate': {
      return {
        title: `${title.slice(0, 18)} · 库存去化周期与成交账本`,
        summary: '用去化周期月数、二手房带看成交指数与价格预期核算楼市筑底或下行拐点。',
        stocks: [
          {
            id: 'inventory_months',
            name: '挂牌库存去化周期',
            unit: '个月',
            initial: Math.round(22 - bias * 5),
            min: 6,
            max: 48,
            dailyDeltaExpr: `(${m1} - ${m0}) * 0.015 + seed_noise * 0.15`,
            formulaNote: '去化周期高于 24 个月表明供过于求、降价承压',
            threshold: 28,
            thresholdDirection: 'above',
            color: '#ff3b30',
          },
          {
            id: 'deal_volume_idx',
            name: '成交量景气指数',
            unit: '点',
            initial: Math.round(50 + bias * 10),
            min: 10,
            max: 100,
            dailyDeltaExpr: `(${m0} - ${m1}) * 0.04 - (inventory_months > 26 ? 0.25 : 0) + seed_noise * 0.7`,
            formulaNote: '受政策松绑、按揭利率与观望情绪综合驱动',
            threshold: 35,
            thresholdDirection: 'below',
            color: '#22c55e',
          },
        ],
        derived: [
          {
            id: 'supply_demand_ratio',
            name: '供需修复指数',
            unit: '分',
            expr: 'round(deal_volume_idx - inventory_months * 1.4)',
            formulaNote: '成交景气 − 1.4×去化月数（正值代表企稳回暖）',
          },
        ],
        triggers: [
          {
            id: 're_inventory_redline',
            label: '去化周期突破 28 个月警戒线',
            conditionExpr: 'inventory_months >= 28',
            once: true,
            headline: '挂牌库存去化周期突破 28 个月，业主以价换量竞争进一步加剧！',
            effects: { meterDelta: { [m1]: 7 } },
          },
        ],
      };
    }

    case 'sports_match':
    case 'education_exam':
    case 'tech_science':
    case 'public_society':
    case 'finance_biz':
    default: {
      const labels: Record<string, { title: string; s1: [string, string, number]; s2: [string, string, number]; s3: [string, string, number] }> = {
        finance_biz: {
          title: '现金流安全垫与市场信心账本',
          s1: ['现金与流动性安全垫', '个月', Math.round(14 + bias * 4)],
          s2: ['市场与客户信心指数', '分', Math.round(54 + bias * 10)],
          s3: ['做空与合规施压指数', '分', Math.round(46 - bias * 9)],
        },
        sports_match: {
          title: '战绩状态与伤病负荷账本',
          s1: ['球队即时竞技状态', '分', Math.round(56 + bias * 9)],
          s2: ['战术执行与士气值', '分', Math.round(54 + bias * 8)],
          s3: ['伤病与赛程疲劳负荷', '分', Math.round(42 - bias * 8)],
        },
        education_exam: {
          title: '报录竞争比与名额供给账本',
          s1: ['有效招录机会指数', '分', Math.round(50 + bias * 8)],
          s2: ['备考与上岸把握度', '分', Math.round(52 + bias * 9)],
          s3: ['同赛道内卷拥挤度', '分', Math.round(54 - bias * 7)],
        },
        tech_science: {
          title: '技术成熟度与算力约束账本',
          s1: ['核心工程成熟度', '%', Math.round(52 + bias * 10)],
          s2: ['生态与算力投入度', '分', Math.round(56 + bias * 8)],
          s3: ['安全合规与瓶颈阻力', '分', Math.round(44 - bias * 8)],
        },
        public_society: {
          title: '公众信任与事件处置账本',
          s1: ['公众信任基准分', '分', Math.round(52 + bias * 9)],
          s2: ['官方/主体处置进度', '%', Math.round(45 + bias * 8)],
          s3: ['舆情发酵与质疑热度', '分', Math.round(48 - bias * 9)],
        },
      };
      const cfg = labels[domain] ?? labels.finance_biz;
      return {
        title: `${title.slice(0, 16)} · ${cfg.title}`,
        summary: '所有物理存量与红线均由零 eval 安全 AST 公式逐日计算，可随时对照验算。',
        stocks: [
          {
            id: 'core_buffer',
            name: cfg.s1[0],
            unit: cfg.s1[1],
            initial: cfg.s1[2],
            min: 0,
            max: 100,
            dailyDeltaExpr: `(${m0} - ${m1}) * 0.032 + seed_noise * 0.55`,
            formulaNote: '由正方稳盘动能与负方施压阻力的每日净差驱动',
            threshold: Math.max(4, Math.round(cfg.s1[2] * 0.45)),
            thresholdDirection: 'below',
            color: '#22c55e',
          },
          {
            id: 'stakeholder_trust',
            name: cfg.s2[0],
            unit: cfg.s2[1],
            initial: cfg.s2[2],
            min: 0,
            max: 100,
            dailyDeltaExpr: `(${m0} - ${m1} * 0.75 - ${m2} * 0.25) * 0.035 + seed_noise * 0.65`,
            formulaNote: '核心利益相关方综合信心随每日博弈结果动态演化',
            threshold: 32,
            thresholdDirection: 'below',
            color: '#e5e5e5',
          },
          {
            id: 'external_stress',
            name: cfg.s3[0],
            unit: cfg.s3[1],
            initial: cfg.s3[2],
            min: 0,
            max: 100,
            dailyDeltaExpr: `(${m1} - ${m0}) * 0.038 + seed_noise * 0.7`,
            formulaNote: '风险、质疑或外部竞争带来的累积压力值',
            threshold: 75,
            thresholdDirection: 'above',
            color: '#ff3b30',
          },
        ],
        derived: [
          {
            id: 'net_resilience_gap',
            name: '净韧性安全差',
            unit: '分',
            expr: 'round(stakeholder_trust - external_stress)',
            formulaNote: `${cfg.s2[0]} − ${cfg.s3[0]}（正值占优，负值承压）`,
          },
        ],
        triggers: [
          {
            id: 'stress_redline',
            label: `${cfg.s3[0]} 突破 75 红线`,
            conditionExpr: 'external_stress >= 75',
            once: true,
            headline: `${cfg.s3[0]} 突破 75 分硬红线，局势进入高风险拐点区间！`,
            effects: { meterDelta: { [m1]: 7 } },
          },
        ],
      };
    }
  }
}

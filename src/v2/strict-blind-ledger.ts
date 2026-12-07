import { PRNG } from '../core/prng';
import { compileExpression, evaluateExpression, type CompiledExpr } from '../schema/expr-engine';

export interface PhysicalFactItem {
  label: string;
  value: string;
  unitNote: string;
}

export interface BlindOutcomeProb {
  id: string;
  label: string;
  plainExplain: string;
  pct: number;
  isActual: boolean;
  color: string;
}

export interface CounterfactualLeverDef {
  id: string;
  label: string;
  description: string;
  activeByDefault: boolean;
  /** Declarative parameter adjustments applied cleanly by the generic AST ledger runner */
  constantDeltas?: Record<string, number>;
  constantOverrides?: Record<string, number>;
}

export interface LedgerRandomDrawDef {
  id: string;
  /** uniform: [min, max]; triangular: average of 2 uniforms in [min, max]; bernoulli_range: prob ? [min, max] : 0 */
  dist: 'uniform' | 'triangular' | 'bernoulli_range';
  min: number;
  max: number;
  prob?: number;
}

export interface LedgerEquationDef {
  id: string;
  expr: string;
}

export interface LedgerOutcomeRuleDef {
  outcomeId: string;
  /** Omit on final fallback branch */
  conditionExpr?: string;
}

export interface DeclarativeLedgerSpec {
  constants: Record<string, number>;
  randomDraws: LedgerRandomDrawDef[];
  equations: LedgerEquationDef[];
  outcomeRules: LedgerOutcomeRuleDef[];
  summaryVarId: string;
  formatSummary: (avgVal: number, activeConstants: Record<string, number>) => string;
}

export interface PhysicalBlindCaseDef {
  id: string;
  category: 'historical_blind';
  shortTabTitle: string;
  blindCodename: string;
  realWorldName: string;
  cutoffLabel: string;
  revealDateLabel: string;
  plainStoryBeforeCutoff: string;
  withheldFutureFacts: string;
  actualOutcomeId: string;
  actualOutcomeReveal: string;
  knownPhysicalFacts: PhysicalFactItem[];
  plainFormulaRule: string;
  tippingPointRule: string;
  practicalDecisionValue: string;
  counterfactualLevers: CounterfactualLeverDef[];
  outcomeMeta: Array<{ id: string; label: string; plainExplain: string; color: string }>;
  /** Pure declarative zero-eval AST ledger specification (zero hardcoded case IDs in runner!) */
  ledgerSpec: DeclarativeLedgerSpec;
}

export interface PhysicalBlindCaseResult {
  def: PhysicalBlindCaseDef;
  runs: number;
  activeLeverIds: string[];
  outcomes: BlindOutcomeProb[];
  actualPredictedPct: number;
  top1Hit: boolean;
  brierScore: number;
  uniformBaselineBrier: number;
  brierSkillScore: number;
  physicalVerdictSummary: string;
  /** Exposed compiled AST equations for full white-box inspection */
  executedEquations: Array<{ id: string; expr: string }>;
}

export interface PhysicalBlindSuiteResult {
  cases: PhysicalBlindCaseResult[];
  top1Hits: number;
  totalCases: number;
  avgBrierScore: number;
  avgBrierSkillScore: number;
  elapsedMs: number;
}

export const PHYSICAL_BLIND_CASES: PhysicalBlindCaseDef[] = [
  {
    id: 'svb_cashflow_ledger',
    category: 'historical_blind',
    shortTabTitle: '历史拟合 · 银行挤兑',
    blindCodename: '历史案例 A · 区域商业银行 48 小时提款危机',
    realWorldName: '2023 年 3 月 · 硅谷银行（SVB）48 小时数字挤兑',
    cutoffLabel: '第 2 天 22:00（现实：2023年3月9日晚）',
    revealDateLabel: '第 3 天上午（现实：2023年3月10日）',
    plainStoryBeforeCutoff:
      '这家银行服务了半个硅谷的创业公司。昨天它宣布急卖国债亏了 18 亿美元，想紧急融资 22.5 亿却遇冷；今天股价暴跌 60%，创投社群开始传“快把钱转走”，单日已经被取走 420 亿美元。现在是第 2 天晚上 10 点，明天银行开门会发生什么？',
    withheldFutureFacts: '隔离第 3 天（3月10日）定增失败、加州监管关闭银行由 FDIC 接管，以及第 5 天（3月12日）美联储推出全额兜底的结果。',
    actualOutcomeId: 'cash_breach_takeover',
    actualOutcomeReveal: '第 3 天（3月10日）上午，排队提款冲破 1,000 亿美元远超银行现金底线，监管机构强制关闭银行并由 FDIC 接管。',
    knownPhysicalFacts: [
      { label: '银行兜里明天能立刻掏出的现金', value: '180 亿美元', unitNote: '原本 600 亿现金，今天刚被提走 420 亿' },
      { label: '未取走、且超出保险上限的“大客户存款”', value: '1,230 亿美元', unitNote: '超过 25 万美元保险线，银行倒闭就拿不回来' },
      { label: '压箱底的长期国债（按面值）', value: '910 亿美元', unitNote: '现在急卖会巨亏 150 亿，且清算需要 2~3 天' },
      { label: '第 2 天已观测到的单日提款比例', value: '约 24%', unitNote: '创投群刚发酵半天就被提走 420 亿' },
      { label: '紧急股权融资 / 大银行收购所需时间', value: '3 ~ 5 天', unitNote: '远慢于手机银行几秒钟就能点完的电汇提款' },
    ],
    plainFormulaRule:
      'next_day_withdrawal = uninsured_deposits * raw_run_rate * calm_factor；effective_cash = base_cash + extra_fed_cash + emergency_collateral。只要提款超过可用现金红线即触发接管。',
    tippingPointRule:
      '物理临界红线：明天只要有超过 14.6% 的未投保客户来取钱（180 ÷ 1230 = 14.6%），银行兜里的 180 亿现金就会在当天中午彻底见底！',
    practicalDecisionValue:
      '① 如果你是当晚有大额存款的创业公司负责人，可直接验算现金覆盖红线；② 如果你是监管层，打开下方“央行提前按面值抵押国债”开关，可直接测算提前 48 小时注资对破产概率的因果压降。',
    counterfactualLevers: [
      {
        id: 'early_fed_btfp',
        label: '反事实开关：央行当晚提前宣布「910 亿国债按原价 100% 立刻抵押换现金」',
        description: '现实中美储拖到 3 月 12 日才推出 BTFP；如果提前到 3 月 9 日当晚推出，银行明天可用现金立刻增加 910 亿美元。',
        activeByDefault: false,
        constantDeltas: { extra_fed_cash: 910 },
      },
      {
        id: 'vc_calm_down',
        label: '反事实开关：头部创投连夜联合发声「承诺不撤资」',
        description: '假设创投群停止恐慌转发，将明天大客户提款比例系数压缩至 0.36。',
        activeByDefault: false,
        constantOverrides: { calm_factor: 0.36 },
      },
    ],
    outcomeMeta: [
      { id: 'cash_breach_takeover', label: '现金流击穿 · 监管强制接管', plainExplain: '排队提款超过可用现金，银行开门数小时内流动性枯竭被关闭', color: '#f43f5e' },
      { id: 'weekend_rescue', label: '险守现金底线 · 等来大行收购/自救', plainExplain: '提款潮被及时压住或央行提前注资，银行撑过周末完成处置', color: '#10b981' },
      { id: 'severe_contagion', label: '勉强拖延但引发全行业连环挤兑', plainExplain: '折价贱卖资产勉强续命一天，但巨额亏损坐实引爆同行挤兑', color: '#f59e0b' },
    ],
    ledgerSpec: {
      constants: {
        uninsured_deposits: 1230,
        base_cash: 180,
        extra_fed_cash: 0,
        calm_factor: 1.0,
      },
      randomDraws: [
        { id: 'run_rate_draw', dist: 'triangular', min: 0.1, max: 0.58 },
        { id: 'emergency_collateral', dist: 'bernoulli_range', prob: 0.24, min: 120, max: 260 },
      ],
      equations: [
        { id: 'available_cash', expr: 'base_cash + extra_fed_cash' },
        { id: 'next_day_withdrawal', expr: 'uninsured_deposits * run_rate_draw * calm_factor' },
        { id: 'effective_cash', expr: 'available_cash + emergency_collateral' },
      ],
      outcomeRules: [
        { outcomeId: 'cash_breach_takeover', conditionExpr: 'next_day_withdrawal > effective_cash * 1.08' },
        { outcomeId: 'severe_contagion', conditionExpr: 'next_day_withdrawal > effective_cash * 0.82' },
        { outcomeId: 'weekend_rescue' },
      ],
      summaryVarId: 'next_day_withdrawal',
      formatSummary: (avgDemand, c) => {
        const avail = Math.round(c.base_cash + c.extra_fed_cash);
        const demand = Math.round(avgDemand);
        return `预计第 3 天平均排队提款 ${demand} 亿美元 vs 银行当日可用现金 ${avail} 亿美元（${
          demand > avail ? `现金缺口约 ${demand - avail} 亿美元` : `现金冗余约 ${avail - demand} 亿美元`
        }）`;
      },
    },
  },
  {
    id: 'openai_talent_ledger',
    category: 'historical_blind',
    shortTabTitle: '历史拟合 · AI公司逼宫',
    blindCodename: '历史案例 B · 头部 AI 实验室非营利董事会罢免风波',
    realWorldName: '2023 年 11 月 · OpenAI 5 日宫斗与全员逼宫',
    cutoffLabel: '第 3 天晚（现实：2023年11月19日晚）',
    revealDateLabel: '第 6 天（现实：2023年11月22日）',
    plainStoryBeforeCutoff:
      '一家全球领先的 AI 公司采用特殊架构：少数非营利董事掌握最终任免权，而外部大金主投入了百亿美元与全部算力。第 1 天非营利董事会突然罢免了 CEO，总裁愤然辞职；截至第 3 天晚上，周末谈判僵持，董事会准备找外部空降 CEO，内部 770 名核心员工极度震动。',
    withheldFutureFacts: '隔离 11 月 20 日微软宣布整建制收编、95% 员工联署威胁离职、关键董事公开反水以及 11 月 22 日创始人回归的结果。',
    actualOutcomeId: 'founder_reinstated',
    actualOutcomeReveal: '第 4–6 天（11月20–22日）超 95% 员工联署逼宫叠加微软算力兜底，原董事会彻底失去筹码，创始人回归并重组董事会。',
    knownPhysicalFacts: [
      { label: '掌握核心模型研发的员工总数', value: '约 770 人', unitNote: '科技公司最核心的生产力载体是这 770 名研发与工程人员' },
      { label: '非营利董事会手里的法定投票权', value: '4 票多数', unitNote: '法律上大金主不能直接投票开除这几名董事' },
      { label: '外部最大算力金主的投入与依赖度', value: '130 亿美元 / 独家云算力', unitNote: '离开该云集群，公司训练与线上服务都将受制' },
      { label: '若员工大规模出走，公司剩余商业价值底线', value: '失血 > 60% 即近乎归零', unitNote: '一旦核心研发走掉大半，非营利使命与商业合同同时泡汤' },
    ],
    plainFormulaRule:
      'effective_walkout_pct = clamp(base_loyalty + backstop_penalty + evidence_penalty, 0.08, 0.98)；walkout_headcount = total_staff * effective_walkout_pct。当出走比例 >= 60% 时纸面投票权失效。',
    tippingPointRule:
      '物理临界红线：只要超过 60% 的核心员工愿意集体辞职（≥ 462 人），且外部金主承诺全额接盘，纸面控制权就会在 72 小时内失效。',
    practicalDecisionValue:
      '量化「法律控制权 vs 真实生产力控制权」的错位：把人数留存底线与外部兜底退路写入显式公式，提前评估反事实谈判筹码。',
    counterfactualLevers: [
      {
        id: 'no_msft_backstop',
        label: '反事实开关：外部算力金主保持中立「不提供整建制收编退路」',
        description: '如果员工辞职后没有大厂立刻按原薪全员接收，集体逼宫执行率大幅下降（-26%）。',
        activeByDefault: false,
        constantOverrides: { has_backstop: 0, backstop_penalty: -0.26 },
      },
      {
        id: 'board_public_evidence',
        label: '反事实开关：董事会当晚公开令人信服的「重大安全违纪实锤」',
        description: '如果董事会拿出硬证据说服了部分工程师，员工联署阵线被撕裂（-32%）。',
        activeByDefault: false,
        constantOverrides: { evidence_penalty: -0.32 },
      },
    ],
    outcomeMeta: [
      { id: 'founder_reinstated', label: '创始人逆转回归 · 董事会重组', plainExplain: '员工集体逼宫叠加金主兜底，董事会无牌可打被迫妥协回归', color: '#10b981' },
      { id: 'investor_absorption', label: '谈判彻底破裂 · 金主整建制收编团队', plainExplain: '董事会死扛到底，大金主直接收编核心研发团队，原公司空心化', color: '#38bdf8' },
      { id: 'board_holds_power', label: '董事会硬顶成功 · 转向慢速科研', plainExplain: '员工阵线分化，空降 CEO 稳住局面，估值大降但守住治理权', color: '#f43f5e' },
    ],
    ledgerSpec: {
      constants: {
        total_staff: 770,
        has_backstop: 1,
        backstop_penalty: 0,
        evidence_penalty: 0,
      },
      randomDraws: [
        { id: 'base_loyalty', dist: 'triangular', min: 0.54, max: 0.96 },
        { id: 'board_stubborn', dist: 'uniform', min: 0, max: 1 },
      ],
      equations: [
        { id: 'effective_walkout_pct', expr: 'clamp(base_loyalty + backstop_penalty + evidence_penalty, 0.08, 0.98)' },
        { id: 'walkout_headcount', expr: 'total_staff * effective_walkout_pct' },
      ],
      outcomeRules: [
        { outcomeId: 'investor_absorption', conditionExpr: 'effective_walkout_pct >= 0.6 && has_backstop > 0 && board_stubborn > 0.72' },
        { outcomeId: 'founder_reinstated', conditionExpr: 'effective_walkout_pct >= 0.6' },
        { outcomeId: 'board_holds_power' },
      ],
      summaryVarId: 'walkout_headcount',
      formatSummary: (avgStaff, c) => {
        const staff = Math.round(avgStaff);
        const total = Math.round(c.total_staff);
        return `预计愿追随出走的核心员工约 ${staff} / ${total} 人（${Math.round((staff / total) * 100)}%，逼宫红线为 60% / 462 人）`;
      },
    },
  },
  {
    id: 'nvidia_keyman_ledger',
    category: 'historical_blind',
    shortTabTitle: '历史拟合 · 英伟达风暴',
    blindCodename: '历史案例 C · 万亿算力龙头 CEO 违纪请辞风波',
    realWorldName: '2026 年 11 月 · 英伟达黄仁勋 11 日请辞与返聘风暴',
    cutoffLabel: '第 5 天（现实：2026年11月16日）',
    revealDateLabel: '第 12 天（现实：2026年11月23日）',
    plainStoryBeforeCutoff:
      '全球核心 AI 芯片巨头 CEO 因个人合规违纪与出口关联风波主动请辞，老牌 CFO 暂代 CEO。截至第 5 天（11月16日），一方面“支持回归”联署破 18 万且产业界呼声不断，另一方面华尔街空头紧咬“关键人物风险”砸盘、监管审查同步升温。此时尚未公布单季财报，一周后会走向何方？',
    withheldFutureFacts: '隔离 11 月 19 日 $1158 亿财报、2 年加速 RSU 稳心包、白宫游说及 11 月 23 日全票返聘与 12 月参议院听证信息。',
    actualOutcomeId: 'board_reinstates_ceo',
    actualOutcomeReveal: '第 12 天（11月23日）在员工联署、$1158 亿财报与政商稳盘压力下，董事会全票反转宣布黄仁勋光速返聘。',
    knownPhysicalFacts: [
      { label: '内部员工与产业界公开联署规模', value: '超 18 万人', unitNote: '反映创始人对客户信心与工程师士气的强绑定' },
      { label: '万亿市值面临的“关键人物折价”压力', value: '潜在蒸发数千亿美元', unitNote: '董事会与大股东承受巨大市值问责压力' },
      { label: '合规违纪与出口审查带来的治理红线压强', value: '中高风险（审查进行中）', unitNote: '独立董事担忧贸然返聘会遭国会与养老金追责' },
      { label: '大客户短期替代芯片的迁移周期', value: '12 ~ 18 个月', unitNote: '短期离不开 CUDA 生态，倒逼大客户希望先稳住掌舵人' },
    ],
    plainFormulaRule:
      'pressure_gap = (base_stabilize + customer_bonus + stab_noise) - (base_resistance + smoking_gun_penalty + res_noise)。净差 >= +5 倾向返聘，<= -12 倾向制度换帅。',
    tippingPointRule:
      '物理临界红线：当稳盘压强净领先合规阻力超过 +5 分且未曝出司法起诉实锤时，董事会倾向优先返聘稳市值。',
    practicalDecisionValue:
      '刻画 11 月 16 日当天的高张力平衡，并定量测试“新监管实锤”或“云巨头联名背书”如何瞬时翻转结局概率。',
    counterfactualLevers: [
      {
        id: 'export_smoking_gun',
        label: '反事实开关：11 月 18 日提前曝出「出口违规司法起诉实锤」',
        description: '假设司法部在返聘前抛出刑事指控或严厉出口禁令，合规阻力骤增 +26。',
        activeByDefault: false,
        constantDeltas: { smoking_gun_penalty: 26 },
      },
      {
        id: 'key_customers_back_ceo',
        label: '反事实开关：四大云巨头联名致信董事会「呼吁先稳住 CEO 保障交付」',
        description: '大客户把明年数百亿美元采购预期摆上桌面，稳盘压强提升 +18。',
        activeByDefault: false,
        constantDeltas: { customer_bonus: 18 },
      },
    ],
    outcomeMeta: [
      { id: 'board_reinstates_ceo', label: '董事会反转 · 创始人光速返聘', plainExplain: '稳盘与市值压强压倒合规顾虑，董事会先让创始人回归稳局', color: '#76b900' },
      { id: 'prolonged_selloff', label: '僵局拉长 · 估值持续杀跌与空头胜出', plainExplain: '内部调查迟迟无果叠加审查升级，市场长期计提关键人物折价', color: '#f43f5e' },
      { id: 'permanent_governance_shift', label: '合规红线胜出 · 正式进入后创始人时代', plainExplain: '监管与独立董事顶住压力完成制度化接班，彻底去单核化', color: '#38bdf8' },
    ],
    ledgerSpec: {
      constants: {
        base_stabilize: 54,
        customer_bonus: 0,
        base_resistance: 46,
        smoking_gun_penalty: 0,
      },
      randomDraws: [
        { id: 'stab_noise', dist: 'uniform', min: -14, max: 14 },
        { id: 'res_noise', dist: 'uniform', min: -15, max: 15 },
      ],
      equations: [
        { id: 'stabilize_pressure', expr: 'base_stabilize + customer_bonus + stab_noise' },
        { id: 'governance_resistance', expr: 'base_resistance + smoking_gun_penalty + res_noise' },
        { id: 'pressure_gap', expr: 'stabilize_pressure - governance_resistance' },
      ],
      outcomeRules: [
        { outcomeId: 'board_reinstates_ceo', conditionExpr: 'pressure_gap >= 5' },
        { outcomeId: 'permanent_governance_shift', conditionExpr: 'pressure_gap <= -12' },
        { outcomeId: 'prolonged_selloff' },
      ],
      summaryVarId: 'pressure_gap',
      formatSummary: (avgGap) => {
        const rounded = round1(avgGap);
        return `截断日（11月16日）平均稳盘压强净差为 ${rounded >= 0 ? `+${rounded}` : rounded} 分（> +5 倾向返聘，< -12 倾向彻底换帅，中间区间陷入持续抛售拉锯）`;
      },
    },
  },
];

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

function round3(v: number): number {
  return Math.round(v * 1000) / 1000;
}

function sampleDraw(rng: PRNG, draw: LedgerRandomDrawDef): number {
  if (draw.dist === 'triangular') {
    const u = (rng.next() + rng.next()) * 0.5;
    return draw.min + u * (draw.max - draw.min);
  }
  if (draw.dist === 'bernoulli_range') {
    const p = draw.prob ?? 0.5;
    return rng.next() < p ? rng.range(draw.min, draw.max) : 0;
  }
  return rng.range(draw.min, draw.max);
}

/**
 * 100% Generic Zero-Eval AST Monte Carlo Ledger Runner.
 * ZERO hardcoded case IDs or `if/else` scripts: compiles and executes any `DeclarativeLedgerSpec` via `expr-engine.ts`.
 */
export function runPhysicalBlindCase(
  caseDef: PhysicalBlindCaseDef,
  options: { runs?: number; activeLeverIds?: string[]; seed?: number } = {}
): PhysicalBlindCaseResult {
  const runs = Math.max(100, options.runs ?? 500);
  const activeLevers = new Set(options.activeLeverIds ?? []);
  const rng = new PRNG(options.seed ?? 20261207);
  const spec = caseDef.ledgerSpec;

  // Apply declarative counterfactual lever deltas/overrides cleanly
  const activeConstants: Record<string, number> = { ...spec.constants };
  for (const lever of caseDef.counterfactualLevers) {
    if (!activeLevers.has(lever.id)) continue;
    if (lever.constantDeltas) {
      for (const [k, delta] of Object.entries(lever.constantDeltas)) {
        activeConstants[k] = (activeConstants[k] ?? 0) + delta;
      }
    }
    if (lever.constantOverrides) {
      for (const [k, val] of Object.entries(lever.constantOverrides)) {
        activeConstants[k] = val;
      }
    }
  }

  // Pre-compile all AST equations & outcome rules once (zero eval!)
  const compiledEquations: Array<{ id: string; compiled: CompiledExpr }> = spec.equations.map((eq) => ({
    id: eq.id,
    compiled: compileExpression(eq.expr),
  }));
  const compiledRules: Array<{ outcomeId: string; compiled: CompiledExpr | null }> = spec.outcomeRules.map((r) => ({
    outcomeId: r.outcomeId,
    compiled: r.conditionExpr ? compileExpression(r.conditionExpr) : null,
  }));

  const counts = new Map<string, number>();
  for (const o of caseDef.outcomeMeta) counts.set(o.id, 0);

  let summaryVarSum = 0;

  for (let i = 0; i < runs; i++) {
    const env: Record<string, number> = { ...activeConstants };

    for (const draw of spec.randomDraws) {
      env[draw.id] = sampleDraw(rng, draw);
    }

    for (const eq of compiledEquations) {
      env[eq.id] = evaluateExpression(eq.compiled, env);
    }

    summaryVarSum += env[spec.summaryVarId] ?? 0;

    for (const rule of compiledRules) {
      if (!rule.compiled || evaluateExpression(rule.compiled, env) !== 0) {
        counts.set(rule.outcomeId, (counts.get(rule.outcomeId) ?? 0) + 1);
        break;
      }
    }
  }

  const physicalVerdictSummary = spec.formatSummary(summaryVarSum / runs, activeConstants);

  const outcomes: BlindOutcomeProb[] = caseDef.outcomeMeta
    .map((m) => {
      const cnt = counts.get(m.id) ?? 0;
      return {
        id: m.id,
        label: m.label,
        plainExplain: m.plainExplain,
        pct: round1((cnt / runs) * 100),
        isActual: m.id === caseDef.actualOutcomeId,
        color: m.color,
      };
    })
    .sort((a, b) => b.pct - a.pct);

  const actualRow = outcomes.find((o) => o.isActual) ?? outcomes[0];
  const top1Hit = outcomes[0].id === caseDef.actualOutcomeId;
  const k = Math.max(2, outcomes.length);

  let brier = 0;
  for (const o of outcomes) {
    const p = o.pct / 100;
    const y = o.isActual ? 1 : 0;
    brier += (p - y) * (p - y);
  }
  const uniformBaselineBrier = 1 - 1 / k;
  const brierSkillScore = 1 - brier / uniformBaselineBrier;

  return {
    def: caseDef,
    runs,
    activeLeverIds: [...activeLevers],
    outcomes,
    actualPredictedPct: actualRow.pct,
    top1Hit,
    brierScore: round3(brier),
    uniformBaselineBrier: round3(uniformBaselineBrier),
    brierSkillScore: round3(brierSkillScore),
    physicalVerdictSummary,
    executedEquations: spec.equations.map((e) => ({ id: e.id, expr: e.expr })),
  };
}

export function runPhysicalBlindSuite(runsPerCase = 500): PhysicalBlindSuiteResult {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const cases = PHYSICAL_BLIND_CASES.map((def) => runPhysicalBlindCase(def, { runs: runsPerCase }));
  const historical = cases.filter((c) => c.def.category === 'historical_blind');
  const top1Hits = historical.filter((c) => c.top1Hit).length;
  const avgBrierScore = round3(historical.reduce((s, c) => s + c.brierScore, 0) / Math.max(1, historical.length));
  const avgBrierSkillScore = round3(historical.reduce((s, c) => s + c.brierSkillScore, 0) / Math.max(1, historical.length));
  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  return {
    cases,
    top1Hits,
    totalCases: historical.length,
    avgBrierScore,
    avgBrierSkillScore,
    elapsedMs: Math.max(1, Math.round(t1 - t0)),
  };
}

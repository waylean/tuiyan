import nvidiaJson from '../../public/scenarios/nvidia_11_days.worldline.json';
import openaiJson from '../../public/scenarios/openai_5_days.worldline.json';
import svbJson from '../../public/scenarios/svb_48h_run.worldline.json';
import { runMonteCarloBatch } from './analytics';
import type { WorldScenario } from './types';

export {
  runScenarioQualityGate,
  type EndingDistributionRow,
  type QualityGateCheck,
  type ScenarioQualityGateOptions,
  type ScenarioQualityGateResult,
} from './quality-gate';

const NVIDIA_11_DAYS_SCENARIO = nvidiaJson as unknown as WorldScenario;
const OPENAI_5_DAYS_SCENARIO = openaiJson as unknown as WorldScenario;
const SVB_48H_RUN_SCENARIO = svbJson as unknown as WorldScenario;

export interface BlindCutoffCaseDef {
  id: string;
  title: string;
  scenario: WorldScenario;
  cutoffDay: number;
  cutoffDateLabel: string;
  targetOutcomeDateLabel: string;
  knownFactsOnly: string[];
  withheldFutureFacts: string;
  actualEndingId: string;
  actualEndingSummary: string;
}

export interface BlindCutoffCaseResult {
  caseId: string;
  title: string;
  cutoffDateLabel: string;
  targetOutcomeDateLabel: string;
  knownFactsOnly: string[];
  withheldFutureFacts: string;
  actualEndingId: string;
  actualEndingTitle: string;
  actualEndingBadge: string;
  actualEndingSummary: string;
  runs: number;
  predictedDistribution: Array<{
    endingId: string;
    badge: string;
    title: string;
    pct: number;
    isActual: boolean;
  }>;
  actualPredictedPct: number;
  topPredictedEndingId: string;
  top1Hit: boolean;
  brierScore: number;
  uniformBaselineBrier: number;
  brierSkillScore: number;
  elapsedMs: number;
}

export interface BlindBenchmarkSuiteResult {
  cases: BlindCutoffCaseResult[];
  top1Hits: number;
  totalCases: number;
  avgBrierScore: number;
  avgBrierSkillScore: number;
  verdictLabel: string;
  totalElapsedMs: number;
}

/**
 * 3 strictly time-cutoff retrospective mechanism-fit cases (loaded from public/scenarios/*.worldline.json).
 */
export const BLIND_BENCHMARK_CASES: BlindCutoffCaseDef[] = [
  {
    id: 'blind_nvidia_2026',
    title: '英伟达 11 日风暴（2026.11）',
    scenario: NVIDIA_11_DAYS_SCENARIO,
    cutoffDay: 5,
    cutoffDateLabel: '2026年11月16日（Day 5 截止）',
    targetOutcomeDateLabel: '2026年11月23日（第 12 天终局）',
    knownFactsOnly: [
      '11.12 黄仁勋因合规与 Megaspeed 关联风波主动请辞，CFO Colette Kress 任临时 CEO',
      '11.15 “Stand with Jensen” 联署破 18 万（含马斯克与数千员工），华尔街首波做空',
    ],
    withheldFutureFacts: '严格屏蔽 11.19 $1158亿财报、2年加速 RSU、11.23 全票返聘及 12 月国会听证全部信息',
    actualEndingId: 'lightning_return',
    actualEndingSummary: '11月23日董事会全票反转宣布黄仁勋光速返聘（创始人回归线）。',
  },
  {
    id: 'blind_openai_2023',
    title: 'OpenAI 5 日董事会风波（2023.11）',
    scenario: OPENAI_5_DAYS_SCENARIO,
    cutoffDay: 3,
    cutoffDateLabel: '2023年11月19日（Day 3 截止）',
    targetOutcomeDateLabel: '2023年11月22日（第 6 天终局）',
    knownFactsOnly: [
      '11.17 非营利董事会突发罢免 Sam Altman，Greg Brockman 辞职',
      '11.19 周末投资方与微软紧急介入撮合未果，董事会酝酿引入外部临时 CEO',
    ],
    withheldFutureFacts: '严格屏蔽 11.20 微软宣布收编、95% 员工联署逼宫、核心董事倒戈与 11.22 回归结果',
    actualEndingId: 'founder_return',
    actualEndingSummary: '11月22日 Sam Altman 逆转回归 CEO 并重组董事会（回归重组线）。',
  },
  {
    id: 'blind_svb_2023',
    title: '硅谷银行 48 小时数字挤兑（2023.03）',
    scenario: SVB_48H_RUN_SCENARIO,
    cutoffDay: 2,
    cutoffDateLabel: '2023年3月9日晚（Day 2 截止）',
    targetOutcomeDateLabel: '2023年3月10日（第 3 天终局）',
    knownFactsOnly: [
      '03.08 SVB 抛售 210 亿美债巨亏 18 亿美元，同时紧急定增 22.5 亿美元',
      '03.09 股价单日暴跌 60%，创投圈私密群开始密集提醒组合企业撤出超额存款',
    ],
    withheldFutureFacts: '严格屏蔽 3.10 定增流产、加州监管关闭银行、FDIC 接管及 3.12 美联储全额兜底',
    actualEndingId: 'fdic_takeover',
    actualEndingSummary: '3月10日流动性彻底枯竭，加州监管关闭 SVB 并由 FDIC 强制接管（监管接管线）。',
  },
];

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

function round3(v: number): number {
  return Math.round(v * 1000) / 1000;
}

export function buildStrictCutoffScenario(def: BlindCutoffCaseDef): WorldScenario {
  const masked = structuredClone(def.scenario);
  if (masked.realityTimeline) {
    masked.realityTimeline = masked.realityTimeline.filter((m) => m.day <= def.cutoffDay);
    const lastKnown = masked.realityTimeline[masked.realityTimeline.length - 1];
    if (lastKnown?.realityMetrics) {
      for (const m of masked.meters) {
        const obs = lastKnown.realityMetrics[m.id];
        if (obs !== undefined) {
          m.initial = Math.round(m.initial * 0.45 + obs * 0.55);
        }
      }
    }
  }
  return masked;
}

export function runBlindCutoffCase(def: BlindCutoffCaseDef, runs = 100): BlindCutoffCaseResult {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const maskedScenario = buildStrictCutoffScenario(def);
  const batch = runMonteCarloBatch(maskedScenario, { runs, maxDays: 240 });

  const totalAssigned = batch.endings.reduce((acc, e) => acc + e.count, 0) || runs;
  const dist = batch.endings
    .map((e) => ({
      endingId: e.endingId,
      badge: e.badge,
      title: e.title,
      pct: round1((e.count / totalAssigned) * 100),
      isActual: e.endingId === def.actualEndingId,
    }))
    .sort((a, b) => b.pct - a.pct);

  const actualRow = dist.find((d) => d.isActual) ?? dist[0];
  const topRow = dist[0];
  const k = Math.max(2, dist.length);

  let brier = 0;
  for (const row of dist) {
    const p = row.pct / 100;
    const y = row.isActual ? 1 : 0;
    brier += (p - y) * (p - y);
  }
  const uniformBaseline = 1 - 1 / k;
  const bss = 1 - brier / uniformBaseline;

  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  return {
    caseId: def.id,
    title: def.title,
    cutoffDateLabel: def.cutoffDateLabel,
    targetOutcomeDateLabel: def.targetOutcomeDateLabel,
    knownFactsOnly: def.knownFactsOnly,
    withheldFutureFacts: def.withheldFutureFacts,
    actualEndingId: def.actualEndingId,
    actualEndingTitle: actualRow.title,
    actualEndingBadge: actualRow.badge,
    actualEndingSummary: def.actualEndingSummary,
    runs,
    predictedDistribution: dist,
    actualPredictedPct: actualRow.pct,
    topPredictedEndingId: topRow.endingId,
    top1Hit: topRow.endingId === def.actualEndingId,
    brierScore: round3(brier),
    uniformBaselineBrier: round3(uniformBaseline),
    brierSkillScore: round3(bss),
    elapsedMs: Math.max(1, Math.round(t1 - t0)),
  };
}

export function runBlindBenchmarkSuite(runsPerCase = 100): BlindBenchmarkSuiteResult {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const cases = BLIND_BENCHMARK_CASES.map((c) => runBlindCutoffCase(c, runsPerCase));
  const top1Hits = cases.filter((c) => c.top1Hit).length;
  const avgBrierScore = round3(cases.reduce((s, c) => s + c.brierScore, 0) / cases.length);
  const avgBrierSkillScore = round3(cases.reduce((s, c) => s + c.brierSkillScore, 0) / cases.length);

  const verdictLabel =
    avgBrierSkillScore >= 0.25 && top1Hits >= 2
      ? '历史机制拟合显著优于随机基线（回顾性校验 N=3，非前瞻预测证明）'
      : avgBrierSkillScore > 0
        ? '历史机制拟合优于随机基线（方向有效，需前瞻性样本继续检验）'
        : '拟合力不足（需要重构因果关系与权重）';

  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  return {
    cases,
    top1Hits,
    totalCases: cases.length,
    avgBrierScore,
    avgBrierSkillScore,
    verdictLabel,
    totalElapsedMs: Math.max(1, Math.round(t1 - t0)),
  };
}

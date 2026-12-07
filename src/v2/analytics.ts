import { WorldLineEngine } from './engine';
import type { FateCardDef, WorldScenario } from './types';

export interface EndingStat {
  endingId: string;
  title: string;
  badge: string;
  tone: string;
  count: number;
  pct: number; // 0..100 (1 decimal)
  avgEndDay: number;
  sampleSeed: number;
}

export interface RelationFlipStat {
  relationId: string;
  fromActor: string;
  toActor: string;
  baseLabel: string;
  flippedLabel: string;
  flipCount: number;
  flipPct: number;
  avgFlipDay: number;
}

export interface MonteCarloSummary {
  runs: number;
  endings: EndingStat[];
  relationFlips: RelationFlipStat[];
  avgEndDay: number;
  elapsedMs: number;
}

export interface CounterfactualEndingDiff {
  endingId: string;
  title: string;
  badge: string;
  tone: string;
  baselinePct: number;
  variantPct: number;
  deltaPct: number;
  baselineAvgDay: number;
  variantAvgDay: number;
  sampleVariantSeed: number;
}

export interface CounterfactualRelationDiff {
  relationId: string;
  fromActor: string;
  toActor: string;
  flippedLabel: string;
  baselineFlipPct: number;
  variantFlipPct: number;
  deltaPct: number;
}

export interface CounterfactualDiffResult {
  runs: number;
  injectDay: number;
  whatIfCard: FateCardDef;
  endings: CounterfactualEndingDiff[];
  relationDiffs: CounterfactualRelationDiff[];
  elapsedMs: number;
}

export interface SensitivityFactorRow {
  factorId: string;
  label: string;
  kind: 'faction' | 'meter';
  basePct: number;
  highPct: number; // probability when factor boosted (+delta)
  lowPct: number; // probability when factor reduced (-delta)
  swingPct: number; // highPct - lowPct (signed: + means higher factor increases target ending)
  absSwing: number;
}

export interface SensitivityTornadoResult {
  targetEndingId: string;
  targetEndingTitle: string;
  targetEndingBadge: string;
  runsPerFactor: number;
  basePct: number;
  factors: SensitivityFactorRow[];
  elapsedMs: number;
}

export interface MeterCalibrationError {
  meterId: string;
  meterName: string;
  color: string;
  realityAvg: number;
  simAvg: number;
  bias: number; // simAvg - realityAvg
  mae: number;
}

export interface MilestoneCalibrationPoint {
  day: number;
  dateLabel: string;
  title: string;
  mae: number;
}

export interface CalibrationReport {
  runs: number;
  milestonesEvaluated: number;
  overallMae: number;
  fitScore: number; // 0..100 (100 = perfect match)
  perMeter: MeterCalibrationError[];
  perMilestone: MilestoneCalibrationPoint[];
}

export interface CalibrationAdjustment {
  key: string;
  label: string;
  before: number;
  after: number;
}

export interface AutoCalibrationResult {
  beforeReport: CalibrationReport;
  afterReport: CalibrationReport;
  calibratedScenario: WorldScenario;
  adjustments: CalibrationAdjustment[];
  elapsedMs: number;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/**
 * Runs N deterministic seeds headlessly and aggregates ending distribution & relationship flip rates.
 */
export function runMonteCarloBatch(
  scenario: WorldScenario,
  options: {
    runs?: number;
    baseSeed?: number;
    maxDays?: number;
    injectCard?: FateCardDef;
    injectDay?: number;
  } = {}
): MonteCarloSummary {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const runs = Math.max(10, options.runs ?? 120);
  const baseSeed = options.baseSeed ?? scenario.meta.seed;
  const maxDays = options.maxDays ?? 260;
  const injectDay = Math.max(1, options.injectDay ?? 12);

  const endingAcc = new Map<string, { count: number; daySum: number; sampleSeed: number }>();
  const relAcc = new Map<string, { count: number; daySum: number }>();
  let totalDaySum = 0;

  for (let i = 0; i < runs; i++) {
    const seed = baseSeed + i * 3571 + 17;
    const eng = new WorldLineEngine(scenario, seed);

    if (options.injectCard) {
      const preDays = Math.min(injectDay, maxDays);
      if (preDays > 1) eng.stepDays(preDays - 1);
      if (!eng.ending) {
        eng.injectFateCard(options.injectCard);
      }
      if (!eng.ending && eng.day < maxDays) {
        eng.stepDays(maxDays - eng.day);
      }
    } else {
      eng.stepDays(maxDays);
    }

    totalDaySum += eng.day;

    if (eng.ending) {
      const prev = endingAcc.get(eng.ending.id);
      endingAcc.set(eng.ending.id, {
        count: (prev?.count ?? 0) + 1,
        daySum: (prev?.daySum ?? 0) + eng.day,
        sampleSeed: prev?.sampleSeed ?? seed,
      });
    }

    for (const rel of eng.relationships) {
      if (rel.flipped) {
        const prev = relAcc.get(rel.id);
        relAcc.set(rel.id, {
          count: (prev?.count ?? 0) + 1,
          daySum: (prev?.daySum ?? 0) + (rel.flippedDay ?? eng.day),
        });
      }
    }
  }

  const endings: EndingStat[] = scenario.endings.map((e) => {
    const hit = endingAcc.get(e.id);
    const count = hit?.count ?? 0;
    return {
      endingId: e.id,
      title: e.title,
      badge: e.badge,
      tone: e.tone,
      count,
      pct: round1((count / runs) * 100),
      avgEndDay: count > 0 ? Math.round((hit!.daySum) / count) : 0,
      sampleSeed: hit?.sampleSeed ?? baseSeed,
    };
  });

  const relationFlips: RelationFlipStat[] = (scenario.relationships ?? []).map((rel) => {
    const hit = relAcc.get(rel.id);
    const count = hit?.count ?? 0;
    return {
      relationId: rel.id,
      fromActor: rel.fromActor,
      toActor: rel.toActor,
      baseLabel: rel.label,
      flippedLabel: rel.flippedLabel ?? rel.label,
      flipCount: count,
      flipPct: round1((count / runs) * 100),
      avgFlipDay: count > 0 ? Math.round((hit!.daySum) / count) : 0,
    };
  });
  relationFlips.sort((a, b) => b.flipPct - a.flipPct);

  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  return {
    runs,
    endings,
    relationFlips,
    avgEndDay: Math.round(totalDaySum / runs),
    elapsedMs: Math.max(1, Math.round(t1 - t0)),
  };
}

/**
 * Paired-seed A/B Counterfactual Stress Test:
 * Compares exact same seeds under Baseline vs What-If Injection for low-variance Δ probability.
 */
export function runCounterfactualDiff(
  scenario: WorldScenario,
  whatIfCard: FateCardDef,
  options: { runs?: number; injectDay?: number; baseSeed?: number } = {}
): CounterfactualDiffResult {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const runs = Math.max(20, options.runs ?? 160);
  const injectDay = Math.max(1, options.injectDay ?? 12);
  const baseSeed = options.baseSeed ?? scenario.meta.seed;

  const base = runMonteCarloBatch(scenario, { runs, baseSeed });
  const variant = runMonteCarloBatch(scenario, {
    runs,
    baseSeed,
    injectCard: whatIfCard,
    injectDay,
  });

  const baseEndMap = new Map(base.endings.map((e) => [e.endingId, e]));
  const varEndMap = new Map(variant.endings.map((e) => [e.endingId, e]));

  const endings: CounterfactualEndingDiff[] = scenario.endings.map((e) => {
    const b = baseEndMap.get(e.id);
    const v = varEndMap.get(e.id);
    const baselinePct = b?.pct ?? 0;
    const variantPct = v?.pct ?? 0;
    return {
      endingId: e.id,
      title: e.title,
      badge: e.badge,
      tone: e.tone,
      baselinePct,
      variantPct,
      deltaPct: round1(variantPct - baselinePct),
      baselineAvgDay: b?.avgEndDay ?? 0,
      variantAvgDay: v?.avgEndDay ?? 0,
      sampleVariantSeed: v?.sampleSeed ?? baseSeed,
    };
  });
  endings.sort((a, b) => Math.abs(b.deltaPct) - Math.abs(a.deltaPct));

  const baseRelMap = new Map(base.relationFlips.map((r) => [r.relationId, r]));
  const varRelMap = new Map(variant.relationFlips.map((r) => [r.relationId, r]));
  const relationDiffs: CounterfactualRelationDiff[] = (scenario.relationships ?? []).map((rel) => {
    const b = baseRelMap.get(rel.id);
    const v = varRelMap.get(rel.id);
    const bPct = b?.flipPct ?? 0;
    const vPct = v?.flipPct ?? 0;
    return {
      relationId: rel.id,
      fromActor: rel.fromActor,
      toActor: rel.toActor,
      flippedLabel: rel.flippedLabel ?? rel.label,
      baselineFlipPct: bPct,
      variantFlipPct: vPct,
      deltaPct: round1(vPct - bPct),
    };
  });
  relationDiffs.sort((a, b) => Math.abs(b.deltaPct) - Math.abs(a.deltaPct));

  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  return {
    runs,
    injectDay,
    whatIfCard,
    endings,
    relationDiffs,
    elapsedMs: Math.max(1, Math.round(t1 - t0)),
  };
}

/**
 * Computes a Tornado Sensitivity Ranking across all factions and initial meters
 * for a chosen target ending (e.g., "强监管重构线" or "做空崩盘线").
 */
export function runSensitivityTornado(
  scenario: WorldScenario,
  targetEndingId: string,
  options: { runsPerFactor?: number; baseSeed?: number } = {}
): SensitivityTornadoResult {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const runsPerFactor = Math.max(20, options.runsPerFactor ?? 60);
  const baseSeed = options.baseSeed ?? scenario.meta.seed;

  const targetDef = scenario.endings.find((e) => e.id === targetEndingId) ?? scenario.endings[0];
  const baseBatch = runMonteCarloBatch(scenario, { runs: runsPerFactor, baseSeed });
  const basePct = baseBatch.endings.find((e) => e.endingId === targetDef.id)?.pct ?? 0;

  const factors: SensitivityFactorRow[] = [];

  const evalTargetPct = (mutated: WorldScenario): number => {
    const res = runMonteCarloBatch(mutated, { runs: runsPerFactor, baseSeed });
    return res.endings.find((e) => e.endingId === targetDef.id)?.pct ?? 0;
  };

  // 1. Perturb each faction initialPower by ±14
  for (let idx = 0; idx < scenario.factions.length; idx++) {
    const f = scenario.factions[idx];
    const highScen = structuredClone(scenario);
    highScen.factions[idx].initialPower = Math.min(92, f.initialPower + 14);
    const lowScen = structuredClone(scenario);
    lowScen.factions[idx].initialPower = Math.max(12, f.initialPower - 14);

    const highPct = evalTargetPct(highScen);
    const lowPct = evalTargetPct(lowScen);
    const swingPct = round1(highPct - lowPct);

    factors.push({
      factorId: `faction_${f.id}`,
      label: `势力强度 · ${f.shortName}`,
      kind: 'faction',
      basePct,
      highPct,
      lowPct,
      swingPct,
      absSwing: Math.abs(swingPct),
    });
  }

  // 2. Perturb each meter initial value by ±12
  for (let idx = 0; idx < scenario.meters.length; idx++) {
    const m = scenario.meters[idx];
    const highScen = structuredClone(scenario);
    highScen.meters[idx].initial = Math.min(m.max - 15, m.initial + 12);
    const lowScen = structuredClone(scenario);
    lowScen.meters[idx].initial = Math.max(m.min, m.initial - 12);

    const highPct = evalTargetPct(highScen);
    const lowPct = evalTargetPct(lowScen);
    const swingPct = round1(highPct - lowPct);

    factors.push({
      factorId: `meter_${m.id}`,
      label: `初始压强 · ${m.name}`,
      kind: 'meter',
      basePct,
      highPct,
      lowPct,
      swingPct,
      absSwing: Math.abs(swingPct),
    });
  }

  factors.sort((a, b) => b.absSwing - a.absSwing);

  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  return {
    targetEndingId: targetDef.id,
    targetEndingTitle: targetDef.title,
    targetEndingBadge: targetDef.badge,
    runsPerFactor,
    basePct,
    factors,
    elapsedMs: Math.max(1, Math.round(t1 - t0)),
  };
}

/**
 * Backtests the scenario against all occurred RealityTimeline milestones
 * and computes per-meter error & overall Historical Fit Score (0..100%).
 */
export function evaluateRealityCalibration(
  scenario: WorldScenario,
  options: { runs?: number; baseSeed?: number } = {}
): CalibrationReport {
  const milestones = (scenario.realityTimeline ?? [])
    .filter((m) => m.status === 'occurred' && m.realityMetrics && Object.keys(m.realityMetrics).length > 0)
    .sort((a, b) => a.day - b.day);

  const runs = Math.max(10, options.runs ?? 30);
  const baseSeed = options.baseSeed ?? scenario.meta.seed;

  if (milestones.length === 0) {
    return {
      runs,
      milestonesEvaluated: 0,
      overallMae: 0,
      fitScore: 100,
      perMeter: [],
      perMilestone: [],
    };
  }

  // Accumulate simulated meter values at each milestone day across N seeds
  const simSums = new Map<string, number>(); // key = `${day}_${meterId}`
  for (let i = 0; i < runs; i++) {
    const seed = baseSeed + i * 3571 + 17;
    const eng = new WorldLineEngine(scenario, seed);
    let curDay = 1;
    for (const ms of milestones) {
      if (ms.day > curDay && !eng.ending) {
        eng.stepDays(ms.day - curDay);
        curDay = eng.day;
      }
      const snap = eng.getSnapshot();
      for (const m of snap.meters) {
        const k = `${ms.day}_${m.id}`;
        simSums.set(k, (simSums.get(k) ?? 0) + m.value);
      }
    }
  }

  const meterStats = new Map<
    string,
    { realSum: number; simSum: number; absErrSum: number; count: number }
  >();
  const perMilestone: MilestoneCalibrationPoint[] = [];
  let totalAbsErr = 0;
  let totalPoints = 0;

  for (const ms of milestones) {
    let msAbsErr = 0;
    let msCount = 0;
    for (const [mId, realVal] of Object.entries(ms.realityMetrics ?? {})) {
      const simAvg = (simSums.get(`${ms.day}_${mId}`) ?? 0) / runs;
      const err = Math.abs(simAvg - realVal);
      msAbsErr += err;
      msCount++;
      totalAbsErr += err;
      totalPoints++;

      const prev = meterStats.get(mId) ?? { realSum: 0, simSum: 0, absErrSum: 0, count: 0 };
      prev.realSum += realVal;
      prev.simSum += simAvg;
      prev.absErrSum += err;
      prev.count++;
      meterStats.set(mId, prev);
    }
    perMilestone.push({
      day: ms.day,
      dateLabel: ms.dateLabel,
      title: ms.title,
      mae: msCount > 0 ? round1(msAbsErr / msCount) : 0,
    });
  }

  const perMeter: MeterCalibrationError[] = scenario.meters
    .filter((m) => meterStats.has(m.id))
    .map((m) => {
      const st = meterStats.get(m.id)!;
      const realityAvg = round1(st.realSum / st.count);
      const simAvg = round1(st.simSum / st.count);
      return {
        meterId: m.id,
        meterName: m.name,
        color: m.color,
        realityAvg,
        simAvg,
        bias: round1(simAvg - realityAvg),
        mae: round1(st.absErrSum / st.count),
      };
    });

  const overallMae = totalPoints > 0 ? round1(totalAbsErr / totalPoints) : 0;
  // Convert MAE (0..50 typical scale) into intuitive 0..100% Fit Score
  const fitScore = round1(Math.max(0, Math.min(100, 100 - overallMae * 1.45)));

  return {
    runs,
    milestonesEvaluated: milestones.length,
    overallMae,
    fitScore,
    perMeter,
    perMilestone,
  };
}

/**
 * Auditable bounded coordinate-descent calibration against occurred RealityTimeline milestones.
 * Adjusts initial meter baselines & faction powers within realistic guardrails to minimize historical MAE.
 */
export function autoCalibrateScenario(
  scenario: WorldScenario,
  options: { evalRuns?: number } = {}
): AutoCalibrationResult {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const evalRuns = Math.max(12, options.evalRuns ?? 22);

  const beforeReport = evaluateRealityCalibration(scenario, { runs: evalRuns });
  const working = structuredClone(scenario);
  let bestMae = beforeReport.overallMae;

  // Bounded coordinate-descent: 2 passes over meter initials & faction powers
  for (let pass = 0; pass < 2; pass++) {
    const step = pass === 0 ? 6 : 3;

    // 1. Tune meter initials within [min + 5, 60]
    for (let i = 0; i < working.meters.length; i++) {
      const orig = working.meters[i].initial;
      let bestVal = orig;
      for (const delta of [-step, step]) {
        const cand = Math.max(working.meters[i].min + 4, Math.min(62, orig + delta));
        if (cand === orig) continue;
        working.meters[i].initial = cand;
        const rep = evaluateRealityCalibration(working, { runs: evalRuns });
        if (rep.overallMae + 0.15 < bestMae) {
          bestMae = rep.overallMae;
          bestVal = cand;
        }
      }
      working.meters[i].initial = bestVal;
    }

    // 2. Tune faction initialPower within [24, 80]
    for (let i = 0; i < working.factions.length; i++) {
      const orig = working.factions[i].initialPower;
      let bestVal = orig;
      for (const delta of [-step, step]) {
        const cand = Math.max(24, Math.min(80, orig + delta));
        if (cand === orig) continue;
        working.factions[i].initialPower = cand;
        const rep = evaluateRealityCalibration(working, { runs: evalRuns });
        if (rep.overallMae + 0.15 < bestMae) {
          bestMae = rep.overallMae;
          bestVal = cand;
        }
      }
      working.factions[i].initialPower = bestVal;
    }
  }

  const afterReport = evaluateRealityCalibration(working, { runs: evalRuns });
  const adjustments: CalibrationAdjustment[] = [];

  working.meters.forEach((m, idx) => {
    const oldVal = scenario.meters[idx].initial;
    if (m.initial !== oldVal) {
      adjustments.push({
        key: `meters.${m.id}.initial`,
        label: `指标初始值 · ${m.name}`,
        before: oldVal,
        after: m.initial,
      });
    }
  });

  working.factions.forEach((f, idx) => {
    const oldVal = scenario.factions[idx].initialPower;
    if (f.initialPower !== oldVal) {
      adjustments.push({
        key: `factions.${f.id}.initialPower`,
        label: `势力开局实力 · ${f.shortName}`,
        before: oldVal,
        after: f.initialPower,
      });
    }
  });

  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  return {
    beforeReport,
    afterReport,
    calibratedScenario: working,
    adjustments,
    elapsedMs: Math.max(1, Math.round(t1 - t0)),
  };
}

/**
 * Generates an executive-ready, standalone Markdown Stress-Test Brief
 * designed to retain full analytical value even without the animated map.
 */
export function generateStressTestMarkdownReport(params: {
  scenario: WorldScenario;
  calibration?: CalibrationReport | null;
  diff?: CounterfactualDiffResult | null;
  tornado?: SensitivityTornadoResult | null;
}): string {
  const { scenario, calibration, diff, tornado } = params;
  const lines: string[] = [];

  lines.push(`# Tuiyan 推衍 · 反事实压力测试简报：${scenario.meta.name}`);
  lines.push('');
  lines.push(`> **事件背景**：${scenario.meta.subtitle}`);
  lines.push(`> **模型协议**：WorldScenario v${scenario.schemaVersion}（零 eval 白盒 AST 因果引擎，完全可复现审计）`);
  lines.push('');

  if (calibration && calibration.milestonesEvaluated > 0) {
    lines.push('## 1. 现实历史拟合度校验（Backtest Calibration）');
    lines.push('');
    lines.push(
      `- **历史拟合评分**：**${calibration.fitScore}%**（覆盖 ${calibration.milestonesEvaluated} 个已发生现实里程碑，N=${calibration.runs} 组随机种子，平均绝对误差 MAE = ${calibration.overallMae}%）`
    );
    lines.push('');
    lines.push('| 核心指标 | 现实均值 | 模型推演均值 | 偏差 (Bias) | MAE |');
    lines.push('| :--- | ---: | ---: | ---: | ---: |');
    for (const pm of calibration.perMeter) {
      const sign = pm.bias >= 0 ? `+${pm.bias}` : `${pm.bias}`;
      lines.push(`| ${pm.meterName} | ${pm.realityAvg}% | ${pm.simAvg}% | ${sign}% | ${pm.mae}% |`);
    }
    lines.push('');
  }

  if (diff) {
    lines.push('## 2. A/B 反事实冲击对比（Paired Monte Carlo Diff）');
    lines.push('');
    lines.push(`- **反事实假设**：**${diff.whatIfCard.title}**（于 Day ${diff.injectDay} 注入，N=${diff.runs} 组配对平行种子）`);
    lines.push(`- **传导机制**：${diff.whatIfCard.butterflyPreview}`);
    lines.push('');
    lines.push('| 竞争结局 | 基准概率 | 反事实概率 | 净变化 (ΔP) | 平均收束天数 |');
    lines.push('| :--- | ---: | ---: | ---: | ---: |');
    for (const e of diff.endings) {
      const sign = e.deltaPct >= 0 ? `+${e.deltaPct}` : `${e.deltaPct}`;
      lines.push(
        `| **${e.badge}** · ${e.title} | ${e.baselinePct}% | ${e.variantPct}% | **${sign}%** | Day ${e.baselineAvgDay} → Day ${e.variantAvgDay} |`
      );
    }
    lines.push('');

    if (diff.relationDiffs.length > 0) {
      lines.push('### 关键人物/机构关系倒戈概率变化');
      lines.push('');
      lines.push('| 利益关系链 | 倒戈状态 | 基准倒戈率 | 反事实倒戈率 | Δ 变化 |');
      lines.push('| :--- | :--- | ---: | ---: | ---: |');
      for (const r of diff.relationDiffs.slice(0, 5)) {
        const sign = r.deltaPct >= 0 ? `+${r.deltaPct}` : `${r.deltaPct}`;
        lines.push(
          `| ${r.fromActor} → ${r.toActor} | ${r.flippedLabel} | ${r.baselineFlipPct}% | ${r.variantFlipPct}% | ${sign}% |`
        );
      }
      lines.push('');
    }
  }

  if (tornado) {
    lines.push(`## 3. 变量敏感度龙卷风排行（目标结局：${tornado.targetEndingBadge} · ${tornado.targetEndingTitle}）`);
    lines.push('');
    lines.push(`> 基准发生概率：**${tornado.basePct}%**（每项因子分别向上/向下扰动，N=${tornado.runsPerFactor} 组配对种子）`);
    lines.push('');
    lines.push('| 排名 | 关键杠杆因子 | 因子削弱时概率 | 因子增强时概率 | 总敏感度摆幅 (Swing) |');
    lines.push('| :---: | :--- | ---: | ---: | ---: |');
    tornado.factors.slice(0, 6).forEach((f, idx) => {
      const sign = f.swingPct >= 0 ? `+${f.swingPct}` : `${f.swingPct}`;
      lines.push(`| #${idx + 1} | ${f.label} | ${f.lowPct}% | ${f.highPct}% | **${sign}%** |`);
    });
    lines.push('');
  }

  lines.push('---');
  lines.push('*由 Tuiyan（推衍）开源推演引擎自动生成。本报告用于结构化风险与反事实压力测试，不构成投资建议。*');

  return lines.join('\n');
}

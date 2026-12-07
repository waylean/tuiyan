import { runMonteCarloBatch } from './analytics';
import { validateScenario } from './schema';
import type { WorldScenario } from './types';

export interface QualityGateCheck {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
}

export interface EndingDistributionRow {
  endingId: string;
  badge: string;
  title: string;
  pct: number;
}

export interface ScenarioQualityGateOptions {
  /**
   * Default `false`: strictly preserve raw white-box Monte Carlo posterior probabilities without mutating initial meters.
   * Set `true` only when the user explicitly opts into balanced sandbox preview mode.
   */
  autoRebalance?: boolean;
}

export interface ScenarioQualityGateResult {
  passed: boolean;
  autoRebalanced: boolean;
  skewWarning: boolean;
  rebalanceSummary?: string;
  scenario: WorldScenario;
  checks: QualityGateCheck[];
  rawDistribution: EndingDistributionRow[];
  previewDistribution: EndingDistributionRow[];
}

function toSortedDistribution(
  endings: Array<{ endingId: string; badge: string; title: string; pct: number }>
): EndingDistributionRow[] {
  return [...endings]
    .sort((a, b) => b.pct - a.pct)
    .map((e) => ({ endingId: e.endingId, badge: e.badge, title: e.title, pct: e.pct }));
}

/**
 * Transparent White-Box Monte Carlo Quality Gate for scenarios.
 * - Verifies schema + zero-eval AST validity, horizon, and explicit stakeholder relationships.
 * - Preserves raw posterior probabilities by default (`autoRebalance = false`) and raises `skewWarning` if one outcome > 82%.
 * - Only adjusts initial meters when `autoRebalance: true` is explicitly requested, recording both `rawDistribution` and `previewDistribution`.
 */
export function runScenarioQualityGate(
  rawScenario: WorldScenario,
  options: ScenarioQualityGateOptions = {}
): ScenarioQualityGateResult {
  const allowRebalance = options.autoRebalance === true;
  const working = structuredClone(rawScenario);
  const checks: QualityGateCheck[] = [];

  const v0 = validateScenario(working);
  checks.push({
    id: 'schema_ast',
    label: '协议结构与公式 AST 安全校验',
    passed: v0.ok,
    detail: v0.ok ? '零 eval 表达式编译通过，全部引用关系完整。' : v0.issues[0]?.message ?? '校验失败',
  });

  if (!v0.ok) {
    return {
      passed: false,
      autoRebalanced: false,
      skewWarning: false,
      scenario: working,
      checks,
      rawDistribution: [],
      previewDistribution: [],
    };
  }

  const rawBatch = runMonteCarloBatch(working, { runs: 40, maxDays: 240 });
  const rawDistribution = toSortedDistribution(rawBatch.endings);
  const rawMaxPct = Math.max(0, ...rawBatch.endings.map((e) => e.pct));
  const rawNonZeroEndings = rawBatch.endings.filter((e) => e.count > 0).length;
  const skewWarning = rawMaxPct > 82 || rawNonZeroEndings < 2;

  let finalBatch = rawBatch;
  let autoRebalanced = false;
  let rebalanceSummary: string | undefined;

  if (allowRebalance && rawMaxPct > 82 && working.meters.length >= 2) {
    const dominantEnding = [...rawBatch.endings].sort((a, b) => b.pct - a.pct)[0];
    const domDef = working.endings.find((e) => e.id === dominantEnding.endingId);
    if (domDef) {
      for (const m of working.meters) {
        if (domDef.conditionExpr.includes(m.id)) {
          m.initial = Math.max(m.min + 6, m.initial - 10);
        } else {
          m.initial = Math.min(m.max - 20, m.initial + 8);
        }
      }
      if (validateScenario(working).ok) {
        finalBatch = runMonteCarloBatch(working, { runs: 40, maxDays: 240 });
        const afterMax = Math.max(0, ...finalBatch.endings.map((e) => e.pct));
        autoRebalanced = true;
        rebalanceSummary = `已开启均衡预览（原始最高 ${rawMaxPct}% → 均衡后 ${afterMax}%）`;
      }
    }
  }

  const nonZeroEndings = finalBatch.endings.filter((e) => e.count > 0).length;
  const maxAfter = Math.max(0, ...finalBatch.endings.map((e) => e.pct));
  checks.push({
    id: 'diversity',
    label: '40 组白盒蒙特卡洛分叉检验',
    passed: allowRebalance ? nonZeroEndings >= 2 && maxAfter <= 88 : nonZeroEndings >= 2,
    detail: autoRebalanced
      ? `${rebalanceSummary}，自然演化出 ${nonZeroEndings}/${working.endings.length} 条终局。`
      : skewWarning
        ? `自然演化出 ${nonZeroEndings}/${working.endings.length} 条终局（最高占比 ${maxAfter}%，存在显著单边倾向，已原样保留未人为篡改）。`
        : `自然演化出 ${nonZeroEndings}/${working.endings.length} 条终局（最高占比 ${maxAfter}%，分布均衡）。`,
  });

  const avgDay = finalBatch.avgEndDay;
  const stepDays = working.meta.meterStepDays ?? 7;
  const minHorizon = stepDays <= 2 ? 2 : stepDays <= 4 ? 5 : 10;
  checks.push({
    id: 'horizon',
    label: '推演周期合理性检验',
    passed: avgDay >= minHorizon && avgDay <= 220,
    detail: `平均收束周期 Day ${avgDay}（时间步长 ${stepDays} 天，无瞬间秒崩或死循环停滞）。`,
  });

  const relCount = working.relationships?.length ?? 0;
  checks.push({
    id: 'relations',
    label: '显式人物/机构关系网检验',
    passed: relCount >= 2,
    detail: `已内置 ${relCount} 条有向利益牵扯与条件倒戈红线。`,
  });

  return {
    passed: checks.every((c) => c.passed),
    autoRebalanced,
    skewWarning,
    rebalanceSummary,
    scenario: working,
    checks,
    rawDistribution,
    previewDistribution: toSortedDistribution(finalBatch.endings),
  };
}

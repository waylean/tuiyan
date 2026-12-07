import { describe, it, expect } from 'vitest';
import {
  autoCalibrateScenario,
  evaluateRealityCalibration,
  generateStressTestMarkdownReport,
  runCounterfactualDiff,
  runSensitivityTornado,
} from '../analytics';
import { WorldLineEngine } from '../engine';
import { NVIDIA_11_DAYS_SCENARIO } from './test-scenarios';
import { validateScenario } from '../schema';

describe('GenesisBox Phase 1 Decision Analytics & Dynamic Relationships', () => {
  it('triggers dynamic stakeholder relationship flips when red-line expressions are crossed', () => {
    const engine = new WorldLineEngine(NVIDIA_11_DAYS_SCENARIO, 20261112);
    expect(engine.relationships.length).toBe(6);
    expect(engine.relationships.every((r) => !r.flipped)).toBe(true);

    // Inject Senate subpoena to push regulatory_grip over congress_vs_shorts / pensions_vs_board red-lines
    const subpoenaCard = NVIDIA_11_DAYS_SCENARIO.fateDeck.find((c) => c.id === 'senate_subpoena')!;
    engine.injectFateCard(subpoenaCard);
    engine.stepDays(90);

    const flipped = engine.relationships.filter((r) => r.flipped);
    expect(flipped.length).toBeGreaterThanOrEqual(1);
    expect(flipped[0].flippedDay).toBeGreaterThan(0);
    expect(engine.events.some((e) => e.title.startsWith('关系倒戈：'))).toBe(true);
  });

  it('computes paired A/B Counterfactual Diff with financially coherent delta direction', () => {
    const subpoenaCard = NVIDIA_11_DAYS_SCENARIO.fateDeck.find((c) => c.id === 'senate_subpoena')!;
    const diff = runCounterfactualDiff(NVIDIA_11_DAYS_SCENARIO, subpoenaCard, {
      runs: 80,
      injectDay: 12,
    });

    expect(diff.runs).toBe(80);
    expect(diff.endings.length).toBe(4);
    expect(diff.relationDiffs.length).toBe(6);

    // Injecting Senate subpoena (+24 regulatory_grip, +14 market_panic) must decrease founder lightning_return probability
    const returnRow = diff.endings.find((e) => e.endingId === 'lightning_return')!;
    expect(returnRow.deltaPct).toBeLessThan(0);
  });

  it('ranks leverage factors in a Sensitivity Tornado chart sorted by absolute swing', () => {
    const tornado = runSensitivityTornado(NVIDIA_11_DAYS_SCENARIO, 'governance_overhaul', {
      runsPerFactor: 30,
    });

    expect(tornado.factors.length).toBe(
      NVIDIA_11_DAYS_SCENARIO.factions.length + NVIDIA_11_DAYS_SCENARIO.meters.length
    );
    expect(tornado.factors[0].absSwing).toBeGreaterThan(0);
    for (let i = 1; i < tornado.factors.length; i++) {
      expect(tornado.factors[i - 1].absSwing).toBeGreaterThanOrEqual(tornado.factors[i].absSwing);
    }
  });

  it('evaluates historical reality fit and improves MAE via bounded auto-calibration', () => {
    const baselineCal = evaluateRealityCalibration(NVIDIA_11_DAYS_SCENARIO, { runs: 20 });
    expect(baselineCal.milestonesEvaluated).toBe(6);
    expect(baselineCal.fitScore).toBeGreaterThan(40);
    expect(baselineCal.perMeter.length).toBe(4);

    const auto = autoCalibrateScenario(NVIDIA_11_DAYS_SCENARIO, { evalRuns: 16 });
    expect(validateScenario(auto.calibratedScenario).ok).toBe(true);
    expect(auto.afterReport.overallMae).toBeLessThanOrEqual(auto.beforeReport.overallMae);
    expect(auto.afterReport.fitScore).toBeGreaterThanOrEqual(auto.beforeReport.fitScore);
  });

  it('generates a complete standalone Markdown stress-test brief', () => {
    const subpoenaCard = NVIDIA_11_DAYS_SCENARIO.fateDeck.find((c) => c.id === 'senate_subpoena')!;
    const cal = evaluateRealityCalibration(NVIDIA_11_DAYS_SCENARIO, { runs: 12 });
    const diff = runCounterfactualDiff(NVIDIA_11_DAYS_SCENARIO, subpoenaCard, { runs: 30, injectDay: 12 });
    const tornado = runSensitivityTornado(NVIDIA_11_DAYS_SCENARIO, 'governance_overhaul', { runsPerFactor: 20 });

    const md = generateStressTestMarkdownReport({
      scenario: NVIDIA_11_DAYS_SCENARIO,
      calibration: cal,
      diff,
      tornado,
    });

    expect(md).toContain('# Tuiyan 推衍 · 反事实压力测试简报');
    expect(md).toContain('现实历史拟合度校验');
    expect(md).toContain('A/B 反事实冲击对比');
    expect(md).toContain('关键人物/机构关系倒戈概率变化');
    expect(md).toContain('变量敏感度龙卷风排行');
  });
});

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect } from 'vitest';
import { DEFAULT_LLM_CONFIG } from '../../ai/llm-client';
import { translateCustomRuleToCard } from '../ai-director';
import { WorldLineEngine } from '../engine';
import { ALL_EXTERNAL_SCENARIOS, NVIDIA_11_DAYS_SCENARIO } from './test-scenarios';
import { runScenarioQualityGate } from '../quality-gate';
import { validateScenario } from '../schema';

describe('GenesisBox v2 Seed-Driven Causal World-Line Engine', () => {
  it('validates all external JSON scenarios and verifies each passes quality gate without silent rebalancing', () => {
    expect(ALL_EXTERNAL_SCENARIOS.length).toBe(5);
    for (const s of ALL_EXTERNAL_SCENARIOS) {
      const res = validateScenario(s);
      if (!res.ok) {
        throw new Error(`Scenario ${s.meta.id} failed validation: ${JSON.stringify(res.issues)}`);
      }
      expect(res.ok).toBe(true);
      const gate = runScenarioQualityGate(s, { autoRebalance: false });
      expect(gate.autoRebalanced).toBe(false);
      expect(gate.checks.find((c) => c.id === 'relations')?.passed).toBe(true);
      expect(gate.checks.find((c) => c.id === 'schema_ast')?.passed).toBe(true);
      expect(gate.checks.find((c) => c.id === 'horizon')?.passed).toBe(true);
    }
    expect(NVIDIA_11_DAYS_SCENARIO.realityTimeline?.length).toBeGreaterThanOrEqual(6);
    expect(NVIDIA_11_DAYS_SCENARIO.buildGuide?.length).toBe(6);
  });

  it('aligns Nvidia simulation calendar day-for-day with real Nov 12 - Dec 10, 2026 milestones', () => {
    const engine = new WorldLineEngine(NVIDIA_11_DAYS_SCENARIO, 20261112);
    expect(engine.formatDate(1)).toBe('2026年11月12日');
    expect(engine.formatDate(12)).toBe('2026年11月23日');
    expect(engine.formatDate(22)).toBe('2026年12月3日');
    expect(engine.formatDate(29)).toBe('2026年12月10日');
  });

  it('reproduces identical history for the same Seed and diverges Nvidia crisis into >= 3 endings naturally', () => {
    const e1 = new WorldLineEngine(NVIDIA_11_DAYS_SCENARIO, 20261112);
    const e2 = new WorldLineEngine(NVIDIA_11_DAYS_SCENARIO, 20261112);
    e1.stepDays(260);
    e2.stepDays(260);
    expect(e1.ending?.id).toBe(e2.ending?.id);
    expect(e1.day).toBe(e2.day);
    expect(e1.seedTraits).toEqual(e2.seedTraits);

    const observed = new Set<string>();
    for (let i = 0; i < 36; i++) {
      const eng = new WorldLineEngine(NVIDIA_11_DAYS_SCENARIO, 20261112 + i * 3571);
      eng.stepDays(280);
      if (eng.ending) observed.add(eng.ending.id);
    }
    expect(observed.size).toBeGreaterThanOrEqual(3);
  });

  it('translates freeform Chinese financial What-If butterfly rules locally into valid executable effects', async () => {
    const res = await translateCustomRuleToCard(
      '如果华尔街空头和监管突然升级听证传票，同时董事会表决筹码转交给返聘派',
      NVIDIA_11_DAYS_SCENARIO,
      DEFAULT_LLM_CONFIG
    );
    expect(res.source).toBe('local');
    expect(res.card.isCustom).toBe(true);
    expect(res.card.butterflyPreview.length).toBeGreaterThan(8);
    expect(res.card.effects.transferRelicId).toBe('board_seat_vote');
  });

  it('reaches endings cleanly across all built-in worlds with pure seed emergence', () => {
    for (const s of ALL_EXTERNAL_SCENARIOS) {
      const engine = new WorldLineEngine(s, s.meta.seed + 13);
      engine.stepDays(300);
      expect(engine.ending).not.toBeNull();
    }
  });

  it('steps declarative stock-flow ledgers deterministically, records hand-checkable day traces, and triggers threshold events', () => {
    const svb = ALL_EXTERNAL_SCENARIOS.find((s) => s.meta.id === 'svb_48h_run')!;
    expect(svb.ledger?.stocks.length).toBeGreaterThanOrEqual(3);

    const e1 = new WorldLineEngine(svb, 20230308);
    const e2 = new WorldLineEngine(svb, 20230308);
    e1.stepDays(6);
    e2.stepDays(6);

    const snap1 = e1.getSnapshot();
    const snap2 = e2.getSnapshot();
    expect(snap1.ledger).toBeDefined();
    expect(snap1.ledger).toEqual(snap2.ledger);
    expect(snap1.ledger!.lastDayTrace.length).toBe(svb.ledger!.stocks.length);
    for (const tr of snap1.ledger!.lastDayTrace) {
      expect(Math.round((tr.before + tr.delta) * 100) / 100).toBe(tr.after);
    }

    // Also test direct stockDelta injection via FateCard counterfactual
    const beforeCash = snap1.ledger!.stocks.find((s) => s.id === 'cash_reserves')!.value;
    e1.injectFateCard({
      id: 'fed_btfp_test',
      title: '央行应急注资测试',
      tag: '反事实',
      description: '向账本注入 300 亿美元流动性',
      butterflyPreview: '即时可用现金 +300 亿美元',
      effects: { stockDelta: { cash_reserves: 300 } },
    });
    const afterCash = e1.getSnapshot().ledger!.stocks.find((s) => s.id === 'cash_reserves')!.value;
    expect(afterCash).toBeCloseTo(beforeCash + 300, 1);
  });

  it('validates and runs all 4 viral English scenarios with zero CJK leaks and intact ledgers', () => {
    const enIds = ['ai_capex_bubble_en', 'fed_rate_cut_en', 'openai_5_days_en', 'svb_48h_run_en'];
    for (const id of enIds) {
      const filePath = resolve(process.cwd(), 'public/scenarios', `${id}.worldline.json`);
      const scenario = JSON.parse(readFileSync(filePath, 'utf-8'));
      const checked = validateScenario(scenario);
      expect(checked.ok, `Schema invalid for ${id}: ${!checked.ok ? JSON.stringify(checked.issues) : ''}`).toBe(true);

      const engine = new WorldLineEngine(scenario, 202601);
      engine.stepDays(28);
      const snap = engine.getSnapshot();
      expect(snap.ledger, `Missing ledger in ${id}`).toBeDefined();
      expect(snap.ledger!.stocks.length).toBeGreaterThanOrEqual(3);
      expect(snap.ledger!.lastDayTrace.length).toBeGreaterThan(0);

      // Ensure zero CJK characters leak into English runtime dates, seed traits, or events
      expect(/[\u4e00-\u9fff]/.test(snap.dateLabel)).toBe(false);
      for (const trait of snap.seedTraits) {
        expect(/[\u4e00-\u9fff]/.test(trait), `CJK leaked in seedTrait (${id}): ${trait}`).toBe(false);
      }
      for (const ev of engine.events) {
        expect(/[\u4e00-\u9fff]/.test(ev.title), `CJK leaked in event title (${id}): ${ev.title}`).toBe(false);
        expect(/[\u4e00-\u9fff]/.test(ev.summary), `CJK leaked in event summary (${id}): ${ev.summary}`).toBe(false);
      }
    }
  });
});

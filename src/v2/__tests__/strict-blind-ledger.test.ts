import { describe, it, expect } from 'vitest';
import {
  PHYSICAL_BLIND_CASES,
  runPhysicalBlindCase,
  runPhysicalBlindSuite,
} from '../strict-blind-ledger';

describe('GenesisBox Strict Physical-Ledger Historical Blind Benchmark', () => {
  it('contains only the 3 historical blind-cutoff cases (zero hardcoded everyday scenarios)', () => {
    expect(PHYSICAL_BLIND_CASES.length).toBe(3);
    expect(PHYSICAL_BLIND_CASES.every((c) => c.category === 'historical_blind')).toBe(true);
  });

  it('beats uniform guessing across all 3 historical physical blind cases without fake 100% overconfidence', () => {
    const suite = runPhysicalBlindSuite(500);
    expect(suite.totalCases).toBe(3);
    expect(suite.top1Hits).toBe(3);
    expect(suite.avgBrierSkillScore).toBeGreaterThan(0.25);

    const historical = suite.cases.filter((c) => c.def.category === 'historical_blind');
    for (const c of historical) {
      expect(c.brierScore).toBeLessThan(c.uniformBaselineBrier);
      expect(c.actualPredictedPct).toBeGreaterThan(45);
      expect(c.actualPredictedPct).toBeLessThan(92);
      expect(c.physicalVerdictSummary.length).toBeGreaterThan(10);
    }
  });

  it('demonstrates clear physical counterfactual causality on the Bank 48h Run ledger', () => {
    const svb = PHYSICAL_BLIND_CASES.find((c) => c.id === 'svb_cashflow_ledger')!;
    const base = runPhysicalBlindCase(svb, { runs: 500 });
    const withEarlyFed = runPhysicalBlindCase(svb, {
      runs: 500,
      activeLeverIds: ['early_fed_btfp'],
    });

    const baseFail = base.outcomes.find((o) => o.id === 'cash_breach_takeover')!.pct;
    const fedFail = withEarlyFed.outcomes.find((o) => o.id === 'cash_breach_takeover')!.pct;

    expect(baseFail).toBeGreaterThan(70);
    expect(fedFail).toBeLessThan(15);
    expect(baseFail - fedFail).toBeGreaterThan(60);
  });

  it('demonstrates clear counterfactual shifts on OpenAI and Nvidia physical ledgers', () => {
    const openai = PHYSICAL_BLIND_CASES.find((c) => c.id === 'openai_talent_ledger')!;
    const oaBase = runPhysicalBlindCase(openai, { runs: 500 });
    const oaEvidence = runPhysicalBlindCase(openai, {
      runs: 500,
      activeLeverIds: ['board_public_evidence'],
    });
    expect(
      oaEvidence.outcomes.find((o) => o.id === 'founder_reinstated')!.pct
    ).toBeLessThan(
      oaBase.outcomes.find((o) => o.id === 'founder_reinstated')!.pct - 25
    );

    const nv = PHYSICAL_BLIND_CASES.find((c) => c.id === 'nvidia_keyman_ledger')!;
    const nvBase = runPhysicalBlindCase(nv, { runs: 500 });
    const nvSmoke = runPhysicalBlindCase(nv, {
      runs: 500,
      activeLeverIds: ['export_smoking_gun'],
    });
    expect(
      nvSmoke.outcomes.find((o) => o.id === 'board_reinstates_ceo')!.pct
    ).toBeLessThan(
      nvBase.outcomes.find((o) => o.id === 'board_reinstates_ceo')!.pct - 30
    );
  });

  it('executes arbitrary custom DeclarativeLedgerSpec cases through the generic AST runner with zero hardcoded case IDs', () => {
    const customCase = {
      ...PHYSICAL_BLIND_CASES[0],
      id: 'brand_new_custom_box_office_ledger',
      actualOutcomeId: 'hit_breakout',
      counterfactualLevers: [
        {
          id: 'imax_boost',
          label: 'IMAX 加排',
          description: '排片率 +20%',
          activeByDefault: false,
          constantDeltas: { screen_pct: 20 },
        },
      ],
      outcomeMeta: [
        { id: 'hit_breakout', label: '票房破20亿', plainExplain: '爆款', color: '#22c55e' },
        { id: 'underperform', label: '不及预期', plainExplain: '平庸', color: '#ff3b30' },
      ],
      ledgerSpec: {
        constants: { screen_pct: 28, avg_yield: 0.55 },
        randomDraws: [{ id: 'wom_mult', dist: 'uniform' as const, min: 0.85, max: 1.15 }],
        equations: [{ id: 'proj_box_office', expr: 'screen_pct * avg_yield * wom_mult' }],
        outcomeRules: [
          { outcomeId: 'hit_breakout', conditionExpr: 'proj_box_office >= 20' },
          { outcomeId: 'underperform' },
        ],
        summaryVarId: 'proj_box_office',
        formatSummary: (v: number) => `预计票房 ${Math.round(v * 10) / 10} 亿元`,
      },
    };

    const base = runPhysicalBlindCase(customCase, { runs: 200 });
    const boosted = runPhysicalBlindCase(customCase, { runs: 200, activeLeverIds: ['imax_boost'] });
    expect(base.executedEquations.length).toBe(1);
    expect(base.outcomes.find((o) => o.id === 'hit_breakout')!.pct).toBeLessThan(20);
    expect(boosted.outcomes.find((o) => o.id === 'hit_breakout')!.pct).toBeGreaterThan(85);
  });
});

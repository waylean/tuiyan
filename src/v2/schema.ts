import { z } from 'zod';
import { compileExpression, ExprSyntaxError, type CompiledExpr } from '../schema/expr-engine';
import type { WorldScenario } from './types';

const idRegex = /^[a-z][a-z0-9_]{0,39}$/;
const hexRegex = /^#[0-9a-fA-F]{6}$/;

const IdZ = z.string().regex(idRegex, 'ID must be lowercase snake_case');
const ColorZ = z.string().regex(hexRegex, 'Color must be #RRGGBB');

export const RuleEffectZ = z.object({
  meterDelta: z.record(IdZ, z.number().min(-100).max(100)).optional(),
  meterWeeklyDelta: z.record(IdZ, z.number().min(-20).max(20)).optional(),
  stockDelta: z.record(IdZ, z.number().min(-100000).max(100000)).optional(),
  factionPowerDelta: z.record(IdZ, z.number().min(-60).max(60)).optional(),
  shadowDeltaAll: z.number().min(-60).max(60).optional(),
  orderDeltaAll: z.number().min(-60).max(60).optional(),
  panicDeltaAll: z.number().min(-60).max(60).optional(),
  targetNodeId: IdZ.optional(),
  transferRelicId: IdZ.optional(),
  transferToFactionId: IdZ.optional(),
  transferHolderName: z.string().max(48).optional(),
  spawnNews: z.string().max(220).optional(),
});

export const FateCardZ = z.object({
  id: IdZ,
  title: z.string().min(1).max(68),
  tag: z.string().min(1).max(28),
  description: z.string().min(1).max(240),
  butterflyPreview: z.string().min(1).max(220),
  durationWeeks: z.number().int().min(0).max(60).optional(),
  effects: RuleEffectZ,
  conditionExpr: z.string().max(200).optional(),
  isCustom: z.boolean().optional(),
});

export const WorldScenarioSchema = z.object({
  schemaVersion: z.literal('2.0').default('2.0'),
  meta: z.object({
    id: IdZ,
    name: z.string().min(1).max(88),
    subtitle: z.string().min(1).max(220),
    eraLabel: z.string().min(1).max(56),
    startYear: z.number().int().min(1).max(9999).default(2026),
    startMonth: z.number().int().min(1).max(12).default(11),
    startDay: z.number().int().min(1).max(31).optional(),
    meterStepDays: z.number().int().min(1).max(14).optional(),
    stageType: z.enum(['metro', 'geo', 'cosmic']).default('metro'),
    themeAccent: ColorZ.default('#38bdf8'),
    surfaceLabel: z.string().min(1).max(48).default('主态势视图'),
    shadowLabel: z.string().min(1).max(48).default('风险热力视图'),
    introRevealLines: z.tuple([z.string().min(1), z.string().min(1), z.string().min(1)]),
    hookHeadline: z.string().min(1).max(140).optional(),
    quickFacts: z
      .array(
        z.object({
          tag: z.string().min(1).max(32),
          title: z.string().min(1).max(48),
          detail: z.string().min(1).max(140),
          highlight: z.boolean().optional(),
        })
      )
      .min(2)
      .max(4)
      .optional(),
    evidenceSources: z
      .array(
        z.object({
          id: z.string().min(1).max(60),
          title: z.string().min(1).max(160),
          source: z.string().min(1).max(60),
          publishedAt: z.string().min(1).max(32),
          url: z.string().max(400).optional(),
          stance: z.enum(['stabilize', 'pressure', 'neutral']),
          snippet: z.string().max(240).optional(),
        })
      )
      .max(16)
      .optional(),
    narratorStyle: z.string().min(1).max(220),
    seed: z.number().int().default(20261112),
  }),
  visual: z
    .object({
      terrainPreset: z.enum(['strategic_grid', 'coastal_metro', 'walled_realm', 'archipelago', 'orbital_sector']).default('strategic_grid'),
      surfaceSwarm: z.enum(['traffic', 'citizens', 'ships', 'fleets']).default('traffic'),
      shadowSwarm: z.enum(['prowlers', 'horde', 'probes', 'miasma']).default('prowlers'),
      clashFx: z.enum(['slash_beam', 'bio_bloom', 'orbital_strike']).default('slash_beam'),
      corruptFx: z.enum(['window_corrupt', 'ash_burst', 'siren_lockdown', 'tide_surge']).default('window_corrupt'),
      shadowHeatColor: ColorZ.default('#f43f5e'),
    })
    .optional(),
  balance: z.object({
    leftLabel: z.string().min(1).max(48),
    rightLabel: z.string().min(1).max(48),
    leftColor: ColorZ,
    rightColor: ColorZ,
    ratioExpr: z.string().min(1).max(240),
  }),
  factions: z
    .array(
      z.object({
        id: IdZ,
        name: z.string().min(1).max(56),
        shortName: z.string().min(1).max(24),
        color: ColorZ,
        isHidden: z.boolean().default(false),
        description: z.string().min(1).max(240),
        initialPower: z.number().min(0).max(100),
        aggressiveness: z.number().min(0).max(1).default(0.5),
      })
    )
    .min(2)
    .max(6),
  nodes: z
    .array(
      z.object({
        id: IdZ,
        name: z.string().min(1).max(44),
        kind: z.enum(['hq', 'hub', 'residential', 'industrial', 'secret', 'military']),
        landmark: z
          .enum([
            'megatower',
            'skyline',
            'housing',
            'port',
            'police_hq',
            'secret_lab',
            'citadel',
            'antenna_array',
            'orbital_station',
          ])
          .optional(),
        x: z.number().min(0.05).max(0.95),
        y: z.number().min(0.08).max(0.92),
        populationK: z.number().min(1).max(5000).default(120),
        initialFactionId: IdZ,
        initialOrder: z.number().min(0).max(100),
        initialShadow: z.number().min(0).max(100),
        initialPanic: z.number().min(0).max(100),
        roleLabel: z.string().min(1).max(48).optional(),
        description: z.string().min(1).max(220).optional(),
      })
    )
    .min(6)
    .max(20),
  edges: z
    .array(
      z.object({
        from: IdZ,
        to: IdZ,
        kind: z.enum(['highway', 'transit', 'sea', 'comms']).default('highway'),
      })
    )
    .min(5),
  relics: z
    .array(
      z.object({
        id: IdZ,
        name: z.string().min(1).max(52),
        shortCode: z.string().min(1).max(12),
        color: ColorZ,
        description: z.string().min(1).max(220),
        initialFactionId: IdZ,
        initialHolderName: z.string().min(1).max(36),
        initialNodeId: IdZ,
        powerBonus: z.number().min(1).max(50).default(15),
        sideEffectMeterId: IdZ.optional(),
        sideEffectPerWeek: z.number().min(-10).max(10).optional(),
      })
    )
    .max(6)
    .default([]),
  meters: z
    .array(
      z.object({
        id: IdZ,
        name: z.string().min(1).max(48),
        icon: z
          .enum(['eye', 'building', 'skull', 'crown', 'biohazard', 'shield', 'flame', 'zap', 'radio', 'rocket'])
          .optional(),
        description: z.string().min(1).max(220),
        color: ColorZ,
        initial: z.number().min(0).max(100),
        min: z.number().default(0),
        max: z.number().default(100),
        unit: z.string().max(8).optional(),
        perWeekExpr: z.string().min(1).max(260),
        warningThreshold: z.number().min(0).max(100).optional(),
      })
    )
    .min(2)
    .max(5),
  fateDeck: z.array(FateCardZ).min(3).max(20),
  newsTemplates: z
    .array(
      z.object({
        id: IdZ,
        conditionExpr: z.string().min(1).max(220),
        headline: z.string().min(1).max(200),
        once: z.boolean().default(true),
      })
    )
    .default([]),
  endings: z
    .array(
      z.object({
        id: IdZ,
        title: z.string().min(1).max(72),
        tone: z.enum(['utopia', 'dystopia', 'cataclysm', 'twist']),
        badge: z.string().min(1).max(28),
        conditionExpr: z.string().min(1).max(240),
        epilogue: z.string().min(1).max(320),
      })
    )
    .min(2)
    .max(6),
  realityTimeline: z
    .array(
      z.object({
        day: z.number().int().min(1).max(365),
        dateLabel: z.string().min(1).max(40),
        title: z.string().min(1).max(88),
        summary: z.string().min(1).max(300),
        status: z.enum(['occurred', 'upcoming']).default('occurred'),
        sourceNote: z.string().max(100).optional(),
        realityMetrics: z.record(IdZ, z.number().min(0).max(100)).optional(),
      })
    )
    .optional(),
  relationships: z
    .array(
      z.object({
        id: IdZ,
        fromActor: z.string().min(1).max(48),
        fromFactionId: IdZ,
        toActor: z.string().min(1).max(48),
        toFactionId: IdZ,
        kind: z.enum(['ally', 'rival', 'leverage', 'dependent', 'swing']),
        label: z.string().min(1).max(48),
        description: z.string().min(1).max(240),
        flipConditionExpr: z.string().max(240).optional(),
        flippedKind: z.enum(['ally', 'rival', 'leverage', 'dependent', 'swing']).optional(),
        flippedLabel: z.string().max(48).optional(),
        flipHeadline: z.string().max(200).optional(),
        flipEffects: RuleEffectZ.optional(),
      })
    )
    .optional(),
  nodeKindLabels: z
    .record(
      z.enum(['hq', 'hub', 'residential', 'industrial', 'secret', 'military']),
      z.object({
        label: z.string().min(1).max(48),
        tip: z.string().min(1).max(220),
      })
    )
    .optional(),
  ledger: z
    .object({
      title: z.string().min(1).max(88),
      summary: z.string().min(1).max(260),
      stocks: z
        .array(
          z.object({
            id: IdZ,
            name: z.string().min(1).max(48),
            unit: z.string().min(1).max(18),
            initial: z.number(),
            min: z.number().optional(),
            max: z.number().optional(),
            dailyDeltaExpr: z.string().min(1).max(260),
            formulaNote: z.string().min(1).max(220),
            threshold: z.number().optional(),
            thresholdDirection: z.enum(['below', 'above']).optional(),
            color: ColorZ.optional(),
          })
        )
        .min(1)
        .max(8),
      derived: z
        .array(
          z.object({
            id: IdZ,
            name: z.string().min(1).max(48),
            unit: z.string().min(1).max(18),
            expr: z.string().min(1).max(260),
            formulaNote: z.string().min(1).max(220),
          })
        )
        .max(6)
        .optional(),
      triggers: z
        .array(
          z.object({
            id: IdZ,
            label: z.string().min(1).max(56),
            conditionExpr: z.string().min(1).max(260),
            once: z.boolean().default(true),
            headline: z.string().min(1).max(220),
            effects: z.object({
              meterDelta: z.record(IdZ, z.number().min(-100).max(100)).optional(),
              stockDelta: z.record(IdZ, z.number().min(-100000).max(100000)).optional(),
              factionPowerDelta: z.record(IdZ, z.number().min(-60).max(60)).optional(),
            }),
          })
        )
        .max(8)
        .optional(),
    })
    .optional(),
  buildGuide: z
    .array(
      z.object({
        stepNumber: z.number().int().min(1).max(10),
        title: z.string().min(1).max(48),
        concept: z.string().min(1).max(120),
        whyItMatters: z.string().min(1).max(240),
        realWorldMapping: z.string().min(1).max(260),
        configKey: z.enum(['meta', 'factions', 'nodes', 'relics', 'meters', 'endings']),
      })
    )
    .optional(),
});

export interface CompiledScenario {
  scenario: WorldScenario;
  balanceExpr: CompiledExpr;
  meterExprs: Map<string, CompiledExpr>;
  endingExprs: Map<string, CompiledExpr>;
  newsExprs: Map<string, CompiledExpr>;
  cardExprs: Map<string, CompiledExpr>;
  relationFlipExprs: Map<string, CompiledExpr>;
  ledgerStockExprs: Map<string, CompiledExpr>;
  ledgerDerivedExprs: Map<string, CompiledExpr>;
  ledgerTriggerExprs: Map<string, CompiledExpr>;
}

export interface ScenarioValidationIssue {
  path: string;
  message: string;
}

export type ScenarioValidationResult =
  | { ok: true; data: CompiledScenario }
  | { ok: false; issues: ScenarioValidationIssue[] };

export const BASE_V2_VARS = [
  'day',
  'week',
  'avg_order',
  'avg_shadow',
  'avg_panic',
  'active_rules',
  'relic_transfers',
  'seed_noise',
] as const;

export function validateScenario(raw: unknown): ScenarioValidationResult {
  const parsed = WorldScenarioSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      issues: parsed.error.issues.map((i) => ({
        path: i.path.join('.') || 'root',
        message: i.message,
      })),
    };
  }

  const scenario = parsed.data as WorldScenario;
  const issues: ScenarioValidationIssue[] = [];

  const factionIds = new Set(scenario.factions.map((f) => f.id));
  const nodeIds = new Set(scenario.nodes.map((n) => n.id));
  const meterIds = new Set(scenario.meters.map((m) => m.id));
  const relicIds = new Set(scenario.relics.map((r) => r.id));

  scenario.nodes.forEach((n, idx) => {
    if (!factionIds.has(n.initialFactionId)) {
      issues.push({ path: `nodes[${idx}].initialFactionId`, message: `Unknown faction "${n.initialFactionId}"` });
    }
  });

  scenario.edges.forEach((e, idx) => {
    if (!nodeIds.has(e.from)) issues.push({ path: `edges[${idx}].from`, message: `Unknown node "${e.from}"` });
    if (!nodeIds.has(e.to)) issues.push({ path: `edges[${idx}].to`, message: `Unknown node "${e.to}"` });
  });

  scenario.relics.forEach((r, idx) => {
    if (!factionIds.has(r.initialFactionId)) {
      issues.push({ path: `relics[${idx}].initialFactionId`, message: `Unknown faction "${r.initialFactionId}"` });
    }
    if (!nodeIds.has(r.initialNodeId)) {
      issues.push({ path: `relics[${idx}].initialNodeId`, message: `Unknown node "${r.initialNodeId}"` });
    }
    if (r.sideEffectMeterId && !meterIds.has(r.sideEffectMeterId)) {
      issues.push({ path: `relics[${idx}].sideEffectMeterId`, message: `Unknown meter "${r.sideEffectMeterId}"` });
    }
  });

  const allowedVars = new Set<string>(BASE_V2_VARS);
  for (const m of meterIds) allowedVars.add(m);
  for (const f of factionIds) {
    allowedVars.add(`power_${f}`);
    allowedVars.add(`nodes_${f}`);
    allowedVars.add(`relics_${f}`);
  }
  for (const r of relicIds) {
    allowedVars.add(`relic_${r}_transfers`);
  }

  const stockIds = new Set<string>();
  const derivedIds = new Set<string>();
  if (scenario.ledger) {
    for (const st of scenario.ledger.stocks) {
      if (meterIds.has(st.id)) {
        issues.push({ path: `ledger.stocks.${st.id}`, message: `Stock ID "${st.id}" conflicts with meter ID` });
      }
      stockIds.add(st.id);
      allowedVars.add(st.id);
    }
    for (const d of scenario.ledger.derived ?? []) {
      derivedIds.add(d.id);
      allowedVars.add(d.id);
    }
  }

  const compileChecked = (src: string, path: string): CompiledExpr | null => {
    try {
      const c = compileExpression(src);
      for (const v of c.variables) {
        if (!allowedVars.has(v)) {
          issues.push({ path, message: `Unknown variable "${v}"` });
        }
      }
      return c;
    } catch (err) {
      issues.push({ path, message: err instanceof ExprSyntaxError ? err.message : String(err) });
      return null;
    }
  };

  const balanceExpr = compileChecked(scenario.balance.ratioExpr, 'balance.ratioExpr');
  const meterExprs = new Map<string, CompiledExpr>();
  scenario.meters.forEach((m, idx) => {
    const c = compileChecked(m.perWeekExpr, `meters[${idx}].perWeekExpr`);
    if (c) meterExprs.set(m.id, c);
  });

  const endingExprs = new Map<string, CompiledExpr>();
  scenario.endings.forEach((e, idx) => {
    const c = compileChecked(e.conditionExpr, `endings[${idx}].conditionExpr`);
    if (c) endingExprs.set(e.id, c);
  });

  const newsExprs = new Map<string, CompiledExpr>();
  scenario.newsTemplates.forEach((nt, idx) => {
    const c = compileChecked(nt.conditionExpr, `newsTemplates[${idx}].conditionExpr`);
    if (c) newsExprs.set(nt.id, c);
  });

  const cardExprs = new Map<string, CompiledExpr>();
  scenario.fateDeck.forEach((card, idx) => {
    if (card.conditionExpr) {
      const c = compileChecked(card.conditionExpr, `fateDeck[${idx}].conditionExpr`);
      if (c) cardExprs.set(card.id, c);
    }
  });

  const relationFlipExprs = new Map<string, CompiledExpr>();
  (scenario.relationships ?? []).forEach((rel, idx) => {
    if (!factionIds.has(rel.fromFactionId)) {
      issues.push({ path: `relationships[${idx}].fromFactionId`, message: `Unknown faction "${rel.fromFactionId}"` });
    }
    if (!factionIds.has(rel.toFactionId)) {
      issues.push({ path: `relationships[${idx}].toFactionId`, message: `Unknown faction "${rel.toFactionId}"` });
    }
    if (rel.flipConditionExpr) {
      const c = compileChecked(rel.flipConditionExpr, `relationships[${idx}].flipConditionExpr`);
      if (c) relationFlipExprs.set(rel.id, c);
    }
  });

  const ledgerStockExprs = new Map<string, CompiledExpr>();
  const ledgerDerivedExprs = new Map<string, CompiledExpr>();
  const ledgerTriggerExprs = new Map<string, CompiledExpr>();
  if (scenario.ledger) {
    scenario.ledger.stocks.forEach((st, idx) => {
      const c = compileChecked(st.dailyDeltaExpr, `ledger.stocks[${idx}].dailyDeltaExpr`);
      if (c) ledgerStockExprs.set(st.id, c);
    });
    (scenario.ledger.derived ?? []).forEach((d, idx) => {
      const c = compileChecked(d.expr, `ledger.derived[${idx}].expr`);
      if (c) ledgerDerivedExprs.set(d.id, c);
    });
    (scenario.ledger.triggers ?? []).forEach((tr, idx) => {
      const c = compileChecked(tr.conditionExpr, `ledger.triggers[${idx}].conditionExpr`);
      if (c) ledgerTriggerExprs.set(tr.id, c);
      for (const sid of Object.keys(tr.effects.stockDelta ?? {})) {
        if (!stockIds.has(sid)) {
          issues.push({ path: `ledger.triggers[${idx}].effects.stockDelta`, message: `Unknown stock "${sid}"` });
        }
      }
    });
  }
  void derivedIds;

  if (issues.length > 0 || !balanceExpr) {
    return { ok: false, issues };
  }

  return {
    ok: true,
    data: {
      scenario,
      balanceExpr,
      meterExprs,
      endingExprs,
      newsExprs,
      cardExprs,
      relationFlipExprs,
      ledgerStockExprs,
      ledgerDerivedExprs,
      ledgerTriggerExprs,
    },
  };
}

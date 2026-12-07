export type StageType = 'metro' | 'geo' | 'cosmic';
export type ViewLayer = 'surface' | 'shadow';
export type NodeKind = 'hq' | 'hub' | 'residential' | 'industrial' | 'secret' | 'military';
export type EndingTone = 'utopia' | 'dystopia' | 'cataclysm' | 'twist';
export type RelationKind = 'ally' | 'rival' | 'leverage' | 'dependent' | 'swing';

export type TerrainPreset = 'strategic_grid' | 'coastal_metro' | 'walled_realm' | 'archipelago' | 'orbital_sector';
export type SurfaceSwarmKind = 'traffic' | 'citizens' | 'ships' | 'fleets';
export type ShadowSwarmKind = 'prowlers' | 'horde' | 'probes' | 'miasma';
export type ClashFxKind = 'slash_beam' | 'bio_bloom' | 'orbital_strike';
export type CorruptFxKind = 'window_corrupt' | 'ash_burst' | 'siren_lockdown' | 'tide_surge';
export type LandmarkKind =
  | 'megatower'
  | 'skyline'
  | 'housing'
  | 'port'
  | 'police_hq'
  | 'secret_lab'
  | 'citadel'
  | 'antenna_array'
  | 'orbital_station';
export type MeterIconKind =
  | 'eye'
  | 'building'
  | 'skull'
  | 'crown'
  | 'biohazard'
  | 'shield'
  | 'flame'
  | 'zap'
  | 'radio'
  | 'rocket';

export interface VisualProfile {
  terrainPreset: TerrainPreset;
  surfaceSwarm: SurfaceSwarmKind;
  shadowSwarm: ShadowSwarmKind;
  clashFx: ClashFxKind;
  corruptFx: CorruptFxKind;
  shadowHeatColor: string;
}

export interface FactionDef {
  id: string;
  name: string;
  shortName: string;
  color: string;
  isHidden: boolean;
  description: string;
  initialPower: number; // 0..100
  aggressiveness: number; // 0..1
}

export interface NodeDef {
  id: string;
  name: string;
  kind: NodeKind;
  landmark?: LandmarkKind;
  x: number; // 0.08 .. 0.92 normalized
  y: number; // 0.12 .. 0.88 normalized
  populationK: number; // population in thousands
  initialFactionId: string;
  initialOrder: number; // 0..100 surface stability
  initialShadow: number; // 0..100 hidden infiltration / infection / threat
  initialPanic: number; // 0..100
  /** Optional Tier-1 per-node semantic role label (overrides kind dictionary) */
  roleLabel?: string;
  /** Optional Tier-1 per-node description shown in dossier */
  description?: string;
}

export interface NodeKindLabelDef {
  label: string;
  tip: string;
}

export interface EdgeDef {
  from: string;
  to: string;
  kind: 'highway' | 'transit' | 'sea' | 'comms';
}

export interface RelicDef {
  id: string;
  name: string;
  shortCode: string; // e.g. "表决", "期权", "空单"
  color: string;
  description: string;
  initialFactionId: string;
  initialHolderName: string;
  initialNodeId: string;
  powerBonus: number;
  sideEffectMeterId?: string;
  sideEffectPerWeek?: number;
}

export interface MeterDef {
  id: string;
  name: string;
  icon?: MeterIconKind;
  description: string;
  color: string;
  initial: number; // 0..100
  min: number;
  max: number;
  unit?: string;
  perWeekExpr: string;
  warningThreshold?: number;
}

export interface RuleEffect {
  meterDelta?: Record<string, number>;
  meterWeeklyDelta?: Record<string, number>;
  stockDelta?: Record<string, number>;
  factionPowerDelta?: Record<string, number>;
  shadowDeltaAll?: number;
  orderDeltaAll?: number;
  panicDeltaAll?: number;
  targetNodeId?: string;
  transferRelicId?: string;
  transferToFactionId?: string;
  transferHolderName?: string;
  spawnNews?: string;
}

export interface LedgerStockDef {
  id: string;
  name: string;
  unit: string;
  initial: number;
  min?: number;
  max?: number;
  /** Zero-eval AST expression producing the daily change (Δ) of this physical stock */
  dailyDeltaExpr: string;
  /** Plain-language explanation of the formula shown in Formula Inspector */
  formulaNote: string;
  /** Optional physical red-line threshold */
  threshold?: number;
  thresholdDirection?: 'below' | 'above';
  color?: string;
}

export interface LedgerDerivedDef {
  id: string;
  name: string;
  unit: string;
  /** Zero-eval AST expression computed from stocks, meters, and day */
  expr: string;
  formulaNote: string;
}

export interface LedgerThresholdTriggerDef {
  id: string;
  label: string;
  conditionExpr: string;
  once?: boolean;
  headline: string;
  effects: {
    meterDelta?: Record<string, number>;
    stockDelta?: Record<string, number>;
    factionPowerDelta?: Record<string, number>;
  };
}

export interface DeclarativeLedgerDef {
  title: string;
  summary: string;
  stocks: LedgerStockDef[];
  derived?: LedgerDerivedDef[];
  triggers?: LedgerThresholdTriggerDef[];
}

export interface LedgerStepTrace {
  day: number;
  stockId: string;
  stockName: string;
  unit: string;
  before: number;
  delta: number;
  after: number;
  expr: string;
}

export interface LedgerStockState {
  id: string;
  name: string;
  unit: string;
  value: number;
  initial: number;
  lastDelta: number;
  dailyDeltaExpr: string;
  formulaNote: string;
  threshold?: number;
  thresholdDirection?: 'below' | 'above';
  breached: boolean;
  color: string;
}

export interface LedgerDerivedState {
  id: string;
  name: string;
  unit: string;
  value: number;
  expr: string;
  formulaNote: string;
}

export interface LedgerSnapshot {
  title: string;
  summary: string;
  stocks: LedgerStockState[];
  derived: LedgerDerivedState[];
  triggeredIds: string[];
  lastDayTrace: LedgerStepTrace[];
}

export interface FateCardDef {
  id: string;
  title: string;
  tag: string;
  description: string;
  butterflyPreview: string; // plain-language preview of expected world-line shift
  durationWeeks?: number; // 0 or undefined = permanent / instant + persistent weekly delta
  effects: RuleEffect;
  conditionExpr?: string; // optional relevance condition for context-aware dealing
  isCustom?: boolean;
}

export interface EndingDef {
  id: string;
  title: string;
  tone: EndingTone;
  badge: string;
  conditionExpr: string;
  epilogue: string;
}

export interface NewsTemplate {
  id: string;
  conditionExpr: string;
  headline: string;
  once?: boolean;
}

export interface StakeholderRelationDef {
  id: string;
  fromActor: string;
  fromFactionId: string;
  toActor: string;
  toFactionId: string;
  kind: RelationKind;
  label: string;
  description: string;
  flipConditionExpr?: string;
  flippedKind?: RelationKind;
  flippedLabel?: string;
  flipHeadline?: string;
  flipEffects?: RuleEffect;
}

export interface RuntimeRelation extends StakeholderRelationDef {
  currentKind: RelationKind;
  currentLabel: string;
  flipped: boolean;
  flippedDay?: number;
}

export interface RealityMilestone {
  day: number; // simulation day matching the real-world date (Day 1 = startYear/startMonth/startDay)
  dateLabel: string;
  title: string;
  summary: string;
  status: 'occurred' | 'upcoming';
  sourceNote?: string;
  /** Optional real-world benchmark values for scenario meters on this date */
  realityMetrics?: Record<string, number>;
}

export interface BuildGuideStep {
  stepNumber: number;
  title: string;
  concept: string;
  whyItMatters: string;
  realWorldMapping: string;
  configKey: 'meta' | 'factions' | 'nodes' | 'relics' | 'meters' | 'endings';
}

export interface WorldScenario {
  schemaVersion: '2.0';
  meta: {
    id: string;
    name: string;
    subtitle: string;
    eraLabel: string;
    startYear: number;
    startMonth: number;
    startDay?: number;
    /** Optional cadence (in simulation days) for evaluating meter perWeekExpr & news/endings. Default: 7 (weekly); acute crises like 48h/5d use 1. */
    meterStepDays?: number;
    stageType: StageType;
    themeAccent: string;
    surfaceLabel: string; // e.g. "资本与供应链"
    shadowLabel: string; // e.g. "做空与风险热力"
    introRevealLines: [string, string, string];
    hookHeadline?: string;
    quickFacts?: Array<{
      tag: string;
      title: string;
      detail: string;
      highlight?: boolean;
    }>;
    evidenceSources?: Array<{
      id: string;
      title: string;
      source: string;
      publishedAt: string;
      url?: string;
      stance: 'stabilize' | 'pressure' | 'neutral';
      snippet?: string;
    }>;
    narratorStyle: string;
    seed: number;
  };
  visual?: VisualProfile;
  balance: {
    leftLabel: string;
    rightLabel: string;
    leftColor: string;
    rightColor: string;
    /** Expression returning 0..100 (0 = full left, 100 = full right) */
    ratioExpr: string;
  };
  factions: FactionDef[];
  nodes: NodeDef[];
  edges: EdgeDef[];
  relics: RelicDef[];
  meters: MeterDef[];
  fateDeck: FateCardDef[];
  newsTemplates: NewsTemplate[];
  endings: EndingDef[];
  relationships?: StakeholderRelationDef[];
  /** Optional Tier-2 scenario/domain dictionary overriding neutral NodeKind labels */
  nodeKindLabels?: Partial<Record<NodeKind, NodeKindLabelDef>>;
  ledger?: DeclarativeLedgerDef;
  realityTimeline?: RealityMilestone[];
  buildGuide?: BuildGuideStep[];
}

// --- Runtime State Types ---

export interface RuntimeNode extends NodeDef {
  order: number;
  shadow: number;
  panic: number;
  dominantFactionId: string;
  pulse: number; // 0..1 visual highlight decay
}

export interface RuntimeFaction extends FactionDef {
  power: number;
  controlledNodes: number;
}

export interface RuntimeRelic extends RelicDef {
  holderFactionId: string;
  holderName: string;
  nodeId: string;
  fromNodeId: string;
  targetNodeId: string;
  moveProgress: number; // 0..1 along edge
  status: 'active' | 'moving' | 'clashing';
  transfers: number;
}

export interface ActiveRule {
  id: string;
  title: string;
  tag: string;
  description: string;
  butterflyPreview: string;
  injectedDay: number;
  remainingWeeks: number | null; // null = permanent
  effects: RuleEffect;
  isCustom?: boolean;
}

export interface TimelineEvent {
  id: number;
  day: number;
  dateLabel: string;
  title: string;
  summary: string;
  aiNarrative?: string;
  severity: 'action' | 'news' | 'clash' | 'rule' | 'turning' | 'ending';
  nodeId?: string;
  actorCode?: string;
  color?: string;
}

export interface VisualShockwave {
  x: number;
  y: number;
  color: string;
  secondaryColor?: string;
  fxKind?: ClashFxKind | 'pulse';
  radius: number;
  maxRadius: number;
  ttl: number;
  maxTtl: number;
  label?: string;
}

export interface RelicTrail {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  color: string;
  ttl: number;
  maxTtl: number;
}

export interface WorldLineSnapshot {
  seed: number;
  seedTraits: string[];
  worldLineCode: string;
  scenarioId: string;
  scenarioName: string;
  subtitle: string;
  dateLabel: string;
  day: number;
  paceMode: 'paused' | 'cruise' | 'focus';
  balanceRatio: number; // 0..100
  avgOrder: number;
  avgShadow: number;
  avgPanic: number;
  meters: Array<{
    id: string;
    name: string;
    icon?: MeterIconKind;
    description: string;
    value: number;
    min: number;
    max: number;
    color: string;
    unit?: string;
    warning?: boolean;
  }>;
  factions: RuntimeFaction[];
  relics: Array<{
    id: string;
    name: string;
    shortCode: string;
    color: string;
    holderFactionId: string;
    holderFactionName: string;
    holderName: string;
    nodeId: string;
    nodeName: string;
    status: RuntimeRelic['status'];
    transfers: number;
  }>;
  activeRules: ActiveRule[];
  relationships: RuntimeRelation[];
  ledger?: LedgerSnapshot;
  latestNews: string;
  ending: EndingDef | null;
}

import { PRNG } from '../core/prng';
import { evaluateExpression } from '../schema/expr-engine';
import { validateScenario, type CompiledScenario } from './schema';
import type {
  ActiveRule,
  EndingDef,
  FateCardDef,
  LedgerSnapshot,
  LedgerStepTrace,
  RelicTrail,
  RuleEffect,
  RuntimeFaction,
  RuntimeNode,
  RuntimeRelation,
  RuntimeRelic,
  TimelineEvent,
  VisualShockwave,
  WorldLineSnapshot,
  WorldScenario,
} from './types';

export type V2EventListener = (ev: TimelineEvent) => void;

const DAYS_PER_WEEK = 7;

export class WorldLineEngine {
  compiled!: CompiledScenario;
  scenario!: WorldScenario;
  rng!: PRNG;

  seed = 0;
  seedTraits: string[] = [];
  worldLineCode = '';
  day = 0;
  factions: RuntimeFaction[] = [];
  nodes: RuntimeNode[] = [];
  relics: RuntimeRelic[] = [];
  relationships: RuntimeRelation[] = [];
  activeRules: ActiveRule[] = [];
  events: TimelineEvent[] = [];
  shockwaves: VisualShockwave[] = [];
  relicTrails: RelicTrail[] = [];

  ending: EndingDef | null = null;
  latestNews = '';

  paceMode: 'paused' | 'cruise' | 'focus' = 'cruise';
  private focusTimer = 0;
  private dayAccum = 0;
  private nextBlackSwanDay = 24;

  private meterValues = new Map<string, number>();
  private stockValues = new Map<string, number>();
  private stockLastDeltas = new Map<string, number>();
  private derivedValues = new Map<string, number>();
  private ledgerTriggeredIds = new Set<string>();
  private lastLedgerTrace: LedgerStepTrace[] = [];
  private currentSeedNoise = 0;
  private adjacency = new Map<string, string[]>();
  private firedNews = new Set<string>();
  private factionLosses = new Map<string, number>();
  private totalRelicTransfers = 0;
  private nextEventId = 1;

  private listeners = new Set<V2EventListener>();

  constructor(initialScenario: WorldScenario, initialSeed?: number) {
    this.loadScenario(initialScenario, initialSeed);
  }

  onEvent(listener: V2EventListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  loadScenario(raw: WorldScenario, customSeed?: number): void {
    const validated = validateScenario(raw);
    if (!validated.ok) {
      throw new Error(
        `Invalid WorldScenario: ${validated.issues.map((i) => `${i.path}: ${i.message}`).join('; ')}`
      );
    }

    this.compiled = validated.data;
    this.scenario = structuredClone(validated.data.scenario);
    this.seed = customSeed !== undefined ? Math.abs(Math.floor(customSeed)) || 1 : this.generateRandomSeed();
    this.rng = new PRNG(this.seed);

    const codeNum = (this.seed % 9000) + 1000;
    const prefix = this.scenario.meta.id.slice(0, 4).toUpperCase();
    this.worldLineCode = `WL-${prefix}-${codeNum}`;

    this.day = 1;
    this.dayAccum = 0;
    this.focusTimer = 0;
    this.nextBlackSwanDay = this.rng.int(42, 60);
    this.paceMode = 'cruise';
    this.ending = null;
    this.activeRules = [];
    this.events = [];
    this.shockwaves = [];
    this.relicTrails = [];
    this.firedNews.clear();
    this.factionLosses.clear();
    this.stockValues.clear();
    this.stockLastDeltas.clear();
    this.derivedValues.clear();
    this.ledgerTriggeredIds.clear();
    this.lastLedgerTrace = [];
    this.currentSeedNoise = 0;
    this.totalRelicTransfers = 0;
    this.nextEventId = 1;
    this.seedTraits = [];

    // 1. Seed-perturbed factions (different starting power & aggressiveness per seed!)
    this.factions = this.scenario.factions.map((f) => {
      const powerShift = this.rng.range(-12, 14);
      const aggShift = this.rng.range(-0.2, 0.22);
      return {
        ...f,
        power: clamp(Math.round(f.initialPower + powerShift), 18, 86),
        aggressiveness: clamp(+(f.aggressiveness + aggShift).toFixed(2), 0.15, 0.98),
        controlledNodes: 0,
      };
    });

    const strongestFaction = [...this.factions].sort((a, b) => b.power - a.power)[0];
    if (strongestFaction) {
      this.seedTraits.push(
        this.isEn() ? `${strongestFaction.shortName} opens strong` : `${strongestFaction.shortName}开局强势`
      );
    }

    // 2. Seed-perturbed nodes (different initial shadow hotspots!)
    const hotspotIdx = this.rng.int(0, this.scenario.nodes.length - 1);
    this.nodes = this.scenario.nodes.map((n, idx) => {
      const isHotspot = idx === hotspotIdx;
      const shadowDelta = isHotspot ? this.rng.range(16, 28) : this.rng.range(-10, 12);
      const orderDelta = isHotspot ? -14 : this.rng.range(-8, 8);
      return {
        ...n,
        order: clamp(Math.round(n.initialOrder + orderDelta), 20, 96),
        shadow: clamp(Math.round(n.initialShadow + shadowDelta), 6, 92),
        panic: clamp(Math.round(n.initialPanic + (isHotspot ? 14 : this.rng.range(-4, 6))), 0, 80),
        dominantFactionId: n.initialFactionId,
        pulse: isHotspot ? 0.8 : 0,
      };
    });
    const hotspotNode = this.nodes[hotspotIdx];
    if (hotspotNode) {
      this.seedTraits.push(this.isEn() ? `Initial hotspot: ${hotspotNode.name}` : `风险首发于${hotspotNode.name}`);
    }

    this.adjacency.clear();
    for (const n of this.nodes) this.adjacency.set(n.id, []);
    for (const e of this.scenario.edges) {
      this.adjacency.get(e.from)?.push(e.to);
      this.adjacency.get(e.to)?.push(e.from);
    }

    // 3. Seed-perturbed relics (random starting districts + occasional surprise initial holder!)
    const surpriseRelicIdx = this.scenario.relics.length > 0 && this.rng.next() < 0.62
      ? this.rng.int(0, this.scenario.relics.length - 1)
      : -1;

    this.relics = this.scenario.relics.map((r, idx) => {
      const startNode = this.rng.next() < 0.65 ? this.rng.pick(this.nodes) : this.nodes.find((n) => n.id === r.initialNodeId) ?? this.nodes[0];
      let holderFactionId = r.initialFactionId;
      let holderName = r.initialHolderName;

      if (idx === surpriseRelicIdx) {
        const altFaction = this.rng.pick(this.factions);
        if (altFaction && altFaction.id !== r.initialFactionId) {
          holderFactionId = altFaction.id;
          holderName = this.isEn() ? `${altFaction.shortName} Control` : `${altFaction.shortName}接管方`;
          this.seedTraits.push(
            this.isEn()
              ? `[${r.shortCode}] shifted to ${altFaction.shortName}`
              : `[${r.shortCode}]意外转入${altFaction.shortName}`
          );
        }
      }

      return {
        ...r,
        holderFactionId,
        holderName,
        nodeId: startNode.id,
        fromNodeId: startNode.id,
        targetNodeId: startNode.id,
        moveProgress: 1,
        status: 'active',
        transfers: 0,
      };
    });

    // 4. Seed-perturbed initial gauges
    this.meterValues.clear();
    for (const m of this.scenario.meters) {
      const jitter = this.rng.range(-6, 9);
      this.meterValues.set(m.id, clamp(Math.round(m.initial + jitter), m.min, Math.min(m.max - 15, 70)));
    }

    // 5. Stakeholder relationship graph (with conditional flip red-lines!)
    this.relationships = (this.scenario.relationships ?? []).map((rel) => ({
      ...rel,
      currentKind: rel.kind,
      currentLabel: rel.label,
      flipped: false,
    }));

    // 6. Declarative white-box stock-flow ledger initialization
    if (this.scenario.ledger) {
      for (const st of this.scenario.ledger.stocks) {
        this.stockValues.set(st.id, st.initial);
        this.stockLastDeltas.set(st.id, 0);
      }
      this.recomputeLedgerDerived();
    }

    this.recountFactionNodes();

    this.latestNews = this.isEn()
      ? `Seed #${this.seed}: ${this.seedTraits.join(' · ')}`
      : `种子 #${this.seed}：${this.seedTraits.join(' · ')}`;
    this.emitEvent({
      title: this.isEn() ? `Worldline Seed #${this.seed} Initialized` : `推演样本 #${this.seed} 启动`,
      summary: this.isEn()
        ? `${this.seedTraits.join('; ')}. All factions are now evolving autonomously.`
        : this.seedTraits.join('；') + '。各利益阵营已开始自主演化。',
      severity: 'turning',
      nodeId: hotspotNode?.id,
      color: this.scenario.meta.themeAccent,
    });
  }

  private isEn(): boolean {
    return !/[\u4e00-\u9fff]/.test(this.scenario?.meta?.name ?? '');
  }

  private generateRandomSeed(): number {
    return Math.floor(100000 + Math.random() * 899999);
  }

  formatDate(dayOffset = this.day): string {
    const startDate = new Date(
      this.scenario.meta.startYear,
      this.scenario.meta.startMonth - 1,
      this.scenario.meta.startDay ?? 1
    );
    startDate.setDate(startDate.getDate() + dayOffset - 1);
    if (this.isEn()) {
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      return `${months[startDate.getMonth()]} ${startDate.getDate()}, ${startDate.getFullYear()}`;
    }
    return `${startDate.getFullYear()}年${startDate.getMonth() + 1}月${startDate.getDate()}日`;
  }

  private emitEvent(input: {
    title: string;
    summary: string;
    severity: TimelineEvent['severity'];
    nodeId?: string;
    actorCode?: string;
    color?: string;
  }): TimelineEvent {
    const ev: TimelineEvent = {
      id: this.nextEventId++,
      day: this.day,
      dateLabel: this.formatDate(),
      ...input,
    };
    this.events.push(ev);
    if (this.events.length > 140) {
      const idx = this.events.findIndex((e) => e.severity === 'news' || e.severity === 'action');
      this.events.splice(idx >= 0 ? idx : 0, 1);
    }
    if (ev.severity !== 'action') {
      this.latestNews = `${ev.title}：${ev.summary}`;
    }
    for (const l of this.listeners) l(ev);
    return ev;
  }

  addShockwave(
    nodeId: string,
    color: string,
    label?: string,
    maxRadius = 68,
    fxKind?: 'slash_beam' | 'bio_bloom' | 'orbital_strike' | 'pulse',
    secondaryColor?: string
  ): void {
    const n = this.nodes.find((x) => x.id === nodeId);
    if (!n) return;
    n.pulse = 1;
    this.shockwaves.push({
      x: n.x,
      y: n.y,
      color,
      secondaryColor,
      fxKind: fxKind ?? 'pulse',
      radius: 8,
      maxRadius,
      ttl: 1.9,
      maxTtl: 1.9,
      label,
    });
    if (this.shockwaves.length > 24) this.shockwaves.shift();
  }

  triggerFocusSlowMo(seconds = 3.0): void {
    if (this.paceMode === 'paused') return;
    this.paceMode = 'focus';
    this.focusTimer = Math.max(this.focusTimer, seconds);
  }

  setPaused(paused: boolean): void {
    this.paceMode = paused ? 'paused' : 'cruise';
  }

  /**
   * Calm, digestible pace: 1.0 day/sec at 1x cruise, 0.45 day/sec during dramatic focus slow-mo.
   */
  update(dtSeconds: number, speedMultiplier = 1): void {
    const dt = Math.min(dtSeconds, 0.1);

    for (const n of this.nodes) {
      if (n.pulse > 0) n.pulse = Math.max(0, n.pulse - dt * 0.85);
    }
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.ttl -= dt;
      const p = 1 - Math.max(0, sw.ttl / sw.maxTtl);
      sw.radius = 8 + p * (sw.maxRadius - 8);
      if (sw.ttl <= 0) this.shockwaves.splice(i, 1);
    }
    for (let i = this.relicTrails.length - 1; i >= 0; i--) {
      this.relicTrails[i].ttl -= dt;
      if (this.relicTrails[i].ttl <= 0) this.relicTrails.splice(i, 1);
    }

    if (this.paceMode === 'paused' || this.ending) return;

    if (this.paceMode === 'focus') {
      this.focusTimer -= dt;
      if (this.focusTimer <= 0) {
        this.paceMode = 'cruise';
      }
    }

    const daysPerSec = (this.paceMode === 'focus' ? 0.18 : 0.35) * speedMultiplier;

    for (const r of this.relics) {
      if (r.moveProgress < 1) {
        r.moveProgress = Math.min(1, r.moveProgress + dt * (this.paceMode === 'focus' ? 0.2 : 0.34) * speedMultiplier);
        if (r.moveProgress >= 1) {
          r.nodeId = r.targetNodeId;
          r.fromNodeId = r.nodeId;
          r.status = 'active';
          this.resolveRelicArrival(r);
        }
      }
    }

    this.dayAccum += dt * daysPerSec;
    let steps = 0;
    while (this.dayAccum >= 1 && steps < 4 && !this.ending) {
      this.dayAccum -= 1;
      this.stepDay();
      steps++;
    }
  }

  /**
   * Headless fast-forward helper (deterministic per seed!).
   */
  stepDays(days: number): TimelineEvent[] {
    const startId = this.nextEventId;
    for (let i = 0; i < days && !this.ending; i++) {
      for (const r of this.relics) {
        if (r.moveProgress < 1) {
          r.moveProgress = 1;
          r.nodeId = r.targetNodeId;
          r.fromNodeId = r.nodeId;
          r.status = 'active';
          this.resolveRelicArrival(r);
        }
      }
      this.stepDay();
    }
    return this.events.filter((e) => e.id >= startId);
  }

  private stepDay(): void {
    this.day++;
    this.stepNetworkDiffusion();
    this.stepRelicDecisions();
    this.stepLedgerDay();

    const stepInterval = this.scenario.meta.meterStepDays ?? DAYS_PER_WEEK;
    if (!this.ending && this.day % stepInterval === 0) {
      this.stepWeek();
    }

    // Emergent Black Swan event driven purely by seed & live world tension (unhurried spacing!)
    if (!this.ending && this.day >= this.nextBlackSwanDay) {
      this.triggerEmergentBlackSwan(false);
      this.nextBlackSwanDay = this.day + this.rng.int(46, 68);
    }
  }

  private recomputeLedgerDerived(envOverride?: Record<string, number>): void {
    const ledger = this.scenario.ledger;
    if (!ledger || !ledger.derived || ledger.derived.length === 0) return;
    const env = envOverride ?? this.buildEvalEnv();
    for (const d of ledger.derived) {
      const expr = this.compiled.ledgerDerivedExprs.get(d.id);
      if (!expr) continue;
      const val = round2(evaluateExpression(expr, env));
      this.derivedValues.set(d.id, val);
      env[d.id] = val;
    }
  }

  private stepLedgerDay(): void {
    const ledger = this.scenario.ledger;
    if (!ledger || this.ending) return;

    this.currentSeedNoise = +(this.rng.range(-1, 1)).toFixed(4);
    const env = this.buildEvalEnv();
    this.recomputeLedgerDerived(env);

    const trace: LedgerStepTrace[] = [];
    for (const st of ledger.stocks) {
      const expr = this.compiled.ledgerStockExprs.get(st.id);
      if (!expr) continue;
      const before = this.stockValues.get(st.id) ?? st.initial;
      const rawDelta = evaluateExpression(expr, env);
      const lo = st.min ?? -1_000_000;
      const hi = st.max ?? 1_000_000;
      const after = round2(clamp(before + rawDelta, lo, hi));
      const actualDelta = round2(after - before);
      this.stockValues.set(st.id, after);
      this.stockLastDeltas.set(st.id, actualDelta);
      env[st.id] = after;
      trace.push({
        day: this.day,
        stockId: st.id,
        stockName: st.name,
        unit: st.unit,
        before: round2(before),
        delta: actualDelta,
        after,
        expr: st.dailyDeltaExpr,
      });
    }
    this.lastLedgerTrace = trace;
    this.recomputeLedgerDerived(env);

    let anyTriggerFired = false;
    for (const tr of ledger.triggers ?? []) {
      if (tr.once !== false && this.ledgerTriggeredIds.has(tr.id)) continue;
      const expr = this.compiled.ledgerTriggerExprs.get(tr.id);
      if (!expr) continue;
      if (evaluateExpression(expr, env) !== 0) {
        if (tr.once !== false) this.ledgerTriggeredIds.add(tr.id);
        this.applyRuleEffects(tr.effects);
        anyTriggerFired = true;
        // Refresh env & hand-checkable trace after stockDelta step shocks so before + delta == after always holds!
        if (tr.effects.stockDelta) {
          for (const item of trace) {
            const updatedAfter = this.stockValues.get(item.stockId);
            if (updatedAfter !== undefined) {
              item.after = updatedAfter;
              item.delta = round2(updatedAfter - item.before);
              env[item.stockId] = updatedAfter;
            }
          }
          this.recomputeLedgerDerived(env);
        }
        this.emitEvent({
          title: this.isEn() ? `Inflection Point · ${tr.label}` : `关键拐点 · ${tr.label}`,
          summary: tr.headline,
          severity: 'turning',
          color: '#facc15',
        });
      }
    }
    if (anyTriggerFired) {
      this.checkEndingsNow();
    }
  }

  private stepNetworkDiffusion(): void {
    const factionMap = new Map(this.factions.map((f) => [f.id, f]));
    const hiddenFactions = this.factions.filter((f) => f.isHidden).sort((a, b) => b.power - a.power);
    const surfaceFactions = this.factions.filter((f) => !f.isHidden).sort((a, b) => b.power - a.power);
    const dominantHidden = hiddenFactions[0];
    const dominantSurface = surfaceFactions[0];

    for (const n of this.nodes) {
      const neighbors = this.adjacency.get(n.id) ?? [];
      let nbShadowSum = 0;
      let nbPanicSum = 0;
      for (const nbId of neighbors) {
        const nb = this.nodes.find((x) => x.id === nbId);
        if (nb) {
          nbShadowSum += nb.shadow;
          nbPanicSum += nb.panic;
        }
      }
      const avgNbShadow = neighbors.length > 0 ? nbShadowSum / neighbors.length : n.shadow;
      const avgNbPanic = neighbors.length > 0 ? nbPanicSum / neighbors.length : n.panic;

      const owner = factionMap.get(n.dominantFactionId);
      const hiddenPressure = (dominantHidden?.power ?? 35) * (dominantHidden?.aggressiveness ?? 0.6) * 0.022;
      const surfaceDefense = (dominantSurface?.power ?? 40) * 0.013;

      const spreadDelta = (avgNbShadow - n.shadow) * 0.05 + hiddenPressure - surfaceDefense * (n.order / 100);
      n.shadow = clamp(n.shadow + spreadDelta + this.rng.range(-0.45, 0.55), 0, 100);

      // Panic spreads from neighboring high-panic zones (positive feedback!)
      const panicContagion = avgNbPanic > 45 ? (avgNbPanic - 40) * 0.025 : 0;
      const panicDelta = (n.shadow > 46 ? (n.shadow - 42) * 0.032 : -0.22) + panicContagion;
      n.panic = clamp(n.panic + panicDelta, 0, 100);

      const orderDelta = n.panic > 38 ? -(n.panic - 34) * 0.026 : 0.14;
      n.order = clamp(n.order + orderDelta, 0, 100);

      // Dynamic node control flip
      if (owner && !owner.isHidden && n.shadow >= 68 && dominantHidden && this.rng.next() < 0.08) {
        n.dominantFactionId = dominantHidden.id;
        dominantHidden.power = clamp(dominantHidden.power + 3, 0, 100);
        owner.power = clamp(owner.power - 3, 0, 100);
        this.recordFactionLoss(owner.id, n.id);
        this.addShockwave(n.id, dominantHidden.color, this.isEn() ? `${n.name} Flipped` : `${n.name} 易主`, 60);
        this.triggerFocusSlowMo(2.0);
        this.emitEvent({
          title: this.isEn() ? `Control Shift · ${n.name}` : `${n.name} 主导权易主`,
          summary: this.isEn()
            ? `${dominantHidden.name} broke past the critical threshold and seized control of ${n.name}.`
            : `${dominantHidden.name} 的风险压力突破临界阈值，接管了${n.name}的主导权。`,
          severity: 'clash',
          nodeId: n.id,
          color: dominantHidden.color,
        });
      } else if (owner && owner.isHidden && n.shadow <= 26 && dominantSurface && this.rng.next() < 0.07) {
        n.dominantFactionId = dominantSurface.id;
        dominantSurface.power = clamp(dominantSurface.power + 3, 0, 100);
        owner.power = clamp(owner.power - 3, 0, 100);
        this.recordFactionLoss(owner.id, n.id);
        this.addShockwave(n.id, dominantSurface.color, this.isEn() ? `${n.name} Stabilized` : `${n.name} 稳固`, 56);
        this.emitEvent({
          title: this.isEn() ? `Stabilized · ${n.name}` : `${n.name} 控制权稳固`,
          summary: this.isEn()
            ? `${dominantSurface.name} absorbed systemic pressure and re-stabilized ${n.name}.`
            : `${dominantSurface.name} 有效缓释风险压力，重新稳固了${n.name}的主导地位。`,
          severity: 'clash',
          nodeId: n.id,
          color: dominantSurface.color,
        });
      }
    }

    this.recountFactionNodes();
  }

  private stepRelicDecisions(): void {
    for (const r of this.relics) {
      if (r.moveProgress < 1) continue;
      const faction = this.factions.find((f) => f.id === r.holderFactionId);
      const moveChance = 0.1 + (faction?.aggressiveness ?? 0.5) * 0.08;
      if (this.rng.next() > moveChance) continue;

      const neighbors = this.adjacency.get(r.nodeId) ?? [];
      if (neighbors.length === 0) continue;

      let chosen = this.rng.pick(neighbors);
      for (const nbId of neighbors) {
        const hasRival = this.relics.some(
          (other) => other.id !== r.id && other.nodeId === nbId && other.holderFactionId !== r.holderFactionId
        );
        if (hasRival && this.rng.next() < 0.62) {
          chosen = nbId;
          break;
        }
      }

      const fromNode = this.nodes.find((n) => n.id === r.nodeId);
      const toNode = this.nodes.find((n) => n.id === chosen);
      if (fromNode && toNode) {
        r.fromNodeId = r.nodeId;
        r.targetNodeId = chosen;
        r.moveProgress = 0;
        r.status = 'moving';
        this.relicTrails.push({
          fromX: fromNode.x,
          fromY: fromNode.y,
          toX: toNode.x,
          toY: toNode.y,
          color: r.color,
          ttl: 2.0,
          maxTtl: 2.0,
        });
      }
    }
  }

  private resolveRelicArrival(relic: RuntimeRelic): void {
    const node = this.nodes.find((n) => n.id === relic.nodeId);
    const holderFaction = this.factions.find((f) => f.id === relic.holderFactionId);
    if (!node || !holderFaction) return;

    // Silent routine local influence (no spam in right feed!)
    if (holderFaction.isHidden) {
      node.shadow = clamp(node.shadow + 6, 0, 100);
    } else {
      node.order = clamp(node.order + 6, 0, 100);
      node.shadow = clamp(node.shadow - 5, 0, 100);
    }

    // Check for dramatic clash with rival relic at the same district
    const rival = this.relics.find(
      (other) => other.id !== relic.id && other.nodeId === relic.nodeId && other.holderFactionId !== relic.holderFactionId
    );

    if (!rival) return;

    const rivalFaction = this.factions.find((f) => f.id === rival.holderFactionId);
    if (!rivalFaction) return;

    const myScore = holderFaction.power + relic.powerBonus + this.rng.range(0, 26);
    const rivalScore = rivalFaction.power + rival.powerBonus + this.rng.range(0, 26);

    node.panic = clamp(node.panic + 16, 0, 100);
    this.addShockwave(
      node.id,
      relic.color,
      `${relic.shortCode} × ${rival.shortCode}`,
      86,
      this.scenario.visual?.clashFx ?? 'orbital_strike',
      rival.color
    );
    this.triggerFocusSlowMo(2.8);

    // CAUSAL EMERGENCE #1: Clash in a high-visibility hub/public node triggers spillover amplification!
    const isCrowded = node.kind === 'hub' || node.kind === 'residential';
    if (isCrowded && this.rng.next() < 0.55) {
      const mSpill = this.rng.pick(this.scenario.meters);
      if (mSpill) this.modifyMeter(mSpill.id, 9);
      node.panic = clamp(node.panic + 12, 0, 100);
      this.emitEvent({
        title: this.isEn() ? `Spillover Cascade at ${node.name}` : `${node.name}博弈引发连锁外溢`,
        summary: this.isEn()
          ? `High-leverage clash at ${node.name} triggered systemic spillover, pushing ${mSpill?.name ?? 'core momentum'} +9%.`
          : `因交锋发生在高权重枢纽${node.name}，连锁放大效应导致${mSpill?.name ?? '核心指标'}骤升 +9%。`,
        severity: 'turning',
        nodeId: node.id,
        actorCode: relic.shortCode,
        color: '#38bdf8',
      });
    }

    const winner = myScore >= rivalScore ? { relic, faction: holderFaction } : { relic: rival, faction: rivalFaction };
    const loser = myScore >= rivalScore ? { relic: rival, faction: rivalFaction } : { relic, faction: holderFaction };

    winner.faction.power = clamp(winner.faction.power + 6, 0, 100);
    loser.faction.power = clamp(loser.faction.power - 7, 0, 100);

    if (this.rng.next() < 0.6) {
      const prevShort = loser.faction.shortName;
      loser.relic.holderFactionId = winner.faction.id;
      loser.relic.holderName = this.isEn() ? `${winner.faction.shortName} Control` : `${winner.faction.shortName}接管方`;
      loser.relic.transfers++;
      this.totalRelicTransfers++;
      this.emitEvent({
        title: this.isEn()
          ? `${node.name} Clash · ${loser.relic.name} Captured`
          : `${node.name}博弈 · ${loser.relic.name}易主`,
        summary: this.isEn()
          ? `${winner.relic.holderName} (${winner.faction.shortName}) outmaneuvered ${prevShort} to seize ${loser.relic.name}.`
          : `${winner.relic.holderName}（${winner.faction.shortName}）压制${prevShort}，接管了${loser.relic.name}。`,
        severity: 'clash',
        nodeId: node.id,
        actorCode: winner.relic.shortCode,
        color: winner.relic.color,
      });
      this.recordFactionLoss(loser.faction.id, node.id);
    } else {
      this.emitEvent({
        title: this.isEn() ? `Direct Clash at ${node.name}` : `${node.name}正面博弈`,
        summary: this.isEn()
          ? `${winner.relic.holderName} held off pressure from ${loser.faction.shortName} and stabilized ${node.name}.`
          : `${winner.relic.holderName}顶住了${loser.faction.shortName}（${loser.relic.holderName}）的冲击，稳住了关键节点。`,
        severity: 'clash',
        nodeId: node.id,
        actorCode: winner.relic.shortCode,
        color: winner.relic.color,
      });
    }
  }

  /**
   * CAUSAL EMERGENCE #2: Consecutive setbacks trigger internal defection or desperate escalation!
   */
  private recordFactionLoss(factionId: string, nodeId: string): void {
    const prev = (this.factionLosses.get(factionId) ?? 0) + 1;
    this.factionLosses.set(factionId, prev);

    if (prev >= 2 && this.rng.next() < 0.55) {
      this.factionLosses.set(factionId, 0);
      const fac = this.factions.find((f) => f.id === factionId);
      if (!fac) return;

      const rival = this.factions.find((f) => f.id !== factionId && f.isHidden !== fac.isHidden) ?? this.factions[0];
      if (fac.isHidden) {
        // Hidden faction suffers defector leak -> boosts surface/coexistence or reduces threat
        const lastMeter = this.scenario.meters[this.scenario.meters.length - 1];
        if (lastMeter) this.modifyMeter(lastMeter.id, -12);
        if (rival) rival.power = clamp(rival.power + 10, 0, 100);
        this.emitEvent({
          title: this.isEn() ? `Defection · Split inside ${fac.shortName}` : `因果裂变 · ${fac.shortName}内部立场倒戈`,
          summary: this.isEn()
            ? `Sustained losses triggered internal defections inside ${fac.name} toward ${rival?.shortName ?? 'rivals'}.`
            : `连续承压后，${fac.name}内部关键成员转向${rival?.shortName ?? '对立方'}，原有格局被打破。`,
          severity: 'turning',
          nodeId,
          color: '#34d399',
        });
      } else {
        const facIdx = Math.max(0, this.factions.findIndex((f) => f.id === factionId));
        const targetM = this.scenario.meters[facIdx % this.scenario.meters.length] ?? this.scenario.meters[0];
        if (targetM) this.modifyMeter(targetM.id, 9);
        fac.power = clamp(fac.power + 8, 0, 100);
        this.emitEvent({
          title: this.isEn() ? `Hardline Pivot · ${fac.shortName}` : `因果裂变 · ${fac.shortName}强硬路线主导`,
          summary: this.isEn()
            ? `Repeated setbacks pushed ${fac.name} toward a hardline escalation (${targetM?.name ?? 'core meter'} +9%).`
            : `连续受挫促使${fac.name}采取强硬对策，推动${targetM?.name ?? '核心指标'}上升 +9%。`,
          severity: 'turning',
          nodeId,
          color: '#facc15',
        });
      }
    }
  }

  /**
   * CAUSAL EMERGENCE #3: Seed-driven contextual Black Swan disturbance (also triggerable manually by user).
   */
  triggerEmergentBlackSwan(manual = true): void {
    if (this.ending) return;

    const sortedByShadow = [...this.nodes].sort((a, b) => b.shadow - a.shadow);
    const hotNode = sortedByShadow[0] ?? this.nodes[0];
    const quietNode = sortedByShadow[sortedByShadow.length - 1] ?? this.nodes[0];

    const hidden = this.factions.filter((f) => f.isHidden);
    const surface = this.factions.filter((f) => !f.isHidden);

    const roll = this.rng.next();
    const prefix = this.isEn()
      ? (manual ? 'Exogenous Shock' : 'Black Swan')
      : (manual ? '外生冲击' : '系统黑天鹅');

    if (roll < 0.28) {
      const under = [...surface].sort((a, b) => a.power - b.power)[0] ?? this.factions[0];
      under.power = clamp(under.power + 14, 0, 100);
      const threatM = this.scenario.meters[this.scenario.meters.length - 1];
      if (threatM) this.modifyMeter(threatM.id, -14);
      quietNode.order = clamp(quietNode.order + 16, 0, 100);
      this.addShockwave(quietNode.id, under.color, this.isEn() ? `${under.shortName} Surge` : `${under.shortName}破局`, 72, 'pulse');
      this.emitEvent({
        title: this.isEn() ? `${prefix} · ${under.shortName} Breakthrough` : `${prefix} · ${under.shortName}关键突破`,
        summary: this.isEn()
          ? `${under.name} achieved an unexpected breakthrough at ${quietNode.name}, relieving systemic stress.`
          : `${under.name}在${quietNode.name}取得超预期进展，实力增强并缓释了系统性风险。`,
        severity: 'turning',
        nodeId: quietNode.id,
        color: under.color,
      });
    } else if (roll < 0.56) {
      const agg = this.rng.pick(hidden.length > 0 ? hidden : this.factions);
      agg.power = clamp(agg.power + 12, 0, 100);
      quietNode.shadow = clamp(quietNode.shadow + 28, 0, 100);
      quietNode.panic = clamp(quietNode.panic + 20, 0, 100);
      const m1 = this.scenario.meters[1] ?? this.scenario.meters[0];
      if (m1) this.modifyMeter(m1.id, 16);
      this.addShockwave(
        quietNode.id,
        agg.color,
        this.isEn() ? `${quietNode.name} Spike` : `${quietNode.name}波动`,
        78,
        this.scenario.visual?.clashFx ?? 'orbital_strike'
      );
      this.emitEvent({
        title: this.isEn() ? `${prefix} · Volatility Spike at ${quietNode.name}` : `${prefix} · ${quietNode.name}风险突增`,
        summary: this.isEn()
          ? `${agg.name} concentrated sudden pressure on ${quietNode.name}, driving ${m1?.name ?? 'core risk'} up +16%.`
          : `原本平稳的${quietNode.name}遭遇${agg.name}集中施压，${m1?.name ?? '核心风险'}骤升 +16%。`,
        severity: 'clash',
        nodeId: quietNode.id,
        color: agg.color,
      });
    } else if (roll < 0.82) {
      const mShock = this.rng.pick(this.scenario.meters);
      if (mShock) this.modifyMeter(mShock.id, 13);
      hotNode.panic = clamp(hotNode.panic + 20, 0, 100);
      this.addShockwave(hotNode.id, '#38bdf8', this.isEn() ? 'Leak Shock' : '连锁震荡', 76, 'orbital_strike');
      this.emitEvent({
        title: this.isEn() ? `${prefix} · Leak Cascade from ${hotNode.name}` : `${prefix} · ${hotNode.name}信息外泄震荡`,
        summary: this.isEn()
          ? `An unexpected disclosure at ${hotNode.name} sent shockwaves across the network (${mShock?.name ?? 'meter'} +13%).`
          : `${hotNode.name}的关键内部信息意外曝光，引发全局连锁波动（${mShock?.name ?? '核心指标'} +13%）。`,
        severity: 'turning',
        nodeId: hotNode.id,
        color: '#38bdf8',
      });
    } else {
      const relic = this.rng.pick(this.relics);
      const newFac = this.rng.pick(this.factions.filter((f) => f.id !== relic?.holderFactionId));
      if (relic && newFac) {
        relic.holderFactionId = newFac.id;
        relic.holderName = this.isEn() ? `${newFac.shortName} Control` : `${newFac.shortName}接管方`;
        relic.transfers++;
        this.totalRelicTransfers++;
        this.addShockwave(relic.nodeId, newFac.color, this.isEn() ? `${relic.shortCode} Flipped` : `${relic.shortCode} 易主`, 82, 'orbital_strike', relic.color);
        this.emitEvent({
          title: this.isEn() ? `${prefix} · ${relic.name} Seized` : `${prefix} · ${relic.name}控制权突发转移`,
          summary: this.isEn()
            ? `A sudden realignment allowed ${newFac.name} to take control of ${relic.name}.`
            : `突发博弈改变了力量天平，${newFac.name}意外接管了${relic.name}。`,
          severity: 'clash',
          nodeId: relic.nodeId,
          actorCode: relic.shortCode,
          color: newFac.color,
        });
      }
    }

    this.triggerFocusSlowMo(2.6);
    this.checkEndingsNow();
  }

  private stepWeek(): void {
    // 1. Apply persistent weekly effects from player-injected butterfly rules
    for (let i = this.activeRules.length - 1; i >= 0; i--) {
      const rule = this.activeRules[i];
      if (rule.effects.meterWeeklyDelta) {
        for (const [mId, delta] of Object.entries(rule.effects.meterWeeklyDelta)) {
          this.modifyMeter(mId, delta);
        }
      }
      if (rule.remainingWeeks !== null) {
        rule.remainingWeeks--;
        if (rule.remainingWeeks <= 0) {
          this.activeRules.splice(i, 1);
        }
      }
    }

    // 2. Relic side effects + snowball bonus when a faction holds 2+ relics
    for (const r of this.relics) {
      if (r.sideEffectMeterId && r.sideEffectPerWeek) {
        this.modifyMeter(r.sideEffectMeterId, r.sideEffectPerWeek);
      }
    }
    for (const f of this.factions) {
      const held = this.relics.filter((r) => r.holderFactionId === f.id).length;
      if (held >= 2) {
        f.power = clamp(f.power + 2.2, 0, 100);
      }
    }

    // 3. Evaluate all world meters
    const env = this.buildEvalEnv();
    for (const m of this.scenario.meters) {
      const expr = this.compiled.meterExprs.get(m.id);
      if (!expr) continue;
      const next = evaluateExpression(expr, env);
      const clamped = clamp(+next.toFixed(1), m.min, m.max);
      this.meterValues.set(m.id, clamped);
      env[m.id] = clamped;
    }

    // 4. Contextual news headlines
    const postEnv = this.buildEvalEnv();
    for (const nt of this.scenario.newsTemplates) {
      if (nt.once && this.firedNews.has(nt.id)) continue;
      const expr = this.compiled.newsExprs.get(nt.id);
      if (!expr) continue;
      if (evaluateExpression(expr, postEnv) !== 0) {
        if (nt.once) this.firedNews.add(nt.id);
        this.emitEvent({
          title: this.isEn() ? 'Breaking Wire' : '突发快讯',
          summary: nt.headline,
          severity: 'news',
          color: this.scenario.meta.themeAccent,
        });
      }
    }

    // 4b. Check dynamic stakeholder relationship flip red-lines!
    this.evaluateRelationshipFlips();

    // 5. Check competing endings
    this.checkEndingsNow();
  }

  private evaluateRelationshipFlips(): void {
    if (this.relationships.length === 0) return;
    const env = this.buildEvalEnv();
    for (const rel of this.relationships) {
      if (rel.flipped || !rel.flipConditionExpr) continue;
      const expr = this.compiled.relationFlipExprs.get(rel.id);
      if (!expr || evaluateExpression(expr, env) === 0) continue;

      rel.flipped = true;
      rel.flippedDay = this.day;
      if (rel.flippedKind) rel.currentKind = rel.flippedKind;
      if (rel.flippedLabel) rel.currentLabel = rel.flippedLabel;

      if (rel.flipEffects) {
        this.applyRuleEffects(rel.flipEffects);
      }

      const anchorNodeId =
        rel.flipEffects?.targetNodeId ??
        this.nodes.find((n) => n.dominantFactionId === rel.fromFactionId || n.dominantFactionId === rel.toFactionId)?.id ??
        this.nodes[0]?.id;

      const color =
        rel.currentKind === 'ally' ? '#76b900' : rel.currentKind === 'rival' ? '#f43f5e' : '#f59e0b';

      if (anchorNodeId) {
        this.addShockwave(
          anchorNodeId,
          color,
          this.isEn() ? `Flip · ${rel.currentLabel}` : `关系反转 · ${rel.currentLabel}`,
          72,
          this.scenario.visual?.clashFx ?? 'orbital_strike'
        );
      }

      this.emitEvent({
        title: this.isEn() ? `Alliance Flip: ${rel.fromActor} → ${rel.toActor}` : `关系倒戈：${rel.fromActor} → ${rel.toActor}`,
        summary:
          rel.flipHeadline ||
          (this.isEn()
            ? `${rel.fromActor} and ${rel.toActor} shifted from "${rel.label}" to "${rel.currentLabel}".`
            : `${rel.fromActor}与${rel.toActor}的关系由「${rel.label}」反转为「${rel.currentLabel}」。`),
        severity: 'turning',
        nodeId: anchorNodeId,
        color,
      });
    }
  }

  private applyRuleEffects(eff: RuleEffect): void {
    if (eff.meterDelta) {
      for (const [mId, delta] of Object.entries(eff.meterDelta)) {
        this.modifyMeter(mId, delta);
      }
    }

    if (eff.stockDelta && this.scenario.ledger) {
      for (const [sId, delta] of Object.entries(eff.stockDelta)) {
        const st = this.scenario.ledger.stocks.find((x) => x.id === sId);
        if (!st) continue;
        const cur = this.stockValues.get(sId) ?? st.initial;
        const next = round2(clamp(cur + delta, st.min ?? -1_000_000, st.max ?? 1_000_000));
        this.stockValues.set(sId, next);
        this.stockLastDeltas.set(sId, round2((this.stockLastDeltas.get(sId) ?? 0) + (next - cur)));
      }
      this.recomputeLedgerDerived();
    }

    if (eff.factionPowerDelta) {
      for (const [fId, delta] of Object.entries(eff.factionPowerDelta)) {
        const f = this.factions.find((x) => x.id === fId);
        if (f) f.power = clamp(f.power + delta, 0, 100);
      }
    }

    for (const n of this.nodes) {
      const mult = eff.targetNodeId ? (n.id === eff.targetNodeId ? 1.5 : 0.25) : 1;
      if (eff.shadowDeltaAll) n.shadow = clamp(n.shadow + eff.shadowDeltaAll * mult, 0, 100);
      if (eff.orderDeltaAll) n.order = clamp(n.order + eff.orderDeltaAll * mult, 0, 100);
      if (eff.panicDeltaAll) n.panic = clamp(n.panic + eff.panicDeltaAll * mult, 0, 100);
    }

    if (eff.transferRelicId && eff.transferToFactionId) {
      const relic = this.relics.find((r) => r.id === eff.transferRelicId);
      const targetFaction = this.factions.find((f) => f.id === eff.transferToFactionId);
      if (relic && targetFaction) {
        relic.holderFactionId = targetFaction.id;
        relic.holderName = eff.transferHolderName || (this.isEn() ? `${targetFaction.shortName} Control` : `${targetFaction.shortName}持有方`);
        relic.transfers++;
        this.totalRelicTransfers++;
        this.addShockwave(
          relic.nodeId,
          targetFaction.color,
          this.isEn() ? `${relic.shortCode} Flipped` : `${relic.shortCode} 易主`,
          78,
          'orbital_strike',
          relic.color
        );
      }
    }
  }

  private checkEndingsNow(): void {
    if (this.ending) return;
    const env = this.buildEvalEnv();
    for (const endDef of this.scenario.endings) {
      const expr = this.compiled.endingExprs.get(endDef.id);
      if (expr && evaluateExpression(expr, env) !== 0) {
        this.ending = endDef;
        this.paceMode = 'paused';
        this.emitEvent({
          title: this.isEn() ? `Ending Locked: ${endDef.title}` : `推演终局锁定：${endDef.title}`,
          summary: endDef.epilogue,
          severity: 'ending',
          color: '#facc15',
        });
        break;
      }
    }
  }

  /**
   * Injects a player's custom butterfly rule (translated via AI or local semantic parser).
   */
  injectFateCard(card: FateCardDef): void {
    const eff = card.effects;
    this.applyRuleEffects(eff);

    const anchorNodeId = eff.targetNodeId ?? this.nodes[this.rng.int(0, this.nodes.length - 1)]?.id;
    if (anchorNodeId) {
      this.addShockwave(anchorNodeId, this.scenario.meta.themeAccent, card.title, 76, this.scenario.visual?.clashFx ?? 'pulse');
    }

    this.activeRules.push({
      id: `${card.id}_${this.day}`,
      title: card.title,
      tag: card.tag,
      description: card.description,
      butterflyPreview: card.butterflyPreview,
      injectedDay: this.day,
      remainingWeeks: card.durationWeeks && card.durationWeeks > 0 ? card.durationWeeks : null,
      effects: eff,
      isCustom: card.isCustom,
    });

    this.emitEvent({
      title: this.isEn() ? `Shock Injected: ${card.title}` : `假设注入：${card.title}`,
      summary: eff.spawnNews || card.butterflyPreview,
      severity: 'rule',
      nodeId: anchorNodeId,
      color: '#38bdf8',
    });

    if (!this.ending) {
      this.triggerFocusSlowMo(3.0);
    }
    this.checkEndingsNow();
  }

  /**
   * Returns neighbor node IDs connected to a given district node.
   */
  getNeighborIds(nodeId: string): string[] {
    return [...(this.adjacency.get(nodeId) ?? [])];
  }

  /**
   * Directs a character/relic to move toward a connected district immediately.
   */
  directRelicTo(relicId: string, targetNodeId: string): boolean {
    const r = this.relics.find((x) => x.id === relicId);
    if (!r) return false;
    const fromNode = this.nodes.find((n) => n.id === r.nodeId);
    const toNode = this.nodes.find((n) => n.id === targetNodeId);
    if (!fromNode || !toNode || fromNode.id === toNode.id) return false;

    r.fromNodeId = r.nodeId;
    r.targetNodeId = toNode.id;
    r.moveProgress = 0;
    r.status = 'moving';
    this.relicTrails.push({
      fromX: fromNode.x,
      fromY: fromNode.y,
      toX: toNode.x,
      toY: toNode.y,
      color: r.color,
      ttl: 2.2,
      maxTtl: 2.2,
    });
    this.emitEvent({
      title: this.isEn() ? `Order · ${r.holderName} → ${toNode.name}` : `指令 · ${r.holderName} 前往 ${toNode.name}`,
      summary: this.isEn()
        ? `Directed [${r.shortCode}] ${r.holderName} to relocate toward ${toNode.name}.`
        : `已引导 [${r.shortCode}] ${r.holderName} 动身前往${toNode.name}。`,
      severity: 'news',
      nodeId: toNode.id,
      actorCode: r.shortCode,
      color: r.color,
    });
    return true;
  }

  interveneNode(nodeId: string, action: 'stabilize' | 'destabilize'): void {
    const node = this.nodes.find((n) => n.id === nodeId);
    if (!node) return;
    if (action === 'stabilize') {
      node.order = clamp(node.order + 20, 0, 100);
      node.shadow = clamp(node.shadow - 18, 0, 100);
      node.panic = clamp(node.panic - 15, 0, 100);
      this.addShockwave(node.id, '#38bdf8', this.isEn() ? 'Stabilize' : '稳控介入', 56);
      this.emitEvent({
        title: this.isEn() ? `Intervention · Stabilized ${node.name}` : `干预 · ${node.name}稳控`,
        summary: this.isEn()
          ? `Stabilized ${node.name}, boosting system order and absorbing local risk pressure.`
          : `已对${node.name}执行稳控介入，系统稳定度提升并缓释了风险热力。`,
        severity: 'news',
        nodeId: node.id,
      });
    } else {
      node.shadow = clamp(node.shadow + 22, 0, 100);
      node.panic = clamp(node.panic + 20, 0, 100);
      node.order = clamp(node.order - 15, 0, 100);
      this.addShockwave(node.id, '#f43f5e', this.isEn() ? 'Shock' : '风险冲击', 58);
      this.emitEvent({
        title: this.isEn() ? `Intervention · Shocked ${node.name}` : `干预 · ${node.name}风险冲击`,
        summary: this.isEn()
          ? `Injected risk shock at ${node.name}; volatility is propagating along connected nodes.`
          : `已对${node.name}施加风险冲击，波动正沿关联链路向周边节点扩散。`,
        severity: 'clash',
        nodeId: node.id,
      });
    }
  }

  private modifyMeter(meterId: string, delta: number): void {
    const def = this.scenario.meters.find((m) => m.id === meterId);
    if (!def) return;
    const cur = this.meterValues.get(meterId) ?? def.initial;
    this.meterValues.set(meterId, clamp(+(cur + delta).toFixed(1), def.min, def.max));
  }

  private recountFactionNodes(): void {
    const counts = new Map<string, number>();
    for (const n of this.nodes) {
      counts.set(n.dominantFactionId, (counts.get(n.dominantFactionId) ?? 0) + 1);
    }
    for (const f of this.factions) {
      f.controlledNodes = counts.get(f.id) ?? 0;
    }
  }

  buildEvalEnv(): Record<string, number> {
    let orderSum = 0;
    let shadowSum = 0;
    let panicSum = 0;
    for (const n of this.nodes) {
      orderSum += n.order;
      shadowSum += n.shadow;
      panicSum += n.panic;
    }
    const count = Math.max(1, this.nodes.length);

    const env: Record<string, number> = {
      day: this.day,
      week: Math.floor(this.day / DAYS_PER_WEEK),
      avg_order: orderSum / count,
      avg_shadow: shadowSum / count,
      avg_panic: panicSum / count,
      active_rules: this.activeRules.length,
      relic_transfers: this.totalRelicTransfers,
      seed_noise: this.currentSeedNoise,
    };

    for (const m of this.scenario.meters) {
      env[m.id] = this.meterValues.get(m.id) ?? m.initial;
    }

    if (this.scenario.ledger) {
      for (const st of this.scenario.ledger.stocks) {
        env[st.id] = this.stockValues.get(st.id) ?? st.initial;
      }
      for (const d of this.scenario.ledger.derived ?? []) {
        env[d.id] = this.derivedValues.get(d.id) ?? 0;
      }
    }

    for (const f of this.factions) {
      env[`power_${f.id}`] = f.power;
      env[`nodes_${f.id}`] = f.controlledNodes;
      env[`relics_${f.id}`] = this.relics.filter((r) => r.holderFactionId === f.id).length;
    }

    for (const r of this.relics) {
      env[`relic_${r.id}_transfers`] = r.transfers;
    }

    return env;
  }

  getSnapshot(): WorldLineSnapshot {
    const env = this.buildEvalEnv();
    const balanceRatio = clamp(Math.round(evaluateExpression(this.compiled.balanceExpr, env)), 0, 100);
    const factionById = new Map(this.factions.map((f) => [f.id, f]));
    const nodeById = new Map(this.nodes.map((n) => [n.id, n]));

    return {
      seed: this.seed,
      seedTraits: [...this.seedTraits],
      worldLineCode: this.worldLineCode,
      scenarioId: this.scenario.meta.id,
      scenarioName: this.scenario.meta.name,
      subtitle: this.scenario.meta.subtitle,
      dateLabel: this.formatDate(),
      day: this.day,
      paceMode: this.paceMode,
      balanceRatio,
      avgOrder: Math.round(env.avg_order),
      avgShadow: Math.round(env.avg_shadow),
      avgPanic: Math.round(env.avg_panic),
      meters: this.scenario.meters.map((m) => {
        const val = Math.round((this.meterValues.get(m.id) ?? m.initial) * 10) / 10;
        return {
          id: m.id,
          name: m.name,
          icon: m.icon,
          description: m.description,
          value: val,
          min: m.min,
          max: m.max,
          color: m.color,
          unit: m.unit,
          warning: m.warningThreshold !== undefined ? val >= m.warningThreshold : false,
        };
      }),
      factions: this.factions.map((f) => ({ ...f })),
      relics: this.relics.map((r) => ({
        id: r.id,
        name: r.name,
        shortCode: r.shortCode,
        color: r.color,
        holderFactionId: r.holderFactionId,
        holderFactionName: factionById.get(r.holderFactionId)?.shortName ?? r.holderFactionId,
        holderName: r.holderName,
        nodeId: r.nodeId,
        nodeName: nodeById.get(r.nodeId)?.name ?? r.nodeId,
        status: r.status,
        transfers: r.transfers,
      })),
      activeRules: [...this.activeRules],
      relationships: this.relationships.map((r) => ({ ...r })),
      ledger: this.buildLedgerSnapshot(),
      latestNews: this.latestNews,
      ending: this.ending ? { ...this.ending } : null,
    };
  }

  private buildLedgerSnapshot(): LedgerSnapshot | undefined {
    const ledger = this.scenario.ledger;
    if (!ledger) return undefined;
    return {
      title: ledger.title,
      summary: ledger.summary,
      stocks: ledger.stocks.map((st) => {
        const value = round2(this.stockValues.get(st.id) ?? st.initial);
        const breached =
          st.threshold !== undefined
            ? st.thresholdDirection === 'above'
              ? value >= st.threshold
              : value <= st.threshold
            : false;
        return {
          id: st.id,
          name: st.name,
          unit: st.unit,
          value,
          initial: st.initial,
          lastDelta: round2(this.stockLastDeltas.get(st.id) ?? 0),
          dailyDeltaExpr: st.dailyDeltaExpr,
          formulaNote: st.formulaNote,
          threshold: st.threshold,
          thresholdDirection: st.thresholdDirection,
          breached,
          color: st.color ?? '#f5f5f5',
        };
      }),
      derived: (ledger.derived ?? []).map((d) => ({
        id: d.id,
        name: d.name,
        unit: d.unit,
        value: round2(this.derivedValues.get(d.id) ?? 0),
        expr: d.expr,
        formulaNote: d.formulaNote,
      })),
      triggeredIds: [...this.ledgerTriggeredIds],
      lastDayTrace: [...this.lastLedgerTrace],
    };
  }
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

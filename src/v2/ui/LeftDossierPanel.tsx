import React from 'react';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  ExternalLink,
  Flame,
  FlaskConical,
  Layers,
  MapPin,
  Navigation,
  Search,
  Shield,
  Target,
  Zap,
} from 'lucide-react';
import { useI18n } from '../i18n';
import type {
  NodeKind,
  RuntimeFaction,
  RuntimeNode,
  RuntimeRelic,
  TimelineEvent,
  WorldLineSnapshot,
  WorldScenario,
} from '../types';

interface LeftDossierPanelProps {
  scenario: WorldScenario;
  snapshot: WorldLineSnapshot;
  node: RuntimeNode | null;
  relic: RuntimeRelic | null;
  factions: RuntimeFaction[];
  nodes: RuntimeNode[];
  relics: RuntimeRelic[];
  neighborIds: string[];
  events: TimelineEvent[];
  onBackToOverview: () => void;
  onSelectNode: (nodeId: string) => void;
  onSelectRelic: (relicId: string) => void;
  onInterveneNode: (nodeId: string, action: 'stabilize' | 'destabilize') => void;
  onDirectRelic: (relicId: string, targetNodeId: string) => void;
  onOpenAnalytics: () => void;
  onHoverChange: (hovered: boolean) => void;
}

/**
 * Tier-3 Domain-Neutral Structural Fallback Dictionary.
 * Pure topology/system-dynamics roles that NEVER leak corporate/finance jargon into unrelated worlds.
 */
const NEUTRAL_NODE_KIND_META_ZH: Record<NodeKind, { label: string; tip: string }> = {
  hq: { label: '核心决策节点', tip: '所属阵营的核心中枢，直接影响全局协同与资源调度效率。' },
  hub: { label: '高权传导枢纽', tip: '多条关键链路的交汇点，此处的波动极易向全局产生连锁外溢。' },
  residential: { label: '群体覆盖节点', tip: '高密度聚集区，风险升温会迅速放大波动并沿邻近链路扩散。' },
  industrial: { label: '基础支撑节点', tip: '提供关键资源、供给或持续运作能力的基础设施支点。' },
  secret: { label: '关键策源 / 隐蔽节点', tip: '低可见度但高杠杆的关键节点，常作为突发变量或局势转向的策源地。' },
  military: { label: '强力控制节点', tip: '具备强约束与硬介入能力的关键支点，对防线与秩序具有决定性影响。' },
};

const NEUTRAL_NODE_KIND_META_EN: Record<NodeKind, { label: string; tip: string }> = {
  hq: { label: 'Core Decision Hub', tip: 'Command center of its controlling faction; drives coordination and strategic execution.' },
  hub: { label: 'High-Leverage Conduit', tip: 'Crossroads of multiple causal pathways; volatility here cascades rapidly across the graph.' },
  residential: { label: 'Mass Sentiment Zone', tip: 'High-density sentiment/population zone where shocks amplify quickly to neighbors.' },
  industrial: { label: 'Infrastructure Backbone', tip: 'Foundational supply, capacity, or operational anchor sustaining the system.' },
  secret: { label: 'Catalyst / Hidden Node', tip: 'Low-visibility, high-leverage pivot where unexpected shifts often originate.' },
  military: { label: 'Hard Enforcement Anchor', tip: 'Hard-constraint or institutional control point with decisive authority over stability.' },
};

function resolveNodeSemantics(node: RuntimeNode, scenario: WorldScenario, isEn: boolean): { label: string; tip: string } {
  const scenarioDict = scenario.nodeKindLabels?.[node.kind];
  const fallback = (isEn ? NEUTRAL_NODE_KIND_META_EN : NEUTRAL_NODE_KIND_META_ZH)[node.kind];
  return {
    label: node.roleLabel || scenarioDict?.label || fallback.label,
    tip: node.description || scenarioDict?.tip || fallback.tip,
  };
}

export const LeftDossierPanel: React.FC<LeftDossierPanelProps> = ({
  scenario,
  snapshot,
  node,
  relic,
  factions,
  nodes,
  relics,
  neighborIds,
  events,
  onBackToOverview,
  onSelectNode,
  onSelectRelic,
  onInterveneNode,
  onDirectRelic,
  onOpenAnalytics,
  onHoverChange,
}) => {
  const { isEn, L } = useI18n();
  const factionById = new Map(factions.map((f) => [f.id, f]));
  const nodeById = new Map(nodes.map((n) => [n.id, n]));
  const isDetailMode = Boolean(node || relic);

  const hotspotNodes = [...nodes].sort((a, b) => b.shadow - a.shadow).slice(0, 4);

  return (
    <aside
      aria-label="左侧态势总览与节点档案"
      onMouseEnter={() => onHoverChange(true)}
      onMouseLeave={() => onHoverChange(false)}
      className="absolute top-16 left-3 bottom-20 z-20 w-76 border flex flex-col overflow-hidden text-xs"
      style={{
        backgroundColor: 'rgba(10, 10, 10, 0.94)',
        borderColor: relic ? relic.color : 'var(--border-strong)',
      }}
    >
      {/* DEFAULT PERMANENT OVERVIEW MODE */}
      {!isDetailMode && (
        <>
          <div
            className="px-3.5 py-2.5 border-b flex items-center justify-between gap-2 shrink-0"
            style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--surface-raised)' }}
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <Activity className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text-primary)' }} />
              <span className="font-semibold text-xs truncate" style={{ color: 'var(--text-primary)' }}>
                {L('全局态势总览', 'Worldline Overview')}
              </span>
            </div>
            <button
              type="button"
              onClick={onOpenAnalytics}
              className="gb-primary-btn px-2.5 py-1 text-[10px] font-semibold flex items-center gap-1 cursor-pointer shrink-0"
            >
              <FlaskConical className="w-3 h-3" />
              <span>{L('压力测试', 'Stress Test')}</span>
            </button>
          </div>

          <div className="flex-1 overflow-y-auto genesis-scroll p-3 space-y-4">
            {/* 1. Core Risk & Momentum Gauges */}
            <section className="space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  {L('核心推演指标', 'Trajectory Meters')}
                </span>
                <span className="font-mono text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  Day {snapshot.day}
                </span>
              </div>
              <div className="space-y-2 p-2.5 rounded-lg border" style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}>
                {snapshot.meters.map((m) => (
                  <div key={m.id} className="space-y-1" title={m.description}>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="truncate font-medium" style={{ color: 'var(--text-primary)' }}>
                        {m.name}
                      </span>
                      <span className="font-mono font-bold shrink-0 ml-2" style={{ color: m.color }}>
                        {Math.round(m.value)}%
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: 'rgba(148,163,184,0.16)' }}>
                      <div
                        className="h-full transition-all duration-300"
                        style={{ width: `${Math.min(100, Math.round(m.value))}%`, backgroundColor: m.color }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* 2. Key Strategic Levers / Assets */}
            {relics.length > 0 && (
              <section className="space-y-1.5">
                <div className="font-semibold flex items-center gap-1.5 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                  <Zap className="w-3.5 h-3.5" style={{ color: '#facc15' }} />
                  <span>{L(`核心焦点载体 (${relics.length})`, `Key Strategic Levers (${relics.length})`)}</span>
                </div>
                <div className="space-y-1.5">
                  {relics.map((r) => {
                    const fac = factionById.get(r.holderFactionId);
                    const loc = nodeById.get(r.nodeId);
                    return (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => onSelectRelic(r.id)}
                        className="w-full text-left p-2 rounded-lg border space-y-1 cursor-pointer transition-colors hover:border-sky-400"
                        style={{ backgroundColor: 'var(--bg-input)', borderColor: `${r.color}44` }}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="font-bold text-[11px] truncate" style={{ color: r.color }}>
                            [{r.shortCode}] {r.name}
                          </span>
                          <span className="text-[10px] shrink-0" style={{ color: fac?.color ?? 'var(--text-muted)' }}>
                            {fac?.shortName}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[10px]" style={{ color: 'var(--text-muted)' }}>
                          <span className="truncate">{r.holderName}</span>
                          <span className="shrink-0 ml-1">@ {loc?.name ?? r.nodeId}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {/* 3. Top High-Risk Nodes */}
            <section className="space-y-1.5">
              <div className="font-semibold flex items-center gap-1.5 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                <Target className="w-3.5 h-3.5" style={{ color: '#f43f5e' }} />
                <span>{L('高风险热点节点（点击聚焦）', 'High-Risk Hotspots (Click to Focus)')}</span>
              </div>
              <div className="space-y-1.5">
                {hotspotNodes.map((n) => {
                  const owner = factionById.get(n.dominantFactionId);
                  return (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => onSelectNode(n.id)}
                      className="w-full text-left p-2 rounded-lg border flex items-center justify-between gap-2 cursor-pointer transition-colors hover:border-sky-400"
                      style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-[11px] truncate" style={{ color: 'var(--text-primary)' }}>
                          {n.name}
                        </div>
                        <div className="text-[10px] flex items-center gap-1.5" style={{ color: 'var(--text-muted)' }}>
                          <span style={{ color: owner?.color }}>{owner?.shortName}</span>
                          <span>· {L('稳定', 'Stab')} {Math.round(n.order)}%</span>
                        </div>
                      </div>
                      <span
                        className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0"
                        style={{
                          backgroundColor: n.shadow >= 60 ? 'rgba(244,63,94,0.2)' : 'rgba(148,163,184,0.14)',
                          color: n.shadow >= 60 ? '#fb7185' : 'var(--text-secondary)',
                        }}
                      >
                        {L('风险', 'Risk')} {Math.round(n.shadow)}%
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* 4. Auditable Grounding Evidence Citations (when generated via Live Research Theater) */}
            {scenario.meta.evidenceSources && scenario.meta.evidenceSources.length > 0 && (
              <section className="space-y-1.5">
                <div className="font-semibold flex items-center gap-1.5 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                  <Search className="w-3.5 h-3.5" style={{ color: '#38bdf8' }} />
                  <span>{L(`建模采信情报来源 (${scenario.meta.evidenceSources.length})`, `Grounded Sources (${scenario.meta.evidenceSources.length})`)}</span>
                </div>
                <div className="space-y-1.5">
                  {scenario.meta.evidenceSources.slice(0, 6).map((ev) => (
                    <div
                      key={ev.id}
                      className="p-2 rounded-lg border space-y-0.5"
                      style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                    >
                      <div className="flex items-start justify-between gap-1.5">
                        <span className="font-medium text-[11px] leading-snug line-clamp-2" style={{ color: 'var(--text-primary)' }}>
                          {ev.title}
                        </span>
                        {ev.url && (
                          <a
                            href={ev.url}
                            target="_blank"
                            rel="noreferrer"
                            title="查看公开情报原文"
                            className="shrink-0 mt-0.5 hover:opacity-80"
                            style={{ color: '#38bdf8' }}
                          >
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                      <div className="text-[10px] font-mono flex items-center justify-between" style={{ color: 'var(--text-muted)' }}>
                        <span className="truncate">{ev.source}</span>
                        <span className="shrink-0 ml-1">{ev.publishedAt}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>

          <div
            className="px-3 py-2 border-t text-[10px] flex items-center justify-between shrink-0"
            style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--surface-base)', color: 'var(--text-muted)' }}
          >
            <span>{L('点地图任意节点/焦点查详档', 'Click any node or lever to inspect')}</span>
            <span className="font-mono">Seed #{snapshot.seed}</span>
          </div>
        </>
      )}

      {/* NODE DETAIL DOSSIER */}
      {node && (() => {
        const owner = factionById.get(node.dominantFactionId);
        const kindMeta = resolveNodeSemantics(node, scenario, isEn);
        const hereRelics = relics.filter((r) => r.nodeId === node.id);
        const localEvents = [...events].reverse().filter((e) => e.nodeId === node.id).slice(0, 8);
        const neighbors = neighborIds.map((id) => nodeById.get(id)).filter((x): x is RuntimeNode => Boolean(x));

        return (
          <>
            <div className="px-3.5 py-2.5 border-b space-y-1.5 shrink-0" style={{ borderColor: 'var(--border-subtle)' }}>
              <button
                type="button"
                onClick={onBackToOverview}
                className="text-[11px] font-medium flex items-center gap-1 cursor-pointer hover:text-sky-400"
                style={{ color: 'var(--text-secondary)' }}
              >
                <ArrowLeft className="w-3 h-3" />
                <span>{L('返回全局态势总览', 'Back to Overview')}</span>
              </button>
              <div className="flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 shrink-0" style={{ color: owner?.color ?? '#38bdf8' }} />
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded" style={{ backgroundColor: 'var(--bg-input)', color: 'var(--text-secondary)' }}>
                  {kindMeta.label}
                </span>
                <span className="text-[10px] font-mono" style={{ color: 'var(--text-muted)' }}>
                  {L('权重规模', 'Weight')} {node.populationK}K
                </span>
              </div>
              <h2 className="text-base font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                {node.name}
              </h2>
            </div>

            <div className="flex-1 overflow-y-auto genesis-scroll p-3.5 space-y-4">
              <p className="text-[11px] leading-relaxed p-2.5 rounded-lg border" style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}>
                {kindMeta.tip}
              </p>

              {owner && (
                <div className="p-2.5 rounded-lg border space-y-1" style={{ backgroundColor: 'var(--bg-input)', borderColor: `${owner.color}44` }}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] shrink-0" style={{ color: 'var(--text-muted)' }}>{L('当前主导方', 'Controller')}</span>
                    <span className="font-semibold flex items-center gap-1.5 truncate" style={{ color: owner.color }}>
                      <span className="w-2 h-2 rounded-sm shrink-0" style={{ backgroundColor: owner.color }} />
                      <span className="truncate">{owner.name}</span>
                    </span>
                  </div>
                  <p className="text-[11px] leading-snug" style={{ color: 'var(--text-muted)' }}>
                    {owner.description}
                  </p>
                </div>
              )}

              {/* 3 Domain-Agnostic Status Bars */}
              <div className="space-y-2">
                {[
                  { label: L('系统稳定度', 'Stability'), val: node.order, color: '#38bdf8' },
                  { label: `${scenario.meta.shadowLabel}${L('（≥68% 易主）', ' (≥68% flips)')}`, val: node.shadow, color: '#f43f5e' },
                  { label: L('波动恐慌指数', 'Volatility / Panic'), val: node.panic, color: '#facc15' },
                ].map((bar) => (
                  <div key={bar.label} className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span style={{ color: 'var(--text-secondary)' }}>{bar.label}</span>
                      <span className="font-mono font-bold" style={{ color: bar.color }}>
                        {Math.round(bar.val)}%
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: 'rgba(148,163,184,0.16)' }}>
                      <div className="h-full" style={{ width: `${Math.round(bar.val)}%`, backgroundColor: bar.color }} />
                    </div>
                  </div>
                ))}
              </div>

              {/* Key Levers Currently At This Node */}
              <div className="space-y-1.5">
                <div className="font-semibold flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
                  <Layers className="w-3.5 h-3.5" />
                  <span>{L(`当前驻留核心焦点 (${hereRelics.length})`, `Levers Here (${hereRelics.length})`)}</span>
                </div>
                {hereRelics.length === 0 ? (
                  <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    {L('此刻无关键焦点载体停留于此节点。', 'No strategic levers currently stationed at this node.')}
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {hereRelics.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => onSelectRelic(r.id)}
                        className="w-full p-2 rounded-lg border flex items-center justify-between cursor-pointer hover:border-sky-400"
                        style={{ backgroundColor: 'var(--bg-input)', borderColor: `${r.color}55` }}
                      >
                        <span className="font-semibold truncate" style={{ color: r.color }}>
                          [{r.shortCode}] {r.holderName}
                        </span>
                        <span className="text-[10px] shrink-0" style={{ color: 'var(--text-muted)' }}>
                          查看详情 →
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Connected Nodes */}
              <div className="space-y-1.5">
                <div className="font-semibold flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
                  <Navigation className="w-3.5 h-3.5" />
                  <span>{L('直接传导节点', 'Connected Nodes')}</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {neighbors.map((nb) => (
                    <button
                      key={nb.id}
                      type="button"
                      onClick={() => onSelectNode(nb.id)}
                      className="px-2 py-1 rounded border text-[11px] cursor-pointer hover:border-sky-400"
                      style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                    >
                      {nb.name}
                    </button>
                  ))}
                </div>
              </div>

              {/* Local Event History */}
              <div className="space-y-1.5">
                <div className="font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  {L(`节点演进记录 (${localEvents.length})`, `Local Event Log (${localEvents.length})`)}
                </div>
                {localEvents.length === 0 ? (
                  <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    {L('此节点暂未发生重大转折事件。', 'No major turning events recorded here yet.')}
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {localEvents.map((ev) => (
                      <div key={ev.id} className="p-2 rounded border space-y-0.5" style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}>
                        <div className="flex justify-between gap-1 text-[10px]">
                          <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>{ev.title}</span>
                          <span className="font-mono shrink-0" style={{ color: 'var(--text-muted)' }}>{ev.dateLabel.replace(/^\d+年/, '')}</span>
                        </div>
                        <p className="text-[11px] leading-snug" style={{ color: 'var(--text-muted)' }}>{ev.summary}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Direct Intervention Footer */}
            <div className="p-3 border-t flex gap-2 shrink-0" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'rgba(7, 11, 20, 0.85)' }}>
              <button
                type="button"
                onClick={() => onInterveneNode(node.id, 'stabilize')}
                className="flex-1 py-2 rounded-lg border font-semibold flex items-center justify-center gap-1.5 cursor-pointer hover:border-sky-400"
                style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-strong)', color: '#38bdf8' }}
              >
                <Shield className="w-3.5 h-3.5" />
                <span>{L('稳控介入', 'Stabilize')}</span>
              </button>
              <button
                type="button"
                onClick={() => onInterveneNode(node.id, 'destabilize')}
                className="flex-1 py-2 rounded-lg border font-semibold flex items-center justify-center gap-1.5 cursor-pointer hover:border-rose-400"
                style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-strong)', color: '#f43f5e' }}
              >
                <Flame className="w-3.5 h-3.5" />
                <span>{L('施加冲击', 'Destabilize')}</span>
              </button>
            </div>
          </>
        );
      })()}

      {/* KEY LEVER / ASSET DETAIL DOSSIER */}
      {relic && (() => {
        const holderFac = factionById.get(relic.holderFactionId);
        const curNode = nodeById.get(relic.nodeId);
        const destNode = nodeById.get(relic.targetNodeId);
        const sideMeter = relic.sideEffectMeterId
          ? scenario.meters.find((m) => m.id === relic.sideEffectMeterId)
          : undefined;
        const neighbors = neighborIds.map((id) => nodeById.get(id)).filter((x): x is RuntimeNode => Boolean(x));
        const personalEvents = [...events]
          .reverse()
          .filter((e) => e.actorCode === relic.shortCode || e.title.includes(relic.shortCode) || e.summary.includes(relic.name))
          .slice(0, 8);

        return (
          <>
            <div className="px-3.5 py-2.5 border-b space-y-1.5 shrink-0" style={{ borderColor: 'var(--border-subtle)' }}>
              <button
                type="button"
                onClick={onBackToOverview}
                className="text-[11px] font-medium flex items-center gap-1 cursor-pointer hover:text-sky-400"
                style={{ color: 'var(--text-secondary)' }}
              >
                <ArrowLeft className="w-3 h-3" />
                <span>{L('返回全局态势总览', 'Back to Overview')}</span>
              </button>
              <div className="flex items-center gap-1.5">
                <span
                  className="font-mono font-bold text-[11px] px-1.5 py-0.5 rounded border"
                  style={{ borderColor: relic.color, color: relic.color, backgroundColor: `${relic.color}18` }}
                >
                  {relic.shortCode}
                </span>
                <span className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                  {relic.name}
                </span>
              </div>
              <h2 className="text-base font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                {relic.holderName}
              </h2>
            </div>

            <div className="flex-1 overflow-y-auto genesis-scroll p-3.5 space-y-4">
              <p className="text-[11px] leading-relaxed p-2.5 rounded-lg border" style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}>
                {relic.description}
              </p>

              <div className="grid grid-cols-2 gap-2">
                <div className="p-2.5 rounded-lg border space-y-1" style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}>
                  <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>当前持有阵营</div>
                  <div className="font-bold flex items-center gap-1.5" style={{ color: holderFac?.color ?? '#f8fafc' }}>
                    <span className="w-2 h-2 rounded-sm" style={{ backgroundColor: holderFac?.color }} />
                    <span>{holderFac?.shortName ?? relic.holderFactionId}</span>
                  </div>
                </div>
                <div className="p-2.5 rounded-lg border space-y-1" style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}>
                  <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>权重加成 / 易主</div>
                  <div className="font-mono font-bold" style={{ color: relic.color }}>
                    +{relic.powerBonus} · 易主 {relic.transfers} 次
                  </div>
                </div>
              </div>

              <div className="p-2.5 rounded-lg border space-y-1.5" style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}>
                <div className="flex items-center justify-between">
                  <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>当前部署位置</span>
                  <span className="text-[10px] font-mono" style={{ color: relic.status === 'moving' ? '#facc15' : '#34d399' }}>
                    {relic.status === 'moving' ? '调动中' : '驻留生效中'}
                  </span>
                </div>
                {curNode && (
                  <button
                    type="button"
                    onClick={() => onSelectNode(curNode.id)}
                    className="w-full text-left flex items-center justify-between text-xs font-semibold cursor-pointer hover:text-sky-400"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    <span className="flex items-center gap-1.5 min-w-0">
                      <MapPin className="w-3.5 h-3.5 shrink-0" style={{ color: '#38bdf8' }} />
                      <span className="truncate">
                        {curNode.name}
                        {relic.status === 'moving' && destNode && destNode.id !== curNode.id ? ` → ${destNode.name}` : ''}
                      </span>
                    </span>
                    <span className="text-[10px] whitespace-nowrap shrink-0 ml-1" style={{ color: 'var(--text-muted)' }}>看节点 →</span>
                  </button>
                )}
              </div>

              {sideMeter && relic.sideEffectPerWeek && (
                <div className="p-2.5 rounded-lg border flex items-center justify-between" style={{ backgroundColor: `${sideMeter.color}14`, borderColor: `${sideMeter.color}55` }}>
                  <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                    持续传导：{sideMeter.name}
                  </span>
                  <span className="font-mono font-bold" style={{ color: sideMeter.color }}>
                    {relic.sideEffectPerWeek > 0 ? `+${relic.sideEffectPerWeek}` : relic.sideEffectPerWeek}/周
                  </span>
                </div>
              )}

              <div className="space-y-1.5">
                <div className="font-semibold flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
                  <Target className="w-3.5 h-3.5" style={{ color: relic.color }} />
                  <span>调度至关联节点（测试连锁交锋）</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {neighbors.map((nb) => (
                    <button
                      key={nb.id}
                      type="button"
                      onClick={() => onDirectRelic(relic.id, nb.id)}
                      className="px-2 py-1 rounded border text-[11px] flex items-center gap-1 cursor-pointer hover:border-amber-400"
                      style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                    >
                      <ArrowRight className="w-3 h-3" style={{ color: relic.color }} />
                      <span>{nb.name}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  流转与演进记录 ({personalEvents.length})
                </div>
                {personalEvents.length === 0 ? (
                  <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    暂未触发正面博弈或控制权转移。
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {personalEvents.map((ev) => (
                      <div key={ev.id} className="p-2 rounded border space-y-0.5" style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}>
                        <div className="flex justify-between gap-1 text-[10px]">
                          <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>{ev.title}</span>
                          <span className="font-mono shrink-0" style={{ color: 'var(--text-muted)' }}>{ev.dateLabel.replace(/^\d+年/, '')}</span>
                        </div>
                        <p className="text-[11px] leading-snug" style={{ color: 'var(--text-muted)' }}>{ev.summary}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </>
        );
      })()}
    </aside>
  );
};

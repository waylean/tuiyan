import React, { useRef } from 'react';
import { Calculator, Code2, Download, GitCompare, Network, Upload } from 'lucide-react';
import { formatExprForHuman } from '../human-expr';
import { useI18n } from '../i18n';
import type { TimelineEvent, WorldLineSnapshot, WorldScenario } from '../types';

export type FeedTab = 'feed' | 'ledger' | 'relations' | 'reality' | 'schema';

interface RightSignalFeedPanelProps {
  scenario: WorldScenario;
  snapshot: WorldLineSnapshot;
  events: TimelineEvent[];
  feedTab: FeedTab;
  hoverPaused: boolean;
  onFeedTabChange: (tab: FeedTab) => void;
  onHoverChange: (hovered: boolean) => void;
  onSelectNode: (nodeId: string) => void;
  onStepToDay: (targetDay: number) => void;
  onExportScenario: () => void;
  onImportScenario: (file: File) => void;
  shortMeterLabel: (name: string) => string;
}

export const RightSignalFeedPanel: React.FC<RightSignalFeedPanelProps> = ({
  scenario,
  snapshot,
  events,
  feedTab,
  hoverPaused,
  onFeedTabChange,
  onHoverChange,
  onSelectNode,
  onStepToDay,
  onExportScenario,
  onImportScenario,
  shortMeterLabel,
}) => {
  const { L } = useI18n();
  const fileInputRef = useRef<HTMLInputElement>(null);

  return (
    <aside
      aria-label={L('精选因果事件流', 'Causal event stream')}
      onMouseEnter={() => onHoverChange(true)}
      onMouseLeave={() => onHoverChange(false)}
      className="absolute top-16 right-3 bottom-20 z-20 w-72 border flex flex-col overflow-hidden"
      style={{
        backgroundColor: 'rgba(10, 10, 10, 0.94)',
        borderColor: hoverPaused ? 'var(--border-focus)' : 'var(--border-strong)',
      }}
    >
      {/* Faction Power Bars + Hover-Pause Status */}
      <div className="px-3 py-2.5 border-b space-y-2 shrink-0" style={{ borderColor: 'var(--border-subtle)' }}>
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="font-semibold truncate" style={{ color: 'var(--text-secondary)' }}>
              {L('势力消长', 'Factions')}
            </span>
            {hoverPaused && (
              <span
                className="text-[10px] px-1.5 py-0.5 rounded shrink-0 whitespace-nowrap"
                style={{ backgroundColor: 'rgba(56,189,248,0.18)', color: '#38bdf8' }}
              >
                {L('阅读暂停中', 'Paused')}
              </span>
            )}
          </div>
          <div
            className="flex items-center justify-between gap-1 pt-1.5 border-t"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <button
              type="button"
              onClick={() => onFeedTabChange('feed')}
              className="px-1.5 py-0.5 rounded text-[10px] whitespace-nowrap cursor-pointer"
              style={{
                backgroundColor: feedTab === 'feed' ? 'var(--bg-panel-elevated)' : 'transparent',
                color: feedTab === 'feed' ? 'var(--accent-primary)' : 'var(--text-muted)',
              }}
            >
              {L('事件', 'Feed')}
            </button>
            {snapshot.ledger && (
              <button
                type="button"
                onClick={() => onFeedTabChange('ledger')}
                className="px-1.5 py-0.5 rounded text-[10px] whitespace-nowrap flex items-center gap-0.5 cursor-pointer"
                style={{
                  backgroundColor: feedTab === 'ledger' ? 'var(--surface-inverted)' : 'transparent',
                  color: feedTab === 'ledger' ? 'var(--accent-ink)' : 'var(--text-muted)',
                }}
              >
                <Calculator className="w-3 h-3 shrink-0" />
                <span>{L('账本', 'Ledger')}</span>
              </button>
            )}
            {snapshot.relationships.length > 0 && (
              <button
                type="button"
                onClick={() => onFeedTabChange('relations')}
                className="px-1.5 py-0.5 rounded text-[10px] whitespace-nowrap flex items-center gap-0.5 cursor-pointer"
                style={{
                  backgroundColor: feedTab === 'relations' ? 'rgba(245, 158, 11, 0.2)' : 'transparent',
                  color: feedTab === 'relations' ? '#fbbf24' : 'var(--text-muted)',
                }}
              >
                <Network className="w-3 h-3 shrink-0" />
                <span>{L('关系', 'Links')}</span>
              </button>
            )}
            {scenario.realityTimeline && scenario.realityTimeline.length > 0 && (
              <button
                type="button"
                onClick={() => onFeedTabChange('reality')}
                className="px-1.5 py-0.5 rounded text-[10px] whitespace-nowrap flex items-center gap-0.5 cursor-pointer"
                style={{
                  backgroundColor: feedTab === 'reality' ? `${scenario.meta.themeAccent}26` : 'transparent',
                  color: feedTab === 'reality' ? scenario.meta.themeAccent : 'var(--text-muted)',
                }}
              >
                <GitCompare className="w-3 h-3 shrink-0" />
                <span>{L('现实', 'Real')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onFeedTabChange('schema')}
              className="px-1.5 py-0.5 rounded text-[10px] whitespace-nowrap flex items-center gap-0.5 cursor-pointer"
              style={{
                backgroundColor: feedTab === 'schema' ? 'var(--bg-panel-elevated)' : 'transparent',
                color: feedTab === 'schema' ? 'var(--accent-primary)' : 'var(--text-muted)',
              }}
            >
              <Code2 className="w-3 h-3 shrink-0" />
              <span>JSON</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-x-2.5 gap-y-1.5">
          {snapshot.factions.map((f) => (
            <div key={f.id} className="space-y-0.5">
              <div className="flex items-center justify-between text-[10px]">
                <span className="truncate font-medium" style={{ color: f.color }}>
                  {f.shortName}
                </span>
                <span className="font-mono" style={{ color: 'var(--text-muted)' }}>
                  {Math.round(f.power)}
                </span>
              </div>
              <div className="h-1 rounded-full overflow-hidden" style={{ backgroundColor: 'rgba(148,163,184,0.16)' }}>
                <div className="h-full" style={{ width: `${Math.min(100, Math.round(f.power))}%`, backgroundColor: f.color }} />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Signal-Only Causal Event Feed */}
      <div className="flex-1 overflow-y-auto genesis-scroll p-2.5 space-y-2 text-xs">
        {feedTab === 'feed' ? (
          [...events]
            .reverse()
            .slice(0, 20)
            .map((ev) => {
              const isClash = ev.severity === 'clash';
              const isTurning = ev.severity === 'turning' || ev.severity === 'rule';
              return (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => {
                    if (ev.nodeId) {
                      onSelectNode(ev.nodeId);
                    }
                  }}
                  className="w-full text-left p-2.5 rounded-lg border space-y-1 cursor-pointer transition-colors hover:border-slate-400"
                  style={{
                    backgroundColor: isClash || isTurning ? 'rgba(18, 28, 48, 0.85)' : 'rgba(11, 17, 30, 0.65)',
                    borderColor:
                      ev.severity === 'ending'
                        ? 'var(--accent-gold)'
                        : isClash
                          ? 'rgba(244, 63, 94, 0.45)'
                          : isTurning
                            ? 'rgba(56, 189, 248, 0.45)'
                            : 'rgba(148, 163, 184, 0.14)',
                  }}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="font-semibold text-[11px] flex items-center gap-1 min-w-0" style={{ color: 'var(--text-primary)' }}>
                      {ev.actorCode && (
                        <span
                          className="font-mono text-[10px] px-1 rounded shrink-0"
                          style={{ backgroundColor: `${ev.color || '#38bdf8'}26`, color: ev.color || '#38bdf8' }}
                        >
                          {ev.actorCode}
                        </span>
                      )}
                      <span className="truncate">{ev.title}</span>
                    </span>
                    <span className="font-mono text-[10px] shrink-0" style={{ color: 'var(--text-muted)' }}>
                      {ev.dateLabel.replace(/^\d+年/, '')}
                    </span>
                  </div>
                  <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    {ev.summary}
                  </p>
                </button>
              );
            })
        ) : feedTab === 'ledger' && snapshot.ledger ? (
          <div className="space-y-2.5">
            <div
              className="p-2.5 border space-y-1"
              style={{ backgroundColor: 'var(--surface-raised)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="font-bold text-[11px] flex items-center justify-between gap-1.5" style={{ color: 'var(--text-primary)' }}>
                <span className="truncate">{snapshot.ledger.title}</span>
                <span className="gb-num text-[9px] px-1 border shrink-0" style={{ borderColor: 'var(--border-strong)', color: 'var(--accent-success)' }}>
                  AST
                </span>
              </div>
              <p className="text-[10px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                {snapshot.ledger.summary}
              </p>
            </div>

            {/* Live Physical Stocks */}
            <div className="space-y-1.5">
              {snapshot.ledger.stocks.map((st) => (
                <div
                  key={st.id}
                  className="p-2 border space-y-1"
                  style={{
                    backgroundColor: 'var(--surface-base)',
                    borderColor: st.breached ? 'var(--accent-danger)' : 'var(--border-subtle)',
                  }}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="font-semibold text-[11px] truncate" style={{ color: 'var(--text-primary)' }}>
                      {st.name}
                    </span>
                    <span className="gb-num font-bold text-xs shrink-0" style={{ color: st.breached ? 'var(--accent-danger)' : st.color }}>
                      {st.value} {st.unit}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[10px] gb-num" style={{ color: 'var(--text-muted)' }}>
                    <span>
                      {L('今日 Δ:', 'Daily Δ:')}{' '}
                      <strong style={{ color: st.lastDelta >= 0 ? 'var(--accent-success)' : 'var(--accent-danger)' }}>
                        {st.lastDelta >= 0 ? `+${st.lastDelta}` : st.lastDelta}
                      </strong>
                    </span>
                    {st.threshold !== undefined && (
                      <span style={{ color: st.breached ? 'var(--accent-danger)' : 'var(--text-muted)' }}>
                        {st.breached
                          ? L('⚠ 已破红线', '⚠ Breached')
                          : `${L('红线', 'Limit')} ${st.thresholdDirection === 'above' ? '≥' : '≤'}${st.threshold}`}
                      </span>
                    )}
                  </div>
                      <p
                        className="text-[10px] leading-snug"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {st.formulaNote}
                      </p>
                </div>
              ))}
            </div>

            {/* Derived Indicators */}
            {snapshot.ledger.derived.length > 0 && (
              <div className="space-y-1.5">
                {snapshot.ledger.derived.map((d) => (
                  <div
                    key={d.id}
                    className="p-2 border flex items-center justify-between gap-2"
                    style={{ backgroundColor: 'var(--surface-raised)', borderColor: 'var(--border-subtle)' }}
                    title={`公式: ${d.expr}\n${d.formulaNote}`}
                  >
                    <span className="text-[10px] font-medium truncate" style={{ color: 'var(--text-secondary)' }}>
                      {d.name}
                    </span>
                    <span className="gb-num font-bold text-xs shrink-0" style={{ color: 'var(--text-primary)' }}>
                      {d.value} {d.unit}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {/* Hand-Checkable Last-Day Audit Trace */}
            {snapshot.ledger.lastDayTrace.length > 0 && (
              <div className="space-y-1">
                <div className="text-[10px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                  Day {snapshot.ledger.lastDayTrace[0].day}{' '}
                  {L('逐式审计轨迹（可手算核验）', 'Step Audit Trace (Hand-Checkable)')}
                </div>
                {snapshot.ledger.lastDayTrace.map((tr) => (
                  <div
                    key={tr.stockId}
                    className="px-2 py-1 border text-[10px] gb-num flex items-center justify-between gap-1"
                    style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                  >
                    <span className="truncate">{tr.stockName}</span>
                    <span className="shrink-0">
                      {tr.before} {tr.delta >= 0 ? `+ ${tr.delta}` : `- ${Math.abs(tr.delta)}`} ={' '}
                      <strong style={{ color: 'var(--text-primary)' }}>{tr.after}</strong>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : feedTab === 'relations' ? (
          <div className="space-y-2">
            <div className="text-[10px] leading-snug px-1" style={{ color: 'var(--text-muted)' }}>
              {L(
                '关键人物与机构间的动态利益牵扯：一旦触及红线条件，关系会在推演中实时倒戈或裂变。',
                'Dynamic alliances and leverage links: once a threshold triggers, actors flip sides mid-simulation.'
              )}
            </div>
            {snapshot.relationships.map((rel) => {
              const badgeColor =
                rel.currentKind === 'ally'
                  ? '#76b900'
                  : rel.currentKind === 'rival'
                    ? '#f43f5e'
                    : rel.currentKind === 'leverage'
                      ? '#f59e0b'
                      : '#38bdf8';
              return (
                <div
                  key={rel.id}
                  className="p-2.5 rounded-lg border space-y-1.5"
                  style={{
                    backgroundColor: rel.flipped ? 'rgba(24, 34, 54, 0.92)' : 'rgba(11, 17, 30, 0.72)',
                    borderColor: rel.flipped ? badgeColor : 'rgba(148, 163, 184, 0.16)',
                  }}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span
                      className="text-[10px] font-bold px-1.5 py-0.5 rounded"
                      style={{ backgroundColor: `${badgeColor}24`, color: badgeColor }}
                    >
                      {rel.currentLabel}
                    </span>
                    {rel.flipped ? (
                      <span className="font-mono text-[10px] font-bold" style={{ color: '#facc15' }}>
                        Day {rel.flippedDay} {L('已倒戈', 'Flipped')}
                      </span>
                    ) : (
                      <span className="font-mono text-[10px]" style={{ color: 'var(--text-muted)' }}>
                        {L('待触发红线', 'Armed')}
                      </span>
                    )}
                  </div>
                  <div className="font-semibold text-[11px]" style={{ color: 'var(--text-primary)' }}>
                    {rel.fromActor} → {rel.toActor}
                  </div>
                  <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    {rel.flipped && rel.flipHeadline ? rel.flipHeadline : rel.description}
                  </p>
                  {!rel.flipped && rel.flipConditionExpr && (
                    <div className="text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
                      {L('倒戈红线：', 'Flip trigger: ')}
                      {formatExprForHuman(rel.flipConditionExpr, scenario)}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : feedTab === 'reality' && scenario.realityTimeline ? (
          <div className="space-y-2.5">
            {(() => {
              const timeline = scenario.realityTimeline;
              const reached = [...timeline].filter((m) => m.day <= snapshot.day);
              const anchor = reached[reached.length - 1] ?? timeline[0];
              return (
                <>
                  <div
                    className="p-2.5 rounded-lg border space-y-2"
                    style={{
                      backgroundColor: 'rgba(15, 23, 42, 0.88)',
                      borderColor: `${scenario.meta.themeAccent}55`,
                    }}
                  >
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="font-bold" style={{ color: scenario.meta.themeAccent }}>
                        {L(`现实基准 vs 种子 #${snapshot.seed}`, `Reality vs Seed #${snapshot.seed}`)}
                      </span>
                      <span className="font-mono" style={{ color: 'var(--text-muted)' }}>
                        Day {snapshot.day} · {snapshot.dateLabel.replace(/^\d+年/, '')}
                      </span>
                    </div>
                    {anchor?.realityMetrics && (
                      <div className="space-y-1.5">
                        {snapshot.meters.map((m) => {
                          const realVal = anchor.realityMetrics?.[m.id];
                          if (realVal === undefined) return null;
                          const simVal = Math.round(m.value);
                          const diff = simVal - realVal;
                          return (
                            <div key={m.id} className="space-y-0.5">
                              <div className="flex items-center justify-between text-[10px]">
                                <span style={{ color: m.color }}>{shortMeterLabel(m.name)}</span>
                                <span className="font-mono" style={{ color: 'var(--text-secondary)' }}>
                                  {L('现实', 'Real')} {realVal}% / {L('推演', 'Sim')} {simVal}%{' '}
                                  <strong style={{ color: diff >= 0 ? '#facc15' : '#38bdf8' }}>
                                    ({diff >= 0 ? `+${diff}` : diff}%)
                                  </strong>
                                </span>
                              </div>
                              <div className="relative h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: 'rgba(148,163,184,0.16)' }}>
                                <div
                                  className="absolute inset-y-0 left-0 opacity-40"
                                  style={{ width: `${realVal}%`, backgroundColor: '#ffffff' }}
                                />
                                <div className="h-full" style={{ width: `${simVal}%`, backgroundColor: m.color }} />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {timeline.map((m) => {
                    const isReached = snapshot.day >= m.day;
                    const isCurrent = anchor?.day === m.day;
                    return (
                      <div
                        key={`${m.day}_${m.title}`}
                        className="p-2.5 rounded-lg border space-y-1.5"
                        style={{
                          backgroundColor: isCurrent
                            ? 'rgba(20, 32, 52, 0.94)'
                            : isReached
                              ? 'rgba(12, 19, 34, 0.78)'
                              : 'rgba(8, 13, 24, 0.5)',
                          borderColor:
                            m.status === 'upcoming'
                              ? 'rgba(250, 204, 21, 0.45)'
                              : isCurrent
                                ? scenario.meta.themeAccent
                                : isReached
                                  ? 'rgba(148, 163, 184, 0.25)'
                                  : 'rgba(148, 163, 184, 0.12)',
                        }}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span
                            className="font-mono text-[10px] px-1.5 py-0.5 rounded"
                            style={{
                              backgroundColor:
                                m.status === 'upcoming'
                                  ? 'rgba(250, 204, 21, 0.16)'
                                  : isReached
                                    ? `${scenario.meta.themeAccent}22`
                                    : 'rgba(148, 163, 184, 0.12)',
                              color:
                                m.status === 'upcoming'
                                  ? '#facc15'
                                  : isReached
                                    ? scenario.meta.themeAccent
                                    : 'var(--text-muted)',
                            }}
                          >
                            Day {m.day} · {m.dateLabel.replace(/^\d+年/, '')}
                          </span>
                          {!isReached && !snapshot.ending && (
                            <button
                              type="button"
                              onClick={() => onStepToDay(m.day)}
                              className="text-[10px] px-1.5 py-0.5 rounded border cursor-pointer hover:border-sky-400"
                              style={{ borderColor: 'var(--border-subtle)', color: 'var(--accent-primary)' }}
                            >
                              {L('快进至此 →', 'Jump here →')}
                            </button>
                          )}
                        </div>
                        <div className="font-bold text-[11px]" style={{ color: 'var(--text-primary)' }}>
                          {m.title}
                        </div>
                        <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                          {m.summary}
                        </p>
                        {m.sourceNote && (
                          <div className="text-[10px] font-mono" style={{ color: 'var(--text-muted)' }}>
                            {L('信源：', 'Source: ')}
                            {m.sourceNote}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </>
              );
            })()}
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={onExportScenario}
                className="flex-1 py-1.5 rounded border flex items-center justify-center gap-1 cursor-pointer hover:border-sky-400"
                style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
              >
                <Download className="w-3 h-3" />
                <span>{L('导出', 'Export')}</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex-1 py-1.5 rounded border flex items-center justify-center gap-1 cursor-pointer hover:border-sky-400"
                style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
              >
                <Upload className="w-3 h-3" />
                <span>{L('导入', 'Import')}</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onImportScenario(f);
                  e.target.value = '';
                }}
              />
            </div>
            <pre
              className="p-2 rounded border text-[10px] overflow-x-auto leading-relaxed"
              style={{
                backgroundColor: 'var(--bg-input)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-secondary)',
                fontFamily: 'var(--font-mono)',
              }}
            >
              {JSON.stringify(scenario, null, 2)}
            </pre>
          </div>
        )}
      </div>
    </aside>
  );
};

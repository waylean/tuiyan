import React, { useState } from 'react';
import { Award, Check, Copy, Download, RotateCcw, X } from 'lucide-react';
import { useI18n } from '../i18n';
import type { TimelineEvent, WorldLineSnapshot } from '../types';

interface CaseFileModalProps {
  open: boolean;
  snapshot: WorldLineSnapshot;
  events: TimelineEvent[];
  onClose: () => void;
  onReplay: () => void;
  onExportJson: () => void;
}

export const CaseFileModal: React.FC<CaseFileModalProps> = ({
  open,
  snapshot,
  events,
  onClose,
  onReplay,
  onExportJson,
}) => {
  const { L } = useI18n();
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const keyEvents = events
    .filter((e) => e.severity === 'rule' || e.severity === 'clash' || e.severity === 'ending')
    .slice(-8);

  const shareText = [
    L(
      `【Tuiyan 推衍 · 平行世界线档案 · #${snapshot.worldLineCode} (Seed #${snapshot.seed})】`,
      `[Tuiyan · Worldline Dossier · #${snapshot.worldLineCode} (Seed #${snapshot.seed})]`
    ),
    L(
      `世界：${snapshot.scenarioName}（推演至 ${snapshot.dateLabel}，历时 ${snapshot.day} 天）`,
      `Scenario: ${snapshot.scenarioName} (${snapshot.dateLabel}, Day ${snapshot.day})`
    ),
    L(`种子初始特征：${snapshot.seedTraits.join(' · ')}`, `Seed traits: ${snapshot.seedTraits.join(' · ')}`),
    snapshot.ending
      ? L(`结局：${snapshot.ending.title} [${snapshot.ending.badge}]`, `Ending: ${snapshot.ending.title} [${snapshot.ending.badge}]`)
      : L('状态：演化中快照', 'Status: Live snapshot'),
    snapshot.ending ? L(`结语：${snapshot.ending.epilogue}`, `Summary: ${snapshot.ending.epilogue}`) : '',
    snapshot.activeRules.length > 0
      ? L(
          `玩家蝴蝶干预：${snapshot.activeRules.map((r) => `「${r.title}」`).join(' → ')}`,
          `Interventions: ${snapshot.activeRules.map((r) => `"${r.title}"`).join(' -> ')}`
        )
      : L('玩家未主动干预（纯 Seed 自然涌现世界线）', 'No manual shocks injected (baseline deterministic run)'),
    L(
      `终局态势：${snapshot.meters.map((m) => `${m.name} ${Math.round(m.value)}${m.unit ?? ''}`).join(' | ')}`,
      `Final Meters: ${snapshot.meters.map((m) => `${m.name} ${Math.round(m.value)}${m.unit ?? ''}`).join(' | ')}`
    ),
    L(
      '免责声明：仅用于研究与情景推演演示，不构成股票投资或赌球博彩建议。',
      'Disclaimer: Simulation for research/education only — NOT financial, trading, or betting advice.'
    ),
  ]
    .filter(Boolean)
    .join('\n');

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // ignore clipboard restrictions
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(4, 7, 13, 0.82)', backdropFilter: 'blur(5px)' }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="casefile-title"
        className="w-full max-w-2xl rounded-lg border shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        style={{
          backgroundColor: 'var(--bg-panel)',
          borderColor: snapshot.ending ? 'var(--accent-gold)' : 'var(--border-strong)',
        }}
      >
        {/* Top Banner */}
        <div
          className="px-6 py-4 border-b flex items-start justify-between gap-3"
          style={{
            borderColor: 'var(--border-subtle)',
            backgroundColor: 'var(--bg-panel-elevated)',
          }}
        >
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span
                className="text-[11px] font-mono px-2 py-0.5 rounded border"
                style={{
                  borderColor: 'var(--accent-gold)',
                  color: 'var(--accent-gold)',
                  backgroundColor: 'var(--bg-input)',
                }}
              >
                #{snapshot.worldLineCode}
              </span>
              {snapshot.ending && (
                <span
                  className="text-[11px] font-semibold px-2 py-0.5 rounded"
                  style={{ backgroundColor: 'var(--accent-gold)', color: '#080c14' }}
                >
                  {snapshot.ending.badge}
                </span>
              )}
            </div>
            <h2 id="casefile-title" className="text-lg font-bold flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
              <Award className="w-5 h-5 shrink-0" style={{ color: 'var(--accent-gold)' }} />
              <span>{snapshot.ending ? snapshot.ending.title : `${snapshot.scenarioName} · ${L('实时世界线档案', 'Worldline Dossier')}`}</span>
            </h2>
            <p className="text-xs font-mono" style={{ color: 'var(--text-muted)' }}>
              {snapshot.scenarioName} · Seed #{snapshot.seed} · {L('观测节点：', 'Checkpoint: ')}
              {snapshot.dateLabel} ({L(`第 ${snapshot.day} 天`, `Day ${snapshot.day}`)})
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded cursor-pointer hover:bg-slate-700/50"
            style={{ color: 'var(--text-muted)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5 overflow-y-auto genesis-scroll text-xs">
          {snapshot.ending && (
            <p
              className="p-3.5 rounded border text-sm leading-relaxed"
              style={{
                backgroundColor: 'var(--bg-input)',
                borderColor: 'rgba(250, 204, 21, 0.35)',
                color: 'var(--text-primary)',
              }}
            >
              {snapshot.ending.epilogue}
            </p>
          )}

          {/* Injected Fate Variables */}
          <section className="space-y-2">
            <h3 className="font-semibold" style={{ color: 'var(--text-secondary)' }}>
              {L(`本世界线关键干预法则（${snapshot.activeRules.length} 条）`, `Injected Interventions (${snapshot.activeRules.length})`)}
            </h3>
            {snapshot.activeRules.length === 0 ? (
              <div className="p-2.5 rounded border" style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
                {L(
                  '本样本未注入外部假设，完全由系统内置因果方程自主演化收束。',
                  'No external shocks injected — converged purely from baseline causal equations.'
                )}
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {snapshot.activeRules.map((r) => (
                  <div
                    key={r.id}
                    className="px-2.5 py-1.5 rounded border"
                    style={{
                      backgroundColor: 'var(--bg-input)',
                      borderColor: r.isCustom ? 'var(--accent-primary)' : 'var(--border-strong)',
                    }}
                  >
                    <span className="font-mono text-[10px] mr-1.5" style={{ color: 'var(--text-muted)' }}>
                      D{r.injectedDay}
                    </span>
                    <span className="font-medium" style={{ color: 'var(--text-primary)' }}>
                      {r.title}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Final Gauges & Factions */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <section className="space-y-2">
              <h3 className="font-semibold" style={{ color: 'var(--text-secondary)' }}>
                {L('核心张力终值', 'Final Trajectory Meters')}
              </h3>
              <div className="space-y-2 p-3 rounded border" style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}>
                {snapshot.meters.map((m) => (
                  <div key={m.id} className="space-y-1">
                    <div className="flex items-center justify-between gap-3">
                      <span className="min-w-0 truncate" title={m.name} style={{ color: 'var(--text-secondary)' }}>
                        {m.name}
                      </span>
                      <span className="font-mono font-semibold shrink-0 whitespace-nowrap tabular-nums" style={{ color: m.color }}>
                        {Math.round(m.value)}
                        {m.unit ?? ''}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: 'rgba(148,163,184,0.16)' }}>
                      <div className="h-full" style={{ width: `${Math.min(100, Math.round(m.value))}%`, backgroundColor: m.color }} />
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="space-y-2">
              <h3 className="font-semibold" style={{ color: 'var(--text-secondary)' }}>
                {L('终局阵营实力与核心焦点归属', 'Final Factions & Strategic Levers')}
              </h3>
              <div className="space-y-2 p-3 rounded border" style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}>
                {snapshot.factions.map((f) => (
                  <div key={f.id} className="flex items-center justify-between gap-3">
                    <span className="flex items-center gap-2 min-w-0">
                      <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: f.color }} />
                      <span className="truncate" title={f.name} style={{ color: 'var(--text-primary)' }}>
                        {f.name}
                      </span>
                    </span>
                    <span
                      className="font-mono text-[11px] shrink-0 whitespace-nowrap tabular-nums"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {L('实力', 'Pwr')} {Math.round(f.power)} · {f.controlledNodes}
                      {L('区', ' nodes')}
                    </span>
                  </div>
                ))}
                {snapshot.relics.length > 0 && (
                  <div className="pt-2.5 mt-2 border-t space-y-1.5" style={{ borderColor: 'var(--border-subtle)' }}>
                    {snapshot.relics.map((r) => {
                      const ownerText =
                        !r.holderFactionName ||
                        r.holderName === r.holderFactionName ||
                        r.holderName.includes(r.holderFactionName)
                          ? r.holderName
                          : `${r.holderName} · ${r.holderFactionName}`;
                      return (
                        <div key={r.id} className="flex items-center justify-between gap-3 text-[11px] leading-snug">
                          <span className="min-w-0 truncate" title={r.name} style={{ color: r.color }}>
                            {r.name}
                          </span>
                          <span
                            className="shrink-0 max-w-[46%] truncate text-right"
                            title={`${r.holderName}（${r.holderFactionName}）`}
                            style={{ color: 'var(--text-secondary)' }}
                          >
                            {ownerText}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>
          </div>

          {/* Highlight Timeline */}
          {keyEvents.length > 0 && (
            <section className="space-y-1.5">
              <h3 className="font-semibold" style={{ color: 'var(--text-secondary)' }}>
                {L('历史关键转折摘录', 'Key Turning Points')}
              </h3>
              <div className="space-y-1.5">
                {keyEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className="px-3 py-2 rounded border flex items-baseline gap-2"
                    style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                  >
                    <span className="font-mono text-[10px] shrink-0" style={{ color: 'var(--accent-primary)' }}>
                      {ev.dateLabel}
                    </span>
                    <span className="font-medium shrink-0" style={{ color: 'var(--text-primary)' }}>
                      {ev.title}
                    </span>
                    <span className="truncate" style={{ color: 'var(--text-muted)' }}>
                      {ev.summary}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* Footer Actions */}
        <div
          className="px-6 py-3.5 border-t flex flex-wrap items-center justify-between gap-2"
          style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-input)' }}
        >
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="px-3 py-1.5 rounded border text-xs font-medium flex items-center gap-1.5 cursor-pointer hover:border-sky-400"
              style={{
                backgroundColor: 'var(--bg-panel-elevated)',
                borderColor: 'var(--border-strong)',
                color: copied ? 'var(--accent-success)' : 'var(--text-primary)',
              }}
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? L('已复制战报文本', 'Copied Summary') : L('复制分享战报', 'Copy Summary')}</span>
            </button>

            <button
              type="button"
              onClick={onExportJson}
              className="px-3 py-1.5 rounded border text-xs flex items-center gap-1.5 cursor-pointer hover:border-slate-500"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
            >
              <Download className="w-3.5 h-3.5" />
              <span>{L('导出世界 JSON', 'Export JSON')}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              onReplay();
              onClose();
            }}
            className="px-4 py-1.5 rounded text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            style={{ backgroundColor: 'var(--accent-primary)', color: '#06111e' }}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{L('开启下一组随机样本', 'Roll Next Seed')}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

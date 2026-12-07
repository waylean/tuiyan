import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ChevronDown,
  ChevronUp,
  Dices,
  FlaskConical,
  Play,
  Shield,
  Zap,
} from 'lucide-react';
import { evaluateRealityCalibration, runMonteCarloBatch } from '../analytics';
import { useI18n } from '../i18n';
import type { ViewLayer, WorldScenario } from '../types';

interface IntroRevealOverlayProps {
  scenario: WorldScenario;
  seed: number;
  seedTraits: string[];
  isReopen?: boolean;
  onSwitchLayer: (layer: ViewLayer) => void;
  onRerollSeed: () => void;
  onStart: () => void;
  onQuickStressTest?: (cardId: string) => void;
}

const TONE_COLOR: Record<string, string> = {
  utopia: '#76b900',
  cataclysm: '#f43f5e',
  twist: '#f59e0b',
  dystopia: '#38bdf8',
};

export const IntroRevealOverlay: React.FC<IntroRevealOverlayProps> = ({
  scenario,
  seed,
  seedTraits,
  isReopen = false,
  onSwitchLayer,
  onRerollSeed,
  onStart,
  onQuickStressTest,
}) => {
  const { L } = useI18n();
  const [showFullDossier, setShowFullDossier] = useState(isReopen);

  useEffect(() => {
    setShowFullDossier(isReopen);
  }, [isReopen, scenario.meta.id]);

  useEffect(() => {
    if (isReopen) return;
    onSwitchLayer('surface');
    const t = window.setTimeout(() => {
      onSwitchLayer('shadow');
    }, 1400);
    return () => window.clearTimeout(t);
  }, [scenario.meta.id, isReopen, onSwitchLayer]);

  // Fast 60-seed baseline probability board (runs in ~15ms) so visitors see real utility in 3 seconds!
  const baselineOdds = useMemo(() => {
    const batch = runMonteCarloBatch(scenario, { runs: 60 });
    return [...batch.endings].sort((a, b) => b.pct - a.pct);
  }, [scenario]);

  // Historical calibration badge for reality-grounded scenarios
  const calScore = useMemo(() => {
    if (!scenario.realityTimeline || scenario.realityTimeline.length === 0) return null;
    const rep = evaluateRealityCalibration(scenario, { runs: 16 });
    return rep.milestonesEvaluated > 0 ? rep.fitScore : null;
  }, [scenario]);

  const quickFacts = useMemo(() => {
    if (scenario.meta.quickFacts && scenario.meta.quickFacts.length > 0) {
      return scenario.meta.quickFacts;
    }
    return scenario.meta.introRevealLines.map((line, i) => ({
      tag: i === 0 ? '起因' : i === 1 ? '冲突升级' : '核心悬念',
      title: line.slice(0, 14) + (line.length > 14 ? '…' : ''),
      detail: line.slice(0, 44) + (line.length > 44 ? '…' : ''),
      highlight: i === 2,
    }));
  }, [scenario]);

  // Pick 2 sharpest What-If challenges for 1-click instant stress testing
  const quickChallenges = useMemo(() => {
    const deck = scenario.fateDeck;
    if (deck.length >= 4) return [deck[2], deck[3]];
    return deck.slice(0, 2);
  }, [scenario.fateDeck]);

  const surfaceFactions = scenario.factions.filter((f) => !f.isHidden);
  const hiddenFactions = scenario.factions.filter((f) => f.isHidden);
  const factionById = new Map(scenario.factions.map((f) => [f.id, f]));

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4"
      style={{
        backgroundColor: 'var(--surface-backdrop)',
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="gb-ticks w-full max-w-2xl border overflow-hidden flex flex-col max-h-[88vh]"
        style={{
          backgroundColor: 'var(--bg-panel)',
          borderColor: 'var(--border-strong)',
        }}
      >
        {/* Layer 1: Front-page Hook Header */}
        <div
          className="px-5 pt-4 pb-3.5 border-b space-y-2"
          style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--surface-raised)' }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className="text-[11px] font-mono px-2 py-0.5 rounded-full border font-semibold"
                style={{
                  borderColor: `${scenario.meta.themeAccent}88`,
                  color: scenario.meta.themeAccent,
                  backgroundColor: `${scenario.meta.themeAccent}18`,
                }}
              >
                {scenario.meta.eraLabel}
              </span>
              {calScore !== null && (
                <span
                  className="text-[11px] font-mono px-2 py-0.5 rounded-full border flex items-center gap-1 font-semibold"
                  style={{
                    borderColor: 'rgba(56, 189, 248, 0.45)',
                    color: '#7dd3fc',
                    backgroundColor: 'rgba(56, 189, 248, 0.14)',
                  }}
                >
                  <Activity className="w-3 h-3" />
                  <span>{L(`现实拟合 ${calScore}%`, `Historical Fit ${calScore}%`)}</span>
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={onRerollSeed}
              title={L(`本局种子扰动：${seedTraits.join(' · ')}`, `Seed traits: ${seedTraits.join(' · ')}`)}
              className="px-2 py-0.5 rounded-full border text-[11px] font-mono flex items-center gap-1 cursor-pointer hover:border-amber-400"
              style={{
                backgroundColor: 'var(--bg-input)',
                borderColor: 'rgba(250, 204, 21, 0.35)',
                color: '#facc15',
              }}
            >
              <Dices className="w-3 h-3" />
              <span>#{seed}</span>
              <span className="text-[10px] opacity-80">{L('换种子', 'Reroll')}</span>
            </button>
          </div>

          <h1 className="text-lg sm:text-xl font-bold leading-snug tracking-tight" style={{ color: 'var(--text-primary)' }}>
            {scenario.meta.hookHeadline || scenario.meta.name}
          </h1>
        </div>

        {/* Scrollable Concise Body */}
        <div className="p-5 space-y-4 overflow-y-auto genesis-scroll text-xs">
          {/* Layer 2: 3-Node Horizontal Fact Strip (3 seconds to understand the full reality!) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {quickFacts.map((fact, idx) => (
              <div
                key={idx}
                className="p-2.5 rounded-xl border space-y-1"
                style={{
                  backgroundColor: fact.highlight ? 'rgba(250, 204, 21, 0.08)' : 'rgba(15, 23, 42, 0.72)',
                  borderColor: fact.highlight ? 'rgba(250, 204, 21, 0.48)' : 'var(--border-subtle)',
                }}
              >
                <div
                  className="text-[10px] font-mono font-bold"
                  style={{ color: fact.highlight ? '#facc15' : scenario.meta.themeAccent }}
                >
                  {fact.tag}
                </div>
                <div className="font-bold text-xs" style={{ color: 'var(--text-primary)' }}>
                  {fact.title}
                </div>
                <p className="text-[11px] leading-snug" style={{ color: 'var(--text-muted)' }}>
                  {fact.detail}
                </p>
              </div>
            ))}
          </div>

          {/* Layer 3: Live Polymarket-Style Odds Board + 1-Click What-If Stress Test */}
          <div
            className="p-3.5 rounded-xl border space-y-3"
            style={{ backgroundColor: 'rgba(13, 21, 37, 0.85)', borderColor: 'var(--border-strong)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-xs flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
                <Zap className="w-3.5 h-3.5" style={{ color: '#facc15' }} />
                <span>{L('60 组平行世界线实时概率盘口（基准推演）', '60-Seed Baseline Outcome Distribution')}</span>
              </span>
              <span className="text-[10px] font-mono" style={{ color: 'var(--text-muted)' }}>
                {L('白盒因果引擎实时算得', 'Computed live by zero-eval AST engine')}
              </span>
            </div>

            {/* Stacked Odds Bar */}
            <div className="h-2.5 w-full rounded-full overflow-hidden flex gap-0.5" style={{ backgroundColor: 'rgba(148,163,184,0.14)' }}>
              {baselineOdds.map((row) => {
                if (row.pct <= 0) return null;
                return (
                  <div
                    key={row.endingId}
                    title={`${row.badge} ${row.pct}%`}
                    className="h-full transition-all duration-300"
                    style={{
                      width: `${row.pct}%`,
                      backgroundColor: TONE_COLOR[row.tone] ?? '#38bdf8',
                    }}
                  />
                );
              })}
            </div>

            {/* 4 Compact Odds Chips */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {baselineOdds.map((row) => {
                const col = TONE_COLOR[row.tone] ?? '#38bdf8';
                return (
                  <div
                    key={row.endingId}
                    className="px-2.5 py-1.5 rounded-lg border flex flex-col gap-0.5"
                    style={{ backgroundColor: 'var(--bg-input)', borderColor: `${col}44` }}
                  >
                    <span className="text-[10px] font-semibold truncate" style={{ color: col }}>
                      {row.badge}
                    </span>
                    <span className="text-sm font-mono font-bold" style={{ color: 'var(--text-primary)' }}>
                      {Math.round(row.pct)}%
                    </span>
                  </div>
                );
              })}
            </div>

            {/* 1-Click Instant Counterfactual Challenges */}
            {onQuickStressTest && quickChallenges.length > 0 && (
              <div className="pt-2 border-t flex flex-wrap items-center gap-2" style={{ borderColor: 'var(--border-subtle)' }}>
                <span className="text-[11px] font-semibold flex items-center gap-1" style={{ color: '#38bdf8' }}>
                  <FlaskConical className="w-3.5 h-3.5" />
                  <span>{L('1 秒反事实压力测试：', '1-Click Counterfactual A/B:')}</span>
                </span>
                {quickChallenges.map((card) => (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => onQuickStressTest(card.id)}
                    className="px-2.5 py-1 rounded-full border text-[11px] font-semibold cursor-pointer transition-all hover:scale-[1.02] hover:border-sky-400"
                    style={{
                      backgroundColor: 'rgba(56, 189, 248, 0.12)',
                      borderColor: 'rgba(56, 189, 248, 0.42)',
                      color: '#e0f2fe',
                    }}
                  >
                    {L(`若「${card.title}」？→`, `What if "${card.title}"? →`)}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Progressive Disclosure: Optional Full Factions & Relics Dossier */}
          {showFullDossier && (
            <div
              className="p-3.5 rounded-xl border space-y-3"
              style={{ backgroundColor: 'rgba(9, 14, 26, 0.85)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
                  <Shield className="w-3.5 h-3.5" style={{ color: '#38bdf8' }} />
                  <span>{L('4 方博弈阵营与核心焦点说明', '4 Factions & Strategic Levers')}</span>
                </span>
                <span className="font-mono text-[10px]" style={{ color: '#facc15' }}>
                  {L('本局扰动：', 'Seed variance: ')}
                  {seedTraits.join(' · ')}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {[...surfaceFactions, ...hiddenFactions].map((f) => (
                  <div
                    key={f.id}
                    className="p-2.5 rounded-lg border space-y-1"
                    style={{ backgroundColor: 'var(--bg-input)', borderColor: `${f.color}38` }}
                  >
                    <div className="flex items-center gap-1.5 font-semibold" style={{ color: 'var(--text-primary)' }}>
                      <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: f.color }} />
                      <span>{f.name}</span>
                    </div>
                    <p className="text-[11px] leading-snug" style={{ color: 'var(--text-muted)' }}>
                      {f.description}
                    </p>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {scenario.relics.map((r) => {
                  const fac = factionById.get(r.initialFactionId);
                  return (
                    <div
                      key={r.id}
                      className="p-2 rounded-lg border space-y-0.5"
                      style={{ backgroundColor: 'var(--bg-input)', borderColor: `${r.color}44` }}
                    >
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-mono font-bold" style={{ color: r.color }}>
                          [{r.shortCode}] {r.name}
                        </span>
                      </div>
                      <div className="text-[10px]" style={{ color: fac?.color ?? 'var(--text-muted)' }}>
                        初始归属：{fac?.shortName} · {r.initialHolderName}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Sleek Footer */}
        <div
          className="px-5 py-3 border-t flex flex-wrap items-center justify-between gap-2"
          style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--surface-raised)' }}
        >
          <button
            type="button"
            onClick={() => setShowFullDossier((v) => !v)}
            className="text-[11px] font-medium flex items-center gap-1 cursor-pointer hover:underline"
            style={{ color: 'var(--text-secondary)' }}
          >
            {showFullDossier ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            <span>
              {showFullDossier
                ? L('收起完整势力与焦点设定', 'Hide Factions & Levers')
                : L('展开 4 方势力与焦点设定', 'Inspect 4 Factions & Levers')}
            </span>
          </button>

          <button
            type="button"
            onClick={onStart}
            className="gb-primary-btn px-5 py-2 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>{isReopen ? L('继续观察推演', 'Resume Simulation') : L('进入实时战情图', 'Enter Live Sandbox')}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

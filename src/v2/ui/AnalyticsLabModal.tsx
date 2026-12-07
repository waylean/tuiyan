import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  FlaskConical,
  GitCompare,
  Loader2,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  TrendingUp,
  X,
} from 'lucide-react';
import type { LLMConfig } from '../../ai/llm-client';
import { translateCustomRuleToCard } from '../ai-director';
import {
  autoCalibrateScenario,
  evaluateRealityCalibration,
  generateStressTestMarkdownReport,
  runCounterfactualDiff,
  runSensitivityTornado,
  type AutoCalibrationResult,
  type CalibrationReport,
  type CounterfactualDiffResult,
  type SensitivityTornadoResult,
} from '../analytics';
import {
  PHYSICAL_BLIND_CASES,
  runPhysicalBlindCase,
  runPhysicalBlindSuite,
  type PhysicalBlindSuiteResult,
} from '../strict-blind-ledger';
import { useI18n } from '../i18n';
import type { FateCardDef, WorldScenario } from '../types';

interface AnalyticsLabModalProps {
  open: boolean;
  scenario: WorldScenario;
  currentDay: number;
  llmConfig: LLMConfig;
  initialCardId?: string | null;
  initialTab?: 'diff' | 'tornado' | 'calibrate' | 'blind';
  onClose: () => void;
  onRunSeed?: (seed: number) => void;
  onApplyCalibratedScenario?: (calibrated: WorldScenario, fitScore: number) => void;
}

const TONE_COLOR: Record<string, string> = {
  utopia: '#76b900',
  cataclysm: '#f43f5e',
  twist: '#f59e0b',
  dystopia: '#38bdf8',
};

export const AnalyticsLabModal: React.FC<AnalyticsLabModalProps> = ({
  open,
  scenario,
  currentDay,
  llmConfig,
  initialCardId,
  initialTab,
  onClose,
  onRunSeed,
  onApplyCalibratedScenario,
}) => {
  const { L } = useI18n();
  const [tab, setTab] = useState<'diff' | 'tornado' | 'calibrate' | 'blind'>('diff');

  // Tab 4: Strict Physical-Ledger Zero-Leakage Blind Benchmark
  const [blindSuite, setBlindSuite] = useState<PhysicalBlindSuiteResult | null>(null);
  const [selectedBlindCaseId, setSelectedBlindCaseId] = useState<string>(PHYSICAL_BLIND_CASES[0].id);
  const [blindRevealTruth, setBlindRevealTruth] = useState<boolean>(false);
  const [blindActiveLevers, setBlindActiveLevers] = useState<Record<string, string[]>>({});

  // Tab 1: A/B Counterfactual Diff state
  const [selectedCardId, setSelectedCardId] = useState<string>(() => scenario.fateDeck[2]?.id ?? scenario.fateDeck[0]?.id ?? '');
  const [customWhatIf, setCustomWhatIf] = useState('');
  const [injectDay, setInjectDay] = useState<number>(12);
  const [runsCount, setRunsCount] = useState<number>(160);
  const [busyDiff, setBusyDiff] = useState(false);
  const [diffResult, setDiffResult] = useState<CounterfactualDiffResult | null>(null);

  // Tab 2: Sensitivity Tornado state
  const [targetEndingId, setTargetEndingId] = useState<string>(
    () => scenario.endings[3]?.id ?? scenario.endings[1]?.id ?? scenario.endings[0]?.id ?? ''
  );
  const [tornadoResult, setTornadoResult] = useState<SensitivityTornadoResult | null>(null);

  // Tab 3: Reality Calibration state
  const [calibrationReport, setCalibrationReport] = useState<CalibrationReport | null>(null);
  const [autoCalResult, setAutoCalResult] = useState<AutoCalibrationResult | null>(null);

  const [copiedMd, setCopiedMd] = useState(false);

  // Re-initialize baseline analytics cleanly whenever opened or scenario changes
  useEffect(() => {
    if (!open) return;
    const defaultCard =
      (initialCardId ? scenario.fateDeck.find((c) => c.id === initialCardId) : null) ??
      scenario.fateDeck[2] ??
      scenario.fateDeck[0];
    setTab(initialTab ?? 'diff');
    if (initialTab === 'blind') {
      setBlindSuite(runPhysicalBlindSuite(500));
    }
    setSelectedCardId(defaultCard?.id ?? '');
    setCustomWhatIf('');
    const defaultEnd = scenario.endings[3] ?? scenario.endings[1] ?? scenario.endings[0];
    setTargetEndingId(defaultEnd?.id ?? '');
    setAutoCalResult(null);

    if (defaultCard) {
      setDiffResult(runCounterfactualDiff(scenario, defaultCard, { runs: 160, injectDay: 12 }));
    }
    if (defaultEnd) {
      setTornadoResult(runSensitivityTornado(scenario, defaultEnd.id, { runsPerFactor: 50 }));
    }
    if (scenario.realityTimeline && scenario.realityTimeline.length > 0) {
      setCalibrationReport(evaluateRealityCalibration(scenario, { runs: 28 }));
    } else {
      setCalibrationReport(null);
    }
  }, [open, scenario, initialCardId, initialTab]);

  const markdownReport = useMemo(() => {
    if (!open) return '';
    return generateStressTestMarkdownReport({
      scenario,
      calibration: autoCalResult?.afterReport ?? calibrationReport,
      diff: diffResult,
      tornado: tornadoResult,
    });
  }, [open, scenario, calibrationReport, autoCalResult, diffResult, tornadoResult]);

  if (!open) return null;

  const handleRunDiff = async (overrideCard?: FateCardDef) => {
    setBusyDiff(true);
    try {
      let card = overrideCard;
      if (!card) {
        if (customWhatIf.trim()) {
          const translated = await translateCustomRuleToCard(customWhatIf.trim(), scenario, llmConfig);
          card = translated.card;
        } else {
          card = scenario.fateDeck.find((c) => c.id === selectedCardId) ?? scenario.fateDeck[0];
        }
      }
      if (!card) return;
      const res = runCounterfactualDiff(scenario, card, { runs: runsCount, injectDay });
      setDiffResult(res);
    } finally {
      setBusyDiff(false);
    }
  };

  const handleRunTornado = (endingId: string) => {
    setTargetEndingId(endingId);
    const res = runSensitivityTornado(scenario, endingId, { runsPerFactor: 60 });
    setTornadoResult(res);
  };

  const handleRunAutoCalibrate = () => {
    const res = autoCalibrateScenario(scenario, { evalRuns: 24 });
    setAutoCalResult(res);
  };

  const handleCopyMarkdown = async () => {
    try {
      await navigator.clipboard.writeText(markdownReport);
      setCopiedMd(true);
      window.setTimeout(() => setCopiedMd(false), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const handleDownloadMarkdown = () => {
    const blob = new Blob([markdownReport], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${scenario.meta.id}_stress_test_report.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const activeCalReport = autoCalResult?.afterReport ?? calibrationReport;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'var(--surface-backdrop)' }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="analytics-lab-title"
        className="gb-ticks w-full max-w-5xl border overflow-hidden flex flex-col max-h-[92vh]"
        style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-strong)' }}
      >
        {/* Header */}
        <div
          className="px-5 py-3.5 border-b flex items-center justify-between gap-3"
          style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--surface-raised)' }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <FlaskConical className="w-4 h-4 shrink-0" style={{ color: '#38bdf8' }} />
            <div className="min-w-0">
              <h2 id="analytics-lab-title" className="text-sm font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                {L('反事实压力测试实验室', 'Counterfactual Stress-Test Lab')} · {scenario.meta.name}
              </h2>
              <p className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                {L(
                  '零动画独立决策分析台：配对蒙特卡洛 A/B 概率差 · 敏感度龙卷风图 · 现实拟合度校准 · 一键导出 Markdown 研报',
                  'Zero-animation decision workbench: Paired CRN A/B Monte Carlo · Tornado sensitivity · Calibration · Export Markdown'
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {activeCalReport && activeCalReport.milestonesEvaluated > 0 && (
              <span
                className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] font-mono font-bold"
                style={{
                  backgroundColor: 'rgba(118, 185, 0, 0.14)',
                  borderColor: 'rgba(118, 185, 0, 0.45)',
                  color: '#86efac',
                }}
              >
                <Activity className="w-3 h-3" />
                <span>{L(`现实拟合 ${activeCalReport.fitScore}%`, `Fit ${activeCalReport.fitScore}%`)}</span>
              </span>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg cursor-pointer hover:bg-slate-700/50"
              style={{ color: 'var(--text-muted)' }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div
          className="px-5 py-2 border-b flex items-center gap-2 overflow-x-auto"
          style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-input)' }}
        >
          <button
            type="button"
            onClick={() => setTab('diff')}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer border whitespace-nowrap"
            style={{
              backgroundColor: tab === 'diff' ? 'rgba(56, 189, 248, 0.16)' : 'transparent',
              borderColor: tab === 'diff' ? '#38bdf8' : 'transparent',
              color: tab === 'diff' ? '#38bdf8' : 'var(--text-secondary)',
            }}
          >
            <GitCompare className="w-3.5 h-3.5" />
            <span>{L('A/B 反事实冲击对比', 'A/B Counterfactual Diff')}</span>
          </button>

          <button
            type="button"
            onClick={() => setTab('tornado')}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer border whitespace-nowrap"
            style={{
              backgroundColor: tab === 'tornado' ? 'rgba(245, 158, 11, 0.16)' : 'transparent',
              borderColor: tab === 'tornado' ? '#f59e0b' : 'transparent',
              color: tab === 'tornado' ? '#f59e0b' : 'var(--text-secondary)',
            }}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>{L('敏感度龙卷风排行', 'Sensitivity Tornado')}</span>
          </button>

          <button
            type="button"
            onClick={() => setTab('calibrate')}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer border whitespace-nowrap"
            style={{
              backgroundColor: tab === 'calibrate' ? 'rgba(118, 185, 0, 0.16)' : 'transparent',
              borderColor: tab === 'calibrate' ? '#76b900' : 'transparent',
              color: tab === 'calibrate' ? '#76b900' : 'var(--text-secondary)',
            }}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>{L('现实拟合与一键校准', 'Reality Calibration')}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setTab('blind');
              if (!blindSuite) {
                setBlindSuite(runPhysicalBlindSuite(500));
              }
            }}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer border whitespace-nowrap"
            style={{
              backgroundColor: tab === 'blind' ? 'rgba(168, 85, 247, 0.18)' : 'transparent',
              borderColor: tab === 'blind' ? '#c084fc' : 'transparent',
              color: tab === 'blind' ? '#d8b4fe' : 'var(--text-secondary)',
            }}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>{L('历史机制拟合校验（回顾性）', 'Retrospective Ledger Check')}</span>
          </button>
        </div>

        {/* Main Body */}
        <div className="flex-1 overflow-y-auto genesis-scroll p-5 text-xs space-y-4">
          {/* TAB 1: A/B Counterfactual Diff */}
          {tab === 'diff' && (
            <div className="space-y-4">
              {/* Control Bar */}
              <div
                className="p-3.5 rounded-xl border space-y-3"
                style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold" style={{ color: 'var(--text-primary)' }}>
                    {L('1. 选择预设冲击或输入任意中文反事实假设', '1. Pick a shock lever or enter a custom counterfactual')}
                  </span>
                  <div className="flex items-center gap-2 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                    <span>{L('注入时点：', 'Inject on:')}</span>
                    {[
                      { label: 'Day 5', day: 5 },
                      { label: 'Day 12', day: 12 },
                      { label: 'Day 22', day: 22 },
                      { label: L(`当前 Day ${currentDay}`, `Now (Day ${currentDay})`), day: Math.max(1, currentDay) },
                    ].map((opt) => (
                      <button
                        key={opt.label}
                        type="button"
                        onClick={() => setInjectDay(opt.day)}
                        className="px-2 py-0.5 rounded border font-mono cursor-pointer"
                        style={{
                          backgroundColor: injectDay === opt.day ? 'rgba(56,189,248,0.18)' : 'transparent',
                          borderColor: injectDay === opt.day ? '#38bdf8' : 'var(--border-subtle)',
                          color: injectDay === opt.day ? '#38bdf8' : 'var(--text-muted)',
                        }}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Preset Shock Chips */}
                <div className="flex flex-wrap gap-1.5">
                  {scenario.fateDeck.map((card) => {
                    const active = !customWhatIf.trim() && selectedCardId === card.id;
                    return (
                      <button
                        key={card.id}
                        type="button"
                        onClick={() => {
                          setSelectedCardId(card.id);
                          setCustomWhatIf('');
                          void handleRunDiff(card);
                        }}
                        className="px-2.5 py-1 rounded-lg border text-[11px] cursor-pointer transition-colors hover:border-sky-400"
                        style={{
                          backgroundColor: active ? 'rgba(56,189,248,0.16)' : 'rgba(15,23,42,0.6)',
                          borderColor: active ? '#38bdf8' : 'var(--border-subtle)',
                          color: active ? '#e0f2fe' : 'var(--text-secondary)',
                        }}
                      >
                        <span className="font-semibold">{card.title}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Custom What-If Input + Runs Selector */}
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={customWhatIf}
                    onChange={(e) => setCustomWhatIf(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') void handleRunDiff();
                    }}
                    placeholder={L(
                      '或输入自定义反事实假设，例如：如果12月10日听证会曝出新出口禁令且养老金发起诉讼…',
                      'Or type a custom counterfactual, e.g. What if core CPI spikes +0.4% and bond yields jump?'
                    )}
                    className="flex-1 px-3 py-2 rounded-lg border text-xs outline-none"
                    style={{
                      backgroundColor: 'rgba(7, 11, 20, 0.85)',
                      borderColor: 'var(--border-strong)',
                      color: 'var(--text-primary)',
                    }}
                  />
                  <select
                    value={runsCount}
                    onChange={(e) => setRunsCount(Number(e.target.value))}
                    className="px-2.5 py-2 rounded-lg border font-mono text-xs"
                    style={{
                      backgroundColor: 'rgba(7, 11, 20, 0.85)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    <option value={100}>{L('N = 100 组配对', 'N = 100 Paired Seeds')}</option>
                    <option value={160}>{L('N = 160 组配对', 'N = 160 Paired Seeds')}</option>
                    <option value={240}>{L('N = 240 组配对', 'N = 240 Paired Seeds')}</option>
                  </select>
                  <button
                    type="button"
                    disabled={busyDiff}
                    onClick={() => void handleRunDiff()}
                    className="px-4 py-2 rounded-lg font-bold flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
                    style={{ backgroundColor: '#38bdf8', color: '#06111e' }}
                  >
                    {busyDiff ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                    <span>{L('跑 A/B 对照', 'Run A/B Diff')}</span>
                  </button>
                </div>
              </div>

              {/* Diff Output Cards */}
              {diffResult && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                  {/* Left: Ending Probability Δ Table */}
                  <div
                    className="lg:col-span-7 p-4 rounded-xl border space-y-3"
                    style={{ backgroundColor: 'rgba(11, 17, 30, 0.85)', borderColor: 'var(--border-strong)' }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="font-bold text-sm" style={{ color: 'var(--text-primary)' }}>
                          {L('结局概率净变化（ΔP）', 'Net Outcome Probability Shift (ΔP)')} · {diffResult.whatIfCard.title}
                        </div>
                        <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          {diffResult.whatIfCard.butterflyPreview} ({L(`Day ${diffResult.injectDay} 注入 · ${diffResult.runs} 组配对`, `Injected Day ${diffResult.injectDay} · ${diffResult.runs} CRN pairs`)} · {diffResult.elapsedMs}ms)
                        </div>
                      </div>
                    </div>

                    <div className="space-y-3">
                      {diffResult.endings.map((e) => {
                        const color = TONE_COLOR[e.tone] ?? '#38bdf8';
                        const isUp = e.deltaPct > 0;
                        const isDown = e.deltaPct < 0;
                        return (
                          <div
                            key={e.endingId}
                            className="p-3 rounded-lg border space-y-2"
                            style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <span className="font-bold" style={{ color }}>
                                  {e.badge}
                                </span>
                                <span className="ml-1.5 font-medium" style={{ color: 'var(--text-primary)' }}>
                                  {e.title}
                                </span>
                              </div>
                              <div className="flex items-center gap-2 shrink-0 font-mono">
                                <span style={{ color: 'var(--text-muted)' }}>{e.baselinePct}%</span>
                                <span style={{ color: 'var(--text-muted)' }}>→</span>
                                <span className="font-bold" style={{ color: 'var(--text-primary)' }}>
                                  {e.variantPct}%
                                </span>
                                <span
                                  className="px-1.5 py-0.5 rounded text-[11px] font-bold"
                                  style={{
                                    backgroundColor: isUp
                                      ? 'rgba(244, 63, 94, 0.2)'
                                      : isDown
                                        ? 'rgba(56, 189, 248, 0.2)'
                                        : 'rgba(148, 163, 184, 0.16)',
                                    color: isUp ? '#fb7185' : isDown ? '#38bdf8' : 'var(--text-muted)',
                                  }}
                                >
                                  {e.deltaPct > 0 ? `+${e.deltaPct}%` : `${e.deltaPct}%`}
                                </span>
                              </div>
                            </div>

                            {/* Dual Progress Bar: Baseline ghost vs Variant solid */}
                            <div className="space-y-1">
                              <div className="flex items-center gap-2 text-[10px]">
                                <span className="w-12 text-right font-mono" style={{ color: 'var(--text-muted)' }}>
                                  {L('基准', 'Base')}
                                </span>
                                <div className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: 'rgba(148,163,184,0.14)' }}>
                                  <div className="h-full opacity-45" style={{ width: `${e.baselinePct}%`, backgroundColor: color }} />
                                </div>
                              </div>
                              <div className="flex items-center gap-2 text-[10px]">
                                <span className="w-12 text-right font-mono" style={{ color }}>
                                  {L('反事实', 'What-If')}
                                </span>
                                <div className="flex-1 h-2 rounded-full overflow-hidden" style={{ backgroundColor: 'rgba(148,163,184,0.14)' }}>
                                  <div className="h-full transition-all duration-300" style={{ width: `${e.variantPct}%`, backgroundColor: color }} />
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center justify-between text-[10px]" style={{ color: 'var(--text-muted)' }}>
                              <span>
                                {L('平均收束：', 'Avg Convergence: ')}Day {e.baselineAvgDay || '-'} → Day {e.variantAvgDay || '-'}
                              </span>
                              {onRunSeed && e.variantPct > 0 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onRunSeed(e.sampleVariantSeed);
                                    onClose();
                                  }}
                                  className="px-2 py-0.5 rounded border cursor-pointer hover:border-sky-400"
                                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--accent-primary)' }}
                                >
                                  {L(`体验代表种子 #${e.sampleVariantSeed} →`, `Inspect Seed #${e.sampleVariantSeed} →`)}
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Right: Stakeholder Relationship Flip Rate Δ */}
                  <div
                    className="lg:col-span-5 p-4 rounded-xl border space-y-3"
                    style={{ backgroundColor: 'rgba(11, 17, 30, 0.85)', borderColor: 'var(--border-strong)' }}
                  >
                    <div>
                      <div className="font-bold text-sm" style={{ color: 'var(--text-primary)' }}>
                        {L('隐性利益关系倒戈率变化', 'Stakeholder Flip-Rate Shift')}
                      </div>
                      <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        {L('揭示冲击如何通过二阶人物/机构关系链引发倒戈或裂变', 'Shows how the shock cascades through second-order alliances')}
                      </div>
                    </div>

                    {diffResult.relationDiffs.length === 0 ? (
                      <div className="p-4 rounded-lg border text-center" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
                        {L('当前世界暂未配置显式人物关系网。', 'No explicit stakeholder links configured in this scenario.')}
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {diffResult.relationDiffs.map((r) => (
                          <div
                            key={r.relationId}
                            className="p-2.5 rounded-lg border space-y-1.5"
                            style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-[11px] truncate" style={{ color: 'var(--text-primary)' }}>
                                {r.fromActor} → {r.toActor}
                              </span>
                              <span
                                className="font-mono text-[10px] px-1.5 py-0.5 rounded shrink-0 font-bold"
                                style={{
                                  backgroundColor:
                                    r.deltaPct > 0
                                      ? 'rgba(245, 158, 11, 0.2)'
                                      : r.deltaPct < 0
                                        ? 'rgba(56, 189, 248, 0.16)'
                                        : 'rgba(148, 163, 184, 0.14)',
                                  color: r.deltaPct > 0 ? '#fbbf24' : r.deltaPct < 0 ? '#38bdf8' : 'var(--text-muted)',
                                }}
                              >
                                {r.deltaPct > 0 ? `+${r.deltaPct}%` : `${r.deltaPct}%`}
                              </span>
                            </div>
                            <div className="flex items-center justify-between text-[10px]" style={{ color: 'var(--text-muted)' }}>
                              <span>
                                {L('倒戈形态：', 'Flipped state: ')}
                                {r.flippedLabel}
                              </span>
                              <span className="font-mono">
                                {L('基准', 'Base')} {r.baselineFlipPct}% → {L('反事实', 'What-If')}{' '}
                                <strong style={{ color: 'var(--text-primary)' }}>{r.variantFlipPct}%</strong>
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: Sensitivity Tornado Chart */}
          {tab === 'tornado' && (
            <div className="space-y-4">
              <div
                className="p-3.5 rounded-xl border flex flex-wrap items-center justify-between gap-3"
                style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="space-y-0.5">
                  <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                    选择要排查“胜负手”的目标结局（龙卷风敏感度分析）
                  </div>
                  <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    逐一将每个势力与初始压强上下双向扰动，测算哪个变量对目标结局的影响摆幅最大
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {scenario.endings.map((e) => {
                    const active = targetEndingId === e.id;
                    const color = TONE_COLOR[e.tone] ?? '#38bdf8';
                    return (
                      <button
                        key={e.id}
                        type="button"
                        onClick={() => handleRunTornado(e.id)}
                        className="px-2.5 py-1 rounded-full border text-[11px] font-semibold cursor-pointer"
                        style={{
                          backgroundColor: active ? `${color}24` : 'transparent',
                          borderColor: active ? color : 'var(--border-subtle)',
                          color: active ? color : 'var(--text-secondary)',
                        }}
                      >
                        {e.badge}
                      </button>
                    );
                  })}
                </div>
              </div>

              {tornadoResult && (
                <div
                  className="p-4 rounded-xl border space-y-3"
                  style={{ backgroundColor: 'rgba(11, 17, 30, 0.85)', borderColor: 'var(--border-strong)' }}
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="font-bold text-sm" style={{ color: 'var(--text-primary)' }}>
                        目标结局：{tornadoResult.targetEndingBadge} · {tornadoResult.targetEndingTitle}
                      </span>
                      <span className="ml-2 font-mono text-[11px]" style={{ color: '#facc15' }}>
                        基准概率 {tornadoResult.basePct}%
                      </span>
                    </div>
                    <span className="text-[11px] font-mono" style={{ color: 'var(--text-muted)' }}>
                      N={tornadoResult.runsPerFactor}/因子 · {tornadoResult.elapsedMs}ms
                    </span>
                  </div>

                  <div className="space-y-2.5">
                    {tornadoResult.factors.map((f, idx) => {
                      const maxRange = Math.max(25, ...tornadoResult.factors.map((x) => Math.max(Math.abs(x.highPct - tornadoResult.basePct), Math.abs(x.lowPct - tornadoResult.basePct))));
                      const highDiff = f.highPct - tornadoResult.basePct;
                      const lowDiff = f.lowPct - tornadoResult.basePct;
                      const leftMag = Math.max(0, -Math.min(highDiff, lowDiff));
                      const rightMag = Math.max(0, Math.max(highDiff, lowDiff));
                      const leftWidth = Math.min(100, (leftMag / maxRange) * 100);
                      const rightWidth = Math.min(100, (rightMag / maxRange) * 100);

                      return (
                        <div
                          key={f.factorId}
                          className="p-2.5 rounded-lg border grid grid-cols-12 items-center gap-3"
                          style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                        >
                          <div className="col-span-4 min-w-0">
                            <div className="font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                              <span className="font-mono text-[10px] mr-1.5" style={{ color: '#f59e0b' }}>
                                #{idx + 1}
                              </span>
                              {f.label}
                            </div>
                            <div className="text-[10px] font-mono" style={{ color: 'var(--text-muted)' }}>
                              削弱 {f.lowPct}% / 增强 {f.highPct}%
                            </div>
                          </div>

                          {/* Diverging Tornado Bar around Baseline Center */}
                          <div className="col-span-6 grid grid-cols-2 items-center gap-0.5">
                            <div className="flex justify-end items-center h-4 rounded-l overflow-hidden" style={{ backgroundColor: 'rgba(148,163,184,0.1)' }}>
                              <div
                                className="h-full rounded-l"
                                style={{ width: `${leftWidth}%`, backgroundColor: '#38bdf8' }}
                              />
                            </div>
                            <div className="flex justify-start items-center h-4 rounded-r overflow-hidden" style={{ backgroundColor: 'rgba(148,163,184,0.1)' }}>
                              <div
                                className="h-full rounded-r"
                                style={{ width: `${rightWidth}%`, backgroundColor: '#f43f5e' }}
                              />
                            </div>
                          </div>

                          <div className="col-span-2 text-right font-mono font-bold">
                            <span style={{ color: f.swingPct >= 0 ? '#fb7185' : '#38bdf8' }}>
                              {f.swingPct >= 0 ? `+${f.swingPct}%` : `${f.swingPct}%`}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: Reality Backtest Calibration */}
          {tab === 'calibrate' && (
            <div className="space-y-4">
              {!activeCalReport || activeCalReport.milestonesEvaluated === 0 ? (
                <div className="p-6 rounded-xl border text-center" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
                  当前世界未配置已发生的现实基准时间线（`realityTimeline`），无法进行历史拟合校验。请切换至《算力帝国风暴 · 英伟达管理层博弈》。
                </div>
              ) : (
                <>
                  {/* Top Fit Score & Auto-Calibrate Banner */}
                  <div
                    className="p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-strong)' }}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <TrendingUp className="w-4 h-4" style={{ color: '#76b900' }} />
                        <span className="font-bold text-sm" style={{ color: 'var(--text-primary)' }}>
                          历史现实拟合评分：{activeCalReport.fitScore}%
                        </span>
                        {autoCalResult && (
                          <span
                            className="text-[11px] font-mono px-2 py-0.5 rounded-full font-bold"
                            style={{ backgroundColor: 'rgba(118,185,0,0.2)', color: '#86efac' }}
                          >
                            {autoCalResult.beforeReport.fitScore}% → {autoCalResult.afterReport.fitScore}% (MAE {autoCalResult.beforeReport.overallMae}% → {autoCalResult.afterReport.overallMae}%)
                          </span>
                        )}
                      </div>
                      <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        用已发生的 {activeCalReport.milestonesEvaluated} 个真实里程碑（2026.11.12 → 12.05）反向检验模型参数，拒绝“拍脑袋魔法数字”。
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={handleRunAutoCalibrate}
                        className="px-3.5 py-2 rounded-lg font-bold flex items-center gap-1.5 cursor-pointer"
                        style={{ backgroundColor: '#76b900', color: '#06111e' }}
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                        <span>{autoCalResult ? '重新自动校准' : '一键自动校准参数'}</span>
                      </button>
                      {autoCalResult && onApplyCalibratedScenario && (
                        <button
                          type="button"
                          onClick={() => {
                            onApplyCalibratedScenario(autoCalResult.calibratedScenario, autoCalResult.afterReport.fitScore);
                            onClose();
                          }}
                          className="px-3.5 py-2 rounded-lg font-bold border cursor-pointer hover:brightness-110"
                          style={{
                            backgroundColor: 'rgba(56, 189, 248, 0.2)',
                            borderColor: '#38bdf8',
                            color: '#e0f2fe',
                          }}
                        >
                          应用校准参数到主模型
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Per-Meter Error Table + Auditable Calibration Diff */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                    <div
                      className="lg:col-span-7 p-4 rounded-xl border space-y-3"
                      style={{ backgroundColor: 'rgba(11, 17, 30, 0.85)', borderColor: 'var(--border-subtle)' }}
                    >
                      <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                        逐指标历史拟合误差（现实均值 vs 模型推演均值）
                      </div>
                      <div className="space-y-2.5">
                        {activeCalReport.perMeter.map((pm) => (
                          <div
                            key={pm.meterId}
                            className="p-2.5 rounded-lg border space-y-1.5"
                            style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                          >
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="font-semibold" style={{ color: pm.color }}>
                                {pm.meterName}
                              </span>
                              <span className="font-mono" style={{ color: 'var(--text-secondary)' }}>
                                现实 {pm.realityAvg}% / 模型 {pm.simAvg}% · MAE {pm.mae}%
                              </span>
                            </div>
                            <div className="relative h-2 rounded-full overflow-hidden" style={{ backgroundColor: 'rgba(148,163,184,0.16)' }}>
                              <div className="absolute inset-y-0 left-0 opacity-45" style={{ width: `${pm.realityAvg}%`, backgroundColor: '#ffffff' }} />
                              <div className="h-full" style={{ width: `${pm.simAvg}%`, backgroundColor: pm.color }} />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div
                      className="lg:col-span-5 p-4 rounded-xl border space-y-3"
                      style={{ backgroundColor: 'rgba(11, 17, 30, 0.85)', borderColor: 'var(--border-subtle)' }}
                    >
                      <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                        {autoCalResult ? `白盒校准参数变更明细（${autoCalResult.elapsedMs}ms）` : '已检验现实时间锚点'}
                      </div>
                      {autoCalResult ? (
                        autoCalResult.adjustments.length === 0 ? (
                          <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                            当前参数已接近边界内局部最优，无需额外改动。
                          </p>
                        ) : (
                          <div className="space-y-2">
                            {autoCalResult.adjustments.map((adj) => (
                              <div
                                key={adj.key}
                                className="p-2.5 rounded-lg border flex items-center justify-between text-[11px]"
                                style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                              >
                                <span style={{ color: 'var(--text-secondary)' }}>{adj.label}</span>
                                <span className="font-mono font-bold" style={{ color: '#86efac' }}>
                                  {adj.before} → {adj.after}
                                </span>
                              </div>
                            ))}
                          </div>
                        )
                      ) : (
                        <div className="space-y-2">
                          {activeCalReport.perMilestone.map((ms) => (
                            <div
                              key={ms.day}
                              className="p-2 rounded-lg border flex items-center justify-between text-[11px]"
                              style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                            >
                              <span className="truncate" style={{ color: 'var(--text-secondary)' }}>
                                Day {ms.day} · {ms.title}
                              </span>
                              <span className="font-mono shrink-0 ml-2" style={{ color: ms.mae <= 14 ? '#86efac' : '#facc15' }}>
                                MAE {ms.mae}%
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {/* TAB 4: Strict White-Box Physical-Ledger Blind Temporal Cutoff Lab */}
          {tab === 'blind' && (() => {
            const suite = blindSuite ?? runPhysicalBlindSuite(500);
            const activeCaseDef =
              PHYSICAL_BLIND_CASES.find((c) => c.id === selectedBlindCaseId) ?? PHYSICAL_BLIND_CASES[0];
            const activeLevers = blindActiveLevers[activeCaseDef.id] ?? [];
            const liveRun = runPhysicalBlindCase(activeCaseDef, { runs: 500, activeLeverIds: activeLevers });
            const baseRun = runPhysicalBlindCase(activeCaseDef, { runs: 500, activeLeverIds: [] });

            const toggleLever = (leverId: string) => {
              const cur = blindActiveLevers[activeCaseDef.id] ?? [];
              const next = cur.includes(leverId) ? cur.filter((x) => x !== leverId) : [...cur, leverId];
              setBlindActiveLevers((prev) => ({ ...prev, [activeCaseDef.id]: next }));
            };

            return (
              <div className="space-y-4">
                {/* Top Overall Blind Benchmark Strip + Anonymous Mode Toggle */}
                <div
                  className="p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  style={{ backgroundColor: 'var(--bg-input)', borderColor: 'rgba(192, 132, 252, 0.45)' }}
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <ShieldCheck className="w-4 h-4" style={{ color: '#c084fc' }} />
                      <span className="font-bold text-sm" style={{ color: 'var(--text-primary)' }}>
                        白盒物理账本 · 历史机制拟合校验（回顾性 N=3，500 次/案）
                      </span>
                    </div>
                    <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      用公开硬数字与可手算不等式做机制解释与反事实压力测试（注：回顾性样本 N=3 含事后参数设定，仅检验机制解释力，非前瞻预测证明；500 次采样区间约 ±3–5%）。
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setBlindRevealTruth((v) => !v)}
                      className="px-3 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      style={{
                        backgroundColor: blindRevealTruth ? 'rgba(16, 185, 129, 0.2)' : 'rgba(168, 85, 247, 0.2)',
                        borderColor: blindRevealTruth ? '#10b981' : '#c084fc',
                        color: blindRevealTruth ? '#6ee7b7' : '#e9d5ff',
                      }}
                    >
                      {blindRevealTruth ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      <span>{blindRevealTruth ? '已揭晓真实历史与拟合分' : '匿名推演视图 · 点此对照历史'}</span>
                    </button>
                  </div>
                </div>

                {/* Case Selector Tabs: Historical Strict Blind Benchmarks */}
                <div className="flex flex-wrap gap-2">
                  {suite.cases.map((c) => {
                    const active = c.def.id === activeCaseDef.id;
                    const accent = '#c084fc';
                    return (
                      <button
                        key={c.def.id}
                        type="button"
                        onClick={() => setSelectedBlindCaseId(c.def.id)}
                        className="px-3 py-2 rounded-xl border text-left space-y-0.5 cursor-pointer transition-colors hover:border-purple-400"
                        style={{
                          backgroundColor: active ? `${accent}22` : 'rgba(11, 17, 30, 0.78)',
                          borderColor: active ? accent : 'var(--border-subtle)',
                        }}
                      >
                        <div className="flex items-center gap-1.5">
                          <span
                            className="text-[9px] font-mono px-1.5 py-0.2 rounded"
                            style={{
                              backgroundColor: 'rgba(168,85,247,0.18)',
                              color: '#d8b4fe',
                            }}
                          >
                            历史拟合
                          </span>
                          <span className="font-bold text-xs" style={{ color: 'var(--text-primary)' }}>
                            {c.def.shortTabTitle}
                          </span>
                        </div>
                        {blindRevealTruth && (
                          <div className="text-[10px] font-mono" style={{ color: '#86efac' }}>
                            Brier {c.brierScore} · BSS +{c.brierSkillScore}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Main Selected Case: Left = Plain Facts & Checkable Formula, Right = Live Probability & Counterfactual Switches */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                  {/* Left: 5 Human-Checkable Physical Facts + Plain Formula + Tipping Point */}
                  <div
                    className="lg:col-span-6 p-4 rounded-xl border space-y-3"
                    style={{ backgroundColor: 'rgba(11, 17, 30, 0.88)', borderColor: 'var(--border-strong)' }}
                  >
                    <div className="space-y-1">
                      <div className="text-[10px] font-mono" style={{ color: '#c084fc' }}>
                        信息严格截断于：{activeCaseDef.cutoffLabel}
                      </div>
                      <h3 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                        {blindRevealTruth ? activeCaseDef.realWorldName : activeCaseDef.blindCodename}
                      </h3>
                      <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                        {activeCaseDef.plainStoryBeforeCutoff}
                      </p>
                    </div>

                    {/* Verifiable Physical Numbers */}
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-bold" style={{ color: '#38bdf8' }}>
                        截断前公开可验算的硬数字（零游戏抽象分）：
                      </div>
                      <div className="space-y-1.5">
                        {activeCaseDef.knownPhysicalFacts.map((f, idx) => (
                          <div
                            key={idx}
                            className="p-2 rounded-lg border flex items-start justify-between gap-2"
                            style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-[11px]" style={{ color: 'var(--text-primary)' }}>
                                {f.label}
                              </div>
                              <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                                {f.unitNote}
                              </div>
                            </div>
                            <span className="font-mono font-bold text-xs shrink-0" style={{ color: '#facc15' }}>
                              {f.value}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Plain Checkable Formula + Tipping Point */}
                    <div className="p-2.5 rounded-lg border space-y-1" style={{ backgroundColor: 'rgba(250,204,21,0.08)', borderColor: 'rgba(250,204,21,0.35)' }}>
                      <div className="text-[11px] font-bold" style={{ color: '#fde047' }}>
                        {activeCaseDef.tippingPointRule}
                      </div>
                      <div className="text-[10px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                        白盒公式：{activeCaseDef.plainFormulaRule}
                      </div>
                    </div>

                    <div className="p-2.5 rounded-lg border space-y-1" style={{ backgroundColor: 'rgba(56,189,248,0.08)', borderColor: 'rgba(56,189,248,0.35)' }}>
                      <div className="text-[11px] font-bold" style={{ color: '#7dd3fc' }}>
                        这个模型对当事人的真实实用价值：
                      </div>
                      <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                        {activeCaseDef.practicalDecisionValue}
                      </p>
                    </div>
                  </div>

                  {/* Right: Live Monte Carlo Output + Interactive Counterfactual Levers + Truth Reveal */}
                  <div
                    className="lg:col-span-6 p-4 rounded-xl border flex flex-col justify-between space-y-4"
                    style={{ backgroundColor: 'rgba(11, 17, 30, 0.88)', borderColor: 'var(--border-strong)' }}
                  >
                    <div className="space-y-3">
                      <div>
                        <div className="font-bold text-sm flex items-center justify-between gap-2" style={{ color: 'var(--text-primary)' }}>
                          <span>500 次白盒机制推演分布（抽样波动约 ±3–5%）</span>
                          {activeLevers.length > 0 && (
                            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full" style={{ backgroundColor: 'rgba(56,189,248,0.2)', color: '#38bdf8' }}>
                              已开启 {activeLevers.length} 项反事实假设
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] mt-1 font-medium" style={{ color: '#facc15' }}>
                          {liveRun.physicalVerdictSummary}
                        </div>
                      </div>

                      {/* Outcome Bars with Delta vs Baseline when lever is active */}
                      <div className="space-y-2.5">
                        {liveRun.outcomes.map((o) => {
                          const basePct = baseRun.outcomes.find((b) => b.id === o.id)?.pct ?? o.pct;
                          const delta = Math.round((o.pct - basePct) * 10) / 10;
                          return (
                            <div
                              key={o.id}
                              className="p-2.5 rounded-lg border space-y-1.5"
                              style={{
                                backgroundColor: 'var(--bg-input)',
                                borderColor: blindRevealTruth && o.isActual ? '#10b981' : 'var(--border-subtle)',
                              }}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold text-xs" style={{ color: o.color }}>
                                  {o.label}
                                  {blindRevealTruth && o.isActual && (
                                    <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded" style={{ backgroundColor: 'rgba(16,185,129,0.22)', color: '#6ee7b7' }}>
                                      ★ 真实历史结局
                                    </span>
                                  )}
                                </span>
                                <span className="font-mono font-bold text-xs shrink-0" style={{ color: 'var(--text-primary)' }}>
                                  {o.pct}%
                                  {activeLevers.length > 0 && delta !== 0 && (
                                    <span className="ml-1.5 text-[10px]" style={{ color: delta > 0 ? '#fb7185' : '#38bdf8' }}>
                                      ({delta > 0 ? `+${delta}%` : `${delta}%`})
                                    </span>
                                  )}
                                </span>
                              </div>
                              <div className="h-2 rounded-full overflow-hidden" style={{ backgroundColor: 'rgba(148,163,184,0.16)' }}>
                                <div className="h-full transition-all duration-300" style={{ width: `${o.pct}%`, backgroundColor: o.color }} />
                              </div>
                              <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                                {o.plainExplain}
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Interactive Counterfactual Switches (Hands-On Proof of Utility!) */}
                      <div className="space-y-2 pt-1">
                        <div className="text-[11px] font-bold" style={{ color: '#38bdf8' }}>
                          亲手拨动反事实开关，现场验证决策如何改写结局：
                        </div>
                        {activeCaseDef.counterfactualLevers.map((lv) => {
                          const on = activeLevers.includes(lv.id);
                          return (
                            <button
                              key={lv.id}
                              type="button"
                              onClick={() => toggleLever(lv.id)}
                              className="w-full text-left p-2.5 rounded-lg border space-y-1 cursor-pointer transition-colors"
                              style={{
                                backgroundColor: on ? 'rgba(56, 189, 248, 0.14)' : 'var(--bg-input)',
                                borderColor: on ? '#38bdf8' : 'var(--border-subtle)',
                              }}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold text-[11px]" style={{ color: on ? '#e0f2fe' : 'var(--text-primary)' }}>
                                  {lv.label}
                                </span>
                                <span
                                  className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full shrink-0"
                                  style={{
                                    backgroundColor: on ? '#38bdf8' : 'rgba(148,163,184,0.2)',
                                    color: on ? '#06111e' : 'var(--text-muted)',
                                  }}
                                >
                                  {on ? '已开启' : '未开启'}
                                </span>
                              </div>
                              <p className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                                {lv.description}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Truth Reveal & 3-Case Brier Score Summary */}
                    {blindRevealTruth ? (
                      <div
                        className="p-3 rounded-xl border space-y-1.5"
                        style={{ backgroundColor: 'rgba(16, 185, 129, 0.1)', borderColor: 'rgba(16, 185, 129, 0.45)' }}
                      >
                        <div className="flex items-center justify-between text-[11px] font-bold" style={{ color: '#6ee7b7' }}>
                          <span>历史真相揭晓（{activeCaseDef.revealDateLabel}）</span>
                          <span className="font-mono">
                            本案 Brier {baseRun.brierScore}（随机 {baseRun.uniformBaselineBrier} · BSS +{baseRun.brierSkillScore}）
                          </span>
                        </div>
                        <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-primary)' }}>
                          {activeCaseDef.actualOutcomeReveal}
                        </p>
                        <div className="text-[10px] font-mono pt-1 border-t" style={{ borderColor: 'rgba(16,185,129,0.25)', color: '#a7f3d0' }}>
                          回顾性机制拟合汇总（N={suite.totalCases}，非前瞻预测）：Top-1 吻合 {suite.top1Hits}/{suite.totalCases} · 平均 Brier {suite.avgBrierScore} · 平均 BSS +{suite.avgBrierSkillScore}
                        </div>
                      </div>
                    ) : (
                      <div
                        className="p-2.5 rounded-lg border text-[10px]"
                        style={{ backgroundColor: 'rgba(244, 63, 94, 0.08)', borderColor: 'rgba(244, 63, 94, 0.3)', color: '#fca5a5' }}
                      >
                        <strong>防泄露隔离声明：</strong>
                        {activeCaseDef.withheldFutureFacts}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })()}
        </div>

        {/* Footer: Export Standalone Markdown Stress-Test Brief */}
        <div
          className="px-5 py-3 border-t flex flex-wrap items-center justify-between gap-2"
          style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-input)' }}
        >
          <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
            {L(
              '所有测算均由零 eval 确定性引擎本地跑出 · 仅限研究与情景推演演示，不构成股票投资或赌球博彩建议',
              'Computed locally by zero-eval deterministic engine · Research & scenario demo only — NOT financial or betting advice'
            )}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopyMarkdown()}
              className="px-3 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 cursor-pointer hover:border-sky-400"
              style={{ borderColor: 'var(--border-strong)', color: copiedMd ? '#4ade80' : 'var(--text-primary)' }}
            >
              {copiedMd ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedMd ? L('已复制 Markdown 简报', 'Copied Markdown') : L('复制 Markdown 简报', 'Copy Markdown')}</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadMarkdown}
              className="px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              style={{ backgroundColor: 'var(--accent-primary)', color: '#06111e' }}
            >
              <Download className="w-3.5 h-3.5" />
              <span>{L('下载 .md 压力测试报告', 'Download .md Report')}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

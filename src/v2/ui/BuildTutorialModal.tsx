import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Play,
  Sparkles,
  X,
} from 'lucide-react';
import { WorldLineEngine } from '../engine';
import type { WorldScenario } from '../types';

interface BuildTutorialModalProps {
  open: boolean;
  scenario: WorldScenario;
  onClose: () => void;
  onRunCustomSeed?: (seed: number) => void;
}

interface MonteCarloRow {
  endingId: string;
  title: string;
  badge: string;
  color: string;
  count: number;
  pct: number;
  sampleSeed: number;
}

const TONE_COLOR: Record<string, string> = {
  utopia: '#76b900',
  cataclysm: '#f43f5e',
  twist: '#f59e0b',
  dystopia: '#38bdf8',
};

export const BuildTutorialModal: React.FC<BuildTutorialModalProps> = ({
  open,
  scenario,
  onClose,
  onRunCustomSeed,
}) => {
  const steps = scenario.buildGuide ?? [];
  const [stepIdx, setStepIdx] = useState(0);
  const [copied, setCopied] = useState(false);
  const [mcRows, setMcRows] = useState<MonteCarloRow[] | null>(null);
  const [mcTotal, setMcTotal] = useState(0);

  const curStep = steps[stepIdx] ?? steps[0];

  const snippetJson = useMemo(() => {
    if (!curStep) return '';
    const slice = scenario[curStep.configKey];
    return JSON.stringify({ [curStep.configKey]: slice }, null, 2);
  }, [curStep, scenario]);

  if (!open || steps.length === 0 || !curStep) return null;

  const runMonteCarlo = () => {
    const runs = 40;
    const counts = new Map<string, { count: number; sampleSeed: number }>();
    for (let i = 0; i < runs; i++) {
      const s = scenario.meta.seed + i * 3571 + 17;
      const eng = new WorldLineEngine(scenario, s);
      eng.stepDays(260);
      if (eng.ending) {
        const prev = counts.get(eng.ending.id);
        counts.set(eng.ending.id, {
          count: (prev?.count ?? 0) + 1,
          sampleSeed: prev?.sampleSeed ?? s,
        });
      }
    }
    const rows: MonteCarloRow[] = scenario.endings.map((e) => {
      const hit = counts.get(e.id);
      const count = hit?.count ?? 0;
      return {
        endingId: e.id,
        title: e.title,
        badge: e.badge,
        color: TONE_COLOR[e.tone] ?? '#38bdf8',
        count,
        pct: Math.round((count / runs) * 100),
        sampleSeed: hit?.sampleSeed ?? scenario.meta.seed,
      };
    });
    rows.sort((a, b) => b.count - a.count);
    setMcRows(rows);
    setMcTotal(runs);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(snippetJson);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(4, 7, 14, 0.84)', backdropFilter: 'blur(6px)' }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="tutorial-title"
        className="w-full max-w-4xl rounded-xl border shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-strong)' }}
      >
        {/* Header */}
        <div
          className="px-5 py-3.5 border-b flex items-center justify-between gap-3"
          style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'rgba(9, 14, 26, 0.9)' }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <BookOpen className="w-4 h-4 shrink-0" style={{ color: scenario.meta.themeAccent }} />
            <div className="min-w-0">
              <h2 id="tutorial-title" className="text-sm font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                实战建模工坊 · 一步步搭建《{scenario.meta.name}》
              </h2>
              <p className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                开源 Scenario-as-Code 教程：把任何现实热点拆解为可验证、可对照的多方博弈沙盒
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg cursor-pointer hover:bg-slate-700/50"
            style={{ color: 'var(--text-muted)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Stepper Pills */}
        <div
          className="px-5 py-2.5 border-b flex items-center gap-1.5 overflow-x-auto"
          style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-input)' }}
        >
          {steps.map((s, idx) => {
            const active = idx === stepIdx;
            return (
              <button
                key={s.stepNumber}
                type="button"
                onClick={() => setStepIdx(idx)}
                className="px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap cursor-pointer border transition-colors"
                style={{
                  backgroundColor: active ? `${scenario.meta.themeAccent}22` : 'transparent',
                  borderColor: active ? scenario.meta.themeAccent : 'var(--border-subtle)',
                  color: active ? scenario.meta.themeAccent : 'var(--text-secondary)',
                }}
              >
                Step {s.stepNumber} · {s.title.slice(0, 10)}
              </button>
            );
          })}
        </div>

        {/* Body: Left Explanation + Right Live JSON Config / Monte Carlo Lab */}
        <div className="flex-1 overflow-y-auto genesis-scroll p-5 grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
          {/* Left Column: Tutorial Narrative */}
          <div className="lg:col-span-6 space-y-3.5">
            <div className="space-y-1">
              <span
                className="inline-block font-mono text-[10px] px-2 py-0.5 rounded-full"
                style={{ backgroundColor: `${scenario.meta.themeAccent}22`, color: scenario.meta.themeAccent }}
              >
                STEP {curStep.stepNumber} / {steps.length} · 字段 `{curStep.configKey}`
              </span>
              <h3 className="text-base font-bold" style={{ color: 'var(--text-primary)' }}>
                {curStep.title}
              </h3>
            </div>

            <div className="p-3 rounded-lg border space-y-1" style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}>
              <div className="text-[10px] font-mono uppercase" style={{ color: 'var(--accent-primary)' }}>
                核心建模原则
              </div>
              <p className="leading-relaxed" style={{ color: 'var(--text-primary)' }}>
                {curStep.concept}
              </p>
            </div>

            <div className="p-3 rounded-lg border space-y-1" style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}>
              <div className="text-[10px] font-mono uppercase" style={{ color: '#facc15' }}>
                为什么这一步决定推演质量
              </div>
              <p className="leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                {curStep.whyItMatters}
              </p>
            </div>

            <div
              className="p-3 rounded-lg border space-y-1"
              style={{
                backgroundColor: `${scenario.meta.themeAccent}10`,
                borderColor: `${scenario.meta.themeAccent}44`,
              }}
            >
              <div className="text-[10px] font-mono uppercase" style={{ color: scenario.meta.themeAccent }}>
                英伟达真实事件映射
              </div>
              <p className="leading-relaxed" style={{ color: 'var(--text-primary)' }}>
                {curStep.realWorldMapping}
              </p>
            </div>

            {/* Built-in 40-Seed Monte Carlo Probability Lab */}
            <div className="p-3.5 rounded-lg border space-y-2.5" style={{ backgroundColor: 'rgba(12, 19, 34, 0.9)', borderColor: 'var(--border-strong)' }}>
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
                  <BarChart3 className="w-3.5 h-3.5" style={{ color: '#38bdf8' }} />
                  <span>40 组平行世界线蒙特卡洛压力测试</span>
                </span>
                <button
                  type="button"
                  onClick={runMonteCarlo}
                  className="px-2.5 py-1 rounded-full text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                  style={{ backgroundColor: '#38bdf8', color: '#06111e' }}
                >
                  <Sparkles className="w-3 h-3" />
                  <span>{mcRows ? '重跑 40 组' : '一键跑分布'}</span>
                </button>
              </div>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                瞬时无头运行 40 个不同 Seed 的完整演化，直接查看每种现实结局的自然发生概率，并可点击任意结局跳进对应代表种子。
              </p>

              {mcRows && (
                <div className="space-y-2 pt-1">
                  {mcRows.map((row) => (
                    <div key={row.endingId} className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] gap-2">
                        <span className="font-semibold truncate" style={{ color: row.color }}>
                          {row.badge} · {row.title}
                        </span>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono font-bold" style={{ color: 'var(--text-primary)' }}>
                            {row.pct}% ({row.count}/{mcTotal})
                          </span>
                          {row.count > 0 && onRunCustomSeed && (
                            <button
                              type="button"
                              onClick={() => {
                                onRunCustomSeed(row.sampleSeed);
                                onClose();
                              }}
                              className="px-1.5 py-0.5 rounded border text-[10px] cursor-pointer hover:border-sky-400"
                              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                            >
                              体验 #{row.sampleSeed}
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: 'rgba(148,163,184,0.16)' }}>
                        <div className="h-full transition-all duration-300" style={{ width: `${row.pct}%`, backgroundColor: row.color }} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Real Editable-Reference JSON Schema Slice */}
          <div className="lg:col-span-6 flex flex-col rounded-lg border overflow-hidden" style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}>
            <div className="px-3 py-2 border-b flex items-center justify-between" style={{ borderColor: 'var(--border-subtle)' }}>
              <span className="font-mono text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                nvidia_11_days.worldline.json → {curStep.configKey}
              </span>
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="px-2 py-0.5 rounded border text-[10px] flex items-center gap-1 cursor-pointer hover:border-sky-400"
                style={{ borderColor: 'var(--border-subtle)', color: copied ? '#4ade80' : 'var(--text-secondary)' }}
              >
                {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                <span>{copied ? '已复制片段' : '复制本步 JSON'}</span>
              </button>
            </div>
            <pre
              className="flex-1 p-3 text-[11px] leading-relaxed overflow-auto genesis-scroll max-h-[430px]"
              style={{ color: '#cbd5e1', fontFamily: 'var(--font-mono)' }}
            >
              {snippetJson}
            </pre>
          </div>
        </div>

        {/* Footer Controls */}
        <div
          className="px-5 py-3 border-t flex items-center justify-between gap-2"
          style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-input)' }}
        >
          <button
            type="button"
            disabled={stepIdx === 0}
            onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
            className="px-3 py-1.5 rounded border text-xs flex items-center gap-1 cursor-pointer disabled:opacity-35"
            style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>上一步</span>
          </button>

          <div className="flex items-center gap-2">
            {stepIdx < steps.length - 1 ? (
              <button
                type="button"
                onClick={() => setStepIdx((i) => Math.min(steps.length - 1, i + 1))}
                className="px-4 py-1.5 rounded text-xs font-bold flex items-center gap-1 cursor-pointer"
                style={{ backgroundColor: 'var(--accent-primary)', color: '#06111e' }}
              >
                <span>下一步：{steps[stepIdx + 1]?.title.slice(0, 10)}</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-1.5 rounded text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                style={{ backgroundColor: scenario.meta.themeAccent, color: '#06111e' }}
              >
                <Play className="w-3.5 h-3.5" />
                <span>返回主视图对照现实</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  Code2,
  ExternalLink,
  Globe2,
  Loader2,
  Network,
  Play,
  Plus,
  Radar,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Zap,
} from 'lucide-react';
import { isLLMConfigured, type LLMConfig } from '../../ai/llm-client';
import type { ScenarioQualityGateResult } from '../quality-gate';
import { formatExprForHuman } from '../human-expr';
import {
  compileBlueprintWithQualityGate,
  extractStakeholderBlueprint,
  type StakeholderBlueprint,
} from '../hybrid-builder';
import {
  classifyEvidenceStance,
  computeCredibilityReport,
  decomposePromptToQueries,
  runLiveResearch,
  runSupplementalSearch,
  type EvidenceAngle,
  type LiveResearchResult,
  type ResearchDepth,
  type ResearchEvidenceItem,
} from '../research-pipeline';
import type { WorldScenario } from '../types';

interface VisualModelingTheaterProps {
  prompt: string;
  extraQuestion: string;
  depth?: ResearchDepth;
  cutoffDate?: string;
  llmConfig: LLMConfig;
  onBack: () => void;
  onOpenSettings?: () => void;
  onLaunchScenario: (scenario: WorldScenario) => void;
}

type PipelineStage = 'decompose' | 'search' | 'graph' | 'converge' | 'ready';

const FACTION_PALETTE = ['#22c55e', '#e5e5e5', '#ff3b30', '#eab308'];

const NODE_COORDS = [
  { x: 132, y: 84 },
  { x: 428, y: 84 },
  { x: 428, y: 256 },
  { x: 132, y: 256 },
];

const STANCE_META = {
  stabilize: { label: '稳盘支撑', color: '#22c55e', bg: 'rgba(34, 197, 94, 0.14)' },
  pressure: { label: '风险施压', color: '#ff3b30', bg: 'rgba(255, 59, 48, 0.14)' },
  neutral: { label: '背景事实', color: '#d4d4d4', bg: 'rgba(255, 255, 255, 0.08)' },
} as const;

const TONE_COLOR: Record<string, string> = {
  utopia: '#22c55e',
  cataclysm: '#ff3b30',
  twist: '#eab308',
  dystopia: '#d4d4d4',
};

export const VisualModelingTheater: React.FC<VisualModelingTheaterProps> = ({
  prompt,
  extraQuestion,
  depth = 'deep',
  cutoffDate,
  llmConfig,
  onBack,
  onOpenSettings,
  onLaunchScenario,
}) => {
  const [stage, setStage] = useState<PipelineStage>('decompose');
  const [inspectorTab, setInspectorTab] = useState<'evidence' | 'params' | 'relations' | 'formulas'>('evidence');
  const [angleFilter, setAngleFilter] = useState<'all' | EvidenceAngle>('all');
  const [selectedFactionIdx, setSelectedFactionIdx] = useState<number | null>(null);

  const decomposed = useMemo(() => decomposePromptToQueries(prompt), [prompt]);
  const [research, setResearch] = useState<LiveResearchResult | null>(null);
  const [visibleEvidenceCount, setVisibleEvidenceCount] = useState(0);
  const [visibleFactionCount, setVisibleFactionCount] = useState(0);
  const [visibleRelationCount, setVisibleRelationCount] = useState(0);
  const [sweepProgress, setSweepProgress] = useState(0);

  const [blueprint, setBlueprint] = useState<StakeholderBlueprint | null>(null);
  const [gateResult, setGateResult] = useState<ScenarioQualityGateResult | null>(null);
  const [autoRebalanceEnabled, setAutoRebalanceEnabled] = useState(false);
  const [pipelineError, setPipelineError] = useState<string | null>(null);

  const [customFactText, setCustomFactText] = useState('');
  const [extraSearching, setExtraSearching] = useState(false);
  const [newRelFrom, setNewRelFrom] = useState('');
  const [newRelTo, setNewRelTo] = useState('');
  const [newRelLabel, setNewRelLabel] = useState('');

  const cancelledRef = useRef(false);

  useEffect(() => {
    cancelledRef.current = false;
    const sleep = (ms: number) => new Promise((r) => window.setTimeout(r, ms));

    async function runPipeline() {
      try {
        setStage('decompose');
        setVisibleEvidenceCount(0);
        setVisibleFactionCount(0);
        setVisibleRelationCount(0);
        setSweepProgress(0);
        setPipelineError(null);

        await sleep(220);
        if (cancelledRef.current) return;

        setStage('search');
        const res = await runLiveResearch(prompt, { depth, cutoffDate });
        if (cancelledRef.current) return;
        setResearch(res);

        const stepSize = res.items.length > 12 ? 4 : 1;
        for (let i = stepSize; i <= res.items.length + stepSize; i += stepSize) {
          if (cancelledRef.current) return;
          setVisibleEvidenceCount(Math.min(res.items.length, i));
          await sleep(55);
        }

        setStage('graph');
        const bp = await extractStakeholderBlueprint(
          prompt,
          extraQuestion || prompt,
          llmConfig,
          res.items,
          res.entities
        );
        if (cancelledRef.current) return;
        setBlueprint(bp);

        for (let i = 1; i <= bp.factions.length; i++) {
          if (cancelledRef.current) return;
          setVisibleFactionCount(i);
          await sleep(110);
        }
        for (let i = 1; i <= bp.relationships.length; i++) {
          if (cancelledRef.current) return;
          setVisibleRelationCount(i);
          await sleep(90);
        }

        setStage('converge');
        const compiled = compileBlueprintWithQualityGate(bp, { autoRebalance: false });
        if (cancelledRef.current) return;
        setAutoRebalanceEnabled(false);
        setGateResult(compiled);

        for (const stepVal of [12, 26, 40]) {
          if (cancelledRef.current) return;
          setSweepProgress(stepVal);
          await sleep(80);
        }

        if (!cancelledRef.current) {
          setStage('ready');
        }
      } catch (err) {
        if (!cancelledRef.current) {
          setPipelineError(err instanceof Error ? err.message : String(err));
          setStage('ready');
        }
      }
    }

    void runPipeline();
    return () => {
      cancelledRef.current = true;
    };
  }, [prompt, extraQuestion, depth, cutoffDate, llmConfig]);

  const applyBlueprintChange = (nextBp: StakeholderBlueprint, rebalanceOverride?: boolean) => {
    const rebalance = rebalanceOverride ?? autoRebalanceEnabled;
    setBlueprint(nextBp);
    const compiled = compileBlueprintWithQualityGate(nextBp, { autoRebalance: rebalance });
    setGateResult(compiled);
  };

  const handleToggleAutoRebalance = () => {
    if (!blueprint) return;
    const nextVal = !autoRebalanceEnabled;
    setAutoRebalanceEnabled(nextVal);
    applyBlueprintChange(blueprint, nextVal);
  };

  const handleToggleEvidence = (evId: string) => {
    if (!blueprint) return;
    const nextItems = (blueprint.evidenceItems ?? []).map((item) =>
      item.id === evId ? { ...item, included: !item.included } : item
    );
    applyBlueprintChange({ ...blueprint, evidenceItems: nextItems });
  };

  const handleAddCustomEvidence = () => {
    if (!blueprint || !customFactText.trim()) return;
    const txt = customFactText.trim();
    const cls = classifyEvidenceStance(txt, decomposed.domain);
    const nextCard: ResearchEvidenceItem = {
      id: `ev_manual_${Date.now().toString(36).slice(-4)}`,
      title: txt.slice(0, 52),
      snippet: txt,
      source: '用户补充情报',
      publishedAt: '刚刚',
      channel: 'user_input',
      angle: cls.stance === 'pressure' ? 'risk' : cls.stance === 'stabilize' ? 'support' : 'core',
      stance: cls.stance,
      isAuthority: true,
      linkedFactionIndex: cls.linkedFactionIndex,
      included: true,
    };
    const nextItems = [nextCard, ...(blueprint.evidenceItems ?? [])];
    setVisibleEvidenceCount(nextItems.length);
    applyBlueprintChange({ ...blueprint, evidenceItems: nextItems });
    setCustomFactText('');
  };

  const handleSupplementalSearch = async () => {
    if (!blueprint || !customFactText.trim() || extraSearching) return;
    setExtraSearching(true);
    try {
      const extra = await runSupplementalSearch(customFactText.trim(), cutoffDate, decomposed.domain);
      if (extra.length > 0) {
        const existingTitles = new Set((blueprint.evidenceItems ?? []).map((i) => i.title.slice(0, 20)));
        const fresh = extra.filter((i) => !existingTitles.has(i.title.slice(0, 20)));
        if (fresh.length > 0) {
          const nextItems = [...(blueprint.evidenceItems ?? []), ...fresh];
          setVisibleEvidenceCount(nextItems.length);
          applyBlueprintChange({ ...blueprint, evidenceItems: nextItems });
        }
      }
      setCustomFactText('');
    } finally {
      setExtraSearching(false);
    }
  };

  const handleUpdateParam = (paramId: string, val: number) => {
    if (!blueprint) return;
    applyBlueprintChange({
      ...blueprint,
      keyParams: blueprint.keyParams.map((p) => (p.id === paramId ? { ...p, value: val } : p)),
    });
  };

  const handleAddRelation = () => {
    if (!blueprint || !newRelFrom.trim() || !newRelTo.trim()) return;
    const nextRels = [
      ...blueprint.relationships,
      {
        id: `rel_custom_${Date.now().toString(36).slice(-4)}`,
        fromActor: newRelFrom.trim(),
        toActor: newRelTo.trim(),
        kind: 'leverage' as const,
        label: newRelLabel.trim() || '关键利益牵扯',
        flippedLabel: '立场反转倒戈',
        flipHint: '用户手动补充的真实牵扯：压力突破红线时触发倒戈',
      },
    ];
    setVisibleRelationCount(nextRels.length);
    applyBlueprintChange({ ...blueprint, relationships: nextRels });
    setNewRelFrom('');
    setNewRelTo('');
    setNewRelLabel('');
  };

  const handleRemoveRelation = (relId: string) => {
    if (!blueprint) return;
    applyBlueprintChange({
      ...blueprint,
      relationships: blueprint.relationships.filter((r) => r.id !== relId),
    });
  };

  const allEvidence = blueprint?.evidenceItems ?? research?.items ?? [];
  const shownEvidence = stage === 'ready' ? allEvidence : allEvidence.slice(0, visibleEvidenceCount);
  const includedEvidenceCount = allEvidence.filter((e) => e.included).length;

  const liveCredibility = useMemo(
    () =>
      computeCredibilityReport(allEvidence, research?.sourcesChecked ?? [], {
        apiUnavailable: research?.mode === 'api_unavailable',
        entityTokens: [...decomposed.entities, ...(decomposed.wikiQuery ? [decomposed.wikiQuery] : [])],
      }),
    [allEvidence, research, decomposed]
  );

  const filteredEvidence = useMemo(() => {
    return shownEvidence.filter((ev) => {
      if (selectedFactionIdx !== null && ev.linkedFactionIndex !== selectedFactionIdx) return false;
      if (angleFilter !== 'all' && ev.angle !== angleFilter) return false;
      return true;
    });
  }, [shownEvidence, selectedFactionIdx, angleFilter]);

  const stageOrder: PipelineStage[] = ['decompose', 'search', 'graph', 'converge', 'ready'];
  const stageIdx = stageOrder.indexOf(stage);

  const stageSteps = [
    { id: 'decompose', num: '01', label: '拆解', done: stageIdx > 0, active: stage === 'decompose' },
    { id: 'search', num: '02', label: '深搜', done: stageIdx > 1, active: stage === 'search' },
    { id: 'graph', num: '03', label: '建图', done: stageIdx > 2, active: stage === 'graph' },
    { id: 'converge', num: '04', label: '收敛', done: stageIdx > 3, active: stage === 'converge' },
  ];

  const factionPowers = gateResult?.scenario.factions.map((f) => f.initialPower) ?? [52, 48, 52, 46];
  const credColor =
    liveCredibility.overallScore >= 80
      ? 'var(--accent-success)'
      : liveCredibility.overallScore >= 60
        ? 'var(--text-primary)'
        : 'var(--accent-gold)';

  const channelsTooltip = [
    liveCredibility.disclaimer,
    ...(research?.sourcesChecked ?? []).map(
      (s) => `${s.name}: ${s.status === 'ok' ? `${s.count}条` : '异常/跳过'}`
    ),
    ...(research && research.staleFilteredCount > 0
      ? [`已自动过滤 ${research.staleFilteredCount} 条超 1 年过期旧闻`]
      : []),
  ].join('\n');

  const gateTooltip = (gateResult?.checks ?? [])
    .map((c) => `${c.passed ? '✓' : '✗'} ${c.label}: ${c.detail}`)
    .join('\n');

  return (
    <div
      className="gb-ticks border overflow-hidden flex flex-col flex-1 min-h-0 lg:h-full"
      style={{
        backgroundColor: 'var(--bg-panel)',
        borderColor: 'var(--border-strong)',
      }}
    >
      {/* Compact Single-Row Top Progress Bar */}
      <div
        className="px-4 py-2.5 border-b flex items-center justify-between gap-3 shrink-0"
        style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--surface-raised)' }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <Radar
            className={`w-4 h-4 shrink-0 ${stage !== 'ready' ? 'animate-spin' : ''}`}
            style={{ color: stage === 'ready' ? 'var(--accent-success)' : 'var(--text-primary)' }}
          />
          <span className="text-sm font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
            {blueprint?.title || '正在检索并构建推演模型…'}
          </span>
          <span
            className="text-[11px] px-2 py-0.5 border shrink-0"
            style={{
              borderColor: 'var(--border-strong)',
              color: 'var(--text-secondary)',
            }}
          >
            {decomposed.domainProfile.label}
          </span>
          {research && (
            <span
              className="hidden md:inline-block gb-num text-[11px] px-2 py-0.5 border shrink-0"
              style={{
                borderColor: 'var(--border-subtle)',
                color: research.mode === 'live_web' ? 'var(--accent-success)' : 'var(--accent-gold)',
              }}
              title={channelsTooltip}
            >
              {research.mode === 'live_web'
                ? `扫描 ${research.rawScannedCount} → 精选 ${Math.max(0, allEvidence.length - 1)} 条 (${research.elapsedMs}ms)`
                : research.mode === 'api_unavailable'
                  ? '静态演示（联网检索未启用）'
                  : '离线解析模式'}
            </span>
          )}
          {cutoffDate && (
            <span
              className="gb-num text-[11px] px-2 py-0.5 border shrink-0"
              style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
            >
              ≤ {cutoffDate}
            </span>
          )}
        </div>

        <div className="hidden sm:flex items-center gap-1 gb-num text-[11px] shrink-0">
          {stageSteps.map((s) => (
            <div
              key={s.id}
              className="px-2 py-0.5 border flex items-center gap-1"
              style={{
                backgroundColor: s.active ? 'var(--surface-inverted)' : 'transparent',
                borderColor: s.active || s.done ? 'var(--border-strong)' : 'var(--border-subtle)',
                color: s.active
                  ? 'var(--accent-ink)'
                  : s.done
                    ? 'var(--accent-success)'
                    : 'var(--text-muted)',
              }}
            >
              {s.active ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : s.done ? (
                <CheckCircle2 className="w-3 h-3" />
              ) : (
                <span>{s.num}</span>
              )}
              <span>{s.label}</span>
            </div>
          ))}
        </div>
      </div>

      {pipelineError && (
        <div
          className="px-4 py-1.5 text-xs border-b shrink-0"
          style={{ backgroundColor: 'var(--accent-danger-soft)', borderColor: 'var(--accent-danger)', color: 'var(--text-primary)' }}
        >
          建模过程提示：{pipelineError}
        </div>
      )}

      {research?.mode === 'api_unavailable' && (
        <div
          className="px-4 py-1.5 border-b flex items-center justify-between gap-3 text-xs shrink-0"
          style={{
            backgroundColor: 'var(--accent-danger-soft)',
            borderColor: 'var(--accent-danger)',
            color: 'var(--text-primary)',
          }}
        >
          <span className="truncate">
            <strong>静态演示模式：</strong>
            {research.apiErrorNote || '联网检索接口 (/api/research) 当前不可达，仅基于你的输入做离线框架推演；本地运行 npm run dev 或部署后端代理即可开启 7 路实搜。'}
          </span>
        </div>
      )}

      {/* Compact Long-Tail Honest AI Upgrade Notice (offline general fallback only) */}
      {blueprint?.coverageLevel === 'general_fallback' && !isLLMConfigured(llmConfig) && (
        <div
          className="px-4 py-1.5 border-b flex items-center justify-between gap-3 text-xs shrink-0"
          style={{
            backgroundColor: 'var(--accent-gold-soft)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-secondary)',
          }}
        >
          <div className="flex items-center gap-2 min-w-0 truncate">
            <Sparkles className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent-gold)' }} />
            <span className="truncate">
              该主题属于本地未细分的小众或长尾品类，当前使用通用四方框架承接已检索到的 {includedEvidenceCount} 条实时情报。接入大模型 API 后将通读报道并为您定制专属推演。
            </span>
          </div>
          {onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="gb-outline-btn px-2.5 py-0.5 text-xs font-semibold cursor-pointer shrink-0"
              style={{ borderColor: 'var(--accent-gold)', color: 'var(--accent-gold)' }}
            >
              接入 AI 接口
            </button>
          )}
        </div>
      )}

      {/* Main Split-Screen Locked Workbench (Zero outer page scroll on desktop; independent internal module scroll!) */}
      <div
        className="flex-1 min-h-0 flex flex-col md:grid md:grid-cols-12 divide-y md:divide-y-0 md:divide-x overflow-y-auto md:overflow-hidden"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        {/* LEFT HALF: Flexible Auto-Scaling SVG Constellation + Compact 2x2 40-Seed Convergence */}
        <div
          className="md:col-span-6 p-3.5 flex flex-col gap-3 shrink-0 md:shrink md:min-h-0 md:overflow-hidden"
          style={{ backgroundColor: 'var(--surface-base)' }}
        >
          <div className="flex items-center justify-between text-xs shrink-0">
            <span className="font-semibold flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
              <Network className="w-3.5 h-3.5" />
              <span>势力网络与利益牵扯图谱</span>
            </span>
            <span className="gb-num text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {selectedFactionIdx !== null
                ? `聚焦阵营 #${selectedFactionIdx + 1}（再点取消）`
                : '点击阵营可筛选支撑情报'}
            </span>
          </div>

          {/* Flexible SVG Container — Scales cleanly to fit ANY desktop viewport height without overflowing! */}
          <div
            className="flex-1 min-h-[220px] border relative overflow-hidden flex items-center justify-center"
            style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--surface-base)' }}
          >
            <svg
              viewBox="0 0 560 340"
              preserveAspectRatio="xMidYMid meet"
              className="w-full h-full block select-none"
            >
              <defs>
                <marker id="rel-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                  <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#f5f5f5" fillOpacity="0.82" />
                </marker>
              </defs>

              <circle cx="280" cy="170" r="54" fill="none" stroke="rgba(255,255,255,0.14)" strokeDasharray="3 4" />
              <circle cx="280" cy="170" r="114" fill="none" stroke="rgba(255,255,255,0.10)" strokeDasharray="4 6" />
              <circle cx="280" cy="170" r="168" fill="none" stroke="rgba(255,255,255,0.06)" />
              <line x1="280" y1="14" x2="280" y2="326" stroke="rgba(255,255,255,0.07)" />
              <line x1="24" y1="170" x2="536" y2="170" stroke="rgba(255,255,255,0.07)" />

              {blueprint &&
                blueprint.factions.slice(0, visibleFactionCount).map((_, idx) => {
                  const pt = NODE_COORDS[idx];
                  const col = FACTION_PALETTE[idx % FACTION_PALETTE.length];
                  const dimmed = selectedFactionIdx !== null && selectedFactionIdx !== idx;
                  return (
                    <line
                      key={`spoke_${idx}`}
                      x1="280"
                      y1="170"
                      x2={pt.x}
                      y2={pt.y}
                      stroke={col}
                      strokeOpacity={dimmed ? 0.14 : 0.35}
                      strokeWidth={dimmed ? 1 : 1.5}
                      strokeDasharray="4 4"
                    />
                  );
                })}

              {blueprint &&
                blueprint.relationships.slice(0, visibleRelationCount).map((rel, idx) => {
                  const fromIdx = idx % 4;
                  const toIdx = (idx + 1) % 4;
                  const a = NODE_COORDS[fromIdx];
                  const b = NODE_COORDS[toIdx];
                  const mx = (a.x + b.x) / 2;
                  const my = (a.y + b.y) / 2;
                  const cx = mx + (mx - 280) * 0.24;
                  const cy = my + (my - 170) * 0.24;
                  const highlighted =
                    selectedFactionIdx === null || selectedFactionIdx === fromIdx || selectedFactionIdx === toIdx;
                  return (
                    <g key={rel.id} opacity={highlighted ? 1 : 0.2}>
                      <path
                        d={`M ${a.x} ${a.y} Q ${cx} ${cy} ${b.x} ${b.y}`}
                        fill="none"
                        stroke="rgba(245, 245, 245, 0.55)"
                        strokeWidth="1.4"
                        strokeDasharray="5 4"
                        markerEnd="url(#rel-arrow)"
                      />
                      <rect
                        x={cx - 46}
                        y={cy - 10}
                        width="92"
                        height="20"
                        fill="#0c0c0c"
                        stroke="rgba(255, 255, 255, 0.32)"
                        strokeWidth="1"
                      />
                      <text x={cx} y={cy + 3.5} textAnchor="middle" fill="#e5e5e5" fontSize="9.5" fontWeight="600">
                        {rel.label.slice(0, 8)}
                      </text>
                    </g>
                  );
                })}

              {/* Central Core */}
              <g>
                <circle
                  cx="280"
                  cy="170"
                  r={stage === 'search' ? 37 : 32}
                  fill="rgba(255, 255, 255, 0.06)"
                  stroke="#f5f5f5"
                  strokeWidth="1.5"
                />
                <circle cx="280" cy="170" r="24" fill="#050505" stroke="rgba(255,255,255,0.35)" strokeWidth="1" />
                <text x="280" y="167" textAnchor="middle" fill="#f5f5f5" fontSize="10" fontWeight="700">
                  {stage === 'decompose'
                    ? '拆解中'
                    : stage === 'search'
                      ? '深搜中'
                      : stage === 'graph'
                        ? '建图中'
                        : `覆盖 ${liveCredibility.overallScore}`}
                </text>
                <text x="280" y="181" textAnchor="middle" fill="#a3a3a3" fontSize="8.5" fontFamily="monospace">
                  {includedEvidenceCount} 条情报
                </text>
              </g>

              {/* 4 Architectural Faction Plates */}
              {blueprint &&
                blueprint.factions.slice(0, visibleFactionCount).map((fac, idx) => {
                  const pt = NODE_COORDS[idx];
                  const col = FACTION_PALETTE[idx % FACTION_PALETTE.length];
                  const power = factionPowers[idx] ?? 50;
                  const linkedEvCount = allEvidence.filter((e) => e.included && e.linkedFactionIndex === idx).length;
                  const selected = selectedFactionIdx === idx;
                  const dimmed = selectedFactionIdx !== null && !selected;

                  return (
                    <g
                      key={fac.id}
                      transform={`translate(${pt.x}, ${pt.y})`}
                      onClick={() => setSelectedFactionIdx((cur) => (cur === idx ? null : idx))}
                      className="cursor-pointer"
                      opacity={dimmed ? 0.32 : 1}
                    >
                      <rect
                        x="-92"
                        y="-33"
                        width="184"
                        height="66"
                        fill="#0c0c0c"
                        stroke={selected ? '#ffffff' : col}
                        strokeWidth={selected ? 2.2 : 1.3}
                      />
                      <rect x="-82" y="-17" width="8" height="8" fill={col} />
                      <text x="-68" y="-9" fill="#f5f5f5" fontSize="11.5" fontWeight="700">
                        {fac.shortName.slice(0, 9)}
                      </text>
                      <rect x="48" y="-23" width="34" height="17" fill="#171717" stroke={col} strokeWidth="0.9" />
                      <text x="65" y="-11" textAnchor="middle" fill={col} fontSize="10" fontWeight="700" fontFamily="monospace">
                        {power}
                      </text>
                      <text x="-82" y="9" fill="#a3a3a3" fontSize="9.2">
                        {fac.role.slice(0, 17)}
                        {fac.role.length > 17 ? '…' : ''}
                      </text>
                      <text x="-82" y="24" fill={fac.isChallenger ? '#ff3b30' : '#22c55e'} fontSize="8.8" fontWeight="600">
                        {fac.isChallenger ? '施压/变量方' : '稳盘/基本盘'} · {linkedEvCount} 条支撑
                      </text>
                    </g>
                  );
                })}
            </svg>
          </div>

          {/* Compact 2x2 40-Seed Convergence Strip (Quality checks tucked cleanly into badge tooltip!) */}
          <div
            className="p-3 border space-y-2 shrink-0"
            style={{ backgroundColor: 'var(--surface-raised)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
                <ShieldCheck className="w-3.5 h-3.5" style={{ color: gateResult?.passed ? 'var(--accent-success)' : 'var(--text-secondary)' }} />
                <span>
                  {stage === 'ready'
                    ? '40 组白盒蒙特卡洛收敛分布'
                    : `40 组平行世界线收敛校验中（${sweepProgress}/40）…`}
                </span>
              </span>
              {gateResult && (
                <div className="flex items-center gap-1.5 shrink-0">
                  {(gateResult.skewWarning || gateResult.autoRebalanced) && (
                    <button
                      type="button"
                      onClick={handleToggleAutoRebalance}
                      className="gb-num text-[10px] px-1.5 py-0.5 border cursor-pointer transition-colors"
                      style={{
                        borderColor: gateResult.autoRebalanced ? 'var(--accent-gold)' : 'var(--border-subtle)',
                        color: gateResult.autoRebalanced ? 'var(--accent-gold)' : 'var(--text-secondary)',
                      }}
                      title={
                        gateResult.autoRebalanced
                          ? `${gateResult.rebalanceSummary}（点击恢复未改动原始分布）`
                          : '当前显示原始白盒概率（存在单边倾向）；点击可切换沙盘均衡预览'
                      }
                    >
                      {gateResult.autoRebalanced ? '关闭均衡预览' : '单边·原样保留'}
                    </button>
                  )}
                  <span
                    title={gateTooltip}
                    className="gb-num text-[11px] px-2 py-0.5 border font-semibold cursor-help"
                    style={{
                      borderColor: gateResult.passed ? 'var(--accent-success)' : 'var(--accent-danger)',
                      color: gateResult.passed ? 'var(--accent-success)' : 'var(--accent-danger)',
                    }}
                  >
                    {gateResult.autoRebalanced
                      ? `均衡预览 (${gateResult.rawDistribution[0]?.pct ?? 0}%→${gateResult.previewDistribution[0]?.pct ?? 0}%)`
                      : gateResult.passed
                        ? '4/4 质检通过'
                        : '需微调参数'}
                  </span>
                </div>
              )}
            </div>

            {gateResult ? (
              <div className="grid grid-cols-2 gap-x-4 gap-y-1.5">
                {gateResult.previewDistribution.map((row) => {
                  const tone = gateResult.scenario.endings.find((e) => e.id === row.endingId)?.tone ?? 'dystopia';
                  const col = TONE_COLOR[tone] ?? '#d4d4d4';
                  return (
                    <div key={row.endingId} className="space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="truncate" style={{ color: 'var(--text-secondary)' }}>
                          <strong style={{ color: col }}>{row.badge}</strong> {row.title}
                        </span>
                        <span className="gb-num font-bold shrink-0 ml-1.5" style={{ color: col }}>
                          {row.pct}%
                        </span>
                      </div>
                      <div className="h-1 overflow-hidden" style={{ backgroundColor: 'var(--surface-control)' }}>
                        <div className="h-full" style={{ width: `${row.pct}%`, backgroundColor: col }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="h-12 flex items-center justify-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>正在运行 40 组白盒模拟…</span>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT HALF: Lean Fixed Header + Generous Internally Scrollable Evidence / Sliders / Relations */}
        <div className="md:col-span-6 p-3.5 flex flex-col gap-2.5 shrink-0 md:shrink md:min-h-0 md:h-full md:overflow-hidden">
          {/* Clean Monochrome Tab Bar */}
          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setInspectorTab('evidence')}
              className="h-8 px-3 border text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
              style={{
                backgroundColor: inspectorTab === 'evidence' ? 'var(--surface-inverted)' : 'transparent',
                borderColor: inspectorTab === 'evidence' ? 'var(--surface-inverted)' : 'var(--border-subtle)',
                color: inspectorTab === 'evidence' ? 'var(--accent-ink)' : 'var(--text-secondary)',
              }}
            >
              <Search className="w-3.5 h-3.5" />
              <span>深度情报 ({includedEvidenceCount}/{allEvidence.length})</span>
            </button>

            <button
              type="button"
              disabled={!blueprint}
              onClick={() => setInspectorTab('params')}
              className="h-8 px-3 border text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-45"
              style={{
                backgroundColor: inspectorTab === 'params' ? 'var(--surface-inverted)' : 'transparent',
                borderColor: inspectorTab === 'params' ? 'var(--surface-inverted)' : 'var(--border-subtle)',
                color: inspectorTab === 'params' ? 'var(--accent-ink)' : 'var(--text-secondary)',
              }}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>参数滑块 ({blueprint?.keyParams.length ?? 0})</span>
            </button>

            <button
              type="button"
              disabled={!blueprint}
              onClick={() => setInspectorTab('relations')}
              className="h-8 px-2.5 border text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-45"
              style={{
                backgroundColor: inspectorTab === 'relations' ? 'var(--surface-inverted)' : 'transparent',
                borderColor: inspectorTab === 'relations' ? 'var(--surface-inverted)' : 'var(--border-subtle)',
                color: inspectorTab === 'relations' ? 'var(--accent-ink)' : 'var(--text-secondary)',
              }}
            >
              <Network className="w-3.5 h-3.5" />
              <span>隐性关系 ({blueprint?.relationships.length ?? 0})</span>
            </button>

            <button
              type="button"
              disabled={!gateResult}
              onClick={() => setInspectorTab('formulas')}
              className="h-8 px-2.5 border text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-45"
              style={{
                backgroundColor: inspectorTab === 'formulas' ? 'var(--surface-inverted)' : 'transparent',
                borderColor: inspectorTab === 'formulas' ? 'var(--surface-inverted)' : 'var(--border-subtle)',
                color: inspectorTab === 'formulas' ? 'var(--accent-ink)' : 'var(--text-secondary)',
              }}
            >
              <Code2 className="w-3.5 h-3.5" />
              <span>推演规则 ({gateResult?.scenario.ledger?.stocks.length ?? 0})</span>
            </button>
          </div>

          {/* TAB 1: Streamlined Credibility Strip + 4-Angle Pills + Large Internally Scrollable Evidence List */}
          {inspectorTab === 'evidence' && (
            <div className="flex-1 min-h-0 flex flex-col gap-2">
              {/* Compact Single-Box Credibility & Metrics Strip (7-channel details tucked cleanly in hover tooltip!) */}
              <div
                className="p-2.5 border space-y-1.5 shrink-0"
                style={{ backgroundColor: 'var(--surface-raised)', borderColor: 'var(--border-subtle)' }}
                title={channelsTooltip}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold flex items-center gap-1.5 min-w-0" style={{ color: 'var(--text-primary)' }}>
                    <Award className="w-3.5 h-3.5 shrink-0" style={{ color: credColor }} />
                    <span className="gb-num">情报覆盖 {liveCredibility.overallScore}/100</span>
                    <span className="text-[11px] font-medium shrink-0" style={{ color: credColor }}>
                      {liveCredibility.grade}
                    </span>
                    {liveCredibility.failedChannels.length > 0 && (
                      <span
                        className="gb-num text-[10px] px-1.5 py-0.2 border shrink-0"
                        style={{ borderColor: 'var(--accent-danger)', color: 'var(--accent-danger)' }}
                        title={`以下渠道异常（已扣 ${liveCredibility.channelPenalty} 分）：${liveCredibility.failedChannels.join('、')}`}
                      >
                        {liveCredibility.failedChannels.length} 路异常
                      </span>
                    )}
                  </span>
                  <span className="gb-num text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                    {liveCredibility.activeChannels} 渠道 / {liveCredibility.uniqueOutlets} 独立源 / {liveCredibility.anglesCovered}/4 视角
                  </span>
                </div>

                <div className="h-1 overflow-hidden" style={{ backgroundColor: 'var(--surface-control)' }}>
                  <div className="h-full" style={{ width: `${liveCredibility.overallScore}%`, backgroundColor: credColor }} />
                </div>

                {liveCredibility.extractedMetrics.length > 0 && (
                  <div className="flex items-center gap-1.5 overflow-hidden text-[10px]">
                    <span className="shrink-0" style={{ color: 'var(--text-muted)' }}>硬数字</span>
                    <div className="flex items-center gap-1 overflow-hidden">
                      {liveCredibility.extractedMetrics.slice(0, 6).map((num) => (
                        <span
                          key={num}
                          className="gb-num px-1.5 py-0.5 border shrink-0"
                          style={{
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-primary)',
                            backgroundColor: 'var(--surface-base)',
                          }}
                        >
                          {num}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Single-Row 4-Angle Filter Bar */}
              <div className="flex flex-wrap items-center gap-1 text-[11px] shrink-0">
                {(
                  [
                    { id: 'all', label: `全部 (${allEvidence.length})` },
                    { id: 'core', label: `${decomposed.domainProfile.angleLabels.core} (${liveCredibility.angleCounts.core})` },
                    { id: 'risk', label: `${decomposed.domainProfile.angleLabels.risk} (${liveCredibility.angleCounts.risk})` },
                    { id: 'support', label: `${decomposed.domainProfile.angleLabels.support} (${liveCredibility.angleCounts.support})` },
                    { id: 'dossier', label: `${decomposed.domainProfile.angleLabels.dossier} (${liveCredibility.angleCounts.dossier})` },
                  ] as const
                ).map((pill) => {
                  const active = angleFilter === pill.id;
                  return (
                    <button
                      key={pill.id}
                      type="button"
                      onClick={() => setAngleFilter(pill.id)}
                      className="px-2 py-0.5 border font-medium cursor-pointer transition-colors"
                      style={{
                        backgroundColor: active ? 'var(--surface-inverted)' : 'transparent',
                        borderColor: active ? 'var(--surface-inverted)' : 'var(--border-subtle)',
                        color: active ? 'var(--accent-ink)' : 'var(--text-muted)',
                      }}
                    >
                      {pill.label}
                    </button>
                  );
                })}
              </div>

              {/* Generous Internally Scrollable Evidence List */}
              <div className="flex-1 min-h-[180px] overflow-y-auto genesis-scroll space-y-1.5 pr-1">
                {shownEvidence.length === 0 ? (
                  <div className="h-32 flex flex-col items-center justify-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>正在多渠道并发深搜公开情报…</span>
                  </div>
                ) : filteredEvidence.length === 0 ? (
                  <div className="p-4 border text-center text-xs" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
                    当前筛选视角下暂无条目，可切回「全部」或在下方输入关键词联网追搜。
                  </div>
                ) : (
                  filteredEvidence.map((ev) => {
                    const sm = STANCE_META[ev.stance];
                    const facName = blueprint?.factions[ev.linkedFactionIndex]?.shortName;
                    return (
                      <div
                        key={ev.id}
                        className="p-2.5 border space-y-1 transition-opacity"
                        style={{
                          backgroundColor: ev.included ? 'var(--bg-input)' : 'var(--surface-base)',
                          borderColor: ev.included ? 'var(--border-subtle)' : 'rgba(255,255,255,0.06)',
                          opacity: ev.included ? 1 : 0.45,
                        }}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <label className="flex items-start gap-2 cursor-pointer min-w-0">
                            <input
                              type="checkbox"
                              checked={ev.included}
                              disabled={!blueprint}
                              onChange={() => handleToggleEvidence(ev.id)}
                              className="mt-0.5 cursor-pointer"
                            />
                            <span className="font-medium text-xs leading-snug" style={{ color: 'var(--text-primary)' }}>
                              {ev.title}
                            </span>
                          </label>
                          {ev.url && (
                            <a
                              href={ev.url}
                              target="_blank"
                              rel="noreferrer"
                              title="打开原始公开报道"
                              className="p-0.5 shrink-0"
                              style={{ color: 'var(--text-secondary)' }}
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          )}
                        </div>

                        <p className="text-[11px] leading-snug pl-5 line-clamp-1" style={{ color: 'var(--text-muted)' }}>
                          {ev.snippet}
                        </p>

                        <div className="flex flex-wrap items-center gap-1.5 pl-5 text-[10px]">
                          <span className="px-1.5 py-0.5 font-semibold" style={{ backgroundColor: sm.bg, color: sm.color }}>
                            {sm.label}
                          </span>
                          {ev.isAuthority && (
                            <span
                              className="px-1.5 py-0.5 border"
                              style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                            >
                              权威
                            </span>
                          )}
                          {facName && (
                            <span style={{ color: FACTION_PALETTE[ev.linkedFactionIndex % 4] }}>
                              {facName}
                            </span>
                          )}
                          <span className="gb-num" style={{ color: 'var(--text-muted)' }}>
                            {ev.source} {ev.publishedAt}
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Fixed Bottom Supplemental Search / Fact Bar */}
              <div className="flex gap-1.5 pt-2 border-t shrink-0" style={{ borderColor: 'var(--border-subtle)' }}>
                <input
                  type="text"
                  value={customFactText}
                  disabled={!blueprint || extraSearching}
                  onChange={(e) => setCustomFactText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleAddCustomEvidence();
                  }}
                  placeholder="输入关键词联网追搜，或回车写入一条新事实…"
                  className="flex-1 px-2.5 h-8 border text-xs outline-none"
                  style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                />
                <button
                  type="button"
                  disabled={!blueprint || !customFactText.trim() || extraSearching}
                  onClick={() => void handleSupplementalSearch()}
                  className="gb-outline-btn px-2.5 h-8 text-xs font-medium flex items-center gap-1 cursor-pointer disabled:opacity-45 whitespace-nowrap"
                >
                  {extraSearching ? <Loader2 className="w-3 h-3 animate-spin" /> : <Search className="w-3 h-3" />}
                  <span>追搜</span>
                </button>
                <button
                  type="button"
                  disabled={!blueprint || !customFactText.trim() || extraSearching}
                  onClick={handleAddCustomEvidence}
                  className="gb-outline-btn px-2.5 h-8 text-xs font-medium flex items-center gap-1 cursor-pointer disabled:opacity-45 whitespace-nowrap"
                >
                  <Plus className="w-3 h-3" />
                  <span>写入</span>
                </button>
              </div>
            </div>
          )}

          {/* TAB 2: Internally Scrollable Sliders */}
          {inspectorTab === 'params' && blueprint && (
            <div className="flex-1 min-h-0 overflow-y-auto genesis-scroll space-y-2.5 pr-1">
              <div
                className="p-3 border space-y-1"
                style={{ backgroundColor: 'var(--surface-raised)', borderColor: 'var(--border-strong)' }}
              >
                <div className="text-xs font-semibold flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
                  <Zap className="w-3.5 h-3.5 shrink-0" />
                  <span>白盒算术与物理临界红线</span>
                </div>
                <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  {blueprint.tippingSummary}
                </p>
              </div>

              <div className="space-y-2">
                {blueprint.keyParams.map((param) => (
                  <div
                    key={param.id}
                    className="p-3 border space-y-1.5"
                    style={{
                      backgroundColor: 'var(--bg-input)',
                      borderColor: param.inferredFromPrompt ? 'var(--border-strong)' : 'var(--border-subtle)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-semibold text-xs truncate" style={{ color: 'var(--text-primary)' }}>
                          {param.label}
                        </span>
                        <span
                          className="text-[10px] px-1.5 py-0.5 border shrink-0"
                          style={{
                            borderColor: 'var(--border-subtle)',
                            color: param.inferredFromPrompt ? 'var(--accent-success)' : 'var(--text-muted)',
                          }}
                        >
                          {param.inferredFromPrompt ? '已提取' : '可微调'}
                        </span>
                      </div>
                      <span className="gb-num font-bold text-xs shrink-0" style={{ color: 'var(--text-primary)' }}>
                        {param.value} {param.unit}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={param.min}
                      max={param.max}
                      step={param.step}
                      value={param.value}
                      onChange={(e) => handleUpdateParam(param.id, Number(e.target.value))}
                      className="w-full cursor-pointer"
                    />
                    <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {param.hint}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 3: Internally Scrollable Hidden Stakeholder Relationships */}
          {inspectorTab === 'relations' && blueprint && (
            <div className="flex-1 min-h-0 flex flex-col gap-2">
              <div className="flex-1 min-h-0 overflow-y-auto genesis-scroll space-y-1.5 pr-1">
                {blueprint.relationships.map((rel) => (
                  <div
                    key={rel.id}
                    className="p-2.5 border flex items-start justify-between gap-2"
                    style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="font-semibold text-xs" style={{ color: 'var(--text-primary)' }}>
                        {rel.fromActor} → {rel.toActor}
                        <span
                          className="ml-2 text-[10px] px-1.5 py-0.5 border"
                          style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                        >
                          {rel.label} / 倒戈：{rel.flippedLabel}
                        </span>
                      </div>
                      <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        {rel.flipHint}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveRelation(rel.id)}
                      className="p-1 cursor-pointer shrink-0"
                      style={{ color: 'var(--text-muted)' }}
                      title="移除此关系"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="flex flex-col sm:flex-row gap-1.5 pt-2 border-t shrink-0" style={{ borderColor: 'var(--border-subtle)' }}>
                <input
                  type="text"
                  value={newRelFrom}
                  onChange={(e) => setNewRelFrom(e.target.value)}
                  placeholder="关联方 A"
                  className="flex-1 px-2.5 h-8 border text-xs"
                  style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                />
                <input
                  type="text"
                  value={newRelTo}
                  onChange={(e) => setNewRelTo(e.target.value)}
                  placeholder="对象 B"
                  className="flex-1 px-2.5 h-8 border text-xs"
                  style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                />
                <input
                  type="text"
                  value={newRelLabel}
                  onChange={(e) => setNewRelLabel(e.target.value)}
                  placeholder="牵扯"
                  className="w-full sm:w-24 px-2.5 h-8 border text-xs"
                  style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                />
                <button
                  type="button"
                  onClick={handleAddRelation}
                  className="gb-outline-btn px-3 h-8 text-xs font-medium flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>补充</span>
                </button>
              </div>
            </div>
          )}

          {/* TAB 4: White-Box Formula & Declarative Stock-Flow Ledger Inspector */}
          {inspectorTab === 'formulas' && gateResult && (
            <div className="flex-1 min-h-0 overflow-y-auto genesis-scroll pr-1 space-y-2.5 text-xs">
              <div
                className="p-2.5 border space-y-1"
                style={{ backgroundColor: 'var(--surface-raised)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="font-semibold flex items-center justify-between gap-2" style={{ color: 'var(--text-primary)' }}>
                  <span>{gateResult.scenario.ledger?.title || '声明式白盒公式透视'}</span>
                  <span className="gb-num text-[10px] px-1.5 py-0.5 border" style={{ borderColor: 'var(--border-strong)', color: 'var(--accent-success)' }}>
                    ZERO-EVAL AST
                  </span>
                </div>
                <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                  {gateResult.scenario.ledger?.summary || '以下全部方程由确定性安全 AST 引擎逐日求解，可拿计算器独立复核。'}
                </p>
              </div>

              {gateResult.scenario.ledger && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                    核心物理存量与逐日演变规则（{gateResult.scenario.ledger.stocks.length} 项）
                  </div>
                  {gateResult.scenario.ledger.stocks.map((st) => (
                    <div
                      key={st.id}
                      className="p-2.5 border space-y-1"
                      style={{ backgroundColor: 'var(--surface-base)', borderColor: 'var(--border-subtle)' }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                          {st.name}
                        </span>
                        <span className="gb-num font-bold shrink-0" style={{ color: st.color ?? 'var(--text-primary)' }}>
                          初值 {st.initial} {st.unit}
                          {st.threshold !== undefined && (
                            <span className="text-[10px] font-normal ml-1.5" style={{ color: 'var(--text-muted)' }}>
                              红线 {st.thresholdDirection === 'above' ? '≥' : '≤'} {st.threshold}
                            </span>
                          )}
                        </span>
                      </div>
                      <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                        {st.formulaNote}
                      </p>
                      <details className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                        <summary className="cursor-pointer select-none">查看底层算式</summary>
                        <code
                          className="block mt-1 px-2 py-1 border text-[10px] overflow-x-auto"
                          style={{
                            backgroundColor: 'var(--bg-input)',
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-secondary)',
                            fontFamily: 'var(--font-mono)',
                          }}
                        >
                          每日变动 = {formatExprForHuman(st.dailyDeltaExpr, gateResult.scenario)}
                        </code>
                      </details>
                    </div>
                  ))}
                </div>
              )}

              {gateResult.scenario.ledger?.derived && gateResult.scenario.ledger.derived.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                    综合观测指标
                  </div>
                  {gateResult.scenario.ledger.derived.map((d) => (
                    <div
                      key={d.id}
                      className="p-2 border space-y-1"
                      style={{ backgroundColor: 'var(--surface-base)', borderColor: 'var(--border-subtle)' }}
                    >
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                          {d.name}（{d.unit}）
                        </span>
                      </div>
                      <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        {d.formulaNote}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  4 条分叉结局触发红线
                </div>
                {gateResult.scenario.endings.map((end) => (
                  <div
                    key={end.id}
                    className="p-2 border flex items-center justify-between gap-2 text-[11px]"
                    style={{ backgroundColor: 'var(--surface-base)', borderColor: 'var(--border-subtle)' }}
                  >
                    <span className="font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                      {end.badge} · {end.title}
                    </span>
                    <span
                      className="gb-num text-[10px] px-1.5 py-0.5 border shrink-0"
                      style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                    >
                      {formatExprForHuman(end.conditionExpr, gateResult.scenario)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Slim Fixed Bottom Action Bar */}
      <div
        className="px-4 py-2.5 border-t flex items-center justify-between gap-3 shrink-0"
        style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--surface-raised)' }}
      >
        <button
          type="button"
          onClick={onBack}
          className="gb-outline-btn h-9 px-3.5 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>修改输入重搜</span>
        </button>

        <div className="hidden sm:flex items-center gap-2 gb-num text-xs" style={{ color: 'var(--text-muted)' }}>
          <Globe2 className="w-3.5 h-3.5" style={{ color: credColor }} />
          <span>
            情报覆盖 {liveCredibility.overallScore}/100 ({includedEvidenceCount} 条证据 / {liveCredibility.uniqueOutlets} 独立源)
          </span>
        </div>

        <button
          type="button"
          disabled={!gateResult || stage !== 'ready'}
          onClick={() => {
            if (gateResult) onLaunchScenario(gateResult.scenario);
          }}
          className="gb-primary-btn h-9 px-5 text-xs font-semibold flex items-center gap-2 cursor-pointer"
        >
          {stage !== 'ready' ? <Sparkles className="w-3.5 h-3.5 animate-pulse" /> : <Play className="w-3.5 h-3.5 fill-current" />}
          <span>{stage !== 'ready' ? '正在完成 40 组白盒校验…' : '进入实时 3 栏推演终端'}</span>
        </button>
      </div>
    </div>
  );
};

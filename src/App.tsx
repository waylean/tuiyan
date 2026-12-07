import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  Award,
  Biohazard,
  BookOpen,
  Building2,
  Crown,
  Dices,
  Eye,
  FastForward,
  Flame,
  FlaskConical,
  Globe2,
  HelpCircle,
  Home,
  Maximize2,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Pause,
  Play,
  Radio,
  Rocket,
  Settings,
  Shield,
  Skull,
  Zap,
} from 'lucide-react';
import { isLLMConfigured, loadLLMConfig, saveLLMConfig, type LLMConfig } from './ai/llm-client';
import { generateEmergentEndingWithAI, translateCustomRuleToCard } from './v2/ai-director';
import type { HybridDecisionProposal } from './v2/hybrid-builder';
import { useI18n } from './v2/i18n';
import { WorldLineEngine } from './v2/engine';
import { TacticalRenderer, type HitTarget } from './v2/renderer';
import {
  fetchExternalScenarioManifest,
  loadExternalScenarioByFile,
  type ExternalScenarioMeta,
} from './v2/scenario-loader';
import { validateScenario } from './v2/schema';
import type {
  FateCardDef,
  MeterIconKind,
  TimelineEvent,
  ViewLayer,
  WorldLineSnapshot,
  WorldScenario,
} from './v2/types';
import { LaunchpadHome } from './v2/ui/LaunchpadHome';
import type { FeedTab } from './v2/ui/RightSignalFeedPanel';

const SettingsModal = lazy(() => import('./ui/SettingsModal').then((m) => ({ default: m.SettingsModal })));
const AnalyticsLabModal = lazy(() =>
  import('./v2/ui/AnalyticsLabModal').then((m) => ({ default: m.AnalyticsLabModal }))
);
const BuildTutorialModal = lazy(() =>
  import('./v2/ui/BuildTutorialModal').then((m) => ({ default: m.BuildTutorialModal }))
);
const CaseFileModal = lazy(() => import('./v2/ui/CaseFileModal').then((m) => ({ default: m.CaseFileModal })));
const IntroRevealOverlay = lazy(() =>
  import('./v2/ui/IntroRevealOverlay').then((m) => ({ default: m.IntroRevealOverlay }))
);
const LeftDossierPanel = lazy(() => import('./v2/ui/LeftDossierPanel').then((m) => ({ default: m.LeftDossierPanel })));
const NewWorldModal = lazy(() => import('./v2/ui/NewWorldModal').then((m) => ({ default: m.NewWorldModal })));
const RightSignalFeedPanel = lazy(() =>
  import('./v2/ui/RightSignalFeedPanel').then((m) => ({ default: m.RightSignalFeedPanel }))
);
const BottomButterflyDock = lazy(() =>
  import('./v2/ui/BottomButterflyDock').then((m) => ({ default: m.BottomButterflyDock }))
);

interface GenesisV2API {
  getSnapshot: () => WorldLineSnapshot;
  getScenario: () => WorldScenario;
  loadSeed: (seed: number) => void;
  stepDays: (days: number) => TimelineEvent[];
  triggerBlackSwan: () => void;
  injectFateCard: (card: FateCardDef) => void;
  interveneNode: (nodeId: string, action: 'stabilize' | 'destabilize') => void;
  setViewLayer: (layer: ViewLayer) => void;
}

declare global {
  interface Window {
    __GENESIS_API__?: GenesisV2API;
  }
}

function MeterIcon({ kind, className }: { kind?: MeterIconKind; className?: string }) {
  switch (kind) {
    case 'eye':
      return <Eye className={className} />;
    case 'building':
      return <Building2 className={className} />;
    case 'skull':
      return <Skull className={className} />;
    case 'crown':
      return <Crown className={className} />;
    case 'biohazard':
      return <Biohazard className={className} />;
    case 'shield':
      return <Shield className={className} />;
    case 'flame':
      return <Flame className={className} />;
    case 'zap':
      return <Zap className={className} />;
    case 'radio':
      return <Radio className={className} />;
    case 'rocket':
      return <Rocket className={className} />;
    default:
      return <Activity className={className} />;
  }
}

function shortMeterLabel(name: string): string {
  // Handle English/Latin meter names gracefully without slicing to 2 characters
  if (!/[\u4e00-\u9fff]/.test(name)) {
    const words = name
      .replace(/Momentum|Index|Risk|Pressure|Trajectory/gi, '')
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    const label = words.slice(0, 2).join(' ') || name;
    return label.length > 11 ? `${label.slice(0, 10)}…` : label;
  }
  if (name.includes('返聘')) return '返聘';
  if (name.includes('恐慌')) return '恐慌';
  if (name.includes('转单')) return '转单';
  if (name.includes('监管')) return '监管';
  if (name.includes('暴露')) return '暴露';
  if (name.includes('渗透')) return '渗透';
  if (name.includes('灭绝')) return '灭绝';
  if (name.includes('共斗')) return '共斗';
  if (name.includes('感染')) return '感染';
  if (name.includes('隔离')) return '隔离';
  if (name.includes('疫苗')) return '疫苗';
  if (name.includes('崩溃')) return '崩溃';
  if (name.includes('威慑')) return '威慑';
  if (name.includes('战备')) return '战备';
  if (name.includes('封锁')) return '封锁';
  if (name.includes('广播')) return '广播';
  const clean = name.replace(/SB\s*/i, '').replace(/全城|真相|加速|进度|倒计时|研发|态势|共识度|审查度|分流率/g, '');
  return (clean.length >= 2 ? clean : name).slice(0, 2);
}

export const App: React.FC = () => {
  const { locale, isEn, setLocale, L } = useI18n();
  const engineRef = useRef<WorldLineEngine | null>(null);
  const rendererRef = useRef(new TacticalRenderer());
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const canvasWrapRef = useRef<HTMLDivElement | null>(null);

  const [externalCatalog, setExternalCatalog] = useState<ExternalScenarioMeta[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [loadingFile, setLoadingFile] = useState<string | null>(null);

  const [activeView, setActiveView] = useState<'home' | 'workspace'>('home');
  const [scenario, setScenario] = useState<WorldScenario | null>(null);
  const [snapshot, setSnapshot] = useState<WorldLineSnapshot | null>(null);
  const [events, setEvents] = useState<TimelineEvent[]>([]);

  const [showBriefing, setShowBriefing] = useState(false);
  const [briefingReopen, setBriefingReopen] = useState(false);

  const [viewLayer, setViewLayer] = useState<ViewLayer>('surface');
  const viewLayerRef = useRef(viewLayer);
  viewLayerRef.current = viewLayer;

  const [speedMult, setSpeedMult] = useState(1);
  const speedMultRef = useRef(speedMult);
  speedMultRef.current = speedMult;

  const [hoverPaused, setHoverPaused] = useState(false);
  const hoverPausedRef = useRef(hoverPaused);
  hoverPausedRef.current = hoverPaused;

  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const selectedNodeRef = useRef<string | null>(null);
  selectedNodeRef.current = selectedNodeId;

  const [selectedRelicId, setSelectedRelicId] = useState<string | null>(null);
  const selectedRelicRef = useRef<string | null>(null);
  selectedRelicRef.current = selectedRelicId;

  const hoveredRef = useRef<HitTarget | null>(null);
  const dragStateRef = useRef<{
    down: boolean;
    dragging: boolean;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
  }>({ down: false, dragging: false, startX: 0, startY: 0, lastX: 0, lastY: 0 });
  const [isPanning, setIsPanning] = useState(false);

  const [leftOpen, setLeftOpen] = useState(true);
  const leftOpenRef = useRef(leftOpen);
  leftOpenRef.current = leftOpen;

  const [feedOpen, setFeedOpen] = useState(true);
  const feedOpenRef = useRef(feedOpen);
  feedOpenRef.current = feedOpen;
  const [feedTab, setFeedTab] = useState<FeedTab>('feed');
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const [analyticsOpen, setAnalyticsOpen] = useState(false);
  const [analyticsInitialCardId, setAnalyticsInitialCardId] = useState<string | null>(null);
  const [analyticsInitialTab, setAnalyticsInitialTab] = useState<'diff' | 'tornado' | 'calibrate' | 'blind'>('diff');

  // Seed editor popover state
  const [seedEditOpen, setSeedEditOpen] = useState(false);
  const [seedInput, setSeedInput] = useState('');

  // Inline Butterfly Rule Translator state (zero intrusive popups!)
  const [butterflyText, setButterflyText] = useState('');
  const [translating, setTranslating] = useState(false);
  const [previewCard, setPreviewCard] = useState<{ card: FateCardDef; source: 'ai' | 'local' } | null>(null);
  const [councilBusy, setCouncilBusy] = useState(false);
  const [councilProposal, setCouncilProposal] = useState<HybridDecisionProposal | null>(null);

  const [newWorldOpen, setNewWorldOpen] = useState(false);
  const [caseFileOpen, setCaseFileOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [llmConfig, setLlmConfig] = useState<LLMConfig>(() => loadLLMConfig());
  const llmConfigRef = useRef(llmConfig);
  llmConfigRef.current = llmConfig;
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 2800);
  }, []);

  const syncFromEngine = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    setSnapshot(engine.getSnapshot());
    setEvents([...engine.events]);
  }, []);

  useEffect(() => {
    let alive = true;
    fetchExternalScenarioManifest()
      .then((list) => {
        if (!alive) return;
        setExternalCatalog(list);
        setCatalogError(null);
      })
      .catch((e) => {
        if (!alive) return;
        setCatalogError(e instanceof Error ? e.message : String(e));
      })
      .finally(() => {
        if (alive) setCatalogLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  const recenterCamera = useCallback(() => {
    const wrap = canvasWrapRef.current;
    if (!wrap) return;
    const leftInset = leftOpenRef.current && wrap.clientWidth >= 1024 ? 312 : 0;
    const rightInset = feedOpenRef.current && wrap.clientWidth >= 640 ? 296 : 0;
    rendererRef.current.resetCamera(wrap.clientWidth, wrap.clientHeight, leftInset, rightInset);
  }, []);

  const focusNodeOrRelic = useCallback((nodeId: string | null, relicId: string | null) => {
    const wrap = canvasWrapRef.current;
    const engine = engineRef.current;
    if (!wrap || !engine) return;
    const rightInset = feedOpenRef.current && wrap.clientWidth >= 640 ? 296 : 0;
    const leftInset = leftOpenRef.current && wrap.clientWidth >= 1024 ? 312 : 0;

    if (relicId) {
      const r = engine.relics.find((item) => item.id === relicId);
      const n = r ? engine.nodes.find((item) => item.id === r.nodeId) : null;
      if (n) {
        rendererRef.current.focusNormalized(n.x, n.y, wrap.clientWidth, wrap.clientHeight, leftInset, rightInset);
      }
      return;
    }
    if (nodeId) {
      const n = engine.nodes.find((item) => item.id === nodeId);
      if (n) {
        rendererRef.current.focusNormalized(n.x, n.y, wrap.clientWidth, wrap.clientHeight, leftInset, rightInset);
      }
      return;
    }
    rendererRef.current.resetCamera(wrap.clientWidth, wrap.clientHeight, leftInset, rightInset);
  }, []);

  const selectNode = useCallback(
    (nodeId: string | null) => {
      if (nodeId && !leftOpenRef.current) {
        leftOpenRef.current = true;
        setLeftOpen(true);
      }
      setSelectedNodeId(nodeId);
      setSelectedRelicId(null);
      focusNodeOrRelic(nodeId, null);
    },
    [focusNodeOrRelic]
  );

  const selectRelic = useCallback(
    (relicId: string | null) => {
      if (relicId && !leftOpenRef.current) {
        leftOpenRef.current = true;
        setLeftOpen(true);
      }
      setSelectedRelicId(relicId);
      setSelectedNodeId(null);
      focusNodeOrRelic(null, relicId);
    },
    [focusNodeOrRelic]
  );

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine || !scenario) return;
    window.__GENESIS_API__ = {
      getSnapshot: () => engine.getSnapshot(),
      getScenario: () => structuredClone(engine.scenario),
      loadSeed: (seed: number) => {
        engine.loadScenario(engine.scenario, seed);
        syncFromEngine();
      },
      stepDays: (days) => {
        const res = engine.stepDays(days);
        syncFromEngine();
        return res;
      },
      triggerBlackSwan: () => {
        engine.triggerEmergentBlackSwan(true);
        syncFromEngine();
      },
      injectFateCard: (card) => {
        engine.injectFateCard(card);
        syncFromEngine();
      },
      interveneNode: (nodeId, action) => {
        engine.interveneNode(nodeId, action);
        syncFromEngine();
      },
      setViewLayer: (layer) => setViewLayer(layer),
    };

    const unsub = engine.onEvent((ev) => {
      setEvents([...engine.events]);
      if (ev.severity === 'ending') {
        setCaseFileOpen(true);
        // Optional AI emergent ending rewrite woven from this exact seed's real history
        const snap = engine.getSnapshot();
        const cfg = llmConfigRef.current;
        if (isLLMConfigured(cfg)) {
          void generateEmergentEndingWithAI(snap, [...engine.events], engine.scenario, cfg).then((customEnd) => {
            if (customEnd && engine.ending) {
              engine.ending = { ...engine.ending, ...customEnd };
              setSnapshot(engine.getSnapshot());
            }
          });
        }
      }
    });

    return () => {
      unsub();
      delete window.__GENESIS_API__;
    };
  }, [scenario, syncFromEngine]);

  // 60 FPS Fullscreen Living World RAF loop
  useEffect(() => {
    if (activeView !== 'workspace' || !scenario || !engineRef.current) return;
    const canvas = canvasRef.current;
    const wrap = canvasWrapRef.current;
    if (!canvas || !wrap) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, wrap.clientWidth);
      const h = Math.max(1, wrap.clientHeight);
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const leftInset = leftOpenRef.current && w >= 1024 ? 312 : 0;
      const rightInset = feedOpenRef.current && w >= 640 ? 296 : 0;
      rendererRef.current.resetCamera(w, h, leftInset, rightInset);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);

    let rafId = 0;
    let last = performance.now();
    let syncAccum = 0;

    const tick = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.1);
      last = now;

      const engine = engineRef.current;
      if (!engine) return;
      // Gently pause simulation time while player hovers right Live Feed to read & think!
      engine.update(dt, hoverPausedRef.current ? 0 : speedMultRef.current);

      rendererRef.current.render(
        ctx,
        engine,
        wrap.clientWidth,
        wrap.clientHeight,
        now / 1000,
        dt,
        viewLayerRef.current,
        selectedNodeRef.current,
        selectedRelicRef.current,
        hoveredRef.current
      );

      syncAccum += dt;
      if (syncAccum >= 0.25) {
        syncAccum = 0;
        setSnapshot(engine.getSnapshot());
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [scenario, activeView]);

  const handleLoadScenario = useCallback(
    (next: WorldScenario, options: { skipBriefing?: boolean; customSeed?: number } = {}) => {
      if (!engineRef.current) {
        engineRef.current = new WorldLineEngine(next, options.customSeed);
      } else {
        engineRef.current.loadScenario(next, options.customSeed);
      }
      const engine = engineRef.current;
      setScenario(engine.scenario);
      setActiveView('workspace');
      setSelectedNodeId(null);
      setSelectedRelicId(null);
      setPreviewCard(null);
      setCouncilProposal(null);
      setCaseFileOpen(false);
      setBriefingReopen(false);
      if (feedTab === 'reality' && !next.realityTimeline?.length) {
        setFeedTab('feed');
      }
      if (feedTab === 'relations' && !next.relationships?.length) {
        setFeedTab('feed');
      }
      if (feedTab === 'ledger' && !next.ledger) {
        setFeedTab('feed');
      }
      if (options.skipBriefing) {
        setShowBriefing(false);
        engine.setPaused(false);
      } else {
        setShowBriefing(true);
        engine.setPaused(true);
      }
      setSnapshot(engine.getSnapshot());
      setEvents([...engine.events]);
      window.requestAnimationFrame(() => recenterCamera());
    },
    [feedTab, recenterCamera]
  );

  const handleSelectExternalFile = useCallback(
    async (meta: ExternalScenarioMeta) => {
      if (loadingFile) return;
      setLoadingFile(meta.file);
      try {
        const loaded = await loadExternalScenarioByFile(meta.file);
        handleLoadScenario(loaded, { skipBriefing: false });
      } catch (err) {
        showToast(err instanceof Error ? err.message : String(err));
      } finally {
        setLoadingFile(null);
      }
    },
    [loadingFile, handleLoadScenario, showToast]
  );

  const handleReturnHome = useCallback(() => {
    // Pause and preserve the running engine in memory so the user can resume seamlessly from Home!
    engineRef.current?.setPaused(true);
    if (engineRef.current) {
      setSnapshot(engineRef.current.getSnapshot());
    }
    setActiveView('home');
    setShowBriefing(false);
    setAnalyticsOpen(false);
    setTutorialOpen(false);
    setNewWorldOpen(false);
    setCaseFileOpen(false);
    setSeedEditOpen(false);
  }, []);

  const handleResumeSession = useCallback(() => {
    if (!scenario || !engineRef.current) return;
    setActiveView('workspace');
    setSnapshot(engineRef.current.getSnapshot());
    setEvents([...engineRef.current.events]);
    window.requestAnimationFrame(() => recenterCamera());
  }, [scenario, recenterCamera]);

  const handleTranslateButterfly = async () => {
    if (!scenario || !butterflyText.trim() || translating) return;
    setTranslating(true);
    try {
      const res = await translateCustomRuleToCard(butterflyText, scenario, llmConfig);
      setPreviewCard({ card: res.card, source: res.source });
      setCouncilProposal(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err));
    } finally {
      setTranslating(false);
    }
  };

  const handleRunHybridCouncil = async () => {
    if (!scenario || !snapshot || !engineRef.current || councilBusy || snapshot.ending) return;
    setCouncilBusy(true);
    engineRef.current.setPaused(true);
    syncFromEngine();
    try {
      const { runHybridDecisionRound } = await import('./v2/hybrid-builder');
      const proposal = await runHybridDecisionRound(
        engineRef.current.getSnapshot(),
        [...engineRef.current.events],
        scenario,
        llmConfig
      );
      setCouncilProposal(proposal);
      setPreviewCard(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err));
    } finally {
      setCouncilBusy(false);
    }
  };

  const handleExportScenario = () => {
    if (!engineRef.current || !snapshot) return;
    const cur = engineRef.current.scenario;
    const blob = new Blob([JSON.stringify(cur, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${cur.meta.id}_seed_${snapshot.seed}.worldline.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`已导出种子 #${snapshot.seed} 世界线 JSON`);
  };

  const handleImportScenario = async (file: File) => {
    try {
      const parsed = JSON.parse(await file.text());
      const res = validateScenario(parsed);
      if (!res.ok) {
        showToast(`校验失败：${res.issues[0]?.message}`);
        return;
      }
      handleLoadScenario(res.data.scenario, { skipBriefing: false });
    } catch (err) {
      showToast(`JSON 无法解析：${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      down: true,
      dragging: false,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
    };
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const wrap = canvasWrapRef.current;
    if (!canvas || !wrap) return;

    const drag = dragStateRef.current;
    if (drag.down) {
      const dx = e.clientX - drag.lastX;
      const dy = e.clientY - drag.lastY;
      const totalDist = Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY);
      if (!drag.dragging && totalDist > 5) {
        drag.dragging = true;
        setIsPanning(true);
      }
      if (drag.dragging) {
        rendererRef.current.panByScreenDelta(dx, dy);
        drag.lastX = e.clientX;
        drag.lastY = e.clientY;
        return;
      }
    }

    const rect = canvas.getBoundingClientRect();
    hoveredRef.current = rendererRef.current.hitTest(
      e.clientX - rect.left,
      e.clientY - rect.top,
      wrap.clientWidth,
      wrap.clientHeight,
      engineRef.current!
    );
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragStateRef.current;
    const wasDragging = drag.dragging;
    drag.down = false;
    drag.dragging = false;
    setIsPanning(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (wasDragging) return;

    const canvas = canvasRef.current;
    const wrap = canvasWrapRef.current;
    if (!canvas || !wrap) return;
    const rect = canvas.getBoundingClientRect();
    const hit = rendererRef.current.hitTest(
      e.clientX - rect.left,
      e.clientY - rect.top,
      wrap.clientWidth,
      wrap.clientHeight,
      engineRef.current!
    );
    if (!hit) {
      selectNode(null);
      return;
    }
    if (hit.kind === 'relic') {
      selectRelic(hit.id);
    } else {
      selectNode(hit.id);
    }
  };

  const handleCanvasWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const wrap = canvasWrapRef.current;
    if (!canvas || !wrap) return;
    const rect = canvas.getBoundingClientRect();
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    rendererRef.current.zoomAtScreenPoint(
      factor,
      e.clientX - rect.left,
      e.clientY - rect.top,
      wrap.clientWidth,
      wrap.clientHeight
    );
  };

  // Launchpad Home Screen (boots here with ZERO default scenario; preserves any paused session for instant resume!)
  if (activeView === 'home' || !scenario || !snapshot || !engineRef.current) {
    const activeSession =
      scenario && snapshot && engineRef.current
        ? {
            name: scenario.meta.name,
            day: snapshot.day,
            dateLabel: snapshot.dateLabel,
            seed: snapshot.seed,
            isEnded: Boolean(snapshot.ending),
          }
        : null;

    return (
      <div className="relative h-full w-full overflow-hidden">
        <LaunchpadHome
          externalCatalog={externalCatalog}
          catalogLoading={catalogLoading}
          catalogError={catalogError}
          loadingFile={loadingFile}
          llmConfig={llmConfig}
          activeSession={activeSession}
          onResumeSession={handleResumeSession}
          onLaunchGeneratedScenario={(generated) => handleLoadScenario(generated, { skipBriefing: true })}
          onSelectExternalFile={(meta) => void handleSelectExternalFile(meta)}
          onImportJsonFile={(file) => void handleImportScenario(file)}
          onOpenSettings={() => setSettingsOpen(true)}
        />

        {toast && (
          <div
            className="fixed top-16 left-1/2 -translate-x-1/2 z-50 px-3.5 py-1.5 border text-xs"
            style={{
              backgroundColor: 'var(--surface-inverted)',
              borderColor: 'var(--surface-inverted)',
              color: 'var(--accent-ink)',
            }}
          >
            {toast}
          </div>
        )}

        {settingsOpen && (
          <Suspense fallback={null}>
            <SettingsModal
              open={settingsOpen}
              config={llmConfig}
              onSave={(cfg) => {
                setLlmConfig(cfg);
                saveLLMConfig(cfg);
                showToast('AI 配置已保存');
              }}
              onClose={() => setSettingsOpen(false)}
            />
          </Suspense>
        )}
      </div>
    );
  }

  const selectedNode = selectedNodeId ? engineRef.current.nodes.find((n) => n.id === selectedNodeId) ?? null : null;
  const selectedRelic = selectedRelicId ? engineRef.current.relics.find((r) => r.id === selectedRelicId) ?? null : null;
  const activeNeighborIds = selectedNode
    ? engineRef.current.getNeighborIds(selectedNode.id)
    : selectedRelic
      ? engineRef.current.getNeighborIds(selectedRelic.nodeId)
      : [];

  return (
    <div ref={canvasWrapRef} className="relative h-full w-full overflow-hidden select-none" style={{ backgroundColor: 'var(--bg-void)' }}>
      {/* 100% Fullscreen Living World Canvas (1:1 Aspect Camera: drag to pan, wheel to zoom, click to inspect) */}
      <canvas
        ref={canvasRef}
        onPointerDown={handleCanvasPointerDown}
        onPointerMove={handleCanvasPointerMove}
        onPointerUp={handleCanvasPointerUp}
        onPointerCancel={handleCanvasPointerUp}
        onWheel={handleCanvasWheel}
        className={`block w-full h-full ${isPanning ? 'cursor-grabbing' : 'cursor-grab'}`}
      />

      {/* Architectural Monochrome Top HUD Strip */}
      <header className="pointer-events-none absolute top-3 inset-x-3 z-20 flex items-center justify-between gap-2">
        {/* Left: Home + World Switcher + Seed Picker + Stress Test + Briefing */}
        <div
          className="pointer-events-auto relative flex items-center gap-1.5 px-2.5 py-1 border min-w-0"
          style={{
            backgroundColor: 'rgba(8, 8, 8, 0.94)',
            borderColor: 'var(--border-strong)',
          }}
        >
          <button
            type="button"
            title="返回开局首页（新建短句推演或挑选外部案例）"
            onClick={handleReturnHome}
            className="p-1 rounded-full cursor-pointer hover:bg-slate-700/60 shrink-0"
            style={{ color: 'var(--text-secondary)' }}
          >
            <Home className="w-3.5 h-3.5" />
          </button>

          <span className="h-3.5 w-px" style={{ backgroundColor: 'var(--border-subtle)' }} />

          <button
            type="button"
            onClick={() => setNewWorldOpen(true)}
            className="flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer hover:opacity-85 min-w-0"
            style={{ color: 'var(--text-primary)' }}
          >
            <Globe2 className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text-primary)' }} />
            <span className="truncate max-w-[160px] xl:max-w-[240px]">{scenario.meta.name}</span>
          </button>

          <span className="h-3.5 w-px" style={{ backgroundColor: 'var(--border-subtle)' }} />

          <button
            type="button"
            title={L('点击输入或随机更换世界线种子 Seed', 'Click to set or randomize deterministic Seed')}
            onClick={() => {
              setSeedInput(String(snapshot.seed));
              setSeedEditOpen((v) => !v);
            }}
            className="text-[11px] font-mono px-1.5 py-0.5 rounded flex items-center gap-1 whitespace-nowrap cursor-pointer hover:bg-slate-700/60"
            style={{ color: '#facc15' }}
          >
            <Dices className="w-3 h-3" />
            <span>#{snapshot.seed}</span>
          </button>

          <span className="hidden xl:inline text-[11px] font-mono whitespace-nowrap" style={{ color: 'var(--text-secondary)' }}>
            {snapshot.dateLabel}
          </span>

          <button
            type="button"
            title={L(
              '打开反事实压力测试实验室（A/B 概率差 · 敏感度龙卷风 · 现实拟合校准 · 导出报告）',
              'Open Counterfactual Stress-Test Lab (Paired A/B Monte Carlo · Tornado Sensitivity · Export Report)'
            )}
            onClick={() => {
              engineRef.current!.setPaused(true);
              setAnalyticsInitialCardId(null);
              setAnalyticsInitialTab('diff');
              setAnalyticsOpen(true);
              syncFromEngine();
            }}
            className="px-2.5 py-0.5 text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap cursor-pointer border transition-colors"
            style={{
              backgroundColor: 'var(--surface-inverted)',
              borderColor: 'var(--surface-inverted)',
              color: 'var(--accent-ink)',
            }}
          >
            <FlaskConical className="w-3 h-3" />
            <span>{L('压力测试', 'Stress Test')}</span>
          </button>

          {scenario.buildGuide && scenario.buildGuide.length > 0 && (
            <button
              type="button"
              title={L('打开手把手案例搭建教程与 40 组蒙特卡洛压力测试', 'Open scenario build guide & Monte Carlo walkthrough')}
              onClick={() => {
                engineRef.current!.setPaused(true);
                setTutorialOpen(true);
                syncFromEngine();
              }}
              className="px-2 py-0.5 text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap cursor-pointer border shrink-0 transition-colors"
              style={{
                backgroundColor: 'transparent',
                borderColor: 'var(--border-strong)',
                color: 'var(--text-primary)',
              }}
            >
              <BookOpen className="w-3 h-3" />
              <span className="hidden lg:inline">{L('教程', 'Guide')}</span>
            </button>
          )}

          <button
            type="button"
            title={L('重看世界势力与因果简报', 'Reopen scenario briefing')}
            onClick={() => {
              engineRef.current!.setPaused(true);
              setBriefingReopen(true);
              setShowBriefing(true);
              syncFromEngine();
            }}
            className="p-0.5 rounded-full cursor-pointer hover:bg-slate-700/60"
            style={{ color: 'var(--text-muted)' }}
          >
            <HelpCircle className="w-3.5 h-3.5" />
          </button>

          {/* Seed Input Popover */}
          {seedEditOpen && (
            <div
              className="absolute top-11 left-0 z-40 w-64 p-3 rounded-xl border shadow-2xl text-xs space-y-2"
              style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-strong)' }}
            >
              <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                {L('推演样本种子（Seed）', 'Deterministic Run Seed')}
              </div>
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {L(
                  '不同种子会扰动初始实力权重、首发风险节点与核心焦点归属，输入相同数字可 100% 复现同一推演过程。',
                  'Each seed perturbs initial faction variance and trigger order. The same seed reproduces the exact same worldline 100%.'
                )}
              </div>
              <div className="flex gap-1.5">
                <input
                  type="number"
                  value={seedInput}
                  onChange={(e) => setSeedInput(e.target.value)}
                  className="flex-1 min-w-0 px-2 py-1 rounded border font-mono text-xs"
                  style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                />
                <button
                  type="button"
                  onClick={() => {
                    const num = Number(seedInput);
                    if (Number.isFinite(num) && num > 0) {
                      handleLoadScenario(scenario, { skipBriefing: true, customSeed: num });
                      setSeedEditOpen(false);
                      showToast(L(`已切换至世界线种子 #${Math.floor(num)}`, `Switched to seed #${Math.floor(num)}`));
                    }
                  }}
                  className="px-2.5 py-1 rounded font-semibold cursor-pointer"
                  style={{ backgroundColor: 'var(--accent-primary)', color: '#06111e' }}
                >
                  {L('启动', 'Apply')}
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  handleLoadScenario(scenario, { skipBriefing: true });
                  setSeedEditOpen(false);
                  showToast(L(`已切换新推演样本 #${engineRef.current!.seed}`, `New seed #${engineRef.current!.seed} started`));
                }}
                className="w-full py-1.5 rounded border flex items-center justify-center gap-1 cursor-pointer hover:border-amber-400"
                style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)', color: '#facc15' }}
              >
                <Dices className="w-3.5 h-3.5" />
                <span>{L('随机生成新推演样本', 'Roll Random Seed')}</span>
              </button>
            </div>
          )}
        </div>

        {/* Center: Dual Balance Bar + Short-Label Meter Strip */}
        <div
          className="pointer-events-auto hidden xl:flex items-center gap-2 px-2.5 py-1 border shrink-0"
          style={{
            backgroundColor: 'rgba(8, 8, 8, 0.94)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="flex items-center gap-1.5" title={`${scenario.balance.leftLabel} vs ${scenario.balance.rightLabel}`}>
            <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: scenario.balance.leftColor }} />
            <div className="w-14 h-2 rounded-full overflow-hidden relative" style={{ backgroundColor: 'rgba(148,163,184,0.18)' }}>
              <div
                className="h-full transition-all duration-300"
                style={{ width: `${100 - snapshot.balanceRatio}%`, backgroundColor: scenario.balance.leftColor }}
              />
              <div
                className="absolute inset-y-0 right-0 transition-all duration-300"
                style={{ width: `${snapshot.balanceRatio}%`, backgroundColor: scenario.balance.rightColor }}
              />
            </div>
            <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: scenario.balance.rightColor }} />
          </div>

          <span className="h-3.5 w-px" style={{ backgroundColor: 'var(--border-subtle)' }} />

          <div className="flex items-center gap-1.5">
            {snapshot.meters.map((m) => (
              <div
                key={m.id}
                title={`${m.name}：${m.description}`}
                className="flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full border whitespace-nowrap"
                style={{
                  borderColor: m.warning ? m.color : 'transparent',
                  backgroundColor: m.warning ? `${m.color}24` : 'rgba(148,163,184,0.08)',
                  color: m.color,
                }}
              >
                <MeterIcon kind={m.icon} className="w-3 h-3 shrink-0" />
                <span>{shortMeterLabel(m.name)}</span>
                <span className="font-mono font-bold">{Math.round(m.value)}%</span>
              </div>
            ))}
          </div>
        </div>

        {/* Right: Playback + Panel Toggles / Case File / Settings */}
        <div
          className="pointer-events-auto flex items-center gap-0.5 px-2 py-1 border shrink-0"
          style={{
            backgroundColor: 'rgba(8, 8, 8, 0.94)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <button
            type="button"
            title={snapshot.paceMode === 'paused' ? L('继续', 'Resume') : L('暂停', 'Pause')}
            onClick={() => {
              engineRef.current!.setPaused(snapshot.paceMode !== 'paused');
              syncFromEngine();
            }}
            className="p-1.5 rounded-full cursor-pointer hover:bg-slate-700/60"
            style={{ color: 'var(--text-primary)' }}
          >
            {snapshot.paceMode === 'paused' ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
          </button>

          {[1, 2, 4].map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setSpeedMult(m)}
              className="px-1.5 py-0.5 rounded-full text-[11px] font-mono cursor-pointer"
              style={{
                backgroundColor: speedMult === m ? 'var(--bg-panel-elevated)' : 'transparent',
                color: speedMult === m ? 'var(--accent-primary)' : 'var(--text-muted)',
              }}
            >
              {m}x
            </button>
          ))}

          <button
            type="button"
            title={L('快进 14 天', 'Fast-forward 14 days')}
            onClick={() => {
              engineRef.current!.stepDays(14);
              syncFromEngine();
            }}
            className="p-1.5 rounded-full cursor-pointer hover:bg-slate-700/60"
            style={{ color: 'var(--text-secondary)' }}
          >
            <FastForward className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            title={L('随机切换新推演样本种子', 'Roll a new random seed')}
            onClick={() => {
              handleLoadScenario(scenario, { skipBriefing: true });
              showToast(L(`新推演样本 #${engineRef.current!.seed} 已启动`, `Started seed #${engineRef.current!.seed}`));
            }}
            className="p-1.5 rounded-full cursor-pointer hover:bg-slate-700/60"
            style={{ color: '#facc15' }}
          >
            <Dices className="w-3.5 h-3.5" />
          </button>

          <span className="h-3.5 w-px mx-0.5" style={{ backgroundColor: 'var(--border-subtle)' }} />

          <button
            type="button"
            title={L('重置 1:1 全局视角（也可拖拽地图 / 滚轮缩放）', 'Reset camera (drag to pan / scroll to zoom)')}
            onClick={recenterCamera}
            className="p-1.5 rounded-full cursor-pointer hover:bg-slate-700/60"
            style={{ color: 'var(--text-secondary)' }}
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            title={leftOpen ? L('收起左侧态势面板', 'Collapse left dossier') : L('展开左侧态势面板', 'Expand left dossier')}
            onClick={() => {
              const next = !leftOpen;
              leftOpenRef.current = next;
              setLeftOpen(next);
              focusNodeOrRelic(selectedNodeRef.current, selectedRelicRef.current);
            }}
            className="p-1.5 rounded-full cursor-pointer hover:bg-slate-700/60"
            style={{ color: leftOpen ? 'var(--accent-primary)' : 'var(--text-secondary)' }}
          >
            {leftOpen ? <PanelLeftClose className="w-3.5 h-3.5" /> : <PanelLeftOpen className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            title={feedOpen ? L('收起右侧因果事件流', 'Collapse right feed') : L('展开右侧因果事件流', 'Expand right feed')}
            onClick={() => {
              const next = !feedOpen;
              feedOpenRef.current = next;
              setFeedOpen(next);
              focusNodeOrRelic(selectedNodeRef.current, selectedRelicRef.current);
            }}
            className="p-1.5 rounded-full cursor-pointer hover:bg-slate-700/60"
            style={{ color: feedOpen ? 'var(--accent-primary)' : 'var(--text-secondary)' }}
          >
            {feedOpen ? <PanelRightClose className="w-3.5 h-3.5" /> : <PanelRightOpen className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            title={L('查看平行世界线档案', 'Open worldline dossier')}
            onClick={() => setCaseFileOpen(true)}
            className="p-1.5 rounded-full cursor-pointer hover:bg-slate-700/60"
            style={{ color: snapshot.ending ? 'var(--accent-gold)' : 'var(--text-secondary)' }}
          >
            <Award className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            title={L('切换语言 (EN / 中文)', 'Switch language (EN / 中文)')}
            onClick={() => setLocale(isEn ? 'zh' : 'en')}
            className="px-1.5 py-0.5 text-[10px] font-mono cursor-pointer border"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
          >
            {locale === 'en' ? '中文' : 'EN'}
          </button>

          <button
            type="button"
            title={L('AI 接口配置', 'AI API settings')}
            onClick={() => setSettingsOpen(true)}
            className="p-1.5 rounded-full cursor-pointer hover:bg-slate-700/60"
            style={{ color: isLLMConfigured(llmConfig) ? 'var(--accent-success)' : 'var(--text-secondary)' }}
          >
            <Settings className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* Right Translucent Signal-Only Causal Feed (Lazy-loaded extracted panel) */}
      {feedOpen && !showBriefing && (
        <Suspense fallback={null}>
          <RightSignalFeedPanel
            scenario={scenario}
            snapshot={snapshot}
            events={events}
            feedTab={feedTab}
            hoverPaused={hoverPaused}
            onFeedTabChange={setFeedTab}
            onHoverChange={setHoverPaused}
            onSelectNode={(nid) => selectNode(nid)}
            onStepToDay={(targetDay) => {
              const delta = targetDay - snapshot.day;
              if (delta > 0) {
                engineRef.current!.stepDays(delta);
                syncFromEngine();
              }
            }}
            onExportScenario={handleExportScenario}
            onImportScenario={(file) => void handleImportScenario(file)}
            shortMeterLabel={shortMeterLabel}
          />
        </Suspense>
      )}

      {/* Bottom Floating Butterfly Dock (Lazy-loaded extracted dock) */}
      {!showBriefing && (
        <Suspense fallback={null}>
          <BottomButterflyDock
            scenario={scenario}
            snapshot={snapshot}
            viewLayer={viewLayer}
            selectedRelicId={selectedRelicId}
            butterflyText={butterflyText}
            translating={translating}
            previewCard={previewCard}
            councilBusy={councilBusy}
            councilProposal={councilProposal}
            onSetViewLayer={setViewLayer}
            onSelectRelic={(rid) => selectRelic(rid)}
            onButterflyTextChange={setButterflyText}
            onTranslateButterfly={() => void handleTranslateButterfly()}
            onDismissPreview={() => setPreviewCard(null)}
            onConfirmPreview={(card) => {
              engineRef.current!.injectFateCard(card);
              setPreviewCard(null);
              setButterflyText('');
              syncFromEngine();
            }}
            onRunHybridCouncil={() => void handleRunHybridCouncil()}
            onDismissCouncil={() => setCouncilProposal(null)}
            onApplyCouncil={(card) => {
              engineRef.current!.injectFateCard(card);
              engineRef.current!.setPaused(false);
              setCouncilProposal(null);
              syncFromEngine();
            }}
            onTriggerShock={() => {
              engineRef.current!.triggerEmergentBlackSwan(true);
              syncFromEngine();
            }}
          />
        </Suspense>
      )}

      {/* Permanent Left Overview & Drill-Down Dossier Panel */}
      {leftOpen && !showBriefing && (
        <Suspense fallback={null}>
          <LeftDossierPanel
            scenario={scenario}
            snapshot={snapshot}
            node={selectedNode}
            relic={selectedRelic}
            factions={engineRef.current!.factions}
            nodes={engineRef.current!.nodes}
            relics={engineRef.current!.relics}
            neighborIds={activeNeighborIds}
            events={events}
            onBackToOverview={() => {
              setHoverPaused(false);
              selectNode(null);
            }}
            onSelectNode={(nid) => selectNode(nid)}
            onSelectRelic={(rid) => selectRelic(rid)}
            onInterveneNode={(nid, action) => {
              engineRef.current!.interveneNode(nid, action);
              syncFromEngine();
            }}
            onDirectRelic={(rid, targetNodeId) => {
              engineRef.current!.directRelicTo(rid, targetNodeId);
              syncFromEngine();
            }}
            onOpenAnalytics={() => {
              engineRef.current!.setPaused(true);
              setAnalyticsInitialCardId(null);
              setAnalyticsOpen(true);
              syncFromEngine();
            }}
            onHoverChange={setHoverPaused}
          />
        </Suspense>
      )}

      {/* Structured Pre-Game World Briefing with Seed Traits & Reroll */}
      {showBriefing && (
        <Suspense fallback={null}>
          <IntroRevealOverlay
            scenario={scenario}
            seed={snapshot.seed}
            seedTraits={snapshot.seedTraits}
            isReopen={briefingReopen}
            onSwitchLayer={setViewLayer}
            onRerollSeed={() => {
              engineRef.current!.loadScenario(scenario);
              engineRef.current!.setPaused(true);
              syncFromEngine();
            }}
            onStart={() => {
              setShowBriefing(false);
              setBriefingReopen(false);
              engineRef.current!.setPaused(false);
              syncFromEngine();
              if (!briefingReopen) {
                showToast(
                  L(
                    '点任意节点/焦点查档案 · 拖拽平移/滚轮缩放 · 顶部可跑 A/B 压力测试',
                    'Click any node/asset to inspect · Drag to pan / scroll to zoom · Run A/B Stress Test above'
                  )
                );
              }
            }}
            onQuickStressTest={(cardId) => {
              setShowBriefing(false);
              setBriefingReopen(false);
              engineRef.current!.setPaused(true);
              setAnalyticsInitialCardId(cardId);
              setAnalyticsInitialTab('diff');
              setAnalyticsOpen(true);
              syncFromEngine();
            }}
          />
        </Suspense>
      )}

      {toast && (
        <div
          className="absolute top-16 left-1/2 -translate-x-1/2 z-40 px-3.5 py-1.5 rounded-full border text-xs shadow-xl"
          style={{
            backgroundColor: 'var(--bg-panel-elevated)',
            borderColor: 'var(--accent-primary)',
            color: 'var(--text-primary)',
          }}
        >
          {toast}
        </div>
      )}

      {analyticsOpen && (
        <Suspense fallback={null}>
          <AnalyticsLabModal
            open={analyticsOpen}
            scenario={scenario}
            currentDay={snapshot.day}
            llmConfig={llmConfig}
            initialCardId={analyticsInitialCardId}
            initialTab={analyticsInitialTab}
            onClose={() => setAnalyticsOpen(false)}
            onRunSeed={(seedNum) => {
              handleLoadScenario(scenario, { skipBriefing: true, customSeed: seedNum });
              showToast(`已切换至压力测试代表种子 #${seedNum}`);
            }}
            onApplyCalibratedScenario={(calibrated, fitScore) => {
              handleLoadScenario(calibrated, { skipBriefing: true, customSeed: snapshot.seed });
              showToast(`已应用现实校准参数（历史拟合度 ${fitScore}%）`);
            }}
          />
        </Suspense>
      )}

      {tutorialOpen && (
        <Suspense fallback={null}>
          <BuildTutorialModal
            open={tutorialOpen}
            scenario={scenario}
            onClose={() => setTutorialOpen(false)}
            onRunCustomSeed={(seedNum) => {
              handleLoadScenario(scenario, { skipBriefing: true, customSeed: seedNum });
              showToast(`已切换至蒙特卡洛代表种子 #${seedNum}`);
            }}
          />
        </Suspense>
      )}

      {newWorldOpen && (
        <Suspense fallback={null}>
          <NewWorldModal
            open={newWorldOpen}
            externalCatalog={externalCatalog}
            loadingFile={loadingFile}
            activeId={scenario.meta.id}
            llmConfig={llmConfig}
            onClose={() => setNewWorldOpen(false)}
            onSelectExternalFile={handleSelectExternalFile}
            onSelectScenario={(s) => handleLoadScenario(s, { skipBriefing: true })}
            onOpenSettings={() => {
              setNewWorldOpen(false);
              setSettingsOpen(true);
            }}
          />
        </Suspense>
      )}

      {caseFileOpen && (
        <Suspense fallback={null}>
          <CaseFileModal
            open={caseFileOpen}
            snapshot={snapshot}
            events={events}
            onClose={() => setCaseFileOpen(false)}
            onReplay={() => handleLoadScenario(scenario, { skipBriefing: true })}
            onExportJson={handleExportScenario}
          />
        </Suspense>
      )}

      {settingsOpen && (
        <Suspense fallback={null}>
          <SettingsModal
            open={settingsOpen}
            config={llmConfig}
            onSave={(cfg) => {
              setLlmConfig(cfg);
              saveLLMConfig(cfg);
              showToast('AI 配置已保存');
            }}
            onClose={() => setSettingsOpen(false)}
          />
        </Suspense>
      )}
    </div>
  );
};

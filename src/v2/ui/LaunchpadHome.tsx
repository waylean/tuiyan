import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Calendar,
  FolderOpen,
  Loader2,
  Play,
  SlidersHorizontal,
  Upload,
  X,
} from 'lucide-react';
import { isLLMConfigured, type LLMConfig } from '../../ai/llm-client';
import type { ResearchDepth } from '../research-pipeline';
import type { ExternalScenarioMeta } from '../scenario-loader';
import type { WorldScenario } from '../types';
import { useI18n } from '../i18n';
import { TaijiBackdrop } from './TaijiBackdrop';

const VisualModelingTheater = lazy(() =>
  import('./VisualModelingTheater').then((m) => ({ default: m.VisualModelingTheater }))
);

export interface ActiveSessionSummary {
  name: string;
  day: number;
  dateLabel: string;
  seed: number;
  isEnded: boolean;
}

interface LaunchpadHomeProps {
  externalCatalog: ExternalScenarioMeta[];
  catalogLoading: boolean;
  catalogError: string | null;
  loadingFile: string | null;
  llmConfig: LLMConfig;
  activeSession: ActiveSessionSummary | null;
  onResumeSession: () => void;
  onLaunchGeneratedScenario: (scenario: WorldScenario) => void;
  onSelectExternalFile: (meta: ExternalScenarioMeta) => void;
  onImportJsonFile: (file: File) => void;
  onOpenSettings: () => void;
}

const STARTER_PROMPTS_ZH: Array<{ index: string; label: string; prompt: string }> = [
  {
    index: '01',
    label: '复联5的票房会如何',
    prompt: '复联5的票房会如何',
  },
  {
    index: '02',
    label: '黄仁勋听证会到底会怎么发展',
    prompt: '黄仁勋因合规风波辞去英伟达CEO，18万人联署返聘并面临国会听证，到底会怎么发展',
  },
  {
    index: '03',
    label: '9.9元奶茶价格战小店跟不跟',
    prompt: '隔壁连锁店打9.9元奶茶价格战，我小店卖18元该不该跟降',
  },
  {
    index: '04',
    label: '韩国弹劾风波总统会不会下台',
    prompt: '韩国政局爆发戒严与弹劾风波，总统最终会不会被弹劾下台',
  },
];

const STARTER_PROMPTS_EN: Array<{ index: string; label: string; prompt: string; scenarioId?: string }> = [
  {
    index: '01',
    label: 'The $300B AI CapEx Reckoning: Supercycle or Bust?',
    prompt: 'Will the $300B hyperscaler AI CapEx boom turn into a sustainable supercycle or a dot-com bust?',
    scenarioId: 'ai_capex_bubble_en',
  },
  {
    index: '02',
    label: 'The Fed’s Knife-Edge: Rate Cut vs. Sticky Inflation',
    prompt: 'Will the Federal Reserve cut interest rates if core inflation stays sticky above target?',
    scenarioId: 'fed_rate_cut_en',
  },
  {
    index: '03',
    label: 'OpenAI’s 5-Day Boardroom Coup (Counterfactual)',
    prompt: 'OpenAI 5-day boardroom coup: could the board have held out against Microsoft and 95% staff revolt?',
    scenarioId: 'openai_5_days_en',
  },
  {
    index: '04',
    label: 'Silicon Valley Bank 48-Hour Run: Liquidity Spiral',
    prompt: 'Silicon Valley Bank 48-hour bank run: could SVB have survived if VC panic slowed down?',
    scenarioId: 'svb_48h_run_en',
  },
];

export const LaunchpadHome: React.FC<LaunchpadHomeProps> = ({
  externalCatalog,
  catalogLoading,
  catalogError,
  loadingFile,
  llmConfig,
  activeSession,
  onResumeSession,
  onLaunchGeneratedScenario,
  onSelectExternalFile,
  onImportJsonFile,
  onOpenSettings,
}) => {
  const { locale, isEn, setLocale, L } = useI18n();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [shortPrompt, setShortPrompt] = useState('');
  const [researchDepth, setResearchDepth] = useState<ResearchDepth>('deep');
  const [showCutoff, setShowCutoff] = useState(false);
  const [cutoffDate, setCutoffDate] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerLangFilter, setDrawerLangFilter] = useState<'current' | 'all'>('current');
  const [activeModeling, setActiveModeling] = useState<{
    prompt: string;
    depth: ResearchDepth;
    cutoffDate?: string;
  } | null>(null);

  const configured = isLLMConfigured(llmConfig);
  const starterPrompts = isEn ? STARTER_PROMPTS_EN : STARTER_PROMPTS_ZH;
  const visibleCatalog =
    drawerLangFilter === 'all'
      ? externalCatalog
      : externalCatalog.filter((item) => (item.lang ?? 'zh') === locale);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawerOpen]);

  const handleStartVisualModeling = () => {
    const trimmed = shortPrompt.trim();
    if (!trimmed) return;
    setActiveModeling({
      prompt: trimmed,
      depth: researchDepth,
      cutoffDate: cutoffDate.trim() || undefined,
    });
  };

  return (
    <div
      className={`gb-launchpad relative h-full w-full flex flex-col genesis-scroll ${
        activeModeling ? 'overflow-y-auto lg:overflow-hidden' : 'overflow-y-auto'
      }`}
    >
      {!activeModeling && <TaijiBackdrop />}
      <input
        ref={fileInputRef}
        type="file"
        accept=".json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) {
            onImportJsonFile(f);
            setDrawerOpen(false);
          }
          e.target.value = '';
        }}
      />

      {/* Minimal Architectural Monochrome Top Bar */}
      <header className="gb-topbar sticky top-0 z-20 shrink-0">
        <div className="max-w-[1200px] mx-auto px-6 h-14 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => setActiveModeling(null)}
            className="flex items-center gap-3 text-sm font-semibold cursor-pointer"
            style={{ color: 'var(--text-primary)' }}
          >
            <span
              className="w-6 h-6 flex items-center justify-center text-xs font-bold shrink-0"
              style={{
                backgroundColor: 'var(--surface-inverted)',
                color: 'var(--accent-ink)',
              }}
            >
              T
            </span>
            <span className="tracking-tight">Tuiyan</span>
            <span className="text-xs font-normal" style={{ color: 'var(--text-muted)' }}>
              {isEn ? '推衍' : '推衍'}
            </span>
          </button>

          <nav className="flex items-center gap-2" aria-label={L('主导航', 'Primary navigation')}>
            {activeSession && (
              <button
                type="button"
                onClick={onResumeSession}
                className="gb-resume-bar h-9 px-3.5 text-xs font-semibold flex items-center gap-2 cursor-pointer"
              >
                <Play className="w-3 h-3 fill-current shrink-0" />
                <span>{L('继续推演', 'Resume')}</span>
                <span className="gb-num text-xs">Day {activeSession.day}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="gb-ghost-btn h-9 px-3 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              <span>{L('案例库', 'Scenarios')}</span>
            </button>

            <button
              type="button"
              onClick={onOpenSettings}
              className="gb-ghost-btn h-9 px-3 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
              style={{ color: configured ? 'var(--accent-success)' : 'var(--text-secondary)' }}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>{configured ? L('AI 已连接', 'AI Ready') : L('接入 AI', 'Connect AI')}</span>
            </button>

            <div
              className="inline-flex border h-9"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'rgba(10,10,12,0.5)' }}
              role="group"
              aria-label="Language"
            >
              <button
                type="button"
                onClick={() => setLocale('en')}
                className="px-2.5 text-[11px] font-medium cursor-pointer transition-colors"
                style={{
                  backgroundColor: isEn ? 'var(--surface-inverted)' : 'transparent',
                  color: isEn ? 'var(--accent-ink)' : 'var(--text-muted)',
                }}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setLocale('zh')}
                className="px-2.5 text-[11px] font-medium cursor-pointer transition-colors"
                style={{
                  backgroundColor: !isEn ? 'var(--surface-inverted)' : 'transparent',
                  color: !isEn ? 'var(--accent-ink)' : 'var(--text-muted)',
                }}
              >
                中文
              </button>
            </div>
          </nav>
        </div>
      </header>

      {/* Main Content */}
      {activeModeling ? (
        <main className="flex-1 min-h-0 w-full max-w-[1260px] mx-auto px-5 py-3 flex flex-col">
          <Suspense
            fallback={
              <div
                className="gb-ticks border flex-1 flex items-center justify-center gap-2 text-xs"
                style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-strong)', color: 'var(--text-secondary)' }}
              >
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{L('正在加载可视化建模工作台…', 'Loading visual modeling workbench…')}</span>
              </div>
            }
          >
            <VisualModelingTheater
              prompt={activeModeling.prompt}
              extraQuestion=""
              depth={activeModeling.depth}
              cutoffDate={activeModeling.cutoffDate}
              llmConfig={llmConfig}
              onBack={() => setActiveModeling(null)}
              onOpenSettings={onOpenSettings}
              onLaunchScenario={onLaunchGeneratedScenario}
            />
          </Suspense>
        </main>
      ) : (
        <main className="relative z-10 flex-1 w-full max-w-[1200px] mx-auto px-6 flex flex-col justify-center py-6">
          <div className="space-y-6">
            {/* Active Running Session Banner (unmistakable return path whenever a case is paused in memory) */}
            {activeSession && (
              <div
                className="border px-4 py-2.5 flex flex-wrap items-center justify-between gap-3"
                style={{
                  backgroundColor: 'var(--surface-raised)',
                  borderColor: 'var(--border-strong)',
                }}
              >
                <div className="flex flex-wrap items-center gap-3 min-w-0">
                  <span
                    className="px-2 py-0.5 text-xs font-semibold shrink-0"
                    style={{
                      backgroundColor: 'var(--surface-inverted)',
                      color: 'var(--accent-ink)',
                    }}
                  >
                    {activeSession.isEnded
                      ? L('已收束推演', 'Completed Run')
                      : L('挂起中的推演', 'Paused Run')}
                  </span>
                  <span className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
                    {activeSession.name}
                  </span>
                  <span className="gb-num text-xs" style={{ color: 'var(--text-muted)' }}>
                    Day {activeSession.day}
                  </span>
                  <span className="gb-num text-xs" style={{ color: 'var(--text-muted)' }}>
                    #{activeSession.seed}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={onResumeSession}
                  className="gb-resume-bar h-8 px-3.5 text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <span>{L('回到正在运行的推演', 'Return to Active Simulation')}</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* High-Tension Asymmetric Swiss Monochrome Split (activates cleanly from md: 768px+ so it fits 100% above the fold!) */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-8 lg:gap-12 items-start">
              {/* Left Column: Monumental Display Headline + Ruled Zero-Ellipsis Index */}
              <div className="md:col-span-5 space-y-6">
                <div className="space-y-3">
                  <h1
                    className="text-3xl lg:text-[2.75rem] font-semibold leading-[1.08] tracking-[-0.04em] min-w-0 break-words"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {isEn ? (
                      <>
                        Turn Breaking Events
                        <br />
                        Into Auditable Futures
                      </>
                    ) : (
                      <>
                        把正在发生的事
                        <br />
                        推演成看得清的未来
                      </>
                    )}
                  </h1>
                  <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    {L(
                      '输入热点事件，抓取网络信息，推演接下来的发展方向和概率。',
                      'Enter any breaking event, fetch live web evidence, and simulate branching trajectories & probabilities.'
                    )}
                  </p>
                </div>

                {/* Hairline-Ruled 01-04 Starter Index (zero truncation, zero pills) */}
                <div className="space-y-2">
                  <div className="text-xs flex items-center justify-between gap-2" style={{ color: 'var(--text-muted)' }}>
                    <span>{L('快速填入一个命题', 'Instant Playable Scenarios')}</span>
                    {isEn && (
                      <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        {L('', 'Click to launch directly')}
                      </span>
                    )}
                  </div>
                  <div className="gb-ruled-list">
                    {starterPrompts.map((item) => {
                      const matchedCase =
                        'scenarioId' in item && item.scenarioId
                          ? externalCatalog.find((c) => c.id === item.scenarioId)
                          : undefined;
                      return (
                        <button
                          key={item.index}
                          type="button"
                          onClick={() => {
                            if (matchedCase) {
                              onSelectExternalFile(matchedCase);
                            } else {
                              setShortPrompt(item.prompt);
                            }
                          }}
                          className="gb-ruled-row w-full py-2.5 px-2 flex items-center justify-between gap-3 text-left cursor-pointer"
                        >
                          <span className="flex items-center gap-3 min-w-0">
                            <span className="gb-num text-xs shrink-0" style={{ color: 'var(--text-muted)' }}>
                              {item.index}
                            </span>
                            <span className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
                              {item.label}
                            </span>
                          </span>
                          <ArrowUpRight className="w-4 h-4 shrink-0" style={{ color: 'var(--text-muted)' }} />
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Right Column: Corner-Ticked Architectural Command Composer */}
              <div className="md:col-span-7 space-y-3">
                <div className="gb-composer gb-ticks">
                  {/* Composer Top Strip */}
                  <div
                    className="px-5 h-11 border-b flex items-center justify-between text-xs"
                    style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
                  >
                    <span>{L('推演指令台', 'Simulation Console')}</span>
                    <span className="gb-num">
                      {researchDepth === 'deep'
                        ? L('4 视角全景深搜', '4-Angle Live Search')
                        : L('快速扫描', 'Quick Scan')}
                    </span>
                  </div>

                  {/* Composer Textarea */}
                  <div className="p-5">
                    <label htmlFor="gb-main-prompt" className="sr-only">
                      {L('输入你要推演的问题或事件', 'Enter an event or decision to simulate')}
                    </label>
                    <textarea
                      id="gb-main-prompt"
                      rows={5}
                      value={shortPrompt}
                      onChange={(e) => setShortPrompt(e.target.value)}
                      onKeyDown={(e) => {
                        if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                          handleStartVisualModeling();
                        }
                      }}
                      placeholder={L(
                        '说出你关心的局势或决定，例如：复联5的票房会如何、黄仁勋听证会到底会怎么发展、隔壁9.9元奶茶价格战我该不该跟降…',
                        'Describe an unfolding event or counterfactual, e.g. Will the Fed cut rates if inflation ticks back up? Or click any curated scenario on the left…'
                      )}
                      className="w-full bg-transparent text-base leading-relaxed resize-none outline-none border-0"
                      style={{ color: 'var(--text-primary)' }}
                    />
                  </div>

                  {/* Composer Bottom Control Strip */}
                  <div
                    className="px-5 py-3.5 border-t flex flex-wrap items-center justify-between gap-3"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      {/* Zero-Radius Segmented Depth Switch */}
                      <div
                        className="inline-flex border"
                        style={{
                          backgroundColor: 'var(--surface-base)',
                          borderColor: 'var(--border-subtle)',
                        }}
                        role="group"
                        aria-label={L('情报检索深度', 'Research depth')}
                      >
                        <button
                          type="button"
                          onClick={() => setResearchDepth('deep')}
                          className="h-9 px-3 text-xs font-medium cursor-pointer transition-colors"
                          style={{
                            backgroundColor: researchDepth === 'deep' ? 'var(--surface-inverted)' : 'transparent',
                            color: researchDepth === 'deep' ? 'var(--accent-ink)' : 'var(--text-muted)',
                          }}
                        >
                          {L('全景深搜', 'Deep Search')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setResearchDepth('standard')}
                          className="h-9 px-3 text-xs font-medium cursor-pointer transition-colors"
                          style={{
                            backgroundColor: researchDepth === 'standard' ? 'var(--surface-inverted)' : 'transparent',
                            color: researchDepth === 'standard' ? 'var(--accent-ink)' : 'var(--text-muted)',
                          }}
                        >
                          {L('快速扫描', 'Quick Scan')}
                        </button>
                      </div>

                      {/* Optional Historical Blind Cutoff Date */}
                      {showCutoff || cutoffDate ? (
                        <div
                          className="inline-flex items-center gap-1.5 h-9 px-2.5 border text-xs"
                          style={{
                            backgroundColor: 'var(--surface-base)',
                            borderColor: 'var(--border-strong)',
                            color: 'var(--text-secondary)',
                          }}
                        >
                          <Calendar className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text-primary)' }} />
                          <input
                            type="date"
                            aria-label={L('盲测截止日期', 'Blind cutoff date')}
                            value={cutoffDate}
                            onChange={(e) => setCutoffDate(e.target.value)}
                            className="bg-transparent gb-num text-xs outline-none"
                            style={{ color: 'var(--text-primary)' }}
                          />
                          <button
                            type="button"
                            aria-label={L('清除盲测日期', 'Clear cutoff date')}
                            onClick={() => {
                              setCutoffDate('');
                              setShowCutoff(false);
                            }}
                            className="p-0.5 cursor-pointer"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setShowCutoff(true)}
                          className="gb-outline-btn h-9 px-3 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                        >
                          <Calendar className="w-3.5 h-3.5" />
                          <span>{L('盲测截止日', 'Cutoff Date')}</span>
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={!shortPrompt.trim()}
                      onClick={handleStartVisualModeling}
                      className="gb-primary-btn h-10 px-6 text-sm font-semibold flex items-center gap-2 cursor-pointer"
                    >
                      <span>{L('开始推演', 'Simulate')}</span>
                      <ArrowRight className="w-4 h-4 shrink-0" />
                    </button>
                  </div>
                </div>

                {/* Quiet Capability & AI Guidance Footnote + Legal Disclaimer */}
                <div className="space-y-1.5">
                  <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                    {L(
                      '离线已细分商业、政治、地缘、票房、数码、体育、楼市与升学品类；小众长尾问题建议接入右上角 AI 接口以通读报道定制推演。',
                      'Zero-eval AST engine with deterministic PRNG & paired A/B Monte Carlo. Connect an optional OpenAI-compatible API key in the top bar for custom long-tail prompts.'
                    )}
                  </p>
                  <p
                    className="text-[11px] leading-relaxed border-t pt-1.5"
                    style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
                  >
                    {L(
                      '免责声明：本工具仅用于研究、教学与情景推演演示，不构成任何股票/金融投资建议或赌球/博彩指导，使用者自行承担一切决策风险。',
                      'Disclaimer: Strictly for research, education, and scenario exploration — NOT financial, stock trading, or sports betting advice. Provided AS IS; use at your own risk.'
                    )}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </main>
      )}

      {/* Zero-Radius Monochrome Slide-Over Drawer for External Scenarios + Local JSON Import */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <button
            type="button"
            aria-label="关闭案例库抽屉"
            onClick={() => setDrawerOpen(false)}
            className="gb-drawer-backdrop flex-1 cursor-default border-0"
          />

          <aside
            role="dialog"
            aria-modal="true"
            aria-label="外部案例剧本库"
            className="gb-drawer w-full max-w-md h-full flex flex-col"
          >
            <div
              className="px-5 h-14 border-b flex items-center justify-between gap-3 shrink-0"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <div className="flex items-center gap-2.5">
                <h2 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {L('外部案例剧本库', 'Scenario Library')}
                </h2>
                <div
                  className="inline-flex border text-[11px]"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <button
                    type="button"
                    onClick={() => setDrawerLangFilter('current')}
                    className="px-2 py-0.5 cursor-pointer"
                    style={{
                      backgroundColor: drawerLangFilter === 'current' ? 'var(--surface-inverted)' : 'transparent',
                      color: drawerLangFilter === 'current' ? 'var(--accent-ink)' : 'var(--text-muted)',
                    }}
                  >
                    {isEn ? 'EN' : '中文'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDrawerLangFilter('all')}
                    className="px-2 py-0.5 cursor-pointer"
                    style={{
                      backgroundColor: drawerLangFilter === 'all' ? 'var(--surface-inverted)' : 'transparent',
                      color: drawerLangFilter === 'all' ? 'var(--accent-ink)' : 'var(--text-muted)',
                    }}
                  >
                    {L('全部', 'All')}
                  </button>
                </div>
              </div>
              <button
                type="button"
                aria-label={L('关闭抽屉', 'Close drawer')}
                onClick={() => setDrawerOpen(false)}
                className="gb-ghost-btn h-8 w-8 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 border-b shrink-0" style={{ borderColor: 'var(--border-subtle)' }}>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="gb-primary-btn w-full h-10 px-4 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{L('导入本地 .worldline.json 剧本', 'Import Local .worldline.json')}</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto genesis-scroll">
              {catalogLoading ? (
                <div className="p-8 flex items-center justify-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{L('正在读取外部案例列表…', 'Loading scenario catalog…')}</span>
                </div>
              ) : catalogError ? (
                <div className="p-5 text-xs" style={{ color: 'var(--accent-danger)' }}>
                  {catalogError}
                </div>
              ) : visibleCatalog.length === 0 ? (
                <div className="p-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                  {L('暂无外部案例，可直接导入本地 JSON 剧本。', 'No scenarios found. You can import a local JSON worldline.')}
                </div>
              ) : (
                <div>
                  {visibleCatalog.map((item, idx) => {
                    const isLoadingThis = loadingFile === item.file;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        disabled={Boolean(loadingFile)}
                        onClick={() => {
                          onSelectExternalFile(item);
                          setDrawerOpen(false);
                        }}
                        className="gb-drawer-item w-full text-left px-5 py-4 space-y-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-baseline gap-2.5 min-w-0">
                            <span className="gb-num text-xs shrink-0" style={{ color: 'var(--text-muted)' }}>
                              {String(idx + 1).padStart(2, '0')}
                            </span>
                            <span className="text-sm font-semibold leading-snug" style={{ color: 'var(--text-primary)' }}>
                              {item.name}
                            </span>
                          </div>
                          {isLoadingThis ? (
                            <Loader2 className="w-4 h-4 animate-spin shrink-0 mt-0.5" style={{ color: 'var(--text-primary)' }} />
                          ) : (
                            <ArrowUpRight className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--text-muted)' }} />
                          )}
                        </div>
                        <p className="text-xs leading-relaxed pl-6" style={{ color: 'var(--text-muted)' }}>
                          {item.subtitle}
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
};

import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Globe2,
  Loader2,
  Network,
  Play,
  Plus,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { isLLMConfigured, type LLMConfig } from '../../ai/llm-client';
import type { ScenarioQualityGateResult } from '../quality-gate';
import {
  compileBlueprintWithQualityGate,
  extractStakeholderBlueprint,
  type StakeholderBlueprint,
} from '../hybrid-builder';
import type { ExternalScenarioMeta } from '../scenario-loader';
import type { WorldScenario } from '../types';

interface NewWorldModalProps {
  open: boolean;
  externalCatalog: ExternalScenarioMeta[];
  loadingFile: string | null;
  activeId: string;
  llmConfig: LLMConfig;
  onClose: () => void;
  onSelectExternalFile: (meta: ExternalScenarioMeta) => Promise<void> | void;
  onSelectScenario: (scenario: WorldScenario) => void;
  onOpenSettings: () => void;
}

const SHORT_PROMPT_IDEAS = [
  {
    label: '9.9 元奶茶价格战',
    text: '隔壁新开一家连锁奶茶店狂打 9.9 元价格战，我的小店平时卖 18 元，我该不该跟降？',
  },
  {
    label: '品牌翻车 72h 公关',
    text: '我们产品昨晚突然翻车上热搜了，现在该立刻道歉退钱还是先发律师函强硬回应？',
  },
  {
    label: '关税加码与芯片冲击',
    text: '看到新闻说要对高端 AI 芯片加码关税和出口限制，会逼出豁免协议还是导致供应链分流大跌？',
  },
];

export const NewWorldModal: React.FC<NewWorldModalProps> = ({
  open,
  externalCatalog,
  loadingFile,
  activeId,
  llmConfig,
  onClose,
  onSelectExternalFile,
  onSelectScenario,
  onOpenSettings,
}) => {
  const [wizardStep, setWizardStep] = useState<'pick' | 'blueprint' | 'gate'>('pick');
  const [newsText, setNewsText] = useState('');
  const [userQuestion, setUserQuestion] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const [blueprint, setBlueprint] = useState<StakeholderBlueprint | null>(null);
  const [newRelFrom, setNewRelFrom] = useState('');
  const [newRelTo, setNewRelTo] = useState('');
  const [newRelLabel, setNewRelLabel] = useState('');

  const [gateResult, setGateResult] = useState<ScenarioQualityGateResult | null>(null);

  if (!open) return null;

  const configured = isLLMConfigured(llmConfig);

  const handleExtractBlueprint = async () => {
    if (!newsText.trim() || busy) return;
    setBusy(true);
    setErr(null);
    try {
      const bp = await extractStakeholderBlueprint(newsText.trim(), userQuestion.trim() || newsText.trim(), llmConfig);
      setBlueprint(bp);
      setWizardStep('blueprint');
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateParam = (paramId: string, nextVal: number) => {
    if (!blueprint) return;
    setBlueprint({
      ...blueprint,
      keyParams: blueprint.keyParams.map((p) => (p.id === paramId ? { ...p, value: nextVal } : p)),
    });
  };

  const handleAddRelation = () => {
    if (!blueprint || !newRelFrom.trim() || !newRelTo.trim()) return;
    setBlueprint({
      ...blueprint,
      relationships: [
        ...blueprint.relationships,
        {
          id: `rel_custom_${Date.now().toString(36).slice(-4)}`,
          fromActor: newRelFrom.trim(),
          toActor: newRelTo.trim(),
          kind: 'leverage',
          label: newRelLabel.trim() || '关键利益牵扯',
          flippedLabel: '立场反转倒戈',
          flipHint: '用户手动补充的核心牵扯：压力突破红线后触发倒戈',
        },
      ],
    });
    setNewRelFrom('');
    setNewRelTo('');
    setNewRelLabel('');
  };

  const handleCompileAndGate = () => {
    if (!blueprint) return;
    const res = compileBlueprintWithQualityGate(blueprint);
    setGateResult(res);
    setWizardStep('gate');
  };

  const handleClose = () => {
    setWizardStep('pick');
    setErr(null);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'var(--surface-backdrop)' }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="newworld-title"
        className="gb-ticks w-full max-w-3xl border overflow-hidden flex flex-col max-h-[90vh]"
        style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-strong)' }}
      >
        {/* Header */}
        <div
          className="px-5 py-3.5 border-b flex items-center justify-between gap-2"
          style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--surface-raised)' }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Globe2 className="w-4 h-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
            <h2 id="newworld-title" className="text-sm font-bold truncate" style={{ color: 'var(--text-primary)' }}>
              切换外部案例或新建短句推演
            </h2>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={handleClose}
            className="p-1 rounded cursor-pointer hover:bg-slate-700/50"
            style={{ color: 'var(--text-muted)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Wizard Stepper Strip */}
        <div
          className="px-5 py-2 border-b flex items-center gap-2 text-[11px]"
          style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-input)' }}
        >
          {[
            { id: 'pick', label: '1. 选外部剧本或写 1-2 句诉求' },
            { id: 'blueprint', label: '2. 核对物理参数滑块与关系' },
            { id: 'gate', label: '3. 40 组质检并启动' },
          ].map((s, idx) => {
            const active = wizardStep === s.id;
            return (
              <div
                key={s.id}
                className="flex items-center gap-1.5 font-semibold"
                style={{ color: active ? '#38bdf8' : 'var(--text-muted)' }}
              >
                <span>{s.label}</span>
                {idx < 2 && <span className="opacity-40">→</span>}
              </div>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto genesis-scroll p-5 space-y-5 text-xs">
          {/* STEP 1: External Catalog + Short Prompt */}
          {wizardStep === 'pick' && (
            <>
              <section className="space-y-2">
                <div className="font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  外部独立剧本库（按需从 /scenarios/*.worldline.json 加载）
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {externalCatalog.map((p) => {
                    const isCur = p.id === activeId;
                    const isLoading = loadingFile === p.file;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        disabled={busy || Boolean(loadingFile)}
                        onClick={async () => {
                          await onSelectExternalFile(p);
                          handleClose();
                        }}
                        className="p-3 rounded-lg border text-left space-y-1 cursor-pointer transition-colors hover:border-sky-400 disabled:opacity-50"
                        style={{
                          backgroundColor: isCur ? 'var(--bg-panel-elevated)' : 'var(--bg-input)',
                          borderColor: isCur ? p.themeAccent : 'var(--border-subtle)',
                        }}
                      >
                        <div className="text-[10px] font-mono truncate flex items-center justify-between" style={{ color: p.themeAccent }}>
                          <span>{p.eraLabel}</span>
                          {isLoading && <Loader2 className="w-3 h-3 animate-spin" />}
                        </div>
                        <div className="text-xs font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                          {p.name}
                        </div>
                        <div className="text-[11px] line-clamp-2 leading-snug" style={{ color: 'var(--text-muted)' }}>
                          {p.subtitle}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              <section className="pt-4 border-t space-y-3" style={{ borderColor: 'var(--border-subtle)' }}>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
                    <Sparkles className="w-3.5 h-3.5" style={{ color: '#38bdf8' }} />
                    <span>新建任意推演：写 1~2 句核心诉求即可，缺的参数自动补全</span>
                  </span>
                  <button
                    type="button"
                    onClick={onOpenSettings}
                    className="text-[11px] flex items-center gap-1 cursor-pointer shrink-0"
                    style={{ color: configured ? '#4ade80' : '#facc15' }}
                  >
                    <Settings className="w-3 h-3" />
                    <span>{configured ? '已接入 AI 深度抽取' : '离线模式（可选配 AI）'}</span>
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {SHORT_PROMPT_IDEAS.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setNewsText(item.text);
                        setUserQuestion('');
                      }}
                      className="px-2.5 py-1 rounded-full border text-[11px] cursor-pointer hover:border-sky-400"
                      style={{
                        backgroundColor: 'var(--bg-input)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      填入示例：{item.label}
                    </button>
                  ))}
                </div>

                <textarea
                  rows={3}
                  value={newsText}
                  disabled={busy}
                  onChange={(e) => setNewsText(e.target.value)}
                  placeholder="直接输入 1~2 句话说明你纠结的决策或看到的新闻…"
                  className="w-full p-3 rounded-lg border text-xs leading-relaxed resize-none"
                  style={{
                    backgroundColor: 'var(--bg-input)',
                    borderColor: 'var(--border-strong)',
                    color: 'var(--text-primary)',
                  }}
                />

                <input
                  type="text"
                  value={userQuestion}
                  disabled={busy}
                  onChange={(e) => setUserQuestion(e.target.value)}
                  placeholder="最担心的底线或具体想问的结果（选填）"
                  className="w-full px-3 py-2 rounded-lg border text-xs"
                  style={{
                    backgroundColor: 'var(--bg-input)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                />

                {err && (
                  <div className="p-2.5 rounded border" style={{ backgroundColor: 'rgba(248,113,113,0.1)', borderColor: '#f43f5e', color: '#fecaca' }}>
                    {err}
                  </div>
                )}
              </section>
            </>
          )}

          {/* STEP 2: Editable Sliders + Relationships */}
          {wizardStep === 'blueprint' && blueprint && (
            <div className="space-y-4">
              <div className="p-3 rounded-xl border space-y-1.5" style={{ backgroundColor: 'var(--bg-input)', borderColor: 'rgba(56, 189, 248, 0.45)' }}>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-sm" style={{ color: 'var(--text-primary)' }}>
                    {blueprint.title}
                  </span>
                  <span className="font-mono text-[10px] px-2 py-0.5 rounded-full" style={{ backgroundColor: 'rgba(56,189,248,0.16)', color: '#38bdf8' }}>
                    {blueprint.source === 'ai' ? 'AI 深度抽取' : '短句自动解析'}
                  </span>
                </div>
                <div className="text-[11px] flex items-start gap-1.5" style={{ color: '#fde047' }}>
                  <Zap className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>{blueprint.tippingSummary}</span>
                </div>
              </div>

              {/* Editable Sliders */}
              <div className="space-y-2">
                <div className="font-semibold flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
                  <SlidersHorizontal className="w-3.5 h-3.5" style={{ color: '#38bdf8' }} />
                  <span>确认关键现实参数（可拖动修改默认值）</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {blueprint.keyParams.map((param) => (
                    <div
                      key={param.id}
                      className="p-3 rounded-lg border space-y-1.5"
                      style={{
                        backgroundColor: 'var(--bg-input)',
                        borderColor: param.inferredFromPrompt ? 'rgba(16,185,129,0.45)' : 'var(--border-subtle)',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[11px] truncate" style={{ color: 'var(--text-primary)' }}>
                          {param.label}
                        </span>
                        <span className="font-mono font-bold text-xs shrink-0" style={{ color: '#facc15' }}>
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
                        className="w-full accent-sky-400 cursor-pointer"
                      />
                      <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                        {param.hint}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Editable Hidden Stakeholder Relationships */}
              <div className="space-y-2">
                <div className="font-semibold flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
                  <Network className="w-3.5 h-3.5" style={{ color: '#facc15' }} />
                  <span>审阅隐性利益牵扯与倒戈红线</span>
                </div>

                <div className="space-y-1.5">
                  {blueprint.relationships.map((rel) => (
                    <div
                      key={rel.id}
                      className="p-2.5 rounded-lg border flex items-start justify-between gap-2"
                      style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                    >
                      <div className="space-y-0.5 min-w-0">
                        <div className="font-semibold text-[11px]" style={{ color: 'var(--text-primary)' }}>
                          {rel.fromActor} → {rel.toActor}
                          <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded" style={{ backgroundColor: 'rgba(245,158,11,0.18)', color: '#fbbf24' }}>
                            {rel.label} → {rel.flippedLabel}
                          </span>
                        </div>
                        <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>{rel.flipHint}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setBlueprint({
                            ...blueprint,
                            relationships: blueprint.relationships.filter((x) => x.id !== rel.id),
                          })
                        }
                        className="p-1 rounded cursor-pointer hover:bg-slate-700/50 shrink-0"
                        style={{ color: 'var(--text-muted)' }}
                        title="移除此关系"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>

                <div className="flex flex-col sm:flex-row gap-1.5 pt-1">
                  <input
                    type="text"
                    value={newRelFrom}
                    onChange={(e) => setNewRelFrom(e.target.value)}
                    placeholder="关联方 A"
                    className="flex-1 px-2.5 py-1.5 rounded border text-[11px]"
                    style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                  />
                  <input
                    type="text"
                    value={newRelTo}
                    onChange={(e) => setNewRelTo(e.target.value)}
                    placeholder="影响对象 B"
                    className="flex-1 px-2.5 py-1.5 rounded border text-[11px]"
                    style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                  />
                  <input
                    type="text"
                    value={newRelLabel}
                    onChange={(e) => setNewRelLabel(e.target.value)}
                    placeholder="牵扯性质"
                    className="w-full sm:w-28 px-2.5 py-1.5 rounded border text-[11px]"
                    style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                  />
                  <button
                    type="button"
                    onClick={handleAddRelation}
                    className="px-2.5 py-1.5 rounded border text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer hover:border-sky-400"
                    style={{ borderColor: 'var(--border-strong)', color: '#38bdf8' }}
                  >
                    <Plus className="w-3 h-3" />
                    <span>补充</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: Automated 40-Seed Monte Carlo Quality Gate */}
          {wizardStep === 'gate' && gateResult && (
            <div className="space-y-4">
              <div
                className="p-4 rounded-xl border flex items-center justify-between gap-3"
                style={{
                  backgroundColor: gateResult.passed ? 'rgba(16, 185, 129, 0.12)' : 'rgba(244, 63, 94, 0.12)',
                  borderColor: gateResult.passed ? 'rgba(16, 185, 129, 0.5)' : '#f43f5e',
                }}
              >
                <div className="flex items-center gap-2.5">
                  <ShieldCheck className="w-5 h-5 shrink-0" style={{ color: gateResult.passed ? '#4ade80' : '#f43f5e' }} />
                  <div>
                    <div className="font-bold text-sm" style={{ color: 'var(--text-primary)' }}>
                      {gateResult.passed ? '自动蒙特卡洛质检通过 · 模型已可交付运行' : '部分质检项未通过，建议返回补充'}
                    </div>
                    <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                      已自动跑完 40 组随机种子检验结构完整性、反一边倒平衡性与收束节奏{gateResult.autoRebalanced ? '（已触发自动再平衡修正）' : ''}。
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {gateResult.checks.map((chk) => (
                  <div
                    key={chk.id}
                    className="p-3 rounded-lg border space-y-1"
                    style={{ backgroundColor: 'var(--bg-input)', borderColor: chk.passed ? 'rgba(16,185,129,0.35)' : '#f43f5e' }}
                  >
                    <div className="flex items-center justify-between font-semibold">
                      <span style={{ color: 'var(--text-primary)' }}>{chk.label}</span>
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" style={{ color: chk.passed ? '#4ade80' : '#f43f5e' }} />
                    </div>
                    <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>{chk.detail}</p>
                  </div>
                ))}
              </div>

              <div className="p-3.5 rounded-xl border space-y-2" style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}>
                <div className="font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  40 组随机种子初始概率分布预览
                </div>
                {gateResult.previewDistribution.map((row) => (
                  <div key={row.endingId} className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span style={{ color: 'var(--text-primary)' }}>
                        <strong>{row.badge}</strong> · {row.title}
                      </span>
                      <span className="font-mono font-bold" style={{ color: '#38bdf8' }}>{row.pct}%</span>
                    </div>
                    <div className="h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: 'rgba(148,163,184,0.16)' }}>
                      <div className="h-full" style={{ width: `${row.pct}%`, backgroundColor: '#38bdf8' }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          className="px-5 py-3 border-t flex items-center justify-between gap-2"
          style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-input)' }}
        >
          {wizardStep === 'pick' ? (
            <>
              <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                流程：短句输入 → 核对滑块与关系 → 40 组自动质检
              </span>
              <button
                type="button"
                disabled={busy || !newsText.trim()}
                onClick={() => void handleExtractBlueprint()}
                className="px-4 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
                style={{ backgroundColor: '#38bdf8', color: '#06111e' }}
              >
                {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ArrowRight className="w-3.5 h-3.5" />}
                <span>{busy ? '正在拆解…' : '下一步：核对参数与关系'}</span>
              </button>
            </>
          ) : wizardStep === 'blueprint' ? (
            <>
              <button
                type="button"
                onClick={() => setWizardStep('pick')}
                className="px-3 py-1.5 rounded-lg border text-xs flex items-center gap-1 cursor-pointer"
                style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>返回修改短句</span>
              </button>
              <button
                type="button"
                onClick={handleCompileAndGate}
                className="px-4 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                style={{ backgroundColor: '#38bdf8', color: '#06111e' }}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>编译并跑 40 组自动质检</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setWizardStep('blueprint')}
                className="px-3 py-1.5 rounded-lg border text-xs flex items-center gap-1 cursor-pointer"
                style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>返回微调参数</span>
              </button>
              <button
                type="button"
                disabled={!gateResult}
                onClick={() => {
                  if (gateResult) {
                    onSelectScenario(gateResult.scenario);
                    handleClose();
                  }
                }}
                className="px-4 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                style={{ backgroundColor: '#10b981', color: '#06111e' }}
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>启动该推演终端</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

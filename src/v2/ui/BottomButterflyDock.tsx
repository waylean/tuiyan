import React from 'react';
import { ArrowRight, BrainCircuit, Check, Dices, Eye, Layers, Loader2, Wand2 } from 'lucide-react';
import type { HybridDecisionProposal } from '../hybrid-builder';
import { useI18n } from '../i18n';
import type { FateCardDef, ViewLayer, WorldLineSnapshot, WorldScenario } from '../types';

interface BottomButterflyDockProps {
  scenario: WorldScenario;
  snapshot: WorldLineSnapshot;
  viewLayer: ViewLayer;
  selectedRelicId: string | null;
  butterflyText: string;
  translating: boolean;
  previewCard: { card: FateCardDef; source: 'ai' | 'local' } | null;
  councilBusy: boolean;
  councilProposal: HybridDecisionProposal | null;
  onSetViewLayer: (layer: ViewLayer) => void;
  onSelectRelic: (relicId: string | null) => void;
  onButterflyTextChange: (text: string) => void;
  onTranslateButterfly: () => void;
  onDismissPreview: () => void;
  onConfirmPreview: (card: FateCardDef) => void;
  onRunHybridCouncil: () => void;
  onDismissCouncil: () => void;
  onApplyCouncil: (card: FateCardDef) => void;
  onTriggerShock: () => void;
}

export const BottomButterflyDock: React.FC<BottomButterflyDockProps> = ({
  scenario,
  snapshot,
  viewLayer,
  selectedRelicId,
  butterflyText,
  translating,
  previewCard,
  councilBusy,
  councilProposal,
  onSetViewLayer,
  onSelectRelic,
  onButterflyTextChange,
  onTranslateButterfly,
  onDismissPreview,
  onConfirmPreview,
  onRunHybridCouncil,
  onDismissCouncil,
  onApplyCouncil,
  onTriggerShock,
}) => {
  const { L } = useI18n();
  return (
    <div className="pointer-events-none absolute bottom-3 inset-x-3 z-20 flex flex-col items-center gap-2">
      {/* Hybrid Multi-Stakeholder Reasoning Preview */}
      {councilProposal && (
        <div
          className="pointer-events-auto w-full max-w-2xl p-3.5 rounded-xl border shadow-2xl space-y-2.5 text-xs"
          style={{
            backgroundColor: 'rgba(11, 18, 34, 0.96)',
            borderColor: 'rgba(192, 132, 252, 0.65)',
            backdropFilter: 'blur(12px)',
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="text-[10px] font-mono px-1.5 py-0.5 rounded whitespace-nowrap"
                style={{ backgroundColor: 'rgba(168, 85, 247, 0.2)', color: '#d8b4fe' }}
              >
                {councilProposal.source === 'ai' ? L('AI 多方博弈推理', 'AI Strategic Council') : L('博弈决策引擎', 'Game-Theory Engine')}
              </span>
              <span className="font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                {councilProposal.roundTitle}
              </span>
            </div>
            <button
              type="button"
              onClick={onDismissCouncil}
              className="text-[11px] px-2 py-0.5 rounded border cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
            >
              {L('关闭', 'Close')}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {councilProposal.actorMoves.map((mv) => (
              <div
                key={mv.factionId}
                className="p-2 rounded-lg border space-y-0.5"
                style={{ backgroundColor: 'var(--bg-input)', borderColor: `${mv.factionColor}44` }}
              >
                <div className="flex items-center justify-between gap-1 text-[10px]">
                  <span className="font-bold truncate" style={{ color: mv.factionColor }}>
                    {mv.actorName}
                  </span>
                  <span className="shrink-0" style={{ color: 'var(--text-muted)' }}>
                    {mv.stance}
                  </span>
                </div>
                <p className="text-[11px] leading-snug" style={{ color: 'var(--text-secondary)' }}>
                  {mv.action}
                </p>
              </div>
            ))}
          </div>

          <div
            className="p-2 rounded-lg border text-[11px]"
            style={{ backgroundColor: 'rgba(250,204,21,0.08)', borderColor: 'rgba(250,204,21,0.32)', color: '#fde68a' }}
          >
            <strong>{L('隐性信息补充：', 'Hidden Insight: ')}</strong>
            {councilProposal.missingInfoInsight}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <span className="text-[11px]" style={{ color: '#38bdf8' }}>
              {L('量化回写：', 'Effect: ')}
              {councilProposal.recommendedCard.butterflyPreview}
            </span>
            <button
              type="button"
              onClick={() => onApplyCouncil(councilProposal.recommendedCard)}
              className="px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer"
              style={{ backgroundColor: '#a855f7', color: '#ffffff' }}
            >
              <Check className="w-3.5 h-3.5" />
              <span>{L('采纳博弈结果并继续', 'Apply & Continue')}</span>
            </button>
          </div>
        </div>
      )}

      {/* Custom Butterfly Rule Preview */}
      {previewCard && (
        <div
          className="pointer-events-auto w-full max-w-2xl p-3 rounded-xl border shadow-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
          style={{
            backgroundColor: 'rgba(13, 20, 36, 0.96)',
            borderColor: 'var(--accent-primary)',
            backdropFilter: 'blur(12px)',
          }}
        >
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2">
              <span
                className="text-[10px] font-mono px-1.5 py-0.5 rounded whitespace-nowrap"
                style={{ backgroundColor: 'var(--bg-input)', color: 'var(--accent-primary)' }}
              >
                {previewCard.source === 'ai' ? L('AI 法则转译', 'AI Rule Compiler') : L('本地法则解析', 'Local Rule Parser')}
              </span>
              <span className="font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                {previewCard.card.title}
              </span>
            </div>
            <div className="text-[11px]" style={{ color: 'var(--accent-gold)' }}>
              {L('生效后果：', 'Impact: ')}
              {previewCard.card.butterflyPreview}
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onDismissPreview}
              className="px-2.5 py-1.5 rounded border text-xs cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
            >
              {L('取消', 'Cancel')}
            </button>
            <button
              type="button"
              onClick={() => onConfirmPreview(previewCard.card)}
              className="px-3.5 py-1.5 rounded text-xs font-bold flex items-center gap-1 whitespace-nowrap cursor-pointer"
              style={{ backgroundColor: 'var(--accent-success)', color: '#051912' }}
            >
              <Check className="w-3.5 h-3.5" />
              <span>{L('确认注入假设', 'Inject Shock')}</span>
            </button>
          </div>
        </div>
      )}

      {/* Main Floating Bottom Bar */}
      <div
        className="pointer-events-auto flex flex-wrap xl:flex-nowrap items-center justify-center gap-2 px-3 py-1.5 border max-w-[96vw]"
        style={{
          backgroundColor: 'rgba(8, 8, 8, 0.96)',
          borderColor: 'var(--border-strong)',
        }}
      >
        {/* Surface / Shadow View Toggle */}
        <div
          className="flex items-center p-0.5 shrink-0 border"
          style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
        >
          <button
            type="button"
            onClick={() => onSetViewLayer('surface')}
            className="px-2.5 py-1 text-xs font-semibold flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors"
            style={{
              backgroundColor: viewLayer === 'surface' ? 'var(--surface-inverted)' : 'transparent',
              color: viewLayer === 'surface' ? 'var(--accent-ink)' : 'var(--text-muted)',
            }}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>{scenario.meta.surfaceLabel}</span>
          </button>
          <button
            type="button"
            onClick={() => onSetViewLayer('shadow')}
            className="px-2.5 py-1 text-xs font-semibold flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors"
            style={{
              backgroundColor: viewLayer === 'shadow' ? 'var(--surface-inverted)' : 'transparent',
              color: viewLayer === 'shadow' ? 'var(--accent-ink)' : 'var(--text-muted)',
            }}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>{scenario.meta.shadowLabel}</span>
          </button>
        </div>

        {/* Compact Relic Chips */}
        <div className="hidden xl:flex items-center gap-1">
          {snapshot.relics.map((r) => {
            const active = selectedRelicId === r.id;
            return (
              <button
                key={r.id}
                type="button"
                title={`${r.name} · ${r.holderName}（${r.holderFactionName}）@ ${r.nodeName}`}
                onClick={() => onSelectRelic(active ? null : r.id)}
                className="px-2 py-1 border text-[11px] font-mono font-bold whitespace-nowrap cursor-pointer"
                style={{
                  backgroundColor: active ? `${r.color}26` : 'var(--bg-input)',
                  borderColor: active ? r.color : 'var(--border-subtle)',
                  color: r.color,
                }}
              >
                {r.shortCode}·{r.holderFactionName}
              </button>
            );
          })}
        </div>

        <span className="h-4 w-px hidden md:block" style={{ backgroundColor: 'var(--border-subtle)' }} />

        {/* Inline Freeform Butterfly Rule Input */}
        <div
          className="flex items-center gap-1.5 px-2.5 py-1 border w-52 sm:w-64"
          style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
        >
          <Wand2 className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text-secondary)' }} />
          <input
            type="text"
            value={butterflyText}
            disabled={translating || Boolean(snapshot.ending)}
            onChange={(e) => onButterflyTextChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') onTranslateButterfly();
            }}
            placeholder={L('输入一句反事实假设并回车预览', 'Type a counterfactual shock & press Enter')}
            className="flex-1 min-w-0 bg-transparent text-xs outline-none"
            style={{ color: 'var(--text-primary)' }}
          />
          <button
            type="button"
            disabled={translating || !butterflyText.trim() || Boolean(snapshot.ending)}
            onClick={onTranslateButterfly}
            className="p-1 cursor-pointer disabled:opacity-30"
            style={{ color: 'var(--text-primary)' }}
            title={L('解析并预览传导影响', 'Parse & preview causal shock')}
          >
            {translating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ArrowRight className="w-3.5 h-3.5" />}
          </button>
        </div>

        {/* Hybrid Multi-Stakeholder Dynamic Reasoning Button */}
        <button
          type="button"
          disabled={councilBusy || Boolean(snapshot.ending)}
          title={L(
            '启动当前节点的多方动态博弈推理（离线博弈引擎 / 已配 AI 时自动调用大模型补充隐性信息）',
            'Run multi-stakeholder game-theory council on current state'
          )}
          onClick={onRunHybridCouncil}
          className="gb-outline-btn px-2.5 py-1.5 text-xs font-semibold flex items-center gap-1 whitespace-nowrap cursor-pointer disabled:opacity-40"
        >
          {councilBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <BrainCircuit className="w-3.5 h-3.5" />}
          <span>{L('博弈推理', 'Council')}</span>
        </button>

        {/* On-Demand Contextual Shock Button */}
        <button
          type="button"
          disabled={Boolean(snapshot.ending)}
          title={L('立即注入一次基于当前态势的随机突发冲击', 'Inject a contextual black-swan shock')}
          onClick={onTriggerShock}
          className="gb-primary-btn px-3 py-1.5 text-xs font-semibold flex items-center gap-1 whitespace-nowrap cursor-pointer"
        >
          <Dices className="w-3.5 h-3.5" />
          <span>{L('突发冲击', 'Shock')}</span>
        </button>
      </div>
    </div>
  );
};

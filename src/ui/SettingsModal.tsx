import React, { useState } from 'react';
import { CheckCircle2, Loader2, X } from 'lucide-react';
import {
  chatCompletion,
  LLM_PROVIDER_PRESETS,
  type LLMConfig,
} from '../ai/llm-client';
import { useI18n } from '../v2/i18n';

interface SettingsModalProps {
  open: boolean;
  config: LLMConfig;
  onSave: (config: LLMConfig) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({ open, config, onSave, onClose }) => {
  const { L } = useI18n();
  const [draft, setDraft] = useState<LLMConfig>(config);
  const [testState, setTestState] = useState<{ status: 'idle' | 'testing' | 'ok' | 'err'; msg?: string }>({
    status: 'idle',
  });

  if (!open) return null;

  const handleSelectPreset = (id: string) => {
    const preset = LLM_PROVIDER_PRESETS.find((p) => p.id === id);
    if (!preset) return;
    setDraft((prev) => ({
      ...prev,
      providerId: preset.id,
      baseUrl: preset.baseUrl,
      model: preset.defaultModel,
    }));
    setTestState({ status: 'idle' });
  };

  const handleTest = async () => {
    setTestState({ status: 'testing', msg: L('正在测试接口连通性...', 'Testing API connectivity...') });
    try {
      const reply = await chatCompletion(
        draft,
        [{ role: 'user', content: 'Reply only OK' }],
        { maxTokens: 16, temperature: 0 }
      );
      setTestState({ status: 'ok', msg: `${L('连接成功：', 'Connected: ')}${reply.slice(0, 40)}` });
    } catch (err) {
      setTestState({ status: 'err', msg: err instanceof Error ? err.message : String(err) });
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'var(--surface-backdrop)' }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-modal-title"
        className="gb-ticks w-full max-w-lg border overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-panel)',
          borderColor: 'var(--border-strong)',
        }}
      >
        <div
          className="flex items-center justify-between px-5 py-3.5 border-b"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <h2 id="settings-modal-title" className="font-semibold text-sm" style={{ color: 'var(--text-primary)' }}>
            {L('AI 接口配置（OpenAI 兼容协议）', 'AI API Configuration (OpenAI-Compatible)')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded cursor-pointer hover:bg-slate-700/50"
            style={{ color: 'var(--text-muted)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          {/* Provider quick buttons */}
          <div className="space-y-1.5">
            <div style={{ color: 'var(--text-secondary)' }}>{L('快捷服务商预设', 'Provider Presets')}</div>
            <div className="flex flex-wrap gap-1.5">
              {LLM_PROVIDER_PRESETS.map((p) => {
                const active = draft.providerId === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleSelectPreset(p.id)}
                    className="px-2.5 py-1 rounded border cursor-pointer transition-colors"
                    style={{
                      backgroundColor: active ? 'var(--bg-panel-elevated)' : 'var(--bg-input)',
                      borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
                      color: active ? 'var(--accent-primary)' : 'var(--text-secondary)',
                    }}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-3">
            <label className="block space-y-1">
              <span style={{ color: 'var(--text-secondary)' }}>API Base URL</span>
              <input
                type="text"
                value={draft.baseUrl}
                onChange={(e) => setDraft({ ...draft, baseUrl: e.target.value })}
                className="w-full px-3 py-1.5 rounded border font-mono text-xs"
                style={{
                  backgroundColor: 'var(--bg-input)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              />
            </label>

            <label className="block space-y-1">
              <span style={{ color: 'var(--text-secondary)' }}>
                {L('API Key（仅存在本地浏览器 localStorage）', 'API Key (stored only in local browser storage)')}
              </span>
              <input
                type="password"
                value={draft.apiKey}
                onChange={(e) => setDraft({ ...draft, apiKey: e.target.value })}
                placeholder={L('本地 Ollama 可留空', 'Optional for local Ollama')}
                className="w-full px-3 py-1.5 rounded border font-mono text-xs"
                style={{
                  backgroundColor: 'var(--bg-input)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              />
            </label>

            <label className="block space-y-1">
              <span style={{ color: 'var(--text-secondary)' }}>{L('模型名称（Model）', 'Model Name')}</span>
              <input
                type="text"
                value={draft.model}
                onChange={(e) => setDraft({ ...draft, model: e.target.value })}
                className="w-full px-3 py-1.5 rounded border font-mono text-xs"
                style={{
                  backgroundColor: 'var(--bg-input)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              />
            </label>

            <div className="flex flex-col gap-2 pt-1">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.useLocalProxy}
                  onChange={(e) => setDraft({ ...draft, useLocalProxy: e.target.checked })}
                />
                <span style={{ color: 'var(--text-secondary)' }}>
                  {L(
                    '通过本地 Vite 代理转发（推荐，避免浏览器 CORS 跨域拦截）',
                    'Route via local Vite proxy (recommended to avoid browser CORS)'
                  )}
                </span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.enableNarrator}
                  onChange={(e) => setDraft({ ...draft, enableNarrator: e.target.checked })}
                />
                <span style={{ color: 'var(--text-secondary)' }}>
                  {L(
                    '启用 AI 史官（仅在重大纪元事件时异步润色编年史）',
                    'Enable AI Chronicler (async narrative polish on major turning points)'
                  )}
                </span>
              </label>
            </div>
          </div>

          {testState.status !== 'idle' && (
            <div
              className="p-2.5 rounded border flex items-center gap-2"
              style={{
                backgroundColor: 'var(--bg-input)',
                borderColor:
                  testState.status === 'ok'
                    ? 'var(--accent-success)'
                    : testState.status === 'err'
                      ? 'var(--accent-danger)'
                      : 'var(--accent-primary)',
                color:
                  testState.status === 'ok'
                    ? 'var(--accent-success)'
                    : testState.status === 'err'
                      ? '#fecaca'
                      : 'var(--text-secondary)',
              }}
            >
              {testState.status === 'testing' && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
              {testState.status === 'ok' && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
              <span className="break-all">{testState.msg}</span>
            </div>
          )}
        </div>

        <div
          className="flex items-center justify-between px-5 py-3 border-t"
          style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-input)' }}
        >
          <button
            type="button"
            disabled={testState.status === 'testing'}
            onClick={() => void handleTest()}
            className="px-3 py-1.5 rounded border text-xs cursor-pointer hover:border-slate-500"
            style={{
              borderColor: 'var(--border-strong)',
              color: 'var(--text-secondary)',
            }}
          >
            测试连接
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded border text-xs cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
            >
              取消
            </button>
            <button
              type="button"
              onClick={() => {
                onSave(draft);
                onClose();
              }}
              className="px-4 py-1.5 rounded text-xs font-semibold cursor-pointer"
              style={{ backgroundColor: 'var(--accent-primary)', color: '#06111e' }}
            >
              保存配置
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

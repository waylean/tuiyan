import { getCurrentLocale, type Locale } from './i18n';
import type { WorldScenario } from './types';

/**
 * Translates an internal AST expression (e.g. `coalition_votes_pct <= 45` or `m_stabilize >= 100`)
 * into clean, human-readable text using the scenario's own meter/stock/faction names.
 * Prevents raw code identifiers from leaking into user-facing UI panels.
 */
export function formatExprForHuman(expr: string, scenario: WorldScenario, locale?: Locale): string {
  const lang = locale ?? getCurrentLocale();
  const isEn = lang === 'en';
  const dict = new Map<string, string>();
  for (const m of scenario.meters) {
    dict.set(m.id, m.name);
  }
  if (scenario.ledger) {
    for (const st of scenario.ledger.stocks) {
      dict.set(st.id, st.name);
    }
    for (const d of scenario.ledger.derived ?? []) {
      dict.set(d.id, d.name);
    }
  }
  for (const f of scenario.factions) {
    dict.set(`power_${f.id}`, isEn ? `${f.shortName} Power` : `${f.shortName}实力`);
    dict.set(`nodes_${f.id}`, isEn ? `${f.shortName} Nodes` : `${f.shortName}据点数`);
    dict.set(`relics_${f.id}`, isEn ? `${f.shortName} Assets` : `${f.shortName}焦点数`);
  }
  dict.set('day', isEn ? 'Day' : '推演天数');
  dict.set('week', isEn ? 'Week' : '推演周数');
  dict.set('avg_order', isEn ? 'System Stability' : '全局稳定度');
  dict.set('avg_shadow', scenario.meta.shadowLabel || (isEn ? 'Risk Pressure' : '风险热力'));
  dict.set('avg_panic', isEn ? 'Panic Index' : '恐慌指数');
  dict.set('active_rules', isEn ? 'Active Interventions' : '生效假设数');
  dict.set('relic_transfers', isEn ? 'Focus Flips' : '焦点易主次数');
  dict.set('seed_noise', isEn ? 'Noise' : '随机扰动');

  const keys = [...dict.keys()].sort((a, b) => b.length - a.length);
  let out = expr;
  for (const k of keys) {
    const label = dict.get(k)!;
    out = out.replace(new RegExp(`\\b${k}\\b`, 'g'), label);
  }

  return out
    .replace(/&&/g, isEn ? ' AND ' : ' 且 ')
    .replace(/\|\|/g, isEn ? ' OR ' : ' 或 ')
    .replace(/>=/g, ' ≥ ')
    .replace(/<=/g, ' ≤ ')
    .replace(/==/g, ' = ')
    .replace(/!=/g, ' ≠ ')
    .replace(/\s+/g, ' ')
    .trim();
}

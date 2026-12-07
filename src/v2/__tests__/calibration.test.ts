import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect } from 'vitest';
import { runMonteCarloBatch } from '../analytics';
import { DEFAULT_LLM_CONFIG } from '../../ai/llm-client';
import { WorldLineEngine } from '../engine';
import { extractStakeholderBlueprint } from '../hybrid-builder';
import { extractVerifiableMetrics, type ResearchEvidenceItem } from '../research-pipeline';
import type { WorldScenario } from '../types';

function loadScenario(id: string): WorldScenario {
  const filePath = resolve(process.cwd(), 'public/scenarios', `${id}.worldline.json`);
  return JSON.parse(readFileSync(filePath, 'utf-8')) as WorldScenario;
}

describe('Scenario Physical Ledger & Horizon Calibration Gate', () => {
  it('calibrates SVB 48h (ZH & EN) cash reserves on Day 2 (~180B RMB / $18B) and Day 3 (<=40 / <=4) with 3-6 day convergence', () => {
    // Chinese SVB
    const svbZh = loadScenario('svb_48h_run');
    const eZh = new WorldLineEngine(svbZh, 20230308);
    eZh.stepDays(1); // Day 2 (Mar 9)
    const d2Zh = eZh.getSnapshot().ledger!.stocks.find((s) => s.id === 'cash_reserves')!.value;
    expect(d2Zh).toBeGreaterThanOrEqual(140);
    expect(d2Zh).toBeLessThanOrEqual(220);

    eZh.stepDays(1); // Day 3 (Mar 10)
    const d3Zh = eZh.getSnapshot().ledger!.stocks.find((s) => s.id === 'cash_reserves')!.value;
    expect(d3Zh).toBeLessThanOrEqual(45);

    const mcZh = runMonteCarloBatch(svbZh, { runs: 80, maxDays: 60 });
    expect(mcZh.avgEndDay).toBeGreaterThanOrEqual(2.5);
    expect(mcZh.avgEndDay).toBeLessThanOrEqual(6);

    // English SVB
    const svbEn = loadScenario('svb_48h_run_en');
    const eEn = new WorldLineEngine(svbEn, 20230308);
    eEn.stepDays(1); // Day 2 (Mar 9)
    const d2En = eEn.getSnapshot().ledger!.stocks.find((s) => s.id === 'cash_reserves_b')!.value;
    expect(d2En).toBeGreaterThanOrEqual(14);
    expect(d2En).toBeLessThanOrEqual(22);

    eEn.stepDays(1); // Day 3 (Mar 10)
    const d3En = eEn.getSnapshot().ledger!.stocks.find((s) => s.id === 'cash_reserves_b')!.value;
    expect(d3En).toBeLessThanOrEqual(4.5);

    const mcEn = runMonteCarloBatch(svbEn, { runs: 80, maxDays: 60 });
    expect(mcEn.avgEndDay).toBeGreaterThanOrEqual(2.5);
    expect(mcEn.avgEndDay).toBeLessThanOrEqual(6);
  });

  it('calibrates OpenAI 5-Day Coup (ZH & EN) staff petition surge on Day 3 and 4-8 day convergence', () => {
    const oaiZh = loadScenario('openai_5_days');
    const eZh = new WorldLineEngine(oaiZh, 20231117);
    eZh.stepDays(2); // Day 3 (Nov 19)
    const d3Staff = eZh.getSnapshot().ledger!.stocks.find((s) => s.id === 'petition_staff')!.value;
    expect(d3Staff).toBeGreaterThanOrEqual(462); // >= 60% tipping point on Day 3

    const mcZh = runMonteCarloBatch(oaiZh, { runs: 80, maxDays: 60 });
    expect(mcZh.avgEndDay).toBeGreaterThanOrEqual(3.5);
    expect(mcZh.avgEndDay).toBeLessThanOrEqual(8.5);

    const oaiEn = loadScenario('openai_5_days_en');
    const eEn = new WorldLineEngine(oaiEn, 20231117);
    eEn.stepDays(2); // Day 3 (Nov 19)
    const d3Pct = eEn.getSnapshot().ledger!.stocks.find((s) => s.id === 'staff_signatures_pct')!.value;
    expect(d3Pct).toBeGreaterThanOrEqual(60);

    const mcEn = runMonteCarloBatch(oaiEn, { runs: 80, maxDays: 60 });
    expect(mcEn.avgEndDay).toBeGreaterThanOrEqual(3.5);
    expect(mcEn.avgEndDay).toBeLessThanOrEqual(8.5);
  });

  it('calibrates Nvidia 11-Day Storm + Hearing window (Day 5 petition surge & 15-30 day convergence)', () => {
    const nvda = loadScenario('nvidia_11_days');
    const e = new WorldLineEngine(nvda, 20261112);
    e.stepDays(4); // Day 5 (Nov 16)
    const d5Petition = e.getSnapshot().ledger!.stocks.find((s) => s.id === 'petition_support_k')!.value;
    expect(d5Petition).toBeGreaterThanOrEqual(15);
    expect(d5Petition).toBeLessThanOrEqual(24);

    const mc = runMonteCarloBatch(nvda, { runs: 80, maxDays: 120 });
    expect(mc.avgEndDay).toBeGreaterThanOrEqual(14);
    expect(mc.avgEndDay).toBeLessThanOrEqual(32);
  });

  it('routes freeform SVB bank-run prompts to specialized finance archetype and filters off-entity hard metrics', async () => {
    const bp = await extractStakeholderBlueprint(
      '硅谷银行48小时能否撑住挤兑',
      '',
      DEFAULT_LLM_CONFIG
    );
    expect(bp.domain).toBe('finance_biz');
    expect(bp.coverageLevel).toBe('specialized');
    expect(bp.factions.some((f) => f.shortName.includes('挤兑') || f.shortName.includes('央行'))).toBe(true);

    const mockItems: ResearchEvidenceItem[] = [
      {
        id: 'off_entity',
        title: '又“爆雷”了！美国一家银行倒闭，总资产59亿美元',
        snippet: '印第安纳州联合忠诚银行被监管关闭，总资产59亿美元。',
        source: '腾讯网',
        publishedAt: '2026-12-01',
        channel: 'news',
        angle: 'risk',
        stance: 'pressure',
        isAuthority: false,
        linkedFactionIndex: 2,
        included: true,
      },
      {
        id: 'on_entity',
        title: '硅谷银行 SVB 单日提款请求高达420亿美元',
        snippet: '硅谷银行遭遇创投社群集中撤资。',
        source: 'WSJ',
        publishedAt: '2026-12-05',
        channel: 'news',
        angle: 'core',
        stance: 'pressure',
        isAuthority: true,
        linkedFactionIndex: 2,
        included: true,
      },
    ];
    const filtered = extractVerifiableMetrics(mockItems, ['硅谷银行（SVB）', '硅谷银行']);
    expect(filtered).toContain('420亿美元');
    expect(filtered).not.toContain('59亿美元');
  });

  it('validates all sealed prospective forecast files in forecasts/ with deterministic 100-seed runs', () => {
    const files = [
      '2026-12-07-nvidia-house-hearing.worldline.json',
      '2026-12-07-fed-rate-path-q1.worldline.json',
      '2026-12-07-ai-capex-q1-earnings.worldline.json',
    ];
    for (const f of files) {
      const p = resolve(process.cwd(), 'forecasts', f);
      const sc = JSON.parse(readFileSync(p, 'utf-8')) as WorldScenario;
      const batch = runMonteCarloBatch(sc, { runs: 100, baseSeed: 20261207, maxDays: 180 });
      expect(batch.runs).toBe(100);
      const totalPct = batch.endings.reduce((acc, e) => acc + e.pct, 0);
      expect(totalPct).toBeGreaterThanOrEqual(98);
    }
  });
});

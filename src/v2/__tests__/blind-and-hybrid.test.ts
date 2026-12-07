import { describe, it, expect } from 'vitest';
import { DEFAULT_LLM_CONFIG } from '../../ai/llm-client';
import {
  BLIND_BENCHMARK_CASES,
  buildStrictCutoffScenario,
  runBlindBenchmarkSuite,
} from '../blind-benchmark';
import { WorldLineEngine } from '../engine';
import {
  compileBlueprintWithQualityGate,
  extractStakeholderBlueprint,
  runHybridDecisionRound,
} from '../hybrid-builder';
import { NVIDIA_11_DAYS_SCENARIO, SVB_48H_RUN_SCENARIO } from './test-scenarios';
import { runScenarioQualityGate } from '../quality-gate';
import {
  classifyEvidenceStance,
  computeCredibilityReport,
  decomposePromptToQueries,
  evaluateEvidenceFreshness,
  type ResearchEvidenceItem,
} from '../research-pipeline';
import { validateScenario } from '../schema';

describe('GenesisBox Blind Temporal Cutoff Benchmark & Hybrid Deep/Accessible Pipeline', () => {
  it('strictly strips all post-cutoff future timeline milestones in blind benchmark scenarios', () => {
    for (const c of BLIND_BENCHMARK_CASES) {
      const masked = buildStrictCutoffScenario(c);
      const maxDay = Math.max(0, ...(masked.realityTimeline ?? []).map((m) => m.day));
      expect(maxDay).toBeLessThanOrEqual(c.cutoffDay);
      expect(validateScenario(masked).ok).toBe(true);
    }
  });

  it('beats uniform random guessing across 3 historical blind-cutoff cases (Brier Skill Score > 0 & >= 2/3 Top-1 hits)', () => {
    const suite = runBlindBenchmarkSuite(80);
    expect(suite.totalCases).toBe(3);
    expect(suite.top1Hits).toBeGreaterThanOrEqual(2);
    expect(suite.avgBrierSkillScore).toBeGreaterThan(0);
    for (const c of suite.cases) {
      expect(c.brierScore).toBeGreaterThanOrEqual(0);
      expect(c.brierScore).toBeLessThan(c.uniformBaselineBrier);
      // Anti-overconfidence check: genuine probabilistic forecasts must preserve non-trivial alternative outcomes (<95%)
      expect(c.actualPredictedPct).toBeLessThan(95);
    }
  });

  it('compiles a breaking news snippet through 3-stage blueprint + automated 40-seed Quality Gate', async () => {
    const bp = await extractStakeholderBlueprint(
      '突发新闻：美欧监管机构对千亿级芯片与云算力并购案发起反垄断听证，华尔街芯片股剧烈波动，大客户担忧供应链锁死。',
      '这笔并购最终会获批还是被迫终止？',
      DEFAULT_LLM_CONFIG
    );
    expect(bp.factions.length).toBe(4);
    expect(bp.relationships.length).toBeGreaterThanOrEqual(4);

    const gate = compileBlueprintWithQualityGate(bp);
    expect(gate.passed).toBe(true);
    expect(validateScenario(gate.scenario).ok).toBe(true);
    expect(gate.checks.every((chk) => chk.passed)).toBe(true);
    expect(gate.previewDistribution.filter((d) => d.pct > 0).length).toBeGreaterThanOrEqual(2);
  });

  it('parses a realistic short 1-sentence 9.9 RMB milk tea price-war prompt into editable sliders and passes the 40-seed Quality Gate', async () => {
    const bp = await extractStakeholderBlueprint(
      '隔壁新开一家连锁奶茶店狂打 9.9 元价格战，我的小店平时卖 18 元，我该不该跟降？',
      '',
      DEFAULT_LLM_CONFIG
    );
    expect(bp.keyParams.length).toBeGreaterThanOrEqual(4);
    const rival = bp.keyParams.find((p) => p.id === 'rival_price');
    const own = bp.keyParams.find((p) => p.id === 'own_price');
    const cash = bp.keyParams.find((p) => p.id === 'cash_reserve');
    expect(rival?.value).toBe(9.9);
    expect(rival?.inferredFromPrompt).toBe(true);
    expect(own?.value).toBe(18);
    expect(own?.inferredFromPrompt).toBe(true);
    expect(cash?.inferredFromPrompt).toBe(false);
    expect(bp.tippingSummary).toContain('9.9');
    expect(bp.tippingSummary).toContain('18');

    const gateBase = compileBlueprintWithQualityGate(bp);
    expect(gateBase.passed).toBe(true);
    expect(validateScenario(gateBase.scenario).ok).toBe(true);

    // Changing slider values measurably shifts compiled faction power / risk pressures
    const lowCashBp = {
      ...bp,
      keyParams: bp.keyParams.map((p) => (p.id === 'cash_reserve' ? { ...p, value: 8 } : p)),
    };
    const highCashBp = {
      ...bp,
      keyParams: bp.keyParams.map((p) => (p.id === 'cash_reserve' ? { ...p, value: 80 } : p)),
    };
    const gateLow = compileBlueprintWithQualityGate(lowCashBp);
    const gateHigh = compileBlueprintWithQualityGate(highCashBp);
    expect(gateHigh.scenario.factions[0].initialPower).toBeGreaterThan(
      gateLow.scenario.factions[0].initialPower
    );
  });

  it('decomposes a Jensen Huang prompt, grounds evidence cards into scenario citations, and shifts power when evidence stance changes', async () => {
    const prompt = '黄仁勋因合规风波辞去英伟达CEO，18万人联署返聘并面临国会听证，到底会怎么发展';
    const dec = decomposePromptToQueries(prompt);
    expect(dec.domain).toBe('finance_biz');
    expect(dec.entities.some((e) => e.includes('黄仁勋'))).toBe(true);
    expect(dec.queries.length).toBeGreaterThanOrEqual(2);
    expect(dec.wikiQuery).toBe('黄仁勋');

    const bullEvidence: ResearchEvidenceItem[] = [
      { id: 'e1', title: '四大云巨头公开力挺英伟达 $1158亿 财报交付路线', snippet: '支持与订单增长', source: 'Reuters', publishedAt: '2026-12-06', channel: 'news', angle: 'support', stance: 'stabilize', isAuthority: true, linkedFactionIndex: 1, included: true },
      { id: 'e2', title: '18万员工与生态开发者联署返聘', snippet: '联署支持回归', source: 'Bloomberg', publishedAt: '2026-12-06', channel: 'news', angle: 'core', stance: 'stabilize', isAuthority: true, linkedFactionIndex: 0, included: true },
    ];
    const bearEvidence: ResearchEvidenceItem[] = [
      { id: 'e3', title: '司法部扩大合规调查与出口限制', snippet: '审查风险与起诉', source: 'WSJ', publishedAt: '2026-12-06', channel: 'news', angle: 'risk', stance: 'pressure', isAuthority: true, linkedFactionIndex: 3, included: true },
      { id: 'e4', title: '华尔街空头大举加仓看跌期权', snippet: '做空抛售暴跌', source: 'CNBC', publishedAt: '2026-12-06', channel: 'news', angle: 'dossier', stance: 'pressure', isAuthority: true, linkedFactionIndex: 2, included: true },
    ];

    const cred = computeCredibilityReport(
      [...bullEvidence, ...bearEvidence],
      [{ name: 'Google News', status: 'ok', count: 4 }]
    );
    expect(cred.anglesCovered).toBe(4);
    expect(cred.uniqueOutlets).toBe(4);
    expect(cred.authorityCount).toBe(4);
    expect(cred.extractedMetrics.length).toBeGreaterThanOrEqual(2);

    const bpBull = await extractStakeholderBlueprint(prompt, '', DEFAULT_LLM_CONFIG, bullEvidence, dec.entities);
    const bpBear = await extractStakeholderBlueprint(prompt, '', DEFAULT_LLM_CONFIG, bearEvidence, dec.entities);

    expect(bpBull.title).toContain('黄仁勋');
    expect(bpBull.keyParams.find((p) => p.id === 'petition_support')?.value).toBe(18);

    const gateBull = compileBlueprintWithQualityGate(bpBull);
    const gateBear = compileBlueprintWithQualityGate(bpBear);
    expect(gateBull.passed).toBe(true);
    expect(validateScenario(gateBull.scenario).ok).toBe(true);
    expect(gateBull.scenario.meta.evidenceSources?.length).toBe(2);
    expect(gateBull.scenario.factions[0].initialPower).toBeGreaterThan(
      gateBear.scenario.factions[0].initialPower
    );
  });

  it('handles non-economic politics, geopolitics, and unseen public topics with zero finance-jargon leakage', async () => {
    const polPrompt = '韩国政局爆发戒严与弹劾风波，执政党和在野党激烈对抗，民众上街抗议，总统最终会不会被弹劾下台？';
    const polPlan = decomposePromptToQueries(polPrompt);
    expect(polPlan.domain).toBe('politics');
    expect(polPlan.riskQuery).toContain('弹劾');
    expect(polPlan.riskQuery).not.toContain('做空');
    expect(polPlan.supportQuery).not.toContain('财报');
    expect(polPlan.includeTechCommunity).toBe(false);

    const polBp = await extractStakeholderBlueprint(polPrompt, '', DEFAULT_LLM_CONFIG);
    expect(polBp.factions.some((f) => f.shortName.includes('执政'))).toBe(true);
    expect(polBp.factions.some((f) => f.shortName.includes('在野'))).toBe(true);
    expect(compileBlueprintWithQualityGate(polBp).passed).toBe(true);

    const geoPrompt = '中东局势升级，伊朗和以色列爆发直接冲突，美军航母集结威慑，接下来会全面开战还是迅速停火谈判？';
    const geoPlan = decomposePromptToQueries(geoPrompt);
    expect(geoPlan.domain).toBe('geopolitics');
    expect(geoPlan.supportQuery).toContain('停火');
    expect(geoPlan.riskQuery).toContain('空袭');
    const geoBp = await extractStakeholderBlueprint(geoPrompt, '', DEFAULT_LLM_CONFIG);
    expect(geoBp.factions.some((f) => f.shortName.includes('外交'))).toBe(true);
    expect(compileBlueprintWithQualityGate(geoBp).passed).toBe(true);

    const sportsPrompt = '某足球队主帅连续输球引发球迷大规模批评，足协会不会立即换帅？';
    const sportsPlan = decomposePromptToQueries(sportsPrompt);
    expect(sportsPlan.domain).toBe('sports_match');
    expect(sportsPlan.riskQuery).not.toContain('做空');
    expect(sportsPlan.supportQuery).not.toContain('财报');
    const sportsBp = await extractStakeholderBlueprint(sportsPrompt, '', DEFAULT_LLM_CONFIG);
    expect(sportsBp.coverageLevel).toBe('specialized');
    expect(JSON.stringify(sportsBp.factions)).not.toContain('空头');
    expect(compileBlueprintWithQualityGate(sportsBp).passed).toBe(true);

    // Newly added specialized domains: consumer_tech, real_estate, education_exam
    for (const [sample, expectedDomain] of [
      ['小米SU7 Ultra新车交付量和口碑会如何？', 'consumer_tech'],
      ['今年一线城市二手房房价会不会止跌回暖？', 'real_estate'],
      ['今年考研和国考报录比会不会继续内卷？', 'education_exam'],
    ] as const) {
      const p = decomposePromptToQueries(sample);
      expect(p.domain).toBe(expectedDomain);
      const bp = await extractStakeholderBlueprint(sample, '', DEFAULT_LLM_CONFIG);
      expect(bp.coverageLevel).toBe('specialized');
      expect(compileBlueprintWithQualityGate(bp).passed).toBe(true);
    }

    // Ultra-niche long-tail topic cleanly flags general_fallback to recommend LLM API
    const nicheBp = await extractStakeholderBlueprint('明天公园里的鸽子会不会抢走我的面包屑', '', DEFAULT_LLM_CONFIG);
    expect(nicheBp.coverageLevel).toBe('general_fallback');
    expect(compileBlueprintWithQualityGate(nicheBp).passed).toBe(true);

    // Exact real user prompt: unspaced Chinese movie box office query
    const avengersPrompt = '复联5的票房会如何';
    const avengersPlan = decomposePromptToQueries(avengersPrompt);
    expect(avengersPlan.domain).toBe('media_launch');
    expect(avengersPlan.coreQuery).toContain('复仇者联盟5');
    expect(avengersPlan.coreQuery).not.toContain('复联5的');
    expect(avengersPlan.riskQuery).toContain('扑街');
    expect(avengersPlan.supportQuery).toContain('预售');

    const avengersBp = await extractStakeholderBlueprint(avengersPrompt, '', DEFAULT_LLM_CONFIG);
    expect(avengersBp.title).toContain('复仇者联盟5');
    const avengersGate = compileBlueprintWithQualityGate(avengersBp);
    expect(avengersGate.passed).toBe(true);
    expect(avengersGate.scenario.meta.surfaceLabel).toBe('票房与排片网络');
    expect(avengersGate.scenario.nodes.some((n) => n.name.includes('预售票仓'))).toBe(true);
    expect(JSON.stringify(avengersGate.scenario.nodes)).not.toContain('成本与供给保障线');
    expect(JSON.stringify(avengersGate.scenario.fateDeck)).not.toContain('轻量化');

    // Unseen unspaced Chinese movie prompt
    const unseenMoviePlan = decomposePromptToQueries('流浪地球3的票房会如何');
    expect(unseenMoviePlan.domain).toBe('media_launch');
    expect(unseenMoviePlan.coreQuery).not.toContain('的');
    expect(unseenMoviePlan.coreQuery).not.toContain('会如');
  });

  it('runs a multi-stakeholder hybrid dynamic reasoning round producing structured actor moves and auditable effects', async () => {
    const eng = new WorldLineEngine(NVIDIA_11_DAYS_SCENARIO, 20261112);
    eng.stepDays(14);
    const proposal = await runHybridDecisionRound(
      eng.getSnapshot(),
      [...eng.events],
      NVIDIA_11_DAYS_SCENARIO,
      DEFAULT_LLM_CONFIG
    );
    expect(proposal.actorMoves.length).toBe(NVIDIA_11_DAYS_SCENARIO.factions.length);
    expect(proposal.missingInfoInsight.length).toBeGreaterThan(15);
    expect(proposal.recommendedCard.butterflyPreview.length).toBeGreaterThan(8);
  });

  it('enforces white-box honesty: preserves raw probabilities by default, penalizes failed channels, filters stale items, and avoids noisy stance overrides', () => {
    // 1. Quality gate preserves raw posterior probabilities by default (never silently mutates meters!)
    const skewedScenario = structuredClone(SVB_48H_RUN_SCENARIO);
    skewedScenario.meters[0].initial = 84; // push liquidity_collapse high to guarantee >82% skew
    const rawGate = runScenarioQualityGate(skewedScenario);
    expect(rawGate.autoRebalanced).toBe(false);
    expect(rawGate.previewDistribution).toEqual(rawGate.rawDistribution);
    expect(rawGate.skewWarning).toBe(true);

    // Explicit opt-in rebalance records both raw and adjusted distributions transparently
    const balancedGate = runScenarioQualityGate(skewedScenario, { autoRebalance: true });
    expect(balancedGate.autoRebalanced).toBe(true);
    expect(balancedGate.rebalanceSummary).toContain('原始最高');
    expect(balancedGate.rawDistribution[0].pct).toBe(rawGate.rawDistribution[0].pct);

    // 2. Time freshness flags stale 2023 HN post relative to 2026
    expect(evaluateEvidenceFreshness('2023-10-27', 'community', '2026-12-07').freshness).toBe('stale');
    expect(evaluateEvidenceFreshness('2026-12-01', 'news', '2026-12-07').freshness).toBe('fresh');
    expect(evaluateEvidenceFreshness('长期背景档案', 'wiki', '2026-12-07').freshness).toBe('fresh');

    // 3. Stance classifier does not misclassify corporate employee home-buying noise as stabilize
    expect(classifyEvidenceStance('英伟达员工买房价格飙升引发硅谷楼市热议', 'finance_biz').stance).toBe('neutral');

    // 4. Coverage report penalizes failed channels & returns 0 when API is unavailable
    const sampleItems: ResearchEvidenceItem[] = [
      {
        id: '1',
        title: '核心财报进展',
        snippet: '营收增长',
        source: 'Reuters',
        publishedAt: '2026-12-06',
        channel: 'news',
        angle: 'core',
        stance: 'stabilize',
        isAuthority: true,
        linkedFactionIndex: 0,
        included: true,
      },
    ];
    const cleanCov = computeCredibilityReport(sampleItems, [{ name: 'Google News', status: 'ok', count: 5 }]);
    const failedCov = computeCredibilityReport(sampleItems, [
      { name: 'Google News', status: 'ok', count: 5 },
      { name: 'Bing News', status: 'error', count: 0 },
    ]);
    expect(failedCov.failedChannels).toEqual(['Bing News']);
    expect(failedCov.channelPenalty).toBe(6);
    expect(failedCov.overallScore).toBeLessThan(cleanCov.overallScore);

    const staticCov = computeCredibilityReport(sampleItems, [{ name: '代理不可用', status: 'error', count: 0 }], {
      apiUnavailable: true,
    });
    expect(staticCov.overallScore).toBe(0);
    expect(staticCov.grade).toBe('信源不足');
  });
});

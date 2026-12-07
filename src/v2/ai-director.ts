import { chatCompletion, extractJsonObject, isLLMConfigured, type LLMConfig } from '../ai/llm-client';
import { FateCardZ, validateScenario } from './schema';
import type { EndingDef, FateCardDef, TimelineEvent, WorldLineSnapshot, WorldScenario } from './types';

/**
 * Generates a unique emergent ending title & epilogue woven from this exact seed's real history.
 */
export async function generateEmergentEndingWithAI(
  snapshot: WorldLineSnapshot,
  events: TimelineEvent[],
  scenario: WorldScenario,
  llmConfig: LLMConfig
): Promise<Partial<EndingDef> | null> {
  if (!isLLMConfigured(llmConfig) || !snapshot.ending) return null;
  try {
    const keyHistory = events
      .filter((e) => e.severity !== 'action')
      .slice(-8)
      .map((e) => `[${e.dateLabel}] ${e.title}：${e.summary}`)
      .join('\n');

    const raw = await chatCompletion(
      llmConfig,
      [
        {
          role: 'system',
          content: `你是《${scenario.meta.name}》的世界线史官。文风：${scenario.meta.narratorStyle}。
请基于本推演样本（种子 #${snapshot.seed}）真实发生的历史事件、剩余阵营格局、核心筹码归属与注入的反事实假设，撰写一个独一无二、贴合本局实际因果的终局标题与 80~140 字复盘结语。
只输出纯 JSON：{ "title": "8-18字结局名", "badge": "4-6字标签", "epilogue": "结语" }`,
        },
        {
          role: 'user',
          content: `触发基准结局：${snapshot.ending.title}
种子特征：${snapshot.seedTraits.join('；')}
玩家法则：${snapshot.activeRules.map((r) => r.title).join('、') || '无'}
终局势力：${snapshot.factions.map((f) => `${f.name}(实力${Math.round(f.power)})`).join('，')}
关键历史：\n${keyHistory}`,
        },
      ],
      { jsonMode: true, temperature: 0.75, maxTokens: 320 }
    );
    const obj = extractJsonObject(raw) as { title?: string; badge?: string; epilogue?: string };
    if (obj.title && obj.epilogue) {
      return { title: obj.title, badge: obj.badge || snapshot.ending.badge, epilogue: obj.epilogue };
    }
  } catch {
    // Keep base ending gracefully
  }
  return null;
}

/**
 * Translates a player's freeform Chinese/English "What-If" rule sentence into a
 * transparent, engine-executable FateCard preview before injecting into the world.
 * Works with any OpenAI-Compatible LLM and gracefully falls back to a smart local translator offline.
 */
export async function translateCustomRuleToCard(
  userPrompt: string,
  scenario: WorldScenario,
  llmConfig: LLMConfig
): Promise<{ card: FateCardDef; source: 'ai' | 'local'; note?: string }> {
  const cleanPrompt = userPrompt.trim();
  if (!cleanPrompt) {
    throw new Error('请输入你想注入世界的法则或事件');
  }

  if (isLLMConfigured(llmConfig)) {
    try {
      const meterList = scenario.meters.map((m) => `${m.id}(${m.name})`).join(', ');
      const factionList = scenario.factions.map((f) => `${f.id}(${f.name})`).join(', ');
      const nodeList = scenario.nodes.map((n) => `${n.id}(${n.name})`).join(', ');
      const relicList = scenario.relics.map((r) => `${r.id}(${r.name})`).join(', ');

      const raw = await chatCompletion(
        llmConfig,
        [
          {
            role: 'system',
            content: `你是《${scenario.meta.name}》的世界线规则转译官。
请将玩家输入的任意脑洞假设，精准、诚实地转译为一张引擎可直接执行的 FateCard JSON。
可用 meterId: ${meterList}
可用 factionId: ${factionList}
可用 nodeId: ${nodeList}
可用 relicId: ${relicList}

只输出一个纯 JSON 对象，字段必须严格符合：
{
  "id": "custom_rule_xxx (小写snake_case)",
  "title": "6-16字有力短标题",
  "tag": "2-6字标签如 政策冲击/资本博弈/供给转向",
  "description": "30-80字剧情描述",
  "butterflyPreview": "用大白话清楚列出生效后的具体数值/势力/地图后果，让玩家确认",
  "durationWeeks": 0到12之间的整数(0表示瞬间+永久生效，>0表示持续周数),
  "effects": {
    "meterDelta": { "<meterId>": -40到40 },
    "meterWeeklyDelta": { "<meterId>": -4到4 },
    "factionPowerDelta": { "<factionId>": -30到30 },
    "shadowDeltaAll": -30到30,
    "orderDeltaAll": -30到30,
    "panicDeltaAll": -30到30,
    "targetNodeId": "<可选nodeId>",
    "transferRelicId": "<可选relicId>",
    "transferToFactionId": "<可选factionId>",
    "transferHolderName": "<可选新持有者名>",
    "spawnNews": "30-80字《瘟疫公司》风格的突发新闻快讯"
  }
}`,
          },
          {
            role: 'user',
            content: `玩家想注入的法则：${cleanPrompt}`,
          },
        ],
        { jsonMode: true, temperature: 0.55, maxTokens: 900 }
      );

      const obj = extractJsonObject(raw) as Record<string, unknown>;
      obj.id = `custom_${Date.now().toString(36).slice(-5)}`;
      obj.isCustom = true;
      const parsed = FateCardZ.safeParse(obj);
      if (parsed.success) {
        return { card: sanitizeCardReferences(parsed.data, scenario), source: 'ai' };
      }
    } catch {
      // Fall back smoothly to local rule translator
    }
  }

  return {
    card: buildLocalTranslatedCard(cleanPrompt, scenario),
    source: 'local',
    note: isLLMConfigured(llmConfig)
      ? 'AI 转译超时或格式异常，已由本地规则解析器生成可执行预览'
      : '当前未配置 AI Key，已由本地规则解析器智能转译（配置 AI 后支持更精细的剧情推演）',
  };
}

function sanitizeCardReferences(card: FateCardDef, scenario: WorldScenario): FateCardDef {
  const meterSet = new Set(scenario.meters.map((m) => m.id));
  const factionSet = new Set(scenario.factions.map((f) => f.id));
  const nodeSet = new Set(scenario.nodes.map((n) => n.id));
  const relicSet = new Set(scenario.relics.map((r) => r.id));

  const eff = { ...card.effects };
  if (eff.meterDelta) {
    eff.meterDelta = Object.fromEntries(Object.entries(eff.meterDelta).filter(([k]) => meterSet.has(k)));
  }
  if (eff.meterWeeklyDelta) {
    eff.meterWeeklyDelta = Object.fromEntries(Object.entries(eff.meterWeeklyDelta).filter(([k]) => meterSet.has(k)));
  }
  if (eff.factionPowerDelta) {
    eff.factionPowerDelta = Object.fromEntries(Object.entries(eff.factionPowerDelta).filter(([k]) => factionSet.has(k)));
  }
  if (eff.targetNodeId && !nodeSet.has(eff.targetNodeId)) delete eff.targetNodeId;
  if (eff.transferRelicId && !relicSet.has(eff.transferRelicId)) {
    delete eff.transferRelicId;
    delete eff.transferToFactionId;
  }
  if (eff.transferToFactionId && !factionSet.has(eff.transferToFactionId)) {
    delete eff.transferRelicId;
    delete eff.transferToFactionId;
  }

  return { ...card, effects: eff, isCustom: true };
}

function buildLocalTranslatedCard(prompt: string, scenario: WorldScenario): FateCardDef {
  const lower = prompt.toLowerCase();
  const meterDelta: Record<string, number> = {};
  const meterWeeklyDelta: Record<string, number> = {};
  const factionPowerDelta: Record<string, number> = {};
  let shadowDeltaAll = 0;
  let orderDeltaAll = 0;
  let panicDeltaAll = 0;

  const surfaceFactions = scenario.factions.filter((f) => !f.isHidden);
  const hiddenFactions = scenario.factions.filter((f) => f.isHidden);

  const previews: string[] = [];

  // Keyword-guided semantic mapping across any scenario
  if (/曝光|新闻|媒体|公开|真相|直播|揭露|泄密/.test(lower)) {
    const m0 = scenario.meters[0];
    if (m0) {
      meterDelta[m0.id] = 24;
      previews.push(`${m0.name} +24`);
    }
    panicDeltaAll += 18;
    previews.push('全图恐慌上升');
  }

  if (/结盟|和平|共存|合作|疫苗|治愈|研究|光速|曲率|抑制|解药|保护/.test(lower)) {
    const positiveMeter =
      scenario.meters.find((m) => /疫苗|血清|曲率|威慑/.test(m.name)) ?? scenario.meters[0];
    if (positiveMeter && /疫苗|血清|曲率|威慑/.test(positiveMeter.name)) {
      meterDelta[positiveMeter.id] = 22;
      meterWeeklyDelta[positiveMeter.id] = 1.8;
      previews.push(`${positiveMeter.name} +22 且每周加速`);
    } else if (scenario.meters.length > 0) {
      const threat = scenario.meters[scenario.meters.length - 1];
      meterDelta[threat.id] = -20;
      previews.push(`${threat.name} -20`);
    }
    for (const sf of surfaceFactions) factionPowerDelta[sf.id] = 14;
    for (const hf of hiddenFactions) factionPowerDelta[hf.id] = -10;
    orderDeltaAll += 14;
    shadowDeltaAll -= 10;
    previews.push('稳盘阵营实力显著增强，系统性风险缓释');
  }

  if (/暴走|袭击|病毒|丧尸|毁灭|屠杀|觉醒|水滴|失控|变异|财团|控制|入侵|清洗|做空|禁令|听证|制裁|挤兑|违约/.test(lower)) {
    const threatMeter = scenario.meters[scenario.meters.length - 1] ?? scenario.meters[0];
    if (threatMeter) {
      meterDelta[threatMeter.id] = (meterDelta[threatMeter.id] ?? 0) + 22;
      meterWeeklyDelta[threatMeter.id] = 1.8;
      previews.push(`${threatMeter.name} +22 且持续攀升`);
    }
    for (const hf of hiddenFactions) factionPowerDelta[hf.id] = 15;
    shadowDeltaAll += 16;
    panicDeltaAll += 16;
    orderDeltaAll -= 12;
    previews.push('全局风险热力与市场恐慌急剧扩散');
  }

  // Fallback balanced twist if no specific keywords matched
  if (previews.length === 0) {
    const m = scenario.meters[0];
    if (m) meterDelta[m.id] = 16;
    if (hiddenFactions[0]) factionPowerDelta[hiddenFactions[0].id] = 10;
    if (surfaceFactions[0]) factionPowerDelta[surfaceFactions[0].id] = 10;
    panicDeltaAll = 10;
    previews.push(`${m?.name ?? '核心指标'} +16，各方阵营围绕新变量展开剧烈博弈`);
  }

  // Optional lever transfer if prompt mentions a lever name/code
  let transferRelicId: string | undefined;
  let transferToFactionId: string | undefined;
  let transferHolderName: string | undefined;
  for (const r of scenario.relics) {
    if (lower.includes(r.shortCode.toLowerCase()) || lower.includes(r.name.slice(0, 4).toLowerCase())) {
      transferRelicId = r.id;
      const targetF = /温和|稳盘|联盟|和平|返聘|护盘/.test(lower)
        ? surfaceFactions[surfaceFactions.length - 1] ?? scenario.factions[0]
        : hiddenFactions[0] ?? scenario.factions[0];
      transferToFactionId = targetF.id;
      transferHolderName = `${targetF.shortName}接管方`;
      previews.push(`${r.name} 易主至 ${targetF.shortName}`);
      break;
    }
  }

  const shortTitle = prompt.length > 14 ? `${prompt.slice(0, 13)}…` : prompt;

  return {
    id: `custom_${Date.now().toString(36).slice(-5)}`,
    title: `假设：${shortTitle}`,
    tag: '自定义假设',
    description: prompt,
    butterflyPreview: previews.join('；') + '。',
    durationWeeks: 6,
    isCustom: true,
    effects: {
      meterDelta,
      meterWeeklyDelta: Object.keys(meterWeeklyDelta).length > 0 ? meterWeeklyDelta : undefined,
      factionPowerDelta,
      shadowDeltaAll: shadowDeltaAll || undefined,
      orderDeltaAll: orderDeltaAll || undefined,
      panicDeltaAll: panicDeltaAll || undefined,
      transferRelicId,
      transferToFactionId,
      transferHolderName,
      spawnNews: `反事实假设注入：${prompt}`,
    },
  };
}

/**
 * Generates an entire brand-new WorldScenario v2.0 JSON from any real-world event or topic using AI + Auto-Repair.
 */
export async function generateCustomScenarioWithAI(
  idea: string,
  llmConfig: LLMConfig,
  onProgress?: (msg: string) => void
): Promise<WorldScenario> {
  if (!isLLMConfigured(llmConfig)) {
    throw new Error('请先在右上角「配置 AI」填入任意 OpenAI 兼容 API Key（或本地 Ollama）');
  }

  const systemPrompt = `你是 Tuiyan（推衍）因果推演系统的「世界建模架构师」。
请根据用户提供的现实财经、商业治理、宏观政策、地缘冲突或任意复杂事件，生成一个严格合法的 WorldScenario v2.0 纯 JSON。

【硬性要求】
1. 只输出纯 JSON，schemaVersion 为 "2.0"，所有 id 为小写 snake_case，颜色为 #RRGGBB。
2. visual 必填：{ "terrainPreset": "coastal_metro"|"walled_realm"|"archipelago"|"orbital_sector", "surfaceSwarm": "traffic"|"citizens"|"ships"|"fleets", "shadowSwarm": "prowlers"|"horde"|"probes"|"miasma", "clashFx": "slash_beam"|"bio_bloom"|"orbital_strike", "corruptFx": "window_corrupt"|"ash_burst"|"siren_lockdown"|"tide_surge", "shadowHeatColor": "#RRGGBB" }。
3. nodes 数量 8~12 个（x 在 0.12~0.88，y 在 0.14~0.86，附带 landmark），edges 连通所有节点。
4. factions 3~4 个（至少 1 个 isHidden:false 稳盘/守方阵营，1 个 isHidden:true 施压/挑战阵营）。
5. relics 2~3 个（代表决定局势拐点的核心筹码或关键战略杠杆，shortCode 2~4字）。
6. meters 3~4 个（附带 icon，initial 0..100，perWeekExpr 仅可用内置变量 day, week, avg_order, avg_shadow, avg_panic, active_rules, relic_transfers, power_<factionId>, nodes_<factionId>, relics_<factionId> 及所有 meter id，函数仅用 clamp, min, max）。
7. fateDeck 至少 4 张贴合题材的典型冲击事件卡（反事实预置冲击）。
8. endings 3~4 条互斥终局（conditionExpr 确保能在 60~160 天内自然分叉触发）。
9. meta.hookHeadline 为一句 30 字以内的新闻头版悬念标题；meta.introRevealLines 为 3 句精炼背景摘要。`;

  const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: `请为以下事件构筑完整的 WorldScenario v2.0 模型 JSON（简体中文）：\n${idea}` },
  ];

  onProgress?.('AI 正在拆解利益阵营、传导节点、核心筹码与因果方程...');
  let raw = await chatCompletion(llmConfig, messages, { jsonMode: true, temperature: 0.7, maxTokens: 4000 });

  for (let attempt = 0; attempt <= 2; attempt++) {
    onProgress?.(attempt === 0 ? '正在校验世界线结构与公式...' : `正在自动修复校验误差 (${attempt}/2)...`);
    try {
      const obj = extractJsonObject(raw);
      const res = validateScenario(obj);
      if (res.ok) return res.data.scenario;
      const errList = res.issues.slice(0, 8).map((i) => `- [${i.path}] ${i.message}`).join('\n');
      if (attempt === 2) throw new Error(`校验未通过：\n${errList}`);
      messages.push({ role: 'assistant', content: raw });
      messages.push({ role: 'user', content: `请仅修复以下错误并重新输出完整纯 JSON：\n${errList}` });
      raw = await chatCompletion(llmConfig, messages, { jsonMode: true, temperature: 0.3, maxTokens: 4000 });
    } catch (err) {
      if (attempt === 2) throw err;
      messages.push({ role: 'assistant', content: raw });
      messages.push({ role: 'user', content: `JSON 解析失败（${err instanceof Error ? err.message : String(err)}），请重新输出严格合法的纯 JSON。` });
      raw = await chatCompletion(llmConfig, messages, { jsonMode: true, temperature: 0.3, maxTokens: 4000 });
    }
  }

  throw new Error('生成世界失败');
}

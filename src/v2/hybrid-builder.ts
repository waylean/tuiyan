import { chatCompletion, isLLMConfigured, type LLMConfig } from '../ai/llm-client';
import { buildDomainDeclarativeLedger, getDomainNodeKindLabels } from './domain-ledger';
import {
  runScenarioQualityGate,
  type ScenarioQualityGateOptions,
  type ScenarioQualityGateResult,
} from './quality-gate';
import { detectTopicDomain, type ResearchEvidenceItem, type TopicDomain } from './research-pipeline';
import type {
  FateCardDef,
  RelationKind,
  StakeholderRelationDef,
  TimelineEvent,
  WorldLineSnapshot,
  WorldScenario,
} from './types';

function parseJsonObject(raw: string): Record<string, unknown> {
  const cleaned = raw.trim().replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/\s*```$/i, '');
  const first = cleaned.indexOf('{');
  const last = cleaned.lastIndexOf('}');
  if (first >= 0 && last > first) {
    return JSON.parse(cleaned.slice(first, last + 1)) as Record<string, unknown>;
  }
  return JSON.parse(cleaned) as Record<string, unknown>;
}

// --- 1. Hybrid Dynamic Multi-Stakeholder Decision Council ---

export interface ActorMoveItem {
  actorName: string;
  factionId: string;
  factionColor: string;
  stance: string;
  action: string;
}

export interface HybridDecisionProposal {
  source: 'ai' | 'local';
  roundTitle: string;
  missingInfoInsight: string;
  actorMoves: ActorMoveItem[];
  recommendedCard: FateCardDef;
}

function buildLocalStrategicCouncil(snapshot: WorldLineSnapshot): HybridDecisionProposal {
  const sortedFactions = [...snapshot.factions].sort((a, b) => b.power - a.power);
  const leader = sortedFactions[0];
  const underdog = sortedFactions[sortedFactions.length - 1];
  const highestMeter = [...snapshot.meters].sort((a, b) => b.value - a.value)[0];
  const unflippedRel = snapshot.relationships.find((r) => !r.flipped);

  const actorMoves: ActorMoveItem[] = snapshot.factions.map((f) => {
    const isStrong = f.id === leader?.id;
    const isWeak = f.id === underdog?.id;
    const myRelics = snapshot.relics.filter((r) => r.holderFactionId === f.id);
    const leverNote = myRelics.length > 0 ? `依托[${myRelics[0].shortCode}]` : '调动外围资源';

    if (isStrong) {
      return {
        actorName: f.name,
        factionId: f.id,
        factionColor: f.color,
        stance: '趁势巩固优势',
        action: `${leverNote}锁定主导节点，试图加速把「${highestMeter?.name ?? '核心指标'}」推过临界线。`,
      };
    }
    if (isWeak) {
      return {
        actorName: f.name,
        factionId: f.id,
        factionColor: f.color,
        stance: '背水反制破局',
        action: `面临边缘化压力，准备联合摇摆方发起反击，阻断对手形成单边垄断。`,
      };
    }
    return {
      actorName: f.name,
      factionId: f.id,
      factionColor: f.color,
      stance: f.isHidden ? '放大波动施压' : '稳盘对冲风险',
      action: f.isHidden
        ? `紧盯高敏感节点的次生矛盾，伺机放大预期差并施压关键决策方。`
        : `在稳定核心基本盘与回应外部冲击之间寻找折中方案，防止体系失速。`,
    };
  });

  const meterDelta: Record<string, number> = {};
  const factionPowerDelta: Record<string, number> = {};

  const secondMeter = [...snapshot.meters].sort((a, b) => b.value - a.value)[1] ?? highestMeter;
  if (highestMeter && secondMeter && highestMeter.id !== secondMeter.id) {
    meterDelta[highestMeter.id] = -6;
    meterDelta[secondMeter.id] = 14;
  } else if (highestMeter) {
    meterDelta[highestMeter.id] = 10;
  }

  if (underdog) factionPowerDelta[underdog.id] = 10;
  if (leader) factionPowerDelta[leader.id] = -5;

  const missingInfoInsight = unflippedRel
    ? `当前未暴露的隐性变量集中在「${unflippedRel.fromActor} → ${unflippedRel.toActor}」（当前：${unflippedRel.currentLabel}），一旦触发「${unflippedRel.flippedLabel ?? '立场反转'}」，原主导方优势可能被瞬间改写。`
    : `全部显性利益链已摊牌，决定胜负的隐性变量转向弱势方（${underdog?.shortName ?? '挑战方'}）能否在收束前制造超预期外部催化。`;

  const recommendedCard: FateCardDef = {
    id: `council_${snapshot.day}_${Date.now().toString(36).slice(-4)}`,
    title: `多方博弈拐点 · ${underdog?.shortName ?? '弱势方'}反制催化`,
    tag: '动态推理',
    description: missingInfoInsight,
    butterflyPreview: `${secondMeter?.name ?? '次级指标'} +14%，${highestMeter?.name ?? '领跑指标'} -6%，${underdog?.shortName ?? '弱势方'}实力 +10。`,
    durationWeeks: 3,
    isCustom: true,
    effects: {
      meterDelta,
      factionPowerDelta,
      spawnNews: `多方动态博弈推演（Day ${snapshot.day}）：${missingInfoInsight}`,
    },
  };

  return {
    source: 'local',
    roundTitle: `博弈推演局 · ${snapshot.dateLabel}（Day ${snapshot.day}）`,
    missingInfoInsight,
    actorMoves,
    recommendedCard,
  };
}

export async function runHybridDecisionRound(
  snapshot: WorldLineSnapshot,
  recentEvents: TimelineEvent[],
  scenario: WorldScenario,
  llmConfig: LLMConfig
): Promise<HybridDecisionProposal> {
  const localFallback = buildLocalStrategicCouncil(snapshot);
  if (!isLLMConfigured(llmConfig)) {
    return localFallback;
  }

  const meterSummary = snapshot.meters.map((m) => `${m.id}(${m.name})=${Math.round(m.value)}%`).join(', ');
  const factionSummary = snapshot.factions.map((f) => `${f.id}(${f.name}, 实力=${Math.round(f.power)})`).join('; ');
  const relSummary = snapshot.relationships
    .map((r) => `${r.fromActor}→${r.toActor}[${r.currentLabel}${r.flipped ? ',已倒戈' : ',未倒戈'}]`)
    .join('; ');
  const eventSummary = recentEvents
    .slice(-5)
    .map((e) => `[Day ${e.day}] ${e.title}：${e.summary}`)
    .join('\n');

  const systemPrompt = `你是 Tuiyan（推衍）多方因果推演系统的「动态博弈裁决官」。
请结合当前推演日期、各阵营实力、隐性人物关系和近期事件，模拟每个关键利益方在当下最理性的下一步博弈动作，并指出一个可能被忽略的“动态补充信息/隐性拐点”。
严格只输出纯 JSON：
{
  "roundTitle": "12字内标题",
  "missingInfoInsight": "50~90字，指出一个当前最值得补充的隐性信息或二阶传导风险",
  "actorMoves": [
    { "factionId": "合法factionId", "stance": "4-6字立场", "action": "20-45字具体博弈行动" }
  ],
  "cardTitle": "14字内拐点事件标题",
  "butterflyPreview": "30-60字人话影响摘要",
  "meterDelta": { "合法meterId": -25到25整数 },
  "factionPowerDelta": { "合法factionId": -18到18整数 }
}`;

  try {
    const raw = await chatCompletion(
      llmConfig,
      [
        { role: 'system', content: systemPrompt },
        {
          role: 'user',
          content: `事件：${scenario.meta.name}\n当前日期：${snapshot.dateLabel}（Day ${snapshot.day}）\n核心指标：${meterSummary}\n各阵营：${factionSummary}\n关系网：${relSummary || '无'}\n近期事件：\n${eventSummary}`,
        },
      ],
      { jsonMode: true, temperature: 0.6, maxTokens: 900 }
    );

    const parsed = parseJsonObject(raw);
    const validMeterIds = new Set(scenario.meters.map((m) => m.id));
    const validFactionIds = new Set(scenario.factions.map((f) => f.id));
    const facMap = new Map(scenario.factions.map((f) => [f.id, f]));

    const meterDelta: Record<string, number> = {};
    if (parsed.meterDelta && typeof parsed.meterDelta === 'object') {
      for (const [k, v] of Object.entries(parsed.meterDelta as Record<string, unknown>)) {
        if (validMeterIds.has(k) && typeof v === 'number' && Number.isFinite(v)) {
          meterDelta[k] = Math.max(-30, Math.min(30, Math.round(v)));
        }
      }
    }

    const factionPowerDelta: Record<string, number> = {};
    if (parsed.factionPowerDelta && typeof parsed.factionPowerDelta === 'object') {
      for (const [k, v] of Object.entries(parsed.factionPowerDelta as Record<string, unknown>)) {
        if (validFactionIds.has(k) && typeof v === 'number' && Number.isFinite(v)) {
          factionPowerDelta[k] = Math.max(-20, Math.min(20, Math.round(v)));
        }
      }
    }

    const rawMoves = Array.isArray(parsed.actorMoves) ? parsed.actorMoves : [];
    const actorMoves: ActorMoveItem[] = rawMoves
      .map((item) => {
        const obj = item as Record<string, unknown>;
        const fid = String(obj.factionId ?? '');
        const fac = facMap.get(fid);
        if (!fac) return null;
        return {
          actorName: fac.name,
          factionId: fac.id,
          factionColor: fac.color,
          stance: String(obj.stance ?? '动态博弈').slice(0, 12),
          action: String(obj.action ?? '').slice(0, 90),
        };
      })
      .filter((x): x is ActorMoveItem => Boolean(x && x.action));

    const insight = String(parsed.missingInfoInsight ?? localFallback.missingInfoInsight).slice(0, 140);
    const cardTitle = String(parsed.cardTitle ?? 'AI 博弈拐点推演').slice(0, 28);
    const preview = String(parsed.butterflyPreview ?? localFallback.recommendedCard.butterflyPreview).slice(0, 120);

    return {
      source: 'ai',
      roundTitle: String(parsed.roundTitle ?? localFallback.roundTitle).slice(0, 28),
      missingInfoInsight: insight,
      actorMoves: actorMoves.length > 0 ? actorMoves : localFallback.actorMoves,
      recommendedCard: {
        id: `ai_council_${snapshot.day}_${Date.now().toString(36).slice(-4)}`,
        title: cardTitle,
        tag: 'AI 博弈推演',
        description: insight,
        butterflyPreview: preview,
        durationWeeks: 3,
        isCustom: true,
        effects: {
          meterDelta: Object.keys(meterDelta).length > 0 ? meterDelta : localFallback.recommendedCard.effects.meterDelta,
          factionPowerDelta:
            Object.keys(factionPowerDelta).length > 0
              ? factionPowerDelta
              : localFallback.recommendedCard.effects.factionPowerDelta,
          spawnNews: `AI 多方博弈裁决：${insight}`,
        },
      },
    };
  } catch {
    return localFallback;
  }
}

// --- 2. General Short-Prompt -> Auto-Inferred Editable Sliders + Relationship Blueprint -> Quality-Gated Sandbox ---

export interface BlueprintParam {
  id: string;
  label: string;
  unit: string;
  value: number;
  min: number;
  max: number;
  step: number;
  /** Direction of impact on primary survival/positive outcome: +1 helps stabilize, -1 increases risk */
  direction: 1 | -1;
  inferredFromPrompt?: boolean;
  hint: string;
}

export interface BlueprintFaction {
  id: string;
  name: string;
  shortName: string;
  role: string;
  isChallenger: boolean;
}

export interface BlueprintRelation {
  id: string;
  fromActor: string;
  toActor: string;
  kind: RelationKind;
  label: string;
  flippedLabel: string;
  flipHint: string;
}

export interface BlueprintLever {
  shortCode: string;
  name: string;
  holderName: string;
  description: string;
}

export interface BlueprintOutcome {
  badge: string;
  title: string;
  epilogue: string;
  tone: 'utopia' | 'cataclysm' | 'twist' | 'dystopia';
}

export interface StakeholderBlueprint {
  domain?: TopicDomain;
  /** 'specialized' when matched to a dedicated domain model or LLM; 'general_fallback' when using the generic offline template */
  coverageLevel?: 'specialized' | 'general_fallback';
  title: string;
  hookHeadline: string;
  subtitle: string;
  userQuestion: string;
  tippingSummary: string;
  keyParams: BlueprintParam[];
  quickFacts: Array<{ tag: string; title: string; detail: string; highlight?: boolean }>;
  factions: BlueprintFaction[];
  relationships: BlueprintRelation[];
  levers: BlueprintLever[];
  outcomes: BlueprintOutcome[];
  evidenceItems?: ResearchEvidenceItem[];
  extractedEntities?: string[];
  source: 'ai' | 'local';
}

/**
 * Parses concrete numbers (prices, cash in 万元, durations) directly from a short user sentence.
 */
function parseNumbersFromShortPrompt(text: string) {
  const prices = [...text.matchAll(/(\d+(?:\.\d+)?)\s*(?:元|块)/g)].map((m) => Number(m[1])).filter(Number.isFinite);
  const wanMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:万元|万)/);
  const monthsMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:个月|月)/);
  const hoursMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:小时|h)/i);

  return {
    prices,
    cashWan: wanMatch ? Number(wanMatch[1]) : null,
    months: monthsMatch ? Number(monthsMatch[1]) : null,
    hours: hoursMatch ? Number(hoursMatch[1]) : null,
  };
}

function buildLocalBlueprintFromNews(newsText: string, userQuestion: string): StakeholderBlueprint {
  const cleanNews = newsText.trim();
  const cleanQ = userQuestion.trim() || cleanNews.slice(0, 44);
  const parsed = parseNumbersFromShortPrompt(cleanNews + ' ' + cleanQ);
  const detectedDomain = detectTopicDomain(cleanNews + ' ' + cleanQ);

  const isExecutiveCrisis =
    /黄仁勋|英伟达|nvidia|jensen|奥特曼|openai|altman|ceo|创始人|董事会|返聘|高管|管理层/i.test(
      cleanNews + cleanQ
    );
  const isPriceWar = /价格战|降价|打折|补贴|奶茶|咖啡|餐饮|开店|小店|门店|客流|房租|同行/.test(cleanNews + cleanQ);
  const isPRCrisis = /公关|翻车|热搜|道歉|律师函|退货|差评|博主|网红|口碑|舆情|塌房/.test(cleanNews + cleanQ);
  const isCareer = /裸辞|创业|跳槽|转行|裁员|降薪|独立开发|接单/.test(cleanNews + cleanQ);
  const isTariff = /关税|贸易战|出口限制|晶圆|半导体出口/.test(cleanNews + cleanQ);

  const firstClause = cleanNews.split(/[。！？，,\n]/).filter(Boolean)[0]?.slice(0, 22) ?? '突发事件推演';

  // -2. Geopolitics / Military & Diplomatic Conflict Archetype
  if (detectedDomain === 'geopolitics') {
    const isMiddleEast = /伊朗|以色列|中东|加沙|红海|黎巴嫩/.test(cleanNews + cleanQ);
    const isRusUkr = /俄乌|俄罗斯|乌克兰|普京|泽连斯基/.test(cleanNews + cleanQ);
    const regionTitle = isMiddleEast ? '中东局势（以伊博弈）' : isRusUkr ? '俄乌冲突格局' : firstClause.slice(0, 14);

    return {
      title: `${regionTitle} · 地缘外交推演`,
      hookHeadline: cleanQ.length <= 44 ? cleanQ : `${regionTitle}持续升级：走向全面冲突还是停火谈判？`,
      subtitle: `自动识别为【地缘外交】题材：围绕核心当事方、外交斡旋大国、强硬对抗势力与全球外溢风险构建四方因果模型。`,
      userQuestion: cleanQ,
      tippingSummary: `地缘临界红线：当「直接误判/红线打击烈度」突破各方国内承受上限且外交沟通渠道断联，冲突将快速螺旋升级；反之大国强力斡旋叠加油价/经济反噬将倒逼阶段性停火。`,
      keyParams: [
        { id: 'escalation_level', label: '当前军事/对抗升级烈度', unit: '分', value: 64, min: 15, max: 95, step: 5, direction: -1, inferredFromPrompt: false, hint: '对抗越逼近核心红线，发生意外误判与连锁报复的风险越高' },
        { id: 'diplomatic_channel', label: '大国斡旋与秘密外交有效度', unit: '分', value: 54, min: 10, max: 95, step: 5, direction: 1, inferredFromPrompt: false, hint: '第三方调解能力越强，越容易搭建台阶促成停火协议' },
        { id: 'domestic_hawk_pressure', label: '当事各方内部强硬派压力', unit: '分', value: 62, min: 15, max: 95, step: 5, direction: -1, inferredFromPrompt: false, hint: '国内民族情绪与强硬派施压越大，领导层让步空间越窄' },
        { id: 'global_spillover', label: '能源航道与全球经济承受底线', unit: '分', value: 58, min: 15, max: 95, step: 5, direction: 1, inferredFromPrompt: false, hint: '外溢痛感越大，国际社会与大国介入降温的紧迫性越高' },
      ],
      quickFacts: [
        { tag: '地缘导火索', title: `${regionTitle}升温`, detail: cleanNews.slice(0, 42) },
        { tag: '关键变量', title: '军事威慑 vs 外交台阶', detail: '直接打击红线、盟友介入深度与能源航道安全决定局势拐点' },
        { tag: '核心悬念', title: '升级外溢还是停火降温？', detail: cleanQ.slice(0, 42), highlight: true },
      ],
      factions: [
        { id: 'geo_core', name: '当事核心方与安全决策层', shortName: '核心决策方', role: '在维护威慑可信度与避免失控全面战争之间反复权衡底线。', isChallenger: false },
        { id: 'geo_mediators', name: '大国斡旋方与国际外交同盟', shortName: '外交斡旋方', role: '通过外交穿梭、安全承诺与经济杠杆试图给局势降温并促成停火。', isChallenger: false },
        { id: 'geo_hawks', name: '强硬对手阵营与代理武装力量', shortName: '强硬对抗方', role: '持续以非对称打击或强硬反制试探对方红线，倒逼局势升级。', isChallenger: true },
        { id: 'geo_spillover', name: '能源航运通道与国际舆论外溢', shortName: '全球外溢方', role: '油价飙升、航道受阻与人道危机形成全球反噬压强，倒逼各方表态。', isChallenger: true },
      ],
      relationships: [
        { id: 'rel_1', fromActor: '大国斡旋与盟友', toActor: '核心决策方', kind: 'leverage', label: '安全承诺与约束', flippedLabel: '施压迫使其停火', flipHint: '外溢风险逼近阈值时，盟友将通过军援/外交施压叫停升级' },
        { id: 'rel_2', fromActor: '代理武装与强硬派', toActor: '强硬对抗方', kind: 'dependent', label: '协同威慑配合', flippedLabel: '失控越界引发大战', flipHint: '前线误判或突破红线打击会瞬间击穿原有默契' },
        { id: 'rel_3', fromActor: '能源航道与全球市场', toActor: '外交斡旋方', kind: 'leverage', label: '外溢成本施压', flippedLabel: '紧急联手护航调停', flipHint: '关键航道受阻引发通胀飙升时，各国加速推动停火协议' },
        { id: 'rel_4', fromActor: '国内民意与强硬派', toActor: '核心决策方', kind: 'swing', label: '要求强硬回应', flippedLabel: '厌战转向支持妥协', flipHint: '冲突长期消耗经济与民生后，国内共识会转向接受阶段性停火' },
      ],
      levers: [
        { shortCode: '斡旋', name: '多边外交密谈与停火草案', holderName: '外交斡旋方', description: '提供体面台阶、切断报复循环的核心外交筹码。' },
        { shortCode: '威慑', name: '战略兵力部署与防空红线', holderName: '核心决策方', description: '维持军事威慑力、防止对手误判升级的关键实力筹码。' },
        { shortCode: '航道', name: '关键海峡通道与能源外溢压力', holderName: '强硬对抗方', description: '能够把局部冲突迅速放大为全球危机的非对称杠杆。' },
      ],
      outcomes: [
        { badge: '停火降温线', title: '大国强力斡旋 · 达成阶段性停火协议', tone: 'utopia', epilogue: '在多边密谈与经济外溢倒逼下，各方在触及全面开战红线前找到体面台阶，签署临时停火框架。' },
        { badge: '全面升级线', title: '红线遭突破 · 爆发直接全面冲突与外溢', tone: 'cataclysm', epilogue: '一次关键误判或报复失控彻底切断外交管道，冲突外溢至能源通道与周边国家，震荡全球格局。' },
        { badge: '长期消耗线', title: '边打边谈 · 陷入长期低烈度代理人消耗战', tone: 'dystopia', epilogue: '各方既不愿全面开战也不肯做出实质让步，冲突固化为周期性摩擦与长期安全对峙。' },
        { badge: '安全重构线', title: '危机催生新框架 · 区域安全版图重新洗牌', tone: 'twist', epilogue: '剧烈对抗迫使地区主要国家重新站队并签署新的多边安全互保协议，旧有平衡被彻底改写。' },
      ],
      source: 'local',
    };
  }

  // -1. Domestic Politics / Elections / Impeachment / Constitutional Crisis Archetype
  if (detectedDomain === 'politics') {
    const isKorea = /韩国|尹锡悦|李在明|戒严|首尔/.test(cleanNews + cleanQ);
    const isUS = /美国|特朗普|拜登|白宫|国会山|共和党|民主党/.test(cleanNews + cleanQ);
    const topicTitle = isKorea ? '韩国政局与弹劾风波' : isUS ? '美国政局与两党博弈' : firstClause.slice(0, 14);

    return {
      title: `${topicTitle} · 政治治理推演`,
      hookHeadline: cleanQ.length <= 44 ? cleanQ : `${topicTitle}发酵：执政方稳住过关，还是触发弹劾/权力更迭？`,
      subtitle: `自动识别为【政治治理】题材：围绕执政核心、议会与司法建制派、在野反对阵营及街头民意舆论构建四方博弈模型。`,
      userQuestion: cleanQ,
      tippingSummary: `宪政临界红线：决定胜负的核心并非表态声量，而是「执政联盟内部倒戈票数 + 议会/司法中立建制派的最终立场」——一旦街头抗议与建制派倒戈叠加越过法定门槛，执政方将迅速失守。`,
      keyParams: [
        { id: 'coalition_unity', label: '执政阵营内部凝聚稳固度', unit: '%', value: 50, min: 10, max: 95, step: 5, direction: 1, inferredFromPrompt: false, hint: '执政党内部越团结，反对派凑齐弹劾或否决法定票数的难度越大' },
        { id: 'institutional_threshold', label: '议会/司法中立建制派倾向', unit: '分', value: 52, min: 10, max: 95, step: 5, direction: 1, inferredFromPrompt: false, hint: '宪法法院、中立议员与军政文官体系的立场往往一锤定音' },
        { id: 'public_protest_heat', label: '街头抗议与民意施压烈度', unit: '分', value: 66, min: 15, max: 95, step: 5, direction: -1, inferredFromPrompt: false, hint: '民众动员规模与媒体负面聚焦越高，中间议员承受的选区倒戈压力越大' },
        { id: 'external_ally_concern', label: '国际盟友与市场动荡关切度', unit: '分', value: 55, min: 15, max: 95, step: 5, direction: -1, inferredFromPrompt: false, hint: '政局动荡引发汇率或外交关系承压时，各方更迫切要求尽快出清结局' },
      ],
      quickFacts: [
        { tag: '政局风波', title: `${topicTitle}引爆`, detail: cleanNews.slice(0, 42) },
        { tag: '宪政胜负手', title: '法定票数与建制派倒戈', detail: '议会关键少数票、司法裁决与街头民意共振决定最终走向' },
        { tag: '核心悬念', title: '更迭下台还是妥协稳盘？', detail: cleanQ.slice(0, 42), highlight: true },
      ],
      factions: [
        { id: 'ruling_camp', name: '执政阵营与行政核心层', shortName: '执政核心方', role: '掌握行政机器与基本盘选民，试图稳住党内票仓并化解宪政危机。', isChallenger: false },
        { id: 'institutions', name: '议会摇摆议员与司法/宪法机构', shortName: '议会/司法派', role: '手握最终法定裁决与关键少数票，以程序合法性与国家稳定为首要考量。', isChallenger: false },
        { id: 'opposition_camp', name: '在野反对阵营与弹劾推动派', shortName: '在野反对派', role: '联合发起弹劾案、议会质询与舆论总攻，力争策反执政党倒戈票。', isChallenger: true },
        { id: 'civic_public', name: '街头民意舆论与国际盟友观察方', shortName: '民意与盟友', role: '通过大规模集会、民调波动与国际外交表态持续放大政治问责压力。', isChallenger: true },
      ],
      relationships: [
        { id: 'rel_1', fromActor: '执政党内摇摆议员', toActor: '执政核心方', kind: 'swing', label: '党纪绑定观望', flippedLabel: '关键少数集体倒戈', flipHint: '当民调暴跌与抗议升级突破选区容忍线，摇摆议员会为自保倒戈' },
        { id: 'rel_2', fromActor: '司法与宪法裁决机构', toActor: '在野反对派', kind: 'leverage', label: '严格审查程序证据', flippedLabel: '裁定违宪/弹劾成立', flipHint: '若程序违宪或硬证据坐实，司法机构将一锤定音改写政局' },
        { id: 'rel_3', fromActor: '街头民意与主流媒体', toActor: '议会/司法派', kind: 'leverage', label: '持续舆论问责', flippedLabel: '压倒性民意倒逼表态', flipHint: '大规模持续集会大幅提高拖延或护短的政治代价' },
        { id: 'rel_4', fromActor: '国际盟友与金融市场', toActor: '执政核心方', kind: 'dependent', label: '关注政策连续性', flippedLabel: '施压要求有序过渡', flipHint: '政局失稳影响外交与汇率时，外部压力会加速各方达成过渡方案' },
      ],
      levers: [
        { shortCode: '票数', name: '议会关键少数与法定倒戈票', holderName: '议会/司法派', description: '决定弹劾案、信任投票或关键法案能否跨过宪政门槛的核心筹码。' },
        { shortCode: '行政', name: '执政联盟动员与政策妥协权', holderName: '执政核心方', description: '通过改组内阁、让渡部分权力换取党内团结与局势降温的杠杆。' },
        { shortCode: '民意', name: '街头抗议声浪与司法调查进展', holderName: '在野反对派', description: '持续压缩执政方回旋余地、策动建制派转向的外部压力源。' },
      ],
      outcomes: [
        { badge: '弹劾更迭线', title: '建制派倒戈 · 弹劾通过触发权力更迭', tone: 'cataclysm', epilogue: '在街头民意、在野党联合施压与执政党关键少数倒戈叠加下，弹劾或下台程序落地，进入提前选举周期。' },
        { badge: '妥协过渡线', title: '跨党派协商 · 改组内阁实现有序过渡', tone: 'twist', epilogue: '为避免政局彻底失控，朝野与建制派达成折中协议，通过改组内阁或有序移交权力稳住大局。' },
        { badge: '险守过关线', title: '执政联盟守住底线 · 弹劾受阻勉强稳盘', tone: 'utopia', epilogue: '执政阵营在关键表决中稳住党内票仓并做出部分政策让步，反对派未能跨过法定门槛，局势暂告缓和。' },
        { badge: '长期撕裂线', title: '司法拉锯僵持 · 政局陷入长期对立空转', tone: 'dystopia', epilogue: '各方在议会与司法程序上陷入漫长攻防，行政效率停摆，社会对立与不确定性持续发酵。' },
      ],
      source: 'local',
    };
  }

  // -0.5. Media / Movie Box Office / Hit Product Launch Archetype (e.g. 复联5票房, 春节档电影, 现象级游戏发售)
  if (detectedDomain === 'media_launch') {
    const isAvengers5 = /复联5|复仇者联盟5|avengers\s*(?:5|doomsday)|末日崛起/i.test(cleanNews + cleanQ);
    const isGame = /游戏|黑神话|gta|switch|主机|玩家/i.test(cleanNews + cleanQ);
    const subjectName = isAvengers5
      ? '《复仇者联盟5》'
      : cleanNews
          .replace(/的?(?:票房|销量|口碑|表现)?(?:会如何|怎么样|如何|能破多少|能卖多少|会怎样|好不好|吗|呢|？|\?)+$/g, '')
          .replace(/^请问|^我想问|^预测|^推演/g, '')
          .trim()
          .slice(0, 14) || '重磅新作';

    if (isGame) {
      return {
        domain: 'media_launch',
        title: `${subjectName} · 发售销量与口碑推演`,
        hookHeadline: `${subjectName}发售在即：是口碑封神引爆破圈长卖，还是优化翻车高开低走？`,
        subtitle: `自动识别为【文娱/产品发售】题材：围绕开发商与核心粉丝、平台推荐宣发、首周玩家评价与竞品定价构建四方模型。`,
        userQuestion: cleanQ,
        tippingSummary: `销量临界红线：首周预购靠 IP 与情怀，决定总销量上限的是「Steam/全网首周好评率」——好评率稳在 85%+ 就能靠直播与口碑破圈长卖；跌破 65% 会触发大规模退款与口碑雪崩。`,
        keyParams: [
          { id: 'preorder_heat', label: '首周预购与核心粉丝热度', unit: '分', value: 72, min: 20, max: 95, step: 5, direction: 1, inferredFromPrompt: false, hint: '决定首周开画基数与社媒破圈起点' },
          { id: 'launch_review', label: '首周玩家好评率预期', unit: '%', value: 78, min: 35, max: 96, step: 3, direction: 1, inferredFromPrompt: false, hint: '过 85% 引爆路人自来水，低于 65% 引发退款潮' },
          { id: 'streamer_boost', label: '主播直播与社媒二创推流', unit: '分', value: 65, min: 15, max: 95, step: 5, direction: 1, inferredFromPrompt: false, hint: '头部主播集体游玩能把销量天花板拉高 2~3 倍' },
          { id: 'bug_price_risk', label: '优化翻车/定价争议与竞品分流', unit: '分', value: 52, min: 15, max: 95, step: 5, direction: -1, inferredFromPrompt: false, hint: '首发掉帧、闪退或定价过高会瞬间引爆差评反噬' },
        ],
        quickFacts: [
          { tag: '重磅发售', title: `${subjectName}上线`, detail: cleanNews.slice(0, 42) },
          { tag: '破圈红线', title: '好评率 85% vs 65% 分水岭', detail: '首周口碑与主播带货决定长尾销量曲线' },
          { tag: '核心悬念', title: '现象级爆卖还是高开低走？', detail: cleanQ.slice(0, 42), highlight: true },
        ],
        factions: [
          { id: 'ip_fans', name: '开发商与核心IP死忠粉', shortName: 'IP粉丝盘', role: '贡献首周预购基本盘与情怀热度，为作品打下高起点。', isChallenger: false },
          { id: 'platform_streamers', name: '分发平台与头部游戏主播圈', shortName: '平台与主播', role: '掌握首页推荐位与全网直播流量，决定能否迅速破圈。', isChallenger: false },
          { id: 'casual_players', name: '首周路人玩家与评测口碑潮', shortName: '玩家口碑潮', role: '对优化品质、玩法创新与定价极度敏感，直接左右次周销量曲线。', isChallenger: true },
          { id: 'rival_fatigue', name: '同档竞品大作与负面节奏带偏', shortName: '竞品与节奏', role: '分流玩家预算并在出现优化/剧情槽点时迅速放大差评。', isChallenger: true },
        ],
        relationships: [
          { id: 'rel_1', fromActor: '首周玩家口碑', toActor: '平台与主播', kind: 'leverage', label: '决定直播热度', flippedLabel: '集体差评劝退停播', flipHint: '首发优化翻车或玩法落空会导致口碑断崖下滑' },
          { id: 'rel_2', fromActor: '头部主播与二创', toActor: 'IP粉丝盘', kind: 'ally', label: '破圈引流加持', flippedLabel: '带节奏放大争议', flipHint: '一旦出现严重槽点，主播切片会反向放大负面声量' },
          { id: 'rel_3', fromActor: '定价与优化争议', toActor: '玩家口碑潮', kind: 'rival', label: '抬高差评阈值', flippedLabel: '触发大规模退款潮', flipHint: '差评率突破红线后直接锁死后续路人转化' },
          { id: 'rel_4', fromActor: '同档期竞品大作', toActor: '平台与主播', kind: 'swing', label: '争夺玩家预算', flippedLabel: '吸走次周核心流量', flipHint: '若次周留存走弱，平台曝光与主播档期会迅速切向竞品' },
        ],
        levers: [
          { shortCode: '口碑', name: '首周硬核品质与好评率', holderName: 'IP粉丝盘', description: '决定是否能从核心圈层破圈卖给泛路人玩家的核心胜负手。' },
          { shortCode: '流量', name: '全网头部主播直播与热搜池', holderName: '平台与主播', description: '决定首周破圈速度与次周长尾留存的传播放大器。' },
          { shortCode: '槽点', name: '优化Bug、高定价与竞品分流', holderName: '玩家口碑潮', description: '随时可能把高期待反转成差评轰炸的隐性雷区。' },
        ],
        outcomes: [
          { badge: '现象级大爆线', title: '口碑破圈封神 · 销量长尾登顶年度爆款', tone: 'utopia', epilogue: '过硬品质叠加全网主播自来水，彻底打破圈层壁垒，长尾销量远超市场预期。' },
          { badge: '高开低走线', title: '首周预购透支 · 口碑翻车次周销量跳水', tone: 'cataclysm', epilogue: '首发优化或内容不及预期引发差评潮，次周断崖下跌，高开低走。' },
          { badge: '粉丝保底线', title: '核心盘稳住基本面 · 销量及格但难破圈', tone: 'dystopia', epilogue: '老粉情怀撑起首周基本盘，但路人转化偏弱，最终中规中矩收官。' },
          { badge: '长线逆袭线', title: '首波争议不断 · 靠更新修复实现口碑回暖', tone: 'twist', epilogue: '初期因争议波动较大，但官方迅速补丁修复加降价促销，中后期逐步拉回口碑。' },
        ],
        source: 'local',
      };
    }

    return {
      domain: 'media_launch',
      title: `${subjectName} · 票房与口碑推演`,
      hookHeadline: `${subjectName}票房走向：靠情怀与口碑破圈大卖，还是天价票+审美疲劳高开低走？`,
      subtitle: `自动识别为【电影票房与口碑】题材：围绕核心IP粉丝预售、院线IMAX排片、首映路人口碑与高票价/竞品分流构建四方因果模型。`,
      userQuestion: cleanQ,
      tippingSummary: `票房生死临界线：情怀与宣发只决定首周开画（预售热潮），真正决定总票房能否爆卖的是「首映口碑 × 次周跌幅」——口碑稳住 7.5+ 就能吸引路人破圈长尾大卖；一旦口碑跌破 6.2 或天价票引发反噬，次周排片会被院线迅速砍半！`,
      keyParams: [
        { id: 'presale_ip_heat', label: '核心IP情怀与首周预售热度', unit: '分', value: 76, min: 20, max: 98, step: 2, direction: 1, inferredFromPrompt: false, hint: '决定首周末开画体量与粉丝抢票基数' },
        { id: 'opening_score', label: '首映口碑预期（豆瓣/影评映射）', unit: '分', value: 7.0, min: 4.5, max: 9.0, step: 0.2, direction: 1, inferredFromPrompt: false, hint: '≥7.5 引爆路人破圈长尾大卖；≤6.2 次周跌幅常超 65%' },
        { id: 'screen_share', label: '首周院线黄金场/IMAX排片占比', unit: '%', value: 42, min: 15, max: 68, step: 2, direction: 1, inferredFromPrompt: false, hint: '排片占比越高，首周吸金效率越高，但次周完全看上座率' },
        { id: 'fatigue_price_drag', label: '天价票争议、IP疲劳与竞品分流', unit: '分', value: 58, min: 15, max: 95, step: 5, direction: -1, inferredFromPrompt: false, hint: '票价过高或前作口碑透支会显著劝退泛路人观众' },
      ],
      quickFacts: [
        { tag: '重磅定档', title: `${subjectName}票房博弈`, detail: cleanNews.slice(0, 42) },
        { tag: '票房硬规律', title: '首周看预售 · 长尾看口碑', detail: '口碑过 7.5 就能保排片长卖；跌破 6.2 次周排片立刻腰斩' },
        { tag: '核心悬念', title: '救市大爆还是高开低走？', detail: cleanQ.slice(0, 42), highlight: true },
      ],
      factions: [
        { id: 'ip_core', name: `${subjectName}出品方与核心粉丝盘`, shortName: 'IP粉丝盘', role: '依托顶级情怀、重磅卡司与预售声量拉高开画起点，力争重现现象级盛况。', isChallenger: false },
        { id: 'cinemas_imax', name: '全球/国内院线排片与IMAX渠道', shortName: '院线与排片', role: '首周给足黄金场与IMAX高票价排片，但次周起严格按上座率冷酷砍排片。', isChallenger: false },
        { id: 'general_audience', name: '首映路人观众与社媒口碑风向', shortName: '首映口碑潮', role: '决定次周票房跌幅的真正裁判：好看就自来水破圈，剧情拉胯立刻全网劝退。', isChallenger: true },
        { id: 'price_rivals', name: '高票价争议、IP疲劳与同档竞品', shortName: '票价与竞品', role: '天价票引发路人反感、超英/续集审美疲劳叠加同档黑马片分流排片。', isChallenger: true },
      ],
      relationships: [
        { id: 'rel_1', fromActor: '首映路人口碑', toActor: '院线与排片', kind: 'leverage', label: '上座率决定次周排片', flippedLabel: '口碑崩盘排片腰斩', flipHint: '首映后若评分不及预期，院线次周会迅速把黄金场切给同档竞品' },
        { id: 'rel_2', fromActor: '高票价与前作透支', toActor: '首映口碑潮', kind: 'rival', label: '拉高观众期待门槛', flippedLabel: '天价票反噬引爆吐槽', flipHint: '票价越贵观众越苛刻，一旦特效或剧情平庸就会触发口碑反噬' },
        { id: 'rel_3', fromActor: '核心粉丝与情怀宣发', toActor: 'IP粉丝盘', kind: 'ally', label: '拉高首周预售破亿', flippedLabel: '粉丝消耗后继乏力', flipHint: '核心粉丝集中在首周观影完毕后，若无路人接棒票房会快速断层' },
        { id: 'rel_4', fromActor: '同档期黑马竞品', toActor: '院线与排片', kind: 'swing', label: '争夺黄金场次', flippedLabel: '口碑逆袭抢走排片', flipHint: '同档期若跑出高分黑马电影，将在第二周大幅分流家庭与路人客群' },
      ],
      levers: [
        { shortCode: '预售', name: '首周情怀预售与IMAX票房池', holderName: 'IP粉丝盘', description: '决定首周开画爆发力与社交媒体热搜破圈的基础盘。' },
        { shortCode: '排片', name: '全国院线黄金场与次周留存率', holderName: '院线与排片', description: '直接决定电影能否跑出 3~4 周长尾票房的生命线。' },
        { shortCode: '口碑', name: '首映豆瓣/社媒路人评分与票价争议', holderName: '首映口碑潮', description: '能够瞬间决定是“全网安利大爆”还是“高开低走大跳水”的最大变量。' },
      ],
      outcomes: [
        { badge: '现象级大爆线', title: '口碑破圈救市 · 长尾大卖登顶年度冠亚', tone: 'utopia', epilogue: '首映口碑超预期稳住高分，成功破圈激活泛路人观众与二刷热潮，院线持续高排片跑出惊人长尾票房。' },
        { badge: '高开低走线', title: '首周预售透支 · 口碑与高票价反噬次周跳水', tone: 'cataclysm', epilogue: '粉丝首周冲完预售后路人口碑滑坡，叠加天价票争议导致次周跌幅超 65%，院线砍排片后最终远低预期。' },
        { badge: '情怀保底线', title: '粉丝盘撑住及格线 · 票房稳健但难复巅峰', tone: 'dystopia', epilogue: '虽然未能彻底破圈，但凭借庞大 IP 基本盘与海外/IMAX 票仓，仍稳稳拿下可观但略显平淡的及格票房。' },
        { badge: '海外分化线', title: '口碑两极分化 · 靠海外或特效铁粉稳健收官', tone: 'twist', epilogue: '影评人与观众评价明显撕裂，本土长尾偏弱但靠全球海外大盘与特效厅刚需撑住总票房盘子。' },
      ],
      source: 'local',
    };
  }

  // -0.4. Sports Match / Tournament / Coaching Archetype
  if (detectedDomain === 'sports_match') {
    const subject = firstClause.slice(0, 14) || '焦点赛事';
    return {
      domain: 'sports_match',
      coverageLevel: 'specialized',
      title: `${subject} · 竞技走势推演`,
      hookHeadline: cleanQ.length <= 44 ? cleanQ : `${subject}：硬实力突围夺冠，还是伤病与舆论压力爆冷出局？`,
      subtitle: '自动识别为【体育竞技】题材：围绕核心阵容状态、教练战术与伤病体能、强敌对手以及裁判与舆论压力构建四方博弈。',
      userQuestion: cleanQ,
      tippingSummary: '竞技胜负红线：硬实力与阵容深度决定下限，但真正触发爆冷或崩盘的是「核心主力伤病体能 × 关键战战术临场应变」——一旦体能滑坡叠加先失分，心态波动会迅速放大失误。',
      keyParams: [
        { id: 'roster_form', label: '核心主力健康与竞技状态', unit: '分', value: 64, min: 15, max: 95, step: 5, direction: 1, inferredFromPrompt: false, hint: '核心球员状态与伤病情况直接决定攻防上限' },
        { id: 'tactical_edge', label: '教练战术执行与交锋克制度', unit: '分', value: 56, min: 15, max: 95, step: 5, direction: 1, inferredFromPrompt: false, hint: '针对性战术部署与临场换人往往在胶着局一锤定音' },
        { id: 'rival_strength', label: '强敌实力与密集赛程消耗', unit: '分', value: 60, min: 15, max: 95, step: 5, direction: -1, inferredFromPrompt: false, hint: '对手硬实力越强、客场密集赛程越紧，崩盘风险越高' },
        { id: 'mental_pressure', label: '外界舆论与主场/裁判压力', unit: '分', value: 54, min: 15, max: 95, step: 5, direction: -1, inferredFromPrompt: false, hint: '高压淘汰赛或连败舆论下容易出现动作变形' },
      ],
      quickFacts: [
        { tag: '焦点赛局', title: subject, detail: cleanNews.slice(0, 42) },
        { tag: '胜负关键', title: '阵容状态 vs 赛程消耗', detail: '伤病体能、战术克制与临场抗压决定最终走势' },
        { tag: '核心悬念', title: '突围夺冠还是爆冷失利？', detail: cleanQ.slice(0, 42), highlight: true },
      ],
      factions: [
        { id: 'core_squad', name: '主力阵容与核心球星状态', shortName: '核心阵容', role: '决定球队攻防上限与关键时刻个人终结能力的基本盘。', isChallenger: false },
        { id: 'coach_staff', name: '教练组战术与医疗体能保障', shortName: '战术与体能', role: '通过轮换控伤、针对性布阵与临场调整决定下限与逆转能力。', isChallenger: false },
        { id: 'rival_team', name: '直接争冠强敌与魔鬼赛程', shortName: '强敌与赛程', role: '抓准体能短板与防守漏洞持续施压，试图拖垮我方节奏。', isChallenger: true },
        { id: 'media_ref', name: '球迷舆论问责与裁判/客场变量', shortName: '舆论与临场', role: '一次争议判罚或连败风暴会瞬间引爆更衣室与换帅压力。', isChallenger: true },
      ],
      relationships: [
        { id: 'rel_1', fromActor: '主力体能与伤病', toActor: '核心阵容', kind: 'dependent', label: '决定攻防上限', flippedLabel: '核心伤缺战力腰斩', flipHint: '密集赛程下若主力遭遇伤病，整体战术体系将明显失衡' },
        { id: 'rel_2', fromActor: '教练组临场调整', toActor: '强敌与赛程', kind: 'rival', label: '战术博弈克制', flippedLabel: '变阵失效陷入被动', flipHint: '面对强敌高位逼抢若调整迟缓，极易在下半场崩盘' },
        { id: 'rel_3', fromActor: '球迷舆论与管理层', toActor: '战术与体能', kind: 'leverage', label: '战绩考核施压', flippedLabel: '信任崩塌触发换帅', flipHint: '连续关键战失利会迅速引爆舆论问责与管理层介入' },
        { id: 'rel_4', fromActor: '临场判罚与客场氛围', toActor: '核心阵容', kind: 'swing', label: '放大心态波动', flippedLabel: '逆境爆发激发斗志', flipHint: '高抗压阵容能把客场压力转化为逆转动力' },
      ],
      levers: [
        { shortCode: '王牌', name: '核心主力健康与终结效率', holderName: '核心阵容', description: '在焦灼淘汰赛里决定胜负天平的最硬筹码。' },
        { shortCode: '战术', name: '教练轮换方案与临场变阵', holderName: '战术与体能', description: '化解对手针对性限制、控制伤病体能的关键杠杆。' },
        { shortCode: '赛程', name: '强敌冲击与舆论问责压力', holderName: '强敌与赛程', description: '持续考验防线稳定性与更衣室心态的外部变量。' },
      ],
      outcomes: [
        { badge: '强势突围线', title: '状态拉满战术奏效 · 强势晋级/夺冠', tone: 'utopia', epilogue: '主力保持健康叠加教练组针对性布阵成功，在关键战役力克强敌实现目标。' },
        { badge: '爆冷失利线', title: '伤病叠加心态崩盘 · 遗憾出局/换帅', tone: 'cataclysm', epilogue: '密集赛程拖垮体能并诱发防线失误，连续失利引爆舆论风暴与管理层动荡。' },
        { badge: '险胜过关线', title: '过程一波三折 · 靠底蕴与调整惊险达标', tone: 'twist', epilogue: '虽然遭遇强敌顽强阻击，但凭借关键换人与球星闪光艰难拿下胜利。' },
        { badge: '平庸拉锯线', title: '攻防互有得失 · 战绩中游难有突破', tone: 'dystopia', epilogue: '既未彻底崩盘也缺乏统治力，在伤病与轮换掣肘下平淡收官。' },
      ],
      source: 'local',
    };
  }

  // -0.3. Consumer Tech / Smartphone / EV Launch Archetype
  if (detectedDomain === 'consumer_tech') {
    const subject = firstClause.slice(0, 14) || '旗舰新品';
    return {
      domain: 'consumer_tech',
      coverageLevel: 'specialized',
      title: `${subject} · 销量与口碑推演`,
      hookHeadline: cleanQ.length <= 44 ? cleanQ : `${subject}发布：靠产品力锁单大卖，还是被友商降价狙击？`,
      subtitle: '自动识别为【数码与新车】题材：围绕产品力与粉丝盘、供应链交付、首批测评口碑与同价位友商狙击构建四方模型。',
      userQuestion: cleanQ,
      tippingSummary: '新品大卖临界线：发布会热度决定首周大定/预售，真正决定全年销量的是「首批真实测评口碑 × 交付等待周期」——测评无硬伤且产能跟得上就能持续破圈；交付过慢叠加友商降价则会大量退单分流。',
      keyParams: [
        { id: 'product_edge', label: '核心配置创新与价格竞争力', unit: '分', value: 68, min: 20, max: 95, step: 5, direction: 1, inferredFromPrompt: false, hint: '性价比或差异化技术亮点越强，首销转化率越高' },
        { id: 'review_口碑', label: '首批数码/车评真实口碑', unit: '分', value: 65, min: 20, max: 95, step: 5, direction: 1, inferredFromPrompt: false, hint: '续航、发热、智驾或品控实测结果直接左右观望用户下单' },
        { id: 'supply_delivery', label: '供应链现货与交付产能速度', unit: '分', value: 58, min: 15, max: 95, step: 5, direction: 1, inferredFromPrompt: false, hint: '等车/等机周期过长会导致大量锁单用户转投竞品' },
        { id: 'rival_snipe', label: '同价位友商降价狙击烈度', unit: '分', value: 62, min: 15, max: 95, step: 5, direction: -1, inferredFromPrompt: false, hint: '友商连夜降价加配会直接分流对价格敏感的摇摆用户' },
      ],
      quickFacts: [
        { tag: '重磅新品', title: subject, detail: cleanNews.slice(0, 42) },
        { tag: '转化关键', title: '首发声量 × 实测口碑 × 交付', detail: '品控与交付周期决定热销能否转化为真实市场份额' },
        { tag: '核心悬念', title: '现象级爆单还是高开低走？', detail: cleanQ.slice(0, 42), highlight: true },
      ],
      factions: [
        { id: 'brand_fans', name: '品牌产品力与核心老粉盘', shortName: '产品与粉丝', role: '靠核心技术创新、生态黏性与发布会造势引爆首发锁单。', isChallenger: false },
        { id: 'supply_channel', name: '供应链产能与线下渠道网络', shortName: '供应链渠道', role: '决定现货交付速度、门店体验转化与售后品控口碑。', isChallenger: false },
        { id: 'reviewers_buyers', name: '头部测评博主与观望路人买家', shortName: '测评与口碑', role: '放大真实续航/性能/体验优缺点，直接决定次月复购与转介绍。', isChallenger: true },
        { id: 'rivals_pricewar', name: '同价位友商竞品与价格战狙击', shortName: '友商狙击方', role: '通过连夜调价、增配与营销对比抢夺犹豫中的潜在客户。', isChallenger: true },
      ],
      relationships: [
        { id: 'rel_1', fromActor: '首批实测口碑', toActor: '产品与粉丝', kind: 'leverage', label: '检验发布会承诺', flippedLabel: '品控槽点引发退单', flipHint: '一旦实测暴露明显短板，舆论会迅速反转劝退路人' },
        { id: 'rel_2', fromActor: '供应链交付周期', toActor: '供应链渠道', kind: 'dependent', label: '承接首销订单', flippedLabel: '产能瓶颈导致流失', flipHint: '等待周期超预期会让大量用户取消订单转向现货竞品' },
        { id: 'rel_3', fromActor: '同价位友商降价', toActor: '测评与口碑', kind: 'rival', label: '性价比对比分流', flippedLabel: '倒逼本品提前降价', flipHint: '竞品大幅降价会压缩毛利空间并放缓长尾销量' },
        { id: 'rel_4', fromActor: '线下门店体验客', toActor: '产品与粉丝', kind: 'swing', label: '实机/试驾转化', flippedLabel: '口碑出圈自发安利', flipHint: '实车/真机质感超预期会带动线下自然成交暴涨' },
      ],
      levers: [
        { shortCode: '爆品', name: '差异化技术亮点与定价锚点', holderName: '产品与粉丝', description: '吸引首批铁粉锁单与全网讨论度的核心引擎。' },
        { shortCode: '产能', name: '现货交付速度与品控良率', holderName: '供应链渠道', description: '把首周流量稳稳变成财报真实销量的底盘保障。' },
        { shortCode: '狙击', name: '友商降价反击与实测槽点', holderName: '友商狙击方', description: '随时可能截流观望买家、拉长销售爬坡的外部变量。' },
      ],
      outcomes: [
        { badge: '现象爆单线', title: '实测封神产能跟进 · 销量长虹抢占份额', tone: 'utopia', epilogue: '产品体验经受住全网实测考验且交付顺畅，成功破圈拉新，成为年度现象级爆品。' },
        { badge: '高开低走线', title: '槽点叠加友商狙击 · 退单攀升销量滑坡', tone: 'cataclysm', epilogue: '首批品控争议与漫长等待消耗了热度，叠加竞品强势降价，次月销量明显失速。' },
        { badge: '稳健及格线', title: '粉丝盘守住基本面 · 销量平稳符合预期', tone: 'dystopia', epilogue: '老用户换机与品牌生态稳住销量底盘，但未能对同价位竞品形成碾压。' },
        { badge: '降价反攻线', title: '中期权益加码调价 · 重启二波增长曲线', tone: 'twist', epilogue: '前期遭遇阻力后迅速推出补贴权益与固件优化，成功在中后期拉回订单增速。' },
      ],
      source: 'local',
    };
  }

  // -0.2. Real Estate / Housing Market Archetype
  if (detectedDomain === 'real_estate') {
    const subject = firstClause.slice(0, 14) || '区域楼市';
    return {
      domain: 'real_estate',
      coverageLevel: 'specialized',
      title: `${subject} · 楼市走势推演`,
      hookHeadline: cleanQ.length <= 44 ? cleanQ : `${subject}：政策托底企稳回暖，还是挂牌库存压制继续阴跌？`,
      subtitle: '自动识别为【房产楼市】题材：围绕刚需改善买方、政策利率工具、二手挂牌库存与居民收入预期构建四方供需模型。',
      userQuestion: cleanQ,
      tippingSummary: '楼市止跌临界线：短期看「房贷利率与限购松绑」脉冲刺激，中长期企稳必须同时满足「核心区成交量持续放量 + 二手挂牌量停止飙升 + 居民就业收入预期回稳」。',
      keyParams: [
        { id: 'policy_easing', label: '房贷利率与购房政策宽松度', unit: '分', value: 64, min: 15, max: 95, step: 5, direction: 1, inferredFromPrompt: false, hint: '利率越低、税费与限购门槛越低，短期入场脉冲越明显' },
        { id: 'income_confidence', label: '居民就业与长期收入信心', unit: '分', value: 48, min: 15, max: 95, step: 5, direction: 1, inferredFromPrompt: false, hint: '决定刚需与改善群体敢不敢背负 20~30 年按揭贷款' },
        { id: 'listing_inventory', label: '片区二手挂牌与新房库存压力', unit: '分', value: 68, min: 15, max: 95, step: 5, direction: -1, inferredFromPrompt: false, hint: '挂牌量越高，以价换量踩踏越明显' },
        { id: 'core_inflow', label: '城市产业与人口净流入强度', unit: '分', value: 58, min: 15, max: 95, step: 5, direction: 1, inferredFromPrompt: false, hint: '人口与高薪产业流入决定长期租金回报率与真实承接力' },
      ],
      quickFacts: [
        { tag: '供需博弈', title: subject, detail: cleanNews.slice(0, 42) },
        { tag: '核心指标', title: '挂牌库存 vs 利率与收入信心', detail: '政策脉冲之后能否稳住成交量，取决于收入预期与租售比' },
        { tag: '核心悬念', title: '企稳分化还是继续承压？', detail: cleanQ.slice(0, 42), highlight: true },
      ],
      factions: [
        { id: 'buyers_demand', name: '刚需与核心改善购房群体', shortName: '刚需改善方', role: '手握首付现金观望性价比，租金回报率与核心学区/地段是其出手底线。', isChallenger: false },
        { id: 'policy_banks', name: '楼市调控政策与银行房贷利率', shortName: '政策与信贷', role: '通过降首付、降利率、收储去库存等工具托底市场成交流动性。', isChallenger: false },
        { id: 'sellers_inventory', name: '二手房挂牌卖家与开发商库存', shortName: '挂牌库存方', role: '置换急售与回款压力迫使部分房源持续降价，形成片区价格锚点下移。', isChallenger: true },
        { id: 'macro_income', name: '宏观就业周期与预期观望情绪', shortName: '收入与预期', role: '若收入增速承压或买涨不买跌情绪蔓延，将大幅拉长成交筑底周期。', isChallenger: true },
      ],
      relationships: [
        { id: 'rel_1', fromActor: '房贷利率与税费政策', toActor: '刚需改善方', kind: 'ally', label: '降低月供门槛', flippedLabel: '脉冲过后回归观望', flipHint: '政策红利集中释放 2~3 个月后，市场重新检验真实购买力' },
        { id: 'rel_2', fromActor: '二手高挂牌库存', toActor: '刚需改善方', kind: 'rival', label: '以价换量博弈', flippedLabel: '跌出租售比吸引抄底', flipHint: '核心区优质房源跌至合理租售比后会吸引长线资金承接' },
        { id: 'rel_3', fromActor: '宏观就业与收入预期', toActor: '刚需改善方', kind: 'leverage', label: '制约加杠杆意愿', flippedLabel: '预期回暖加速成交', flipHint: '居民收入预期改善是终结“买涨不买跌”的最硬前提' },
        { id: 'rel_4', fromActor: '新房高品质改善供给', toActor: '挂牌库存方', kind: 'swing', label: '分流二手房买家', flippedLabel: '加速老破小价格分化', flipHint: '核心区好房子与非核心远郊老旧房走势将彻底分化' },
      ],
      levers: [
        { shortCode: '利率', name: '房贷利率下调与置换税费优惠', holderName: '政策与信贷', description: '直接改善月供压力、撬动观望刚需入场的核心政策杠杆。' },
        { shortCode: '地段', name: '核心产业人口与租售比安全垫', holderName: '刚需改善方', description: '决定核心板块能否率先止跌筑底的长期基本面筹码。' },
        { shortCode: '库存', name: '二手挂牌去化周期与降价预期', holderName: '挂牌库存方', description: '压制反弹高度、拉长价格寻底周期的供给侧压力。' },
      ],
      outcomes: [
        { badge: '核心分化线', title: '核心地段率先止跌 · 远郊与老旧盘继续分化', tone: 'twist', epilogue: '政策托底叠加租售比显现，核心优质板块量价率先企稳，而高库存非核心板块仍缓慢寻底。' },
        { badge: '温和回暖线', title: '成交放量预期修复 · 市场步入稳健复苏', tone: 'utopia', epilogue: '利率下调配合收入预期改善，二手挂牌逐步去化，市场走出观望实现温和止跌回稳。' },
        { badge: '阴跌筑底线', title: '高库存压制成交 · 延续以价换量漫长筑底', tone: 'cataclysm', epilogue: '收入预期偏弱叠加挂牌量居高不下，政策脉冲过后成交回落，价格继续缓慢下探。' },
        { badge: '横盘僵持线', title: '买卖双方僵持 · 低波动低换手长期横盘', tone: 'dystopia', epilogue: '业主不愿大幅割肉、买家不愿追高，成交量维持低位，价格进入长期横盘消耗期。' },
      ],
      source: 'local',
    };
  }

  // -0.1. Education / Civil Service Exam / Job Market Archetype
  if (detectedDomain === 'education_exam') {
    const subject = firstClause.slice(0, 14) || '升学与考录';
    return {
      domain: 'education_exam',
      coverageLevel: 'specialized',
      title: `${subject} · 上岸与竞争推演`,
      hookHeadline: cleanQ.length <= 44 ? cleanQ : `${subject}：报录比持续走高下，稳步上岸还是陷入陪跑内卷？`,
      subtitle: '自动识别为【升学与就业】题材：围绕个人备考实力、招录名额政策、报考内卷热度与行业3年周期构建四方模型。',
      userQuestion: cleanQ,
      tippingSummary: '上岸临界红线：盲目扎堆热门赛道会把报录比推向极端；真正拉开胜率差距的是「个人有效备考排名位次 × 错峰选岗/院校策略」——选对竞争烈度适中的赛道往往比死磕热门提分更有效。',
      keyParams: [
        { id: 'prep_strength', label: '个人基础水平与有效备考投入', unit: '分', value: 62, min: 15, max: 95, step: 5, direction: 1, inferredFromPrompt: false, hint: '决定你在同类考生中的真实分位排名' },
        { id: 'quota_policy', label: '目标招录名额与政策门槛友好度', unit: '分', value: 52, min: 15, max: 95, step: 5, direction: 1, inferredFromPrompt: false, hint: '扩招、定向条件或专业限制往往能帮你筛掉大量竞争者' },
        { id: 'applicant_crowd', label: '目标赛道报考拥挤度与内卷烈度', unit: '分', value: 70, min: 20, max: 98, step: 5, direction: -1, inferredFromPrompt: false, hint: '热门岗位/院校扎堆会显著拉高进面分数线' },
        { id: 'industry_cycle', label: '毕业/上岸后 3 年行业景气度', unit: '分', value: 56, min: 15, max: 95, step: 5, direction: 1, inferredFromPrompt: false, hint: '决定投入 1~3 年时间成本后的长期回报率' },
      ],
      quickFacts: [
        { tag: '竞争格局', title: subject, detail: cleanNews.slice(0, 42) },
        { tag: '胜率关键', title: '自身分位 × 错峰选岗/择校', detail: '用门槛条件和信息差避开极端扎堆，是提升上岸率的最强杠杆' },
        { tag: '核心悬念', title: '稳步上岸还是陪跑转向？', detail: cleanQ.slice(0, 42), highlight: true },
      ],
      factions: [
        { id: 'self_prep', name: '个人实力与精准择校/选岗策略', shortName: '备考与策略', role: '通过高效复习冲进前排分位，并用信息差避开死亡扎堆区。', isChallenger: false },
        { id: 'policy_quota', name: '招录名额政策与专业门槛红利', shortName: '名额与政策', role: '扩招倾斜、应届生身份与细分专业壁垒直接决定竞争基数。', isChallenger: false },
        { id: 'crowd_rivals', name: '全网扎堆考生与二战/高分对手', shortName: '内卷竞争潮', role: '就业观望促使大量高分选手涌入热门赛道，不断推高分数线。', isChallenger: true },
        { id: 'job_market', name: '外部就业周期与时间机会成本', shortName: '行业与成本', role: '若连续陪跑耗时过长，错失应届身份与行业窗口的代价会迅速放大。', isChallenger: true },
      ],
      relationships: [
        { id: 'rel_1', fromActor: '报考信息差与选岗策略', toActor: '备考与策略', kind: 'ally', label: '避开极端扎堆', flippedLabel: '撞车死亡岗位进面线暴涨', flipHint: '报录比一旦飙升至百里挑一，微小失误即可能落榜' },
        { id: 'rel_2', fromActor: '外部就业市场景气度', toActor: '内卷竞争潮', kind: 'leverage', label: '传导报考热度', flippedLabel: '行业回暖分流竞争对手', flipHint: '市场岗位回暖会分流大批摇摆考生，显著降低考试内卷度' },
        { id: 'rel_3', fromActor: '招录政策与扩招指标', toActor: '名额与政策', kind: 'dependent', label: '决定录取容量', flippedLabel: '缩招导致分数线陡升', flipHint: '缩招叠加专业放宽会瞬间放大笔试淘汰率' },
        { id: 'rel_4', fromActor: '备考周期与心理消耗', toActor: '备考与策略', kind: 'swing', label: '考验长期执行力', flippedLabel: '后期崩盘或果断转赛道', flipHint: '设置明确止损线，能避免陷入无限二战三战沉没成本' },
      ],
      levers: [
        { shortCode: '择校', name: '精准避坑择校与选岗策略', holderName: '备考与策略', description: '同等分数下，把上岸概率成倍放大的核心决策杠杆。' },
        { shortCode: '门槛', name: '专业壁垒与应届政策窗口', holderName: '名额与政策', description: '天然筛掉大部分跨考/社会竞争者的稀缺红利。' },
        { shortCode: '内卷', name: '报考扎堆潮与高分分数线', holderName: '内卷竞争潮', description: '持续抬高淘汰门槛、放大陪跑风险的外部竞争压强。' },
      ],
      outcomes: [
        { badge: '稳步上岸线', title: '实力叠加精准避坑 · 顺利上岸理想去向', tone: 'utopia', epilogue: '扎实备考稳居前排，并通过合理选岗/择校避开极端扎堆，高效兑现阶段目标。' },
        { badge: '陪跑内卷线', title: '热门赛道分数线暴涨 · 遗憾落榜耗时消耗', tone: 'cataclysm', epilogue: '扎堆高竞争赛道叠加临场波动以微弱分差落榜，面临二战或仓促求职的两难。' },
        { badge: '调剂/备选线', title: '灵活切换B方案 · 稳妥落地次优路径', tone: 'twist', epilogue: '提前准备多手备选方案，虽未命中第一志愿但通过调剂或企业秋招稳住发展节奏。' },
        { badge: '回报稀释线', title: '艰难上岸但赛道拥挤 · 长期回报不及预期', tone: 'dystopia', epilogue: '虽成功通过考核，但目标行业或学历红利已明显稀释，仍需继续寻找新突破口。' },
      ],
      source: 'local',
    };
  }

  // 0. Executive / Founder Governance Crisis Archetype (e.g. Jensen Huang / NVIDIA, OpenAI, corporate leadership shock)
  if (isExecutiveCrisis) {
    const isNvidia = /黄仁勋|英伟达|nvidia|jensen/i.test(cleanNews + cleanQ);
    const isOpenAI = /奥特曼|openai|altman/i.test(cleanNews + cleanQ);
    const leaderName = isNvidia ? '黄仁勋' : isOpenAI ? '奥特曼' : '核心创始人/CEO';
    const companyName = isNvidia ? '英伟达' : isOpenAI ? 'OpenAI' : '核心科技巨头';
    const petitionWan = parsed.cashWan ?? (isNvidia ? 18 : 10);
    const migrateMonths = parsed.months ?? 15;
    const isExitLike = /辞|罢免|风波|合规|做空|空头|审查|调查/i.test(cleanNews + cleanQ);

    return {
      title: `${companyName} · ${leaderName}控制权博弈`,
      hookHeadline: isExitLike
        ? `${leaderName}风波发酵：${companyName}会光速返聘稳盘，还是陷入做空与治理换帅？`
        : `${leaderName}关键动作引发连锁反应：生态护城河、大客户与资本博弈将走向何方？`,
      subtitle: `结合用户描述与公开检索情报，围绕「${leaderName}核心团队 × 董事会大客户 × 华尔街空头 × 监管合规」构建四方因果模型。`,
      userQuestion: cleanQ,
      tippingSummary: `控制权临界红线：当「客户生态锁定（替代周期 ${migrateMonths} 个月）+ 内部/产业界支持（约 ${petitionWan} 万量级）」净压强压过「合规追责阻力」，董事会将优先选择先稳市值再补治理；反之若曝出监管司法实锤，格局将瞬间逆转。`,
      keyParams: [
        {
          id: 'petition_support',
          label: '内部与产业界支持声量',
          unit: '万人',
          value: petitionWan,
          min: 1,
          max: 40,
          step: 1,
          direction: 1,
          inferredFromPrompt: parsed.cashWan !== null,
          hint: '核心工程师与产业生态越力挺，董事会强行切割的代价越高',
        },
        {
          id: 'customer_lockin',
          label: '大客户短期替代迁移周期',
          unit: '个月',
          value: migrateMonths,
          min: 3,
          max: 24,
          step: 1,
          direction: 1,
          inferredFromPrompt: parsed.months !== null,
          hint: '生态替代周期越长，大客户越倾向联合施压董事会稳住掌舵人',
        },
        {
          id: 'regulatory_pressure',
          label: '合规/出口监管审查烈度',
          unit: '分',
          value: 56,
          min: 15,
          max: 95,
          step: 5,
          direction: -1,
          inferredFromPrompt: false,
          hint: '一旦逼近 80+ 或出现司法起诉实锤，独立董事将不敢贸然返聘',
        },
        {
          id: 'short_sell_pressure',
          label: '华尔街空头与关键人物折价',
          unit: '分',
          value: 58,
          min: 15,
          max: 95,
          step: 5,
          direction: -1,
          inferredFromPrompt: false,
          hint: '做空砸盘越猛，短期估值失血越快，倒逼管理层必须迅速表态',
        },
      ],
      quickFacts: [
        { tag: '核心风暴', title: `${leaderName}与${companyName}变局`, detail: cleanNews.slice(0, 42) },
        { tag: '基本盘筹码', title: `支持声量 ${petitionWan} 万 / 锁定 ${migrateMonths} 月`, detail: '生态锁定与核心人才归属构成最硬稳盘筹码' },
        { tag: '胜负悬念', title: '稳盘回归还是合规换帅？', detail: cleanQ.slice(0, 42), highlight: true },
      ],
      factions: [
        { id: 'founder_camp', name: `${leaderName}与核心研发团队`, shortName: `${leaderName}阵营`, role: '掌握核心产品路线图、技术凝聚力与产业界声望，力争稳住生态或重掌帅印。', isChallenger: false },
        { id: 'board_customers', name: `${companyName}董事会与云巨头客户`, shortName: '董事会/大客户', role: '手握法定投票权与百亿级采购订单，在「稳市值保交付」与「防治理追责」间权衡。', isChallenger: false },
        { id: 'wallst_shorts', name: '华尔街空头与波动率做空资金', shortName: '华尔街空头', role: '紧盯关键人物风险与治理真空期，借估值折价与恐慌情绪放大抛压。', isChallenger: true },
        { id: 'regulators', name: '司法合规审查与出口监管机构', shortName: '监管审查方', role: '评估合规违纪、出口限制与治理红线，一旦抛出硬实锤将彻底改写局势。', isChallenger: true },
      ],
      relationships: [
        { id: 'rel_1', fromActor: '核心研发骨干与产业联署', toActor: `${companyName}董事会`, kind: 'leverage', label: '集体表态施压', flippedLabel: '核心团队离职出走', flipHint: '若董事会久拖不决或强推去核，核心研发流失将直接击穿估值' },
        { id: 'rel_2', fromActor: '头部云巨头与大客户', toActor: `${companyName}董事会`, kind: 'dependent', label: '算力交付绑定', flippedLabel: '紧急扶持替代方案', flipHint: '供应路线一旦出现不确定性，大客户会加速将订单分流给竞争对手' },
        { id: 'rel_3', fromActor: '监管审查机构', toActor: '独立董事委员会', kind: 'leverage', label: '合规问责约束', flippedLabel: '司法禁令彻底封死', flipHint: '若审查升级为正式执法或禁令，独立董事将集体否决回归方案' },
        { id: 'rel_4', fromActor: '华尔街空头与机构股东', toActor: '二级市场估值', kind: 'rival', label: '关键人物折价砸盘', flippedLabel: '空头回补逼空暴涨', flipHint: '一旦超预期财报或返聘落定，空头平仓将反向助推暴涨' },
      ],
      levers: [
        { shortCode: '联署', name: '核心研发凝聚力与产业呼声', holderName: `${leaderName}阵营`, description: '决定公司技术基本盘是否稳固、以及对董事会的谈判筹码厚度。' },
        { shortCode: '订单', name: '董事会投票权与大客户采购单', holderName: '董事会/大客户', description: '掌握最高治理裁决权与未来 4 个季度的真实营收预期。' },
        { shortCode: '合规', name: '监管审查卷宗与空头做空仓位', holderName: '华尔街空头', description: '随时可能引爆二次抛售或否决返聘方案的外部硬约束杠杆。' },
      ],
      outcomes: [
        { badge: '稳盘返聘线', title: `董事会反转 · ${leaderName}稳盘回归`, tone: 'utopia', epilogue: `在大客户交付诉求、强劲业绩与内部凝聚力共同施压下，董事会优先选择稳住万亿市值，${leaderName}回归并配合治理补丁。` },
        { badge: '持续杀跌线', title: '僵局拉长 · 估值杀跌与空头胜出', tone: 'cataclysm', epilogue: '内部调查与外部审查迟迟未能出清，市场持续计提关键人物折价，竞争对手趁机抢夺下一代订单份额。' },
        { badge: '制度换帅线', title: '合规红线胜出 · 进入后创始人时代', tone: 'dystopia', epilogue: '监管与独立董事顶住市值压力完成职业经理人交接，公司虽经历估值阵痛，但建立起去单核化的新治理体系。' },
        { badge: '分拆妥协线', title: '折中方案 · 荣誉架构与联席掌舵', tone: 'twist', epilogue: '各方在听证与股东压力下达成折中：创始人退居首席技术顾问或联席架构，由职业高管负责对外合规交付。' },
      ],
      source: 'local',
    };
  }

  // 1. Price War / Local Business Competition Archetype (dynamically populated from user's short prompt!)
  if (isPriceWar) {
    const sortedPrices = [...parsed.prices].sort((a, b) => a - b);
    const rivalPrice = sortedPrices.length >= 1 ? sortedPrices[0] : 9.9;
    const ownPrice = sortedPrices.length >= 2 ? sortedPrices[sortedPrices.length - 1] : Math.max(18, Math.round(rivalPrice * 1.8));
    const cashWan = parsed.cashWan ?? 25;
    const subsidyMonths = parsed.months ?? 6;
    const unitCost = Math.max(3, Math.round(ownPrice * 0.44 * 10) / 10);
    const holdMargin = Math.max(1, Math.round((ownPrice - unitCost) * 10) / 10);
    const matchMargin = Math.max(0.5, Math.round((rivalPrice - unitCost) * 10) / 10);
    const fixedCostWan = 4.2;
    const holdBreakevenCups = Math.round((fixedCostWan * 10000) / (holdMargin * 30));
    const matchBreakevenCups = Math.round((fixedCostWan * 10000) / (matchMargin * 30));

    return {
      title: `${rivalPrice}元价格战 · 小店生存博弈`,
      hookHeadline: `对手杀到 ${rivalPrice} 元、你原价 ${ownPrice} 元：跟降还是死守毛利？`,
      subtitle: `基于你的短句诉求自动补全成本账本：单杯原料约 ${unitCost} 元，守价赚 ${holdMargin} 元/杯，跟降仅赚 ${matchMargin} 元/杯。`,
      userQuestion: cleanQ,
      tippingSummary: `算术临界红线：守住 ${ownPrice} 元只需每天约 ${holdBreakevenCups} 杯即保本；若赌气跟降到 ${rivalPrice} 元，每天必须卖 ${matchBreakevenCups} 杯才能覆盖房租人工（远超小店产能上限）。`,
      keyParams: [
        {
          id: 'cash_reserve',
          label: '账上备用现金',
          unit: '万元',
          value: cashWan,
          min: 5,
          max: 100,
          step: 5,
          direction: 1,
          inferredFromPrompt: parsed.cashWan !== null,
          hint: '现金越多，熬过对手补贴周期的容错空间越大',
        },
        {
          id: 'fixed_cost',
          label: '每月房租+人工硬支出',
          unit: '万元/月',
          value: fixedCostWan,
          min: 1.5,
          max: 12,
          step: 0.5,
          direction: -1,
          inferredFromPrompt: false,
          hint: '每月刚性流血速度，直接决定备用金能撑几个月',
        },
        {
          id: 'own_price',
          label: '你的原价定位',
          unit: '元/杯',
          value: ownPrice,
          min: 10,
          max: 45,
          step: 1,
          direction: 1,
          inferredFromPrompt: sortedPrices.length >= 2,
          hint: '决定单杯毛利厚度与差异化空间',
        },
        {
          id: 'rival_price',
          label: '对手补贴战价格',
          unit: '元/杯',
          value: rivalPrice,
          min: 4.9,
          max: 20,
          step: 0.5,
          direction: 1,
          inferredFromPrompt: sortedPrices.length >= 1,
          hint: '对手杀价越低，对你客流虹吸越猛，但对手自身烧钱也越快',
        },
        {
          id: 'subsidy_months',
          label: '预计对手补贴持续期',
          unit: '个月',
          value: subsidyMonths,
          min: 2,
          max: 14,
          step: 1,
          direction: -1,
          inferredFromPrompt: parsed.months !== null,
          hint: '补贴持续越久，小店现金流承压越重',
        },
      ],
      quickFacts: [
        { tag: '价格冲击', title: `对手狂打 ${rivalPrice} 元`, detail: `原价 ${ownPrice} 元面临近半客流分流风险` },
        { tag: '硬账本约束', title: `备用金 ${cashWan} 万 / 月耗 4.2 万`, detail: `跟降毛利骤缩至 ${matchMargin} 元，保本需 ${matchBreakevenCups} 杯/天` },
        { tag: '决策核心', title: '跟价还是差异化守盘？', detail: `熬过约 ${subsidyMonths} 个月补贴退坡即见分晓`, highlight: true },
      ],
      factions: [
        { id: 'my_shop', name: '我的小店与老客基本盘', shortName: '我方小店', role: '守住单杯毛利、靠口碑与差异化爆品留住死忠老客，熬过巨头补贴期。', isChallenger: false },
        { id: 'landlord_staff', name: '房东、员工与原料供应链', shortName: '成本刚性方', role: '房租、人工与物料每月刚性扣款，直接决定小店现金流能撑几个月。', isChallenger: false },
        { id: 'chain_giant', name: `隔壁 ${rivalPrice} 元补贴连锁巨头`, shortName: '低价巨头', role: '靠资本烧钱打极低价补贴，试图用半年时间清场周边独立小店。', isChallenger: true },
        { id: 'price_hunters', name: '价格敏感摇摆客流与外卖平台', shortName: '摇摆客流', role: '哪家便宜去哪家，平台流量算法优先推低价团购，大幅放大初期失血。', isChallenger: true },
      ],
      relationships: [
        { id: 'rel_1', fromActor: '死忠老客与私域微信群', toActor: '我方小店', kind: 'ally', label: '复购口碑绑定', flippedLabel: '集体流失转向低价', flipHint: '若跟着降价导致偷工减料品质下滑，老客会瞬间流失' },
        { id: 'rel_2', fromActor: '房东与核心店员', toActor: '我方小店', kind: 'leverage', label: '固定成本硬约束', flippedLabel: '减租共渡或集体离职', flipHint: '现金流告急时，能否谈下减租/兼职弹性排班决定生死' },
        { id: 'rel_3', fromActor: '低价连锁巨头', toActor: '总部补贴预算', kind: 'dependent', label: '烧钱补贴抢份额', flippedLabel: '补贴退坡悄悄涨价', flipHint: '补贴持续数月后单店亏损过高，巨头必然缩减低价券' },
        { id: 'rel_4', fromActor: '外卖平台流量算法', toActor: '摇摆客流', kind: 'leverage', label: '低价补贴加权', flippedLabel: '转向特色高复购店', flipHint: '当差异化爆品拉高好评与复购率，平台自然流量重新回流' },
      ],
      levers: [
        { shortCode: '毛利', name: `${ownPrice}元原价与爆品毛利盾`, holderName: '我方小店', description: '拒绝自杀式跟降，靠高毛利差异化产品与套餐稳住现金流。' },
        { shortCode: '成本', name: '房租谈判与排班控费权', holderName: '成本刚性方', description: '把月固定硬支出压下来，是让 25 万现金多撑 3~4 个月的关键。' },
        { shortCode: '补贴', name: `${rivalPrice}元资本补贴与团购池`, holderName: '低价巨头', description: '持续虹吸周边价格敏感客流、压缩独立小店日均单量的外部冲击源。' },
      ],
      outcomes: [
        { badge: '差异化胜出线', title: '熬过补贴退坡 · 活下来重新盈利', tone: 'utopia', epilogue: '你顶住诱惑拒绝跟降，靠差异化爆品、私域老客和控费熬过巨头补贴期，巨头涨价后客流回流实现稳健盈利。' },
        { badge: '断链关门线', title: '现金流归零 · 被迫关门转让', tone: 'cataclysm', epilogue: '盲目跟降或未能压住月固定成本，备用现金在巨头停止补贴前率先耗尽，小店无奈停业转让。' },
        { badge: '转型轻量化线', title: '缩减堂食转型外卖/私域工作室', tone: 'twist', epilogue: '果断退掉高价临街铺面转向低租私域定制与团餐，虽然规模缩小但成功保住本金与利润。' },
        { badge: '长期苦撑线', title: '巨头长期低价 · 勉强保本微利苟活', tone: 'dystopia', epilogue: '行业陷入长期低价内卷，小店虽未关门，但老板亲力亲为仅能勉强覆盖房租与基本工资。' },
      ],
      source: 'local',
    };
  }

  // 2. PR Crisis / Viral Backlash Archetype
  if (isPRCrisis) {
    const responseHours = parsed.hours ?? 12;
    const budgetWan = parsed.cashWan ?? 50;
    return {
      title: `${firstClause.slice(0, 14)} · 72h 公关生死推演`,
      hookHeadline: `突发翻车上热搜：黄金 ${Math.min(6, responseHours)} 小时内认错赔付，还是冷处理硬刚？`,
      subtitle: cleanNews.slice(0, 110),
      userQuestion: cleanQ,
      tippingSummary: `传播临界红线：超过 6 小时黄金窗口且态度强硬极易触发二次炎上；一旦退货率突破 35%，平台限流与渠道解约将难以逆转。`,
      keyParams: [
        { id: 'response_hours', label: '首次正式回应耗时', unit: '小时', value: responseHours, min: 1, max: 48, step: 1, direction: -1, inferredFromPrompt: parsed.hours !== null, hint: '越早超过 6 小时黄金窗口，二创玩梗裂变越失控' },
        { id: 'comp_budget', label: '赔付/退一赔三预算', unit: '万元', value: budgetWan, min: 0, max: 300, step: 10, direction: 1, inferredFromPrompt: parsed.cashWan !== null, hint: '真金白银赔付能最快切断情绪化跟风退货' },
        { id: 'initial_heat', label: '当前热搜负面烈度', unit: '分', value: 68, min: 20, max: 95, step: 5, direction: -1, inferredFromPrompt: false, hint: '热搜排名越高、话题情绪越强，传播扩散越快' },
        { id: 'trust_base', label: '老粉/老客初始信任度', unit: '%', value: 55, min: 15, max: 90, step: 5, direction: 1, inferredFromPrompt: false, hint: '口碑底子越厚，危机期扛退货冲击的能力越强' },
      ],
      quickFacts: [
        { tag: '危机引爆', title: '负面舆情冲上热搜', detail: cleanNews.slice(0, 40) },
        { tag: '时间红线', title: '黄金窗口 6 小时 / 退货线 35%', detail: '拖延或嘴硬发律师函会直接引发二次炎上' },
        { tag: '决策焦点', title: '止血翻盘还是彻底凉凉？', detail: cleanQ.slice(0, 40), highlight: true },
      ],
      factions: [
        { id: 'brand_core', name: '品牌创始人与应急公关组', shortName: '品牌应急组', role: '决定回应速度、道歉态度与赔付力度，争取在 72 小时内止血。', isChallenger: false },
        { id: 'channel_partners', name: '电商平台、带货主播与老客', shortName: '渠道与老客', role: '最关键的摇摆阵营，一旦退货率破 35% 就会为了自保迅速切割解约。', isChallenger: false },
        { id: 'viral_critics', name: '维权消费者与二创吃瓜流量', shortName: '全网舆情潮', role: '对傲慢声明与拖延极度敏感，热衷转发实锤与玩梗放大声量。', isChallenger: true },
        { id: 'rival_brands', name: '竞品品牌与营销号推手', shortName: '竞品/推手', role: '趁热搜窗口顺势推流抢夺退货客群与主播坑位。', isChallenger: true },
      ],
      relationships: [
        { id: 'rel_1', fromActor: '头部带货主播与平台', toActor: '品牌应急组', kind: 'swing', label: '观望退货率', flippedLabel: '全面解约限流', flipHint: '退货率突破 35% 时渠道方为自保果断切割' },
        { id: 'rel_2', fromActor: '路人吃瓜群众', toActor: '品牌应急组', kind: 'rival', label: '质疑声讨', flippedLabel: '黑红转好感', flipHint: '4 小时内诚恳认错 + 退一赔三可扭转路人态度' },
        { id: 'rel_3', fromActor: '竞品品牌', toActor: '退货客群', kind: 'leverage', label: '趁机导流', flippedLabel: '抢走核心复购', flipHint: '危机持续超 48 小时未平息时竞品接管流失客户' },
        { id: 'rel_4', fromActor: '内部法务/强硬派', toActor: '品牌创始人', kind: 'leverage', label: '主张强硬发函', flippedLabel: '认清现实转诚恳赔付', flipHint: '二次炎上爆发后强硬派彻底失势' },
      ],
      levers: [
        { shortCode: '道歉', name: '黄金6小时直面认错声明', holderName: '品牌应急组', description: '迅速响应并彻底放弃傲慢措辞，切断二次情绪发酵。' },
        { shortCode: '赔付', name: '秒退与退一赔三诚意池', holderName: '渠道与老客', description: '用明确补偿方案稳住消费者和带货主播的信任底线。' },
        { shortCode: '热搜', name: '二创玩梗与退货潮动能', holderName: '全网舆情潮', description: '一旦失控就会击穿 35% 退货生死线导致不可逆崩盘。' },
      ],
      outcomes: [
        { badge: '止血逆转线', title: '72 小时诚意止血 · 口碑企稳甚至涨粉', tone: 'utopia', epilogue: '快速认错、痛快赔付叠加透明溯源，把危机转化成“负责任品牌”的背书，顺利过关。' },
        { badge: '彻底凉凉线', title: '二次炎上 · 退货破 35% 渠道全线崩盘', tone: 'cataclysm', epilogue: '拖延回应叠加嘴硬声明彻底激怒全网，退货率暴涨引发主播集体解约与平台降权。' },
        { badge: '元气大伤线', title: '勉强止损 · 销量腰斩进入半年恢复期', tone: 'twist', epilogue: '中途修正态度保住基本盘，但核心大单品口碑受损严重，需要长期低利润修复。' },
        { badge: '竞品收割线', title: '流量外溢 · 竞品借势抢走核心份额', tone: 'dystopia', epilogue: '虽然未彻底关店，但原忠实客群在 72 小时混乱期内被竞品低价承接。' },
      ],
      source: 'local',
    };
  }

  // 3. Career / Startup Pivot Archetype
  if (isCareer) {
    const runwayMonths = parsed.months ?? 8;
    const cashWan = parsed.cashWan ?? 20;
    return {
      title: `${firstClause.slice(0, 14)} · 转型风险推演`,
      hookHeadline: `存款够撑 ${runwayMonths} 个月：现在直接裸辞转型，还是先副业验证跑通首单？`,
      subtitle: cleanNews.slice(0, 110),
      userQuestion: cleanQ,
      tippingSummary: `个人现金流红线：若前 ${Math.max(3, Math.floor(runwayMonths * 0.6))} 个月未能跑通稳定收入，焦虑上升会迫使你在低谷期折价回流职场。`,
      keyParams: [
        { id: 'runway_months', label: '存款可支撑月数', unit: '个月', value: runwayMonths, min: 2, max: 36, step: 1, direction: 1, inferredFromPrompt: parsed.months !== null, hint: '安全垫越厚，越能扛住前 3~6 个月零收入冷启动期' },
        { id: 'cash_wan', label: '可动用启动/生活资金', unit: '万元', value: cashWan, min: 3, max: 150, step: 5, direction: 1, inferredFromPrompt: parsed.cashWan !== null, hint: '决定试错次数与心理底气' },
        { id: 'first_rev_months', label: '预计跑通首笔稳定收入周期', unit: '个月', value: 4, min: 1, max: 12, step: 1, direction: -1, inferredFromPrompt: false, hint: '变现越慢，现金消耗与家庭焦虑越大' },
        { id: 'market_heat', label: '目标赛道竞争拥挤度', unit: '%', value: 62, min: 20, max: 95, step: 5, direction: -1, inferredFromPrompt: false, hint: '赛道越卷，冷启动获客成本越高' },
      ],
      quickFacts: [
        { tag: '现实约束', title: `现金安全垫 ${runwayMonths} 个月`, detail: cleanNews.slice(0, 42) },
        { tag: '隐性变量', title: '变现速度 vs 焦虑消耗', detail: '家庭支持度、首单验证周期与赛道内卷程度决定成败' },
        { tag: '决策诉求', title: '裸辞冲刺还是带薪过渡？', detail: cleanQ.slice(0, 42), highlight: true },
      ],
      factions: [
        { id: 'self_execution', name: '个人执行力与差异化技能', shortName: '个人破局力', role: '快速做出 MVP、拿到真实付费用户与正反馈的核心引擎。', isChallenger: false },
        { id: 'support_network', name: '家庭支持与行业人脉资源', shortName: '支持与人脉', role: '提供情绪托底、种子客户介绍与退路保障的关键缓冲垫。', isChallenger: false },
        { id: 'cash_burn', name: '月度固定生活开支与焦虑消耗', shortName: '现金流压力', role: '每个月无情倒计时的房租/房贷与机会成本压力。', isChallenger: true },
        { id: 'market_competition', name: '赛道同质化竞争与流量门槛', shortName: '市场内卷', role: '大厂与同类竞争者抬高获客门槛，拉长冷启动变现周期。', isChallenger: true },
      ],
      relationships: [
        { id: 'rel_1', fromActor: '家庭与伴侣预期', toActor: '个人破局力', kind: 'ally', label: '初期理解支持', flippedLabel: '焦虑施压催找班', flipHint: '存款消耗过半仍无正向现金流时，家庭压力急剧放大' },
        { id: 'rel_2', fromActor: '首批种子付费客户', toActor: '个人破局力', kind: 'swing', label: '观望试用', flippedLabel: '口碑转介绍爆发', flipHint: '一旦解决真实刚需，口碑裂变会大幅缩短变现周期' },
        { id: 'rel_3', fromActor: '月度现金流倒计时', toActor: '个人策略选择', kind: 'leverage', label: '时间窗口倒逼', flippedLabel: '动作变形急功近利', flipHint: '剩余安全垫不足 3 个月时极易被迫接低价单或放弃' },
        { id: 'rel_4', fromActor: '行业老同事与社群', toActor: '支持与人脉', kind: 'dependent', label: '弱连接互助', flippedLabel: '提供首单或内推退路', flipHint: '持续公开输出作品能把弱连接转化为商业机会' },
      ],
      levers: [
        { shortCode: '首单', name: '付费 MVP 与首笔正现金流', holderName: '个人破局力', description: '跑通从 0 到 1 的真实收款，是击碎焦虑与验证方向的最硬筹码。' },
        { shortCode: '安全垫', name: `${runwayMonths}个月存款与低消耗模式`, holderName: '支持与人脉', description: '通过压缩非必要开支延长容错周期，避免倒在黎明前。' },
        { shortCode: '焦虑', name: '空窗期消耗与获客瓶颈', holderName: '现金流压力', description: '持续蚕食耐心与存款的刚性时间压力。' },
      ],
      outcomes: [
        { badge: '成功破局线', title: '跑通稳定现金流 · 成功转型独立/新赛道', tone: 'utopia', epilogue: '在存款见底前跑通核心产品或高价值技能变现，实现正向现金流与自由度双赢。' },
        { badge: '折价回流线', title: '存款见底焦虑爆发 · 被迫折价重返职场', tone: 'cataclysm', epilogue: '低估了冷启动获客周期，安全垫耗尽后只能匆忙求职，反而丧失了原本的议价权。' },
        { badge: '副业稳渡线', title: '转为轻资产兼职/顾问 · 边稳收入边试错', tone: 'twist', epilogue: '及时止损调整节奏，先靠外包/顾问保住月收入，再稳步孵化长期项目。' },
        { badge: '低谷拉锯线', title: '勉强温饱 · 陷入高投入低回报拉锯战', tone: 'dystopia', epilogue: '虽未彻底失败，但受制于赛道内卷长期处于勉强覆盖开支的疲惫状态。' },
      ],
      source: 'local',
    };
  }

  // 4. Tariff / Macro Policy / Supply Chain Archetype
  if (isTariff) {
    return {
      title: `${firstClause.slice(0, 16)} · 博弈推演`,
      hookHeadline: cleanQ.length <= 42 ? cleanQ : `${firstClause.slice(0, 16)}后，局势将走向妥协还是全面升级？`,
      subtitle: cleanNews.slice(0, 110),
      userQuestion: cleanQ,
      tippingSummary: '核心临界红线：当产业链成本与通胀反噬超过政策忍受上限，强硬派将被迫让步给出阶段性豁免；否则供应链将永久分流重构。',
      keyParams: [
        { id: 'tariff_intensity', label: '限制/关税冲击烈度', unit: '%', value: 65, min: 15, max: 100, step: 5, direction: -1, inferredFromPrompt: false, hint: '冲击越猛，短期资本市场波动与断供风险越高' },
        { id: 'lobby_strength', label: '产业巨头游说与稳盘力', unit: '分', value: 56, min: 20, max: 90, step: 5, direction: 1, inferredFromPrompt: false, hint: '直接影响争取关税豁免清单与缓冲期的概率' },
        { id: 'inflation_pain', label: '通胀/物价反噬敏感度', unit: '分', value: 60, min: 20, max: 95, step: 5, direction: 1, inferredFromPrompt: false, hint: '物价反噬越强，越容易倒逼政策层回到谈判桌' },
        { id: 'alt_supply_speed', label: '替代供应链切换速度', unit: '分', value: 48, min: 15, max: 90, step: 5, direction: -1, inferredFromPrompt: false, hint: '替代产能越快就位，原有格局越容易永久洗牌' },
      ],
      quickFacts: [
        { tag: '导火索', title: '政策/贸易冲击爆发', detail: cleanNews.slice(0, 42) },
        { tag: '二阶传导', title: '供应链与通胀承压', detail: '航运与关税成本沿上下游迅速传导至终端价格' },
        { tag: '核心悬念', title: '谈判妥协还是升级？', detail: cleanQ.slice(0, 42), highlight: true },
      ],
      factions: [
        { id: 'industry_giants', name: '跨国产业链与企业联盟', shortName: '产业链巨头', role: '力保全球产能交付与利润率，积极游说豁免与缓冲期。', isChallenger: false },
        { id: 'diplomatic_doves', name: '经贸谈判与稳增长协调派', shortName: '协调稳盘派', role: '寻求阶段性协议、配额豁免以稳住就业与市场。', isChallenger: false },
        { id: 'policy_hawks', name: '强硬政策与监管派', shortName: '强硬政策派', role: '以产业保护与安全为先，推动加码限制措施。', isChallenger: true },
        { id: 'macro_markets', name: '华尔街宏观做空与避险资本', shortName: '避险资本', role: '对冲通胀反弹与衰退预期，放大汇率与资产波动。', isChallenger: true },
      ],
      relationships: [
        { id: 'rel_1', fromActor: '跨国产业链联盟', toActor: '强硬政策派', kind: 'leverage', label: '游说博弈', flippedLabel: '被迫转移产能', flipHint: '限制压力突破 60% 时企业启动海外替代产能' },
        { id: 'rel_2', fromActor: '华尔街避险资本', toActor: '经贸协调派', kind: 'rival', label: '预期差施压', flippedLabel: '倒逼政策缓和', flipHint: '市场恐慌超过 62% 时迫使决策层释放稳市信号' },
        { id: 'rel_3', fromActor: '上游关键供应商', toActor: '跨国产业链联盟', kind: 'dependent', label: '长期锁单合作', flippedLabel: '提价与转单分流', flipHint: '供应链扰动超过 58% 时供应商重签分配条款' },
        { id: 'rel_4', fromActor: '消费者与通胀舆论', toActor: '强硬政策派', kind: 'swing', label: '观望物价影响', flippedLabel: '通胀反噬施压', flipHint: '成本外溢超过 65% 时舆论转向要求叫停升级' },
      ],
      levers: [
        { shortCode: '豁免', name: '关键行业豁免清单', holderName: '协调稳盘派', description: '决定核心企业能否在缓冲期内保住供应链与毛利率的关键政策筹码。' },
        { shortCode: '产能', name: '核心上游产能与航运运力', holderName: '产业链巨头', description: '决定短期是否出现断供与替代成本飙升的实体杠杆。' },
        { shortCode: '通胀', name: '大宗商品与汇率波动筹码', holderName: '避险资本', description: '放大全球资本市场恐慌情绪、倒逼政策转向的金融杠杆。' },
      ],
      outcomes: [
        { badge: '缓和协议线', title: '阶段性豁免达成 · 市场修复反弹', tone: 'utopia', epilogue: '在产业游说与通胀约束下，各方达成阶段性豁免与谈判框架，资产价格快速修复。' },
        { badge: '全面升级线', title: '限制连环加码 · 滞胀与资本寒冬', tone: 'cataclysm', epilogue: '强硬路线占据上风引发对等反制，全球风险资产重挫，资本开支进入冰冻期。' },
        { badge: '链条重构线', title: '供应链加速去单一化 · 区域洗牌', tone: 'twist', epilogue: '长期不确定性迫使跨国企业永久性转移产能，替代阵营借机重塑行业版图。' },
        { badge: '强监管常态线', title: '合规成本永久抬升 · 利润率重估', tone: 'dystopia', epilogue: '审查与配额制度成为长期新常态，行业进入高合规门槛的低增长周期。' },
      ],
      source: 'local',
    };
  }

  // 4.5. Dedicated Financial / Banking Liquidity & Corporate Markets Archetype (prevents flagship finance cases like SVB/Fed from dropping into general_fallback!)
  if (detectedDomain === 'finance_biz') {
    const isBankLiquidity = /银行|挤兑|流动性|存款|硅谷银行|svb|fdic|破产|美债|债市|bank\s*run|liquidity/i.test(`${cleanNews} ${cleanQ}`);
    const subject = firstClause.slice(0, 14) || (isBankLiquidity ? '银行流动性风波' : '商业财经博弈');
    if (isBankLiquidity) {
      return {
        domain: 'finance_biz',
        coverageLevel: 'specialized',
        title: `${subject} · 流动性挤兑推演`,
        hookHeadline: cleanQ.length <= 44 ? cleanQ : `${subject}：撑住挤兑等来收购兜底，还是现金耗竭遭监管接管？`,
        subtitle: '自动识别为【金融流动性与挤兑】垂类：围绕机构自救派、央行/监管稳市方、恐慌大额储户与做空评级机构构建四方模型。',
        userQuestion: cleanQ,
        tippingSummary: '流动性硬红线：一旦未投保大额储户的集中提款速度击穿可用现金与可抵押国债备付，即便长期资产账面尚可，也会在 48–72 小时内触发强制接管。',
        keyParams: [
          { id: 'cash_buffer', label: '即时可用现金安全垫', unit: '分', value: 42, min: 10, max: 95, step: 5, direction: 1, inferredFromPrompt: false, hint: '可用现金与流动性窗口额度越厚，扛住首波挤兑的能力越强' },
          { id: 'outflow_speed', label: '大额储户集中提款烈度', unit: '分', value: 72, min: 15, max: 95, step: 5, direction: -1, inferredFromPrompt: false, hint: '创投/机构储户羊群效应越强，单日现金流出越快' },
          { id: 'central_backstop', label: '央行与监管兜底意愿', unit: '分', value: 58, min: 15, max: 95, step: 5, direction: 1, inferredFromPrompt: false, hint: '越早释放流动性工具或全额存款保障，越容易切断挤兑传染' },
          { id: 'bond_loss_pressure', label: '长债浮亏与评级下调压力', unit: '分', value: 66, min: 15, max: 95, step: 5, direction: -1, inferredFromPrompt: false, hint: '利率抬升导致的账面浮亏越大，股权融资越容易流产' },
        ],
        quickFacts: [
          { tag: '流动性警报', title: subject.slice(0, 14), detail: cleanNews.slice(0, 42) },
          { tag: '挤兑传导', title: '储户恐慌 × 评级下调', detail: '未投保大额存款触发「先撤者生」的踩踏博弈' },
          { tag: '核心悬念', title: '收购自救还是监管接管？', detail: cleanQ.slice(0, 42), highlight: true },
        ],
        factions: [
          { id: 'bank_mgmt', name: '机构管理层与承销自救派', shortName: '机构自救派', role: '紧急推进增发融资、安抚大储户并寻找白衣骑士大行并购止血。', isChallenger: false },
          { id: 'central_regulators', name: '央行与金融监管稳市方', shortName: '央行/监管', role: '权衡道德风险与系统性传染，手握流动性窗口与强制接管权。', isChallenger: false },
          { id: 'panic_depositors', name: '创投社群与未投保储户', shortName: '挤兑储户潮', role: '在社群预警共振下通过线上渠道发起集中提款，直接冲击现金底线。', isChallenger: true },
          { id: 'shorts_ratings', name: '做空机构与信用评级机构', shortName: '空头/评级', role: '紧盯长债浮亏与资本充足率，连环下调评级并放大板块做空抛压。', isChallenger: true },
        ],
        relationships: [
          { id: 'rel_1', fromActor: '创投社群与大储户', toActor: '机构自救派', kind: 'leverage', label: '脆弱信任维系', flippedLabel: '集中电汇踩踏', flipHint: '股价暴跌或融资受阻时，储户瞬间转向「先撤为敬」' },
          { id: 'rel_2', fromActor: '央行与监管稳市方', toActor: '机构自救派', kind: 'rival', label: '道德风险观望', flippedLabel: '启动紧急兜底/接管', flipHint: '一旦传染威胁扩散至区域银行板块，监管迅速强力介入' },
          { id: 'rel_3', fromActor: '空头与信用评级', toActor: '创投社群与大储户', kind: 'leverage', label: '下调评级放大恐慌', flippedLabel: '触发全面挤兑共振', flipHint: '信用评级下调往往直接击穿大储户最后心理防线' },
          { id: 'rel_4', fromActor: '大型商业银行', toActor: '机构自救派', kind: 'swing', label: '折价尽调观望', flippedLabel: '白衣骑士收购或放弃', flipHint: '仅在央行兜底部分浮亏时大行才愿周末出手接盘' },
        ],
        levers: [
          { shortCode: '备付', name: '即时可用现金与抵押窗口', holderName: '机构自救派', description: '决定能否撑过首轮 48 小时提款洪峰的物理生命线。' },
          { shortCode: '兜底', name: '央行紧急流动性与接管权', holderName: '央行/监管', description: '决定挤兑是否演变为系统性区域银行多米诺骨牌的制度阀门。' },
          { shortCode: '电汇', name: '大额未投保存款撤资洪峰', holderName: '挤兑储户潮', description: '数字银行时代瞬间抽干现金储备的羊群冲击源。' },
        ],
        outcomes: [
          { badge: '监管接管线', title: '现金备付枯竭 · 监管闪电解管', tone: 'cataclysm', epilogue: '集中提款在短窗口内抽干可用现金，市场化融资流产，监管机构迅速宣布关闭并接管。' },
          { badge: '收购自救线', title: '白衣骑士并购 · 挤兑惊险止血', tone: 'utopia', epilogue: '在流动性彻底耗竭前，大型商业银行或财团完成折价并购并注资稳住储户信心。' },
          { badge: '系统传染线', title: '区域银行多米诺 · 央行全面救市', tone: 'dystopia', epilogue: '恐慌外溢至同类机构与信用市场，迫使央行紧急推出跨周末全额流动性兜底工具。' },
          { badge: '折价重组线', title: '股权大幅稀释 · 勉强保牌重组', tone: 'twist', epilogue: '原股东权益大幅受损，但在严苛监管与战略注资下避免了直接破产清算。' },
        ],
        source: 'local',
      };
    }

    return {
      domain: 'finance_biz',
      coverageLevel: 'specialized',
      title: `${subject} · 商业与市场博弈`,
      hookHeadline: cleanQ.length <= 44 ? cleanQ : `${subject}：基本面稳盘修复，还是估值杀跌与格局洗牌？`,
      subtitle: '自动识别为【商业财经与市场】垂类：围绕核心企业/政策方、机构股东与大客户、市场空头/竞对以及监管与宏观约束构建四方推演。',
      userQuestion: cleanQ,
      tippingSummary: '商业与市场临界线：现金流/业绩基本盘决定估值下限，但真正触发趋势反转的是「机构资金预期差 × 监管或利率拐点」的共振。',
      keyParams: [
        { id: 'fundamentals', label: '核心业绩与现金流底盘', unit: '分', value: 58, min: 15, max: 95, step: 5, direction: 1, inferredFromPrompt: false, hint: '盈利与现金流越稳健，扛住市场质疑与周期波动的能力越强' },
        { id: 'market_pressure', label: '市场抛压与竞争冲击烈度', unit: '分', value: 56, min: 15, max: 95, step: 5, direction: -1, inferredFromPrompt: false, hint: '空头押注、竞品抢单或宏观利率收紧越猛，短期承压越重' },
        { id: 'institutional_trust', label: '大客户与机构投资人信心', unit: '%', value: 56, min: 15, max: 95, step: 5, direction: 1, inferredFromPrompt: false, hint: '机构共识是防止踩踏式估值杀跌的关键锚点' },
        { id: 'policy_headwind', label: '监管审查与宏观逆风', unit: '分', value: 52, min: 15, max: 95, step: 5, direction: -1, inferredFromPrompt: false, hint: '反垄断、利率或贸易约束越强，不确定性折价越高' },
      ],
      quickFacts: [
        { tag: '市场焦点', title: subject.slice(0, 14), detail: cleanNews.slice(0, 42) },
        { tag: '博弈核心', title: '基本面业绩 × 预期差定价', detail: '企业/政策方、机构股东、空头竞对与监管进入四方博弈' },
        { tag: '推演目标', title: '稳盘修复还是格局洗牌？', detail: cleanQ.slice(0, 42), highlight: true },
      ],
      factions: [
        { id: 'core_enterprise', name: '核心企业与管理稳盘方', shortName: '核心稳盘方', role: '依托核心产品力、业绩指引与战略调整稳住市场信心。', isChallenger: false },
        { id: 'clients_institutions', name: '机构股东与核心大客户', shortName: '机构/大客户', role: '掌握订单与长线资本筹码，在基本面兑现前保持审慎评估。', isChallenger: false },
        { id: 'shorts_rivals', name: '华尔街空头与行业竞对', shortName: '空头/竞对', role: '放大估值泡沫或治理风险，趁势抢占市场份额与定价权。', isChallenger: true },
        { id: 'macro_regulators', name: '宏观利率与监管审查方', shortName: '宏观/监管', role: '通过利率路径、合规审查与行业政策改写整体风险溢价。', isChallenger: true },
      ],
      relationships: [
        { id: 'rel_1', fromActor: '机构股东与大客户', toActor: '核心稳盘方', kind: 'leverage', label: '业绩指引绑定', flippedLabel: '削减订单与仓位', flipHint: '核心指标不及预期时，机构资金与客户迅速转向观望减仓' },
        { id: 'rel_2', fromActor: '空头与行业竞对', toActor: '宏观与监管方', kind: 'leverage', label: '借势放大风险溢价', flippedLabel: '形成戴维斯双杀', flipHint: '宏观逆风叠加治理质疑时，抛售情绪会沿产业链放大' },
        { id: 'rel_3', fromActor: '核心稳盘方', toActor: '行业生态伙伴', kind: 'ally', label: '供应链协同锁单', flippedLabel: '多源备胎分流', flipHint: '不确定性拉长后，下游大客户启动替代方案对冲单一依赖' },
        { id: 'rel_4', fromActor: '宏观与监管方', toActor: '市场风险偏好', kind: 'swing', label: '政策信号引导', flippedLabel: '窗口转向促成修复', flipHint: '政策边际缓和或靴子落地时，风险偏好快速回暖' },
      ],
      levers: [
        { shortCode: '指引', name: '财报业绩与现金流指引', holderName: '核心稳盘方', description: '决定市场信心能否迅速止跌企稳的核心硬指标。' },
        { shortCode: '订单', name: '机构持仓与大客户采购单', holderName: '机构/大客户', description: '决定估值锚点与营收兑现节奏的决定性商业筹码。' },
        { shortCode: '溢价', name: '做空仓位与监管政策风向', holderName: '空头/竞对', description: '持续左右短期波动率与估值折价幅度的外部压强。' },
      ],
      outcomes: [
        { badge: '稳盘修复线', title: '基本面兑现 · 预期反转估值修复', tone: 'utopia', epilogue: '核心业绩与关键处置超预期落地，机构信心迅速回归，风险溢价明显收敛。' },
        { badge: '持续杀跌线', title: '预期差扩大 · 估值重估持续承压', tone: 'cataclysm', epilogue: '多重逆风叠加导致业绩与信心双双失守，市场进入漫长出清与杀估值周期。' },
        { badge: '折中调整线', title: '战略收缩妥协 · 温和消化风险', tone: 'twist', epilogue: '核心方主动下调资本开支或让步整改，以短期增速换取长期现金流安全。' },
        { badge: '格局分流线', title: '竞争替代提速 · 行业份额重排', tone: 'dystopia', epilogue: '不确定性窗口给了替代方案与竞对追赶机会，原有垄断溢价被永久压缩。' },
      ],
      source: 'local',
    };
  }

  // 5. General Universal Decision Archetype (100% domain-neutral — honestly flagged as 'general_fallback'!)
  return {
    domain: detectedDomain,
    coverageLevel: 'general_fallback',
    title: `${firstClause.slice(0, 16)} · 因果推演`,
    hookHeadline: cleanQ.length <= 42 ? cleanQ : `${firstClause.slice(0, 16)}：局势将走向哪种终局？`,
    subtitle: cleanNews.slice(0, 110),
    userQuestion: cleanQ,
    tippingSummary: '核心临界红线：当外部质疑/冲击压力突破核心主导方的承载上限时，关键中立裁判与摇摆群体会迅速转向并放大连锁后果。',
    keyParams: [
      { id: 'resource_buf', label: '核心主导方的资源与信誉底盘', unit: '分', value: 55, min: 15, max: 95, step: 5, direction: 1, inferredFromPrompt: false, hint: '底盘与容错空间越厚，扛住前期质疑和冲击的能力越强' },
      { id: 'shock_level', label: '外部冲击与反对声浪烈度', unit: '分', value: 58, min: 15, max: 95, step: 5, direction: -1, inferredFromPrompt: false, hint: '冲击越猛，局势滑向失稳或倒逼改变的速度越快' },
      { id: 'ally_cohesion', label: '内部阵营与支持者凝聚度', unit: '%', value: 60, min: 15, max: 95, step: 5, direction: 1, inferredFromPrompt: false, hint: '凝聚度越高，越不容易在半途发生内部倒戈与分化' },
      { id: 'time_window', label: '关键处置与博弈时间窗口', unit: '周', value: 12, min: 2, max: 36, step: 2, direction: 1, inferredFromPrompt: false, hint: '时间窗口越宽裕，越有机会通过调整方案迎来局势转机' },
    ],
    quickFacts: [
      { tag: '事件起点', title: firstClause.slice(0, 12), detail: cleanNews.slice(0, 42) },
      { tag: '多方博弈', title: '四大利益群体进入拉锯', detail: '主导方、关键摇摆/裁判方、外部施压方与替代选项展开角力' },
      { tag: '你的核心诉求', title: '寻找关键胜负手', detail: cleanQ.slice(0, 42), highlight: true },
    ],
    factions: [
      { id: 'core_stabilizers', name: '核心主导与稳盘阵营', shortName: '核心主导方', role: '力主迅速稳住基本盘、修复信任并维持现有路线运转。', isChallenger: false },
      { id: 'swing_arbiter', name: '关键中立裁判与摇摆决策方', shortName: '中立裁判方', role: '权衡利弊与合法性的关键中间派，其倒戈方向往往一锤定音。', isChallenger: false },
      { id: 'external_pressure', name: '外部施压与反对质疑阵营', shortName: '反对施压方', role: '聚焦核心痛点持续加码问责与对抗，试图迫使原有格局改变。', isChallenger: true },
      { id: 'rivals_alternatives', name: '外围公众舆论与替代选项方', shortName: '舆论/替代方', role: '放大传播声浪或提供替代出路，决定事件是否发生结构性分流。', isChallenger: true },
    ],
    relationships: [
      { id: 'rel_1', fromActor: '中立裁判方', toActor: '核心主导方', kind: 'leverage', label: '条件观望评估', flippedLabel: '倒戈要求实质整改', flipHint: '核心问题久拖不决时，中立裁判方会转向要求换人或改制' },
      { id: 'rel_2', fromActor: '核心支持群体', toActor: '核心主导方', kind: 'dependent', label: '信任共识绑定', flippedLabel: '失望流失转向替代方', flipHint: '若回应方式与预期严重背离，原有支持盘会迅速松动' },
      { id: 'rel_3', fromActor: '反对施压方', toActor: '舆论/替代方', kind: 'leverage', label: '情绪与议题共振', flippedLabel: '引发全网连锁施压', flipHint: '争议突破临界点后会迅速破圈，大幅抬高维持现状的代价' },
      { id: 'rel_4', fromActor: '内部执行骨干', toActor: '中立裁判方', kind: 'swing', label: '观望路线前景', flippedLabel: '公开表态促成折中', flipHint: '僵局拉长后，内部务实派倾向推动妥协方案尽早收场' },
    ],
    levers: [
      { shortCode: '裁决', name: '关键规则解释与最终决策权', holderName: '中立裁判方', description: '决定最终路线选择与妥协条件的核心制度筹码。' },
      { shortCode: '底盘', name: '核心实力与基本盘信任度', holderName: '核心主导方', description: '对冲外部质疑、稳住内部军心与执行力的硬筹码。' },
      { shortCode: '施压', name: '外部反对声浪与替代方案吸引力', holderName: '反对施压方', description: '持续放大变革压力、考验原系统承压极限的关键杠杆。' },
    ],
    outcomes: [
      { badge: '稳盘修复线', title: '及时回应达成共识 · 局势企稳过关', tone: 'utopia', epilogue: '主导方在关键窗口赢得中立裁判与基本盘支持，风波顺利平息。' },
      { badge: '失稳出局线', title: '压力击穿红线 · 原有格局被迫洗牌', tone: 'cataclysm', epilogue: '外部施压叠加内部松动击穿承载极限，原主导路线提前终结。' },
      { badge: '妥协折中线', title: '各方让步达成新平衡 · 方案温和调整', tone: 'twist', epilogue: '为避免两败俱伤，多方在中立裁判斡旋下接受折中整改方案。' },
      { badge: '分流重构线', title: '长期僵持引发分流 · 替代格局成型', tone: 'dystopia', epilogue: '漫长拉锯消耗了原有信任红利，替代方案与新规则趁势接管局面。' },
    ],
    source: 'local',
  };
}

/**
 * Stage 1: Accepts a SHORT 1-2 sentence real user dilemma + optional question,
 * extracts editable physical/numeric sliders (pre-filled with parsed values & sensible defaults)
 * + hidden stakeholder relationships for 15-second human confirmation.
 */
export async function extractStakeholderBlueprint(
  newsText: string,
  userQuestion: string,
  llmConfig: LLMConfig,
  evidenceItems?: ResearchEvidenceItem[],
  extractedEntities?: string[]
): Promise<StakeholderBlueprint> {
  const local = buildLocalBlueprintFromNews(newsText, userQuestion);
  if (!local.domain) local.domain = detectTopicDomain(newsText + ' ' + userQuestion);
  if (!local.coverageLevel) local.coverageLevel = 'specialized';
  if (evidenceItems) local.evidenceItems = evidenceItems;
  if (extractedEntities) local.extractedEntities = extractedEntities;

  if (!isLLMConfigured(llmConfig)) {
    return local;
  }

  const evidenceBlock =
    evidenceItems && evidenceItems.length > 0
      ? `\n\n【多渠道实时检索到的公开情报与实体档案（共 ${evidenceItems.filter((e) => e.included).length} 条，请充分交叉印证并用于设定势力权重与关键参数）】\n${evidenceItems
          .filter((e) => e.included)
          .slice(0, 16)
          .map((e, i) => `${i + 1}. [${e.angle}/${e.source} · ${e.publishedAt}${e.isAuthority ? ' · 权威' : ''}] ${e.title} — ${e.snippet}`)
          .join('\n')}`
      : '';

  const systemPrompt = `你是资深复杂系统与商业决策建模师。用户通常只会输入 1~2 句很短的大白话诉求（不会写长篇大论）。
请你：
1. 智能识别用户诉求背后的 4 个最关键的「可量化物理/财务硬参数」（如果用户提到了具体数字，必须原样保留；未提到的自动补全合理行业参考默认值，供用户拖动滑块微调）；
2. 深挖背后的 4 大利益阵营与 4~5 条隐性人物/机构关系及倒戈红线；
3. 给出 1 句小学数学就能看懂的「临界红线总结（tippingSummary）」。

严格只输出纯 JSON：
{
  "title": "16字内案件标题",
  "hookHeadline": "32字内悬念标题",
  "subtitle": "80字内背景摘要",
  "tippingSummary": "60字内大白话临界红线公式",
  "keyParams": [
    { "id": "snake_case", "label": "10字内参数名", "unit": "单位如万元/元/小时/%", "value": 25, "min": 5, "max": 100, "step": 5, "direction": 1, "hint": "25字内作用说明" }
  ],
  "quickFacts": [
    { "tag": "6字标签", "title": "10字标题", "detail": "28字内事实" },
    { "tag": "6字标签", "title": "10字标题", "detail": "28字内事实" },
    { "tag": "6字标签", "title": "10字标题", "detail": "28字内悬念", "highlight": true }
  ],
  "factions": [
    { "id": "snake_case", "name": "12字内全称", "shortName": "5字内简称", "role": "40字内利益诉求", "isChallenger": false }
  ],
  "relationships": [
    { "id": "rel_1", "fromActor": "人物或机构A", "toActor": "人物或机构B", "kind": "ally|rival|leverage|dependent|swing", "label": "8字内当前关系", "flippedLabel": "8字内倒戈后状态", "flipHint": "25字内倒戈触发条件" }
  ],
  "levers": [
    { "shortCode": "2-3字", "name": "12字内关键筹码", "holderName": "初始持有者", "description": "40字内作用" }
  ],
  "outcomes": [
    { "badge": "6字内标签", "title": "16字内终局标题", "epilogue": "70字内推演结语", "tone": "utopia|cataclysm|twist|dystopia" }
  ]
}
注意：direction 为 1 表示该数值越大越有利于正面/稳盘结局，-1 表示数值越大风险越高。factions 恰好 4 个，levers 3 个，outcomes 4 个，keyParams 4 个。`;

  try {
    const raw = await chatCompletion(
      llmConfig,
      [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: `【用户短句描述】\n${newsText}\n\n【补充诉求】\n${userQuestion || '帮我推演不同选择的结果概率和关键红线'}${evidenceBlock}` },
      ],
      { jsonMode: true, temperature: 0.5, maxTokens: 2600 }
    );
    const obj = parseJsonObject(raw) as Partial<StakeholderBlueprint>;
    if (!Array.isArray(obj.factions) || obj.factions.length < 3 || !Array.isArray(obj.outcomes) || obj.outcomes.length < 3) {
      return local;
    }

    const keyParams: BlueprintParam[] =
      Array.isArray(obj.keyParams) && obj.keyParams.length >= 2
        ? obj.keyParams.slice(0, 5).map((p, idx) => {
            const val = Number(p.value);
            const min = Number(p.min);
            const max = Number(p.max);
            const safeMin = Number.isFinite(min) ? min : 0;
            const safeMax = Number.isFinite(max) && max > safeMin ? max : safeMin + 100;
            const safeVal = Number.isFinite(val) ? Math.max(safeMin, Math.min(safeMax, val)) : (safeMin + safeMax) * 0.5;
            return {
              id: `param_${idx + 1}`,
              label: String(p.label || `关键参数 ${idx + 1}`).slice(0, 16),
              unit: String(p.unit || '').slice(0, 8),
              value: safeVal,
              min: safeMin,
              max: safeMax,
              step: Number.isFinite(Number(p.step)) && Number(p.step) > 0 ? Number(p.step) : 1,
              direction: p.direction === -1 ? -1 : 1,
              hint: String(p.hint || '影响推演概率的核心量化约束').slice(0, 60),
            };
          })
        : local.keyParams;

    return {
      title: String(obj.title || local.title).slice(0, 32),
      hookHeadline: String(obj.hookHeadline || local.hookHeadline).slice(0, 64),
      subtitle: String(obj.subtitle || local.subtitle).slice(0, 115),
      userQuestion: userQuestion || local.userQuestion,
      tippingSummary: String(obj.tippingSummary || local.tippingSummary).slice(0, 140),
      keyParams,
      quickFacts: Array.isArray(obj.quickFacts) && obj.quickFacts.length >= 2 ? obj.quickFacts.slice(0, 3) : local.quickFacts,
      factions: obj.factions.slice(0, 4).map((f, idx) => ({
        id: `fac_${idx + 1}`,
        name: String(f.name || local.factions[idx]?.name || `阵营${idx + 1}`).slice(0, 24),
        shortName: String(f.shortName || local.factions[idx]?.shortName || `方${idx + 1}`).slice(0, 8),
        role: String(f.role || '关键利益相关方').slice(0, 100),
        isChallenger: Boolean(f.isChallenger ?? idx >= 2),
      })),
      relationships:
        Array.isArray(obj.relationships) && obj.relationships.length >= 2
          ? obj.relationships.slice(0, 6).map((r, idx) => ({
              id: `rel_${idx + 1}`,
              fromActor: String(r.fromActor || '相关方A').slice(0, 30),
              toActor: String(r.toActor || '相关方B').slice(0, 30),
              kind: (['ally', 'rival', 'leverage', 'dependent', 'swing'].includes(r.kind) ? r.kind : 'leverage') as RelationKind,
              label: String(r.label || '利益博弈').slice(0, 20),
              flippedLabel: String(r.flippedLabel || '立场反转').slice(0, 20),
              flipHint: String(r.flipHint || '压力突破阈值时触发倒戈').slice(0, 60),
            }))
          : local.relationships,
      levers:
        Array.isArray(obj.levers) && obj.levers.length >= 2
          ? obj.levers.slice(0, 3).map((l, idx) => ({
              shortCode: String(l.shortCode || `筹${idx + 1}`).slice(0, 4),
              name: String(l.name || `核心筹码${idx + 1}`).slice(0, 24),
              holderName: String(l.holderName || '初始持有方').slice(0, 16),
              description: String(l.description || '关键博弈杠杆').slice(0, 110),
            }))
          : local.levers,
      outcomes: obj.outcomes.slice(0, 4).map((o, idx) => ({
        badge: String(o.badge || `终局${idx + 1}`).slice(0, 14),
        title: String(o.title || `演化终局${idx + 1}`).slice(0, 30),
        epilogue: String(o.epilogue || '在多方博弈与随机冲击后，局势锁定于该终局。').slice(0, 200),
        tone: (['utopia', 'cataclysm', 'twist', 'dystopia'].includes(o.tone) ? o.tone : (['utopia', 'cataclysm', 'twist', 'dystopia'][idx % 4])) as BlueprintOutcome['tone'],
      })),
      domain: local.domain,
      coverageLevel: 'specialized',
      evidenceItems,
      extractedEntities,
      source: 'ai',
    };
  } catch {
    return local;
  }
}

/**
 * Stages 2 & 3: Compiles the human-approved StakeholderBlueprint (INCLUDING the user's slider parameter values!)
 * into a 100% AST-valid WorldScenario v2.0 + runs the automated 40-seed Monte Carlo Quality Gate.
 */
export function compileBlueprintWithQualityGate(
  blueprint: StakeholderBlueprint,
  options?: ScenarioQualityGateOptions
): ScenarioQualityGateResult {
  const palette = ['#10b981', '#38bdf8', '#f43f5e', '#f59e0b'];
  const now = new Date();

  // Compute aggregate physical parameter pressure shift (-1..+1) from the user's slider settings!
  let positiveScore = 0;
  for (const p of blueprint.keyParams) {
    const span = Math.max(0.0001, p.max - p.min);
    const norm = (p.value - p.min) / span; // 0..1
    const centered = (norm - 0.5) * 2; // -1..+1
    positiveScore += centered * p.direction;
  }
  const avgShift = blueprint.keyParams.length > 0 ? positiveScore / blueprint.keyParams.length : 0; // -1..+1

  // Also factor included live research evidence stance (weighted by authority) into initial faction balance!
  const includedEvidence = (blueprint.evidenceItems ?? []).filter((e) => e.included);
  const stabilizeWeight = includedEvidence
    .filter((e) => e.stance === 'stabilize')
    .reduce((sum, e) => sum + (e.isAuthority ? 1.5 : 1), 0);
  const pressureWeight = includedEvidence
    .filter((e) => e.stance === 'pressure')
    .reduce((sum, e) => sum + (e.isAuthority ? 1.5 : 1), 0);
  const totalEvidenceWeight = stabilizeWeight + pressureWeight;
  const normalizedEvidenceTilt =
    totalEvidenceWeight > 0 ? (stabilizeWeight - pressureWeight) / Math.max(4, totalEvidenceWeight) : 0;
  const evidenceBias = Math.round(Math.max(-9, Math.min(9, normalizedEvidenceTilt * 10)));

  const powerBias = Math.round(avgShift * 14) + evidenceBias; // shifts initial faction balance physically!
  const meterBias = Math.round(avgShift * 10) + Math.round(evidenceBias * 0.6);

  const clampNum = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

  const factions = blueprint.factions.slice(0, 4).map((f, idx) => ({
    id: `fac_${idx + 1}`,
    name: f.name,
    shortName: f.shortName,
    color: palette[idx % palette.length],
    isHidden: idx >= 2 ? true : f.isChallenger,
    description: f.role,
    initialPower:
      idx === 0
        ? clampNum(52 + powerBias, 24, 80)
        : idx === 1
          ? clampNum(48 + Math.round(powerBias * 0.4), 24, 78)
          : idx === 2
            ? clampNum(52 - powerBias, 24, 82)
            : clampNum(46 - Math.round(powerBias * 0.5), 24, 78),
    aggressiveness: [0.64, 0.48, 0.84, 0.72][idx] ?? 0.65,
  }));

  factions[0].isHidden = false;
  if (factions.length >= 2) factions[factions.length - 1].isHidden = true;

  const f1 = factions[0].id;
  const f2 = factions[1]?.id ?? f1;
  const f3 = factions[2]?.id ?? f1;
  const f4 = factions[3]?.id ?? f3;

  const domain: TopicDomain = blueprint.domain ?? detectTopicDomain(`${blueprint.title} ${blueprint.subtitle} ${blueprint.userQuestion}`);

  // Domain-authentic tactical nodes, layer labels, and shock cards (ZERO finance/cost leakage onto movies, politics, or geopolitics!)
  const domainTemplates: Record<
    TopicDomain,
    {
      nodeNames: [string, string, string, string, string, string, string, string];
      surfaceLabel: string;
      shadowLabel: string;
      eraTag: string;
      shocks: Array<{ title: string; tag: string; desc: string }>;
      newsPositive: string;
      newsNegative: string;
    }
  > = {
    media_launch: {
      nodeNames: [
        'IP核心预售票仓',
        '院线排片与IMAX中枢',
        '首映口碑与社媒池',
        '同档期竞品战区',
        '一线城市高票房区',
        '下沉市场路人盘',
        '宣发与话题热度引擎',
        '海外同步票房大盘',
      ],
      surfaceLabel: '票房与排片网络',
      shadowLabel: '口碑滑坡与分流热力',
      eraTag: '票房口碑建模',
      shocks: [
        { title: '首映口碑超预期 · 路人自来水破圈', tag: '口碑破圈', desc: '首波观众评分走高引发全网安利，次周排片与上座率逆势攀升。' },
        { title: '天价票争议与差评发酵 · 次周跳水', tag: '口碑反噬', desc: '高票价叠加剧情争议引发吐槽热搜，路人观望导致次周跌幅扩大。' },
        { title: '院线紧急加排黄金场与IMAX场次', tag: '排片加持', desc: '高上座率促使全国院线倾斜黄金场次，进一步放大吸金效率。' },
        { title: '同档期黑马竞品逆袭抢走排片', tag: '档期分流', desc: '同期高分新片口碑爆发，迅速分流家庭与泛路人观影预算。' },
      ],
      newsPositive: '票房快讯：首映口碑与上座率超出预期，路人破圈效应开始显现，次周排片稳中有升。',
      newsNegative: '院线预警：社媒吐槽与高票价争议升温，若上座率跌破红线，院线将下调次周黄金排片。',
    },
    sports_match: {
      nodeNames: [
        '主力攻防核心阵地',
        '教练战术与医疗中枢',
        '强敌正面交锋战区',
        '密集客场与体能考验区',
        '主场球迷与士气基地',
        '体育媒体与舆论广场',
        '青训与替补轮换线',
        '淘汰赛出线关键战区',
      ],
      surfaceLabel: '战术与阵容态势',
      shadowLabel: '伤病与舆论风险热力',
      eraTag: '体育竞技建模',
      shocks: [
        { title: '核心主力状态爆发 · 战术针对性奏效', tag: '临场爆发', desc: '关键战术调整彻底限制强敌核心，攻防效率大幅提升。' },
        { title: '主力遭遇伤病停赛 · 防线体能告急', tag: '伤病冲击', desc: '密集赛程引发关键位置减员，球队整体节奏陷入被动。' },
        { title: '教练组果断变阵激活奇兵替补', tag: '战术奇兵', desc: '临场换人打破场上僵局，重新夺回控球与心理主动权。' },
        { title: '关键判罚争议引爆更衣室与舆论波澜', tag: '临场变量', desc: '赛场内外争议叠加放大心态起伏，考验球队抗压底蕴。' },
      ],
      newsPositive: '赛况快讯：主力状态回暖叠加战术执行到位，球队在关键节点牢牢掌握主动权。',
      newsNegative: '赛场预警：体能消耗与外界质疑同步攀升，球队防线与更衣室心态面临严峻考验。',
    },
    consumer_tech: {
      nodeNames: [
        '旗舰新品与铁粉预售区',
        '供应链与线下渠道中枢',
        '数码/车评首测口碑池',
        '同价位友商狙击战区',
        '一二线核心体验门店',
        '社媒自来水种草广场',
        '工厂产能与交付保障线',
        '竞品降价截流渗透区',
      ],
      surfaceLabel: '销量与渠道网络',
      shadowLabel: '槽点与退单分流热力',
      eraTag: '新品上市建模',
      shocks: [
        { title: '头部实测体验封神 · 引发路人自来水锁单', tag: '口碑破圈', desc: '权威测评实测表现超出发布会预期，线下门店客流暴涨。' },
        { title: '首批品控吐槽叠加友商连夜降价狙击', tag: '竞品反噬', desc: '实测争议与竞品降价形成夹击，观望用户开始取消订单。' },
        { title: '工厂产线爬坡提速 · 交付周期大幅缩短', tag: '产能兑现', desc: '现货充足打消等待焦虑，把首发热度稳稳转化为真实销量。' },
        { title: '中期推出限时补贴权益重启增长曲线', tag: '权益加码', desc: '通过官方置换补贴与OTA升级有效拉回次月订单增速。' },
      ],
      newsPositive: '市场快讯：首批实测口碑与线下体验转化走强，新品订单保持稳健增长。',
      newsNegative: '渠道预警：友商降价截流叠加交付周期争议升温，观望用户转化节奏放缓。',
    },
    real_estate: {
      nodeNames: [
        '核心地段刚需改善区',
        '房贷政策与金融中枢',
        '二手高挂牌博弈片区',
        '宏观就业与预期风向标',
        '地铁学区优质次新盘',
        '中介带看与舆论情绪池',
        '新房高品质改善供给线',
        '远郊高库存承压片区',
      ],
      surfaceLabel: '供需与成交网络',
      shadowLabel: '库存与观望下行热力',
      eraTag: '楼市供需建模',
      shocks: [
        { title: '房贷利率下调叠加税费减免落地', tag: '政策托底', desc: '购房月供门槛明显降低，核心板块周末带看与成交量放量。' },
        { title: '片区二手挂牌激增引发以价换量', tag: '库存压制', desc: '急售房源不断刷新成交低价锚点，加剧买方观望情绪。' },
        { title: '核心地段租售比显现吸引长线承接', tag: '价值筑底', desc: '优质次新盘性价比凸显，改善与刚需资金开始有序入场。' },
        { title: '居民收入预期波动拉长市场筑底周期', tag: '预期扰动', desc: '中长期加杠杆意愿趋于谨慎，市场分化进一步加剧。' },
      ],
      newsPositive: '楼市动态：核心地段带看量与成交活跃度温和回升，市场信心边际修复。',
      newsNegative: '市场预警：高挂牌库存与观望情绪叠加，部分非核心板块价格继续承压。',
    },
    education_exam: {
      nodeNames: [
        '个人备考与提分阵地',
        '招录名额与政策中枢',
        '热门赛道内卷扎堆区',
        '外部就业周期风向标',
        '精准错峰选岗/择校池',
        '考友社区与信息差广场',
        '复试面试与能力储备线',
        'B方案调剂与备选通道',
      ],
      surfaceLabel: '备考与招录网络',
      shadowLabel: '内卷与淘汰风险热力',
      eraTag: '升学考录建模',
      shocks: [
        { title: '精准利用门槛条件避开死亡扎堆区', tag: '策略提效', desc: '合理选岗择校大幅压低真实竞争比，进面胜率显著跃升。' },
        { title: '热门赛道报考人数暴增拉高分数线', tag: '内卷升级', desc: '大批高分二战对手涌入，导致笔试容错空间大幅收窄。' },
        { title: '目标方向释放扩招或专项政策名额', tag: '名额红利', desc: '招录规模扩大缓解竞争压力，中上游考生上岸概率抬升。' },
        { title: '外部行业就业回暖分流摇摆竞争者', tag: '压力缓释', desc: '市场岗位机会增多，减少盲目跟风报考人数。' },
      ],
      newsPositive: '备考进展：复习效率与策略位次稳步提升，目标方向竞争态势趋于明朗。',
      newsNegative: '竞争预警：热门赛道扎堆热度攀升，备考节奏与止损策略面临关键考验。',
    },
    politics: {
      nodeNames: [
        '执政行政核心',
        '议会与司法裁决中枢',
        '在野反对阵营据点',
        '首都街头抗议广场',
        '关键摇摆选区',
        '主流媒体舆论场',
        '公务与建制执行体系',
        '国际盟友外交关切区',
      ],
      surfaceLabel: '政局权力网络',
      shadowLabel: '倒戈与抗议热力',
      eraTag: '政治治理建模',
      shocks: [
        { title: '执政方主动改组内阁释放妥协信号', tag: '政治妥协', desc: '通过让渡部分权力与调整人事，试图稳住党内摇摆议员票仓。' },
        { title: '执政党关键摇摆议员公开倒戈', tag: '阵营分裂', desc: '选区民意压力突破底线，关键少数表态支持反对派动议。' },
        { title: '司法/宪法机构加速公布关键审查进展', tag: '制度裁决', desc: '程序合法性审查进入实质阶段，大幅压缩各方拖延空间。' },
        { title: '大规模街头集会引爆全社会问责潮', tag: '民意施压', desc: '抗议声浪持续扩大并引发国际盟友高度关切，倒逼政局尽快出清。' },
      ],
      newsPositive: '政局动态：朝野沟通渠道重新开启，中立建制派推动有序协商稳住大局。',
      newsNegative: '政局警报：街头抗议与议会攻防骤然升级，关键摇摆票出现明显松动迹象。',
    },
    geopolitics: {
      nodeNames: [
        '核心战略决策中枢',
        '多边外交斡旋平台',
        '前线强硬对抗战区',
        '关键能源与海峡航道',
        '地区盟友安全支点',
        '国际舆论与安理会',
        '后勤与军事威慑基地',
        '全球能源外溢波及区',
      ],
      surfaceLabel: '地缘战略格局',
      shadowLabel: '冲突升级与外溢热力',
      eraTag: '地缘外交建模',
      shocks: [
        { title: '多边秘密外交突破 · 提出停火草案', tag: '外交降温', desc: '斡旋大国提出折中安全方案，各方开始评估体面降温窗口。' },
        { title: '前线误判越过红线 · 触发报复升级', tag: '军事升级', desc: '高烈度打击突破原有默契，报复循环显著推高全面冲突风险。' },
        { title: '关键航道受阻推高全球能源反噬', tag: '外溢冲击', desc: '航运与油价剧烈波动倒逼主要大国紧急介入调停护航。' },
        { title: '外部大国加码威慑与安全承诺', tag: '大国介入', desc: '强硬表态与兵力部署重塑各方对红线代价的预期。' },
      ],
      newsPositive: '外交快讯：多边斡旋渠道传出积极信号，各方开始释放阶段性降温意愿。',
      newsNegative: '战区警报：前线摩擦与报复言论持续升级，能源航道与外溢风险急剧攀升。',
    },
    tech_science: {
      nodeNames: [
        `${factions[0].shortName}研发中枢`,
        `${factions[1]?.shortName ?? '生态方'}合作枢纽`,
        `${factions[2]?.shortName ?? '挑战方'}前沿阵地`,
        '标准制定与监管审查点',
        '核心开发者与生态社区',
        '产业落地与商业化区',
        '算力与底层供应链',
        '替代技术路线竞争区',
      ],
      surfaceLabel: '技术生态网络',
      shadowLabel: '瓶颈与监管热力',
      eraTag: '科技产业建模',
      shocks: [
        { title: '核心技术指标突破 · 生态加速落地', tag: '技术突破', desc: '关键性能与成本跨越商用门槛，吸引上下游伙伴加速接入。' },
        { title: '安全漏洞或监管审查升级引发回调', tag: '合规约束', desc: '外部安全争议与政策门槛抬高，短期压制推进节奏。' },
        { title: '开源社区与替代路线快速追赶', tag: '路线洗牌', desc: '低成本替代方案出现，倒逼领先方重构商业模式。' },
        { title: '头部客户签署大规模产业化订单', tag: '商业验证', desc: '真实落地回报打消市场疑虑，显著巩固主导路线优势。' },
      ],
      newsPositive: '产业进展：核心技术落地验证顺利，生态伙伴与开发者活跃度持续走高。',
      newsNegative: '风险预警：技术路线分歧与安全监管讨论升温，短期推进阻力加大。',
    },
    public_society: {
      nodeNames: [
        `${factions[0].shortName}核心阵地`,
        `${factions[1]?.shortName ?? '裁判方'}中枢`,
        `${factions[2]?.shortName ?? '施压方'}焦点区`,
        '规则与公共监督支点',
        '核心受众与支持盘',
        '全网社交舆论广场',
        '一线执行与保障线',
        '外围吃瓜与替代流向区',
      ],
      surfaceLabel: '事件态势网络',
      shadowLabel: '舆情与失稳热力',
      eraTag: '公共事件建模',
      shocks: [
        { title: '主导方迅速拿出诚意整改与公开回应', tag: '主动破局', desc: '直面核心痛点公布透明方案，有效安抚摇摆受众情绪。' },
        { title: '新争议细节曝光引发全网二次发酵', tag: '舆情升级', desc: '社媒二创与质疑声浪破圈扩散，大幅提高维持现状的代价。' },
        { title: '中立裁判或权威机构介入表态定调', tag: '权威介入', desc: '第三方公开评估与规则介入，迫使各方回到理性协商框架。' },
        { title: '核心受众开始转向替代选项分流', tag: '格局分流', desc: '耐心耗尽后支持群体加速流失，推动原有格局洗牌。' },
      ],
      newsPositive: '态势进展：公开回应与整改方案获得部分中立群体认可，紧张情绪有所缓和。',
      newsNegative: '舆情预警：质疑声浪持续破圈放大，关键摇摆群体态度出现明显转向。',
    },
    finance_biz: {
      nodeNames: [
        `${factions[0].shortName}核心阵地`,
        `${factions[1]?.shortName ?? '关键方'}中枢`,
        `${factions[2]?.shortName ?? '冲击方'}前哨`,
        '规则与外部约束支点',
        '核心客户与流转枢纽',
        '口碑舆论与复购池',
        '成本与供给保障线',
        `${factions[3]?.shortName ?? '外部'}竞争渗透区`,
      ],
      surfaceLabel: '核心运营网络',
      shadowLabel: '冲击与流失热力',
      eraTag: '商业决策建模',
      shocks: [
        { title: `${factions[0].shortName}强化差异化稳盘`, tag: '主动破局', desc: `${factions[0].name}拒绝被动消耗，聚焦高价值基本盘与核心护城河反制。` },
        { title: `${factions[2]?.shortName ?? '对手'}加码价格/做空冲击`, tag: '正面冲击', desc: '外部施压方升级攻势，加速消耗我方现金安全垫与市场信心。' },
        { title: '果断优化成本结构并守住核心利润', tag: '结构调整', desc: '主动压降刚性开支并强化核心复购渠道，显著延长抗冲击周期。' },
        { title: '外部监管变动或供应链成本突增', tag: '外生变量', desc: '上游成本波动或外部合规要求抬升，拉长博弈拉锯周期。' },
      ],
      newsPositive: `关键进展：${factions[0].shortName}稳盘策略见效，核心基本盘开始企稳回升。`,
      newsNegative: '风险预警：冲击压力向周边传导，现金流与信任红线面临严峻考验。',
    },
  };

  const dtpl = domainTemplates[domain];

  const nodes = [
    { id: 'core_hq', name: dtpl.nodeNames[0], kind: 'hq' as const, landmark: 'megatower' as const, x: 0.25, y: 0.42, populationK: 280, initialFactionId: f1, initialOrder: 74, initialShadow: 38, initialPanic: 28 },
    { id: 'governance_hub', name: dtpl.nodeNames[1], kind: 'hq' as const, landmark: 'megatower' as const, x: 0.46, y: 0.22, populationK: 90, initialFactionId: f2, initialOrder: 80, initialShadow: 36, initialPanic: 26 },
    { id: 'capital_market', name: dtpl.nodeNames[2], kind: 'hub' as const, landmark: 'skyline' as const, x: 0.72, y: 0.36, populationK: 620, initialFactionId: f3, initialOrder: 56, initialShadow: 62, initialPanic: 44 },
    { id: 'regulator_desk', name: dtpl.nodeNames[3], kind: 'military' as const, landmark: 'police_hq' as const, x: 0.78, y: 0.18, populationK: 130, initialFactionId: f4, initialOrder: 84, initialShadow: 48, initialPanic: 22 },
    { id: 'supply_chain', name: dtpl.nodeNames[4], kind: 'hub' as const, landmark: 'skyline' as const, x: 0.48, y: 0.54, populationK: 480, initialFactionId: f1, initialOrder: 72, initialShadow: 38, initialPanic: 30 },
    { id: 'public_forum', name: dtpl.nodeNames[5], kind: 'residential' as const, landmark: 'housing' as const, x: 0.26, y: 0.72, populationK: 390, initialFactionId: f1, initialOrder: 68, initialShadow: 34, initialPanic: 34 },
    { id: 'upstream_ops', name: dtpl.nodeNames[6], kind: 'industrial' as const, landmark: 'port' as const, x: 0.54, y: 0.80, populationK: 240, initialFactionId: f2, initialOrder: 80, initialShadow: 28, initialPanic: 20 },
    { id: 'rival_zone', name: dtpl.nodeNames[7], kind: 'secret' as const, landmark: 'secret_lab' as const, x: 0.78, y: 0.68, populationK: 210, initialFactionId: f4, initialOrder: 62, initialShadow: 60, initialPanic: 24 },
  ];

  const edges = [
    { from: 'core_hq', to: 'governance_hub', kind: 'comms' as const },
    { from: 'core_hq', to: 'supply_chain', kind: 'highway' as const },
    { from: 'core_hq', to: 'public_forum', kind: 'transit' as const },
    { from: 'governance_hub', to: 'capital_market', kind: 'comms' as const },
    { from: 'governance_hub', to: 'regulator_desk', kind: 'comms' as const },
    { from: 'capital_market', to: 'regulator_desk', kind: 'transit' as const },
    { from: 'capital_market', to: 'supply_chain', kind: 'comms' as const },
    { from: 'capital_market', to: 'rival_zone', kind: 'comms' as const },
    { from: 'supply_chain', to: 'upstream_ops', kind: 'sea' as const },
    { from: 'supply_chain', to: 'rival_zone', kind: 'highway' as const },
    { from: 'public_forum', to: 'upstream_ops', kind: 'transit' as const },
    { from: 'upstream_ops', to: 'rival_zone', kind: 'sea' as const },
  ];

  const meterSpecs = [
    { id: 'm_stabilize', icon: 'crown' as const, color: '#10b981', init: clampNum(24 + meterBias, 12, 46), expr: `clamp(m_stabilize + (power_${f1} * 0.068) + (relics_${f1} * 1.5) - (power_${f3} * 0.022) - (power_${f2} * 0.01), 0, 100)` },
    { id: 'm_panic', icon: 'flame' as const, color: '#f43f5e', init: clampNum(24 - meterBias, 12, 48), expr: `clamp(m_panic + (avg_panic * 0.042) + (power_${f3} * 0.052) + (relics_${f3} * 1.4) - (power_${f1} * 0.024), 0, 100)` },
    { id: 'm_shift', icon: 'zap' as const, color: '#f59e0b', init: 22, expr: `clamp(m_shift + (power_${f4} * 0.062) + (avg_shadow * 0.042) + (relics_${f4} * 1.5) - (power_${f1} * 0.02), 0, 100)` },
    { id: 'm_oversight', icon: 'shield' as const, color: '#38bdf8', init: 22, expr: `clamp(m_oversight + (power_${f2} * 0.056) + (power_${f4} * 0.036) + (relics_${f2} * 1.4) + (relic_transfers * 0.35) - (power_${f1} * 0.018), 0, 100)` },
  ];

  const outcomes = blueprint.outcomes.slice(0, 4);
  const meters = outcomes.map((o, idx) => {
    const spec = meterSpecs[idx % meterSpecs.length];
    return {
      id: spec.id,
      name: o.badge.slice(0, 10) + '动能',
      icon: spec.icon,
      description: `驱动「${o.title}」的核心态势进度；触顶 100% 即锁定该终局。`,
      color: spec.color,
      initial: spec.init,
      min: 0,
      max: 100,
      unit: '%',
      perWeekExpr: spec.expr,
      warningThreshold: idx === 0 ? undefined : 70,
    };
  });

  const relics = blueprint.levers.slice(0, 3).map((l, idx) => ({
    id: `lever_${idx + 1}`,
    name: l.name.slice(0, 24),
    shortCode: l.shortCode.slice(0, 4),
    color: [palette[0], palette[1], palette[2]][idx] ?? '#38bdf8',
    description: l.description.slice(0, 120),
    initialFactionId: [f1, f2, f3][idx] ?? f1,
    initialHolderName: l.holderName.slice(0, 18),
    initialNodeId: ['core_hq', 'governance_hub', 'capital_market'][idx] ?? 'core_hq',
    powerBonus: [21, 20, 23][idx] ?? 20,
    sideEffectMeterId: meters[idx % meters.length].id,
    sideEffectPerWeek: 0.9,
  }));

  const relationships: StakeholderRelationDef[] = blueprint.relationships.slice(0, 6).map((r, idx) => {
    const mId = meters[idx % meters.length].id;
    const fromFac = factions[idx % factions.length].id;
    const toFac = factions[(idx + 1) % factions.length].id;
    return {
      id: `rel_${idx + 1}`,
      fromActor: r.fromActor.slice(0, 32),
      fromFactionId: fromFac,
      toActor: r.toActor.slice(0, 32),
      toFactionId: toFac,
      kind: r.kind,
      label: r.label.slice(0, 22),
      description: r.flipHint.slice(0, 150),
      flipConditionExpr: `${mId} >= 58`,
      flippedKind: r.kind === 'ally' ? 'rival' : 'ally',
      flippedLabel: r.flippedLabel.slice(0, 22),
      flipHeadline: `${r.fromActor}与${r.toActor}触发关键红线，关系反转为「${r.flippedLabel}」！`,
      flipEffects: {
        meterDelta: { [mId]: 12 },
        factionPowerDelta: { [fromFac]: 6 },
      },
    };
  });

  const endings = outcomes.map((o, idx) => ({
    id: `ending_${idx + 1}`,
    title: o.title.slice(0, 32),
    tone: o.tone,
    badge: o.badge.slice(0, 16),
    conditionExpr: `${meters[idx].id} >= 100`,
    epilogue: o.epilogue.slice(0, 240),
  }));

  const fateDeck: FateCardDef[] = [
    {
      id: 'shock_stabilize',
      title: dtpl.shocks[0].title.slice(0, 30),
      tag: dtpl.shocks[0].tag.slice(0, 14),
      description: dtpl.shocks[0].desc.slice(0, 130),
      butterflyPreview: `${meters[0].name} +24%，负面波动明显缓释。`,
      effects: {
        meterDelta: { [meters[0].id]: 24, ...(meters[1] ? { [meters[1].id]: -14 } : {}) },
        factionPowerDelta: { [f1]: 12, [f3]: -8 },
        targetNodeId: 'core_hq',
      },
    },
    {
      id: 'shock_panic',
      title: dtpl.shocks[1].title.slice(0, 30),
      tag: dtpl.shocks[1].tag.slice(0, 14),
      description: dtpl.shocks[1].desc.slice(0, 130),
      butterflyPreview: `${meters[1]?.name ?? meters[0].name} +24%，正向动能承压。`,
      effects: {
        meterDelta: { [meters[1]?.id ?? meters[0].id]: 24, [meters[0].id]: -10 },
        factionPowerDelta: { [f3]: 12, [f1]: -8 },
        targetNodeId: 'capital_market',
      },
    },
    {
      id: 'shock_shift',
      title: dtpl.shocks[2].title.slice(0, 30),
      tag: dtpl.shocks[2].tag.slice(0, 14),
      description: dtpl.shocks[2].desc.slice(0, 130),
      butterflyPreview: `${meters[2]?.name ?? meters[0].name} +22%，${meters[0].name} +10%。`,
      effects: {
        meterDelta: { [meters[2]?.id ?? meters[0].id]: 22, [meters[0].id]: 10 },
        factionPowerDelta: { [f1]: 8, [f2]: 6 },
        targetNodeId: 'upstream_ops',
      },
    },
    {
      id: 'shock_oversight',
      title: dtpl.shocks[3].title.slice(0, 30),
      tag: dtpl.shocks[3].tag.slice(0, 14),
      description: dtpl.shocks[3].desc.slice(0, 130),
      butterflyPreview: `${meters[3]?.name ?? meters[0].name} +24%，变数同步抬升。`,
      effects: {
        meterDelta: { [meters[3]?.id ?? meters[0].id]: 24, ...(meters[1] ? { [meters[1].id]: 10 } : {}) },
        factionPowerDelta: { [f2]: 8, [f4]: 8 },
        targetNodeId: 'regulator_desk',
      },
    },
  ];

  const paramLine = blueprint.keyParams
    .slice(0, 3)
    .map((p) => `${p.label} ${p.value}${p.unit}`)
    .join(' · ');

  const scenarioId = `case_${Date.now().toString(36).slice(-6)}`;
  const rawScenario: WorldScenario = {
    schemaVersion: '2.0',
    meta: {
      id: scenarioId,
      name: blueprint.title.slice(0, 44),
      subtitle: `${blueprint.tippingSummary.slice(0, 88)}（${paramLine}）`.slice(0, 120),
      eraLabel: `${now.getFullYear()}.${now.getMonth() + 1} · ${dtpl.eraTag}`,
      startYear: now.getFullYear(),
      startMonth: now.getMonth() + 1,
      startDay: now.getDate(),
      stageType: 'metro',
      themeAccent: '#38bdf8',
      surfaceLabel: dtpl.surfaceLabel,
      shadowLabel: dtpl.shadowLabel,
      introRevealLines: [
        blueprint.quickFacts[0]?.detail || blueprint.subtitle,
        blueprint.tippingSummary.slice(0, 90),
        blueprint.userQuestion || '局势将走向哪条终局？',
      ],
      hookHeadline: blueprint.hookHeadline.slice(0, 68),
      quickFacts: blueprint.quickFacts.slice(0, 3),
      evidenceSources: includedEvidence.slice(0, 16).map((e) => ({
        id: e.id.slice(0, 56),
        title: e.title.slice(0, 150),
        source: e.source.slice(0, 56),
        publishedAt: e.publishedAt.slice(0, 30),
        url: e.url ? e.url.slice(0, 380) : undefined,
        stance: e.stance,
        snippet: e.snippet.slice(0, 220),
      })),
      narratorStyle: '直白清晰的商业/决策复盘风格',
      seed: Math.floor(100000 + Math.random() * 899999),
    },
    visual: {
      terrainPreset: 'strategic_grid',
      surfaceSwarm: 'traffic',
      shadowSwarm: 'probes',
      clashFx: 'orbital_strike',
      corruptFx: 'window_corrupt',
      shadowHeatColor: '#f43f5e',
    },
    balance: {
      leftLabel: `${factions[0].shortName}稳盘`,
      rightLabel: `${factions[2]?.shortName ?? '冲击方'}施压`,
      leftColor: factions[0].color,
      rightColor: factions[2]?.color ?? '#f43f5e',
      ratioExpr: `clamp((${meters[1]?.id ?? meters[0].id} * 0.45 + ${meters[2]?.id ?? meters[0].id} * 0.35) - (${meters[0].id} * 0.4), 0, 100)`,
    },
    factions,
    nodes,
    edges,
    relics,
    meters,
    fateDeck,
    newsTemplates: [
      { id: 'nt_1', conditionExpr: `${meters[0].id} >= 55`, headline: dtpl.newsPositive, once: true },
      { id: 'nt_2', conditionExpr: `${meters[1]?.id ?? meters[0].id} >= 55`, headline: dtpl.newsNegative, once: true },
    ],
    endings,
    relationships,
    nodeKindLabels: getDomainNodeKindLabels(domain),
    ledger: buildDomainDeclarativeLedger({
      domain,
      title: blueprint.title,
      meters,
      avgShift,
      evidenceBalance: normalizedEvidenceTilt,
    }),
  };

  return runScenarioQualityGate(rawScenario, options);
}

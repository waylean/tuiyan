export type EvidenceStance = 'stabilize' | 'pressure' | 'neutral';
export type EvidenceAngle = 'core' | 'risk' | 'support' | 'dossier';
export type ResearchDepth = 'standard' | 'deep';
export type TopicDomain =
  | 'geopolitics'
  | 'politics'
  | 'finance_biz'
  | 'media_launch'
  | 'sports_match'
  | 'consumer_tech'
  | 'real_estate'
  | 'education_exam'
  | 'public_society'
  | 'tech_science';

export interface DomainProfile {
  id: TopicDomain;
  label: string;
  color: string;
  angleLabels: Record<EvidenceAngle, string>;
}

export const DOMAIN_PROFILES: Record<TopicDomain, DomainProfile> = {
  geopolitics: {
    id: 'geopolitics',
    label: '地缘外交',
    color: '#f59e0b',
    angleLabels: { core: '局势进展', risk: '升级冲突', support: '停火斡旋', dossier: '国际/档案' },
  },
  politics: {
    id: 'politics',
    label: '政治治理',
    color: '#c084fc',
    angleLabels: { core: '政局进展', risk: '反对施压', support: '稳盘协商', dossier: '国际/档案' },
  },
  finance_biz: {
    id: 'finance_biz',
    label: '商业财经',
    color: '#38bdf8',
    angleLabels: { core: '核心进展', risk: '风险反方', support: '支撑正方', dossier: '全球/档案' },
  },
  media_launch: {
    id: 'media_launch',
    label: '票房与口碑市场',
    color: '#ec4899',
    angleLabels: { core: '开画/热度', risk: '口碑/分流风险', support: '预售/破圈支撑', dossier: '海外/档案' },
  },
  sports_match: {
    id: 'sports_match',
    label: '体育竞技',
    color: '#22c55e',
    angleLabels: { core: '赛况进展', risk: '伤病/对手风险', support: '状态/战术优势', dossier: '赛史/档案' },
  },
  consumer_tech: {
    id: 'consumer_tech',
    label: '数码与新车',
    color: '#06b6d4',
    angleLabels: { core: '发布热度', risk: '槽点/竞品狙击', support: '销量/测评支撑', dossier: '行业/档案' },
  },
  real_estate: {
    id: 'real_estate',
    label: '房产楼市',
    color: '#f97316',
    angleLabels: { core: '市场成交', risk: '库存/下行压力', support: '政策/刚需托底', dossier: '周期/档案' },
  },
  education_exam: {
    id: 'education_exam',
    label: '升学与就业',
    color: '#a855f7',
    angleLabels: { core: '招录动态', risk: '竞争/内卷压力', support: '名额/景气机会', dossier: '数据/档案' },
  },
  tech_science: {
    id: 'tech_science',
    label: '科技产业',
    color: '#10b981',
    angleLabels: { core: '前沿进展', risk: '风险制约', support: '突破支撑', dossier: '全球/社区' },
  },
  public_society: {
    id: 'public_society',
    label: '社会公共',
    color: '#fb7185',
    angleLabels: { core: '事件进展', risk: '质疑升级', support: '处置缓和', dossier: '背景/档案' },
  },
};

export interface ResearchEvidenceItem {
  id: string;
  title: string;
  snippet: string;
  source: string;
  publishedAt: string;
  url?: string;
  channel: 'news' | 'wiki' | 'community' | 'user_input';
  angle: EvidenceAngle;
  stance: EvidenceStance;
  isAuthority: boolean;
  /** Time freshness indicator relative to reference/cutoff date */
  freshness?: 'fresh' | 'aged' | 'stale';
  /** Which faction index (0..3) this evidence most strongly informs */
  linkedFactionIndex: number;
  included: boolean;
}

export interface ResearchSourceStatus {
  name: string;
  status: 'ok' | 'error';
  count: number;
  angle?: string;
}

export interface ResearchCredibilityReport {
  overallScore: number; // 0..100 (coverage index, NOT prediction accuracy!)
  grade: '高覆盖全景' | '中高覆盖' | '基础覆盖' | '信源不足';
  includedCount: number;
  uniqueOutlets: number;
  authorityCount: number;
  activeChannels: number;
  failedChannels: string[];
  channelPenalty: number;
  anglesCovered: number; // 0..4
  angleCounts: Record<EvidenceAngle, number>;
  extractedMetrics: string[];
  disclaimer: string;
  summary: string;
}

export interface LiveResearchResult {
  mode: 'live_web' | 'api_unavailable' | 'offline_fallback';
  domain: TopicDomain;
  domainProfile: DomainProfile;
  depth: ResearchDepth;
  cutoffDate?: string | null;
  elapsedMs: number;
  rawScannedCount: number;
  staleFilteredCount: number;
  apiErrorNote?: string;
  entities: string[];
  queriesExecuted: string[];
  sourcesChecked: ResearchSourceStatus[];
  items: ResearchEvidenceItem[];
  credibility: ResearchCredibilityReport;
}

const AUTHORITY_OUTLET_RE =
  /reuters|bloomberg|wsj|wall street journal|financial times|nytimes|new york times|cnbc|associated press|ap news|afp|bbc|guardian|nikkei|economist|nhk|al jazeera|dw|rfi|techcrunch|the information|财新|第一财经|澎湃|华尔街见闻|财联社|界面|证券时报|21世纪|新华|路透|彭博|联合早报|日经中文|法广|韩联社|中央社|美国之音|36氪|晚点|wikipedia|hacker news|维基/i;

const KNOWN_ENTITY_MAP: Array<{
  match: RegExp;
  entity: string;
  shortCore: string;
  enQuery?: string;
  wiki: string;
  domainHint?: TopicDomain;
  isTechOrBiz?: boolean;
}> = [
  // Politics & Governance
  { match: /韩国|尹锡悦|李在明|戒严|弹劾.*总统|首尔政局/i, entity: '韩国政局与弹劾风波', shortCore: '韩国 弹劾 政局', enQuery: 'South Korea impeachment politics', wiki: '韩国政治', domainHint: 'politics' },
  { match: /特朗普|拜登|美国大选|白宫|国会山|共和党|民主党/i, entity: '美国政局与大选博弈', shortCore: '美国 政治 特朗普 国会', enQuery: 'US politics Trump Congress', wiki: '美国政治', domainHint: 'politics' },
  { match: /日本.*首相|自民党|石破茂|高市早苗|日本政局/i, entity: '日本政局与内阁博弈', shortCore: '日本 首相 政局', enQuery: 'Japan prime minister politics', wiki: '日本政治', domainHint: 'politics' },
  { match: /欧盟|法国.*议会|马克龙|德国.*大选|英国.*首相/i, entity: '欧洲政局与议会博弈', shortCore: '欧洲 政局 议会 选举', enQuery: 'Europe parliament election politics', wiki: '欧洲联盟', domainHint: 'politics' },
  // Geopolitics & Diplomacy
  { match: /伊朗|以色列|中东|加沙|红海|胡塞|黎巴嫩/i, entity: '中东局势（伊朗/以色列）', shortCore: '伊朗 以色列 中东', enQuery: 'Iran Israel Middle East conflict', wiki: '以伊冲突', domainHint: 'geopolitics' },
  { match: /俄乌|俄罗斯|乌克兰|普京|泽连斯基|北约/i, entity: '俄乌冲突与大国博弈', shortCore: '俄乌 俄罗斯 乌克兰', enQuery: 'Russia Ukraine war ceasefire', wiki: '俄乌战争', domainHint: 'geopolitics' },
  { match: /南海|台海|海峡|军演|航母|联合国安理会/i, entity: '区域安全与外交博弈', shortCore: '外交 安全 局势', enQuery: 'geopolitics diplomacy security', wiki: '地缘政治', domainHint: 'geopolitics' },
  // Finance & Corporate
  { match: /黄仁勋|英伟达|nvidia|jensen/i, entity: '黄仁勋 / 英伟达', shortCore: '黄仁勋 英伟达', enQuery: 'Jensen Huang NVIDIA CEO', wiki: '黄仁勋', domainHint: 'finance_biz', isTechOrBiz: true },
  { match: /奥特曼|openai|altman/i, entity: 'OpenAI / Sam Altman', shortCore: 'OpenAI 奥特曼', enQuery: 'Sam Altman OpenAI board', wiki: '山姆·阿尔特曼', domainHint: 'finance_biz', isTechOrBiz: true },
  { match: /硅谷银行|svb|挤兑/i, entity: '硅谷银行（SVB）', shortCore: '硅谷银行 挤兑', enQuery: 'Silicon Valley Bank run', wiki: '硅谷银行', domainHint: 'finance_biz', isTechOrBiz: true },
  { match: /奶茶|咖啡|瑞幸|库迪|9\.9|价格战/i, entity: '9.9元饮品价格战', shortCore: '奶茶 咖啡 9.9 价格战', enQuery: 'China coffee tea price war', wiki: '价格战', domainHint: 'finance_biz' },
  { match: /马斯克|特斯拉|tesla|musk/i, entity: '马斯克 / 特斯拉', shortCore: '马斯克 特斯拉', enQuery: 'Elon Musk Tesla', wiki: '埃隆·马斯克', domainHint: 'finance_biz', isTechOrBiz: true },
  { match: /苹果|apple|库克/i, entity: '苹果 / Tim Cook', shortCore: '苹果 库克', enQuery: 'Apple Tim Cook', wiki: '苹果公司', domainHint: 'finance_biz', isTechOrBiz: true },
  { match: /台积电|tsmc/i, entity: '台积电（TSMC）', shortCore: '台积电 芯片', enQuery: 'TSMC semiconductor', wiki: '台积电', domainHint: 'tech_science', isTechOrBiz: true },
  { match: /关税|出口限制|贸易战|商务部/i, entity: '关税与贸易博弈', shortCore: '关税 贸易 出口', enQuery: 'tariff trade export controls', wiki: '贸易战', domainHint: 'finance_biz', isTechOrBiz: true },
  { match: /美联储|降息|通胀|fed/i, entity: '美联储利率政策', shortCore: '美联储 降息 通胀', enQuery: 'Federal Reserve interest rate', wiki: '美联储', domainHint: 'finance_biz', isTechOrBiz: true },
  // Media / Box Office / Entertainment / Hit Product Launches
  { match: /复联5|复仇者联盟5|avengers\s*(?:5|doomsday)|末日崛起/i, entity: '《复仇者联盟5》票房与口碑', shortCore: '复仇者联盟5 票房', enQuery: 'Avengers Doomsday box office', wiki: '复仇者联盟5', domainHint: 'media_launch' },
  { match: /漫威|marvel|迪士尼|disney.*电影/i, entity: '漫威 / 迪士尼大片票房', shortCore: '漫威 电影 票房', enQuery: 'Marvel movie box office', wiki: '漫威电影宇宙', domainHint: 'media_launch' },
  { match: /哪吒|流浪地球|春节档|贺岁档|暑期档|电影.*票房|票房/i, entity: '院线电影票房与档期竞争', shortCore: '电影 票房 口碑', enQuery: 'China box office movie', wiki: '电影票房', domainHint: 'media_launch' },
  { match: /黑神话|gta6|gta\s*6|任天堂|switch\s*2|游戏.*销量/i, entity: '现象级游戏发售与销量', shortCore: '游戏 销量 口碑', enQuery: 'video game launch sales reviews', wiki: '电子游戏', domainHint: 'media_launch' },
  // Consumer Tech / Smartphones / EV Launches
  { match: /iphone|苹果.*新机|华为.*mate|华为.*pura|小米.*汽车|su7|yu7|比亚迪.*新车|新能源车|电动车.*销量/i, entity: '旗舰数码/新车上市博弈', shortCore: '新车 旗舰 销量 测评', enQuery: 'smartphone EV launch sales review', wiki: '智能手机', domainHint: 'consumer_tech', isTechOrBiz: true },
  // Real Estate / Housing
  { match: /房价|买房|楼市|二手房|学区房|房贷|首付|法拍房|房地产/i, entity: '楼市与房价走势', shortCore: '房价 楼市 成交 政策', wiki: '中国房地产', domainHint: 'real_estate' },
  // Education / Exams / Job Market
  { match: /考研|考公|国考|省考|高考|留学|秋招|春招|志愿|报录比/i, entity: '升学考公与就业竞争', shortCore: '考研 考公 就业 报录比', wiki: '中国高等教育', domainHint: 'education_exam' },
  // Sports & Esports
  { match: /国足|世界杯|欧冠|英超|nba|cba|网球|奥运|电竞|lpl|s赛|主帅|教练|夺冠|淘汰赛/i, entity: '体育竞技与赛事博弈', shortCore: '赛事 球队 夺冠 战绩', enQuery: 'sports championship match forecast', wiki: '体育赛事', domainHint: 'sports_match' },
  // Public / Society / Culture
  { match: /公关|热搜|翻车|退货|律师函|塌房/i, entity: '舆论危机与应对', shortCore: '品牌 危机公关 热搜', wiki: '危机公关', domainHint: 'public_society' },
  { match: /暴雨|台风|地震|灾害|停电|应急|救援/i, entity: '极端灾害与应急处置', shortCore: '极端天气 灾害 应急 救援', wiki: '应急管理', domainHint: 'public_society' },
  { match: /裸辞|创业|跳槽|转行/i, entity: '职业转型与创业风险', shortCore: '裸辞 创业 风险', wiki: '创业', domainHint: 'finance_biz' },
];

const STOP_PHRASES_RE =
  /请问|我想问|帮我|推演|预测|分析|接下来|会不会|会如何|会怎样|怎么样|怎么走|怎么办|该不该|怎么选|好不好|能不能|是不是|有没有|能破多少|能卖多少|如何|到底|听说|最近|突然|爆发|引发|导致|目前|可能|情况|发展|非常|已经|正在|如果|以及|还是|或者|我们|我的|他们|大家|一个|一些|最终|能否|一下|吗|呢|吧/g;

/**
 * Classifies ANY user prompt into a clean domain (politics, geopolitics, media_launch, finance/biz, tech/science, or public/society)
 * so search expansions, stance detection, and 4-faction modeling stay native to the topic!
 */
export function detectTopicDomain(prompt: string): TopicDomain {
  const txt = prompt.trim();

  if (/伊朗|以色列|俄乌|俄罗斯|乌克兰|中东|加沙|红海|航母|空袭|导弹|战争|开战|停火|军演|北约|外交|地缘|领土|主权|军事冲突|海峡冲突/i.test(txt)) {
    return 'geopolitics';
  }
  // Corporate / CEO / financial crises (even when involving "国会听证"!) must match before domestic party politics
  if (/黄仁勋|英伟达|nvidia|奥特曼|openai|马斯克|特斯拉|价格战|奶茶|咖啡|财报|做空|空头|股价|市值|银行|挤兑|并购|ceo|董事会|美联储|降息|通胀|关税|营收|现金流|毛利|裸辞|创业|小店|房租/i.test(txt)) {
    return 'finance_biz';
  }
  if (/弹劾|戒严|执政党|在野党|大选|总统|首相|议会|国会|内阁|修宪|政党|政局|示威|抗议|法案|选举|投票|下台|罢免.*总统|民调|政治/i.test(txt)) {
    return 'politics';
  }
  if (/票房|复联|复仇者联盟|漫威|电影|院线|排片|贺岁档|春节档|暑期档|豆瓣|烂番茄|首映|预售|影评|剧集|综艺|演唱会|黑神话|gta|switch\s*2|游戏.*销量|大卖|扑街/i.test(txt)) {
    return 'media_launch';
  }
  if (/国足|世界杯|欧冠|英超|西甲|nba|cba|足球|篮球|网球|乒乓|羽毛球|奥运|电竞|lpl|夺冠|出线|淘汰赛|主帅|教练|球员|伤病|战绩/i.test(txt)) {
    return 'sports_match';
  }
  if (/iphone|手机|新机|新车|su7|yu7|小米汽车|华为mate|比亚迪|新能源车|电动车|发布会|跑分|评测|测评|配置|旗舰机|交付量/i.test(txt)) {
    return 'consumer_tech';
  }
  if (/房价|买房|楼市|二手房|新房|学区房|房贷|利率|首付|法拍房|房地产|挂牌价|开发商/i.test(txt)) {
    return 'real_estate';
  }
  if (/考研|考公|国考|省考|高考|留学|秋招|春招|报录比|扩招|缩招|专业选择|体制内|上岸/i.test(txt)) {
    return 'education_exam';
  }
  if (/ai|大模型|芯片|量子|航天|核聚变|自动驾驶|开源|半导体|生物医药|疫苗|算力|算法|科技/i.test(txt)) {
    return 'tech_science';
  }
  return 'public_society';
}

/**
 * Zero-hardcode smart Chinese/English anchor extractor for ANY unspaced short question
 * (e.g. "流浪地球3的票房会如何" -> "流浪地球3 票房", never chopping "的" onto the entity!).
 */
function extractUniversalAnchor(prompt: string): string {
  const cleaned = prompt
    .replace(STOP_PHRASES_RE, ' ')
    .replace(/[的之与和对在于关于跟被把给向从]/g, ' ')
    .replace(/[《》「」『』，。？！、；：“”‘’（）()\[\],.?!]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const tokens = cleaned
    .split(' ')
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);

  if (tokens.length >= 2) {
    return `${tokens[0].slice(0, 8)} ${tokens[1].slice(0, 6)}`.trim();
  }
  if (tokens.length === 1) {
    return tokens[0].slice(0, 10);
  }
  return prompt.replace(/[的吗呢吧？?！!]/g, '').trim().slice(0, 10);
}

export interface MultiAngleQueryPlan {
  domain: TopicDomain;
  domainProfile: DomainProfile;
  entities: string[];
  coreQuery: string;
  riskQuery: string;
  supportQuery: string;
  globalQuery: string;
  wikiQuery: string;
  includeTechCommunity: boolean;
  queries: string[];
}

export function decomposePromptToQueries(prompt: string): MultiAngleQueryPlan {
  const clean = prompt.trim();
  const entities: string[] = [];
  let shortCore = '';
  let globalQuery = '';
  let wikiQuery = '';
  let includeTechCommunity = false;
  let domainHint: TopicDomain | undefined;

  for (const entry of KNOWN_ENTITY_MAP) {
    if (entry.match.test(clean)) {
      entities.push(entry.entity);
      if (!shortCore) shortCore = entry.shortCore;
      if (!wikiQuery) wikiQuery = entry.wiki;
      if (entry.enQuery && !globalQuery) globalQuery = entry.enQuery;
      if (entry.isTechOrBiz) includeTechCommunity = true;
      if (!domainHint && entry.domainHint) domainHint = entry.domainHint;
    }
  }

  const domain = detectTopicDomain(clean) || domainHint || 'public_society';
  const domainProfile = DOMAIN_PROFILES[domain];

  const baseAnchor = shortCore || extractUniversalAnchor(clean);
  const coreQuery = baseAnchor;

  // Domain-adapted adversarial (risk/escalation) and counter-balance (support/de-escalation) boolean OR queries!
  let riskQuery: string;
  let supportQuery: string;

  switch (domain) {
    case 'geopolitics':
      riskQuery = `${baseAnchor} (冲突 OR 升级 OR 空袭 OR 制裁 OR 报复 OR 封锁)`;
      supportQuery = `${baseAnchor} (停火 OR 谈判 OR 斡旋 OR 协议 OR 缓和 OR 外交)`;
      break;
    case 'politics':
      riskQuery = `${baseAnchor} (抗议 OR 弹劾 OR 争议 OR 危机 OR 下台 OR 反对)`;
      supportQuery = `${baseAnchor} (协商 OR 妥协 OR 裁决 OR 支持 OR 改革 OR 稳住)`;
      break;
    case 'media_launch':
      riskQuery = `${baseAnchor} (争议 OR 扑街 OR 疲劳 OR 下滑 OR 差评 OR 天价 OR 反噬)`;
      supportQuery = `${baseAnchor} (预售 OR 破亿 OR 大卖 OR 好评 OR 排片 OR 破纪录 OR 口碑)`;
      break;
    case 'sports_match':
      riskQuery = `${baseAnchor} (伤病 OR 失利 OR 争议 OR 换帅 OR 惨败 OR 淘汰 OR 危机)`;
      supportQuery = `${baseAnchor} (连胜 OR 夺冠 OR 晋级 OR 逆转 OR 核心 OR 战术 OR 状态)`;
      break;
    case 'consumer_tech':
      riskQuery = `${baseAnchor} (槽点 OR 降价 OR 退订 OR 产能不足 OR 争议 OR 竞品 OR 翻车)`;
      supportQuery = `${baseAnchor} (大卖 OR 锁单 OR 创新 OR 好评 OR 突破 OR 交付 OR 领先)`;
      break;
    case 'real_estate':
      riskQuery = `${baseAnchor} (下跌 OR 库存 OR 挂牌 OR 违约 OR 观望 OR 承压 OR 低迷)`;
      supportQuery = `${baseAnchor} (回暖 OR 成交 OR 降息 OR 松绑 OR 刚需 OR 止跌 OR 利好)`;
      break;
    case 'education_exam':
      riskQuery = `${baseAnchor} (内卷 OR 缩招 OR 落榜 OR 竞争激烈 OR 难度 OR 裁员 OR 焦虑)`;
      supportQuery = `${baseAnchor} (扩招 OR 上岸 OR 机会 OR 利好 OR 需求增长 OR 就业 OR 政策)`;
      break;
    case 'tech_science':
      riskQuery = `${baseAnchor} (风险 OR 监管 OR 争议 OR 安全 OR 瓶颈 OR 竞争)`;
      supportQuery = `${baseAnchor} (突破 OR 进展 OR 开源 OR 合作 OR 落地 OR 增长)`;
      break;
    case 'public_society':
      riskQuery = `${baseAnchor} (争议 OR 质疑 OR 危机 OR 失控 OR 抗议 OR 批评)`;
      supportQuery = `${baseAnchor} (回应 OR 整改 OR 解决 OR 恢复 OR 支持 OR 进展)`;
      break;
    case 'finance_biz':
    default:
      riskQuery = `${baseAnchor} (风险 OR 争议 OR 监管 OR 调查 OR 做空 OR 亏损)`;
      supportQuery = `${baseAnchor} (财报 OR 回归 OR 支持 OR 客户 OR 盈利 OR 增长)`;
      break;
  }

  if (entities.length === 0) {
    entities.push(baseAnchor.slice(0, 14) || '核心事件主题');
  }
  if (!wikiQuery) {
    wikiQuery = baseAnchor.split(/\s+/)[0] || entities[0].split('/')[0].trim();
  }
  if (!globalQuery) {
    globalQuery =
      domain === 'geopolitics' || domain === 'politics'
        ? `${baseAnchor} 国际 报道`
        : `${baseAnchor} 深度 分析`;
  }

  // Only query Hacker News for tech / tech-finance topics
  const shouldUseHN = includeTechCommunity || domain === 'tech_science';

  return {
    domain,
    domainProfile,
    entities: [...new Set(entities)].slice(0, 4),
    coreQuery,
    riskQuery,
    supportQuery,
    globalQuery,
    wikiQuery,
    includeTechCommunity: shouldUseHN,
    queries: [...new Set([coreQuery, riskQuery, supportQuery, globalQuery].filter(Boolean))],
  };
}

export function isAuthoritySource(source: string): boolean {
  return AUTHORITY_OUTLET_RE.test(source);
}

export function evaluateEvidenceFreshness(
  publishedAt: string,
  channel: ResearchEvidenceItem['channel'],
  referenceDate?: string | null,
  maxAgeDays = 365
): { freshness: 'fresh' | 'aged' | 'stale'; ageDays: number | null } {
  if (channel === 'wiki' || channel === 'user_input') {
    return { freshness: 'fresh', ageDays: null };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(publishedAt.trim())) {
    return { freshness: 'fresh', ageDays: null };
  }
  const refMs =
    referenceDate && /^\d{4}-\d{2}-\d{2}$/.test(referenceDate)
      ? Date.parse(`${referenceDate}T23:59:59Z`)
      : Date.now();
  const itemMs = Date.parse(`${publishedAt.trim()}T00:00:00Z`);
  if (Number.isNaN(refMs) || Number.isNaN(itemMs)) {
    return { freshness: 'fresh', ageDays: null };
  }
  const ageDays = Math.floor((refMs - itemMs) / 86400000);
  if (ageDays > maxAgeDays) {
    return { freshness: 'stale', ageDays };
  }
  if (ageDays > 90) {
    return { freshness: 'aged', ageDays };
  }
  return { freshness: 'fresh', ageDays };
}

export function classifyEvidenceStance(
  text: string,
  domain: TopicDomain = 'finance_biz'
): { stance: EvidenceStance; linkedFactionIndex: number } {
  // Lifestyle / personal real-estate noise in corporate/tech news should remain neutral rather than falsely marked stabilize
  if (
    (domain === 'finance_biz' || domain === 'tech_science') &&
    /员工买房|购房|豪宅|别墅|学区房|置业|房价|装修|婚礼|度假/i.test(text) &&
    !/财报|营收|做空|罢免|听证|调查|监管|辞职|请辞|返聘/i.test(text)
  ) {
    return { stance: 'neutral', linkedFactionIndex: 0 };
  }

  const universalPressureRe =
    /扑街|跳水|差评|天价|反噬|审美疲劳|不及预期|退票|腰斩|冷清|低迷|冲突|升级|空袭|导弹|开战|报复|封锁|弹劾|戒严|抗议|示威|下台|违宪|逮捕|动荡|撕裂|下跌|暴跌|做空|空头|辞职|请辞|罢免|调查|审查|制裁|起诉|禁令|翻车|退货|亏损|倒闭|价格战|9\.9|补贴|诉讼|风险|危机|质疑|仓促|失控|批评|灾害|flop|fatigue|slump|war|strike|escalat|impeach|protest|martial|selloff|short|probe|investigation|resign|lawsuit|risk|drop|crisis|sanction/i;
  const universalStabilizeRe =
    /预售|破亿|大卖|爆款|好评|炸裂|暂列第一|救市|热映|破纪录|夺冠|排片|停火|谈判|斡旋|协议|和解|缓和|外交|协商|妥协|裁决|驳回|改革|稳住|回归|返聘|恢复|重掌|联署|支持|盈利|增长|创新高|财报|突破|订单|合作|稳盘|道歉|整改|救援|补救|留存|毛利|护城河|record|hit|blockbuster|ceasefire|truce|talks|deal|peace|diploma|rebound|rally|surge|support|return|growth|profit|partnership|strong|reinstate|resolve/i;

  const hasPressure = universalPressureRe.test(text);
  const hasStabilize = universalStabilizeRe.test(text);

  if (hasPressure && !hasStabilize) {
    const isFourthFaction =
      domain === 'media_launch'
        ? /天价|疲劳|档期|竞品|前作|漫威|疲劳|fatigue|price|rival/i.test(text)
        : domain === 'politics'
          ? /民意|街头|抗议|示威|舆论|盟友|国际|protest|public|ally/i.test(text)
          : domain === 'geopolitics'
            ? /油价|航运|红海|市场|外溢|能源|全球|oil|shipping|market/i.test(text)
            : /监管|审查|禁令|起诉|国会|听证|政策|法务|probe|lawsuit|regulat|senate/i.test(text);
    return { stance: 'pressure', linkedFactionIndex: isFourthFaction ? 3 : 2 };
  }

  if (hasStabilize && !hasPressure) {
    const isSecondFaction =
      domain === 'media_launch'
        ? /院线|排片|imax|档期|宣发|影院|theater|screen/i.test(text)
        : domain === 'politics'
          ? /议会|法院|司法|国会|中立|裁决|建制|court|parliament/i.test(text)
          : domain === 'geopolitics'
            ? /斡旋|外交|盟友|联合国|谈判|协议|mediat|diploma|un/i.test(text)
            : /客户|股东|董事会|合作|生态|财报|partner|customer|board/i.test(text);
    return { stance: 'stabilize', linkedFactionIndex: isSecondFaction ? 1 : 0 };
  }

  if (hasPressure && hasStabilize) {
    return { stance: 'neutral', linkedFactionIndex: 1 };
  }
  return { stance: 'neutral', linkedFactionIndex: 0 };
}

/**
 * Extracts verifiable concrete numbers (money, percentages, headcount, prices, durations, votes/seats) from included evidence.
 * When `entityTokens` are supplied, web articles that do not mention ANY core subject token (cross-entity noise, e.g. an unrelated
 * bank failure when researching SVB) are excluded from the Hard Numbers bar so off-entity figures never pollute the dossier.
 */
export function extractVerifiableMetrics(
  items: ResearchEvidenceItem[],
  entityTokens?: string[]
): string[] {
  const found = new Set<string>();
  const pattern =
    /(?:\$|US\$)?\d+(?:[.,]\d+)?\s*(?:万亿美元|亿美元|亿元|亿|万元|万人|万|%|元|美元|票|席|名|人|个月|小时|天|B\b|M\b|billion|million)/gi;

  const cleanTokens = (entityTokens ?? [])
    .flatMap((t) => t.split(/[\s/（）()、,，·]+/))
    .map((t) => t.trim().toLowerCase())
    .filter((t) => t.length >= 2);

  for (const item of items) {
    if (!item.included) continue;
    const text = `${item.title} ${item.snippet}`;
    if (cleanTokens.length > 0 && item.channel !== 'user_input' && item.channel !== 'wiki') {
      const lower = text.toLowerCase();
      const mentionsSubject = cleanTokens.some((tok) => lower.includes(tok));
      if (!mentionsSubject) continue;
    }
    const matches = text.match(pattern);
    if (!matches) continue;
    for (const raw of matches) {
      const clean = raw.replace(/\s+/g, '').trim();
      if (clean.length >= 2 && clean.length <= 16) {
        found.add(clean);
      }
      if (found.size >= 10) break;
    }
    if (found.size >= 10) break;
  }
  return [...found];
}

export function computeCredibilityReport(
  items: ResearchEvidenceItem[],
  sourcesChecked: ResearchSourceStatus[],
  options: { apiUnavailable?: boolean; entityTokens?: string[] } = {}
): ResearchCredibilityReport {
  const included = items.filter((i) => i.included);
  const webIncluded = included.filter((i) => i.channel !== 'user_input');
  const outlets = new Set(included.map((i) => i.source.trim().toLowerCase()).filter(Boolean));
  const authorityCount = included.filter((i) => i.isAuthority).length;
  const activeChannels = sourcesChecked.filter((s) => s.status === 'ok' && s.count > 0).length;
  const failedChannels = sourcesChecked.filter((s) => s.status === 'error').map((s) => s.name);

  const angleCounts: Record<EvidenceAngle, number> = {
    core: included.filter((i) => i.angle === 'core').length,
    risk: included.filter((i) => i.angle === 'risk').length,
    support: included.filter((i) => i.angle === 'support').length,
    dossier: included.filter((i) => i.angle === 'dossier').length,
  };
  const anglesCovered = Object.values(angleCounts).filter((c) => c > 0).length;
  const extractedMetrics = extractVerifiableMetrics(included, options.entityTokens);

  const disclaimer = '情报覆盖度仅衡量检索渠道、媒体多样性与视角广度，不代表预测结论正确性。';

  if (options.apiUnavailable || (webIncluded.length === 0 && failedChannels.length > 0 && activeChannels === 0)) {
    return {
      overallScore: 0,
      grade: '信源不足',
      includedCount: included.length,
      uniqueOutlets: outlets.size,
      authorityCount,
      activeChannels: 0,
      failedChannels,
      channelPenalty: Math.min(24, failedChannels.length * 6),
      anglesCovered,
      angleCounts,
      extractedMetrics,
      disclaimer,
      summary: '联网检索接口不可用或全部渠道返回异常，当前仅基于用户现场输入建模，未计入外部情报覆盖分。',
    };
  }

  const volumePts = Math.min(30, Math.round((included.length / 20) * 30));
  const diversityPts = Math.min(25, Math.round((outlets.size / 12) * 25));
  const anglePts = Math.round((anglesCovered / 4) * 25);
  const authPts = Math.min(12, authorityCount * 2);
  const metricPts = Math.min(8, extractedMetrics.length * 2);
  const channelPenalty = Math.min(24, failedChannels.length * 6);

  const rawScore = volumePts + diversityPts + anglePts + authPts + metricPts - channelPenalty;
  const overallScore = Math.max(0, Math.min(99, rawScore));

  const grade: ResearchCredibilityReport['grade'] =
    overallScore >= 80
      ? '高覆盖全景'
      : overallScore >= 60
        ? '中高覆盖'
        : overallScore >= 38
          ? '基础覆盖'
          : '信源不足';

  const failNote = failedChannels.length > 0 ? `（其中 ${failedChannels.length} 路渠道异常，已扣 ${channelPenalty} 分）` : '';
  const summary = `已采信 ${included.length} 条情报（来自 ${outlets.size} 家独立来源、${activeChannels} 条正常渠道，覆盖 ${anglesCovered}/4 博弈视角，含 ${authorityCount} 条权威源）${failNote}。`;

  return {
    overallScore,
    grade,
    includedCount: included.length,
    uniqueOutlets: outlets.size,
    authorityCount,
    activeChannels,
    failedChannels,
    channelPenalty,
    anglesCovered,
    angleCounts,
    extractedMetrics,
    disclaimer,
    summary,
  };
}

export async function runLiveResearch(
  prompt: string,
  options: { depth?: ResearchDepth; cutoffDate?: string } = {}
): Promise<LiveResearchResult> {
  const depth = options.depth ?? 'deep';
  const cutoffDate = options.cutoffDate?.trim() || undefined;
  const plan = decomposePromptToQueries(prompt);
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();

  const userStance = classifyEvidenceStance(prompt, plan.domain);
  const userCard: ResearchEvidenceItem = {
    id: 'ev_user_prompt',
    title: '用户输入的初始情境与核心诉求',
    snippet: prompt.trim().slice(0, 180),
    source: '用户现场陈述',
    publishedAt: cutoffDate ? `截断基准 ${cutoffDate}` : '即时输入',
    channel: 'user_input',
    angle: 'core',
    stance: userStance.stance,
    isAuthority: true,
    linkedFactionIndex: userStance.linkedFactionIndex,
    included: true,
  };

  try {
    if (typeof fetch !== 'function') {
      throw new Error('fetch unavailable');
    }
    const res = await fetch('/api/research', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        coreQuery: plan.coreQuery,
        riskQuery: plan.riskQuery,
        supportQuery: plan.supportQuery,
        globalQuery: plan.globalQuery,
        wikiQuery: plan.wikiQuery,
        includeTechCommunity: plan.includeTechCommunity,
        depth,
        cutoffDate,
      }),
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const data = (await res.json()) as {
      mode: 'live_web' | 'offline_fallback';
      depth?: ResearchDepth;
      cutoffDate?: string | null;
      elapsedMs: number;
      rawScannedCount?: number;
      staleFilteredCount?: number;
      queriesExecuted: string[];
      sourcesChecked: ResearchSourceStatus[];
      items: Array<{
        id: string;
        title: string;
        snippet: string;
        source: string;
        publishedAt: string;
        url?: string;
        channel: 'news' | 'wiki' | 'community';
        angle?: EvidenceAngle;
      }>;
    };

    let clientStaleFiltered = 0;
    const webCards: ResearchEvidenceItem[] = [];
    for (let idx = 0; idx < (data.items ?? []).length; idx++) {
      const item = data.items[idx];
      const { freshness } = evaluateEvidenceFreshness(item.publishedAt, item.channel, cutoffDate ?? null, 365);
      // Drop stale (>365d) news/community posts for current-event queries so 2023 posts never pollute 2026 dossiers!
      if (!cutoffDate && freshness === 'stale') {
        clientStaleFiltered++;
        continue;
      }
      const cls = classifyEvidenceStance(`${item.title} ${item.snippet}`, plan.domain);
      const angle: EvidenceAngle = item.angle ?? (item.channel === 'wiki' ? 'dossier' : 'core');
      // Never override neutral text with query angle! Only use angle to hint faction association.
      const stance: EvidenceStance = cls.stance;
      const linkedFactionIndex =
        cls.stance !== 'neutral'
          ? cls.linkedFactionIndex
          : angle === 'risk'
            ? 2
            : angle === 'support'
              ? 1
              : angle === 'dossier'
                ? 0
                : cls.linkedFactionIndex;

      webCards.push({
        id: item.id || `ev_web_${idx}`,
        title: item.title,
        snippet: item.snippet,
        source: item.source,
        publishedAt: item.publishedAt,
        url: item.url,
        channel: item.channel,
        angle,
        stance,
        isAuthority: isAuthoritySource(item.source),
        freshness,
        linkedFactionIndex,
        included: true,
      });
    }

    const allItems = [userCard, ...webCards];
    const sourcesChecked = data.sourcesChecked ?? [];
    const entityTokens = [...plan.entities, ...(plan.wikiQuery ? [plan.wikiQuery] : [])];
    const credibility = computeCredibilityReport(allItems, sourcesChecked, { entityTokens });

    return {
      mode: webCards.length > 0 ? 'live_web' : 'offline_fallback',
      domain: plan.domain,
      domainProfile: plan.domainProfile,
      depth: data.depth ?? depth,
      cutoffDate: data.cutoffDate ?? cutoffDate ?? null,
      elapsedMs:
        data.elapsedMs ??
        Math.max(1, Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0)),
      rawScannedCount: data.rawScannedCount ?? webCards.length,
      staleFilteredCount: (data.staleFilteredCount ?? 0) + clientStaleFiltered,
      entities: plan.entities,
      queriesExecuted: data.queriesExecuted?.length ? data.queriesExecuted : plan.queries,
      sourcesChecked,
      items: allItems,
      credibility,
    };
  } catch (err) {
    const reason = err instanceof Error ? err.message : '检索接口不可达';
    const sourcesChecked: ResearchSourceStatus[] = [{ name: `联网检索代理不可用 (${reason})`, status: 'error', count: 0 }];
    const items = [userCard];
    return {
      mode: 'api_unavailable',
      domain: plan.domain,
      domainProfile: plan.domainProfile,
      depth,
      cutoffDate: cutoffDate ?? null,
      elapsedMs: Math.max(1, Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0)),
      rawScannedCount: 0,
      staleFilteredCount: 0,
      apiErrorNote: '当前为纯静态演示或后端检索代理未启动（/api/research 不可达），已跳过联网检索，仅基于你的输入做离线框架建模。',
      entities: plan.entities,
      queriesExecuted: plan.queries,
      sourcesChecked,
      items,
      credibility: computeCredibilityReport(items, sourcesChecked, { apiUnavailable: true }),
    };
  }
}

export async function runSupplementalSearch(
  keyword: string,
  cutoffDate?: string,
  domain: TopicDomain = 'public_society'
): Promise<ResearchEvidenceItem[]> {
  const q = keyword.trim();
  if (!q || typeof fetch !== 'function') return [];
  try {
    const res = await fetch('/api/research', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        coreQuery: q,
        globalQuery: q,
        depth: 'standard',
        cutoffDate,
      }),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      items?: Array<{
        id: string;
        title: string;
        snippet: string;
        source: string;
        publishedAt: string;
        url?: string;
        channel: 'news' | 'wiki' | 'community';
        angle?: EvidenceAngle;
      }>;
    };
    return (data.items ?? []).slice(0, 6).map((item, idx) => {
      const cls = classifyEvidenceStance(`${item.title} ${item.snippet}`, domain);
      return {
        id: `ev_extra_${Date.now().toString(36).slice(-4)}_${idx}`,
        title: item.title,
        snippet: item.snippet,
        source: item.source,
        publishedAt: item.publishedAt,
        url: item.url,
        channel: item.channel,
        angle: item.angle ?? 'core',
        stance: cls.stance,
        isAuthority: isAuthoritySource(item.source),
        linkedFactionIndex: cls.linkedFactionIndex,
        included: true,
      };
    });
  } catch {
    return [];
  }
}

import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

function decodeXmlEntities(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseRssItems(xml: string, limit = 8) {
  const items: Array<{
    title: string;
    snippet: string;
    source: string;
    publishedAt: string;
    url: string;
  }> = [];

  const itemRegex = /<item>([\s\S]*?)<\/item>/g;
  let m: RegExpExecArray | null;
  while ((m = itemRegex.exec(xml)) !== null && items.length < limit) {
    const block = m[1];
    const titleRaw = block.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? '';
    const linkRaw = block.match(/<link>([\s\S]*?)<\/link>/)?.[1] ?? '';
    const pubDateRaw = block.match(/<pubDate>([\s\S]*?)<\/pubDate>/)?.[1] ?? '';
    const sourceRaw =
      block.match(/<source[^>]*>([\s\S]*?)<\/source>/)?.[1] ??
      block.match(/<News:Source[^>]*>([\s\S]*?)<\/News:Source>/i)?.[1] ??
      '';
    const descRaw = block.match(/<description>([\s\S]*?)<\/description>/)?.[1] ?? '';

    const fullTitle = decodeXmlEntities(titleRaw);
    const source =
      decodeXmlEntities(sourceRaw) ||
      (fullTitle.includes(' - ') ? fullTitle.split(' - ').pop() || '公开资讯源' : '公开资讯源');
    const cleanTitle = fullTitle.includes(' - ') ? fullTitle.replace(/\s+-\s+[^-]+$/, '').trim() : fullTitle;
    let cleanSnippet = decodeXmlEntities(descRaw);
    // Avoid snippet being an exact copy of title + source
    if (cleanSnippet.length < cleanTitle.length + 8 && cleanSnippet.includes(cleanTitle.slice(0, 12))) {
      cleanSnippet = cleanTitle;
    }
    cleanSnippet = cleanSnippet.slice(0, 180) || cleanTitle;

    let publishedAt = '近期快讯';
    if (pubDateRaw) {
      const dt = new Date(pubDateRaw);
      if (!Number.isNaN(dt.getTime())) {
        publishedAt = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
      }
    }

    if (cleanTitle) {
      items.push({
        title: cleanTitle,
        snippet: cleanSnippet,
        source,
        publishedAt,
        url: decodeXmlEntities(linkRaw),
      });
    }
  }
  return items;
}

async function fetchWithTimeout(url: string, timeoutMs = 4800): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, {
      signal: ctrl.signal,
      headers: {
        'User-Agent': 'Tuiyan-DeepResearch/2.1',
        Accept: 'application/json, application/xml, text/xml, */*',
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

function addOneDay(dateStr: string): string {
  const dt = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(dt.getTime())) return dateStr;
  dt.setUTCDate(dt.getUTCDate() + 1);
  return dt.toISOString().slice(0, 10);
}

/**
 * Local dev middleware for:
 * 1) `/api/llm-proxy`: proxies OpenAI-compatible LLM requests to avoid browser CORS blocks.
 * 2) `/api/research`: deep multi-angle zero-key web intelligence retrieval
 *    (Google News ZH 3-angle + Google News Global + Bing News ZH + Wikipedia ZH Extract/Search + HN).
 */
function attachGenesisMiddlewares(middlewares: {
  use: (path: string, handler: (req: any, res: any) => void | Promise<void>) => void;
}) {
  middlewares.use('/api/llm-proxy', async (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.end(JSON.stringify({ error: 'Method Not Allowed' }));
          return;
        }
        try {
          const chunks: Buffer[] = [];
          for await (const chunk of req) {
            chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
          }
          const raw = Buffer.concat(chunks).toString('utf8');
          const payload = JSON.parse(raw) as {
            targetUrl: string;
            apiKey?: string;
            body: Record<string, unknown>;
          };

          if (!payload.targetUrl || !/^https?:\/\//i.test(payload.targetUrl)) {
            res.statusCode = 400;
            res.end(JSON.stringify({ error: 'Invalid targetUrl' }));
            return;
          }

          const headers: Record<string, string> = {
            'Content-Type': 'application/json',
          };
          if (payload.apiKey) {
            headers.Authorization = `Bearer ${payload.apiKey}`;
          }

          const upstream = await fetch(payload.targetUrl, {
            method: 'POST',
            headers,
            body: JSON.stringify(payload.body),
          });

          const text = await upstream.text();
          res.statusCode = upstream.status;
          res.setHeader('Content-Type', upstream.headers.get('content-type') || 'application/json');
          res.end(text);
        } catch (err) {
          res.statusCode = 502;
          res.setHeader('Content-Type', 'application/json');
          res.end(
            JSON.stringify({
              error: err instanceof Error ? err.message : 'LLM proxy request failed',
            })
          );
        }
      });

      middlewares.use('/api/research', async (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.end(JSON.stringify({ error: 'Method Not Allowed' }));
          return;
        }
        const t0 = Date.now();
        try {
          const chunks: Buffer[] = [];
          for await (const chunk of req) {
            chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
          }
          const raw = Buffer.concat(chunks).toString('utf8');
          const payload = JSON.parse(raw) as {
            coreQuery?: string;
            riskQuery?: string;
            supportQuery?: string;
            globalQuery?: string;
            wikiQuery?: string;
            queries?: string[];
            depth?: 'standard' | 'deep';
            cutoffDate?: string; // YYYY-MM-DD strict blind cutoff!
            includeTechCommunity?: boolean;
          };

          const depth = payload.depth === 'standard' ? 'standard' : 'deep';
          const cutoffDate =
            payload.cutoffDate && /^\d{4}-\d{2}-\d{2}$/.test(payload.cutoffDate.trim())
              ? payload.cutoffDate.trim()
              : undefined;
          const beforeFilter = cutoffDate ? ` before:${addOneDay(cutoffDate)}` : '';

          const coreQuery = (payload.coreQuery ?? payload.queries?.[0] ?? '').trim();
          const riskQuery = (payload.riskQuery ?? '').trim();
          const supportQuery = (payload.supportQuery ?? '').trim();
          const globalQuery = (payload.globalQuery ?? payload.queries?.[1] ?? '').trim();
          const wikiQuery = (payload.wikiQuery ?? coreQuery).trim();

          const perFeedLimit = depth === 'deep' ? 7 : 4;
          const maxReturned = depth === 'deep' ? 28 : 12;

          const sourcesChecked: Array<{ name: string; status: 'ok' | 'error'; count: number; angle: string }> = [];
          const collected: Array<{
            id: string;
            title: string;
            snippet: string;
            source: string;
            publishedAt: string;
            url: string;
            channel: 'news' | 'wiki' | 'community';
            angle: 'core' | 'risk' | 'support' | 'dossier';
          }> = [];

          const tasks: Array<Promise<void>> = [];

          // 1. Google News ZH — Core Progression Angle (with automatic single-token fallback if compound query hits <2!)
          if (coreQuery) {
            tasks.push(
              (async () => {
                try {
                  const q = `${coreQuery}${beforeFilter}`;
                  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=zh-CN&gl=CN&ceid=CN:zh-Hans`;
                  const r = await fetchWithTimeout(url, 4600);
                  if (!r.ok) throw new Error(`HTTP ${r.status}`);
                  let parsed = parseRssItems(await r.text(), perFeedLimit);
                  if (parsed.length < 2 && coreQuery.includes(' ')) {
                    const fallbackToken = coreQuery.split(/\s+/)[0];
                    const fbUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(`${fallbackToken}${beforeFilter}`)}&hl=zh-CN&gl=CN&ceid=CN:zh-Hans`;
                    const fbRes = await fetchWithTimeout(fbUrl, 3600);
                    if (fbRes.ok) {
                      parsed = [...parsed, ...parseRssItems(await fbRes.text(), perFeedLimit)].slice(0, perFeedLimit);
                    }
                  }
                  sourcesChecked.push({ name: 'Google News 中文·核心进展', status: 'ok', count: parsed.length, angle: 'core' });
                  parsed.forEach((p, idx) => collected.push({ id: `gn_core_${idx}`, ...p, channel: 'news', angle: 'core' }));
                } catch {
                  sourcesChecked.push({ name: 'Google News 中文·核心进展', status: 'error', count: 0, angle: 'core' });
                }
              })()
            );
          }

          // 2. Bing News ZH — Independent Second Chinese Search Engine (with automatic single-token fallback!)
          if (coreQuery && !cutoffDate) {
            tasks.push(
              (async () => {
                try {
                  const bingLimit = depth === 'deep' ? 6 : 3;
                  const url = `https://www.bing.com/news/search?q=${encodeURIComponent(coreQuery)}&format=rss&setlang=zh-hans`;
                  const r = await fetchWithTimeout(url, 4200);
                  if (!r.ok) throw new Error(`HTTP ${r.status}`);
                  let parsed = parseRssItems(await r.text(), bingLimit);
                  if (parsed.length < 2 && coreQuery.includes(' ')) {
                    const fallbackToken = coreQuery.split(/\s+/)[0];
                    const fbUrl = `https://www.bing.com/news/search?q=${encodeURIComponent(fallbackToken)}&format=rss&setlang=zh-hans`;
                    const fbRes = await fetchWithTimeout(fbUrl, 3400);
                    if (fbRes.ok) {
                      parsed = [...parsed, ...parseRssItems(await fbRes.text(), bingLimit)].slice(0, bingLimit);
                    }
                  }
                  sourcesChecked.push({ name: 'Bing News 中文交叉印证', status: 'ok', count: parsed.length, angle: 'core' });
                  parsed.forEach((p, idx) => collected.push({ id: `bing_zh_${idx}`, ...p, channel: 'news', angle: 'core' }));
                } catch {
                  sourcesChecked.push({ name: 'Bing News 中文交叉印证', status: 'error', count: 0, angle: 'core' });
                }
              })()
            );
          }

          // 3. Google News ZH — Adversarial Risk / Bear / Regulatory Angle
          if (riskQuery && depth === 'deep') {
            tasks.push(
              (async () => {
                try {
                  const q = `${riskQuery}${beforeFilter}`;
                  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=zh-CN&gl=CN&ceid=CN:zh-Hans`;
                  const r = await fetchWithTimeout(url, 4600);
                  if (!r.ok) throw new Error(`HTTP ${r.status}`);
                  const parsed = parseRssItems(await r.text(), 6);
                  sourcesChecked.push({ name: 'Google News 中文·风险/反方视角', status: 'ok', count: parsed.length, angle: 'risk' });
                  parsed.forEach((p, idx) => collected.push({ id: `gn_risk_${idx}`, ...p, channel: 'news', angle: 'risk' }));
                } catch {
                  sourcesChecked.push({ name: 'Google News 中文·风险/反方视角', status: 'error', count: 0, angle: 'risk' });
                }
              })()
            );
          }

          // 4. Google News ZH — Support / Customer / Rebound Counter-Angle
          if (supportQuery && depth === 'deep') {
            tasks.push(
              (async () => {
                try {
                  const q = `${supportQuery}${beforeFilter}`;
                  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=zh-CN&gl=CN&ceid=CN:zh-Hans`;
                  const r = await fetchWithTimeout(url, 4600);
                  if (!r.ok) throw new Error(`HTTP ${r.status}`);
                  const parsed = parseRssItems(await r.text(), 6);
                  sourcesChecked.push({ name: 'Google News 中文·基本盘/正方视角', status: 'ok', count: parsed.length, angle: 'support' });
                  parsed.forEach((p, idx) => collected.push({ id: `gn_sup_${idx}`, ...p, channel: 'news', angle: 'support' }));
                } catch {
                  sourcesChecked.push({ name: 'Google News 中文·基本盘/正方视角', status: 'error', count: 0, angle: 'support' });
                }
              })()
            );
          }

          // 5. Google News Global (English / International Media)
          if (globalQuery) {
            tasks.push(
              (async () => {
                try {
                  const q = `${globalQuery}${beforeFilter}`;
                  const isAscii = /^[\x00-\x7F\s:.-]+$/.test(q);
                  const url = isAscii
                    ? `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=en-US&gl=US&ceid=US:en`
                    : `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=zh-TW&gl=TW&ceid=TW:zh-Hant`;
                  const r = await fetchWithTimeout(url, 4600);
                  if (!r.ok) throw new Error(`HTTP ${r.status}`);
                  const parsed = parseRssItems(await r.text(), depth === 'deep' ? 6 : 3);
                  sourcesChecked.push({
                    name: isAscii ? 'Google News 全球英文媒体' : 'Google News 港台海外视角',
                    status: 'ok',
                    count: parsed.length,
                    angle: 'dossier',
                  });
                  parsed.forEach((p, idx) => collected.push({ id: `gn_global_${idx}`, ...p, channel: 'news', angle: 'dossier' }));
                } catch {
                  sourcesChecked.push({ name: 'Google News 全球媒体', status: 'error', count: 0, angle: 'dossier' });
                }
              })()
            );
          }

          // 6. Wikipedia ZH Full Lead Extract + Search (Deep Entity Dossier)
          if (wikiQuery) {
            tasks.push(
              (async () => {
                try {
                  const [extractRes, searchRes] = await Promise.all([
                    fetchWithTimeout(
                      `https://zh.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(wikiQuery)}&prop=extracts&exintro=1&explaintext=1&redirects=1&format=json`,
                      3800
                    ),
                    fetchWithTimeout(
                      `https://zh.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(wikiQuery)}&format=json&srlimit=3`,
                      3800
                    ),
                  ]);

                  let hitCount = 0;
                  if (extractRes.ok) {
                    const exJson = (await extractRes.json()) as {
                      query?: { pages?: Record<string, { pageid?: number; title?: string; extract?: string }> };
                    };
                    const pages = Object.values(exJson.query?.pages ?? {});
                    for (const pg of pages) {
                      if (pg.pageid && pg.extract && pg.extract.trim().length > 40) {
                        hitCount++;
                        collected.push({
                          id: `wiki_extract_${pg.pageid}`,
                          title: `${pg.title} · 实体核心背景摘要`,
                          snippet: pg.extract.replace(/\s+/g, ' ').trim().slice(0, 220),
                          source: 'Wikipedia 深度实体档案',
                          publishedAt: '长期背景档案',
                          url: `https://zh.wikipedia.org/?curid=${pg.pageid}`,
                          channel: 'wiki',
                          angle: 'dossier',
                        });
                      }
                    }
                  }

                  if (searchRes.ok) {
                    const sJson = (await searchRes.json()) as {
                      query?: { search?: Array<{ title: string; snippet: string; pageid: number; timestamp?: string }> };
                    };
                    const hits = sJson.query?.search ?? [];
                    hits.slice(0, 2).forEach((h, idx) => {
                      hitCount++;
                      collected.push({
                        id: `wiki_s_${idx}`,
                        title: `${h.title}（关联背景条目）`,
                        snippet: decodeXmlEntities(h.snippet).slice(0, 170),
                        source: 'Wikipedia 中文百科',
                        publishedAt: h.timestamp ? h.timestamp.slice(0, 10) : '百科档案',
                        url: `https://zh.wikipedia.org/?curid=${h.pageid}`,
                        channel: 'wiki',
                        angle: 'dossier',
                      });
                    });
                  }

                  sourcesChecked.push({ name: 'Wikipedia 实体深度档案', status: 'ok', count: hitCount, angle: 'dossier' });
                } catch {
                  sourcesChecked.push({ name: 'Wikipedia 实体深度档案', status: 'error', count: 0, angle: 'dossier' });
                }
              })()
            );
          }

          // 7. Hacker News Algolia (Global Industry / Engineer Sentiment for Tech & Finance — restricted to recent 365 days!)
          if (payload.includeTechCommunity && globalQuery && depth === 'deep' && !cutoffDate) {
            tasks.push(
              (async () => {
                try {
                  const recentEpoch = Math.floor(Date.now() / 1000) - 365 * 86400;
                  const url = `https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(globalQuery)}&tags=story&numericFilters=${encodeURIComponent(`created_at_i>${recentEpoch}`)}&hitsPerPage=4`;
                  const r = await fetchWithTimeout(url, 3600);
                  if (!r.ok) throw new Error(`HTTP ${r.status}`);
                  const json = (await r.json()) as {
                    hits?: Array<{ objectID: string; title?: string; url?: string; points?: number; num_comments?: number; created_at?: string }>;
                  };
                  const hits = (json.hits ?? []).filter((h) => h.title);
                  sourcesChecked.push({ name: 'Hacker News 科技一线讨论', status: 'ok', count: hits.length, angle: 'dossier' });
                  hits.forEach((h, idx) => {
                    collected.push({
                      id: `hn_${idx}`,
                      title: String(h.title),
                      snippet: `全球科技与工程社区热议（${h.points ?? 0} 赞 · ${h.num_comments ?? 0} 条评论），反映一线技术圈真实情绪。`,
                      source: 'Hacker News 科技社区',
                      publishedAt: h.created_at ? h.created_at.slice(0, 10) : '社区讨论',
                      url: h.url || `https://news.ycombinator.com/item?id=${h.objectID}`,
                      channel: 'community',
                      angle: 'dossier',
                    });
                  });
                } catch {
                  sourcesChecked.push({ name: 'Hacker News 科技一线讨论', status: 'error', count: 0, angle: 'dossier' });
                }
              })()
            );
          }

          await Promise.all(tasks);

          // Strict cutoff filter if cutoffDate was provided, OR freshness filter (last 365 days) for current-event queries!
          const staleCutoffDate = (() => {
            const d = new Date();
            d.setUTCDate(d.getUTCDate() - 365);
            return d.toISOString().slice(0, 10);
          })();
          let staleFilteredCount = 0;
          const timeFiltered = cutoffDate
            ? collected.filter((item) => {
                if (item.channel === 'wiki') return true;
                if (!/^\d{4}-\d{2}-\d{2}$/.test(item.publishedAt)) return false;
                return item.publishedAt <= cutoffDate;
              })
            : collected.filter((item) => {
                if (item.channel === 'wiki') return true;
                if (/^\d{4}-\d{2}-\d{2}$/.test(item.publishedAt) && item.publishedAt < staleCutoffDate) {
                  staleFilteredCount++;
                  return false;
                }
                return true;
              });

          // Smart deduplication + round-robin angle interleaving so all 4 angles stay balanced!
          const seen = new Set<string>();
          const unique = timeFiltered.filter((item) => {
            const norm = item.title
              .toLowerCase()
              .replace(/[\s\p{P}]+/gu, '')
              .slice(0, 22);
            if (!norm || seen.has(norm)) return false;
            seen.add(norm);
            return true;
          });

          const byAngle: Record<string, typeof unique> = {
            core: unique.filter((i) => i.angle === 'core'),
            risk: unique.filter((i) => i.angle === 'risk'),
            support: unique.filter((i) => i.angle === 'support'),
            dossier: unique.filter((i) => i.angle === 'dossier'),
          };
          const interleaved: typeof unique = [];
          const order = ['core', 'risk', 'support', 'dossier'] as const;
          for (let round = 0; round < 10 && interleaved.length < maxReturned; round++) {
            for (const ang of order) {
              const cand = byAngle[ang][round];
              if (cand && interleaved.length < maxReturned) {
                interleaved.push(cand);
              }
            }
          }

          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/json');
          res.end(
            JSON.stringify({
              mode: interleaved.length > 0 ? 'live_web' : 'offline_fallback',
              depth,
              cutoffDate: cutoffDate ?? null,
              elapsedMs: Math.max(1, Date.now() - t0),
              rawScannedCount: collected.length,
              staleFilteredCount,
              queriesExecuted: [coreQuery, riskQuery, supportQuery, globalQuery].filter(Boolean),
              sourcesChecked,
              items: interleaved,
            })
          );
        } catch (err) {
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/json');
          res.end(
            JSON.stringify({
              mode: 'offline_fallback',
              depth: 'deep',
              cutoffDate: null,
              elapsedMs: Math.max(1, Date.now() - t0),
              rawScannedCount: 0,
              queriesExecuted: [],
              sourcesChecked: [{ name: '本地检索代理', status: 'error', count: 0, angle: 'core' }],
              items: [],
              error: err instanceof Error ? err.message : 'Research request failed',
            })
          );
        }
      });
}

function genesisServerPlugin(): Plugin {
  return {
    name: 'genesis-server-middleware',
    configureServer(server) {
      attachGenesisMiddlewares(server.middlewares);
    },
    configurePreviewServer(server) {
      attachGenesisMiddlewares(server.middlewares);
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), genesisServerPlugin()],
  server: {
    port: 5173,
    host: '127.0.0.1',
  },
});

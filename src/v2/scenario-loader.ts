import { validateScenario } from './schema';
import type { WorldScenario } from './types';

export interface ExternalScenarioMeta {
  id: string;
  name: string;
  subtitle: string;
  eraLabel: string;
  themeAccent: string;
  file: string;
  lang?: 'zh' | 'en';
  hasRealityTimeline?: boolean;
}

function resolvePublicPath(path: string): string {
  const metaEnv = (import.meta as ImportMeta & { env?: { BASE_URL?: string } }).env;
  const base = (metaEnv?.BASE_URL ?? './').replace(/\/+$/, '');
  const clean = path.replace(/^\/+/, '');
  if (!base || base === '.') return `./${clean}`;
  return `${base}/${clean}`;
}

/**
 * Fetches the decoupled external scenario catalog from scenarios/index.json.
 * Zero scenarios are hardcoded into the core UI bundle!
 */
export async function fetchExternalScenarioManifest(): Promise<ExternalScenarioMeta[]> {
  const res = await fetch(resolvePublicPath('scenarios/index.json'));
  if (!res.ok) {
    throw new Error(`无法加载外部案例目录 (${res.status})`);
  }
  const data = (await res.json()) as unknown;
  if (!Array.isArray(data)) {
    throw new Error('外部案例目录格式无效');
  }
  return data as ExternalScenarioMeta[];
}

/**
 * Dynamically fetches and Zod-validates a standalone .worldline.json scenario file on demand.
 */
export async function loadExternalScenarioByFile(filePath: string): Promise<WorldScenario> {
  const url = /^https?:\/\//i.test(filePath) ? filePath : resolvePublicPath(filePath);
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`无法加载剧本文件 ${filePath} (${res.status})`);
  }
  const raw = (await res.json()) as unknown;
  const validated = validateScenario(raw);
  if (!validated.ok) {
    throw new Error(`剧本校验失败：${validated.issues[0]?.message ?? '格式错误'}`);
  }
  return validated.data.scenario;
}

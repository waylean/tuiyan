export interface LLMConfig {
  providerId: string;
  baseUrl: string;
  apiKey: string;
  model: string;
  useLocalProxy: boolean;
  enableNarrator: boolean;
}

export interface LLMProviderPreset {
  id: string;
  label: string;
  baseUrl: string;
  defaultModel: string;
  requiresKey: boolean;
}

export const LLM_PROVIDER_PRESETS: LLMProviderPreset[] = [
  {
    id: 'deepseek',
    label: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-chat',
    requiresKey: true,
  },
  {
    id: 'openai',
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    requiresKey: true,
  },
  {
    id: 'gemini',
    label: 'Gemini (OpenAI 兼容)',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    defaultModel: 'gemini-2.5-flash',
    requiresKey: true,
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'openai/gpt-4o-mini',
    requiresKey: true,
  },
  {
    id: 'ollama',
    label: '本地 Ollama',
    baseUrl: 'http://localhost:11434/v1',
    defaultModel: 'qwen2.5:14b',
    requiresKey: false,
  },
];

const STORAGE_KEY = 'genesis_box_llm_config_v1';

export const DEFAULT_LLM_CONFIG: LLMConfig = {
  providerId: 'deepseek',
  baseUrl: 'https://api.deepseek.com/v1',
  apiKey: '',
  model: 'deepseek-chat',
  useLocalProxy: true,
  enableNarrator: true,
};

export function loadLLMConfig(): LLMConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_LLM_CONFIG };
    return { ...DEFAULT_LLM_CONFIG, ...(JSON.parse(raw) as Partial<LLMConfig>) };
  } catch {
    return { ...DEFAULT_LLM_CONFIG };
  }
}

export function saveLLMConfig(config: LLMConfig): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  } catch {
    // ignore storage quota issues
  }
}

export function isLLMConfigured(config: LLMConfig): boolean {
  if (!config.baseUrl.trim() || !config.model.trim()) return false;
  const preset = LLM_PROVIDER_PRESETS.find((p) => p.id === config.providerId);
  if (preset && !preset.requiresKey) return true;
  if (/localhost|127\.0\.0\.1/i.test(config.baseUrl)) return true;
  return config.apiKey.trim().length > 0;
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export async function chatCompletion(
  config: LLMConfig,
  messages: ChatMessage[],
  options: { jsonMode?: boolean; temperature?: number; maxTokens?: number } = {}
): Promise<string> {
  const base = config.baseUrl.replace(/\/+$/, '');
  const targetUrl = base.endsWith('/chat/completions') ? base : `${base}/chat/completions`;

  const body: Record<string, unknown> = {
    model: config.model,
    messages,
    temperature: options.temperature ?? 0.65,
    max_tokens: options.maxTokens ?? 3500,
  };
  if (options.jsonMode) {
    body.response_format = { type: 'json_object' };
  }

  let response: Response;
  if (config.useLocalProxy) {
    response = await fetch('/api/llm-proxy', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        targetUrl,
        apiKey: config.apiKey.trim() || undefined,
        body,
      }),
    });
    // Fallback to direct call if proxy route doesn't exist (e.g. static deployment)
    if (response.status === 404) {
      response = await directFetch(targetUrl, config.apiKey, body);
    }
  } else {
    response = await directFetch(targetUrl, config.apiKey, body);
  }

  if (!response.ok) {
    const errText = await response.text().catch(() => response.statusText);
    throw new Error(`LLM API 错误 (${response.status}): ${errText.slice(0, 260)}`);
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
    error?: { message?: string };
  };

  if (data.error?.message) {
    throw new Error(`LLM 返回错误: ${data.error.message}`);
  }

  const content = data.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error('LLM 返回了空内容');
  }
  return content;
}

async function directFetch(targetUrl: string, apiKey: string, body: Record<string, unknown>): Promise<Response> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (apiKey.trim()) {
    headers.Authorization = `Bearer ${apiKey.trim()}`;
  }
  return fetch(targetUrl, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
}

export function extractJsonObject(raw: string): unknown {
  const trimmed = raw.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced?.[1]) {
      return JSON.parse(fenced[1].trim());
    }
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start >= 0 && end > start) {
      return JSON.parse(trimmed.slice(start, end + 1));
    }
    throw new Error('无法从模型输出中提取有效的 JSON 对象');
  }
}

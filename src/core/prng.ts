/**
 * Deterministic PRNG (Mulberry32) + lightweight 2D fractal value noise.
 */

export class PRNG {
  private state: number;

  constructor(seed: number) {
    this.state = seed >>> 0 || 0x9e3779b9;
  }

  next(): number {
    let t = (this.state += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  range(min: number, max: number): number {
    return min + this.next() * (max - min);
  }

  int(min: number, maxInclusive: number): number {
    return Math.floor(this.range(min, maxInclusive + 1));
  }

  pick<T>(arr: readonly T[]): T {
    return arr[Math.floor(this.next() * arr.length)];
  }
}

function hash2d(x: number, y: number, seed: number): number {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  h = (h ^ (h >>> 13)) >>> 0;
  h = Math.imul(h, 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

function valueNoise2d(x: number, y: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = smoothstep(x - xi);
  const yf = smoothstep(y - yi);

  const n00 = hash2d(xi, yi, seed);
  const n10 = hash2d(xi + 1, yi, seed);
  const n01 = hash2d(xi, yi + 1, seed);
  const n11 = hash2d(xi + 1, yi + 1, seed);

  const nx0 = n00 + (n10 - n00) * xf;
  const nx1 = n01 + (n11 - n01) * xf;
  return nx0 + (nx1 - nx0) * yf;
}

export function fbm2d(x: number, y: number, seed: number, octaves = 4): number {
  let value = 0;
  let amplitude = 0.5;
  let frequency = 1;
  let norm = 0;

  for (let i = 0; i < octaves; i++) {
    value += valueNoise2d(x * frequency, y * frequency, seed + i * 1013) * amplitude;
    norm += amplitude;
    amplitude *= 0.5;
    frequency *= 2.02;
  }
  return value / norm;
}

const NAME_PREFIXES = [
  '星', '晨', '奥', '艾', '林', '洛', '希', '凯', '聂', '叶',
  '苏', '云', '墨', '苍', '白', '赤', '玄', '青', '明', '远',
];

const NAME_SUFFIXES = [
  '航', '澜', '风', '汐', '泽', '鸣', '川', '澈', '辰', '歌',
  '霜', '岚', '岩', '昭', '尘', '羽', '弦', '安', '宁', '恒',
];

const KINGDOM_SUFFIXES = ['帝国', '联邦', '王国', '公国', '圣庭', '联盟', '议会', '领'];

export function generatePersonName(rng: PRNG): string {
  return rng.pick(NAME_PREFIXES) + rng.pick(NAME_SUFFIXES) + (rng.next() < 0.35 ? rng.pick(NAME_SUFFIXES) : '');
}

export function generateKingdomName(rng: PRNG, speciesName: string, presets?: string[], used?: Set<string>): string {
  if (presets && presets.length > 0) {
    const unused = presets.filter((n) => !used?.has(n));
    if (unused.length > 0) return rng.pick(unused);
  }
  const base = rng.pick(NAME_PREFIXES) + rng.pick(NAME_SUFFIXES) + rng.pick(KINGDOM_SUFFIXES);
  if (!used?.has(base)) return base;
  return `${speciesName}${rng.pick(NAME_PREFIXES)}${rng.pick(KINGDOM_SUFFIXES)}`;
}

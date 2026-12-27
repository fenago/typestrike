// The player model: one node per key, one edge ("road") per ordered pair of keys.
// Everything else (map, bosses, text selection, coaching, the GNN) reads from this.
import { physical } from './curriculum.ts';

export interface Stat {
  /** Smoothed milliseconds to press (from the previous key). */
  ms: number;
  /** Smoothed error probability, 0..1. */
  err: number;
  n: number;
  /** Days this memory lasts before it fades by half. Grows with spaced success. */
  half: number;
  last: number;
  /** Has this ever been mastered? Lets us celebrate repairs. */
  lit?: boolean;
}

export interface Skill {
  keys: Record<string, Stat>;
  roads: Record<string, Stat>;
  /** Which wrong key was hit for which intended key: "b>v" -> count. */
  slips: Record<string, number>;
  /** Player's typical ms per key; the yardstick for "slow". */
  baseMs: number;
}

export const DAY = 86_400_000;
export const emptySkill = (): Skill => ({ keys: {}, roads: {}, slips: {}, baseMs: 600 });
const fresh = (ms: number, now: number): Stat => ({ ms, err: 0.15, n: 0, half: 1, last: now });

/** Low-count stats move fast, settled ones move slowly. */
const rate = (n: number) => Math.max(0.08, 1 / (n + 2));

export interface Stroke {
  /** Intended character. */
  want: string;
  got: string;
  ok: boolean;
  /** Milliseconds since previous keydown. */
  ms: number;
  /** Previous intended character, if any. */
  prev: string | null;
  /** Previous key was still held down when this one was pressed. */
  overlap: boolean;
  at: number;
}

export function observe(s: Skill, k: Stroke): void {
  const want = physical(k.want).key;
  const ms = Math.min(2500, Math.max(30, k.ms));
  const touch = (m: Record<string, Stat>, id: string) => {
    const st = (m[id] ??= fresh(s.baseMs, k.at));
    const a = rate(st.n);
    st.err += a * ((k.ok ? 0 : 1) - st.err);
    // Only clean strokes say anything about speed.
    if (k.ok && k.prev !== null) st.ms += a * (ms - st.ms);
    const gap = (k.at - st.last) / DAY;
    if (k.ok && gap > 0.5) st.half = Math.min(60, st.half * (1 + Math.min(1.5, gap / st.half)));
    if (!k.ok) st.half = Math.max(0.5, st.half * 0.9);
    st.n++; st.last = k.at;
  };
  touch(s.keys, want);
  if (k.prev && k.prev !== ' ' && want !== ' ') touch(s.roads, physical(k.prev).key + want);
  if (!k.ok) { const id = `${want}>${physical(k.got).key}`; s.slips[id] = (s.slips[id] ?? 0) + 1; }
  if (k.ok && k.prev) s.baseMs += 0.004 * (ms - s.baseMs);
}

/** 0..1: how well-lit a key or road is right now, including forgetting. */
export function light(st: Stat | undefined, baseMs: number, now: number): number {
  if (!st || st.n === 0) return 0;
  const accuracy = Math.max(0, 1 - st.err * 5);
  const speed = Math.min(1, Math.max(0, 1.9 - st.ms / Math.max(baseMs, 90)));
  const seen = Math.min(1, st.n / 12);
  const memory = 2 ** (-Math.max(0, (now - st.last) / DAY) / (st.half * 4));
  return accuracy * (0.35 + 0.65 * speed) * seen * (0.4 + 0.6 * memory);
}

export const MASTERED = 0.62;

export interface Weak { road: string; need: number; stat: Stat }
/** Roads most worth practising: seen enough to judge, dim now, and common in real text. */
export function weakRoads(s: Skill, now: number, count: number, letters?: string): Weak[] {
  return Object.entries(s.roads)
    .filter(([r, st]) => st.n >= 4 && /^[a-z]{2}$/.test(r) && (!letters || (letters.includes(r[0]) && letters.includes(r[1]))))
    .map(([road, stat]) => ({ road, stat, need: (1 - light(stat, s.baseMs, now)) * Math.min(1, 0.4 + stat.n / 40) }))
    .sort((a, b) => b.need - a.need).slice(0, count);
}

export function topSlip(s: Skill): { key: string; wrong: string; n: number } | null {
  let best: { key: string; wrong: string; n: number } | null = null;
  for (const [id, n] of Object.entries(s.slips)) {
    const key = id[0], wrong = id.slice(2);
    if (key !== ' ' && wrong && wrong !== ' ' && (!best || n > best.n)) best = { key, wrong, n };
  }
  return best && best.n >= 3 ? best : null;
}

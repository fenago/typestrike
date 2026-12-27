// Picks what to type. Prefers Gemma-written lines, steers towards weak roads, never uses unknown letters.
import { LESSONS, lettersAt, lessonIndex, type Lesson } from './curriculum.ts';
import type { Form } from './director.ts';
import { challengeMix } from './director.ts';
import { weakRoads, type Skill } from './skill.ts';

export interface Pack {
  lines: Record<string, string[]>;
  banks: Record<string, string[]>;
  story: Record<string, Story>;
  coach: Record<string, string[]>;
  creatures: { name: string; blurb: string; body: string; hue: number }[];
}
export interface Story { intro: string; lit: string[]; bossIntro: string; taunts: string[]; bossDefeat: string; outro: string }

export type Rng = () => number;
const pick = <T,>(a: readonly T[], rng: Rng) => a[Math.floor(rng() * a.length)];

/** Weighted sample: common words more often, words on weak roads much more often. */
export function pickWords(words: readonly string[], letters: string, roads: string[], n: number, mix: number, rng: Rng, mustUse = ''): string[] {
  const pool = words.filter((w) => w.length > 1 && w.length <= 9 && [...w].every((c) => letters.includes(c))).slice(0, 700);
  if (pool.length < 4) return [];
  const weight = pool.map((w, i) => {
    const hits = roads.reduce((t, r) => t + (w.includes(r) ? 1 : 0), 0);
    const fresh = [...mustUse].some((c) => w.includes(c)) ? 3 : 1;
    return fresh * (1 / Math.sqrt(i + 8)) * (1 + hits * 10 * mix);
  });
  const total = weight.reduce((a, b) => a + b, 0);
  const out: string[] = [];
  for (let guard = 0; out.length < n && guard < n * 30; guard++) {
    let t = rng() * total, i = 0;
    while (t > weight[i] && i < pool.length - 1) t -= weight[i++];
    if (!out.slice(-3).includes(pool[i])) out.push(pool[i]);
  }
  return out;
}

/** First steps, before any words are possible. */
function drill(adds: string, letters: string, n: number, rng: Rng): string {
  const out: string[] = [];
  while (out.join(' ').length < n) {
    const len = 2 + Math.floor(rng() * 3);
    let g = '';
    while (g.length < len) g += rng() < 0.65 ? pick([...adds], rng) : pick([...letters], rng);
    out.push(g);
  }
  return out.join(' ');
}

const trimTo = (s: string, n: number) => (s.length <= n ? s : s.slice(0, s.lastIndexOf(' ', n) > n * 0.5 ? s.lastIndexOf(' ', n) : n)).trim();
export const roadHits = (line: string, roads: string[]) => roads.reduce((t, r) => t + line.toLowerCase().split(r).length - 1, 0);

export interface Ask { lesson: Lesson; skill: Skill; form: Form; words: readonly string[]; pack: Pack; chars: number; rng: Rng; now: number; recent?: string[]; predicted?: string[] }

export function buildText(a: Ask): string {
  const { lesson, rng } = a;
  const letters = lettersAt(lesson.id);
  const mix = challengeMix(a.form);
  const weak = [...weakRoads(a.skill, a.now, 5, letters).map((w) => w.road), ...(a.predicted ?? [])];
  const focus = lesson.mode === 'boss' ? weak : [...weak.slice(0, 3), ...(lesson.chunks ?? [])];
  const fresh = lesson.adds.replace(/[^a-z]/g, '');
  const lines = lesson.bank ? a.pack.banks[lesson.bank] : a.pack.lines[lesson.id];
  const playable = a.words.filter((w) => w.length > 1 && [...w].every((c) => letters.includes(c))).length;
  if (playable < 12) return trimTo(drill(fresh || letters, letters, a.chars, rng), a.chars);

  // Introducing a letter starts with a short warm-up on that letter alone.
  const parts: string[] = [];
  if (fresh && lesson.world <= 2) parts.push(drill(fresh, letters, 10, rng));
  else if (lesson.id === '6-1' || lesson.id === '6-4') parts.push(drill(lesson.adds, lesson.adds, 8, rng));

  const unused = (lines ?? []).filter((l) => !a.recent?.includes(l));
  const ranked = (unused.length ? unused : lines ?? []).map((l) => ({ l, s: rng() + mix * Math.min(3, roadHits(l, weak)) * 0.4 })).sort((x, y) => y.s - x.s).map((x) => x.l);
  const wordy = !lesson.bank && (!ranked.length || rng() < 0.35 || lesson.mode === 'strike');
  while (parts.join(' ').length < a.chars) {
    const line = wordy ? undefined : ranked.shift();
    if (line) { parts.push(line); if (parts.join(' ').length > a.chars * 0.8) break; }
    else if (lesson.bank && ranked.length === 0 && lines?.length) { parts.push(pick(lines, rng)); break; }
    else parts.push(...pickWords(a.words, letters, focus, 4, mix, rng, fresh));
  }
  const text = parts.join(' ');
  // Whole sentences are kept whole; word lists can be cut anywhere.
  return lesson.bank ? text : trimTo(text, Math.max(a.chars * 1.25, 12));
}

/** Longer rounds as players get faster, so a round always lasts about 30 to 45 seconds. */
export function roundLength(f: Form, lesson: Lesson): number {
  const seconds = lesson.mode === 'boss' ? 50 : lesson.mode === 'race' ? 25 : 34;
  return Math.round(Math.min(420, Math.max(28, (Math.max(8, f.wpm) * 5 * seconds) / 60)));
}

export const isKnownText = (s: string, letters: string) => [...s].every((c) => c === ' ' || letters.includes(c));
export const furthest = (done: Record<string, number>) => LESSONS.reduce((m, l) => (done[l.id] ? Math.max(m, lessonIndex(l.id) + 1) : m), 0);

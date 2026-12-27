// Motivation layer: XP, streaks, quests, leagues, chests, pledges, badges.
// Rules of the house: nothing is sold, mistakes never lock you out, odds are shown,
// and rivals are openly simulated.
import { WORLDS } from './curriculum.ts';
import { payout } from './director.ts';
import { hash, seeded } from './rng.ts';
import type { Result } from './typing.ts';

export const dayKey = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const noon = (key: string) => new Date(`${key}T12:00:00`).getTime();
export const daysBetween = (a: string, b: string) => Math.round((noon(b) - noon(a)) / 86_400_000);
/** Monday of the week containing t. */
export const weekKey = (t: number) => { const d = new Date(t); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return dayKey(d.getTime()); };

// ---- XP ----
export interface XpLine { label: string; xp: number }
export function xpFor(r: Result, opts: { beat: boolean; chance: number; repaired: number; boss: boolean }): XpLine[] {
  const base = Math.round(Math.min(40, r.chars / 6) * (r.accuracy >= 0.85 ? 1 : 0.6));
  const out: XpLine[] = [{ label: 'Practice', xp: Math.max(3, base) }];
  if (r.accuracy >= 0.95) out.push({ label: r.accuracy === 1 ? 'Flawless' : 'Clean hands', xp: r.accuracy === 1 ? 12 : 6 });
  if (opts.beat && r.accuracy >= 0.9) out.push({ label: 'Beat your pace', xp: Math.round(10 * payout(opts.chance)) });
  if (opts.repaired) out.push({ label: opts.repaired === 1 ? 'Road lit' : `${opts.repaired} roads lit`, xp: Math.min(30, opts.repaired * 5) });
  if (opts.boss) out.push({ label: 'Boss befriended', xp: 30 });
  return out;
}
export const levelOf = (xp: number) => { let l = 1, need = 60, left = xp; while (left >= need) { left -= need; l++; need = Math.round(60 * l ** 1.25); } return { level: l, into: left, need }; };

// ---- Streak ----
export interface Streak { count: number; best: number; last: string; freezes: number; frozen: string[]; total: number }
export const newStreak = (): Streak => ({ count: 0, best: 0, last: '', freezes: 1, frozen: [], total: 0 });
/** Call when the app opens: spends freezes for missed days, or lets the streak rest. */
export function wakeStreak(s: Streak, today: string): Streak {
  if (!s.last) return s;
  const missed = daysBetween(s.last, today) - 1;
  if (missed <= 0) return s;
  if (missed <= s.freezes) {
    const covered = Array.from({ length: missed }, (_, i) => dayKey(noon(s.last) + (i + 1) * 86_400_000));
    return { ...s, freezes: s.freezes - missed, last: covered.at(-1)!, frozen: [...s.frozen, ...covered].slice(-30) };
  }
  return { ...s, count: 0 };
}
export function playedToday(s: Streak, today: string): { streak: Streak; grew: boolean } {
  if (s.last === today && s.count > 0) return { streak: s, grew: false };
  const count = s.count + 1;
  // A free freeze every seventh day, up to three held.
  return { grew: true, streak: { ...s, count, best: Math.max(s.best, count), last: today, total: s.total + 1, freezes: count % 7 === 0 ? Math.min(3, s.freezes + 1) : s.freezes } };
}

// ---- Pledge: a commitment device with an upside and no penalty ----
export interface Pledge { days: number; from: string; target: number }
export const pledgeReward = (days: number) => days * 12;

// ---- Quests ----
export type QuestKind = 'rounds' | 'clean' | 'stars' | 'relight' | 'xp' | 'combo' | 'beat';
export interface Quest { kind: QuestKind; goal: number; have: number; paid?: boolean }
const QUESTS: [QuestKind, number[]][] = [['rounds', [3, 4, 5]], ['clean', [2, 3]], ['stars', [5, 7]], ['relight', [2, 3, 4]], ['xp', [60, 90, 120]], ['combo', [40, 70, 100]], ['beat', [2, 3]]];
export const questText = (q: Quest) => ({
  rounds: `Finish ${q.goal} rounds`, clean: `Finish ${q.goal} rounds at 95% accuracy or better`, stars: `Earn ${q.goal} stars`,
  relight: `Light ${q.goal} roads`, xp: `Earn ${q.goal} XP`, combo: `Type ${q.goal} keys in a row without a miss`, beat: `Beat your pace ${q.goal} times`,
}[q.kind]);
export function dailyQuests(day: string): Quest[] {
  const rng = seeded(hash(`quests${day}`)); const pool = [...QUESTS];
  return Array.from({ length: 3 }, () => { const [[kind, goals]] = pool.splice(Math.floor(rng() * pool.length), 1); return { kind, goal: goals[Math.floor(rng() * goals.length)], have: 0 }; });
}
export interface RoundFacts { result: Result; stars: number; xp: number; repaired: number; beat: boolean }
export function advanceQuests(qs: Quest[], f: RoundFacts): Quest[] {
  const add: Record<QuestKind, number> = { rounds: 1, clean: f.result.accuracy >= 0.95 ? 1 : 0, stars: f.stars, relight: f.repaired, xp: f.xp, beat: f.beat ? 1 : 0, combo: 0 };
  return qs.map((q) => ({ ...q, have: Math.min(q.goal, q.kind === 'combo' ? Math.max(q.have, f.result.bestCombo) : q.have + add[q.kind]) }));
}

// ---- Leagues ----
export const TIERS = ['Ember', 'Candle', 'Lantern', 'Beacon', 'Lighthouse', 'Star'];
const RIVALS = ['Marrow', 'Tansy', 'Quill', 'Bracken', 'Otto', 'Juniper', 'Fennel', 'Wick', 'Sorrel', 'Plover', 'Cobble', 'Nettle', 'Dune', 'Harrow', 'Lark', 'Moss'];
export interface League { week: string; tier: number; xp: number; /** Player's usual weekly XP; rivals are matched to it. */ usual: number; /** When the player joined, if that was mid-week. Rivals start then too. */ from?: number }
export const newLeague = (t: number): League => ({ week: weekKey(t), tier: 0, xp: 0, usual: 150, from: t });
export interface Row { name: string; xp: number; you?: boolean }
export function standings(l: League, now: number): Row[] {
  const rng = seeded(hash(l.week + l.tier)); const end = noon(l.week) - 43_200_000 + 7 * 86_400_000, start = Math.max(l.from ?? 0, end - 7 * 86_400_000), part = Math.min(1, Math.max(1 / 14, (end - start) / (7 * 86_400_000)));
  const t = Math.min(1, Math.max(0, (now - start) / (part * 7 * 86_400_000)));
  const names = [...RIVALS].sort(() => rng() - 0.5).slice(0, 9);
  const rows: Row[] = names.map((name, i) => {
    // Strengths spread from half to about 1.5x the player's usual week; higher tiers lean stronger.
    const goal = l.usual * part * (0.45 + i * 0.115 + l.tier * 0.04) * (0.9 + rng() * 0.2);
    const bend = 0.7 + rng() * 0.7;
    return { name, xp: Math.round(goal * t ** bend) };
  });
  rows.push({ name: 'You', xp: l.xp, you: true });
  return rows.sort((a, b) => b.xp - a.xp || (a.you ? -1 : 1));
}
/** Closes a finished week. Top 3 climb, bottom 2 slip, but never below where a rest week started them. */
export function rollLeague(l: League, now: number): { league: League; note?: string } {
  const week = weekKey(now);
  if (week === l.week) return { league: l };
  const place = standings(l, noon(l.week) + 7 * 86_400_000).findIndex((r) => r.you) + 1;
  const tier = l.xp === 0 ? l.tier : place <= 3 ? Math.min(TIERS.length - 1, l.tier + 1) : place >= 9 ? Math.max(0, l.tier - 1) : l.tier;
  const usual = l.xp > 0 ? Math.max(80, Math.round(l.usual * 0.5 + l.xp * 0.5)) : Math.max(80, Math.round(l.usual * 0.8));
  const note = l.xp === 0 ? undefined : tier > l.tier ? `You finished ${place} and climbed to the ${TIERS[tier]} league.` : tier < l.tier ? `You finished ${place}. Back to the ${TIERS[tier]} league, where the light is friendly.` : `You finished ${place} in the ${TIERS[l.tier]} league.`;
  return { league: { week, tier, xp: 0, usual }, note };
}

// ---- Chests ----
export const CHEST_ODDS = [['A creature', 40], ['Embers', 45], ['A streak freeze', 15]] as const;
export type Loot = { kind: 'creature'; id: number } | { kind: 'embers'; n: number } | { kind: 'freeze' };
/** `dry` counts chests since the last creature; the third in a row always has one. */
export function openChest(owned: number[], total: number, freezes: number, dry: number, rng: () => number): Loot {
  const left = Array.from({ length: total }, (_, i) => i).filter((i) => !owned.includes(i));
  const roll = rng() * 100;
  if (left.length && (roll < 40 || dry >= 2)) return { kind: 'creature', id: left[Math.floor(rng() * left.length)] };
  if (roll >= 85 && freezes < 3) return { kind: 'freeze' };
  return { kind: 'embers', n: 15 + Math.floor(rng() * 26) };
}

// ---- Badges ----
export interface BadgeFacts { rounds: number; best: number; streak: number; done: Record<string, number>; creatures: number; flawless: number; combo: number; litRoads: number; keys: number; overlap: number; tier: number; chats: number; photos: number }
const worldDone = (n: number) => (f: BadgeFacts) => (f.done[WORLDS[n - 1].lessons.at(-1)!.id] ?? 0) > 0;
const wpm = (n: number) => (f: BadgeFacts) => f.best >= n;
export const BADGES: { id: string; name: string; how: string; test: (f: BadgeFacts) => boolean }[] = [
  { id: 'first', name: 'First light', how: 'Finish a round', test: (f) => f.rounds >= 1 },
  { id: 'r50', name: 'Regular', how: 'Finish 50 rounds', test: (f) => f.rounds >= 50 },
  { id: 'r250', name: 'Keeper', how: 'Finish 250 rounds', test: (f) => f.rounds >= 250 },
  ...[20, 30, 40, 50, 60, 75, 90, 110].map((n) => ({ id: `w${n}`, name: `${n} WPM`, how: `Reach ${n} WPM at 90% accuracy`, test: wpm(n) })),
  { id: 'flaw1', name: 'Spotless', how: 'Finish a round with no misses', test: (f) => f.flawless >= 1 },
  { id: 'flaw25', name: 'Surgeon', how: 'Finish 25 rounds with no misses', test: (f) => f.flawless >= 25 },
  { id: 'c100', name: 'Hundred chain', how: 'Type 100 keys without a miss', test: (f) => f.combo >= 100 },
  { id: 'c300', name: 'Long chain', how: 'Type 300 keys without a miss', test: (f) => f.combo >= 300 },
  { id: 's3', name: 'Three nights', how: 'Reach a 3-day streak', test: (f) => f.streak >= 3 },
  { id: 's7', name: 'Full week', how: 'Reach a 7-day streak', test: (f) => f.streak >= 7 },
  { id: 's30', name: 'Full moon', how: 'Reach a 30-day streak', test: (f) => f.streak >= 30 },
  { id: 's100', name: 'Hundred nights', how: 'Reach a 100-day streak', test: (f) => f.streak >= 100 },
  { id: 'road50', name: 'Road crew', how: 'Have 50 roads lit at once', test: (f) => f.litRoads >= 50 },
  { id: 'road200', name: 'Cartographer', how: 'Have 200 roads lit at once', test: (f) => f.litRoads >= 200 },
  { id: 'roll', name: 'Rolling', how: 'Overlap 40% of keys in a round', test: (f) => f.overlap >= 0.4 },
  { id: 'zoo10', name: 'Menagerie', how: 'Collect 10 creatures', test: (f) => f.creatures >= 10 },
  { id: 'tier3', name: 'Beacon bearer', how: 'Reach the Beacon league', test: (f) => f.tier >= 3 },
  { id: 'chat', name: 'Pen pal', how: 'Hold a typed conversation', test: (f) => f.chats >= 1 },
  { id: 'photo', name: 'World reader', how: 'Turn a photo into a level', test: (f) => f.photos >= 1 },
  ...WORLDS.map((w) => ({ id: `boss${w.id}`, name: w.lessons.at(-1)!.title, how: `Befriend the boss of ${w.name}`, test: worldDone(w.id) })),
];

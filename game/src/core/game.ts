// Ties the systems together: plans a round, applies its outcome to the save, and picks the coaching point.
import { FINGER_NAMES, KEYS, LESSONS, WORLDS, lessonIndex, lettersAt, physical, type Lesson } from './curriculum.ts';
import { lanes, settle, stars, winChance, type Lane } from './director.ts';
import { BADGES, advanceQuests, dailyQuests, dayKey, levelOf, playedToday, pledgeReward, rollLeague, wakeStreak, xpFor, type XpLine } from './rewards.ts';
import { hash, seeded } from './rng.ts';
import { MASTERED, light, observe, weakRoads, type Skill, type Stroke } from './skill.ts';
import type { Save } from './store.ts';
import { buildText, furthest, pickWords, roundLength, type Pack, type Rng } from './text.ts';
import type { Result } from './typing.ts';

export type Kind = 'lesson' | 'daily' | 'trial' | 'repair' | 'custom' | 'link' | 'place';
export interface Plan { kind: Kind; lesson: Lesson; title: string; text: string; target: number; chance: number; lane: Lane; seconds?: number; ghost?: number[] }

export const openIndex = (s: Save) => Math.min(LESSONS.length - 1, Math.max(furthest(s.done), s.placed));
export const nextLesson = (s: Save) => LESSONS[openIndex(s)];
export const currentWorld = (s: Save) => nextLesson(s).world;
const pseudo = (world: number, title: string, mode: Lesson['mode'] = 'path'): Lesson => ({ id: `x-${title}`, world, title, mode, adds: '', tip: '' });

export function aim(s: Save, lane: Lane) { const target = lanes(s.form)[lane]; return { target, chance: winChance(s.form, target), lane }; }

export function planLesson(s: Save, lesson: Lesson, lane: Lane, pack: Pack, words: readonly string[], rng: Rng, now: number): Plan {
  const text = buildText({ lesson, skill: s.skill, form: s.form, words, pack, chars: roundLength(s.form, lesson), rng, now, recent: s.recent, predicted: s.net?.useNet ? s.predicted : [] });
  return { kind: 'lesson', lesson, title: lesson.title, text, ...aim(s, lane) };
}
/** Words chosen around the dimmest roads, or around one key or a given list of roads. */
export function planRepair(s: Save, words: readonly string[], rng: Rng, now: number, focus?: string): Plan {
  const letters = lettersAt(nextLesson(s).id);
  const roads = focus?.length === 1 ? Object.keys(s.skill.roads).filter((r) => r.includes(focus)) : focus ? [focus] : weakRoads(s.skill, now, 6, letters).map((w) => w.road);
  const n = Math.max(8, Math.round(roundLength(s.form, pseudo(1, '')) / 5.5));
  const picked = pickWords(words, letters, roads, n, 1, rng, focus?.length === 1 ? focus : '');
  const text = picked.length ? picked.join(' ') : planDrill(letters, rng);
  const title = focus ? `Roads of ${focus.toUpperCase()}` : 'Road repair';
  return { kind: 'repair', lesson: pseudo(currentWorld(s), title), title, text, ...aim(s, 'steady') };
}
const planDrill = (letters: string, rng: Rng) => Array.from({ length: 10 }, () => Array.from({ length: 3 }, () => letters[Math.floor(rng() * letters.length)]).join('')).join(' ');

const COMMON = 'abcdefghijklmnopqrstuvwxyz';
/** Same words for everyone on the same date, so results can be compared. */
export function planDaily(s: Save, words: readonly string[], now: number): Plan {
  const day = dayKey(now), rng = seeded(hash(`daily${day}`));
  return { kind: 'daily', lesson: pseudo(currentWorld(s), 'Daily light', 'path'), title: `Daily light, ${day}`, text: pickWords(words, COMMON, [], 28, 0, rng).join(' '), ...aim(s, 'brisk') };
}
export function planTrial(s: Save, words: readonly string[], rng: Rng, seconds = 60): Plan {
  const n = Math.ceil((Math.max(60, s.form.wpm * 2.5) * seconds) / 60);
  return { kind: 'trial', lesson: pseudo(currentWorld(s), 'One-minute trial', 'rhythm'), title: 'One-minute trial', text: pickWords(words, COMMON, [], n, 0, rng).join(' '), seconds, ...aim(s, 'brisk') };
}
export function planCustom(s: Save, title: string, text: string): Plan { return { kind: 'custom', lesson: pseudo(currentWorld(s), title), title, text, ...aim(s, 'brisk') }; }

export const RANKS: [number, string][] = [[0, 'Spark'], [20, 'Matchlight'], [30, 'Candle'], [40, 'Lantern'], [55, 'Beacon'], [70, 'Lighthouse'], [90, 'Comet'], [110, 'Star']];
export const rankOf = (wpm: number) => RANKS.filter(([n]) => wpm >= n).at(-1)![1];

/** Placement: opens every world whose speed the player already owns. */
export function place(s: Save, r: Result): number {
  s.form = { ...s.form, wpm: Math.max(6, r.wpm * Math.min(1, r.accuracy / 0.95)), sd: Math.max(2, r.wpm * 0.12), accuracy: r.accuracy, rounds: 2 };
  let w = 0;
  if (r.accuracy >= 0.9) while (w < 4 && r.wpm >= WORLDS[w].wpmGoal) w++;
  s.placed = w ? lessonIndex(WORLDS[w].lessons[0].id) : 0;
  return s.placed;
}

export interface Outcome {
  stars: number; lines: XpLine[]; xp: number; beat: boolean; won: boolean; level: number; levelUp: boolean; embers: number;
  repaired: string[]; grew: boolean; goalHit: boolean; chests: number; badges: string[]; quests: string[]; firstClear: boolean; pledgeWon: number; coach: Coach; trialBest: boolean;
}
export interface Coach { kind: string; vars: Record<string, string> }

export function applyRound(s: Save, p: Plan, r: Result, strokes: Stroke[], won: boolean, now: number): Outcome {
  wake(s, now);
  const touched = [...new Set(strokes.filter((k) => k.prev && k.prev !== ' ' && k.want !== ' ').map((k) => physical(k.prev!).key + physical(k.want).key))];
  const was = new Map(touched.map((id) => [id, light(s.skill.roads[id], s.skill.baseMs, now)]));
  for (const k of strokes) observe(s.skill, k);
  const repaired = touched.filter((id) => was.get(id)! < MASTERED && light(s.skill.roads[id], s.skill.baseMs, now) >= MASTERED);
  for (const id of repaired) s.skill.roads[id].lit = true;

  const prev = s.form, boss = p.lesson.mode === 'boss';
  const beat = r.wpm >= p.target && r.accuracy >= 0.9 && (!boss || won);
  const st = boss && !won ? 0 : stars(r, p.target, prev);
  const firstClear = p.kind === 'lesson' && st > 0 && !s.done[p.lesson.id];
  const lines = xpFor(r, { beat, chance: p.chance, repaired: repaired.length, boss: boss && won && firstClear });
  const xp = lines.reduce((t, l) => t + l.xp, 0), before = levelOf(s.xp).level;
  s.xp += xp; s.league.xp += xp; s.form = settle(prev, r);
  let embers = st * 2, chests = 0;
  if (p.kind === 'lesson' && st > 0) s.done[p.lesson.id] = Math.max(s.done[p.lesson.id] ?? 0, st);
  if (firstClear && boss) chests++;

  s.todayRounds++; const goalHit = s.todayRounds === s.goal; if (goalHit) chests++;
  const { streak, grew } = playedToday(s.streak, dayKey(now)); s.streak = streak;
  let pledgeWon = 0;
  if (s.pledge && grew && s.streak.count >= s.pledge.target) { pledgeWon = pledgeReward(s.pledge.days); embers += pledgeWon; s.pledge = null; }

  const open = s.quests.filter((q) => q.have < q.goal).length;
  s.quests = advanceQuests(s.quests, { result: r, stars: st, xp, repaired: repaired.length, beat });
  const quests: string[] = [];
  for (const q of s.quests) if (q.have >= q.goal && !q.paid) { q.paid = true; embers += 10; quests.push(q.kind); }
  if (open && s.quests.every((q) => q.have >= q.goal)) chests++;

  s.embers += embers; s.chest += chests;
  const t = s.totals; t.rounds++; t.seconds += r.seconds; t.combo = Math.max(t.combo, r.bestCombo);
  if (r.accuracy === 1 && r.chars >= 40) t.flawless++;
  if (r.chars >= 40) t.overlap = Math.max(t.overlap, r.overlap);
  s.recent = [p.text, ...s.recent].slice(0, 24);
  let trialBest = false;
  if (p.kind === 'trial' && r.accuracy >= 0.9 && r.wpm > s.trial) { trialBest = s.trial > 0; s.trial = r.wpm; }
  if (p.kind === 'daily') { const d = dayKey(now), old = s.daily[d]; if (!old || r.wpm * r.accuracy > old.wpm * old.acc) s.daily[d] = { wpm: r.wpm, acc: r.accuracy }; }
  return { stars: st, lines, xp, beat, won, level: levelOf(s.xp).level, levelUp: levelOf(s.xp).level > before, embers, repaired, grew, goalHit, chests, badges: awardBadges(s, now), quests, firstClear, pledgeWon, coach: diagnose(s.skill, prev.wpm, p, r, strokes, repaired), trialBest };
}

export function awardBadges(s: Save, now: number): string[] {
  const litRoads = Object.values(s.skill.roads).filter((x) => light(x, s.skill.baseMs, now) >= MASTERED).length;
  const f = { rounds: s.totals.rounds, best: s.form.best, streak: s.streak.best, done: s.done, creatures: s.creatures.length, flawless: s.totals.flawless, combo: s.totals.combo, litRoads, keys: 0, overlap: s.totals.overlap, tier: s.league.tier, chats: s.totals.chats, photos: s.totals.photos };
  const fresh = BADGES.filter((b) => !s.badges.includes(b.id) && b.test(f)).map((b) => b.id); s.badges.push(...fresh); return fresh;
}

/** New day, new week: quests, streak and league all roll over here. Returns news worth showing. */
export function wake(s: Save, now: number): string[] {
  const today = dayKey(now), notes: string[] = [];
  if (s.day !== today) {
    const had = s.streak.count, frozen = s.streak.freezes; s.streak = wakeStreak(s.streak, today);
    if (s.streak.freezes < frozen) notes.push(`A streak freeze kept your ${had}-day streak lit.`);
    else if (had > 1 && s.streak.count === 0) notes.push(`Your ${had}-day streak is resting. Everything you learned is still here.`);
    if (s.pledge && s.streak.count === 0) s.pledge = null;
    s.day = today; s.todayRounds = 0; s.quests = dailyQuests(today);
  }
  const { league, note } = rollLeague(s.league, now); s.league = league; if (note) notes.push(note);
  s.lastSeen = now; return notes;
}

const upper = (r: string) => r.toUpperCase();
const fingersOf = (road: string) => { const a = FINGER_NAMES[KEYS[road[0]].finger], b = FINGER_NAMES[KEYS[road[1]].finger]; return a === b ? a : `${a} and ${b}`; };
/** Finds the one thing most worth saying about this round. */
export function diagnose(skill: Skill, usual: number, p: Plan, r: Result, strokes: Stroke[], repaired: string[]): Coach {
  const vars: Record<string, string> = { wpm: String(Math.round(r.wpm)), accuracy: String(Math.round(r.accuracy * 100)), gain: String(Math.max(1, Math.round(r.wpm - usual))), overlap: String(Math.round(r.overlap * 100)) };
  const misses: Record<string, number> = {}; for (const k of strokes) if (!k.ok && k.got !== k.want && k.want !== ' ' && k.got !== ' ') { const id = `${physical(k.want).key}>${physical(k.got).key}`; misses[id] = (misses[id] ?? 0) + 1; }
  const slip = Object.entries(misses).sort((a, b) => b[1] - a[1])[0];
  const slow = Object.entries(strokes.reduce<Record<string, number[]>>((m, k) => { if (k.ok && k.prev && /[a-z]/.test(k.prev) && /[a-z]/.test(k.want) && k.prev !== k.want) (m[k.prev + k.want] ??= []).push(k.ms); return m; }, {})).map(([road, ms]) => ({ road, ms: ms.reduce((a, b) => a + b, 0) / ms.length, n: ms.length })).filter((x) => x.n >= 2 && x.ms > skill.baseMs * 1.35 && x.ms < 2500).sort((a, b) => b.ms - a.ms)[0];
  const say = (kind: string, more: Record<string, string> = {}) => ({ kind, vars: { ...vars, ...more } });
  if (r.accuracy < 0.88 && r.wpm > usual) return say('rushing');
  if (slip && slip[1] >= 2) { const key = slip[0][0], wrong = slip[0].slice(2); return say('missedKey', { key: upper(key), wrong: upper(wrong), finger: KEYS[key] ? FINGER_NAMES[KEYS[key].finger] : 'finger' }); }
  if (repaired.length) return say('roadFixed', { road: upper(repaired[0]) });
  if (r.wpm > usual + 1.5 && r.accuracy >= 0.93) return say('faster');
  if (r.drift < -0.18 * r.wpm) return say('tired');
  if (r.accuracy >= 0.985 && r.wpm < p.target * 0.93) return say('tooCareful');
  if (r.rhythm < 0.5 && r.chars > 40) return say('uneven');
  if (slow) return say('slowRoad', { road: upper(slow.road), ms: String(Math.round(slow.ms)), fingers: fingersOf(slow.road) });
  if (r.overlap > 0.25) return say('overlap');
  return say(r.accuracy >= 0.97 ? 'cleaner' : 'steady');
}
export function coachLine(pack: Pack, c: Coach, rng: Rng): string {
  const all = (pack.coach[c.kind] ?? pack.coach.steady).map((t) => t.replace(/\{(\w+)\}/g, (m, k) => c.vars[k] ?? m)).filter((t) => !t.includes('{'));
  return all.length ? all[Math.floor(rng() * all.length)] : 'Good round. Keep your hands loose and your eyes ahead.';
}
/** Every number the model says must come from the facts it was given. */
export const honest = (said: string, facts: string) => { const ok = new Set(facts.match(/\d+/g) ?? []); return said.length > 12 && (said.match(/\d+/g) ?? []).every((n) => ok.has(n)); };

// ---- Challenge links: a whole race, text and timing, packed into the address ----
export interface Challenge { text: string; times: number[]; wpm: number }
const b64 = (s: string) => btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export function packChallenge(text: string, times: number[]): string {
  let last = 0; const d = times.map((t) => { const x = Math.min(9999, Math.max(0, Math.round((t - last) / 10))); last += x * 10; return x.toString(36); });
  return b64(`${text}\n${d.join('.')}`);
}
/** Treats the link as untrusted: wrong shape, length or characters means no race. */
export function unpackChallenge(code: string): Challenge | null {
  try {
    if (code.length > 6000) return null;
    const [text, d, extra] = atob(code.replace(/-/g, '+').replace(/_/g, '/')).split('\n');
    if (extra !== undefined || !text || text.length < 10 || text.length > 600 || !/^[\x20-\x7e]+$/.test(text)) return null;
    let t = 0; const times = d.split('.').map((x) => (t += parseInt(x, 36) * 10));
    if (times.length !== text.length || times.some((x) => !Number.isFinite(x)) || t < text.length * 25) return null;
    return { text, times, wpm: ((text.length - 1) / 5) / ((t - times[0]) / 60_000) };
  } catch { return null; }
}

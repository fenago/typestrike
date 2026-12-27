import { describe, expect, it } from 'vitest';
import words from '../src/content/words.json';
import { LESSONS, lettersAt, KEYS, physical } from '../src/core/curriculum.ts';
import { lanes, newForm, payout, settle, stars, pace, type Form } from '../src/core/director.ts';
import { compare, predictHard } from '../src/core/gnn.ts';
import { seeded } from '../src/core/rng.ts';
import * as R from '../src/core/rewards.ts';
import { emptySkill, light, observe, weakRoads, DAY } from '../src/core/skill.ts';
import { buildText, isKnownText, type Pack } from '../src/core/text.ts';
import { newRound, press, release, result, type Result } from '../src/core/typing.ts';

const type = (text: string, keys = text, gap = 200) => {
  const r = newRound(text); let t = 1000;
  for (const k of keys) { press(r, k, k, t); release(r, k); t += gap; }
  return r;
};
const res = (wpm: number, accuracy: number): Result => ({ wpm, accuracy, chars: 120, errors: 0, seconds: 30, rhythm: 1, overlap: 0, bestCombo: 0, drift: 0 });

describe('typing', () => {
  it('lets words be typed (the original game could not)', () => { const r = result(type('the')); expect(r.accuracy).toBe(1); expect(r.chars).toBe(3); });
  it('measures WPM well past the old 24 WPM ceiling', () => { expect(result(type('the quick brown fox jumps over it', undefined, 100)).wpm).toBeCloseTo(120, 0); });
  it('counts a repeated wrong key once and needs the right key to go on', () => {
    const r = type('ab', 'axxb'); expect(r.errors).toBe(1); expect(r.pos).toBe(2); expect(result(r).accuracy).toBe(0.5);
    expect(r.strokes.filter((s) => s.want === 'b').every((s) => !s.ok)).toBe(true);
  });
  it('detects overlapping keys', () => { const r = newRound('ab'); press(r, 'a', 'a', 1); press(r, 'b', 'b', 90); expect(result(r).overlap).toBe(1); });
});

describe('difficulty', () => {
  it('gets harder and faster while the player does well', () => {
    let f = newForm(); const start = lanes(f).brisk;
    for (let i = 0; i < 25; i++) f = settle(f, res(lanes(f).brisk + 0.5, 0.97));
    expect(lanes(f).brisk).toBeGreaterThan(start + 5); expect(f.heat).toBeGreaterThan(0.5);
  });
  it('eases off when accuracy collapses, and fast sloppy typing is not progress', () => {
    let f: Form = { ...newForm(), wpm: 40, rounds: 20 }; for (let i = 0; i < 4; i++) f = settle(f, res(60, 0.75));
    expect(f.wpm).toBeLessThan(40); expect(f.heat).toBeLessThan(0);
  });
  it('tracks a simulated learner and keeps them winning most brisk rounds', () => {
    const rng = seeded(5); let f = newForm(), skill = 14, wins = 0;
    for (let i = 0; i < 300; i++) { const t = lanes(f).brisk; const w = skill + (rng() - 0.5) * 6; if (i > 50 && w >= t) wins++; f = settle(f, res(w, 0.95 + rng() * 0.04)); skill += 0.08; }
    expect(Math.abs(f.wpm - skill)).toBeLessThan(5); expect(wins / 249).toBeGreaterThan(0.3); expect(wins / 249).toBeLessThan(0.85);
  });
  it('pays most on average for a real stretch', () => {
    const ev = (p: number) => p * payout(p); const ps = Array.from({ length: 19 }, (_, i) => 0.05 + i * 0.05);
    const best = ps.reduce((a, b) => (ev(b) > ev(a) ? b : a)); expect(best).toBeCloseTo(0.7, 1);
    for (let i = 1; i < ps.length; i++) expect(payout(ps[i])).toBeLessThanOrEqual(payout(ps[i - 1]) + 1e-9);
  });
  it('moves the chaser within limits', () => { let c = 20; for (let i = 0; i < 99; i++) c = pace(c, 20, 60, 1); expect(c).toBeCloseTo(27, 0); });
  it('gives no stars for mashing', () => { expect(stars(res(90, 0.5), 20, newForm())).toBe(0); });
});

describe('text', () => {
  const pack: Pack = { lines: {}, banks: {}, story: {}, coach: {}, creatures: [] };
  it('never asks for letters the player has not met', () => {
    const rng = seeded(3);
    for (const l of LESSONS.filter((x) => x.world <= 3)) for (let i = 0; i < 15; i++) {
      const t = buildText({ lesson: l, skill: emptySkill(), form: newForm(), words, pack, chars: 90, rng, now: 0 });
      expect(isKnownText(t, lettersAt(l.id)), `${l.id}: ${t}`).toBe(true); expect(t.length).toBeGreaterThan(20);
    }
  });
  it('teaches G and H in the first world and every letter by the end of the second', () => { expect(lettersAt('1-5')).toContain('g'); expect(lettersAt('2-8').length).toBe(26); });
  it('steers practice towards weak roads', () => {
    const s = emptySkill(); for (let i = 0; i < 30; i++) for (const [a, b] of ['th', 'he', 'er', 'an', 'nd']) observe(s, { want: b, got: b, ok: true, ms: a + b === 'er' ? 900 : 180, prev: a, overlap: false, at: i });
    expect(weakRoads(s, 40, 1)[0].road).toBe('er');
    const l = LESSONS.find((x) => x.id === '2-9')!; const count = (sk: typeof s) => { const rng = seeded(9); let n = 0; for (let i = 0; i < 60; i++) n += buildText({ lesson: l, skill: sk, form: newForm(), words, pack, chars: 200, rng, now: 40 }).split('er').length - 1; return n; };
    expect(count(s)).toBeGreaterThan(count(emptySkill()) * 1.5);
  });
  it('knows where every shifted character lives', () => { for (const c of 'AZ?!"@:%$()+') expect(KEYS[physical(c).key], c).toBeTruthy(); });
});

describe('memory', () => {
  it('dims roads over time, slower after spaced practice', () => {
    const s = emptySkill(); s.baseMs = 200; for (let i = 0; i < 20; i++) observe(s, { want: 'h', got: 'h', ok: true, ms: 190, prev: 't', overlap: false, at: i });
    const now = light(s.roads.th, 200, 20), later = light(s.roads.th, 200, 20 + 20 * DAY); expect(now).toBeGreaterThan(0.7); expect(later).toBeLessThan(now);
    const h = s.roads.th.half; observe(s, { want: 'h', got: 'h', ok: true, ms: 190, prev: 't', overlap: false, at: 2 * DAY }); expect(s.roads.th.half).toBeGreaterThan(h);
  });
});

describe('rewards', () => {
  const day = '2026-12-26';
  it('grows, freezes and rests streaks', () => {
    let s = R.playedToday(R.newStreak(), day).streak; expect(s.count).toBe(1); expect(R.playedToday(s, day).grew).toBe(false);
    s = R.wakeStreak(s, '2026-12-28'); expect(s.freezes).toBe(0); s = R.playedToday(s, '2026-12-28').streak; expect(s.count).toBe(2);
    expect(R.wakeStreak(s, '2027-01-05').count).toBe(0);
  });
  it('survives daylight saving changes', () => { expect(R.daysBetween('2026-03-07', '2026-03-09')).toBe(2); expect(R.daysBetween('2026-10-31', '2026-11-02')).toBe(2); });
  it('makes quests the same for everyone that day', () => { expect(R.dailyQuests(day)).toEqual(R.dailyQuests(day)); expect(new Set(R.dailyQuests(day).map((q) => q.kind)).size).toBe(3); });
  it('lets an ordinary week land mid-table', () => { const t = new Date('2026-12-27T23:59:00').getTime(); const l = { ...R.newLeague(t), from: undefined, xp: 150 }; const p = R.standings(l, t).findIndex((r) => r.you); expect(p).toBeGreaterThan(1); expect(p).toBeLessThan(8); });
  it('guarantees a creature by the third chest', () => { const l = R.openChest([], 30, 0, 2, () => 0.99); expect(l.kind).toBe('creature'); });
  it('has only reachable badges', () => { const f = { rounds: 999, best: 120, streak: 100, done: Object.fromEntries(LESSONS.map((l) => [l.id, 3])), creatures: 30, flawless: 30, combo: 400, litRoads: 300, keys: 26, overlap: 0.6, tier: 5, chats: 1, photos: 1 }; expect(R.BADGES.filter((b) => !b.test(f))).toEqual([]); });
});

describe('road network', () => {
  // Synthetic typist whose slowness depends on geometry plus one weak finger, with noise.
  const typist = (seed: number, noise: number) => {
    const rng = seeded(seed), s = emptySkill(); s.baseMs = 200; const L = 'etaoinshrdlucmfwypvbgkjqxz'; const weak = ['LR', 'RP', 'LP', 'RR'][seed % 4];
    for (const a of L) for (const b of L) { if (rng() < 0.6) continue; const p = KEYS[a], q = KEYS[b]; const same = p.finger === q.finger && a !== b;
      s.roads[a + b] = { ms: 200 * Math.exp((same ? 0.5 : p.finger[0] === q.finger[0] ? 0.1 : -0.15) + (q.finger === weak ? 0.3 : 0) + (rng() - 0.5) * noise), err: 0.03, n: 20, half: 1, last: 0 }; }
    return s;
  };
  it('beats plain averages on held-out roads when there is structure to find', () => { for (const seed of [1, 2]) { const r = compare(typist(seed, 0.2)); console.log('structured', r); expect(r.useNet).toBe(true); } });
  it('is benched when there is nothing to learn or too little data', () => {
    const s = typist(3, 0.2); const rng = seeded(4); for (const r of Object.values(s.roads)) r.ms = 200 * Math.exp((rng() - 0.5) * 0.8);
    const r = compare(s); console.log('noise', r); expect(r.useNet).toBe(false); expect(compare(emptySkill()).useNet).toBe(false);
    expect(predictHard(typist(1, 0.2), 'etaoinshr', 5, true).length).toBe(5);
  });
});

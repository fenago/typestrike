import { describe, expect, it } from 'vitest';
import pack from '../src/content/pack.json';
import words from '../src/content/words.json';
import { applyRound, coachLine, honest, nextLesson, packChallenge, place, planCustom, planDaily, planLesson, planRepair, planTrial, unpackChallenge, wake } from '../src/core/game.ts';
import { LESSONS, lettersAt } from '../src/core/curriculum.ts';
import { seeded } from '../src/core/rng.ts';
import { newSave } from '../src/core/store.ts';
import type { Pack } from '../src/core/text.ts';
import { newRound, press, release, result } from '../src/core/typing.ts';

const P = pack as unknown as Pack, W = words as string[], T0 = new Date('2026-12-28T10:00:00').getTime(), DAY = 86_400_000;
function type(text: string, wpm: number, at: number, missEvery = 0) {
  const r = newRound(text); let t = at; const gap = 12_000 / wpm;
  [...text].forEach((c, i) => { t += gap; if (missEvery && i % missEvery === missEvery - 1) { press(r, c === 'x' ? 'y' : 'x', 'w', t - 20); release(r, 'w'); } press(r, c, c, t); release(r, c); });
  return r;
}
describe('a whole journey', () => {
  it('takes an improving player through all lessons, streak, quests, chests and badges', () => {
    const s = newSave(T0); let now = T0; const rng = seeded(3); let wpm = 12, guard = 0; const seen: string[] = [];
    while (Object.keys(s.done).length < LESSONS.length && guard++ < 400) {
      if (guard % 4 === 0) now += DAY; wake(s, now); const l = nextLesson(s); seen.push(l.id);
      const p = planLesson(s, l, 'brisk', P, W, rng, now); expect(p.text.length).toBeGreaterThan(10);
      if (l.world <= 3) expect([...p.text].every((c) => c === ' ' || lettersAt(l.id).includes(c)), `${l.id}: ${p.text}`).toBe(true);
      const r = type(p.text, wpm, now, 40); const o = applyRound(s, p, result(r), r.strokes, true, now);
      expect(coachLine(P, o.coach, rng)).not.toMatch(/[{}]/); wpm += 0.6; now += 60_000;
    }
    expect(Object.keys(s.done)).toHaveLength(LESSONS.length); expect(s.streak.count).toBeGreaterThan(5);
    expect(s.form.wpm).toBeGreaterThan(25); expect(s.chest).toBeGreaterThan(5); expect(s.badges).toContain('boss6'); expect(new Set(seen).size).toBe(LESSONS.length);
  });
  it('does not open the next lesson after a lost boss, and never removes anything', () => {
    const s = newSave(T0); s.placed = LESSONS.findIndex((l) => l.mode === 'boss'); const l = nextLesson(s), p = planLesson(s, l, 'brisk', P, W, seeded(1), T0);
    const r = type(p.text, 10, T0, 9); const o = applyRound(s, p, result(r), r.strokes, false, T0); expect(o.stars).toBe(0); expect(o.xp).toBeGreaterThan(0); expect(nextLesson(s).id).toBe(l.id);
  });
  it('places experienced players ahead and beginners at the start', () => {
    const a = newSave(T0), b = newSave(T0); place(a, result(type('the quick brown fox jumps over it', 75, T0))); place(b, result(type('the quick brown fox jumps over it', 9, T0)));
    expect(a.placed).toBeGreaterThan(15); expect(b.placed).toBe(0);
  });
  it('fills every other mode, including for a brand new player', () => {
    const s = newSave(T0); for (const p of [planDaily(s, W, T0), planTrial(s, W, seeded(1)), planRepair(s, W, seeded(1), T0), planRepair(s, W, seeded(1), T0, 'f'), planCustom(s, 'Mine', 'Hello there')]) expect(p.text.length).toBeGreaterThan(8);
    expect(planDaily(s, W, T0).text).toBe(planDaily(newSave(T0), W, T0 + 3600_000).text);
  });
});
describe('challenge links', () => {
  it('round-trips a race and rejects tampering', () => {
    const text = 'meet me by the river at noon', times = [...text].map((_, i) => i * 180); const c = unpackChallenge(packChallenge(text, times))!;
    expect(c.text).toBe(text); expect(c.wpm).toBeCloseTo(66.7, 0);
    for (const bad of ['', '%%%', btoa('<b>hi</b>'), btoa('a fine text here\n1.2'), btoa('caf\u00e9 au lait here\n1'), 'A'.repeat(9000)]) expect(unpackChallenge(bad)).toBeNull();
  });
  it('rejects model lines with invented numbers', () => { expect(honest('You hit 42 WPM, lovely pace.', 'wpm 42')).toBe(true); expect(honest('You hit 90 WPM, lovely pace.', 'wpm 42')).toBe(false); });
});
describe('league', () => {
  it('starts rivals from zero when someone joins on a Saturday', async () => {
    const { newLeague, standings } = await import('../src/core/rewards.ts'); const sat = new Date('2027-01-02T12:00:00').getTime(), l = newLeague(sat);
    expect(Math.max(...standings(l, sat).map((r) => r.xp))).toBe(0); expect(Math.max(...standings(l, sat + 1.4 * DAY).map((r) => r.xp))).toBeLessThan(90);
  });
});

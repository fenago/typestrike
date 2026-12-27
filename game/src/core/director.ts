// The director keeps play in the band where people learn fastest: hard enough to miss a little,
// easy enough to usually win. It works on two clocks:
//   within a round  -> pace(): nudges the chaser every few words
//   between rounds  -> settle(): moves the player's baseline and the next target
import type { Result } from './typing.ts';

export type Lane = 'steady' | 'brisk' | 'blaze';

export interface Form {
  /** What this player reliably types, in WPM. */
  wpm: number;
  /** Spread of recent rounds around that, in WPM. */
  sd: number;
  accuracy: number;
  /** -1..1, recent trend; positive means ready for more. */
  heat: number;
  best: number;
  rounds: number;
}
export const newForm = (): Form => ({ wpm: 10, sd: 4, accuracy: 0.93, heat: 0, best: 0, rounds: 0 });

export const ACC_FLOOR = 0.9;
export const ACC_GOAL = 0.95;
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

/** Speeds offered for the next round. Hot streaks raise all three; accuracy trouble lowers them. */
export function lanes(f: Form): Record<Lane, number> {
  const care = f.accuracy < ACC_FLOOR ? 0.9 : f.accuracy < ACC_GOAL ? 0.97 : 1;
  const t = f.wpm * care * (1 + 0.05 * f.heat);
  const step = Math.max(1, Math.min(f.sd, f.wpm * 0.2));
  return {
    steady: Math.max(6, t - step * 0.6),
    brisk: Math.max(7, t + step * 0.25),
    blaze: Math.max(8.5, t + step * 1.1),
  };
}

const phi = (z: number) => 1 / (1 + Math.exp(-1.7 * z));
export const winChance = (f: Form, target: number) => phi((f.wpm * (1 + 0.03 * f.heat) - target) / Math.max(1, f.sd));

/**
 * Bonus multiplier for beating a target. Harder lanes always pay more, but the average return
 * p * payout(p) peaks at p = 0.7: a real stretch the player still usually makes. So the best
 * strategy is also the best practice, and both sandbagging and recklessness earn less over time.
 */
export function payout(p: number): number {
  const q = clamp(p, 0.05, 1);
  return clamp((1.25 - 1.2 * (q - 0.7) ** 2) / q, 1, 3.5);
}

/** Within a round: returns the new chaser speed after each finished word. */
export function pace(current: number, base: number, recentWpm: number, recentAcc: number): number {
  let k = 1;
  if (recentAcc < 0.88) k = 0.95;
  else if (recentAcc >= 0.97 && recentWpm > current * 1.05) k = 1.035;
  else if (recentWpm < current * 0.8) k = 0.97;
  return clamp(current * k, base * 0.75, base * 1.35);
}

/** After a round: update form. Speed only counts as progress when accuracy holds up. */
export function settle(f: Form, r: Result): Form {
  if (r.chars < 15) return f;
  const credible = r.wpm * clamp((r.accuracy - 0.7) / 0.22, 0.3, 1);
  const a = f.rounds < 4 ? 0.5 : 0.18;
  const gap = credible - f.wpm;
  const good = r.accuracy >= ACC_GOAL && gap >= -0.3 * f.sd;
  return {
    wpm: Math.max(4, f.wpm + a * gap),
    sd: clamp(f.sd + 0.2 * (Math.abs(gap) * 1.25 - f.sd), 1, 15),
    accuracy: f.accuracy + 0.25 * (r.accuracy - f.accuracy),
    heat: clamp(f.heat * 0.7 + (good ? 0.3 : r.accuracy < ACC_FLOOR ? -0.4 : -0.05), -1, 1),
    best: r.accuracy >= ACC_FLOOR && r.chars >= 60 ? Math.max(f.best, r.wpm) : f.best,
    rounds: f.rounds + 1,
  };
}

/** Stars: 1 = clean enough, 2 = accurate at your pace, 3 = accurate and beating the target. */
export function stars(r: Result, target: number, f: Form): 0 | 1 | 2 | 3 {
  if (r.accuracy < 0.85) return 0;
  if (r.accuracy >= 0.96 && r.wpm >= target) return 3;
  if (r.accuracy >= 0.93 && r.wpm >= Math.min(target, f.wpm) * 0.88) return 2;
  return 1;
}

/** Mix of weak-road practice versus easy flow text for the next round, 0..1. */
export const challengeMix = (f: Form) => clamp(0.45 + 0.35 * f.heat - (f.accuracy < ACC_FLOOR ? 0.2 : 0), 0.15, 0.85);

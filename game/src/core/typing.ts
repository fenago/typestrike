// The typing engine. Pure logic: no DOM, no timers. Feed it key events with timestamps.
import type { Stroke } from './skill.ts';

export interface Round {
  text: string;
  pos: number;
  /** Position currently blocked by a wrong key; the player must press the right one. */
  missed: boolean;
  strokes: Stroke[];
  startedAt: number;
  lastAt: number;
  combo: number;
  bestCombo: number;
  errors: number;
  /** Keys physically down right now. */
  held: Set<string>;
}

export const newRound = (text: string): Round => ({
  text, pos: 0, missed: false, strokes: [], startedAt: 0, lastAt: 0, combo: 0, bestCombo: 0, errors: 0, held: new Set(),
});

export type Hit = 'ok' | 'miss' | 'word' | 'done' | 'ignored';

export function press(r: Round, ch: string, code: string, at: number): Hit {
  if (r.pos >= r.text.length || ch.length !== 1) return 'ignored';
  if (!r.startedAt) { r.startedAt = at; r.lastAt = at; }
  const want = r.text[r.pos];
  const ok = ch === want;
  // A second miss on the same character is the same mistake, not a new one.
  const repeat = r.missed && !ok;
  if (!repeat) {
    r.strokes.push({
      want, got: ch, ok: ok && !r.missed, ms: at - r.lastAt, prev: r.pos > 0 ? r.text[r.pos - 1] : null,
      overlap: r.held.size > 0, at,
    });
  }
  r.held.add(code);
  if (!ok) {
    if (!repeat) { r.errors++; r.combo = 0; }
    r.missed = true;
    return 'miss';
  }
  const clean = !r.missed;
  r.missed = false;
  r.lastAt = at;
  r.pos++;
  if (clean) { r.combo++; r.bestCombo = Math.max(r.bestCombo, r.combo); }
  if (r.pos >= r.text.length) return 'done';
  return want === ' ' ? 'word' : 'ok';
}

export const release = (r: Round, code: string) => { r.held.delete(code); };

export interface Result {
  wpm: number; accuracy: number; chars: number; errors: number; seconds: number;
  /** 0..1, 1 is a perfectly even beat. */
  rhythm: number;
  /** Share of keys pressed before the previous one was released. */
  overlap: number;
  bestCombo: number;
  /** Speed of last third minus first third, in WPM. Negative means tiring. */
  drift: number;
}

const wpmOf = (chars: number, ms: number) => (ms > 0 ? (chars / 5) / (ms / 60_000) : 0);

export function result(r: Round): Result {
  const chars = r.pos;
  const ms = Math.max(0, r.lastAt - r.startedAt);
  // The first key starts the clock, so it does not count towards speed.
  const wpm = wpmOf(Math.max(0, chars - 1), ms);
  // Errors are counted once per character, so they can never exceed the characters reached.
  const reached = chars + (r.missed ? 1 : 0);
  const accuracy = reached ? Math.max(0, 1 - r.errors / reached) : 1;
  const clean = r.strokes.filter((s) => s.ok && s.prev !== null);
  const gaps = clean.map((s) => s.ms).sort((a, b) => a - b);
  const med = gaps[gaps.length >> 1] ?? 0;
  const dev = gaps.length ? gaps.reduce((t, g) => t + Math.min(2, Math.abs(g - med) / (med || 1)), 0) / gaps.length : 1;
  const third = Math.floor(clean.length / 3);
  const seg = (a: Stroke[]) => wpmOf(a.length, a.reduce((t, s) => t + s.ms, 0));
  return {
    wpm, accuracy, chars, errors: r.errors, seconds: ms / 1000,
    rhythm: gaps.length > 5 ? Math.max(0, 1 - dev) : 0,
    overlap: clean.length ? clean.filter((s) => s.overlap).length / clean.length : 0,
    bestCombo: r.bestCombo,
    drift: third >= 12 ? seg(clean.slice(-third)) - seg(clean.slice(0, third)) : 0,
  };
}

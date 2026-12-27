// Trains the small skill network off the main thread. It is only used where it beats plain averages.
import { lettersAt } from '../core/curriculum.ts';
import { nextLesson } from '../core/game.ts';
import type { Report } from '../core/gnn.ts';
import { app, save } from '../app.ts';
let busy = false;
export function study(): Promise<Report | null> {
  if (busy) return Promise.resolve(app.s.net); busy = true; const w = new Worker(new URL('../core/net.worker.ts', import.meta.url), { type: 'module' });
  return new Promise((done) => { const end = (r: Report | null) => { busy = false; w.terminate(); done(r); };
    w.onmessage = (e: MessageEvent<{ report: Report; predicted: string[] }>) => { app.s.net = e.data.report; app.s.predicted = e.data.predicted; save(); end(e.data.report); }; w.onerror = () => end(null);
    w.postMessage({ skill: app.s.skill, letters: lettersAt(nextLesson(app.s).id), now: Date.now() }); });
}

import { compare, predictHard } from './gnn.ts';
import type { Skill } from './skill.ts';
self.onmessage = (e: MessageEvent<{ skill: Skill; letters: string; now: number }>) => {
  const { skill, letters, now } = e.data; const report = compare(skill, now);
  self.postMessage({ report, predicted: report.useNet ? predictHard(skill, letters, 5, true) : [] });
};

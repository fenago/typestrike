// Who plays on this computer. Each player has a database of their own, so progress never mixes.
import { openDB } from 'idb';
import { FIRST, peek, wipeOf } from './store.ts';

export interface Player { id: string; name: string; created: number }
export interface Summary extends Player { wpm: number; best: number; accuracy: number; minutes: number; rounds: number; lessons: number; streak: number; last: number }
const db = () => openDB('typestrike-players', 1, { upgrade(d) { d.createObjectStore('players', { keyPath: 'id' }); } });
export const cleanName = (n: string) => n.replace(/\s+/g, ' ').trim().slice(0, 20);
export async function players(): Promise<Player[]> { const d = await db(), all = (await d.getAll('players')) as Player[]; d.close(); return all.sort((a, b) => a.created - b.created); }
/** Why a name can't be used, or an empty string. */
export const nameProblem = (name: string, all: Player[], self = '') => !name ? 'Type a name first.' : all.some((p) => p.id !== self && p.name.toLowerCase() === name.toLowerCase()) ? `There is already a ${name} here. Add a letter or a number.` : '';
export async function putPlayer(p: Player) { const d = await db(); await d.put('players', p); d.close(); }
/** The first player keeps the original database, so progress from before names existed is theirs. */
export async function addPlayer(name: string, now: number): Promise<Player> { const all = await players(), p = { id: all.some((x) => x.id === FIRST) ? crypto.randomUUID() : FIRST, name, created: now }; await putPlayer(p); return p; }
export async function removePlayer(id: string) { await wipeOf(id); const d = await db(); await d.delete('players', id); d.close(); }
export async function summaries(): Promise<Summary[]> {
  return Promise.all((await players()).map(async (p) => {
    const { save: s, rounds } = await peek(p.id), near = rounds.slice(-10);
    return { ...p, wpm: s?.form.rounds ? s.form.wpm : 0, best: s?.form.best ?? 0, accuracy: near.length ? near.reduce((t, r) => t + r.result.accuracy, 0) / near.length : 0, minutes: (s?.totals.seconds ?? 0) / 60, rounds: s?.totals.rounds ?? 0, lessons: Object.values(s?.done ?? {}).filter(Boolean).length, streak: s?.streak.count ?? 0, last: rounds.at(-1)?.at ?? 0 };
  }));
}

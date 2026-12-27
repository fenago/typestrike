// All game data lives in IndexedDB on this device. Nothing is sent anywhere.
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { newForm, type Form } from './director.ts';
import type { Report } from './gnn.ts';
import { dailyQuests, dayKey, newLeague, newStreak, type League, type Pledge, type Quest, type Streak } from './rewards.ts';
import { emptySkill, type Skill } from './skill.ts';
import type { Result } from './typing.ts';

export type ModelChoice = 'E2B' | 'E4B';
export interface Settings { sound: number; music: number; calm: boolean; hands: boolean; home: boolean; model: ModelChoice; voice: boolean }
export interface Save {
  v: 1; created: number; started: boolean; goal: number; todayRounds: number; day: string;
  skill: Skill; form: Form; done: Record<string, number>; xp: number; embers: number;
  streak: Streak; pledge: Pledge | null; quests: Quest[]; league: League;
  creatures: number[]; dry: number; chest: number; skins: string[]; skin: string; badges: string[];
  totals: { rounds: number; flawless: number; combo: number; overlap: number; chats: number; photos: number; seconds: number };
  seenIntro: number[]; recent: string[]; daily: Record<string, { wpm: number; acc: number }>; net: Report | null; settings: Settings;
  lastSeen: number;
  /** Lessons opened by the placement round. */
  placed: number;
  /** Best one-minute trial, in WPM. */
  trial: number;
  /** Roads the skill network expects to be hard, used when it has proven itself. */
  predicted: string[];
}
export function newSave(now: number): Save {
  return {
    v: 1, created: now, started: false, goal: 3, todayRounds: 0, day: dayKey(now),
    skill: emptySkill(), form: newForm(), done: {}, xp: 0, embers: 0,
    streak: newStreak(), pledge: null, quests: dailyQuests(dayKey(now)), league: newLeague(now),
    creatures: [], dry: 0, chest: 0, skins: ['dusk'], skin: 'dusk', badges: [],
    totals: { rounds: 0, flawless: 0, combo: 0, overlap: 0, chats: 0, photos: 0, seconds: 0 },
    seenIntro: [], recent: [], daily: {}, net: null,
    settings: { sound: 0.6, music: 0.35, calm: false, hands: true, home: true, model: 'E2B', voice: false }, lastSeen: now, placed: 0, trial: 0, predicted: [],
  };
}
export interface RoundLog { at: number; lesson: string; target: number; stars: number; result: Result }
export interface Custom { id?: number; at: number; title: string; text: string; source: 'photo' | 'voice' | 'story' | 'own' }

interface DB extends DBSchema {
  save: { key: string; value: Save };
  rounds: { key: number; value: RoundLog };
  ghosts: { key: string; value: { times: number[]; text: string; wpm: number } };
  custom: { key: number; value: Custom };
}
export const FIRST = 'first';
const openFor = (id: string) => openDB<DB>(id === FIRST ? 'typestrike-2' : `typestrike-2-${id}`, 1, {
  upgrade(d) {
    d.createObjectStore('save'); d.createObjectStore('rounds', { keyPath: 'at' });
    d.createObjectStore('ghosts'); d.createObjectStore('custom', { keyPath: 'id', autoIncrement: true });
  },
});
let db: Promise<IDBPDatabase<DB>> | null = null, player = FIRST;
/** Call before the first load: everything after it reads and writes this player's own database. */
export const usePlayer = (id: string) => { player = id; db = null; };
const open = () => (db ??= openFor(player));
/** Reads another player's progress without switching to them. */
export const peek = async (id: string) => { const d = await openFor(id); try { return { save: await d.get('save', 'me'), rounds: await d.getAll('rounds') }; } finally { d.close(); } };
const clear = (d: IDBPDatabase<DB>) => Promise.all((['save', 'rounds', 'ghosts', 'custom'] as const).map((s) => d.clear(s)));
export const wipeOf = async (id: string) => { const d = await openFor(id); await clear(d); d.close(); };
export const loadSave = async (now: number): Promise<Save> => {
  const s = await (await open()).get('save', 'me'); const f = newSave(now);
  return s ? { ...f, ...s, settings: { ...f.settings, ...s.settings }, totals: { ...f.totals, ...s.totals } } : f;
};
// Once an erase starts, nothing may write again: the page also saves as it closes, which would bring the old progress back.
let erased = false;
export const freeze = () => { erased = true; };
export const putSave = async (s: Save) => { if (erased) return; await (await open()).put('save', s, 'me'); };
export const logRound = async (r: RoundLog) => { if (erased) return; await (await open()).put('rounds', r); };
export const allRounds = async () => (await open()).getAll('rounds');
export const getGhost = async (id: string) => (await open()).get('ghosts', id);
export const putGhost = async (id: string, g: { times: number[]; text: string; wpm: number }) => { await (await open()).put('ghosts', g, id); };
export const addCustom = async (c: Custom) => (await open()).add('custom', c);
export const allCustom = async () => (await (await open()).getAll('custom')).reverse();
export const wipe = async () => { freeze(); await clear(await open()); };

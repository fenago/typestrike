// Shared app state and services used by every screen.
import packJson from './content/pack.json';
import wordsJson from './content/words.json';
import { currentWorld, type Coach } from './core/game.ts';
import { removePlayer, type Player } from './core/players.ts';
import { FIRST, freeze, newSave, putSave, usePlayer, wipe, type Save } from './core/store.ts';
import type { Pack } from './core/text.ts';
import { Sound } from './scene/audio.ts';
import { Stage } from './scene/stage.ts';
import { PALETTES, SKINS } from './scene/art.ts';

export const pack = packJson as unknown as Pack;
export const words = wordsJson as string[];
export const app = { s: newSave(Date.now()) as Save, sound: new Sound(), stage: new Stage(), view: 'map', world: 1, player: null as Player | null, loaded: false };
let timer = 0;
export const save = () => { clearTimeout(timer); timer = window.setTimeout(() => void saveNow(), 150); };
/** Until a player's own progress is loaded, app.s is a blank game and must never be written over anyone's. */
export const saveNow = async () => { clearTimeout(timer); if (app.loaded) await putSave(app.s); };
// Other open tabs hold the old progress too, so they stop saving before the erase and reload after it.
const tabs = new BroadcastChannel('typestrike-2');
const me = () => app.player?.id ?? FIRST;
tabs.onmessage = (e: MessageEvent<{ id: string; done: boolean }>) => { if (e.data.id !== me()) return; freeze(); if (e.data.done) location.reload(); };
const erase = async (f: () => Promise<unknown>) => { const id = me(); tabs.postMessage({ id, done: false }); await f(); tabs.postMessage({ id, done: true }); location.reload(); };
export const startOver = () => erase(wipe);
export const forgetPlayer = () => erase(async () => { await wipe(); await removePlayer(me()); sessionStorage.removeItem(SEAT); });
// Who sits at this tab. A new tab asks again when several people play here.
const SEAT = 'typestrike-player';
export const seated = () => sessionStorage.getItem(SEAT);
export const choose = (p: Player) => { app.player = p; sessionStorage.setItem(SEAT, p.id); usePlayer(p.id); };
/** Reloading is the simplest way to be sure nothing of the last player is left in memory. */
export const switchTo = (id: string) => { void saveNow().catch(() => {}).then(() => { sessionStorage.setItem(SEAT, id); location.reload(); }); };
export const look = () => SKINS[app.s.skin] ?? SKINS.dusk;
export function paint(world = currentWorld(app.s)) {
  const p = PALETTES[world], st = document.documentElement.style, lamp = look().lamp ?? p.lamp;
  for (const [k, v] of Object.entries({ paper: p.paper, ink: p.ink, soft: p.soft, lamp, glow: p.glow, deep: p.dim, sky1: p.sky[0], sky2: p.sky[1], sky3: p.sky[2], hill1: p.hills[0], hill2: p.hills[1], hill3: p.hills[2] })) st.setProperty(`--${k}`, v);
  document.documentElement.classList.toggle('calm', app.s.settings.calm || matchMedia('(prefers-reduced-motion: reduce)').matches);
}
export const facts = (c: Coach) => { const s = app.s; return `This round: ${c.vars.wpm} words per minute, ${c.vars.accuracy}% accurate. Usual speed: ${Math.round(s.form.wpm)} words per minute. Main finding: ${c.kind.replace(/([A-Z])/g, ' $1').toLowerCase()}. ${c.vars.road ? `Letter pair ${c.vars.road}${c.vars.ms ? ` took ${c.vars.ms} ms` : ''}${c.vars.fingers ? `, typed with ${c.vars.fingers}` : ''}.` : ''} ${c.vars.key ? `Hit ${c.vars.wrong} instead of ${c.vars.key}; the correct finger is the ${c.vars.finger}.` : ''}`; };

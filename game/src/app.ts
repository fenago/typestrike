// Shared app state and services used by every screen.
import packJson from './content/pack.json';
import wordsJson from './content/words.json';
import { currentWorld, type Coach } from './core/game.ts';
import { freeze, newSave, putSave, wipe, type Save } from './core/store.ts';
import type { Pack } from './core/text.ts';
import { Sound } from './scene/audio.ts';
import { Stage } from './scene/stage.ts';
import { PALETTES, SKINS } from './scene/art.ts';

export const pack = packJson as unknown as Pack;
export const words = wordsJson as string[];
export const app = { s: newSave(Date.now()) as Save, sound: new Sound(), stage: new Stage(), view: 'map', world: 1 };
let timer = 0;
export const save = () => { clearTimeout(timer); timer = window.setTimeout(() => void putSave(app.s), 150); };
export const saveNow = () => { clearTimeout(timer); return putSave(app.s); };
// Other open tabs hold the old progress too, so they stop saving before the erase and reload after it.
const tabs = new BroadcastChannel('typestrike-2');
tabs.onmessage = (e) => { freeze(); if (e.data === 'erased') location.reload(); };
export const startOver = async () => { tabs.postMessage('erasing'); await wipe(); tabs.postMessage('erased'); location.reload(); };
export const look = () => SKINS[app.s.skin] ?? SKINS.dusk;
export function paint(world = currentWorld(app.s)) {
  const p = PALETTES[world], st = document.documentElement.style, lamp = look().lamp ?? p.lamp;
  for (const [k, v] of Object.entries({ paper: p.paper, ink: p.ink, soft: p.soft, lamp, glow: p.glow, deep: p.dim, sky1: p.sky[0], sky2: p.sky[1], sky3: p.sky[2], hill1: p.hills[0], hill2: p.hills[1], hill3: p.hills[2] })) st.setProperty(`--${k}`, v);
  document.documentElement.classList.toggle('calm', app.s.settings.calm || matchMedia('(prefers-reduced-motion: reduce)').matches);
}
export const facts = (c: Coach) => { const s = app.s; return `This round: ${c.vars.wpm} words per minute, ${c.vars.accuracy}% accurate. Usual speed: ${Math.round(s.form.wpm)} words per minute. Main finding: ${c.kind.replace(/([A-Z])/g, ' $1').toLowerCase()}. ${c.vars.road ? `Letter pair ${c.vars.road}${c.vars.ms ? ` took ${c.vars.ms} ms` : ''}${c.vars.fingers ? `, typed with ${c.vars.fingers}` : ''}.` : ''} ${c.vars.key ? `Hit ${c.vars.wrong} instead of ${c.vars.key}; the correct finger is the ${c.vars.finger}.` : ''}`; };

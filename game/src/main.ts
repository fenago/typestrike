import '@fontsource-variable/bricolage-grotesque';
import '@fontsource/atkinson-hyperlegible-mono/400.css';
import '@fontsource/atkinson-hyperlegible-mono/700.css';
import './ui/app.css';
import { app, choose, look, paint, save, saveNow, seated, words } from './app.ts';
import { companion } from './ai/companion.ts';
import { aim, place, unpackChallenge, wake, type Plan } from './core/game.ts';
import { LESSONS, WORLDS, lessonIndex } from './core/curriculum.ts';
import { players } from './core/players.ts';
import { loadSave } from './core/store.ts';
import { pickWords } from './core/text.ts';
import { pipSvg } from './scene/art.ts';
import { $, actions, esc, toast } from './ui/dom.ts';
import { introduce, stagePlay } from './ui/play.ts';
import { askName, logo, nameField, takeName, whoScreen } from './ui/players.ts';
import { bar, gemmaDialog, go } from './ui/screens.ts';

async function boot() {
  const all = await players().catch(() => []), who = all.find((p) => p.id === seated()) ?? (all.length === 1 ? all[0] : undefined);
  if (who) choose(who); else if (all.length) { paint(); await whoScreen(); return; }
  app.s = await loadSave(Date.now()).catch(() => { toast('This browser is not letting the game save. Progress will last until you close the tab.'); return app.s; }); app.loaded = true;
  app.sound.setVolumes(app.s.settings.sound, app.s.settings.music); paint();
  await Promise.all([document.fonts.load('700 20px "Atkinson Hyperlegible Mono"'), app.stage.init($('#stage'))]); app.stage.hide();
  addEventListener('pointerdown', () => app.sound.wake(), { once: true }); addEventListener('pagehide', () => void saveNow());
  let was = companion.status.state; companion.onChange(() => { if (!$('#bar').hidden) bar(); const now = companion.status.state; if (now === 'ready' && was !== 'ready') toast('Gemma is awake. Pip can talk now.'); was = now; });
  const race = raceFromLink(); if (race) { introduce(race); return; }
  if (!app.s.started) { welcome(); return; }
  if (!app.player) { askName(() => void enter()); return; }
  await enter();
}
async function enter() {
  const notes = wake(app.s, Date.now()); save(); go('map'); notes.forEach((n) => toast(n));
  // A model that is already on this computer wakes by itself. A download never starts without asking.
  if (companion.supported && (await companion.downloaded()).includes(app.s.settings.model)) void companion.load(app.s.settings.model);
}
function raceFromLink(): Plan | null {
  const code = location.hash.match(/^#race=([\w-]+)$/)?.[1]; if (!code) return null; history.replaceState(null, '', location.pathname); const c = unpackChallenge(code); if (!c) { toast('That race link is broken.'); return null; }
  const a = aim(app.s, 'brisk'); return { kind: 'link', lesson: { id: 'x-link', world: 6, title: 'A challenge', mode: 'race', adds: '', tip: 'Same words, same start. Go when you are ready.' }, title: 'A challenge for you', text: c.text, target: c.wpm, chance: Math.min(1, a.target / c.wpm) * a.chance, lane: 'brisk', ghost: c.times };
}

function welcome() {
  const el = $('#screen'); $('#bar').hidden = true;
  el.innerHTML = `<section class="hello"><div class="who">${pipSvg('happy', look().pip, 240)}</div><div><h1>The keyboard is a country, and its lights went out.</h1><p>${app.player ? `Hi, ${esc(app.player.name)}. ` : ''}I'm Pip. Every key is a city, every pair of keys is a road. Type well and they light up. Forget them and they dim.</p>
    ${app.player ? '' : nameField('What is your name?')}<p>How do you type today?</p><div class="choices"><button data-do="new"><b>I look at the keys</b><span>Start with F and J</span></button><button data-do="some"><b>I can type a bit</b><span>One short round finds your place</span></button></div><p class="quiet">Free, no account. Everything is saved on this computer. You need a real keyboard.</p>${logo}</div></section>`;
  const named = async () => { if (app.player) return true; const p = await takeName(); if (p) choose(p); return !!p; };
  const begin = async () => { if (!await named()) return; app.s.started = true; app.s.streak.freezes = 1; save(); goal(); };
  actions(el, { new: begin, some: async () => { app.sound.wake(); if (!await named()) return; const base = LESSONS[0]; const plan: Plan = { kind: 'place', lesson: { ...base, id: 'x-place', mode: 'rhythm', tip: '' }, title: 'Finding your place', text: pickWords(words, 'abcdefghijklmnopqrstuvwxyz', [], 60, 0, Math.random).join(' '), target: 30, chance: 0.5, lane: 'brisk', seconds: 30 };
    const f = await stagePlay(plan); if (f.quit) { welcome(); return; } place(app.s, f.result); app.s.started = true; save(); goal(Math.round(f.result.wpm)); } });
}
function goal(wpm?: number) {
  const { s } = app, el = $('#screen'), at = LESSONS[s.placed]; const skipped = lessonIndex(at.id) > 0;
  el.innerHTML = `<section class="hello"><div class="who">${pipSvg('proud', look().pip, 200)}</div><div><h1>${wpm ? `${wpm} words per minute. ${skipped ? `We start in ${esc(WORLDS[at.world - 1].name)}.` : 'We start with good habits.'}` : 'We start with two keys.'}</h1><p>A few minutes a day beats an hour on Sunday. How many rounds a day? Each takes about 40 seconds.</p>
    <div class="choices three">${[[2, 'Easy'], [3, 'Regular'], [5, 'Serious']].map(([n, t]) => `<button data-do="goal" data-arg="${n}"><b>${n} rounds</b><span>${t}</span></button>`).join('')}</div></div></section>`;
  actions(el, { goal: (n) => { s.goal = Number(n); save(); if (companion.supported) offer(); else go('map'); } });
}
function offer() {
  const el = $('#screen'); el.innerHTML = `<section class="hello"><div class="who">${pipSvg('asleep', look().pip, 200)}</div><div><h1>Want Pip to think for itself?</h1><p>Gemma 4 is an AI model that runs inside this browser. It lets Pip coach you live, write stories about anything, turn photos into levels and write letters with you. It is a 2.4 or 3.4 GB download, once, and you can play while it arrives.</p><div class="row"><button class="cta" data-do="yes">Choose a model</button><button class="ghostbtn" data-do="no">Later, just play</button></div></div></section>`;
  actions(el, { yes: () => { go('map'); gemmaDialog(); }, no: () => go('map') });
}
if (import.meta.env.DEV) { Object.assign(window, { ts: { app, go, companion, introduce } }); void import('./dev.ts'); }
void boot();

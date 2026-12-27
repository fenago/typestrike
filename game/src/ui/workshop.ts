// Extra ways to play, and everything Gemma can make: levels from photos, voice and stories, letters, and a game master.
import type { ToolWithImplementation } from '@litert-lm/core';
import { LESSONS, WORLDS } from '../core/curriculum.ts';
import type { Lane } from '../core/director.ts';
import { currentWorld, openIndex, planCustom, planDaily, planLesson, planRepair, planTrial, rankOf, type Plan } from '../core/game.ts';
import { dayKey } from '../core/rewards.ts';
import { weakRoads } from '../core/skill.ts';
import { addCustom, allCustom, type Custom } from '../core/store.ts';
import { app, look, pack, save, words } from '../app.ts';
import { companion, record, toJpeg, typeable } from '../ai/companion.ts';
import { bossSvg, creatureSvg, pipSvg } from '../scene/art.ts';
import { $, actions, esc, icons, toast } from './dom.ts';
import { introduce } from './play.ts';
import { gemmaDialog, go, history, modal } from './screens.ts';

const fail = 'Gemma could not finish that one. Try again.';
const needPip = () => { if (companion.ready) return false; gemmaDialog(); return true; };
/** Keeps a level to a comfortable length, ending on a sentence where possible. */
function fit(t: string, max = 420) { const s = typeable(t); if (s.length <= max) return s; const cut = s.slice(0, max), stop = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? ')); return stop > max * 0.4 ? cut.slice(0, stop + 1) : cut.slice(0, cut.lastIndexOf(' ')); }

export async function workshop() {
  const { s } = app, now = Date.now(), el = $('#screen'), today = s.daily[dayKey(now)], mine = await allCustom(); if (app.view !== 'workshop') return;
  const full = currentWorld(s) >= 3, g = companion.ready ? '' : '<span class="needs">Needs Gemma</span>';
  el.innerHTML = `<section class="page"><h1>Play</h1><div class="modes">
      <button data-do="daily"><b>Daily light</b><span>Same words for everyone today.</span><small>${today ? `${Math.round(today.wpm)} wpm, ${Math.round(today.acc * 100)}%` : 'Not played yet'}</small></button>
      <button data-do="trial"><b>One-minute trial</b><span>How fast are you really?</span><small>${s.trial ? `Best ${Math.round(s.trial)}, ${rankOf(s.trial)}` : 'No rank yet'}</small></button>
      <button data-do="repair"><b>Road repair</b><span>Words built from your dimmest roads.</span><small>${weakRoads(s.skill, now, 3).map((w) => w.road.toUpperCase()).join(', ') || 'Play a few rounds first'}</small></button></div>
    <div class="master"><div>${pipSvg(companion.ready ? 'happy' : 'calm', look().pip, 110)}</div><form id="wish"><h2>Let Pip choose</h2><p>Pip looks at your roads and sets up what should help most.</p><div class="row"><label class="sr" for="want">What do you feel like?</label><input id="want" maxlength="120" placeholder="Something short, a boss, more speed" /><button class="cta">Choose</button></div><p id="master" aria-live="polite"></p></form></div>
    <h2>Make a level</h2><div class="modes make">
      <button data-do="own"><b>Your own text</b><span>Paste anything you need to type.</span></button>
      <button data-do="photo"><b>From a photo</b><span>A page, a sign, or a view from your window.</span>${g}</button>
      <button data-do="voice"><b>Say it, then type it</b><span>Speak for up to 25 seconds.</span>${g}</button>
      <button data-do="story" ${full ? '' : 'disabled'}><b>A story about</b><span>You pick the subject, Pip writes it.</span>${full ? g : '<span class="needs">Opens when you know the whole alphabet</span>'}</button>
      <button data-do="letters"><b>Letters</b><span>Write back and forth with someone from Lumen.</span>${g}</button></div>
    ${mine.length ? `<h2>Your levels</h2><ul class="mine">${mine.slice(0, 12).map((c) => `<li><button data-do="replay" data-arg="${c.id}"><b>${esc(c.title)}</b><span>${esc(c.text.slice(0, 70))}</span></button></li>`).join('')}</ul>` : ''}<input type="file" id="pic" accept="image/*" hidden /></section>`;
  const make = async (title: string, text: string, source: Custom['source']) => { const t = fit(text); if (t.length < 8) { toast('There was not enough text to make a level.'); return; } await addCustom({ at: Date.now(), title, text: t, source }); introduce(planCustom(s, title, t)); };
  const busy = (html: string) => modal(`<div class="wait">${pipSvg('calm', look().pip, 110)}<p>${html}</p></div>`);
  const shut = () => $<HTMLDialogElement>('#modal').close();
  actions(el, {
    daily: () => introduce(planDaily(s, words, now)), trial: () => introduce(planTrial(s, words, Math.random)), repair: () => introduce(planRepair(s, words, Math.random, now)),
    replay: (id) => { const c = mine.find((x) => x.id === Number(id)); if (c) introduce(planCustom(s, c.title, c.text)); },
    own: () => { modal('<h2>Your own text</h2><label for="mytext">Paste or write up to 420 characters.</label><textarea id="mytext" rows="6" maxlength="4000"></textarea><button class="cta" data-do="ok">Make the level</button>', { ok: () => { const t = $<HTMLTextAreaElement>('#mytext').value; shut(); void make(typeable(t).split(' ').slice(0, 4).join(' ') || 'My text', t, 'own'); } }); $('#mytext').focus(); },
    photo: () => { if (!needPip()) $('#pic').click(); },
    voice: async () => { if (needPip()) return; try { const rec = await record(); modal('<h2>Listening</h2><p>Say a sentence or two. Then you will type your own words.</p><button class="cta" data-do="done">I am done</button>', { done: async () => { busy('Writing down what you said.'); try { const t = await companion.voice(await rec.stop()); shut(); await make('In your words', t, 'voice'); } catch { shut(); toast(fail); } } }); $('#modal').addEventListener('close', () => void rec.stop().catch(() => {}), { once: true }); } catch { toast('The microphone is not available. Check the browser permission.'); } },
    story: () => { if (needPip()) return; modal('<h2>A story about</h2><label for="topic">A subject</label><input id="topic" maxlength="80" placeholder="a fox who runs a bakery" /><button class="cta" data-do="ok">Write it</button>', { ok: async () => { const topic = $<HTMLInputElement>('#topic').value; busy('Pip is writing.'); try { const lines = await companion.story(topic); shut(); await make(topic || 'A surprise', lines.join(' '), 'story'); } catch { shut(); toast(fail); } } }); $('#topic').focus(); },
    letters: () => { if (!needPip()) letters(); },
  });
  $<HTMLInputElement>('#pic').onchange = async (e) => { const f = (e.target as HTMLInputElement).files?.[0]; if (!f) return; busy('Pip is looking at your photo.'); try { const t = await companion.photo(await toJpeg(f)); s.totals.photos++; save(); shut(); await make('From your photo', t, 'photo'); } catch (x) { console.error(x); shut(); toast('That photo could not be read. Try another one.'); } };
  $<HTMLFormElement>('#wish').onsubmit = async (e) => { e.preventDefault(); const at = $('#master'), wish = $<HTMLInputElement>('#want').value; at.textContent = companion.ready ? 'Pip is thinking...' : ''; const { plan, why } = await choose(wish); if (!at.isConnected) return; at.innerHTML = `${esc(why)} <button type="button" class="cta" data-do="play">Play: ${esc(plan.title)}</button>`; $('[data-do=play]', at).onclick = () => introduce(plan); };
}

/** Gemma picks from a fixed menu; every tool checks its input. Without Gemma, simple rules choose. */
async function choose(wish: string): Promise<{ plan: Plan; why: string }> {
  const { s } = app, now = Date.now(); let plan: Plan | null = null; const open = openIndex(s), lane = (x: unknown): Lane => (x === 'steady' || x === 'blaze' ? x : 'brisk');
  const bosses = LESSONS.filter((l, i) => l.mode === 'boss' && i <= open);
  const lesson = (mode: string, l: Lane) => { const all = LESSONS.filter((x, i) => i <= open && (mode === 'any' || x.mode === mode)); const pick = all.at(-1 - Math.floor(Math.random() * Math.min(3, all.length))); return pick ? planLesson(s, pick, l, pack, words, Math.random, now) : null; };
  const pace = { type: 'string', enum: ['steady', 'brisk', 'blaze'], description: 'steady is comfortable, brisk stretches a little, blaze is hard' } as const;
  const tool = (name: string, description: string, properties: Record<string, object>, f: (a: Record<string, unknown>) => Plan | null): ToolWithImplementation => ({ name, description, parameters: { type: 'object', properties: properties as never, required: Object.keys(properties) }, execute: (a) => { const p = f(a); if (p) plan = p; return p ? { ok: true, title: p.title, target_wpm: Math.round(p.target) } : { ok: false, reason: 'Not unlocked yet. Choose another.' }; } });
  if (companion.ready) {
    try {
      const facts = `${history()} Recent form: ${s.form.heat > 0.3 ? 'on a roll' : s.form.heat < -0.2 ? 'struggling' : 'steady'}. Bosses unlocked: ${bosses.map((b) => `${b.title} in world ${b.world}`).join(', ') || 'none'}.`;
      const why = await companion.master(facts, wish, [
        tool('repair_roads', 'Practise the weakest letter pairs. Best when accuracy is low or some pairs are slow.', {}, () => planRepair(s, words, Math.random, now)),
        tool('play_mode', 'Play an unlocked lesson in one mode.', { mode: { type: 'string', enum: ['path', 'strike', 'rhythm', 'race'], description: 'path is a road, strike is falling words, rhythm is an even beat, race is against a ghost' }, pace }, (a) => lesson(String(a.mode), lane(a.pace))),
        tool('fight_boss', 'Meet a boss again.', { world: { type: 'integer', description: 'World number of the boss' }, pace }, (a) => { const b = bosses.find((x) => x.world === Number(a.world)); return b ? planLesson(s, b, lane(a.pace), pack, words, Math.random, now) : null; }),
        tool('speed_trial', 'A one-minute speed test.', {}, () => planTrial(s, words, Math.random)),
      ]);
      if (plan) return { plan, why: why && !/\d/.test(why.replace(/\d+/g, (n) => (facts.includes(n) ? '' : n))) ? why.slice(0, 240) : 'Pip picked this for you.' };
    } catch (e) { console.error(e); }
  }
  if (/boss/i.test(wish) && bosses.length) return { plan: planLesson(s, bosses.at(-1)!, 'brisk', pack, words, Math.random, now), why: 'You asked for a boss, and this one remembers you.' };
  if (/fast|speed|quick/i.test(wish)) return { plan: planTrial(s, words, Math.random), why: 'One minute, flat out but clean.' };
  if (s.form.accuracy < 0.92 && s.form.rounds > 3) return { plan: planRepair(s, words, Math.random, now), why: 'Accuracy has slipped a little, so we fix roads first.' };
  if (s.form.heat > 0.4) { const p = lesson('strike', 'blaze') ?? lesson('any', 'blaze'); if (p) return { plan: p, why: 'You are on a roll. Time for something quicker.' }; }
  return { plan: lesson('rhythm', 'brisk') ?? lesson('any', 'brisk')!, why: 'An even beat is the shortest way to more speed.' };
}

function letters() {
  const { s } = app, friends = [{ id: 'pip', name: 'Pip', who: 'Pip, a small lantern spirit who loves gossip about the weather', art: pipSvg('happy', look().pip, 90) }, ...WORLDS.filter((w) => s.done[`${w.id}-${w.lessons.length}`]).map((w) => ({ id: `b${w.id}`, name: w.lessons.at(-1)!.title, who: `${w.lessons.at(-1)!.title}, once a grumpy shadow and now a shy friend`, art: bossSvg(w.id, true, 90) })), ...s.creatures.slice(0, 4).map((i) => ({ id: `c${i}`, name: pack.creatures[i].name, who: `${pack.creatures[i].name}, a small creature. ${pack.creatures[i].blurb}`, art: creatureSvg(pack.creatures[i].body, pack.creatures[i].hue, 90) }))];
  const el = $('#screen'); el.innerHTML = `<section class="page narrow"><h1>Letters</h1><p>Who would you like to write to?</p><div class="friends">${friends.map((f) => `<button data-do="to" data-arg="${f.id}">${f.art}<b>${esc(f.name)}</b></button>`).join('')}</div><button class="ghostbtn" data-do="back">Back</button></section>`;
  actions(el, { back: () => go('workshop'), to: (id) => { const f = friends.find((x) => x.id === id); if (f) void chat(f); } });
}
async function chat(f: { name: string; who: string; art: string }) {
  const { s } = app, el = $('#screen'); let sent = 0, keys = 0, from = 0;
  el.innerHTML = `<section class="page narrow chat"><div class="row">${f.art}<div><h1>${esc(f.name)}</h1><p class="quiet" id="speed">Writing your own sentences is the real goal of typing.</p></div></div><ol id="log" aria-live="polite"></ol><form id="write"><label class="sr" for="msg">Your letter</label><textarea id="msg" rows="2" maxlength="400" placeholder="Write a sentence, then press Enter"></textarea><button class="cta">Send</button></form><button class="ghostbtn" data-do="back">Finish</button></section>`;
  const log = $('#log'), box = $<HTMLTextAreaElement>('#msg'), add = (t: string, me = false) => { const li = document.createElement('li'); if (me) li.className = 'me'; li.textContent = t; log.append(li); li.scrollIntoView({ block: 'nearest' }); return li; };
  const talk = await companion.chat(f.who, s.form.wpm < 20 ? 'The player is a beginner: use short, common words.' : '').catch(() => null); if (!talk) { toast(fail); go('workshop'); return; }
  const reply = async (t: string) => { const li = add('...'); try { li.textContent = await talk.say(t); } catch { li.textContent = fail; } };
  actions(el, { back: () => { talk.close(); go('workshop'); } });
  box.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $<HTMLFormElement>('#write').requestSubmit(); return; } if (e.key.length === 1 && !e.metaKey && !e.ctrlKey) { if (!box.value) { from = Date.now(); keys = 0; } keys++; } };
  let waiting = true;
  $<HTMLFormElement>('#write').onsubmit = async (e) => { e.preventDefault(); const t = box.value.trim(); if (!t || waiting) return; const mins = (Date.now() - from) / 60_000; add(t, true); box.value = ''; waiting = true;
    if (t.length >= 15 && keys >= t.length * 0.8) { const w = t.length / 5 / mins; $('#speed').textContent = `${Math.round(w)} wpm in your own words${sent < 10 ? ', +5 XP' : ''}`; if (sent++ < 10) { s.xp += 5; s.league.xp += 5; } if (sent === 3) { s.totals.chats++; toast('A real conversation', icons.star); } save(); }
    await reply(t); waiting = false; box.focus(); };
  await reply('Hello! Please start our conversation with a warm greeting and one question.'); waiting = false; box.focus();
}

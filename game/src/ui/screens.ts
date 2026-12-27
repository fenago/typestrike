import { FINGER_NAMES, KEYS, LESSONS, WORLDS, lessonIndex } from '../core/curriculum.ts';
import { awardBadges, currentWorld, nextLesson, openIndex, planRepair } from '../core/game.ts';
import { BADGES, CHEST_ODDS, TIERS, levelOf, openChest, questText, standings } from '../core/rewards.ts';
import { MASTERED, light, topSlip, weakRoads } from '../core/skill.ts';
import { allRounds } from '../core/store.ts';
import { app, forgetPlayer, pack, paint, save, startOver, words } from '../app.ts';
import { MODELS, companion } from '../ai/companion.ts';
import { SKINS, bossSvg, creatureSvg, pipSvg } from '../scene/art.ts';
import { wpmChart } from './chart.ts';
import { $, actions, esc, icons, toast } from './dom.ts';
import { KeyMap } from './map.ts';
import { introduce, leave, starsHtml, startLesson } from './play.ts';
import { logo, whoScreen } from './players.ts';
import { workshop } from './workshop.ts';

let map: KeyMap | null = null;
const VIEWS: [string, string][] = [['map', 'Map'], ['workshop', 'Play'], ['league', 'League'], ['progress', 'Progress'], ['burrow', 'Burrow']];
export function go(view: string) {
  leave(); map?.stop(); map = null; app.view = view; app.world = Math.max(1, Math.min(6, view === 'map' ? currentWorld(app.s) : app.world)); paint(); bar();
  ({ map: home, workshop, league, progress, burrow } as Record<string, () => void>)[view]?.(); $('#screen').focus({ preventScroll: true }); scrollTo(0, 0);
}
export function bar() {
  const { s } = app, b = $('#bar'), st = companion.status; b.hidden = false; const pct = st.state === 'loading' ? Math.round((st.loaded / st.total) * 100) : 0;
  b.innerHTML = `<button class="brand" data-do="go" data-arg="map">${pipSvg(companion.ready ? 'happy' : 'calm', SKINS[s.skin]?.pip, 38)}<span>TypeStrike</span></button><nav aria-label="Main">${VIEWS.map(([id, n]) => `<button data-do="go" data-arg="${id}" ${app.view === id ? 'aria-current="page"' : ''}>${n}${id === 'burrow' && s.chest ? `<sup>${s.chest}</sup>` : ''}</button>`).join('')}</nav>
    <div class="purse"><button class="pipstate seat" data-do="who" title="Switch player">${esc(app.player?.name ?? 'Player')}</button><span title="Day streak" class="${s.streak.count ? 'lit' : ''}">${icons.flame}${s.streak.count}</span><span title="Embers">${icons.ember}${s.embers}</span><button class="pipstate" data-do="gemma">${st.state === 'ready' ? 'Gemma awake' : st.state === 'loading' ? (st.preparing ? 'Waking Gemma' : `Gemma ${pct}%`) : 'Wake Gemma'}</button><button data-do="settings" aria-label="Settings">${icons.gear}</button></div>`;
  actions(b, { go: (v) => go(v), who: () => { leave(); map?.stop(); map = null; app.view = 'who'; void whoScreen(() => go('map')); }, settings, gemma: gemmaDialog });
}

function home() {
  const { s } = app, el = $('#screen'), next = nextLesson(s), w = WORLDS[app.world - 1], open = openIndex(s); paint(app.world);
  const pts = w.lessons.map((_, i) => { const n = w.lessons.length, x = 6 + (i / (n - 1)) * 88; return { x, y: 14 + Math.sin((i / (n - 1)) * Math.PI) * 26 + (i % 2) * 6 }; });
  el.innerHTML = `<section class="home"><div class="land"><canvas id="keys" role="img" aria-label="Map of the keyboard. Brighter keys are the ones you type well."></canvas>
      <div class="title"><h1>${esc(w.name)}</h1><p>${esc(w.skill)}</p><p class="mind">${esc(w.mindset)}</p></div>${logo}
      <div class="worlds" role="group" aria-label="Worlds">${WORLDS.map((x) => { const locked = lessonIndex(x.lessons[0].id) > open; return `<button data-do="world" data-arg="${x.id}" ${x.id === app.world ? 'aria-current="true"' : ''} class="${locked ? 'locked' : ''}">${locked ? icons.lock : ''}${esc(x.name)}</button>`; }).join('')}</div></div>
    <div class="string" aria-label="Lessons"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="M0 8 ${pts.map((p) => `L${p.x} ${p.y}`).join(' ')} L100 8" vector-effect="non-scaling-stroke"/></svg>
      ${w.lessons.map((l, i) => { const n = s.done[l.id] ?? 0, k = lessonIndex(l.id), locked = k > open, now = l.id === next.id; return `<button class="lantern ${n ? 'done' : ''} ${now ? 'now' : ''} ${l.mode}" style="left:${pts[i].x}%;top:${pts[i].y}%" data-do="lesson" data-arg="${l.id}" ${locked ? 'disabled' : ''}><span class="bulb">${l.mode === 'boss' ? bossSvg(w.id, n > 0, 62) : `<b>${l.adds && l.adds.length <= 3 ? esc(l.adds.toUpperCase()) : i + 1}</b>`}</span><span class="name">${esc(l.title)}</span>${n ? starsHtml(n) : ''}</button>`; }).join('')}</div>
    <div class="today"><div class="go"><button class="cta" data-do="lesson" data-arg="${next.id}">${s.totals.rounds ? 'Continue' : 'Begin'}: ${esc(next.title)} <kbd>Enter</kbd></button><p class="quiet">About 40 seconds. ${s.todayRounds < s.goal ? `${s.goal - s.todayRounds} more ${s.goal - s.todayRounds === 1 ? 'round' : 'rounds'} for today's chest.` : 'Daily goal done. Anything now is a bonus.'}</p>
        <div class="goal" role="img" aria-label="${s.todayRounds} of ${s.goal} rounds today">${Array.from({ length: s.goal }, (_, i) => `<i class="${i < s.todayRounds ? 'on' : ''}"></i>`).join('')}</div></div>
      <div><h2>Today's quests</h2><ul class="quests">${s.quests.map((q) => `<li class="${q.have >= q.goal ? 'done' : ''}"><span>${esc(questText(q))}</span><small>${Math.floor(q.have)}/${q.goal}</small><div class="meter"><i style="width:${(q.have / q.goal) * 100}%"></i></div></li>`).join('')}</ul></div>
      <div><h2>Streak</h2><p><b class="big">${s.streak.count}</b> ${s.streak.count === 1 ? 'day' : 'days'}, best ${s.streak.best}</p><p class="quiet">${icons.frost} ${s.streak.freezes} ${s.streak.freezes === 1 ? 'freeze' : 'freezes'} ready. A missed day uses one by itself.</p>
        ${s.pledge ? `<p class="quiet">Pledge: ${s.streak.count} of ${s.pledge.target} days.</p>` : `<button class="ghostbtn" data-do="pledge">Pledge 7 days for 84 embers</button><p class="quiet">Nothing to lose if you miss.</p>`}</div></div></section>`;
  map = new KeyMap($<HTMLCanvasElement>('#keys')); map.set(s.skill, next.id, app.world, Date.now()); map.onPick = cityDialog; map.start();
  const start = () => { removeEventListener('keydown', key); void startLesson(next.id); }; const key = (e: KeyboardEvent) => { if (app.view !== 'map' || !el.querySelector('.home')) { removeEventListener('keydown', key); return; } if (e.key === 'Enter' && !$<HTMLDialogElement>('#modal').open && !(e.target as HTMLElement).matches('button')) start(); }; addEventListener('keydown', key);
  actions(el, { world: (a) => { app.world = Number(a); map?.stop(); home(); }, lesson: (id) => { removeEventListener('keydown', key); void startLesson(id); }, pledge: () => { s.pledge = { days: 7, from: s.day, target: s.streak.count + 7 }; save(); home(); toast('Pledge lit. Seven days.', icons.flame); } });
}

export function modal(html: string, map2: Record<string, (a: string, el: HTMLElement) => unknown> = {}) { const d = $<HTMLDialogElement>('#modal'); d.innerHTML = `<button class="x" data-do="close" aria-label="Close">&times;</button>${html}`; actions(d, { close: () => d.close(), ...map2 }); if (!d.open) d.showModal(); return d; }

function cityDialog(k: string) {
  const { s } = app, st = s.skill.keys[k], now = Date.now(), l = light(st, s.skill.baseMs, now); const roads = Object.entries(s.skill.roads).filter(([r, x]) => r.includes(k) && x.n >= 3 && /^[a-z]{2}$/.test(r)).map(([r, x]) => ({ r, x, l: light(x, s.skill.baseMs, now) })).sort((a, b) => a.l - b.l);
  modal(`<h2><kbd class="huge">${k.toUpperCase()}</kbd></h2><p>Typed with the <b>${FINGER_NAMES[KEYS[k].finger]}</b>.</p>${st?.n ? `<div class="figures"><p><b>${Math.round(l * 100)}%</b>lit</p><p><b>${Math.round(st.ms)}</b>ms to reach</p><p><b>${Math.round((1 - st.err) * 100)}%</b>accurate</p></div>${roads.length ? `<p>Dimmest roads: ${roads.slice(0, 4).map((x) => `<kbd>${x.r.toUpperCase()}</kbd>`).join('')}</p>` : ''}<button class="cta" data-do="drill">Practise ${k.toUpperCase()}</button>` : '<p class="quiet">You have not reached this city yet.</p>'}`, { drill: () => { $<HTMLDialogElement>('#modal').close(); introduce(planRepair(s, words, Math.random, now, k)); } });
}

function league() {
  const { s } = app, now = Date.now(), rows = standings(s.league, now), end = new Date(`${s.league.week}T00:00:00`); end.setDate(end.getDate() + 7); const days = Math.max(1, Math.ceil((end.getTime() - now) / 86_400_000));
  $('#screen').innerHTML = `<section class="page narrow"><h1>${TIERS[s.league.tier]} league</h1><p>Top three climb on Monday. ${days} ${days === 1 ? 'day' : 'days'} left.</p><ol class="table">${rows.map((r, i) => `<li class="${r.you ? 'you' : ''} ${i < 3 ? 'up' : i > 7 ? 'down' : ''}"><span>${i + 1}</span><b>${esc(r.name)}</b><small>${r.xp} XP</small></li>`).join('')}</ol><p class="quiet">The other nine are simulated, and matched to how much you usually play. To race a real person, finish a daily, trial or race and choose "Challenge a friend".</p><div class="tiers">${TIERS.map((t, i) => `<span class="${i === s.league.tier ? 'on' : ''}">${t}</span>`).join('')}</div></section>`;
}

async function progress() {
  const { s } = app, now = Date.now(), lv = levelOf(s.xp), lit = Object.values(s.skill.roads).filter((x) => light(x, s.skill.baseMs, now) >= MASTERED).length, weak = weakRoads(s.skill, now, 6), slip = topSlip(s.skill), el = $('#screen');
  el.innerHTML = `<section class="page"><h1>${s.form.rounds ? `${s.form.wpm.toFixed(1)} wpm` : 'Your progress'}</h1><p>Your usual speed. Best clean round ${Math.round(s.form.best)} wpm, level ${lv.level}, ${Math.round(s.totals.seconds / 60)} minutes of practice.</p><div id="chart"></div>
    <div class="two"><div><h2>Weakest roads</h2>${weak.length ? `<table><thead><tr><th>Pair</th><th>Speed</th><th>Accuracy</th></tr></thead><tbody>${weak.map((w) => `<tr><td><kbd>${w.road.toUpperCase()}</kbd></td><td>${Math.round(w.stat.ms)} ms</td><td>${Math.round((1 - w.stat.err) * 100)}%</td></tr>`).join('')}</tbody></table><button class="cta" data-do="repair">Repair them</button>` : '<p class="quiet">These appear once you have typed a few rounds.</p>'}${slip ? `<p>Most common slip: <kbd>${esc(slip.wrong.toUpperCase())}</kbd> for <kbd>${esc(slip.key.toUpperCase())}</kbd>, ${slip.n} times.</p>` : ''}</div>
    <div><h2>What the skill network sees</h2><p id="net">${netText()}</p><button class="ghostbtn" data-do="net">Test it now</button><h2>Ask Pip for a deep read</h2><p id="study" class="quiet">${companion.ready ? 'Gemma thinks over your whole history. It takes a little while.' : 'Wake Gemma first. It runs on this computer.'}</p><button class="ghostbtn" data-do="study">${companion.ready ? 'Study my typing' : 'Wake Gemma'}</button></div></div>
    <h2>${lit} roads lit, ${s.badges.length} of ${BADGES.length} badges</h2><ul class="badges">${BADGES.map((b) => `<li class="${s.badges.includes(b.id) ? 'on' : ''}">${icons.star}<b>${esc(b.name)}</b><small>${esc(b.how)}</small></li>`).join('')}</ul></section>`;
  actions(el, { repair: () => introduce(planRepair(s, words, Math.random, now)), net: async (_a, b) => { b.setAttribute('disabled', ''); $('#net').textContent = 'Training on your roads...'; await (await import('./net.ts')).study(); if ($('#net')) { $('#net').textContent = netText(); b.removeAttribute('disabled'); } },
    study: async (_a, b) => { if (!companion.ready) { gemmaDialog(); return; } b.setAttribute('disabled', ''); const at = $('#study'); at.textContent = 'Thinking it through...'; try { at.textContent = await companion.study(history()); at.classList.remove('quiet'); } catch { at.textContent = 'That did not work this time. Try again.'; } b.removeAttribute('disabled'); } });
  const rounds = await allRounds(); if ($('#chart')) wpmChart($('#chart'), rounds);
}
const netText = () => { const n = app.s.net; return !n ? 'A small network learns how your key pairs relate, so it can guess which untried pairs will be hard. It tests itself against plain averages after every 8 rounds.' : n.roads < 40 ? `It has ${n.roads} roads to learn from so far. It needs more before it can say anything useful.` : n.useNet ? `On ${n.roads} roads it predicts your hard pairs better than plain averages, so it is helping pick your words.` : `On ${n.roads} roads plain averages still do as well, so the game is using those.`; };
export function history() { const { s } = app, now = Date.now(); const slips = Object.entries(s.skill.slips).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, n]) => `${k[2]} instead of ${k[0]}: ${n} times (${KEYS[k[0]] ? FINGER_NAMES[KEYS[k[0]].finger] : 'thumb'})`); return `Usual speed ${Math.round(s.form.wpm)} wpm, accuracy ${Math.round(s.form.accuracy * 100)}%, typical gap ${Math.round(s.skill.baseMs)} ms per key. Slowest or least accurate pairs: ${weakRoads(s.skill, now, 8).map((w) => `${w.road} ${Math.round(w.stat.ms)} ms ${Math.round((1 - w.stat.err) * 100)}%, ${FINGER_NAMES[KEYS[w.road[0]].finger]} to ${FINGER_NAMES[KEYS[w.road[1]].finger]}`).join('; ') || 'none yet'}. Most common slips: ${slips.join('; ') || 'none yet'}. Keys overlapped at best: ${Math.round(s.totals.overlap * 100)}%.`; }

function burrow() {
  const { s } = app, el = $('#screen');
  el.innerHTML = `<section class="page"><h1>The burrow</h1><div class="chestrow">${s.chest ? `<button class="chest" data-do="open">${icons.chest}<b>Open a chest</b><small>${s.chest} waiting</small></button>` : '<p>No chests waiting. Reach your daily goal, finish all three quests, or befriend a boss to earn one.</p>'}<p class="quiet">Inside: ${CHEST_ODDS.map(([n, p]) => `${n.toLowerCase()} ${p}%`).join(', ')}. The third chest in a row without a creature always has one. Chests are never sold.</p></div><div id="loot" aria-live="polite"></div>
    <h2>Creatures, ${s.creatures.length} of ${pack.creatures.length}</h2><ul class="zoo">${pack.creatures.map((c, i) => s.creatures.includes(i) ? `<li>${creatureSvg(c.body, c.hue)}<b>${esc(c.name)}</b><small>${esc(c.blurb)}</small></li>` : `<li class="unknown">${creatureSvg(c.body, c.hue)}<b>Not met yet</b></li>`).join('')}</ul>
    <h2>Lantern colours</h2><ul class="skins">${Object.entries(SKINS).map(([id, k]) => `<li>${pipSvg('calm', k.pip, 90)}<b>${esc(k.name)}</b>${s.skin === id ? '<small>Wearing</small>' : s.skins.includes(id) ? `<button class="ghostbtn" data-do="wear" data-arg="${id}">Wear</button>` : `<button class="ghostbtn" data-do="buy" data-arg="${id}" ${s.embers < k.cost ? 'disabled' : ''}>${icons.ember}${k.cost}</button>`}</li>`).join('')}</ul></section>`;
  actions(el, { open: () => { const loot = openChest(s.creatures, pack.creatures.length, s.streak.freezes, s.dry, Math.random); s.chest--; s.dry = loot.kind === 'creature' ? 0 : s.dry + 1; if (loot.kind === 'creature') s.creatures.push(loot.id); else if (loot.kind === 'freeze') s.streak.freezes++; else s.embers += loot.n; awardBadges(s, Date.now()); save(); app.sound.wake(); app.sound.fanfare(3); burrow(); bar(); const c = loot.kind === 'creature' ? pack.creatures[loot.id] : null; $('#loot').innerHTML = `<div class="loot">${c ? `${creatureSvg(c.body, c.hue, 150)}<h2>${esc(c.name)}</h2><p>${esc(c.blurb)}</p>` : loot.kind === 'freeze' ? `${icons.frost}<h2>A streak freeze</h2><p>It protects one missed day by itself.</p>` : `${icons.ember}<h2>${(loot as { n: number }).n} embers</h2>`}</div>`; },
    buy: (id) => { if (s.embers < SKINS[id].cost) return; s.embers -= SKINS[id].cost; s.skins.push(id); s.skin = id; save(); paint(); burrow(); bar(); }, wear: (id) => { s.skin = id; save(); paint(); burrow(); bar(); } });
}

export function gemmaDialog() {
  const { s } = app; let gone: ModelKey[] = []; type ModelKey = keyof typeof MODELS;
  const render = () => { const st = companion.status; const pct = st.state === 'loading' ? (st.loaded / st.total) * 100 : 0;
    const d = modal(`<h2>Gemma, on your own computer</h2><p>Pip can coach you live, write stories, read photos, take dictation and chat. The model downloads once, stays in this browser, and nothing you type leaves this device. The rest of the game works without it.</p>
      <div class="models">${(Object.keys(MODELS) as ModelKey[]).map((k) => `<label class="${s.settings.model === k ? 'on' : ''}"><input type="radio" name="m" value="${k}" ${s.settings.model === k ? 'checked' : ''} ${st.state === 'loading' ? 'disabled' : ''}/><b>${MODELS[k].name}</b><span>${(MODELS[k].bytes / 1e9).toFixed(1)} GB${gone.includes(k) ? ', downloaded' : ''}</span><small>${MODELS[k].blurb}</small></label>`).join('')}</div>
      ${st.state === 'loading' ? `<div class="meter"><i style="width:${pct}%"></i></div><p>${st.preparing ? 'Waking up. This can take a minute.' : `${st.source === 'cache' ? 'Loading from this browser' : 'Downloading'}: ${(st.loaded / 1e9).toFixed(2)} of ${(st.total / 1e9).toFixed(1)} GB. Keep playing while it runs.`}</p><button class="ghostbtn" data-do="cancel">Stop</button>` : st.state === 'ready' && companion.choice === s.settings.model ? `<p><b>${MODELS[companion.choice].name} is awake.</b></p><button class="ghostbtn" data-do="sleep">Put to sleep</button>` : `<button class="cta" data-do="load">${gone.includes(s.settings.model) ? 'Wake' : 'Download and wake'} ${MODELS[s.settings.model].name}</button>`}
      ${st.state === 'error' ? `<p class="warn" role="alert">${esc(st.note)}</p>` : ''}${gone.length && st.state !== 'loading' ? `<p>${gone.map((k) => `<button class="ghostbtn" data-do="forget" data-arg="${k}">Delete ${MODELS[k].name}</button>`).join(' ')}</p>` : ''}`,
      { load: () => void companion.load(s.settings.model), cancel: () => companion.cancelLoad(), sleep: () => void companion.unload(), forget: async (k) => { await companion.forget(k as ModelKey); gone = await companion.downloaded(); render(); } });
    d.querySelectorAll('input').forEach((i) => { i.onchange = () => { s.settings.model = i.value as ModelKey; save(); render(); }; }); };
  render(); void companion.downloaded().then((g) => { gone = g; render(); }); const un = companion.onChange(() => void companion.downloaded().then((g) => { gone = g; if ($<HTMLDialogElement>('#modal').open) render(); })); $('#modal').addEventListener('close', un, { once: true });
}

function settings() {
  const t = app.s.settings, s = app.s;
  const d = modal(`<h2>Settings</h2><label class="set">Sound<input type="range" id="fx" min="0" max="1" step="0.05" value="${t.sound}"/></label><label class="set">Music<input type="range" id="mu" min="0" max="1" step="0.05" value="${t.music}"/></label>
    <label class="set">Rounds a day<select id="goal">${[1, 2, 3, 5, 8].map((n) => `<option ${s.goal === n ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    <label class="set">Keyboard and finger guide<input type="checkbox" id="hands" ${t.hands ? 'checked' : ''}/></label><label class="set">Hands check: hold F and J before each round<input type="checkbox" id="home" ${t.home ? 'checked' : ''}/></label><label class="set">Calm mode: less motion, text stays still<input type="checkbox" id="calm" ${t.calm ? 'checked' : ''}/></label><label class="set">Pip reads coaching aloud<input type="checkbox" id="voice" ${t.voice ? 'checked' : ''}/></label>
    <p class="row"><button class="ghostbtn" data-do="gemma">Gemma model</button><button class="ghostbtn" data-do="wipe">Erase my progress</button>${app.player ? `<button class="ghostbtn" data-do="forget">Remove ${esc(app.player.name)}</button>` : ''}</p><p class="quiet">Progress is stored only in this browser. Clearing site data removes it.</p>`,
    { gemma: gemmaDialog, wipe: (_a, b) => { if (b.dataset.sure) void startOver(); else { b.dataset.sure = '1'; b.textContent = 'Tap again to erase everything'; } }, forget: (_a, b) => { if (b.dataset.sure) void forgetPlayer(); else { b.dataset.sure = '1'; b.textContent = 'Tap again to remove this player and all their progress'; } } });
  d.onchange = () => { t.sound = Number($<HTMLInputElement>('#fx').value); t.music = Number($<HTMLInputElement>('#mu').value); s.goal = Number($<HTMLSelectElement>('#goal').value); t.hands = $<HTMLInputElement>('#hands').checked; t.home = $<HTMLInputElement>('#home').checked; t.calm = $<HTMLInputElement>('#calm').checked; t.voice = $<HTMLInputElement>('#voice').checked; app.sound.setVolumes(t.sound, t.music); paint(); save(); };
  d.addEventListener('close', () => { d.onchange = null; if (app.view === 'map') go('map'); }, { once: true });
}
export const lessonCount = LESSONS.length;

// Before, during and after a round.
import { LESSONS, WORLDS } from '../core/curriculum.ts';
import type { Lane } from '../core/director.ts';
import { ACC_GOAL, payout } from '../core/director.ts';
import { aim, applyRound, coachLine, honest, nextLesson, packChallenge, planLesson, rankOf, type Outcome, type Plan } from '../core/game.ts';
import { BADGES, levelOf, questText } from '../core/rewards.ts';
import { getGhost, logRound, putGhost } from '../core/store.ts';
import { app, facts, look, pack, paint, save, saveNow, words } from '../app.ts';
import { companion } from '../ai/companion.ts';
import { bossSvg, pipSvg } from '../scene/art.ts';
import { $, $$, actions, esc, icons, toast } from './dom.ts';
import { playRound, type Finish } from './round.ts';
import { go } from './screens.ts';

const MODES = { path: 'Walk the road', strike: 'Falling words', rhythm: 'Keep the beat', race: 'Ghost race', boss: 'Boss' };
export const starsHtml = (n: number) => `<span class="stars" aria-label="${n} of 3 stars">${[1, 2, 3].map((i) => `<i class="${i <= n ? 'on' : ''}">${icons.star}</i>`).join('')}</span>`;
const keyChoice = (map: Record<string, () => void>) => { const f = (e: KeyboardEvent) => { if (e.repeat || e.metaKey || e.ctrlKey || $<HTMLDialogElement>('#modal').open) return; const k = map[e.key]; if (k && !(e.key === 'Enter' && (e.target as HTMLElement).matches('button:not(.cta),input,textarea,a'))) { e.preventDefault(); k(); } }; addEventListener('keydown', f); return () => removeEventListener('keydown', f); };
let off = () => {};
export const leave = () => off();

export function introduce(plan: Plan) {
  off(); const { s } = app, l = plan.lesson, w = WORLDS[l.world - 1], story = pack.story[l.world], el = $('#screen'); paint(l.world); $('#bar').hidden = true;
  const firstVisit = plan.kind === 'lesson' && !s.seenIntro.includes(l.world), boss = l.mode === 'boss', choose = s.form.rounds >= 2 && plan.kind !== 'link' && !plan.ghost;
  if (firstVisit) { s.seenIntro.push(l.world); save(); }
  const say = boss ? story?.bossIntro : firstVisit ? story?.intro : l.tip; const lanes: [Lane, string][] = [['steady', 'Steady'], ['brisk', 'Brisk'], ['blaze', 'Blaze']];
  el.innerHTML = `<section class="ready"><div class="who">${boss ? bossSvg(l.world, false, 260) : pipSvg('calm', look().pip, 190)}${say ? `<blockquote>${esc(say)}</blockquote>` : ''}</div>
    <div class="brief"><p class="where">${app.player ? `${esc(app.player.name)}: ` : ''}${plan.kind === 'lesson' ? `${esc(w.name)}, ${MODES[l.mode].toLowerCase()}` : MODES[l.mode]}</p><h1>${esc(plan.title)}</h1>
    ${l.adds && l.adds.length < 14 ? `<p class="newkeys">New: ${(l.adds === 'SHIFT' ? ['Shift'] : [...l.adds]).map((c) => `<kbd>${c === ' ' ? 'space' : esc(c.length === 1 ? c.toUpperCase() : c)}</kbd>`).join('')}</p>` : ''}${l.tip && l.tip !== say ? `<p>${esc(l.tip)}</p>` : ''}
    ${plan.kind === 'link' ? `<p>Someone sent you this race at <b>${Math.round(plan.target)} words per minute</b>. Their light runs beside you.</p>` : ''}
    ${choose ? `<fieldset class="lanes"><legend>Pick your pace</legend>${lanes.map(([id, name], i) => { const a = aim(s, id); return `<button data-do="lane" data-arg="${id}" class="lane${id === plan.lane ? ' on' : ''}" aria-pressed="${id === plan.lane}"><b>${name}</b><span class="big">${Math.round(a.target)}</span><span>wpm</span><small>You make this about ${Math.round(a.chance * 100)}% of the time</small><em>+${Math.round(10 * payout(a.chance))} XP</em><kbd>${i + 1}</kbd></button>`; }).join('')}</fieldset>` : ''}
    <div class="row"><button class="cta" data-do="start">Start <kbd>Enter</kbd></button><button class="ghostbtn" data-do="back">Back</button></div></div></section>`;
  const set = (lane: Lane) => { Object.assign(plan, aim(s, lane)); $$('.lane', el).forEach((b) => { const on = b.dataset.arg === lane; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }); };
  const start = () => { off(); app.sound.wake(); void run(plan); }; const back = () => { off(); go('map'); };
  actions(el, { lane: (a) => set(a as Lane), start, back });
  off = keyChoice({ Enter: start, Escape: back, ...(choose ? { 1: () => set('steady'), 2: () => set('brisk'), 3: () => set('blaze') } : {}) });
}

export async function startLesson(id?: string, lane: Lane = 'brisk') {
  const { s } = app; const lesson = LESSONS.find((l) => l.id === id) ?? nextLesson(s); const plan = planLesson(s, lesson, lane, pack, words, Math.random, Date.now());
  if (lesson.mode === 'race') { const g = await getGhost(lesson.id); if (g && s.done[lesson.id]) Object.assign(plan, { text: g.text, ghost: g.times, target: g.wpm }); }
  introduce(plan);
}

export async function stagePlay(plan: Plan): Promise<Finish> {
  const el = $('#screen'), st = $('#stage'); st.hidden = false; $('#bar').hidden = true; document.body.classList.add('playing'); app.stage.calm = document.documentElement.classList.contains('calm'); app.stage.app.resize();
  await app.stage.show(plan.lesson.world, plan.lesson.mode, plan.text, look()); (document.activeElement as HTMLElement | null)?.blur();
  try { return await playRound(el, app.stage, app.sound, app.s, pack, plan); } finally { app.stage.hide(); st.hidden = true; document.body.classList.remove('playing'); }
}
async function run(plan: Plan) {
  const f = await stagePlay(plan); if (f.quit || f.result.chars < 8) { go('map'); return; }
  const now = Date.now(), o = applyRound(app.s, plan, f.result, f.strokes, f.won, now);
  await Promise.all([logRound({ at: now, lesson: plan.lesson.id, target: plan.target, stars: o.stars, result: f.result }), saveNow()]);
  if (plan.lesson.mode === 'race' && plan.kind === 'lesson' && f.times.length === plan.text.length && o.stars) { const g = await getGhost(plan.lesson.id); if (!g || f.result.wpm > g.wpm || g.text !== plan.text) await putGhost(plan.lesson.id, { times: f.times, text: plan.text, wpm: f.result.wpm }); }
  if (app.s.totals.rounds % 8 === 0) void import('./net.ts').then((m) => m.study());
  results(plan, f, o);
}

function results(plan: Plan, f: Finish, o: Outcome) {
  const { s } = app, r = f.result, el = $('#screen'), l = plan.lesson, boss = l.mode === 'boss', story = pack.story[l.world], lv = levelOf(s.xp);
  const title = boss ? (o.won ? `${plan.title} is your friend now` : `${plan.title} is still grumbling`) : plan.kind === 'trial' ? `Rank: ${rankOf(r.wpm)}` : o.stars === 3 ? 'Bright as noon' : o.stars === 2 ? 'Well lit' : o.stars === 1 ? 'A light is on' : 'The lamp flickered';
  const idx = Number(l.id.split('-')[1]) - 1; const tale = plan.kind === 'lesson' && o.firstClear ? (boss ? `${story.bossDefeat} ${story.outro}` : story.lit[idx % story.lit.length]) : '';
  const line = coachLine(pack, o.coach, Math.random); app.sound.fanfare(o.stars); paint(l.world);
  const need = o.stars < 3 ? (r.accuracy < 0.96 ? `Three stars needs 96% accuracy at ${Math.round(plan.target)} wpm.` : `Three stars needs ${Math.round(plan.target)} wpm.`) : '';
  el.innerHTML = `<section class="after"><div class="who">${boss ? bossSvg(l.world, o.won, 240) : pipSvg(o.stars >= 2 ? 'happy' : o.stars ? 'calm' : 'worried', look().pip, 170)}<blockquote id="coach" aria-live="polite">${esc(line)}</blockquote></div>
    <div class="score">${starsHtml(o.stars)}<h1>${esc(title)}</h1>${tale ? `<p class="tale">${esc(tale)}</p>` : ''}
    <div class="figures"><p><b>${Math.round(r.wpm)}</b>wpm${o.beat ? ', aim beaten' : ''}</p><p><b>${Math.round(r.accuracy * 100)}%</b>accurate</p><p><b>${r.bestCombo}</b>longest chain</p></div>
    ${r.accuracy < ACC_GOAL ? '<p class="quiet">Speed counts fully from 95% accuracy. Slow down a touch and it comes back faster.</p>' : need ? `<p class="quiet">${need}</p>` : ''}
    <ul class="xp">${o.lines.map((x) => `<li><span>${esc(x.label)}</span><b>+${x.xp} XP</b></li>`).join('')}${o.embers ? `<li><span>Embers</span><b>+${o.embers}</b></li>` : ''}</ul>
    <div class="meter" role="img" aria-label="Level ${lv.level}, ${lv.into} of ${lv.need} XP"><i style="width:${(lv.into / lv.need) * 100}%"></i></div><p class="quiet">Level ${lv.level}${o.levelUp ? ', just reached' : ''}. Your usual speed is now ${s.form.wpm.toFixed(1)} wpm.</p>
    ${o.repaired.length ? `<p class="roads">Lit: ${o.repaired.slice(0, 10).map((x) => `<kbd>${esc(x.toUpperCase())}</kbd>`).join('')}</p>` : ''}
    <div class="row"><button class="cta" data-do="next">${s.chest ? 'Open your chest' : plan.kind === 'lesson' && o.stars ? 'Next' : 'Continue'} <kbd>Enter</kbd></button><button class="ghostbtn" data-do="again">Again <kbd>R</kbd></button>${plan.kind !== 'lesson' && plan.kind !== 'custom' || l.mode === 'race' ? '<button class="ghostbtn" data-do="share">Challenge a friend</button>' : ''}<button class="ghostbtn" data-do="map">Map</button></div></div></section>`;
  if (o.grew) toast(`${s.streak.count}-day streak`, icons.flame); if (o.goalHit) toast('Daily goal reached. A chest is yours.', icons.chest);
  o.quests.forEach((k) => { const q = s.quests.find((x) => x.kind === k); if (q) toast(`Quest done: ${questText(q)}`, icons.ember); }); o.badges.slice(0, 3).forEach((b) => toast(`New badge: ${BADGES.find((x) => x.id === b)!.name}`, icons.star));
  if (o.pledgeWon) toast(`Pledge kept. ${o.pledgeWon} embers.`, icons.ember); if (o.trialBest) toast('Your best trial yet', icons.star);
  const speak = (t: string) => { if (s.settings.voice && 'speechSynthesis' in window) { speechSynthesis.cancel(); speechSynthesis.speak(new SpeechSynthesisUtterance(t)); } };
  if (companion.ready) { const fx = facts(o.coach), at = $('#coach'); void companion.coach(fx).then((t) => { const ok = honest(t, fx); if (ok && at.isConnected) at.textContent = t; if (at.isConnected) speak(ok ? t : line); }).catch(() => speak(line)); } else speak(line);
  const next = () => { off(); if (s.chest) go('burrow'); else if (plan.kind === 'lesson' && o.stars) void startLesson(); else go('map'); };
  const again = () => { off(); if (plan.kind === 'lesson') void startLesson(l.id, plan.lane); else introduce({ ...plan, ...(plan.ghost ? {} : aim(s, plan.lane)) }); };
  const share = async () => { const n = f.times.length, text = plan.text.slice(0, n).trimEnd(); if (text.length < 10) return; const url = `${location.origin}${location.pathname}#race=${packChallenge(text, f.times.slice(0, text.length))}`; const msg = `${plan.title}: ${Math.round(r.wpm)} wpm, ${Math.round(r.accuracy * 100)}% on TypeStrike. Race my light: ${url}`; try { await navigator.clipboard.writeText(msg); toast('Challenge copied. Paste it to a friend.'); } catch { prompt('Copy this challenge', msg); } };
  actions(el, { next, again, share, map: () => { off(); go('map'); } });
  // A short wait stops leftover typing from skipping the results.
  off(); const at = performance.now(), later = (fn: () => void) => () => { if (performance.now() - at > 500) fn(); }; off = keyChoice({ Enter: later(next), r: later(again), Escape: later(() => { off(); go('map'); }) });
}

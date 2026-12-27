// Choosing who is playing, and how everyone is doing.
import { app, choose, switchTo } from '../app.ts';
import { addPlayer, cleanName, nameProblem, players, summaries } from '../core/players.ts';
import { $, actions, esc } from './dom.ts';

export const logo = '<a class="drlee" href="https://drlee.ai" target="_blank" rel="noopener" title="DrLee.ai"><img src="/drlee-logo.png" alt="DrLee.ai" width="188" height="62"/></a>';
export const nameField = (label: string) => `<label class="name" for="who">${label}<input id="who" maxlength="20" autocomplete="off" autocapitalize="words" spellcheck="false" placeholder="First name or nickname"/></label><p class="warn" id="whobad" role="alert"></p>`;
/** Saves the typed name as a player. Returns null, and says why, if it can't be used. */
export async function takeName() {
  const f = $<HTMLInputElement>('#who'), name = cleanName(f.value), bad = nameProblem(name, await players()); $('#whobad').textContent = bad; if (bad) { f.focus(); return null; }
  return addPlayer(name, Date.now());
}
const ago = (at: number) => { if (!at) return 'Not yet'; const d = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 86_400_000); return d <= 0 ? 'Today' : d === 1 ? 'Yesterday' : `${d} days ago`; };

export async function whoScreen(back?: () => void) {
  const all = await summaries(), el = $('#screen'); $('#bar').hidden = true;
  el.innerHTML = `<section class="page who-page"><h1>Who is playing?</h1><div class="friends">${all.map((p) => `<button data-do="pick" data-arg="${esc(p.id)}" ${p.id === app.player?.id ? 'aria-current="true"' : ''}><b>${esc(p.name)}</b><span>${p.wpm ? `${Math.round(p.wpm)} wpm` : 'Just starting'}</span></button>`).join('')}</div>
    <form id="add" class="row">${nameField('Someone new?')}<button class="ghostbtn">Add player</button></form>
    ${all.length ? `<details><summary>For grown-ups: how everyone is doing</summary><div class="scroll"><table><thead><tr><th>Player</th><th>Usual speed</th><th>Best</th><th>Accuracy, last 10</th><th>Practice</th><th>Lessons</th><th>Streak</th><th>Last played</th></tr></thead><tbody>${all.map((p) => `<tr><td><b>${esc(p.name)}</b></td>${p.rounds ? `<td>${Math.round(p.wpm)} wpm</td><td>${p.best ? `${Math.round(p.best)} wpm` : 'Not yet'}</td><td>${Math.round(p.accuracy * 100)}%</td><td>${Math.max(1, Math.round(p.minutes))} min</td><td>${p.lessons}</td><td>${p.streak} ${p.streak === 1 ? 'day' : 'days'}</td>` : '<td colspan="6">No rounds yet</td>'}<td>${ago(p.last)}</td></tr>`).join('')}</tbody></table></div><p class="quiet">Names and progress stay in this browser, on this computer.</p></details>` : ''}
    <div class="row foot">${back ? '<button class="ghostbtn" data-do="back">Back</button>' : ''}${logo}</div></section>`;
  actions(el, { pick: (id) => { if (back && id === app.player?.id) back(); else switchTo(id); }, back: () => back?.() });
  $<HTMLFormElement>('#add').onsubmit = async (e) => { e.preventDefault(); const p = await takeName(); if (p) switchTo(p.id); };
}
/** For progress made before players had names. */
export function askName(then: () => void) {
  const el = $('#screen'); $('#bar').hidden = true;
  el.innerHTML = `<section class="page narrow who-page"><h1>Whose progress is this?</h1><p>TypeStrike can now keep a separate path for each person. Name the one who has been playing here, and nothing is lost.</p><form id="add">${nameField('Name')}<button class="cta">Save</button></form><div class="foot">${logo}</div></section>`;
  $('#who').focus(); $<HTMLFormElement>('#add').onsubmit = async (e) => { e.preventDefault(); const p = await takeName(); if (p) { choose(p); then(); } };
}

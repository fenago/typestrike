// One round of play: keyboard in, pictures and sound out. All rules live in core/.
import type { Plan } from '../core/game.ts';
import { pace } from '../core/director.ts';
import { MASTERED, light, type Stroke } from '../core/skill.ts';
import type { Save } from '../core/store.ts';
import type { Pack } from '../core/text.ts';
import { newRound, press, release, result, type Result } from '../core/typing.ts';
import { physical } from '../core/curriculum.ts';
import type { Sound } from '../scene/audio.ts';
import type { Stage } from '../scene/stage.ts';
import { $, $$, esc } from './dom.ts';
import { keyboardHtml, pointAt } from './hands.ts';

export interface Finish { result: Result; strokes: Stroke[]; won: boolean; quit: boolean; times: number[] }
const REAR = 26;
/** Said in turn while playing. The game can't see hands or eyes, so it reminds often instead. */
const HABITS = ['Eyes up here. Your fingers know the way.', 'Pointer fingers back to F and J.', 'Don\'t look down. The keys are drawn below.', 'Feel for the bumps on F and J.'];
let habit = 0;

export function playRound(root: HTMLElement, stage: Stage, sound: Sound, s: Save, pack: Pack, p: Plan): Promise<Finish> {
  const mode = p.lesson.mode, boss = mode === 'boss', strike = mode === 'strike', chase = boss || strike || mode === 'path', { text } = p;
  const r = newRound(text), words = [...text.matchAll(/\S+/g)].map((m) => ({ start: m.index, end: m.index + m[0].length }));
  const hpMax = Math.max(3, Math.ceil(words.length * 0.72)); let hp = hpMax, phase = 0, tauntAt = 0;
  const story = pack.story[p.lesson.world];
  let dim = strike ? -26 : -12, speed = p.target, elapsed = 0, wi = 0, clean = true, over = false, paused = false, idle = 0, hold = 0, pausedAt = 0, raf = 0;
  const times: number[] = []; const calm = document.documentElement.classList.contains('calm'); // the setting, or the system's reduced motion

  root.innerHTML = `<section class="play ${mode}${calm ? ' calm' : ''}">
    <div class="hud"><button class="ghostbtn" data-q="pause" aria-label="Pause">Esc</button>
      <div class="track" role="progressbar" aria-label="Round progress" aria-valuemin="0" aria-valuemax="100"><i id="prog"></i></div>
      <div class="nums"><span><b id="wpm">0</b> wpm</span><span class="aim">aim ${Math.round(p.target)}</span><span><b id="acc">100</b>%</span><span class="chain" id="chain"></span></div></div>
    ${boss ? `<div class="bosshud"><strong>${esc(p.title)}</strong><div class="hp"><i id="hp"></i></div><p id="taunt">${esc(story?.bossIntro ?? '')}</p></div>` : ''}
    <div class="lower"><p class="hint" id="hint">${boss ? 'Every word typed without a miss sends a spark of light at the boss.' : strike ? 'Type the bright word before it lands.' : mode === 'race' ? (p.ghost ? 'Race the ghost.' : 'Race a ghost running at your aim.') : mode === 'rhythm' ? 'Let the pulse carry you. Even beats fast.' : 'Stay ahead of the dark.'} Type the first letter to begin.</p>
      <div class="line" aria-label="Text to type: ${esc(text)}"><div class="glide" id="glide">${text.split(/(?<= )/).map((w) => `<span>${[...w].map((c) => `<i>${c === ' ' ? '&nbsp;' : esc(c)}</i>`).join('')}</span>`).join('')}</div></div>
      ${s.settings.hands ? keyboardHtml(/[0-9\-=+!@#$%^&*()_]/.test(text)) : ''}</div>
    <div class="homecheck" id="home" hidden><div><h2>Hands home, eyes up</h2><p>Feel for the two bumps. Rest your pointer fingers on them and look here, not at your hands.</p><p class="caps"><b data-h="f">F</b><b data-h="j">J</b></p><p><b>Hold both keys down to go.</b></p><p class="quiet">Esc to leave</p></div></div>
    <div class="paused" id="paused" hidden><div><h2>Paused</h2><p>The dark waits politely.</p><button class="cta" data-q="resume">Keep going</button><button class="ghostbtn" data-q="quit">Leave round</button></div></div></section>`;
  const glide = $('#glide', root), chars = [...glide.querySelectorAll<HTMLElement>('i')]; const kbd = $('.kbd', root)?.parentElement;
  const guide = () => { if (!kbd) return; const ch = text[r.pos]; if (ch === undefined) return; const known = light(s.skill.keys[physical(ch).key], s.skill.baseMs, Date.now()) >= MASTERED; pointAt(kbd, known && !r.missed ? undefined : ch); };
  const draw = () => {
    chars[r.pos - 1]?.classList.add('ok'); chars[r.pos - 1]?.classList.remove('on', 'bad'); const el = chars[r.pos];
    if (el) { el.classList.add('on'); el.classList.toggle('bad', r.missed); }
    if (!calm) glide.style.transform = `translateX(-${r.pos}ch)`; else if (el) { const box = glide.parentElement!; box.scrollTop += el.getBoundingClientRect().top - box.getBoundingClientRect().top - box.clientHeight / 3; }
    $('#prog', root).style.width = `${(r.pos / text.length) * 100}%`; guide();
  };
  const nums = () => { const q = result(r); $('#wpm', root).textContent = r.pos > 4 ? String(Math.round(q.wpm)) : '0'; $('#acc', root).textContent = String(Math.round(q.accuracy * 100)); const c = $('#chain', root); c.textContent = r.combo >= 10 ? `${r.combo} chain` : ''; c.classList.toggle('hot', r.combo >= 40); };
  chars[0]?.classList.add('on'); guide(); sound.start(p.lesson.world, p.target); if (boss) $('#hp', root).style.width = '100%';

  return new Promise<Finish>((done) => {
    const stop = (won: boolean, quit = false) => {
      if (over) return; over = true; cancelAnimationFrame(raf); sound.stop();
      removeEventListener('keydown', down); removeEventListener('keyup', up); removeEventListener('blur', pause);
      const finish = () => done({ result: result(r), strokes: r.strokes, won, quit, times });
      if (quit) finish(); else { if (boss && won) void stage.befriend(); setTimeout(finish, boss && won ? 1700 : 650); }
    };
    const pause = () => { homing.clear(); if (over || !r.startedAt) return; if (paused) { if (gate) { showHome(false); $('#paused', root).hidden = false; } return; } paused = true; pausedAt = Date.now(); r.held.clear(); $('#paused', root).hidden = false; $('[data-q=resume]', root).focus(); };
    // Hands check: the round opens only while F and J are held down together.
    const homing = new Set<string>(); let gate = false;
    const showHome = (on: boolean) => { gate = on; homing.clear(); $$('[data-h]', root).forEach((b) => b.classList.remove('on')); $('#home', root).hidden = !on; };
    const homeKey = (e: KeyboardEvent, on: boolean) => { const k = e.key.toLowerCase(); if (k !== 'f' && k !== 'j') return; if (on) homing.add(k); else homing.delete(k); $(`[data-h=${k}]`, root).classList.toggle('on', on); if (homing.size === 2) { showHome(false); sound.word(); resume(true); } };
    const remind = (t: string) => { $('#hint', root).textContent = t; hintAt = elapsed; kbd?.classList.add('rest'); };
    let hintAt = -1, reminded = 0;
    const resume = (home = !s.settings.home) => { if (!paused) return; if (!home) { $('#paused', root).hidden = true; (document.activeElement as HTMLElement | null)?.blur(); showHome(true); return; } paused = false; hold += Date.now() - pausedAt; idle = 0; $('#paused', root).hidden = true; (document.activeElement as HTMLElement | null)?.blur(); };
    root.onclick = (e) => { const q = (e.target as HTMLElement).closest<HTMLElement>('[data-q]')?.dataset.q; if (q === 'pause') { if (r.startedAt) pause(); else stop(false, true); } if (q === 'resume') resume(); if (q === 'quit') stop(false, true); };

    const wordDone = () => {
      const w = words[wi++]; if (!w) return; stage.word(w.start, clean); sound.word();
      if (boss && clean) { hp -= r.combo >= 25 ? 2 : 1; $('#hp', root).style.width = `${Math.max(0, hp / hpMax) * 100}%`; sound.hit(); const ph = hp / hpMax < 0.34 ? 2 : hp / hpMax < 0.67 ? 1 : 0; if (ph > phase) { phase = ph; speed *= 1.06; tauntAt = 0; } }
      if (boss && elapsed > tauntAt && story) { tauntAt = elapsed + 7000; $('#taunt', root).textContent = story.taunts[Math.floor(Math.random() * story.taunts.length)]; }
      clean = true;
      const near = r.strokes.slice(-25), ms = near.reduce((t, k) => t + k.ms, 0), good = near.filter((k) => k.ok).length;
      if (near.length > 12 && !p.ghost) speed = pace(speed, p.target, (good / 5) / (ms / 60_000), good / near.length);
      if (boss && hp <= 0) stop(true);
      if (elapsed - reminded > 11_000) { reminded = elapsed; remind(HABITS[habit++ % HABITS.length]); }
    };
    const down = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); if (gate && paused) pause(); else if (paused) resume(); else if (r.startedAt) pause(); else stop(false, true); return; }
      if (gate) { if (!e.repeat && !e.ctrlKey && !e.metaKey) { if (/^[fj]$/i.test(e.key)) e.preventDefault(); sound.wake(); homeKey(e, true); } return; }
      if (paused || over || e.ctrlKey || e.metaKey || (e.altKey && e.key.length !== 1) || e.isComposing) return;
      if (e.key.length !== 1) { if (e.key === 'Backspace') { e.preventDefault(); $('#hint', root).textContent = 'No need to erase. Press the right key and carry on.'; } return; }
      e.preventDefault(); if (e.repeat) return; sound.wake();
      const first = !r.startedAt, was = r.pos, hit = press(r, e.key, e.code, Date.now() - hold); if (hit === 'ignored') return; idle = 0;
      if (first) { elapsed = 0; $('#hint', root).textContent = ''; if (hit === 'miss') { r.startedAt = 0; $('#hint', root).textContent = `Start with "${text[0]}".`; } }
      if (hit === 'miss') { clean = false; stage.key(false); sound.miss(); if (e.getModifierState('CapsLock')) $('#hint', root).textContent = 'Caps Lock is on.'; else if (!first && wi > 0 && r.strokes.slice(-6).filter((k) => !k.ok).length >= 2) remind('Fingers slipped? Pointer fingers to F and J, eyes up here.'); }
      else { times[was] = first ? 0 : r.lastAt - r.startedAt; stage.key(true); sound.key(r.pos, r.combo); if (hit === 'word') wordDone(); }
      if (kbd) { const k = kbd.querySelector(`[data-k="${CSS.escape(physical(e.key).key)}"]`); k?.classList.add(hit === 'miss' ? 'wrong' : 'hit'); setTimeout(() => k?.classList.remove('hit', 'wrong'), 130); }
      draw(); nums(); sound.setHeat(Math.min(1, r.combo / 50));
      if (hit === 'done' && !over) { wordDone(); stop(!boss || hp <= 0); }
    };
    const up = (e: KeyboardEvent) => { if (gate) homeKey(e, false); release(r, e.code); };
    addEventListener('keydown', down); addEventListener('keyup', up); addEventListener('blur', pause);

    const tick = () => {
      if (over) return; raf = requestAnimationFrame(tick); if (paused) return; const at = r.startedAt ? Date.now() - hold - r.startedAt : 0, dt = Math.max(0, at - elapsed);
      const cps = (speed * 5) / 60;
      if (r.startedAt) {
        elapsed = at; idle += dt; if (idle > 2200 && !kbd?.classList.contains('rest')) remind('Stuck? Pointer fingers on F and J, then look at the keys drawn here.'); if (hintAt >= 0 && elapsed - hintAt > 3500 && idle < 1000) { hintAt = -1; $('#hint', root).textContent = ''; kbd?.classList.remove('rest'); } if (idle > 8000) { pause(); return; }
        if (chase) {
          dim = Math.max(dim + (cps * dt) / 1000, r.pos - REAR); const edge = strike ? (words[wi]?.end ?? Infinity) : r.pos;
          if (dim >= edge) { dim -= strike ? 18 : 12; stage.caught(); sound.caught(); clean = false; r.combo = 0; nums(); $('#hint', root).textContent = strike ? 'It landed. Finish the word and take the next one.' : 'The dark brushed you. Keep your rhythm, it will fall back.'; }
        }
        if (p.seconds && elapsed >= p.seconds * 1000) { r.missed = false; stop(true); return; }
      }
      let ghost = 0; if (mode === 'race' && r.startedAt) { if (p.ghost) { while (ghost < p.ghost.length && p.ghost[ghost] <= elapsed) ghost++; } else ghost = Math.min(text.length, (elapsed / 1000) * (p.target * 5) / 60); }
      const beatMs = (() => { let b = 1000 / cps; while (b < 380) b *= 2; return b; })();
      stage.update({ pos: r.pos, dim: chase ? dim : r.pos - 400, ghost, heat: Math.min(1, r.combo / 50), beat: elapsed / beatMs });
    };
    if (s.settings.home) showHome(true); raf = requestAnimationFrame(tick);
  });
}

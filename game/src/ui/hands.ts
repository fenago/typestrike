// Keyboard strip under the text: shows the next key, its finger, and Shift.
import { FINGER_NAMES, KEYS, physical, type Finger } from '../core/curriculum.ts';
import { esc } from './dom.ts';
const ROWS = ['1234567890-=', 'qwertyuiop', "asdfghjkl;'", 'zxcvbnm,./'];
export const fingerTone = (f: Finger) => ({ P: 'f1', R: 'f2', M: 'f3', I: 'f4' })[f[1]]!;
export function keyboardHtml(numbers: boolean) {
  return `<div class="kbd" aria-hidden="true">${ROWS.slice(numbers ? 0 : 1).map((r, i) => `<div class="krow r${i + (numbers ? 0 : 1)}">${i + (numbers ? 0 : 1) === 3 ? '<b class="key wide" data-k="shiftL">shift</b>' : ''}${[...r].map((k) => `<b class="key ${fingerTone(KEYS[k].finger)}${'fj'.includes(k) ? ' bump' : ''}" data-k="${esc(k)}">${esc(k)}</b>`).join('')}${i + (numbers ? 0 : 1) === 3 ? '<b class="key wide" data-k="shiftR">shift</b>' : ''}</div>`).join('')}<div class="krow"><b class="key space" data-k=" ">space</b></div></div><p class="finger" id="finger"></p>`;
}
export function pointAt(root: HTMLElement, ch: string | undefined) {
  root.querySelectorAll('.next').forEach((e) => e.classList.remove('next')); const el = root.querySelector('#finger'); if (!ch) { if (el) el.textContent = 'Pointer fingers rest on F and J'; return; } const { key, shift } = physical(ch);
  root.querySelector(`[data-k="${CSS.escape(key)}"]`)?.classList.add('next'); const f = KEYS[key]?.finger; if (shift && f) root.querySelector(`[data-k="${f[0] === 'L' ? 'shiftR' : 'shiftL'}"]`)?.classList.add('next');
  if (el) el.textContent = key === ' ' ? 'either thumb' : f ? `${FINGER_NAMES[f]}${shift ? ', holding Shift with the other hand' : ''}` : '';
}

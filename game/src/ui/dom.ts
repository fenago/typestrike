export const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
export const $ = <T extends HTMLElement = HTMLElement>(q: string, root: ParentNode = document) => root.querySelector<T>(q)!;
export const $$ = <T extends HTMLElement = HTMLElement>(q: string, root: ParentNode = document) => [...root.querySelectorAll<T>(q)];
/** One listener per container: elements carry data-do="name" and optional data-arg. */
export function actions(root: HTMLElement, map: Record<string, (arg: string, el: HTMLElement) => unknown>) {
  root.onclick = (e) => { const el = (e.target as HTMLElement).closest<HTMLElement>('[data-do]'); if (el && root.contains(el) && !el.hasAttribute('disabled')) void map[el.dataset.do!]?.(el.dataset.arg ?? '', el); };
}
const waiting: HTMLElement[] = []; let showing = 0;
/** Two at a time, so a good round doesn't bury its own score. */
function nextToast() {
  if (showing >= 2) return; const t = waiting.shift(); if (!t) return; showing++; $('#toasts').append(t);
  const ms = waiting.length ? 1500 : 3000; setTimeout(() => t.classList.add('out'), ms); setTimeout(() => { t.remove(); showing--; nextToast(); }, ms + 400);
}
export function toast(text: string, icon = '') { const t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); t.innerHTML = `${icon}<span>${esc(text)}</span>`; waiting.push(t); nextToast(); }
const I = (d: string) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
export const icons = {
  flame: I('<path d="M12 2c1 5 6 6 6 12a6 6 0 0 1-12 0c0-3 2-4 2-7 2 1 3 2 3 4 1-2 1.500-5 1-9z" fill="currentColor"/>'),
  ember: I('<path d="M12 3l7 9-7 9-7-9z" fill="currentColor"/>'),
  star: I('<path d="M12 2.500l2.900 6.200 6.700.800-5 4.600 1.400 6.700-6-3.400-6 3.400 1.400-6.700-5-4.600 6.700-.800z" fill="currentColor"/>'),
  lock: I('<path d="M7 11V8a5 5 0 0 1 10 0v3h1v9H6v-9zm2 0h6V8a3 3 0 0 0-6 0z" fill="currentColor"/>'),
  gear: I('<path d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm0-5l1.200 2.600 2.800-.700 1 2.800 2.800 1-.700 2.800L21.500 12l-2.400 1.200.7 2.800-2.800 1-1 2.800-2.800-.700L12 21.500l-1.200-2.400-2.800.700-1-2.800-2.800-1 .7-2.800L2.500 12l2.400-1.200-.7-2.800 2.800-1 1-2.800 2.800.700z" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linejoin="round"/>'),
  chest: I('<path d="M4 10a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v9H4z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M4 11h16M12 9v5" stroke="currentColor" stroke-width="2"/>'),
  frost: I('<path d="M12 2v20M3.500 7l17 10M20.500 7l-17 10" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'),
};

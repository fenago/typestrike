// Development only: a scripted typist for play-testing from the console. Not part of production builds.
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const send = (type: string, key: string, code: string) => document.body.dispatchEvent(new KeyboardEvent(type, { key, code, bubbles: true, cancelable: true }));
const hit = (k: string) => send('keydown', k, k);
async function typist(wpm: number, missEvery = 0, stopAt = Infinity) {
  if (document.querySelector('#home:not([hidden])')) { hit('f'); hit('j'); send('keyup', 'f', 'f'); send('keyup', 'j', 'j'); }
  let n = 0, due = performance.now(); const t0 = due;
  for (;;) {
    const on = document.querySelector('.glide .on'); if (!on || n >= stopAt || !document.querySelector('.play')) break;
    const c = on.textContent === '\u00a0' ? ' ' : on.textContent!; n++;
    if (missEvery && n % missEvery === 0) { const x = c === 'z' ? 'x' : 'z'; send('keydown', x, 'M'); send('keyup', x, 'M'); }
    send('keydown', c, `K${c}`); send('keyup', c, `K${c}`); due += (12000 / wpm) * (0.85 + Math.random() * 0.3); await wait(Math.max(0, due - performance.now()));
  }
  return { n, secs: (performance.now() - t0) / 1000 };
}
async function quit() { if (document.querySelector('.play')) { hit('Escape'); await wait(150); document.querySelector<HTMLElement>('[data-q=quit]')?.click(); await wait(300); } }
async function openLesson(id: string, go: (v: string) => void) {
  await quit(); go('map'); document.querySelector<HTMLElement>(`[data-do=world][data-arg="${id[0]}"]`)!.click(); await wait(100);
  document.querySelector<HTMLElement>(`[data-do=lesson][data-arg="${id}"]`)!.click(); await wait(400); hit('Enter'); await wait(900);
}
Object.assign(window, { typist, hit, zz: wait, quit, openLesson });
export {};

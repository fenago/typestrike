// Speed over time: every round as a quiet dot, the 8-round average as the line people should read.
import type { RoundLog } from '../core/store.ts';
import { esc } from './dom.ts';
export function wpmChart(host: HTMLElement, all: RoundLog[]) {
  const rows = all.filter((r) => r.result.chars >= 40 && r.result.accuracy >= 0.8).slice(-150);
  if (rows.length < 3) { host.innerHTML = '<p class="quiet">Play three rounds and your speed line starts here.</p>'; return; }
  const avg = rows.map((_, i) => { const w = rows.slice(Math.max(0, i - 7), i + 1); return w.reduce((t, r) => t + r.result.wpm, 0) / w.length; });
  const W = 720, H = 240, L = 34, R = 58, T = 14, B = 26, top = Math.ceil(Math.max(...rows.map((r) => r.result.wpm)) / 10) * 10, x = (i: number) => L + (i / (rows.length - 1)) * (W - L - R), y = (v: number) => H - B - (v / top) * (H - T - B);
  const step = top > 60 ? 20 : 10, ticks = Array.from({ length: Math.floor(top / step) + 1 }, (_, i) => i * step), date = (t: number) => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  host.innerHTML = `<div class="chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Average speed went from ${Math.round(avg[0])} to ${Math.round(avg.at(-1)!)} words per minute over ${rows.length} rounds">
    ${ticks.map((v) => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="grid"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join('')}
    ${rows.map((r, i) => `<circle cx="${x(i)}" cy="${y(r.result.wpm)}" r="2.5" class="dot"/>`).join('')}
    <polyline points="${avg.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')}" class="avg"/><circle cx="${x(rows.length - 1)}" cy="${y(avg.at(-1)!)}" r="5" class="end"/><text x="${W - R + 11}" y="${y(avg.at(-1)!) + 5}" class="now">${Math.round(avg.at(-1)!)}</text>
    <text x="${L}" y="${H - 6}">${date(rows[0].at)}</text><text x="${W - R}" y="${H - 6}" text-anchor="end">${date(rows.at(-1)!.at)}</text><line class="cross" y1="${T}" y2="${H - B}" visibility="hidden"/></svg><div class="tip" hidden></div></div>
    <p class="quiet">Words per minute. The line is your average over 8 rounds, the dots are single rounds.</p>
    <details><summary>Show as a table</summary><table><thead><tr><th>Date</th><th>WPM</th><th>Accuracy</th></tr></thead><tbody>${rows.slice(-30).reverse().map((r) => `<tr><td>${esc(date(r.at))}</td><td>${Math.round(r.result.wpm)}</td><td>${Math.round(r.result.accuracy * 100)}%</td></tr>`).join('')}</tbody></table></details>`;
  const svg = host.querySelector('svg')!, tip = host.querySelector<HTMLElement>('.tip')!, cross = host.querySelector('.cross')!;
  svg.onpointermove = (e) => { const b = svg.getBoundingClientRect(), i = Math.max(0, Math.min(rows.length - 1, Math.round((((e.clientX - b.left) / b.width) * W - L) / (W - L - R) * (rows.length - 1)))); cross.setAttribute('visibility', 'visible'); cross.setAttribute('x1', String(x(i))); cross.setAttribute('x2', String(x(i))); tip.hidden = false; tip.innerHTML = `<b>${Math.round(rows[i].result.wpm)} wpm</b> this round<br>${Math.round(avg[i])} average, ${Math.round(rows[i].result.accuracy * 100)}% accurate`; tip.style.left = `${Math.min(80, (x(i) / W) * 100)}%`; };
  svg.onpointerleave = () => { tip.hidden = true; cross.setAttribute('visibility', 'hidden'); };
}

// The keyboard as a country. Cities are keys, roads are key pairs, light is skill.
import { KEYS, lettersAt } from '../core/curriculum.ts';
import { hash, seeded } from '../core/rng.ts';
import { light, MASTERED, type Skill } from '../core/skill.ts';
import { PALETTES } from '../scene/art.ts';

const CITY = [...'qwertyuiopasdfghjklzxcvbnm'];
export class KeyMap {
  private g: CanvasRenderingContext2D; private raf = 0; private hover = ''; private spot = new Map<string, [number, number]>(); private last = 0;
  private data!: { skill: Skill; known: string; world: number; now: number };
  onPick: (key: string) => void = () => {};
  private c: HTMLCanvasElement;
  constructor(c: HTMLCanvasElement) {
    this.c = c;
    this.g = c.getContext('2d')!;
    const near = (e: PointerEvent) => { const r = c.getBoundingClientRect(); let best = '', d = 40; for (const [k, [x, y]] of this.spot) { const q = Math.hypot(x - e.clientX + r.left, y - e.clientY + r.top); if (q < d) { d = q; best = k; } } return best; };
    c.addEventListener('pointermove', (e) => { const k = near(e); if (k !== this.hover) { this.hover = k; c.style.cursor = k ? 'pointer' : ''; this.draw(performance.now()); } });
    c.addEventListener('click', (e) => { const k = near(e as PointerEvent); if (k) this.onPick(k); });
  }
  set(skill: Skill, upTo: string, world: number, now: number) { this.data = { skill, known: lettersAt(upTo), world, now }; }
  start() { cancelAnimationFrame(this.raf); const still = matchMedia('(prefers-reduced-motion: reduce)').matches; const loop = (t: number) => { if (t - this.last > 66) { this.draw(t); this.last = t; } if (!still) this.raf = requestAnimationFrame(loop); }; this.raf = requestAnimationFrame(loop); }
  stop() { cancelAnimationFrame(this.raf); }

  private draw(t: number) {
    const { c, g } = this; if (!this.data) return; const { skill, known, world, now } = this.data; const p = PALETTES[world], dpr = Math.min(2, devicePixelRatio), w = c.clientWidth, h = c.clientHeight; if (!w || !h) return;
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); } g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    const u = Math.min(w / 11.6, (h - 105) / 3.45); const ox = (w - u * 9.6) / 2 - u * 0.2, oy = 52 + (h - 105 - u * 2.32) / 2 + u * 0.12 - u * 1.16; this.spot.clear();
    for (const k of CITY) { const i = KEYS[k], r = seeded(hash(k)); this.spot.set(k, [ox + (i.x + (r() - 0.5) * 0.16) * u, oy + (i.y + (r() - 0.5) * 0.2) * u * 1.16]); }
    const lit = (id: string) => light(id.length === 1 ? skill.keys[id] : skill.roads[id], skill.baseMs, now);
    // Land
    g.fillStyle = p.hills[1]; g.beginPath(); const r = seeded(4); const cx = w / 2, cy = oy + u * 2.24; for (let i = 0; i <= 60; i++) { const a = (i / 60) * Math.PI * 2, k = 1 + (i % 60 ? (r() - 0.5) * 0.07 : 0); const x = cx + Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.6 * u * 5.55 * k, y = cy + Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.7 * u * 1.95 * k; if (i) g.lineTo(x, y); else g.moveTo(x, y); } g.closePath(); g.fill(); g.strokeStyle = p.soft; g.globalAlpha = 0.22; g.lineWidth = 2; g.stroke(); g.globalAlpha = 1;
    // Roads
    g.lineCap = 'round';
    for (const id of Object.keys(skill.roads)) { const a = this.spot.get(id[0]), b = this.spot.get(id[1]); if (!a || !b || id[0] === id[1]) continue; const l = lit(id); const focus = this.hover && id.includes(this.hover); if (l < 0.06 && !focus) continue; const mx = (a[0] + b[0]) / 2 + (b[1] - a[1]) * 0.16, my = (a[1] + b[1]) / 2 - (b[0] - a[0]) * 0.16;
      g.globalAlpha = this.hover && !focus ? 0.06 : 0.12 + l * 0.72; g.strokeStyle = l > 0.35 ? p.lamp : p.soft; g.lineWidth = 0.8 + l * 2.6; g.beginPath(); g.moveTo(...a); g.quadraticCurveTo(mx, my, ...b); g.stroke();
      if (l >= MASTERED && !this.hover) { const q = (t / 2600 + (hash(id) % 100) / 100) % 1, z = 1 - q; g.globalAlpha = 0.9; g.fillStyle = '#fffbe9'; g.beginPath(); g.arc(z * z * a[0] + 2 * z * q * mx + q * q * b[0], z * z * a[1] + 2 * z * q * my + q * q * b[1], 1.7, 0, 7); g.fill(); } }
    g.globalAlpha = 1;
    // Cities
    for (const k of CITY) { const [x, y] = this.spot.get(k)!; const l = lit(k), open = known.includes(k), rr = seeded(hash(k) + 1), s = u / 92 * (this.hover === k ? 1.15 : 1);
      if (l > 0.05) { const gr = g.createRadialGradient(x, y, 0, x, y, 62 * s); gr.addColorStop(0, p.lamp); gr.addColorStop(1, 'transparent'); g.globalAlpha = l * (0.4 + Math.sin(t / 900 + x) * 0.04); g.fillStyle = gr; g.fillRect(x - 64 * s, y - 64 * s, 128 * s, 128 * s); g.globalAlpha = 1; }
      const n = 3 + Math.floor(rr() * 2); for (let i = 0; i < n; i++) { const bw = (13 + rr() * 7) * s, bh = (17 + rr() * 25 + (i === 1 ? 12 : 0)) * s, bx = x + (i - (n - 1) / 2) * 16 * s - bw / 2, by = y + 9 * s; g.fillStyle = open ? '#2c2329' : p.hills[2]; g.globalAlpha = open ? 1 : 0.75; g.beginPath(); g.moveTo(bx, by); g.lineTo(bx, by - bh); g.lineTo(bx + bw / 2, by - bh - 9 * s); g.lineTo(bx + bw, by - bh); g.lineTo(bx + bw, by); g.fill(); g.globalAlpha = 1;
        for (let j = 0; j < 3; j++) { const on = rr() < l * 1.15; g.fillStyle = on ? p.lamp : 'rgba(255,255,255,.07)'; if (open) g.fillRect(bx + bw * 0.34, by - bh + (4 + j * 9) * s, bw * 0.32, 5 * s); } }
      const fs = 19 * s; g.fillStyle = open ? (l > 0.35 ? p.lamp : p.ink) : p.hills[2]; g.strokeStyle = '#2c2329'; g.lineWidth = 2 * s; g.beginPath(); g.roundRect(x - 14 * s, y + 9 * s, 28 * s, 25 * s, 6 * s); g.fill(); if (open) g.stroke();
      g.fillStyle = open ? '#241b20' : p.soft; g.font = `700 ${fs}px "Atkinson Hyperlegible Mono"`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(k.toUpperCase(), x, y + 22.500 * s); }
  }
}

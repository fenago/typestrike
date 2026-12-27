// The animated world behind the text. It only draws; the round tells it what happened.
import { Application, Assets, Container, FillGradient, Graphics, Sprite, Text, Texture } from 'pixi.js';
import type { Mode } from '../core/curriculum.ts';
import { seeded } from '../core/rng.ts';
import { PALETTES, bossSvg, pipSvg, svgUrl, type Mood, type Palette } from './art.ts';

const STEP = 34; // pixels per character along the road
interface Bit { s: Sprite; vx: number; vy: number; life: number; g: number }
interface Bolt { s: Sprite; t: number; from: [number, number]; to: () => [number, number]; done: () => void }
interface Lamp { at: number; end: number; glow: Sprite; head: Graphics; lit: number; clean: boolean; reached: boolean }
interface Faller { start: number; end: number; box: Container; typed: Text; rest: Text; word: string; x: number }

export interface Frame { pos: number; dim: number; ghost: number; heat: number; beat: number }

export class Stage {
  app = new Application();
  private pal: Palette = PALETTES[1]; private lampColor = '#ffc857';
  private root = new Container(); private back = new Container(); private road = new Container(); private front = new Container();
  private layers: { c: Container; k: number }[] = [];
  private pip = new Sprite(); private pipGlow = new Sprite(); private ghost = new Sprite(); private boss = new Sprite();
  private dark = new Graphics(); private ring = new Graphics();
  private moods = new Map<Mood, Texture>(); private soft!: Texture; private dot!: Texture;
  private lamps: Lamp[] = []; private fallers: Faller[] = []; private bits: Bit[] = []; private bolts: Bolt[] = [];
  private mode: Mode = 'path'; private f: Frame = { pos: 0, dim: -12, ghost: 0, heat: 0, beat: 0 };
  private x = 0; private t = 0; private hop = 0; private shake = 0; private bossHurt = 0; private moodUntil = 0; private groundY = 0;
  private text = ''; private world = 1; private ready = false; calm = false;

  async init(host: HTMLElement) {
    await this.app.init({ resizeTo: host, antialias: true, autoDensity: true, resolution: Math.min(2, devicePixelRatio), backgroundAlpha: 0, preference: 'webgl' });
    host.append(this.app.canvas); this.app.canvas.setAttribute('aria-hidden', 'true');
    this.soft = this.radial(128); this.dot = this.radial(16);
    this.app.stage.addChild(this.root); this.root.addChild(this.back, this.road, this.front);
    this.app.ticker.add((tk) => this.tick(Math.min(0.05, tk.deltaMS / 1000)));
    this.app.renderer.on('resize', () => { if (this.ready) this.build(); });
  }
  private radial(r: number): Texture {
    const c = document.createElement('canvas'); c.width = c.height = r * 2; const g = c.getContext('2d')!;
    const grad = g.createRadialGradient(r, r, 0, r, r, r); grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(0.3, 'rgba(255,255,255,.42)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad; g.fillRect(0, 0, r * 2, r * 2); return Texture.from(c);
  }
  private tex = (svg: string) => Assets.load<Texture>({ src: svgUrl(svg), parser: 'svg', data: { resolution: 2 } } as never);

  async show(world: number, mode: Mode, text: string, look: { pip: string; lamp?: string }) {
    this.world = world; this.mode = mode; this.text = text; this.pal = PALETTES[world]; this.lampColor = look.lamp ?? this.pal.lamp;
    const moods: Mood[] = ['calm', 'happy', 'worried', 'proud'];
    const [tx, bossTex] = await Promise.all([Promise.all(moods.map((m) => this.tex(pipSvg(m, look.pip)))), mode === 'boss' ? this.tex(bossSvg(world)) : null]);
    moods.forEach((m, i) => this.moods.set(m, tx[i])); if (bossTex) this.boss.texture = bossTex;
    this.f = { pos: 0, dim: -12, ghost: 0, heat: 0, beat: 0 }; this.x = 0; this.bossHurt = 0;
    this.ready = true; this.app.canvas.style.visibility = 'visible'; this.app.ticker.start(); this.build();
  }
  hide() { this.ready = false; this.app.canvas.style.visibility = 'hidden'; this.app.ticker.stop(); }

  private get w() { return this.app.screen.width; }
  private get h() { return this.app.screen.height; }

  private build() {
    for (const c of [this.back, this.road, this.front]) for (const k of c.removeChildren()) if (![this.pip, this.pipGlow, this.ghost, this.boss, this.dark, this.ring].includes(k as never)) k.destroy({ children: true });
    this.layers = []; this.lamps = []; this.fallers = []; this.bits = []; this.bolts = [];
    const { w, h, pal } = this; const rng = seeded(this.world * 97 + 5);
    this.groundY = h * (this.mode === 'strike' ? 0.735 : 0.52);
    const sky = new Graphics().rect(-40, -40, w + 80, h + 80).fill(new FillGradient({ type: 'linear', start: { x: 0, y: 0 }, end: { x: 0, y: 1 }, colorStops: pal.sky.map((color, i) => ({ offset: [0, 0.45, 0.8][i], color })) }));
    this.back.addChild(sky);
    const stars = new Graphics(); for (let i = 0; i < 90 * pal.star; i++) stars.circle(rng() * w, rng() * h * 0.45, 0.6 + rng() * 1.3).fill({ color: '#fff8e4', alpha: 0.25 + rng() * 0.6 }); this.back.addChild(stars);
    const moon = new Sprite(this.soft); moon.anchor.set(0.5); moon.position.set(w * 0.78, h * (this.world === 6 ? 0.4 : 0.16)); moon.scale.set(1.7); moon.tint = this.world === 6 ? '#fff0c9' : '#dfe9e2'; moon.alpha = 0.5;
    this.back.addChild(moon, new Graphics().circle(moon.x, moon.y, this.world === 6 ? 46 : 28).fill({ color: this.world === 6 ? '#fff6dd' : '#f3efdc', alpha: 0.95 }));
    // Ridges with rooftops, each layer closer and darker
    [0.16, 0.34, 0.6].forEach((k, i) => {
      const c = new Container(), g = new Graphics(), span = w + this.text.length * STEP * k + 300, base = this.groundY - [54, 26, 2][i];
      const ph = rng() * 9, amp = [46, 30, 15][i]; const y = (x: number) => base - amp * (Math.sin(x / 210 + ph) + 0.55 * Math.sin(x / 83 + ph * 2)) * 0.6 - amp * 0.4;
      g.moveTo(-60, h); for (let x = -60; x < span; x += 14) g.lineTo(x, y(x)); g.lineTo(span, h).closePath().fill(pal.hills[i]);
      const n = Math.floor(span / [150, 210, 330][i]);
      for (let j = 0; j < n; j++) { const x = rng() * span, s = [0.55, 0.85, 1.25][i], ww = (16 + rng() * 14) * s, hh = (20 + rng() * 40) * s, yy = y(x) + 8;
        if (this.world === 3 && i === 2) { g.ellipse(x, yy - 24, 13, 26).fill(pal.hills[2]).rect(x - 2, yy - 8, 4, 16).fill(pal.hills[2]); continue; }
        g.rect(x, yy - hh, ww, hh + 10).poly([x - 4 * s, yy - hh, x + ww / 2, yy - hh - 15 * s, x + ww + 4 * s, yy - hh]).fill(pal.hills[i]);
        for (let q = 0; q < 2; q++) if (rng() < 0.55) g.rect(x + ww * (0.22 + q * 0.38), yy - hh * (0.35 + rng() * 0.4), 3.6 * s, 5 * s).fill({ color: pal.lamp, alpha: 0.35 + i * 0.2 }); }
      c.addChild(g); this.back.addChild(c); this.layers.push({ c, k });
    });
    if (this.mode === 'strike') this.buildFallers(rng); else this.buildRoad(rng);
    this.pip.anchor.set(0.5, 0.93); this.pip.texture = this.moods.get('calm')!; this.pip.setSize(92); this.pipGlow.texture = this.soft; this.pipGlow.anchor.set(0.5); this.pipGlow.tint = this.lampColor; this.pipGlow.blendMode = 'add';
    this.ghost.texture = this.moods.get('proud')!; this.ghost.anchor.set(0.5, 0.93); this.ghost.setSize(78); this.ghost.alpha = 0.6; this.ghost.tint = '#bfe0ff'; this.ghost.visible = this.mode === 'race';
    this.boss.visible = this.mode === 'boss'; this.boss.anchor.set(0.5, 1); this.boss.setSize(Math.min(300, h * 0.4));
    this.front.addChild(this.boss, this.ghost, this.pipGlow, this.pip, this.dark, this.ring);
    this.drawDark(); this.update(this.f);
  }

  private words() { const out: { start: number; end: number; word: string }[] = []; for (const m of this.text.matchAll(/\S+/g)) out.push({ start: m.index, end: m.index + m[0].length, word: m[0] }); return out; }

  private buildRoad(rng: () => number) {
    const y = this.groundY, len = this.text.length * STEP + this.w * 2, g = new Graphics();
    g.rect(-this.w, y - 3, len, this.h).fill(this.pal.hills[2]); g.rect(-this.w, y - 3, len, 5).fill({ color: this.pal.soft, alpha: 0.35 });
    for (let x = -this.w; x < len; x += 40 + rng() * 70) g.moveTo(x, y).lineTo(x + 3, y - 7 - rng() * 9).lineTo(x + 7, y).fill({ color: this.pal.hills[1] });
    this.road.addChild(g);
    for (const wd of this.words()) {
      const x = wd.end * STEP, tall = 74 + (wd.start % 3) * 9; const post = new Graphics().rect(x - 2, y - tall, 4, tall).rect(x - 2, y - tall, 15, 3).fill('#2a201f'); 
      const head = new Graphics().roundRect(-7, 0, 14, 18, 5).fill('#ffffff'); head.position.set(x + 13, y - tall + 4); head.tint = '#4b4a48';
      const glow = new Sprite(this.soft); glow.anchor.set(0.5); glow.position.set(x + 13, y - tall + 13); glow.tint = this.lampColor; glow.alpha = 0; glow.blendMode = 'add';
      this.road.addChild(post, glow, head); this.lamps.push({ at: wd.start, end: wd.end, glow, head, lit: 0, clean: false, reached: false });
    }
  }
  private buildFallers(rng: () => number) {
    this.road.addChild(new Graphics().rect(-40, this.groundY - 3, this.w + 80, this.h).fill(this.pal.hills[2]).rect(-40, this.groundY - 3, this.w + 80, 5).fill({ color: this.pal.soft, alpha: 0.35 }));
    const size = Math.max(22, Math.min(34, this.w / 34)); let last = 0.5;
    for (const wd of this.words()) {
      const box = new Container(); const style = { fontFamily: 'Atkinson Hyperlegible Mono', fontSize: size, fontWeight: '700' as const };
      const typed = new Text({ text: '', style: { ...style, fill: this.pal.soft } }), rest = new Text({ text: wd.word, style: { ...style, fill: this.pal.ink } });
      const width = rest.width + 34, tail = new Sprite(this.soft); tail.anchor.set(0.5, 0.7); tail.tint = this.pal.glow; tail.alpha = 0.35; tail.width = width * 1.5; tail.height = 190; tail.blendMode = 'add';
      const bg = new Graphics().roundRect(-width / 2, -size * 0.85, width, size * 1.7, size * 0.85).fill({ color: this.pal.paper, alpha: 0.94 }).stroke({ color: this.pal.soft, width: 2, alpha: 0.6 });
      rest.anchor.set(0, 0.5); typed.anchor.set(0, 0.5); box.addChild(tail, bg, typed, rest); typed.x = rest.x = -rest.width / 2;
      let x = rng(); if (Math.abs(x - last) < 0.22) x = (x + 0.4) % 1; last = x; box.visible = false; this.road.addChild(box);
      this.fallers.push({ ...wd, box, typed, rest, x: 0.14 + x * 0.72 });
    }
  }
  private drawDark() {
    this.dark.clear(); if (this.mode === 'strike') return; const { h } = this;
    for (let i = 0; i < 6; i++) { const e = i * 26; this.dark.moveTo(-3000, -60); for (let y = -60; y <= h + 60; y += 30) this.dark.lineTo(-e + Math.sin(y / 47 + i * 1.7) * 15, y); this.dark.lineTo(-3000, h + 60).closePath().fill({ color: this.pal.dim, alpha: 0.3 }); }
  }

  update(f: Frame) { this.f = f; }

  key(ok: boolean) {
    if (ok) { this.hop = 1; const [x, y] = this.pipAt(); this.burst(x, y - 12, 2 + Math.round(this.f.heat * 3), 70); }
    else { this.mood('worried', 0.5); if (!this.calm) this.shake = 0.22; }
  }
  word(start: number, clean: boolean) {
    if (this.mode === 'strike') {
      const fl = this.fallers.find((x) => x.start === start); if (!fl) return; const at = (): [number, number] => [fl.box.x, fl.box.y];
      this.bolt(at, () => { this.burst(fl.box.x, fl.box.y, clean ? 22 : 9, 230); fl.box.visible = false; fl.start = -1; });
    } else { const l = this.lamps.find((x) => x.at === start); if (l) { l.lit = 0.001; l.clean = clean; }
      if (this.mode === 'boss' && clean) this.bolt(() => [this.boss.x, this.boss.y - this.boss.height * 0.45], () => { this.bossHurt = 1; this.burst(this.boss.x, this.boss.y - this.boss.height * 0.45, 16, 210); }); }
    if (clean) this.mood('happy', 0.7);
  }
  caught() { if (!this.calm) this.shake = 0.6; this.mood('worried', 1.4); }
  private mood(m: Mood, secs: number) { this.pip.texture = this.moods.get(m)!; this.moodUntil = this.t + secs; }
  async befriend() { this.boss.texture = await this.tex(bossSvg(this.world, true)); this.burst(this.boss.x, this.boss.y - 120, 60, 320); this.mood('happy', 9); }
  private pipAt(): [number, number] { return [this.pip.x, this.pip.y - 44]; }
  private bolt(to: () => [number, number], done: () => void) { const s = new Sprite(this.soft); s.anchor.set(0.5); s.tint = this.lampColor; s.scale.set(0.34); s.blendMode = 'add'; this.front.addChild(s); this.bolts.push({ s, t: 0, from: this.pipAt(), to, done }); }
  private burst(x: number, y: number, n: number, v: number) {
    if (this.calm) n = Math.ceil(n / 3); if (this.bits.length > 260) return;
    for (let i = 0; i < n; i++) { const s = new Sprite(this.dot); s.anchor.set(0.5); s.tint = i % 3 ? this.lampColor : this.pal.glow; s.blendMode = 'add'; s.position.set(x, y); s.scale.set(0.35 + Math.random() * 0.6); const a = Math.random() * Math.PI * 2, k = v * (0.3 + Math.random() * 0.7); this.front.addChild(s); this.bits.push({ s, vx: Math.cos(a) * k, vy: Math.sin(a) * k - v * 0.4, life: 0.6 + Math.random() * 0.5, g: v * 1.3 }); }
  }

  private tick(dt: number) {
    if (!this.ready) return; this.t += dt; const { f, w } = this; const strike = this.mode === 'strike';
    const target = strike ? 0 : f.pos * STEP; this.x += (target - this.x) * Math.min(1, dt * 9);
    const home = strike ? w / 2 : w * (this.mode === 'boss' ? 0.3 : 0.38);
    this.road.x = strike ? 0 : home - this.x; for (const l of this.layers) l.c.x = -this.x * l.k;
    this.hop = Math.max(0, this.hop - dt * 7);
    if (this.moodUntil && this.t > this.moodUntil) { this.pip.texture = this.moods.get(f.heat > 0.7 ? 'happy' : 'calm')!; this.moodUntil = 0; }
    this.pip.position.set(home, this.groundY + 2 - this.hop * 9 - Math.sin(this.t * 2.2) * 1.5); this.pip.rotation = Math.sin(this.t * 3) * 0.025;
    this.pipGlow.position.set(home, this.pip.y - 40); this.pipGlow.scale.set(1.1 + f.heat * 1.1 + Math.sin(this.t * 3) * 0.05); this.pipGlow.alpha = 0.3 + f.heat * 0.35; if (!this.pal.star) this.pipGlow.alpha *= 0.5;
    if (this.ghost.visible) this.ghost.position.set(home + (f.ghost - f.pos) * STEP, this.groundY - 4 - Math.abs(Math.sin(this.t * 7)) * 5);
    if (this.boss.visible) { this.bossHurt = Math.max(0, this.bossHurt - dt * 3); this.boss.position.set(w * 0.74 + (this.calm ? 0 : Math.sin(this.t * 40) * this.bossHurt * 7), this.groundY + 14 + Math.sin(this.t * 1.4) * 5); this.boss.tint = this.bossHurt > 0.4 ? '#ffe9b8' : '#ffffff'; }
    if (!strike) this.dark.x += (home + (f.dim - f.pos) * STEP - this.dark.x) * Math.min(1, dt * 8);
    for (const l of this.lamps) if (l.lit > 0 && l.lit < 1) { l.lit = Math.min(1, l.lit + dt * 4); l.glow.alpha = l.lit * (l.clean ? 0.75 : 0.32) * (this.pal.star ? 1 : 0.4); /* daylight: added light would wash out */ l.glow.scale.set(0.5 + l.lit * (l.clean ? 0.5 : 0.15)); l.head.tint = l.clean ? this.lampColor : '#a98f5d'; }
    if (strike) for (const fl of this.fallers) { if (fl.start < 0) continue; const lead = 46; const p = 1 - (fl.end - Math.max(f.dim, f.pos - 40)) / lead; fl.box.visible = p > -0.02; if (!fl.box.visible) continue;
      fl.box.position.set(fl.x * w, 84 + Math.min(1, Math.max(0, p)) * (this.groundY - 190)); const n = Math.max(0, Math.min(fl.word.length, f.pos - fl.start)), on = f.pos >= fl.start && f.pos <= fl.end; const typed = fl.word.slice(0, n);
      if (fl.typed.text !== typed) { fl.typed.text = typed; fl.rest.text = fl.word.slice(n); fl.rest.x = fl.typed.x + (n ? fl.typed.width : 0); } fl.box.alpha = (on ? 1 : 0.7) * Math.min(1, Math.max(0, (p + 0.02) * 9)); fl.box.scale.set(on ? 1.12 : 0.92); fl.box.zIndex = on ? 1 : 0; }
    this.ring.clear(); if (this.mode === 'rhythm') { const k = f.beat % 1; this.ring.circle(home, this.pip.y - 42, 42 + (1 - k) * 58).stroke({ color: this.lampColor, width: 3 + k * 3, alpha: 0.15 + k * 0.65 }).circle(home, this.pip.y - 42, 42).stroke({ color: this.pal.ink, width: 1.5, alpha: 0.5 }); }
    for (const b of this.bolts) { b.t = Math.min(1, b.t + dt * 4.5); const [x, y] = b.to(), e = b.t * b.t; b.s.position.set(b.from[0] + (x - b.from[0]) * e, b.from[1] + (y - b.from[1]) * e - Math.sin(b.t * Math.PI) * 50); if (b.t >= 1) { b.done(); b.s.destroy(); } } this.bolts = this.bolts.filter((b) => b.t < 1);
    for (const b of this.bits) { b.life -= dt; b.vy += b.g * dt; b.s.x += b.vx * dt; b.s.y += b.vy * dt; b.s.alpha = Math.max(0, b.life * 1.6); if (b.life <= 0) b.s.destroy(); } this.bits = this.bits.filter((b) => b.life > 0);
    this.shake = Math.max(0, this.shake - dt * 1.6); this.root.position.set((Math.random() - 0.5) * this.shake * 14, (Math.random() - 0.5) * this.shake * 14);
  }
}

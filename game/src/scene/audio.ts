// Generated music. Keys play notes from the current chord, so clean typing sounds like a tune,
// and layers join in as the chain grows.
const CHORDS: Record<number, number[][]> = {
  1: [[57, 60, 64, 67], [53, 57, 60, 64], [48, 55, 60, 64], [55, 59, 62, 67]], 2: [[50, 57, 62, 66], [47, 54, 59, 62], [43, 50, 59, 62], [45, 52, 57, 61]],
  3: [[52, 59, 64, 67], [48, 55, 60, 64], [55, 59, 62, 67], [50, 57, 62, 66]], 4: [[53, 57, 60, 65], [50, 57, 62, 65], [46, 53, 58, 62], [48, 55, 60, 64]],
  5: [[45, 52, 57, 60], [41, 48, 57, 60], [43, 50, 55, 59], [40, 47, 56, 59]], 6: [[48, 55, 64, 67], [55, 59, 62, 67], [57, 60, 64, 69], [53, 57, 60, 65]],
};
const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);

export class Sound {
  private ctx: AudioContext | null = null;
  private fx!: GainNode; private music!: GainNode; private echo!: DelayNode;
  private timer = 0; private step = 0; private next = 0;
  private world = 1; private heat = 0; private bpm = 84;
  private volumes: [number, number] = [0.6, 0.35];

  /** Browsers only allow sound after a key press or click. */
  wake() {
    if (this.ctx) { void this.ctx.resume(); return; }
    const c = (this.ctx = new AudioContext());
    const out = c.createDynamicsCompressor(); out.connect(c.destination);
    this.fx = c.createGain(); this.music = c.createGain(); this.fx.connect(out); this.music.connect(out);
    this.echo = c.createDelay(1); this.echo.delayTime.value = 0.27; const fb = c.createGain(); fb.gain.value = 0.28;
    this.echo.connect(fb).connect(this.echo); fb.connect(this.fx);
    this.setVolumes(...this.volumes);
  }
  setVolumes(fx: number, music: number) { this.volumes = [fx, music]; if (this.ctx) { this.fx.gain.value = fx; this.music.gain.value = music * 0.6; } }

  private tone(f: number, at: number, len: number, vol: number, type: OscillatorType, dest: AudioNode, bend = 1) {
    const c = this.ctx!; const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, at); if (bend !== 1) o.frequency.exponentialRampToValueAtTime(f * bend, at + len);
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    o.connect(g).connect(dest); o.start(at); o.stop(at + len + 0.02);
  }
  private chord() { const c = CHORDS[this.world]; return c[Math.floor(this.step / 16) % c.length]; }

  key(i: number, combo: number) {
    if (!this.ctx) return; const c = this.chord(); const oct = combo > 40 ? 24 : 12;
    const t = this.ctx.currentTime; const f = hz(c[(i * 3) % c.length] + oct);
    this.tone(f, t, 0.22, 0.16, 'triangle', this.fx); this.tone(f, t, 0.12, 0.05, 'sine', this.echo);
  }
  miss() { if (this.ctx) this.tone(150, this.ctx.currentTime, 0.14, 0.14, 'sine', this.fx, 0.7); }
  word() { if (this.ctx) this.tone(hz(this.chord()[2] + 24), this.ctx.currentTime, 0.3, 0.05, 'sine', this.echo); }
  hit() { if (this.ctx) this.tone(220, this.ctx.currentTime, 0.2, 0.16, 'triangle', this.fx, 0.4); }
  caught() { if (this.ctx) this.tone(110, this.ctx.currentTime, 0.7, 0.2, 'sawtooth', this.fx, 0.5); }
  fanfare(n: number) { if (this.ctx) [0, 1, 2, 3, 2, 3].slice(0, 2 + n).forEach((k, i) => this.tone(hz(CHORDS[this.world][0][k] + 12 + (i > 3 ? 12 : 0)), this.ctx!.currentTime + i * 0.11, 0.5, 0.15, 'triangle', this.fx)); }
  tick(strong: boolean) { if (this.ctx) this.tone(strong ? 1200 : 900, this.ctx.currentTime, 0.04, 0.05, 'sine', this.fx); }

  start(world: number, targetWpm: number) {
    this.world = world; this.bpm = Math.min(150, 70 + targetWpm * 0.9); this.heat = 0;
    if (!this.ctx) return; this.stop(); this.next = this.ctx.currentTime + 0.1;
    this.timer = window.setInterval(() => { while (this.ctx && this.next < this.ctx.currentTime + 0.25) this.beat(); }, 80);
  }
  setHeat(h: number) { this.heat = h; }
  stop() { clearInterval(this.timer); this.timer = 0; }
  private beat() {
    const s = this.step++ % 16, t = this.next, c = this.chord(), m = this.music;
    if (s === 0) for (const n of c) this.tone(hz(n), t, (60 / this.bpm) * 4.2, 0.035, 'sine', m);
    if (s % 8 === 0) this.tone(hz(c[0] - 12), t, 0.6, 0.16, 'triangle', m);
    if (this.heat > 0.25 && s % 4 === 2) this.tone(hz(c[(s >> 2) % 4] + 12), t, 0.2, 0.04, 'triangle', m);
    if (this.heat > 0.5 && s % 8 === 0) this.tone(95, t, 0.18, 0.28, 'sine', m, 0.45);
    if (this.heat > 0.75 && s % 2 === 1) this.tone(5200, t, 0.03, 0.012, 'square', m);
    this.next += 60 / this.bpm / 4;
  }
}

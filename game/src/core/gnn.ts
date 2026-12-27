// A small graph neural network over the keyboard: keys are nodes, roads are edges.
// It learns from this player's own strokes, in the browser, to predict roads they have barely tried.
// It is held to account: compare() scores it against plain averages on roads it was not shown,
// and the game uses it only when it wins.
import { KEYS, type Finger } from './curriculum.ts';
import { seeded } from './rng.ts';
import type { Skill } from './skill.ts';

const NODES = [..."qwertyuiopasdfghjkl;'zxcvbnm,./"];
const IDX = new Map(NODES.map((k, i) => [k, i]));
const FINGERS: Finger[] = ['LP', 'LR', 'LM', 'LI', 'RI', 'RM', 'RR', 'RP'];
const N = NODES.length, EF = 7, XF = 10, H = 10;

interface Edge { a: number; b: number; y: number; w: number; f: number[] }

function edgeFeatures(a: string, b: string): number[] {
  const p = KEYS[a], q = KEYS[b];
  const sameHand = p.finger[0] === q.finger[0] ? 1 : 0;
  const same = p.finger === q.finger && a !== b ? 1 : 0;
  const strength = (f: Finger) => 'PRMI'.indexOf(f[1]);
  return [Math.hypot(p.x - q.x, p.y - q.y) / 4, same, sameHand, a === b ? 1 : 0, Math.abs(p.y - q.y) / 2,
    sameHand && !same ? Math.sign(strength(q.finger) - strength(p.finger)) : 0, 1];
}
const nodeX = NODES.map((k) => [...FINGERS.map((f) => (KEYS[k].finger === f ? 1 : 0)), KEYS[k].y - 2, 1]);

/** Plain statistics: a road is as slow as its two keys usually are, shrunk towards the player's average. */
function averages(edges: Edge[]): (a: number, b: number) => number {
  const into = Array.from({ length: N }, () => [0, 0]), from = Array.from({ length: N }, () => [0, 0]);
  let m = 0, tw = 0;
  for (const e of edges) { m += e.y * e.w; tw += e.w; }
  m /= tw || 1;
  for (const e of edges) { into[e.b][0] += (e.y - m) * e.w; into[e.b][1] += e.w; from[e.a][0] += (e.y - m) * e.w; from[e.a][1] += e.w; }
  return (a, b) => m + into[b][0] / (into[b][1] + 1) * 0.7 + from[a][0] / (from[a][1] + 1) * 0.3;
}

export function edgesOf(s: Skill): Edge[] {
  return Object.entries(s.roads).filter(([r, st]) => r.length === 2 && IDX.has(r[0]) && IDX.has(r[1]) && st.n >= 4).map(([r, st]) => ({
    a: IDX.get(r[0])!, b: IDX.get(r[1])!, f: edgeFeatures(r[0], r[1]), w: Math.min(1, st.n / 15),
    // Difficulty blends slowness and mistakes on one scale.
    y: Math.log(st.ms / s.baseMs) + 1.5 * st.err,
  }));
}

type Mat = Float64Array;
const zeros = (n: number): Mat => new Float64Array(n);

export class RoadNet {
  private p: Mat[]; private m: Mat[]; private v: Mat[]; private t = 0;
  private base: (a: number, b: number) => number = () => 0;
  private seen: Edge[] = [];
  private rng: () => number;
  // Layer shapes: node features, incident-edge summary, own state, neighbour state, edge head, output.
  private static SHAPES: [number, number][] = [[XF, H], [EF + 1, H], [H, H], [H, H], [H * 2 + EF, H], [H, 1]];

  constructor(seed = 7) {
    this.rng = seeded(seed);
    this.p = RoadNet.SHAPES.map(([i, o]) => zeros(i * o).map(() => (this.rng() - 0.5) * 2 / Math.sqrt(i)));
    this.p[5].fill(0);
    this.m = this.p.map((x) => zeros(x.length)); this.v = this.p.map((x) => zeros(x.length));
  }

  private static mul(x: ArrayLike<number>, w: Mat, o: number, out: Mat) {
    for (let i = 0; i < x.length; i++) if (x[i]) for (let j = 0; j < o; j++) out[j] += x[i] * w[i * o + j];
  }

  private forward(visible: Edge[], res: number[]) {
    const inc = Array.from({ length: N }, () => zeros(EF + 1)), deg = zeros(N);
    visible.forEach((e, i) => { for (const n of e.a === e.b ? [e.a] : [e.a, e.b]) { deg[n]++; inc[n][0] += res[i]; e.f.forEach((f, k) => { inc[n][k + 1] += f; }); } });
    inc.forEach((r, n) => { if (deg[n]) for (let k = 0; k < r.length; k++) r[k] /= deg[n]; });
    const h1 = inc.map((r, n) => { const z = zeros(H); RoadNet.mul(nodeX[n], this.p[0], H, z); RoadNet.mul(r, this.p[1], H, z); return z.map(Math.tanh); });
    const nb = Array.from({ length: N }, () => zeros(H));
    for (const e of visible) if (e.a !== e.b) for (let k = 0; k < H; k++) { nb[e.a][k] += h1[e.b][k] / deg[e.a]; nb[e.b][k] += h1[e.a][k] / deg[e.b]; }
    const h2 = h1.map((h, n) => { const z = zeros(H); RoadNet.mul(h, this.p[2], H, z); RoadNet.mul(nb[n], this.p[3], H, z); return z.map(Math.tanh); });
    return { inc, deg, h1, nb, h2 };
  }
  private head(h2: Mat[], a: number, b: number, f: number[]) {
    const x = [...h2[a], ...h2[b], ...f]; const z = zeros(H);
    RoadNet.mul(x, this.p[4], H, z); const t = z.map(Math.tanh);
    let y = 0; for (let k = 0; k < H; k++) y += t[k] * this.p[5][k];
    return { x, t, y };
  }

  /** Each step hides a third of the roads and learns to predict them from the rest. */
  fit(edges: Edge[], steps = 250): this {
    this.seen = edges; this.base = averages(edges);
    for (let s = 0; s < steps; s++) {
      const hide = edges.map(() => this.rng() < 0.33);
      const vis = edges.filter((_, i) => !hide[i]), hid = edges.filter((_, i) => hide[i]);
      if (vis.length < 3 || !hid.length) continue;
      const base = averages(vis);
      const c = this.forward(vis, vis.map((e) => e.y - base(e.a, e.b)));
      const g = this.p.map((x) => zeros(x.length));
      const dh2 = Array.from({ length: N }, () => zeros(H));
      const acc = (x: ArrayLike<number>, d: Mat, k: number, o: number) => { for (let i = 0; i < x.length; i++) if (x[i]) for (let j = 0; j < o; j++) g[k][i * o + j] += x[i] * d[j]; };
      const back = (d: Mat, k: number, i0: number, n: number, into: Mat, scale = 1) => { for (let i = 0; i < n; i++) { let t = 0; for (let j = 0; j < H; j++) t += this.p[k][(i0 + i) * H + j] * d[j]; into[i] += t * scale; } };
      for (const e of hid) {
        const o = this.head(c.h2, e.a, e.b, e.f);
        const d = (o.y - (e.y - base(e.a, e.b))) * e.w / hid.length;
        const dt = zeros(H); for (let k = 0; k < H; k++) { g[5][k] += d * o.t[k]; dt[k] = d * this.p[5][k] * (1 - o.t[k] ** 2); }
        acc(o.x, dt, 4, H); back(dt, 4, 0, H, dh2[e.a]); back(dt, 4, H, H, dh2[e.b]);
      }
      const dh1 = Array.from({ length: N }, () => zeros(H)), dnb = Array.from({ length: N }, () => zeros(H));
      for (let n = 0; n < N; n++) { const dz = dh2[n].map((x, k) => x * (1 - c.h2[n][k] ** 2)); acc(c.h1[n], dz, 2, H); acc(c.nb[n], dz, 3, H); back(dz, 2, 0, H, dh1[n]); back(dz, 3, 0, H, dnb[n]); }
      for (const e of vis) if (e.a !== e.b) for (let k = 0; k < H; k++) { dh1[e.b][k] += dnb[e.a][k] / c.deg[e.a]; dh1[e.a][k] += dnb[e.b][k] / c.deg[e.b]; }
      for (let n = 0; n < N; n++) { const dz = dh1[n].map((x, k) => x * (1 - c.h1[n][k] ** 2)); acc(nodeX[n], dz, 0, H); acc(c.inc[n], dz, 1, H); }
      this.t++;
      this.p.forEach((w, k) => { for (let i = 0; i < w.length; i++) {
        const gi = g[k][i] + 2e-4 * w[i];
        this.m[k][i] = 0.9 * this.m[k][i] + 0.1 * gi; this.v[k][i] = 0.999 * this.v[k][i] + 0.001 * gi * gi;
        w[i] -= 0.01 * (this.m[k][i] / (1 - 0.9 ** this.t)) / (Math.sqrt(this.v[k][i] / (1 - 0.999 ** this.t)) + 1e-8);
      } });
    }
    return this;
  }

  predictMany(pairs: [number, number][]): number[] {
    const c = this.forward(this.seen, this.seen.map((e) => e.y - this.base(e.a, e.b)));
    return pairs.map(([a, b]) => this.base(a, b) + this.head(c.h2, a, b, edgeFeatures(NODES[a], NODES[b])).y);
  }
}

export interface Report { roads: number; averageError: number; netError: number; useNet: boolean; at: number }

/** Five-fold test on held-out roads: mean squared error of plain averages versus the network. */
export function compare(s: Skill, now = 0): Report {
  const edges = edgesOf(s); const rng = seeded(11);
  const fold = edges.map(() => Math.floor(rng() * 5));
  let ea = 0, en = 0, w = 0;
  if (edges.length >= 40) for (let k = 0; k < 5; k++) {
    const train = edges.filter((_, i) => fold[i] !== k), test = edges.filter((_, i) => fold[i] === k);
    const avg = averages(train);
    const net = new RoadNet().fit(train).predictMany(test.map((e) => [e.a, e.b]));
    test.forEach((e, i) => { ea += e.w * (avg(e.a, e.b) - e.y) ** 2; en += e.w * (net[i] - e.y) ** 2; w += e.w; });
  }
  const averageError = w ? ea / w : 0, netError = w ? en / w : 0;
  return { roads: edges.length, averageError, netError, useNet: w > 0 && netError < averageError * 0.97, at: now };
}

/** Roads the player has barely tried that are predicted to be hardest. */
export function predictHard(s: Skill, letters: string, count: number, useNet: boolean): string[] {
  const edges = edgesOf(s); if (edges.length < 12) return [];
  const pairs: [number, number][] = [];
  for (const a of letters) for (const b of letters) if (IDX.has(a) && IDX.has(b) && (s.roads[a + b]?.n ?? 0) < 4) pairs.push([IDX.get(a)!, IDX.get(b)!]);
  const avg = averages(edges);
  const y = useNet ? new RoadNet().fit(edges).predictMany(pairs) : pairs.map(([a, b]) => avg(a, b));
  return pairs.map((p, i) => ({ r: NODES[p[0]] + NODES[p[1]], y: y[i] })).sort((p, q) => q.y - p.y).slice(0, count).map((x) => x.r);
}

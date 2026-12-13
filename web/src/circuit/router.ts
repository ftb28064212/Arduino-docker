/**
 * Orthogonal wire router for the circuit editor's "Auto-route wires" setting.
 *
 * Wires are routed on a grid made of 9.6 px lines (the 0.1" pitch) plus every
 * coordinate that matters: pins, their escape points, part edges and the corners
 * of the other wires. An A* search over (grid node, direction) finds the cheapest
 * route, where the cost adds up
 *  - length,
 *  - a penalty per bend,
 *  - a large penalty for running through a part (smaller in the margin around it),
 *  - a penalty for crossing another wire, a much larger one for running along it,
 *    and a small one for running right next to it.
 * Breadboards are not obstacles: wires on top of them are normal.
 */
import type { Point } from '../types';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A wire end: the pin, and for pins on a part, the direction the wire leaves it in. */
export interface Endpoint {
  x: number;
  y: number;
  /** 0 right, 1 down, 2 left, 3 up; -1 for a breadboard hole, where any direction is fine. */
  dir: number;
  /** Where the wire is clear of the part, straight out from the pin. */
  esc?: Point;
}

/** Clearance kept around parts. */
export const PAD = 8;
/** How far past a part's edge a wire goes before it may turn. */
export const ESCAPE = PAD + 4.8;
const STEP = 9.6;
const MARGIN = 60;

const BEND = 14;
const CROSS = 300;
const OVERLAP = 6000;
const NEAR = 0.8;
const NEAR_DISTANCE = 9;
const DIAGONAL = 5000;
const IN_PART = 200;
const IN_MARGIN = 4;

const DX = [1, 0, -1, 0];
const DY = [0, 1, 0, -1];
const NONE = 4;
const key = (v: number) => Math.round(v * 100);

class MinHeap {
  private f: number[] = [];
  private s: number[] = [];
  get size() {
    return this.f.length;
  }
  push(f: number, s: number) {
    const a = this.f, b = this.s;
    let i = a.length;
    a.push(f);
    b.push(s);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p] <= f) break;
      a[i] = a[p];
      b[i] = b[p];
      i = p;
    }
    a[i] = f;
    b[i] = s;
  }
  pop(): [number, number] {
    const a = this.f, b = this.s;
    const top: [number, number] = [a[0], b[0]];
    const lf = a.pop()!, ls = b.pop()!;
    const n = a.length;
    if (n) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= n) break;
        if (c + 1 < n && a[c + 1] < a[c]) c++;
        if (a[c] >= lf) break;
        a[i] = a[c];
        b[i] = b[c];
        i = c;
      }
      a[i] = lf;
      b[i] = ls;
    }
    return top;
  }
  peek() {
    return this.f[0];
  }
}

export class Router {
  private xs: number[];
  private ys: number[];
  private xi = new Map<number, number>();
  private yi = new Map<number, number>();
  private nx: number;
  private ny: number;
  /** Cost multiplier of each horizontal (index i,j → i+1,j) and vertical edge. */
  private hMul: Float32Array;
  private vMul: Float32Array;
  private hOcc: Int32Array;
  private vOcc: Int32Array;
  private wires = new Map<string, Point[]>();
  private wireNum = new Map<string, number>();
  private occFor: string | null | undefined = undefined;
  /** Wires on the same connection as the one being routed: it may run along and touch them. */
  private friends = new Set<number>();

  constructor(
    private obstacles: Rect[],
    coords: Point[],
  ) {
    const px = coords.map((p) => p.x), py = coords.map((p) => p.y);
    for (const r of obstacles) {
      px.push(r.x, r.x + r.w);
      py.push(r.y, r.y + r.h);
    }
    const minX = Math.min(...px) - MARGIN, maxX = Math.max(...px) + MARGIN;
    const minY = Math.min(...py) - MARGIN, maxY = Math.max(...py) + MARGIN;
    const xs = new Set<number>(), ys = new Set<number>();
    for (let x = Math.floor(minX / STEP) * STEP; x <= maxX; x += STEP) xs.add(key(x));
    for (let y = Math.floor(minY / STEP) * STEP; y <= maxY; y += STEP) ys.add(key(y));
    for (const p of coords) {
      xs.add(key(p.x));
      ys.add(key(p.y));
    }
    for (const r of obstacles) {
      for (const x of [r.x - PAD, r.x + r.w + PAD]) xs.add(key(x));
      for (const y of [r.y - PAD, r.y + r.h + PAD]) ys.add(key(y));
    }
    this.xs = [...xs].sort((a, b) => a - b).map((k) => k / 100);
    this.ys = [...ys].sort((a, b) => a - b).map((k) => k / 100);
    this.xs.forEach((x, i) => this.xi.set(key(x), i));
    this.ys.forEach((y, i) => this.yi.set(key(y), i));
    this.nx = this.xs.length;
    this.ny = this.ys.length;
    const n = this.nx * this.ny;
    this.hMul = new Float32Array(n);
    this.vMul = new Float32Array(n);
    this.hOcc = new Int32Array(n);
    this.vOcc = new Int32Array(n);
    for (let j = 0; j < this.ny; j++) {
      for (let i = 0; i < this.nx; i++) {
        const x = this.xs[i], y = this.ys[j];
        if (i + 1 < this.nx) this.hMul[j * this.nx + i] = this.mulAt((x + this.xs[i + 1]) / 2, y);
        if (j + 1 < this.ny) this.vMul[j * this.nx + i] = this.mulAt(x, (y + this.ys[j + 1]) / 2);
      }
    }
  }

  private mulAt(x: number, y: number) {
    let m = 1;
    for (const r of this.obstacles) {
      if (x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h) return IN_PART;
      if (x > r.x - PAD && x < r.x + r.w + PAD && y > r.y - PAD && y < r.y + r.h + PAD) m = IN_MARGIN;
    }
    return m;
  }

  /** The other wires, as full polylines (pin to pin). */
  setWire(id: string, points: Point[] | null) {
    if (points) this.wires.set(id, points);
    else this.wires.delete(id);
    if (!this.wireNum.has(id)) this.wireNum.set(id, this.wireNum.size + 1);
    this.occFor = undefined;
  }

  private node(p: Point) {
    const i = this.xi.get(key(p.x)), j = this.yi.get(key(p.y));
    return i === undefined || j === undefined ? -1 : j * this.nx + i;
  }

  private setFriends(ids: string[]) {
    this.friends = new Set(ids.map((id) => this.wireNum.get(id) ?? 0).filter(Boolean));
  }

  /** Mark where every wire but `skip` runs. */
  private occupy(skip: string | null) {
    if (this.occFor === skip) return;
    this.occFor = skip;
    this.hOcc.fill(0);
    this.vOcc.fill(0);
    for (const [id, pts] of this.wires) {
      if (id === skip) continue;
      const num = this.wireNum.get(id)!;
      for (let k = 0; k + 1 < pts.length; k++) {
        const na = this.node(pts[k]), nb = this.node(pts[k + 1]);
        if (na < 0 || nb < 0 || na === nb) continue;
        const horizontal = Math.floor(na / this.nx) === Math.floor(nb / this.nx);
        const vertical = na % this.nx === nb % this.nx;
        if (!horizontal && !vertical) continue;
        const step = horizontal ? 1 : this.nx;
        const [lo, hi] = na < nb ? [na, nb] : [nb, na];
        const occ = horizontal ? this.hOcc : this.vOcc;
        for (let n = lo; n <= hi; n += step) occ[n] = num;
      }
    }
  }

  /** Cost of moving from node `n` one step in direction `d` (not counting bends). */
  private stepCost(n: number, d: number, m: number, ends: Set<number>) {
    const fr = this.friends;
    const nx = this.nx;
    const i = n % nx, j = (n - i) / nx;
    const horizontal = d === 0 || d === 2;
    const e = d === 0 ? n : d === 2 ? n - 1 : d === 1 ? n : n - nx; // edge's lower node
    const len = horizontal ? this.xs[i + DX[d]] - this.xs[i] : this.ys[j + DY[d]] - this.ys[j];
    let c = Math.abs(len) * (horizontal ? this.hMul[e] : this.vMul[e]);
    const same = horizontal ? this.hOcc : this.vOcc;
    const across = horizontal ? this.vOcc : this.hOcc;
    if (same[n] && same[n] === same[m] && !fr.has(same[n])) c += OVERLAP;
    if (across[m] && !ends.has(m) && !fr.has(across[m])) c += CROSS;
    // Running right next to another wire
    if (horizontal) {
      for (const jj of [j - 1, j + 1]) {
        if (jj < 0 || jj >= this.ny || Math.abs(this.ys[jj] - this.ys[j]) >= NEAR_DISTANCE) continue;
        const a = jj * nx + i, b = jj * nx + i + DX[d];
        if (same[a] && same[a] === same[b] && !fr.has(same[a])) c += Math.abs(len) * NEAR;
      }
    } else {
      for (const ii of [i - 1, i + 1]) {
        if (ii < 0 || ii >= nx || Math.abs(this.xs[ii] - this.xs[i]) >= NEAR_DISTANCE) continue;
        const a = j * nx + ii, b = (j + DY[d]) * nx + ii;
        if (same[a] && same[a] === same[b] && !fr.has(same[a])) c += Math.abs(len) * NEAR;
      }
    }
    return c;
  }

  /**
   * The cheapest route from `a` to `b`, as a polyline from pin to pin with only its
   * corners, avoiding all wires except `self` (the wire being routed) and its `friends`,
   * the wires it shares a pin with. Null if no route.
   */
  route(a: Endpoint, b: Endpoint, self: string | null = null, friends: string[] = []): Point[] | null {
    this.occupy(self);
    this.setFriends(friends);
    const sa = a.esc ?? a, sb = b.esc ?? b;
    const start = this.node(sa), goal = this.node(sb);
    if (start < 0 || goal < 0) return null;
    const nx = this.nx, ny = this.ny;
    const N = nx * ny * 5;
    const g = new Float64Array(N).fill(Infinity);
    const parent = new Int32Array(N).fill(-1);
    const heap = new MinHeap();
    const gx = this.xs[goal % nx], gy = this.ys[Math.floor(goal / nx)];
    const h = (n: number) => Math.abs(this.xs[n % nx] - gx) + Math.abs(this.ys[Math.floor(n / nx)] - gy);
    const ends = new Set([start, goal]);
    const arrive = b.dir >= 0 ? (b.dir + 2) % 4 : -1; // direction the wire must end in
    const s0 = start * 5 + (a.dir >= 0 ? a.dir : NONE);
    g[s0] = 0;
    heap.push(h(start), s0);
    let best = Infinity, bestState = -1;
    while (heap.size) {
      if (heap.peek() >= best) break;
      const [f, s] = heap.pop();
      const n = Math.floor(s / 5), dir = s % 5;
      const gs = g[s];
      if (f - h(n) > gs + 1e-6) continue;
      if (n === goal) {
        if (arrive >= 0 && dir === b.dir) continue;
        const total = gs + (arrive >= 0 && dir !== NONE && dir !== arrive ? BEND : 0);
        if (total < best) {
          best = total;
          bestState = s;
        }
        continue;
      }
      const i = n % nx, j = (n - i) / nx;
      for (let d = 0; d < 4; d++) {
        if (dir !== NONE && d === (dir + 2) % 4) continue;
        const ii = i + DX[d], jj = j + DY[d];
        if (ii < 0 || jj < 0 || ii >= nx || jj >= ny) continue;
        const m = jj * nx + ii;
        const c = gs + this.stepCost(n, d, m, ends) + (dir !== NONE && d !== dir ? BEND : 0);
        const t = m * 5 + d;
        if (c < g[t]) {
          g[t] = c;
          parent[t] = s;
          heap.push(c + h(m), t);
        }
      }
    }
    if (bestState < 0) return null;
    const nodes: Point[] = [];
    for (let s = bestState; s >= 0; s = parent[s]) {
      const n = Math.floor(s / 5);
      nodes.push({ x: this.xs[n % nx], y: this.ys[Math.floor(n / nx)] });
    }
    nodes.reverse();
    return simplify([{ x: a.x, y: a.y }, ...nodes, { x: b.x, y: b.y }]);
  }

  /** What a wire's route costs, by the same measure `route` minimises. */
  cost(pts: Point[], self: string | null = null, friends: string[] = []): number {
    this.occupy(self);
    this.setFriends(friends);
    const ends = new Set([this.node(pts[0]), this.node(pts[pts.length - 1])]);
    let c = 0;
    let prev = -1;
    for (let k = 0; k + 1 < pts.length; k++) {
      const a = pts[k], b = pts[k + 1];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      const na = this.node(a), nb = this.node(b);
      // On the grid only if both ends are on one grid row or column (else the steps below never meet)
      const horizontal = na >= 0 && nb >= 0 && Math.floor(na / this.nx) === Math.floor(nb / this.nx);
      const vertical = na >= 0 && nb >= 0 && na % this.nx === nb % this.nx;
      if (!horizontal && !vertical) {
        // Off the grid (a slanted wire): sample how much of it runs over parts
        const steps = Math.max(1, Math.ceil(len / 2));
        let m = 0;
        for (let t = 0; t < steps; t++) {
          const f = (t + 0.5) / steps;
          m += this.mulAt(a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f);
        }
        const slanted = Math.abs(b.x - a.x) > 0.6 && Math.abs(b.y - a.y) > 0.6;
        c += (len * m) / steps + (slanted ? DIAGONAL : 0);
        prev = -1;
        continue;
      }
      if (na === nb) continue;
      const d = horizontal ? (nb > na ? 0 : 2) : nb > na ? 1 : 3;
      if (prev >= 0 && prev !== d) c += BEND;
      prev = d;
      const step = d === 0 ? 1 : d === 2 ? -1 : d === 1 ? this.nx : -this.nx;
      for (let n = na; n !== nb; n += step) c += this.stepCost(n, d, n + step, ends);
    }
    return c;
  }
}

/** Drop repeated points and points in the middle of a straight run. */
export function simplify(pts: Point[]): Point[] {
  const out: Point[] = [];
  for (const p of pts) {
    const last = out[out.length - 1];
    if (last && Math.abs(last.x - p.x) < 0.01 && Math.abs(last.y - p.y) < 0.01) continue;
    if (out.length >= 2) {
      const q = out[out.length - 2];
      const collinear =
        (Math.abs(q.x - last.x) < 0.01 && Math.abs(last.x - p.x) < 0.01) ||
        (Math.abs(q.y - last.y) < 0.01 && Math.abs(last.y - p.y) < 0.01);
      if (collinear) out.pop();
    }
    out.push(p);
  }
  return out;
}

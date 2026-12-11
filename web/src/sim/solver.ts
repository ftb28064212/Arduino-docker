/**
 * A small DC circuit solver based on Modified Nodal Analysis using only
 * conductances and current sources (every voltage source is modelled as a
 * Norton equivalent: an ideal voltage behind a small resistance).
 *
 * The matrix is dense, which is fine for hobby circuits (tens of nodes).
 * Because the same circuit topology is solved over and over again (only the
 * source values change when a pin toggles), LU factorisations are cached by a
 * hash of the conductance stamps, so most solves are a cheap O(n²)
 * forward/back substitution.
 */

/** Pseudo node index for the global 0 V reference. */
export const GROUND = -1;

const GMIN = 1e-9;

interface LU {
  n: number;
  lu: Float64Array;
  perm: Int32Array;
}

const f64 = new Float64Array(1);
const u32 = new Uint32Array(f64.buffer);

export class Solver {
  n = 0;
  private gStamps: number[] = [];
  private rhs = new Float64Array(0);
  private cache = new Map<number, LU>();
  private hash = 0;
  voltages = new Float64Array(0);

  setNodeCount(n: number) {
    this.n = n;
    this.rhs = new Float64Array(n);
    this.voltages = new Float64Array(n);
    this.cache.clear();
  }

  begin() {
    this.gStamps.length = 0;
    this.rhs.fill(0);
    this.hash = 0x811c9dc5 ^ this.n;
  }

  private mix(x: number) {
    this.hash = Math.imul(this.hash ^ x, 0x01000193) >>> 0;
  }

  /** Add `g` to matrix entry (row, col); entries on GROUND are dropped. */
  private entry(row: number, col: number, g: number) {
    if (row < 0 || col < 0) return;
    this.gStamps.push(row, col, g);
    f64[0] = g;
    this.mix(row);
    this.mix(col);
    this.mix(u32[0]);
    this.mix(u32[1]);
  }

  /** Conductance g (siemens) between nodes a and b (either may be GROUND). */
  conductance(a: number, b: number, g: number) {
    if (a === b || !(g > 0)) return;
    this.entry(a, a, g);
    this.entry(b, b, g);
    this.entry(a, b, -g);
    this.entry(b, a, -g);
  }

  /**
   * Voltage-controlled current source: a current gm * (V(cp) - V(cn)) flows
   * into the element at node `op` and out of it at node `on`.
   */
  vccs(op: number, on: number, cp: number, cn: number, gm: number) {
    if (!(gm > 0)) return;
    this.entry(op, cp, gm);
    this.entry(op, cn, -gm);
    this.entry(on, cp, -gm);
    this.entry(on, cn, gm);
  }

  /** Inject current i (amps) into node a, drawing it from node b. */
  current(a: number, b: number, i: number) {
    if (a >= 0) this.rhs[a] += i;
    if (b >= 0) this.rhs[b] -= i;
  }

  /** Ideal voltage v (relative to ground) behind conductance g, attached to node a. */
  source(a: number, v: number, g: number) {
    if (a < 0) return;
    this.conductance(a, GROUND, g);
    this.rhs[a] += v * g;
  }

  solve(): Float64Array {
    const n = this.n;
    if (n === 0) return this.voltages;
    let lu = this.cache.get(this.hash);
    if (!lu) {
      lu = this.factor();
      if (this.cache.size > 256) this.cache.clear();
      this.cache.set(this.hash, lu);
    }
    const { perm } = lu;
    const m = lu.lu;
    const x = this.voltages;
    // Forward substitution (L has unit diagonal)
    for (let i = 0; i < n; i++) {
      let s = this.rhs[perm[i]];
      const row = i * n;
      for (let j = 0; j < i; j++) s -= m[row + j] * x[j];
      x[i] = s;
    }
    // Back substitution
    for (let i = n - 1; i >= 0; i--) {
      let s = x[i];
      const row = i * n;
      for (let j = i + 1; j < n; j++) s -= m[row + j] * x[j];
      x[i] = s / m[row + i];
    }
    return x;
  }

  private factor(): LU {
    const n = this.n;
    const a = new Float64Array(n * n);
    for (let i = 0; i < n; i++) a[i * n + i] = GMIN;
    const s = this.gStamps;
    for (let k = 0; k < s.length; k += 3) a[s[k] * n + s[k + 1]] += s[k + 2];
    const perm = new Int32Array(n);
    for (let i = 0; i < n; i++) perm[i] = i;
    for (let k = 0; k < n; k++) {
      // Partial pivoting
      let max = Math.abs(a[k * n + k]);
      let pr = k;
      for (let i = k + 1; i < n; i++) {
        const v = Math.abs(a[i * n + k]);
        if (v > max) {
          max = v;
          pr = i;
        }
      }
      if (pr !== k) {
        for (let j = 0; j < n; j++) {
          const t = a[k * n + j];
          a[k * n + j] = a[pr * n + j];
          a[pr * n + j] = t;
        }
        const t = perm[k];
        perm[k] = perm[pr];
        perm[pr] = t;
      }
      const pivot = a[k * n + k] || 1e-30;
      a[k * n + k] = pivot;
      for (let i = k + 1; i < n; i++) {
        const f = a[i * n + k] / pivot;
        if (f === 0) continue;
        a[i * n + k] = f;
        for (let j = k + 1; j < n; j++) a[i * n + j] -= f * a[k * n + j];
      }
    }
    return { n, lu: a, perm };
  }
}

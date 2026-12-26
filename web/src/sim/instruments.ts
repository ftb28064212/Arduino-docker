/**
 * Test instruments: a digital voltmeter and a two-channel oscilloscope.
 * Both record the voltage at every solution of the circuit, which happens at
 * the exact CPU cycle of every pin change (and every 20 µs while capacitors
 * settle), so traces are exact step waveforms rather than sampled ones.
 */
import type { ModelFactory, SimModel } from './model';

// ------------------------------------------------------------------ voltmeter

/** Time-weighted average of a step signal: what a DMM's integrating converter reads. */
class Integrator {
  private value = 0;
  private since = 0;
  private sum = 0;
  private sumSq = 0;
  private start = -1;
  set(value: number, t: number) {
    this.advance(t);
    this.value = value;
  }
  private advance(t: number) {
    if (this.start < 0) {
      this.start = this.since = t;
      return;
    }
    const dt = t - this.since;
    this.sum += this.value * dt;
    this.sumSq += this.value * this.value * dt;
    this.since = t;
  }
  /** Mean and AC RMS since the last read, once at least `period` has passed (else null). */
  read(t: number, period: number): { mean: number; rms: number } | null {
    this.advance(t);
    const span = t - this.start;
    if (span < period) return null;
    const mean = this.sum / span;
    const rms = Math.sqrt(Math.max(0, this.sumSq / span - mean * mean));
    this.start = t;
    this.sum = this.sumSq = 0;
    return { mean, rms };
  }
  get instant() {
    return this.value;
  }
}

/** Handheld digital voltmeter: 10 MΩ input; DC reading updated about 4 times a second, AC once a second. */
export const voltmeterModel: ModelFactory = (el, part, ctx) => {
  const v = ctx.node('V');
  const com = ctx.node('COM');
  const wired = ctx.connected('V') && ctx.connected('COM');
  const integ = new Integrator();
  let shown: number | null = null;
  const model: SimModel = {
    stamp: (s) => s.conductance(v, com, 1e-7),
    update(sol, t) {
      integ.set(sol[v] - sol[com], t);
    },
    frame(t) {
      const ac = part.props.mode === 'ac';
      // DC settles in a quarter second; AC (true RMS of the varying part) averages over a second
      const r = integ.read(t, ac ? 1 : 0.25);
      if (r) shown = ac ? r.rms : r.mean;
      else if (shown === null) shown = ac ? 0 : integ.instant; // first frames: show something straight away
      el.reading = { value: wired ? shown : 0, mode: ac ? 'ac' : 'dc' };
    },
    readings: () => [['Reading', `${(shown ?? 0).toFixed(3)} V`]],
    dispose() {
      el.reading = null;
    },
  };
  return model;
};

// ------------------------------------------------------------------ oscilloscope

/** Recorded step waveform of two channels: a value holds until the next sample. */
export class Trace {
  readonly cap: number;
  readonly t: Float64Array;
  readonly a: Float32Array;
  readonly b: Float32Array;
  private start = 0;
  length = 0;
  constructor(cap = 1 << 18) {
    this.cap = cap;
    this.t = new Float64Array(cap);
    this.a = new Float32Array(cap);
    this.b = new Float32Array(cap);
  }
  /** Physical slot of the i-th oldest sample. */
  slot(i: number) {
    return (this.start + i) % this.cap;
  }
  push(t: number, a: number, b: number) {
    if (this.length) {
      const last = this.slot(this.length - 1);
      if (Math.abs(this.a[last] - a) < 1e-4 && Math.abs(this.b[last] - b) < 1e-4) return;
      if (t <= this.t[last]) {
        // Several solutions at the same instant: keep the final one
        this.a[last] = a;
        this.b[last] = b;
        return;
      }
    }
    let i: number;
    if (this.length < this.cap) i = this.slot(this.length++);
    else {
      i = this.start;
      this.start = (this.start + 1) % this.cap;
    }
    this.t[i] = t;
    this.a[i] = a;
    this.b[i] = b;
  }
  /** Index (oldest = 0) of the last sample at or before time `t`, or -1. */
  indexAt(t: number) {
    let lo = 0;
    let hi = this.length - 1;
    if (hi < 0 || this.t[this.slot(0)] > t) return -1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (this.t[this.slot(mid)] <= t) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  }
}

export interface ScopeSettings {
  /** Seconds per division (10 divisions across). */
  timebase: number;
  /** auto: trigger on CH1 rising, free-run when there is none; normal: hold the last triggered sweep; roll: no trigger. */
  trigger: 'auto' | 'normal' | 'roll';
  level: number;
}

export interface ChannelStats {
  min: number;
  max: number;
  avg: number;
  /** Hz, or 0 when no period was seen. */
  freq: number;
}

export interface ScopeView {
  /** Per column: min and max of each channel (NaN where there is no data). */
  min1: Float32Array;
  max1: Float32Array;
  min2: Float32Array;
  max2: Float32Array;
  /** Start of the sweep (seconds of simulated time). */
  start: number;
  triggered: boolean;
  waiting: boolean;
  ch1: ChannelStats | null;
  ch2: ChannelStats | null;
}

const PRE_TRIGGER_DIVS = 1;

/** Find the latest rising crossing of `level` on CH1 that still has a full sweep after it. */
function findTrigger(trace: Trace, now: number, s: ScopeSettings) {
  const window = 10 * s.timebase;
  const latest = now - (10 - PRE_TRIGGER_DIVS) * s.timebase;
  const oldest = latest - Math.max(2 * window, 0.2);
  let i = trace.indexAt(latest);
  for (; i > 0; i--) {
    const cur = trace.slot(i);
    if (trace.t[cur] < oldest) break;
    const prev = trace.slot(i - 1);
    if (trace.a[prev] < s.level && trace.a[cur] >= s.level) return trace.t[cur];
  }
  return null;
}

function stats(trace: Trace, ch: 'a' | 'b', from: number, to: number): ChannelStats | null {
  const values = trace[ch];
  let i = trace.indexAt(from);
  if (i < 0) {
    if (!trace.length || trace.t[trace.slot(0)] > to) return null;
    i = 0;
    from = trace.t[trace.slot(0)];
  }
  let min = Infinity;
  let max = -Infinity;
  let sum = 0;
  let k = i;
  for (; k < trace.length; k++) {
    const sl = trace.slot(k);
    const t0 = Math.max(from, trace.t[sl]);
    if (t0 >= to) break;
    const t1 = k + 1 < trace.length ? Math.min(to, trace.t[trace.slot(k + 1)]) : to;
    const v = values[sl];
    if (v < min) min = v;
    if (v > max) max = v;
    sum += v * Math.max(0, t1 - t0);
  }
  if (min === Infinity) return null;
  // Frequency: rising crossings of the mid level, with 10% hysteresis
  let freq = 0;
  const pp = max - min;
  if (pp > 0.05) {
    const hi = min + pp * 0.6;
    const lo = min + pp * 0.4;
    let armed = false;
    let first = -1;
    let last = -1;
    let n = 0;
    for (let j = i; j < k; j++) {
      const sl = trace.slot(j);
      const v = values[sl];
      if (v <= lo) armed = true;
      else if (armed && v >= hi) {
        armed = false;
        const t = trace.t[sl];
        if (first < 0) first = t;
        last = t;
        n++;
      }
    }
    if (n >= 2 && last > first) freq = (n - 1) / (last - first);
  }
  return { min, max, avg: sum / Math.max(1e-12, to - from), freq };
}

/** What the screen shows at time `now`: `cols` columns across the sweep. */
export function scopeView(trace: Trace, now: number, s: ScopeSettings, cols: number, held: { start: number | null }): ScopeView {
  const window = 10 * s.timebase;
  let start = now - window;
  let triggered = false;
  let waiting = false;
  if (s.trigger !== 'roll') {
    const tc = findTrigger(trace, now, s);
    if (tc !== null) {
      start = tc - PRE_TRIGGER_DIVS * s.timebase;
      triggered = true;
      held.start = start;
    } else if (s.trigger === 'normal') {
      if (held.start !== null) start = held.start;
      else waiting = true;
    }
  }
  const view: ScopeView = {
    min1: new Float32Array(cols).fill(NaN),
    max1: new Float32Array(cols).fill(NaN),
    min2: new Float32Array(cols).fill(NaN),
    max2: new Float32Array(cols).fill(NaN),
    start,
    triggered,
    waiting,
    ch1: null,
    ch2: null,
  };
  if (waiting || !trace.length) return view;
  const end = Math.min(now, start + window);
  const dtCol = window / cols;
  let k = trace.indexAt(start);
  for (let c = 0; c < cols; c++) {
    const c0 = start + c * dtCol;
    const c1 = c0 + dtCol;
    if (c0 >= end) break;
    // Value holding at the column start, then every sample inside it
    while (k + 1 < trace.length && trace.t[trace.slot(k + 1)] <= c0) k++;
    if (k < 0) {
      if (trace.t[trace.slot(0)] >= c1) continue;
      k = 0;
    }
    let lo1 = trace.a[trace.slot(k)];
    let hi1 = lo1;
    let lo2 = trace.b[trace.slot(k)];
    let hi2 = lo2;
    let j = k + 1;
    for (; j < trace.length; j++) {
      const sl = trace.slot(j);
      if (trace.t[sl] >= Math.min(c1, end)) break;
      const a = trace.a[sl];
      const b = trace.b[sl];
      if (a < lo1) lo1 = a;
      if (a > hi1) hi1 = a;
      if (b < lo2) lo2 = b;
      if (b > hi2) hi2 = b;
    }
    view.min1[c] = lo1;
    view.max1[c] = hi1;
    view.min2[c] = lo2;
    view.max2[c] = hi2;
    k = j - 1;
  }
  view.ch1 = stats(trace, 'a', start, end);
  view.ch2 = stats(trace, 'b', start, end);
  return view;
}

export const TIMEBASES = [10e-6, 20e-6, 50e-6, 100e-6, 200e-6, 500e-6, 1e-3, 2e-3, 5e-3, 10e-3, 20e-3, 50e-3, 100e-3, 200e-3, 500e-3, 1];
export const VOLTS_PER_DIV = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100];

/** Two-channel oscilloscope with 1 MΩ inputs, measured against its GND clip (or circuit ground). */
export const oscilloscopeModel: ModelFactory = (el, part, ctx) => {
  const ch1 = ctx.node('CH1');
  const ch2 = ctx.node('CH2');
  const gnd = ctx.node('GND');
  const on1 = ctx.connected('CH1');
  const on2 = ctx.connected('CH2');
  const gndWired = ctx.connected('GND');
  const trace = new Trace();
  const held = { start: null as number | null };
  let now = 0;
  const model: SimModel = {
    stamp(s) {
      s.conductance(ch1, gnd, 1e-6);
      s.conductance(ch2, gnd, 1e-6);
    },
    update(v, t) {
      const ref = gndWired ? v[gnd] : 0;
      trace.push(t, on1 ? v[ch1] - ref : 0, on2 ? v[ch2] - ref : 0);
      now = t;
    },
    frame(t) {
      now = Math.max(now, t);
      const settings: ScopeSettings = {
        timebase: Number(part.props.timebase) || 1e-3,
        trigger: part.props.trigger ?? 'auto',
        level: Number(part.props.level ?? 2.5),
      };
      el.show({ view: scopeView(trace, now, settings, el.columns ?? 200, held), on1, on2 });
    },
  };
  return model;
};

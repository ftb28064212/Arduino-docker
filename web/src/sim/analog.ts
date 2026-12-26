import { t as tr } from '../i18n';
import type { ModelFactory, SimModel } from './model';
import { GROUND, type Solver } from './solver';
import { amps as fmtAmps, volts, watts } from './format';

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Fixed time step used to integrate capacitors (seconds). */
export const TIME_STEP = 20e-6;

const G_CLOSED = 100; // 10 mΩ closed contact
const amps = (i: number) => (Math.abs(i) < 1 ? `${(i * 1000).toFixed(0)} mA` : `${i.toFixed(2)} A`);

// ------------------------------------------------------------------ capacitors

/**
 * Backward-Euler companion model: conductance C/h in parallel with a current
 * source that holds the voltage of the previous time step.
 */
export const capacitorModel =
  (polarized: boolean): ModelFactory =>
  (_el, part, ctx) => {
    const a = ctx.node(polarized ? '+' : '1');
    const b = ctx.node(polarized ? '-' : '2');
    const c = Math.max(1e-13, Number(part.props.value) || 1e-6);
    const rated = Number(part.props.rating) || 0;
    const g = c / TIME_STEP;
    let vPrev = 0;
    let vNow = 0;
    const model: SimModel = {
      transient: true,
      stamp(s) {
        s.conductance(a, b, g);
        s.current(a, b, g * vPrev);
      },
      update(v) {
        vNow = v[a] - v[b];
      },
      step(v) {
        const next = v[a] - v[b];
        const change = Math.abs(next - vPrev);
        vPrev = next;
        return change;
      },
      frame() {
        if (polarized && vNow < -0.5) model.warning = tr('Electrolytic capacitor is reverse-biased ({v} V). Connect + to the higher voltage.', { v: vNow.toFixed(1) });
        else if (rated && Math.abs(vNow) > rated) model.warning = tr("{v} V exceeds the capacitor's {rated} V rating.", { v: Math.abs(vNow).toFixed(1), rated });
        else model.warning = undefined;
      },
    };
    return model;
  };

// ------------------------------------------------------------------ diodes

/** Piece-wise linear diode with optional reverse breakdown (Zener). */
export class PwlDiode {
  /** 0 = off, 1 = forward, 2 = reverse breakdown */
  state = 0;
  constructor(
    public a: number,
    public c: number,
    public vf: number,
    public rs: number,
    public vz = 0,
    public rz = 2,
  ) {}
  stamp(s: Solver) {
    if (this.state === 1) {
      s.conductance(this.a, this.c, 1 / this.rs);
      s.current(this.a, this.c, this.vf / this.rs);
    } else if (this.state === 2) {
      s.conductance(this.a, this.c, 1 / this.rz);
      s.current(this.c, this.a, this.vz / this.rz);
    }
  }
  check(v: Float64Array) {
    const vd = v[this.a] - v[this.c];
    let next = this.state;
    if (this.state === 0) {
      if (vd > this.vf + 1e-3) next = 1;
      else if (this.vz > 0 && -vd > this.vz + 1e-3) next = 2;
    } else if (this.state === 1) {
      if (vd < this.vf - 1e-6) next = 0;
    } else if (-vd < this.vz - 1e-6) next = 0;
    if (next === this.state) return false;
    this.state = next;
    return true;
  }
  /** Current from anode to cathode (negative in breakdown). */
  current(v: Float64Array) {
    const vd = v[this.a] - v[this.c];
    if (this.state === 1) return (vd - this.vf) / this.rs;
    if (this.state === 2) return (vd + this.vz) / this.rz;
    return 0;
  }
}

export const DIODES: Record<string, { label: string; vf: number; rs: number; max: number; style: 'glass' | 'black' }> = {
  '1N4148': { label: '1N4148 (signal)', vf: 0.65, rs: 1.5, max: 0.3, style: 'glass' },
  '1N4007': { label: '1N4007 (rectifier, 1 A)', vf: 0.7, rs: 0.08, max: 1, style: 'black' },
  '1N5819': { label: '1N5819 (Schottky, 1 A)', vf: 0.3, rs: 0.08, max: 1, style: 'black' },
};

function diodeModelFor(d: PwlDiode, maxCurrent: number, name: string): SimModel {
  let peak = 0;
  let now = 0;
  const model: SimModel = {
    stamp: (s) => d.stamp(s),
    check: (v) => d.check(v),
    update(v) {
      now = d.current(v);
      peak = Math.max(peak, Math.abs(now));
    },
    readings: () => [['Current', fmtAmps(now)]],
    frame() {
      model.warning = peak > maxCurrent ? tr('{i} through the {name} (max {max}).', { i: amps(peak), name, max: amps(maxCurrent) }) : undefined;
      peak = 0;
    },
  };
  return model;
}

export const diodeModel: ModelFactory = (_el, part, ctx) => {
  const spec = DIODES[part.props.model] ?? DIODES['1N4148'];
  return diodeModelFor(new PwlDiode(ctx.node('A'), ctx.node('C'), spec.vf, spec.rs), spec.max, part.props.model);
};

export const zenerModel: ModelFactory = (_el, part, ctx) => {
  const vz = Number(part.props.voltage) || 5.1;
  return diodeModelFor(new PwlDiode(ctx.node('A'), ctx.node('C'), 0.7, 0.5, vz, 2), 0.2, tr('{v} V Zener', { v: vz }));
};

// ------------------------------------------------------------------ transistors

export const BJTS: Record<string, { label: string; beta: number; vbe: number; vsat: number; maxIc: number; pkg: 'TO-92' | 'TO-220'; pins: string[] }> = {
  '2N2222': { label: '2N2222 (NPN, 800 mA)', beta: 150, vbe: 0.7, vsat: 0.15, maxIc: 0.8, pkg: 'TO-92', pins: ['E', 'B', 'C'] },
  '2N3904': { label: '2N3904 (NPN, 200 mA)', beta: 150, vbe: 0.7, vsat: 0.15, maxIc: 0.2, pkg: 'TO-92', pins: ['E', 'B', 'C'] },
  TIP120: { label: 'TIP120 (NPN Darlington, 5 A)', beta: 1000, vbe: 1.4, vsat: 0.9, maxIc: 5, pkg: 'TO-220', pins: ['B', 'C', 'E'] },
  '2N3906': { label: '2N3906 (PNP, 200 mA)', beta: 150, vbe: 0.7, vsat: 0.15, maxIc: 0.2, pkg: 'TO-92', pins: ['E', 'B', 'C'] },
  TIP125: { label: 'TIP125 (PNP Darlington, 5 A)', beta: 1000, vbe: 1.4, vsat: 0.9, maxIc: 5, pkg: 'TO-220', pins: ['B', 'C', 'E'] },
};

/**
 * Piece-wise linear bipolar transistor with three regions: cut-off, active
 * (Ic = β·Ib) and saturation (Vce = Vce(sat)). PNP devices use mirrored
 * polarities.
 */
export const bjtModel =
  (pnp: boolean): ModelFactory =>
  (_el, part, ctx) => {
    const spec = BJTS[part.props.model] ?? BJTS[pnp ? '2N3906' : '2N2222'];
    const b = ctx.node('B');
    const c = ctx.node('C');
    const e = ctx.node('E');
    // Junction "anode/cathode" and collector-emitter current direction
    const [ja, jc] = pnp ? [e, b] : [b, e];
    const [hi, lo] = pnp ? [e, c] : [c, e];
    const gbe = 1 / 5; // base-emitter dynamic resistance (5 Ω)
    const gsat = 1 / 0.2;
    let state: 'off' | 'active' | 'sat' = 'off';
    let ib = 0;
    let ic = 0;
    let peakIb = 0;
    let peakIc = 0;
    const model: SimModel = {
      stamp(s) {
        if (state === 'off') return;
        s.conductance(ja, jc, gbe);
        s.current(ja, jc, spec.vbe * gbe);
        if (state === 'active') {
          const gm = spec.beta * gbe;
          s.vccs(hi, lo, ja, jc, gm);
          s.current(hi, lo, gm * spec.vbe);
        } else {
          s.conductance(hi, lo, gsat);
          s.current(hi, lo, spec.vsat * gsat);
        }
      },
      check(v) {
        const vj = v[ja] - v[jc];
        const vce = v[hi] - v[lo];
        const base = (vj - spec.vbe) * gbe;
        let next = state;
        if (state === 'off') {
          if (vj > spec.vbe + 1e-3) next = 'active';
        } else if (base < -1e-9) {
          next = 'off';
        } else if (state === 'active') {
          if (vce < spec.vsat - 1e-4) next = 'sat';
        } else if ((vce - spec.vsat) * gsat > spec.beta * base + 1e-6) {
          next = 'active';
        }
        if (next === state) return false;
        state = next;
        return true;
      },
      update(v) {
        if (state === 'off') {
          ib = ic = 0;
        } else {
          ib = Math.max(0, (v[ja] - v[jc] - spec.vbe) * gbe);
          ic = state === 'active' ? spec.beta * ib : Math.max(0, (v[hi] - v[lo] - spec.vsat) * gsat);
        }
        peakIb = Math.max(peakIb, ib);
        peakIc = Math.max(peakIc, ic);
      },
      frame() {
        if (peakIb > 0.05) model.warning = tr('Base current is {i}. Add a base resistor (e.g. 1 kΩ).', { i: amps(peakIb) });
        else if (peakIc > spec.maxIc) model.warning = tr('Collector current {i} exceeds the {model} rating ({max}).', { i: amps(peakIc), model: part.props.model, max: amps(spec.maxIc) });
        else model.warning = undefined;
        peakIb = ib;
        peakIc = ic;
      },
    };
    return model;
  };

export const MOSFETS: Record<string, { label: string; vth: number; ron: number; maxId: number; pkg: 'TO-92' | 'TO-220'; pins: string[] }> = {
  '2N7000': { label: '2N7000 (N, 200 mA)', vth: 2.1, ron: 2.5, maxId: 0.2, pkg: 'TO-92', pins: ['S', 'G', 'D'] },
  IRLZ44N: { label: 'IRLZ44N (N, logic level, 47 A)', vth: 1.5, ron: 0.03, maxId: 47, pkg: 'TO-220', pins: ['G', 'D', 'S'] },
  BS250: { label: 'BS250 (P, 230 mA)', vth: 2.0, ron: 10, maxId: 0.23, pkg: 'TO-92', pins: ['D', 'G', 'S'] },
  IRF9540N: { label: 'IRF9540N (P, 23 A)', vth: 3.0, ron: 0.12, maxId: 23, pkg: 'TO-220', pins: ['G', 'D', 'S'] },
};

/**
 * MOSFET as a voltage-controlled resistor: off below Vth, fully on (Rds(on))
 * 2.5 V above it, linear in between (quantised so solutions can be cached).
 * Includes the body diode.
 */
export const mosfetModel =
  (pChannel: boolean): ModelFactory =>
  (_el, part, ctx) => {
    const spec = MOSFETS[part.props.model] ?? MOSFETS[pChannel ? 'BS250' : '2N7000'];
    const g = ctx.node('G');
    const d = ctx.node('D');
    const s = ctx.node('S');
    const body = pChannel ? new PwlDiode(d, s, 0.7, 0.05) : new PwlDiode(s, d, 0.7, 0.05);
    let level = 0;
    let id = 0;
    let peak = 0;
    const levelFor = (v: Float64Array) => {
      const vgs = pChannel ? v[s] - v[g] : v[g] - v[s];
      return Math.round(Math.min(1, Math.max(0, (vgs - spec.vth) / 2.5)) * 20) / 20;
    };
    const model: SimModel = {
      stamp(solver) {
        body.stamp(solver);
        if (level > 0) solver.conductance(d, s, level / spec.ron);
      },
      check(v) {
        let changed = body.check(v);
        const next = levelFor(v);
        if (next !== level) {
          level = next;
          changed = true;
        }
        return changed;
      },
      update(v) {
        id = Math.abs(((v[d] - v[s]) * level) / spec.ron);
        peak = Math.max(peak, id);
      },
      frame() {
        model.warning = peak > spec.maxId ? tr('Drain current {i} exceeds the {model} rating ({max}).', { i: amps(peak), model: part.props.model, max: amps(spec.maxId) }) : undefined;
        peak = id;
      },
    };
    return model;
  };

// ------------------------------------------------------------------ power

export const BATTERIES: Record<string, { volts: (p: Record<string, any>) => number; r: (p: Record<string, any>) => number }> = {
  '9V': { volts: () => 9, r: () => 1.5 },
  coin: { volts: () => 3, r: () => 15 },
  AA: { volts: (p) => 1.5 * (Number(p.cells) || 2), r: (p) => 0.15 * (Number(p.cells) || 2) },
};

/** Battery: ideal voltage with internal resistance between + and -. */
export const batteryModel: ModelFactory = (_el, part, ctx) => {
  const spec = BATTERIES[part.props.kind] ?? BATTERIES['9V'];
  const p = ctx.node('+');
  const m = ctx.node('-');
  const volts = spec.volts(part.props);
  const g = 1 / spec.r(part.props);
  let current = 0;
  const model: SimModel = {
    stamp(s) {
      s.conductance(p, m, g);
      s.current(p, m, volts * g);
    },
    update(v) {
      current = (volts - (v[p] - v[m])) * g;
    },
    readings: () => [['Current', fmtAmps(current)]],
    frame() {
      model.warning = current > (volts * g) / 2 ? tr('The battery is short-circuited ({i}).', { i: amps(current) }) : undefined;
    },
  };
  return model;
};

/**
 * Bench power supply, adjustable while running, with a current limit:
 * constant-voltage until the load draws more than the limit, then
 * constant-current.
 */
export const powerSupplyModel: ModelFactory = (el, part, ctx) => {
  const p = ctx.node('+');
  const m = ctx.node('-');
  const g = 1 / 0.01;
  let limited = false;
  let volts = 0;
  let current = 0;
  const setpoint = () => Math.min(12, Math.max(1, Number(part.props.voltage) || 5));
  const limit = () => Math.max(0.01, Number(part.props.currentLimit) || 1);
  return {
    stamp(s) {
      if (limited) s.current(p, m, limit());
      else {
        s.conductance(p, m, g);
        s.current(p, m, setpoint() * g);
      }
    },
    check(v) {
      const out = v[p] - v[m];
      if (!limited && (setpoint() - out) * g > limit()) {
        limited = true;
        return true;
      }
      if (limited && out > setpoint()) {
        limited = false;
        return true;
      }
      return false;
    },
    update(v) {
      volts = v[p] - v[m];
      current = limited ? limit() : (setpoint() - volts) * g;
    },
    readings: () => [
      ['Current', fmtAmps(Math.max(0, current))],
      ['Mode', limited ? tr('current limit (CC)') : tr('constant voltage')],
    ],
    frame() {
      el.reading = { v: Math.max(0, volts), i: Math.max(0, current), limited };
    },
    dispose() {
      el.reading = null;
    },
  };
};

// ------------------------------------------------------------------ DC-DC converters

export interface ConverterSpec {
  kind: 'buck' | 'boost';
  /** Input voltage range */
  vinMin: number;
  vinMax: number;
  /** Adjustable output range */
  voutMin: number;
  voutMax: number;
  /** Most output current before it limits */
  iMax: number;
  efficiency: number;
  /** Buck: least headroom between input and output. Boost: diode drop when it can't boost. */
  drop: number;
}

export const CONVERTERS: Record<string, ConverterSpec> = {
  // LM2596 module
  buck: { kind: 'buck', vinMin: 4.5, vinMax: 40, voutMin: 1.25, voutMax: 35, iMax: 3, efficiency: 0.88, drop: 1.5 },
  // MT3608 module
  boost: { kind: 'boost', vinMin: 2, vinMax: 24, voutMin: 5, voutMax: 28, iMax: 2, efficiency: 0.9, drop: 0.4 },
};

/**
 * Switching DC-DC converter module (buck or boost), averaged: the output is a
 * regulated voltage behind a small resistance (constant current above the
 * limit), and the input draws the output power divided by the efficiency.
 * IN− and OUT− are the same node, as on the real modules.
 */
export const converterModel =
  (spec: ConverterSpec): ModelFactory =>
  (el, part, ctx) => {
    const inP = ctx.node('IN+');
    const inM = ctx.node('IN-');
    const outP = ctx.node('OUT+');
    const outM = ctx.node('OUT-');
    const G_OUT = 1 / 0.02;
    const IQ = 0.005; // quiescent input current
    let vin = 0;
    let iin = 0;
    let limited = false;
    let on = false;
    let state = { vin: 0, vout: 0, iin: 0, iout: 0 };
    const setpoint = () => clamp(Number(part.props.voltage) || spec.voutMin, spec.voutMin, spec.voutMax);
    /** Output voltage the converter regulates to at this input voltage. */
    const target = () => {
      const set = setpoint();
      if (spec.kind === 'buck') return Math.max(0, Math.min(set, vin - spec.drop));
      return Math.max(set, vin - spec.drop); // a boost converter can't step down: it passes the input through its diode
    };
    const outCurrent = (v: Float64Array) => (limited ? spec.iMax : (target() - (v[outP] - v[outM])) * G_OUT);
    const model: SimModel = {
      stamp(s) {
        s.conductance(outP, outM, 1e-6); // feedback divider: keeps the output defined while off
        if (on) {
          if (limited) s.current(outP, outM, spec.iMax);
          else {
            s.conductance(outP, outM, G_OUT);
            s.current(outP, outM, target() * G_OUT);
          }
        }
        // Input: current drawn from IN+ back to IN−
        if (iin > 0) s.current(inM, inP, iin);
      },
      check(v) {
        let changed = false;
        const newVin = v[inP] - v[inM];
        const nowOn = on ? newVin > spec.vinMin - 0.2 : newVin >= spec.vinMin;
        if (nowOn !== on) {
          on = nowOn;
          limited = false;
          changed = true;
        }
        if (Math.abs(newVin - vin) > 0.005) {
          vin = newVin;
          changed = true;
        }
        if (on) {
          const vout = v[outP] - v[outM];
          if (!limited && (target() - vout) * G_OUT > spec.iMax) {
            limited = true;
            changed = true;
          } else if (limited && vout > target()) {
            limited = false;
            changed = true;
          }
        }
        // Input current from the output power (iterated with the rest of the circuit)
        const iout = on ? Math.max(0, outCurrent(v)) : 0;
        const vo = Math.max(0, v[outP] - v[outM]);
        const want = on ? IQ + (vo * iout) / (spec.efficiency * Math.max(vin, spec.vinMin - 0.2)) : 0;
        if (Math.abs(want - iin) > 0.0005 + 0.01 * want) {
          iin = want;
          changed = true;
        }
        return changed;
      },
      update(v) {
        state = {
          vin: v[inP] - v[inM],
          vout: v[outP] - v[outM],
          iin,
          iout: on ? Math.max(0, outCurrent(v)) : 0,
        };
      },
      readings: () => [
        ['Input', `${volts(state.vin)} · ${fmtAmps(state.iin)}`],
        ['Output', `${volts(state.vout)} · ${fmtAmps(state.iout)}`],
        ['Power out', watts(state.vout * state.iout)],
      ],
      frame() {
        el.reading = { vout: state.vout, on };
        const vinNow = state.vin;
        model.warning =
          vinNow > spec.vinMax
            ? tr("Input {v} V is above this module's {max} V maximum.", { v: vinNow.toFixed(1), max: spec.vinMax })
            : on && limited
              ? tr('Overloaded: the output is limited to {max} A.', { max: spec.iMax })
              : on && spec.kind === 'buck' && setpoint() > vinNow - spec.drop
                ? tr('The input must be at least {drop} V above the output to regulate (set {v} V).', { drop: spec.drop, v: setpoint().toFixed(2) })
                : on && spec.kind === 'boost' && setpoint() < vinNow
                  ? tr("A boost converter can't step down: the output follows the input (set it above {v} V).", { v: vinNow.toFixed(1) })
                  : undefined;
      },
      dispose() {
        el.reading = null;
      },
    };
    return model;
  };

// ------------------------------------------------------------------ relays

/**
 * 5 V relay module (active HIGH): the module's driver transistor energises the
 * coil (about 70 mA from VCC) while IN is HIGH. COM connects to NO when
 * energised and to NC otherwise; the contacts move ~5 ms after the coil.
 */
export const relayModuleModel: ModelFactory = (el, part, ctx) => {
  const vcc = ctx.node('VCC');
  const gnd = ctx.node('GND');
  const inp = ctx.node('IN');
  const com = ctx.node('COM');
  const no = ctx.node('NO');
  const nc = ctx.node('NC');
  const activeLow = part.props.trigger === 'low';
  let peak = 0; // contact current since the last frame
  let coil = false;
  let contacts = false;
  let pending = false;
  const model: SimModel = {
    stamp(s) {
      s.conductance(inp, activeLow ? vcc : gnd, 1 / 10000); // input divider / pull
      if (coil) s.conductance(vcc, gnd, 1 / 70);
      s.conductance(com, contacts ? no : nc, G_CLOSED);
    },
    check(v) {
      const supply = v[vcc] - v[gnd];
      const level = v[inp] - v[gnd];
      const on = supply > 3.5 && (activeLow ? level < 1.5 : level > 2.0);
      if (on === coil) return false;
      coil = on;
      if (!pending) {
        pending = true;
        ctx.schedule(0.005, () => {
          pending = false;
          if (contacts !== coil) {
            contacts = coil;
            ctx.markDirty();
          }
        });
      }
      return true;
    },
    update(v) {
      peak = Math.max(peak, Math.abs(v[com] - v[contacts ? no : nc]) * G_CLOSED);
    },
    frame() {
      el.active = contacts;
      // Rated 10 A (RMS): the crest of a 10 A sine is 14.1 A
      model.warning = peak > 14.5 ? tr('{i} through the relay contacts (max {max}).', { i: amps(peak), max: '10 A' }) : undefined;
      peak = 0;
    },
    dispose() {
      el.active = false;
    },
  };
  return model;
};

/**
 * DC solid-state relay: the input is an LED with a series resistor (about
 * 3-32 V); the output switches on when the input current exceeds ~2 mA.
 */
export const ssrModel: ModelFactory = (el, _part, ctx) => {
  const l1 = ctx.node('L1');
  const l2 = ctx.node('L2');
  const input = new PwlDiode(ctx.node('IN+'), ctx.node('IN-'), 1.2, 1000);
  let on = false;
  // When the load side was last seen positive and negative: both means AC
  let seenPos = -1;
  let seenNeg = -1;
  const model: SimModel = {
    stamp(s) {
      input.stamp(s);
      if (on) s.conductance(l1, l2, 1 / 0.05);
    },
    check(v) {
      let changed = input.check(v);
      const i = input.current(v);
      const next = on ? i > 0.0015 : i > 0.002;
      if (next !== on) {
        on = next;
        changed = true;
      }
      return changed;
    },
    update(v, t) {
      const across = v[l1] - v[l2];
      if (across > 5) seenPos = t;
      else if (across < -5) seenNeg = t;
    },
    frame(t) {
      el.active = on;
      if (seenPos >= 0 && seenNeg >= 0 && Math.abs(seenPos - seenNeg) < 0.05 && t - seenPos < 0.1)
        model.warning = tr("This solid-state relay is for DC loads: a real one can't block AC. Use the AC solid-state relay.");
    },
    dispose() {
      el.active = false;
    },
  };
  return model;
};

/** Tie a node weakly to 0 V (used as the reference when no Arduino is present). */
export const referenceModel = (node: number): SimModel => ({
  stamp: (s) => s.conductance(node, GROUND, 1e-3),
});

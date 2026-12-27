/**
 * Mains (AC) parts: the outlet, loads (bulbs, heater, motors), a wall switch,
 * a relay with an AC coil, the AC (triac) solid-state relay and an AC-DC supply.
 *
 * The outlet is a true sine wave: the circuit is solved again every 50 µs (400
 * points per cycle at 50 Hz), so the oscilloscope shows real waveforms and a
 * triac really does switch off at the current's zero crossing. Loads are
 * resistive: power factor and inductive kick-back are not modelled.
 */
import { t as tr } from '../i18n';
import { PwlDiode } from './analog';
import { acVolts, amps, volts, watts } from './format';
import type { ModelFactory, SimModel } from './model';

/** How often the circuit is solved while an outlet is on (seconds). */
const AC_STEP = 50e-6;
const G_CONTACT = 100; // 10 mΩ closed contact

/**
 * True-RMS meter for a model's own voltage and current. It averages over 0.1 s:
 * a whole number of cycles at both 50 and 60 Hz, so readings are steady.
 */
export class RmsMeter {
  static readonly WINDOW = 0.1;
  vrms = 0;
  irms = 0;
  /** Average voltage: 0 on AC */
  mean = 0;
  power = 0;
  /** Measured frequency in Hz, 0 on DC */
  freq = 0;
  /** Whether part of each cycle is cut away, as a dimmer does */
  chopped = false;
  /** Whether a whole window has been measured */
  ready = false;
  private v = 0;
  private i = 0;
  private last: number;
  private start: number;
  private vv = 0;
  private ii = 0;
  private vi = 0;
  private sum = 0;
  private dead = 0;
  private armed = false;
  private crossings = 0;
  private first = 0;
  private latest = 0;

  constructor(t = 0) {
    this.last = this.start = t;
  }

  /** The voltage and current from now on. Returns true when a new window is ready. */
  set(v: number, i: number, t: number): boolean {
    const done = this.advance(t);
    if (v < -1) this.armed = true;
    else if (this.armed && v >= 0) {
      this.armed = false;
      if (!this.crossings++) this.first = t;
      this.latest = t;
    }
    this.v = v;
    this.i = i;
    return done;
  }

  /** Let time pass with nothing changing. */
  advance(t: number): boolean {
    const dt = t - this.last;
    this.last = t;
    this.vv += this.v * this.v * dt;
    this.ii += this.i * this.i * dt;
    this.vi += this.v * this.i * dt;
    this.sum += this.v * dt;
    if (Math.abs(this.v) < 1) this.dead += dt;
    const span = t - this.start;
    if (span < RmsMeter.WINDOW - 1e-9) return false;
    this.vrms = Math.sqrt(this.vv / span);
    this.irms = Math.sqrt(this.ii / span);
    this.power = this.vi / span;
    this.mean = this.sum / span;
    this.chopped = this.crossings > 1 && this.dead > span * 0.08; // a 24 V sine spends 2% below 1 V
    this.freq = this.crossings > 1 ? (this.crossings - 1) / (this.latest - this.first) : 0;
    this.vv = this.ii = this.vi = this.sum = this.dead = this.crossings = 0;
    this.start = t;
    this.ready = true;
    return true;
  }

  readings(): [string, string][] {
    const ac = this.freq > 0;
    return [
      ['Voltage', ac ? acVolts(this.vrms) : volts(this.mean)],
      ['Current', amps(this.irms)],
      ['Power|meter', watts(this.power)],
    ];
  }
}

/** RMS voltage followed quickly (about a cycle), for coils and control inputs. */
class FastRms {
  value = 0;
  private sq = 0;
  private v = 0;
  private last = 0;
  constructor(private tau = 0.015) {}
  advance(t: number) {
    this.sq += (this.v * this.v - this.sq) * (1 - Math.exp(-(t - this.last) / this.tau));
    this.last = t;
    this.value = Math.sqrt(this.sq);
    return this.value;
  }
  set(v: number, t: number) {
    this.advance(t);
    this.v = v;
    return this.value;
  }
}

const quantise = (x: number, step: number) => Math.round(x / step) * step;

// ------------------------------------------------------------------ outlet

export const MAINS: Record<string, { label: string; volts: number; freq: number; r: number; breaker: number }> = {
  '120': { label: '120 V · 60 Hz (North America)', volts: 120, freq: 60, r: 0.1, breaker: 15 },
  '230': { label: '230 V · 50 Hz (Europe and most countries)', volts: 230, freq: 50, r: 0.15, breaker: 16 },
  '24': { label: '24 V · 60 Hz (safety transformer)', volts: 24, freq: 60, r: 0.2, breaker: 4 },
};
export const mainsSpec = (props: Record<string, any>) => MAINS[String(props.standard)] ?? MAINS['120'];

/** Outlet behind a circuit breaker, which trips on a short circuit or a lasting overload. */
export const acSourceModel: ModelFactory = (el, part, ctx) => {
  const l = ctx.node('L');
  const n = ctx.node('N');
  const spec = mainsSpec(part.props);
  const g = 1 / spec.r;
  const peak = spec.volts * Math.SQRT2;
  const meter = new RmsMeter();
  let tripped = false;
  let overloaded = 0;
  let emf = 0;
  const live = () => part.props.on !== false && !tripped;
  const tick = () => {
    if (live()) ctx.markDirty();
    ctx.schedule(AC_STEP, tick);
  };
  ctx.schedule(AC_STEP, tick);
  const trip = () => {
    tripped = true;
    ctx.markDirty();
  };
  const model: SimModel = {
    stamp(s) {
      if (part.props.on === false) tripped = false; // switching off resets the breaker
      if (!live()) return;
      emf = peak * Math.sin(2 * Math.PI * spec.freq * ctx.time());
      s.conductance(l, n, g);
      s.current(l, n, emf * g);
    },
    update(v, t) {
      const out = v[l] - v[n];
      const i = live() ? (emf - out) * g : 0;
      if (Math.abs(i) > spec.breaker * 12) trip();
      if (meter.set(out, i, t)) {
        overloaded = meter.irms > spec.breaker * 1.1 ? overloaded + 1 : 0;
        if (overloaded >= 5) trip();
      }
    },
    readings: () => [...meter.readings(), ['Frequency', `${meter.freq.toFixed(0)} Hz`]],
    frame(t) {
      meter.advance(t);
      el.live = live();
      model.warning = tripped
        ? tr('The circuit breaker tripped: a short circuit or more than {max} A. Fix the circuit, then switch the outlet off and on again.', { max: spec.breaker })
        : undefined;
    },
    dispose() {
      el.live = false;
    },
  };
  return model;
};

// ------------------------------------------------------------------ bulbs and heater

const LOADS = {
  /** Tungsten filament: a cold one has a tenth of the resistance, so it draws an inrush current */
  incandescent: { cold: 0.1, tau: 0.06, burnsOut: 1.3 },
  led: { cold: 1, tau: 0.04, burnsOut: 1.9 },
  heater: { cold: 1, tau: 4, burnsOut: 1.9 },
};

/**
 * A load that heats up (or, for an LED bulb, lights up) with the power it gets.
 * `x` is its temperature relative to normal running, reached where heating and
 * cooling balance; far above that it burns out.
 */
const thermalModel =
  (heater: boolean): ModelFactory =>
  (el, part, ctx) => {
    const l = ctx.node('L');
    const n = ctx.node('N');
    const filament = !heater && part.props.kind !== 'led';
    const spec = heater ? LOADS.heater : filament ? LOADS.incandescent : LOADS.led;
    const rated = Number(part.props.rated) || 120;
    const g0 = Number(part.props.watts || 60) / (rated * rated);
    const meter = new RmsMeter();
    let x = 0;
    let rel = spec.cold; // resistance relative to hot, in steps so that solutions can be cached
    let burnt = false;
    let v = 0;
    let last = 0;
    const g = () => (burnt ? 0 : g0 / rel);
    const advance = (t: number) => {
      let left = t - last;
      last = t;
      const u = (v * v) / (rated * rated);
      while (left > 0) {
        const h = Math.min(left, 1e-3);
        left -= h;
        if (burnt) x -= (x * h) / spec.tau;
        else {
          const r = spec.cold + (1 - spec.cold) * x;
          x = Math.max(0, x + ((u / r - (filament ? x * x : x)) * h) / spec.tau);
          if (x > spec.burnsOut) {
            burnt = true;
            ctx.markDirty();
          }
        }
      }
      const next = Math.max(spec.cold, quantise(spec.cold + (1 - spec.cold) * x, 0.02));
      if (Math.abs(next - rel) > 1e-6) {
        rel = next;
        ctx.markDirty();
      }
    };
    const model: SimModel = {
      stamp: (s) => s.conductance(l, n, g()),
      update(sol, t) {
        advance(t);
        v = sol[l] - sol[n];
        meter.set(v, v * g(), t);
      },
      readings: () => [...meter.readings(), ...(heater ? ([['Temperature', `${(20 + 580 * x).toFixed(0)} °C`]] as [string, string][]) : [])],
      frame(t) {
        advance(t);
        meter.advance(t);
        const dark = filament ? 0.35 : heater ? 0.3 : 0.2; // relative level at which it starts to glow
        el.glow = { level: burnt ? 0 : Math.min(1.15, Math.max(0, (x - dark) / (1 - dark))), burnt };
        model.warning = burnt
          ? tr('Burned out: it is made for {rated} V.', { rated })
          : meter.vrms > 5 && meter.vrms < rated * 0.7 && !meter.chopped
            ? tr('Only {v} V: this part is made for {rated} V.', { v: meter.vrms.toFixed(0), rated })
            : undefined;
      },
      dispose() {
        el.glow = null;
      },
    };
    return model;
  };
export const acLampModel = thermalModel(false);
export const acHeaterModel = thermalModel(true);

// ------------------------------------------------------------------ motors

export const AC_MOTORS: Record<string, { label: string; watts: number; slip: number; tau: number; inrush: number; rpm(freq: number): number }> = {
  // Four-pole induction motor: a little slower than its field (1800 / 1500 RPM)
  fan: { label: 'Induction motor with fan', watts: 60, slip: 0.06, tau: 0.6, inrush: 4, rpm: (f) => f * 30 },
  // Synchronous gear motor (turntables, timers): locked to the mains frequency
  gear: { label: 'Synchronous gear motor (6 RPM)', watts: 4, slip: 0, tau: 0.05, inrush: 1, rpm: (f) => f / 10 },
};

/** AC motor: its speed comes from the mains frequency, not from the voltage; it doesn't turn on DC. */
export const acMotorModel: ModelFactory = (el, part, ctx) => {
  const l = ctx.node('L');
  const n = ctx.node('N');
  const spec = AC_MOTORS[part.props.kind] ?? AC_MOTORS.fan;
  const rated = Number(part.props.rated) || 120;
  const g0 = spec.watts / (rated * rated);
  const meter = new RmsMeter();
  let rpm = 0;
  let angle = 0;
  let load = spec.inrush;
  let last = 0;
  let overheated = 0;
  let burnt = false;
  const g = () => (burnt ? 0 : g0 * load);
  const model: SimModel = {
    stamp: (s) => s.conductance(l, n, g()),
    update(v, t) {
      const vm = v[l] - v[n];
      meter.set(vm, vm * g(), t);
    },
    readings: () => [...meter.readings(), ['Speed|meter', `${rpm.toFixed(0)} RPM`]],
    frame(t) {
      const dt = Math.min(0.1, t - last);
      last = t;
      meter.advance(t);
      const u = meter.vrms / rated;
      const turns = !burnt && meter.freq > 0 && u > 0.5;
      const target = turns ? spec.rpm(meter.freq) * (1 - spec.slip / (u * u)) : 0;
      rpm += (target - rpm) * (1 - Math.exp(-dt / spec.tau));
      if (Math.abs(rpm) < 0.05) rpm = 0;
      // Too much voltage, or DC (nothing limits the current in the winding), overheats it
      const dc = meter.freq === 0 && meter.vrms > rated * 0.3;
      overheated = u > 1.4 || dc ? overheated + dt : 0;
      if (overheated > 2 && !burnt) {
        burnt = true;
        ctx.markDirty();
      }
      // A stalled motor draws several times its running current
      const next = quantise(1 + (spec.inrush - 1) * Math.max(0, 1 - rpm / (spec.rpm(meter.freq || 50) * (1 - spec.slip))), 0.1);
      if (Math.abs(next - load) > 0.01) {
        load = next;
        ctx.markDirty();
      }
      // The fan is drawn slowed down (2 turns/s at 1700 RPM) so it stays readable; the gear motor at its real speed
      angle = (angle + (part.props.kind === 'gear' ? rpm * 6 : (rpm / 1700) * 720) * dt) % 360;
      el.speed = { angle, rpm };
      model.warning = burnt
        ? dc
          ? tr('Burned out: an AC motor needs alternating current, not DC.')
          : tr('Burned out: it is made for {rated} V.', { rated })
        : dc
          ? tr("An AC motor doesn't turn on DC: it only heats up.")
          : meter.vrms > 5 && u < 0.7 && !meter.chopped
            ? tr('Only {v} V: this part is made for {rated} V.', { v: meter.vrms.toFixed(0), rated })
            : undefined;
    },
    dispose() {
      el.speed = null;
    },
  };
  return model;
};

// ------------------------------------------------------------------ switch and relays

/** Rocker switch: click it while simulating. */
export const rockerSwitchModel: ModelFactory = (el, part, ctx) => {
  const a = ctx.node('1');
  const b = ctx.node('2');
  const toggle = () => {
    part.props.on = !part.props.on;
    el.props = part.props;
    ctx.markDirty();
  };
  el.addEventListener('switch-toggle', toggle);
  return {
    stamp(s) {
      if (part.props.on) s.conductance(a, b, G_CONTACT);
    },
    dispose: () => el.removeEventListener('switch-toggle', toggle),
  };
};

/** Relay whose coil runs on AC: pulls in at 75% of its rated voltage, drops out at 35%. */
export const acRelayModel: ModelFactory = (el, part, ctx) => {
  const a1 = ctx.node('A1');
  const a2 = ctx.node('A2');
  const com = ctx.node('COM');
  const no = ctx.node('NO');
  const nc = ctx.node('NC');
  const rated = Number(part.props.rated) || 120;
  const gCoil = 1.2 / (rated * rated); // about 1.2 W
  const coil = new FastRms();
  const contact = new RmsMeter();
  let on = false;
  const follow = (u: number) => {
    const next = on ? u > rated * 0.35 : u > rated * 0.75;
    if (next === on) return;
    on = next;
    ctx.markDirty();
  };
  const model: SimModel = {
    stamp(s) {
      s.conductance(a1, a2, gCoil);
      s.conductance(com, on ? no : nc, G_CONTACT);
    },
    update(v, t) {
      contact.set(0, (v[com] - v[on ? no : nc]) * G_CONTACT, t);
      follow(coil.set(v[a1] - v[a2], t));
    },
    readings: () => [
      ['Coil', on ? tr('energised') : tr('off|coil')],
      ['Contact current', amps(contact.irms)],
    ],
    frame(t) {
      contact.advance(t);
      follow(coil.advance(t));
      el.active = on;
      const u = coil.value;
      model.warning =
        u > rated * 1.3
          ? tr('{v} V on a {rated} V coil: it would burn out.', { v: u.toFixed(0), rated })
          : !on && u > 5
            ? tr('Only {v} V: this part is made for {rated} V.', { v: u.toFixed(0), rated })
            : contact.irms > 10
              ? tr('{i} through the relay contacts (max {max}).', { i: amps(contact.irms), max: '10 A' })
              : undefined;
    },
    dispose() {
      el.active = false;
    },
  };
  return model;
};

/**
 * AC solid-state relay (a triac): switches on at the first zero crossing of the
 * voltage after the control input comes on, and stays on until the current
 * crosses zero after the input goes off. On DC it therefore never switches off.
 */
export const acSsrModel: ModelFactory = (el, part, ctx) => {
  const l1 = ctx.node('L1');
  const l2 = ctx.node('L2');
  const inP = ctx.node('IN+');
  const inM = ctx.node('IN-');
  const acInput = part.props.control === 'ac';
  const led = new PwlDiode(inP, inM, 1.2, 1000);
  const input = new FastRms();
  const meter = new RmsMeter();
  const G_ON = 1 / 0.05;
  const HOLD = 0.005; // holding current
  const ZERO_WINDOW = 35; // switches on only while the voltage is below this
  let control = false;
  let on = false;
  let lastI = 0;
  let stuckSince = -1;
  const followAc = (u: number) => {
    const next = u > (control ? 40 : 70);
    if (next === control) return;
    control = next;
    ctx.markDirty();
  };
  const model: SimModel = {
    stamp(s) {
      if (acInput) s.conductance(inP, inM, 1 / 30e3);
      else led.stamp(s);
      if (on) s.conductance(l1, l2, G_ON);
    },
    check(v) {
      let changed = false;
      if (!acInput) {
        changed = led.check(v);
        const i = led.current(v);
        control = control ? i > 0.0015 : i > 0.002;
      }
      const across = v[l1] - v[l2];
      const i = across * G_ON;
      if (on && !control && (Math.abs(i) < HOLD || i * lastI < 0)) {
        on = false;
        return true;
      }
      if (!on && control && Math.abs(across) < ZERO_WINDOW) {
        on = true;
        return true;
      }
      return changed;
    },
    update(v, t) {
      lastI = on ? (v[l1] - v[l2]) * G_ON : 0;
      meter.set(0, lastI, t);
      if (acInput) followAc(input.set(v[inP] - v[inM], t));
      if (!on || control) stuckSince = -1;
      else if (stuckSince < 0) stuckSince = t;
    },
    readings: () => [
      ['Output', on ? tr('on|output') : tr('off|output')],
      ['Load current', amps(meter.irms)],
    ],
    frame(t) {
      meter.advance(t);
      if (acInput) followAc(input.advance(t));
      el.active = control;
      model.warning =
        stuckSince >= 0 && t - stuckSince > 0.05
          ? tr("An AC solid-state relay only switches off when the current crosses zero, so it can't switch off a DC load.")
          : meter.irms > 25
            ? tr('{i} through the relay contacts (max {max}).', { i: amps(meter.irms), max: '25 A' })
            : undefined;
    },
    dispose() {
      el.active = false;
    },
  };
  return model;
};

/**
 * TRIAC dimmer module (phase control). ZC goes HIGH for a moment around every
 * zero crossing of the mains. A HIGH on GATE fires the triac, which then
 * conducts until the current crosses zero: the later in each half cycle it
 * fires, the less power the load gets.
 */
export const acDimmerModel: ModelFactory = (el, part, ctx) => {
  const vcc = ctx.node('VCC');
  const gnd = ctx.node('GND');
  const gate = ctx.node('GATE');
  const zc = ctx.node('ZC');
  const l = ctx.node('L');
  const n = ctx.node('N');
  const outL = ctx.node('OUT-L');
  const outN = ctx.node('OUT-N');
  const G_ON = 1 / 0.05;
  const HOLD = 0.005; // holding current
  const ZERO = 12; // the detector's optocoupler lights above this voltage
  const MAX = 8;
  const meter = new RmsMeter();
  let sensed = false; // mains voltage is away from zero
  let fired = false; // the gate's optocoupler is lit
  let on = false;
  let lastI = 0;
  const model: SimModel = {
    stamp(s) {
      s.conductance(gate, gnd, 1 / 1000);
      s.conductance(zc, vcc, 1 / 10000); // pull-up
      if (sensed) s.conductance(zc, gnd, 1 / 50);
      s.conductance(l, n, 1 / 100e3);
      s.conductance(n, outN, G_CONTACT);
      if (on) s.conductance(l, outL, G_ON);
    },
    check(v) {
      const lit = Math.abs(v[l] - v[n]) > ZERO;
      const changed = lit !== sensed;
      sensed = lit;
      fired = v[gate] - v[gnd] > 2;
      const across = v[l] - v[outL];
      const i = across * G_ON;
      if (on && !fired && (Math.abs(i) < HOLD || i * lastI < 0)) {
        on = false;
        return true;
      }
      if (!on && fired && Math.abs(across) > 1.5) {
        on = true;
        return true;
      }
      return changed;
    },
    update(v, t) {
      lastI = on ? (v[l] - v[outL]) * G_ON : 0;
      meter.set(v[outL] - v[outN], lastI, t);
    },
    readings: () => meter.readings(),
    frame(t) {
      meter.advance(t);
      el.active = meter.irms > 0.001;
      model.warning = meter.irms > MAX ? tr('{i} through the triac (max {max}).', { i: amps(meter.irms), max: `${MAX} A` }) : undefined;
    },
    dispose() {
      el.active = false;
    },
  };
  return model;
};

// ------------------------------------------------------------------ AC-DC supply

export const AC_DC: Record<string, { label: string; volts: number; max: number }> = {
  '5': { label: '5 V · 3 A', volts: 5, max: 3 },
  '12': { label: '12 V · 2 A', volts: 12, max: 2 },
  '24': { label: '24 V · 1 A', volts: 24, max: 1 },
};

/** Isolated switching supply: 85-264 V AC in, a regulated DC voltage out with a current limit. */
export const acDcModel: ModelFactory = (el, part, ctx) => {
  const l = ctx.node('L');
  const n = ctx.node('N');
  const p = ctx.node('+');
  const m = ctx.node('-');
  const spec = AC_DC[String(part.props.output)] ?? AC_DC['5'];
  const G_OUT = 1 / 0.02;
  const meter = new RmsMeter();
  let on = false;
  let limited = false;
  let gIn = 1e-6;
  let out = 0;
  let current = 0;
  /** After each measured window: is there enough input, and how much does it draw? */
  const regulate = () => {
    const next = meter.vrms > (on ? 70 : 85);
    const power = next ? 0.1 + (Math.max(0, out) * current) / 0.85 : 0;
    const want = next ? Number((power / (meter.vrms * meter.vrms)).toPrecision(2)) : 1e-6;
    if (next === on && want === gIn) return;
    if (next !== on) limited = false;
    on = next;
    gIn = want;
    ctx.markDirty();
  };
  const model: SimModel = {
    stamp(s) {
      s.conductance(l, n, gIn);
      s.conductance(p, m, 1e-4); // bleeder: brings the output down once off
      if (!on) return;
      if (limited) s.current(p, m, spec.max);
      else {
        s.conductance(p, m, G_OUT);
        s.current(p, m, spec.volts * G_OUT);
      }
    },
    check(v) {
      if (!on) return false;
      const vo = v[p] - v[m];
      const next = limited ? vo <= spec.volts : (spec.volts - vo) * G_OUT > spec.max;
      if (next === limited) return false;
      limited = next;
      return true;
    },
    update(v, t) {
      out = v[p] - v[m];
      current = !on ? 0 : limited ? spec.max : Math.max(0, (spec.volts - out) * G_OUT);
      const vin = v[l] - v[n];
      if (meter.set(vin, vin * gIn, t)) regulate();
    },
    readings: () => [
      ['Input', `${meter.freq > 0 ? acVolts(meter.vrms) : volts(meter.mean)} · ${amps(meter.irms)}`],
      ['Output', `${volts(out)} · ${amps(current)}`],
    ],
    frame(t) {
      if (meter.advance(t)) regulate();
      el.active = on;
      model.warning =
        on && limited
          ? tr('Overloaded: the output is limited to {max} A.', { max: spec.max })
          : !on && meter.vrms > 5
            ? tr('Only {v} V: the input needs at least 85 V AC.', { v: meter.vrms.toFixed(0) })
            : undefined;
    },
    dispose() {
      el.active = false;
    },
  };
  return model;
};

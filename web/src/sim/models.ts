import { t as tr } from '../i18n';
import { Averager, type ModelFactory, type SimContext, type SimModel } from './model';
import { amps as fmtAmps } from './format';
import type { Solver } from './solver';

const G_SWITCH = 100; // 10 mΩ closed contact
const G_MODULE = 1 / 100; // 100 Ω output impedance of sensor modules
const HIGH = 2.5;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Piece-wise linear diode: open below Vf, Vf + series resistance above. */
export class Diode {
  on = false;
  constructor(
    public a: number,
    public c: number,
    public vf: number,
    public rs = 12,
  ) {}
  stamp(s: Solver) {
    if (!this.on) return;
    const g = 1 / this.rs;
    s.conductance(this.a, this.c, g);
    s.current(this.a, this.c, this.vf * g);
  }
  check(v: Float64Array): boolean {
    const vd = v[this.a] - v[this.c];
    if (this.on) {
      if (vd < this.vf - 1e-6) {
        this.on = false;
        return true;
      }
    } else if (vd > this.vf + 1e-3) {
      this.on = true;
      return true;
    }
    return false;
  }
  current(v: Float64Array) {
    return this.on ? Math.max(0, (v[this.a] - v[this.c] - this.vf) / this.rs) : 0;
  }
}

export const LED_VF: Record<string, number> = {
  red: 1.8,
  orange: 2.0,
  yellow: 2.0,
  green: 2.2,
  blue: 3.0,
  white: 3.0,
  purple: 3.0,
};

/** Current at which an LED is drawn at full brightness. */
const LED_FULL = 0.01;
const LED_MAX = 0.03;

/** A set of LEDs, shared by single LEDs, RGB LEDs, 7-segment displays and bar graphs. */
class LedGroup implements SimModel {
  warning?: string;
  private avg: Averager[];
  private maxCurrent = 0;
  private currents: number[];
  constructor(
    public diodes: Diode[],
    private apply: (levels: number[]) => void,
    /** Names for the meter window's current readings (none: too many LEDs to list). */
    private labels?: string[],
  ) {
    this.avg = diodes.map(() => new Averager());
    this.currents = diodes.map(() => 0);
  }
  readings(): [string, string][] {
    return this.labels ? this.labels.map((l, i) => [l, fmtAmps(Math.max(0, this.currents[i]))]) : [];
  }
  stamp(s: Solver) {
    for (const d of this.diodes) d.stamp(s);
  }
  check(v: Float64Array) {
    let changed = false;
    for (const d of this.diodes) changed = d.check(v) || changed;
    return changed;
  }
  private lastMax = 0;
  update(v: Float64Array, t: number) {
    let max = 0;
    this.diodes.forEach((d, i) => {
      const current = d.current(v);
      this.currents[i] = current;
      if (current > max) max = current;
      this.avg[i].set(clamp(current / LED_FULL, 0, 1), t);
    });
    this.lastMax = max;
    if (max > this.maxCurrent) this.maxCurrent = max;
  }
  frame(t: number) {
    this.apply(this.avg.map((a) => a.read(t)));
    this.warning =
      this.maxCurrent > LED_MAX
        ? tr('Current through LED is {i} mA (max ~20 mA). Add a resistor!', { i: (this.maxCurrent * 1000).toFixed(0) })
        : undefined;
    // Keep reporting the present state if nothing changed until the next frame
    this.maxCurrent = this.lastMax;
  }
  dispose() {
    this.apply(this.diodes.map(() => 0));
  }
}

export const ledModel: ModelFactory = (el, part, ctx) => {
  const vf = LED_VF[part.props.color] ?? 2;
  return new LedGroup([new Diode(ctx.node('A'), ctx.node('C'), vf)], ([level]) => {
    el.value = level > 0.004;
    el.brightness = Math.max(0.15, level);
  }, ['Current']);
};

export const rgbLedModel: ModelFactory = (el, part, ctx) => {
  const com = ctx.node('COM');
  const anode = part.props.common === 'anode';
  const mk = (pin: string, vf: number) =>
    anode ? new Diode(com, ctx.node(pin), vf) : new Diode(ctx.node(pin), com, vf);
  return new LedGroup([mk('R', 2.0), mk('G', 3.0), mk('B', 3.0)], ([r, g, b]) => {
    el.ledRed = r;
    el.ledGreen = g;
    el.ledBlue = b;
  }, ['Red current', 'Green current', 'Blue current']);
};

export const sevenSegmentModel: ModelFactory = (el, part, ctx) => {
  const com = ctx.node('COM.1');
  const anode = part.props.common === 'anode';
  const segs = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'DP'];
  const diodes = segs.map((s) =>
    anode ? new Diode(com, ctx.node(s), 2.0) : new Diode(ctx.node(s), com, 2.0),
  );
  return new LedGroup(diodes, (levels) => {
    el.values = levels.map((l) => (l > 0.05 ? 1 : 0));
  });
};

/**
 * Four multiplexed digits sharing segment pins A–DP; DIG1–DIG4 are each digit's common
 * pin, CLN/COM the colon's LED. A digit lights only while its common pin is driven, so
 * a sketch scans the digits quickly; each segment shows its average over the frame.
 */
export const sevenSegment4Model: ModelFactory = (el, part, ctx) => {
  const anode = part.props.common === 'anode';
  const led = (seg: string, com: string) =>
    anode ? new Diode(ctx.node(com), ctx.node(seg), 2.0) : new Diode(ctx.node(seg), ctx.node(com), 2.0);
  const segs = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'DP'];
  const diodes: Diode[] = [];
  for (const dig of ['DIG1', 'DIG2', 'DIG3', 'DIG4']) for (const s of segs) diodes.push(led(s, dig));
  diodes.push(led('CLN', 'COM'));
  return new LedGroup(diodes, (levels) => {
    // Scanned digits are each lit a quarter of the time, so a lower threshold than a single LED
    el.values = levels.slice(0, 32).map((l) => (l > 0.03 ? 1 : 0));
    el.colonValue = levels[32] > 0.03;
  });
};

export const barGraphModel: ModelFactory = (el, _part, ctx) => {
  const diodes: Diode[] = [];
  for (let i = 1; i <= 10; i++) diodes.push(new Diode(ctx.node(`A${i}`), ctx.node(`C${i}`), 2.0));
  return new LedGroup(diodes, (levels) => {
    el.values = levels.map((l) => (l > 0.05 ? 1 : 0));
  });
};

export const resistorModel: ModelFactory = (_el, part, ctx) => {
  const a = ctx.node('1');
  const b = ctx.node('2');
  const g = 1 / Math.max(0.01, Number(part.props.value) || 220);
  return { stamp: (s) => s.conductance(a, b, g) };
};

/** A two-terminal contact closed while `closed()` returns true. */
function contact(a: number, b: number, closed: () => boolean): SimModel {
  return {
    stamp(s) {
      if (closed()) s.conductance(a, b, G_SWITCH);
    },
  };
}

export const pushbuttonModel: ModelFactory = (el, _part, ctx) => {
  let pressed = false;
  const down = () => {
    pressed = true;
    ctx.markDirty();
  };
  const up = () => {
    pressed = false;
    ctx.markDirty();
  };
  el.addEventListener('button-press', down);
  el.addEventListener('button-release', up);
  return {
    ...contact(ctx.node('1.l'), ctx.node('2.l'), () => pressed),
    dispose() {
      el.removeEventListener('button-press', down);
      el.removeEventListener('button-release', up);
      el.pressed = false;
    },
  };
};

export const slideSwitchModel: ModelFactory = (el, _part, ctx) => {
  const p1 = ctx.node('1');
  const p2 = ctx.node('2');
  const p3 = ctx.node('3');
  const changed = () => ctx.markDirty();
  el.addEventListener('input', changed);
  return {
    stamp(s) {
      if (el.value) s.conductance(p2, p3, G_SWITCH);
      else s.conductance(p1, p2, G_SWITCH);
    },
    dispose: () => el.removeEventListener('input', changed),
  };
};

export const dipSwitchModel: ModelFactory = (el, _part, ctx) => {
  const pairs = Array.from({ length: 8 }, (_, i) => [ctx.node(`${i + 1}a`), ctx.node(`${i + 1}b`)]);
  const changed = () => ctx.markDirty();
  el.addEventListener('switch-change', changed);
  return {
    stamp(s) {
      pairs.forEach(([a, b], i) => {
        if (el.values?.[i]) s.conductance(a, b, G_SWITCH);
      });
    },
    dispose: () => el.removeEventListener('switch-change', changed),
  };
};

/** Resistive divider between `hi` and `lo`, with the wiper at position `pos()` (0..1, 1 = at hi). */
function divider(hi: number, wiper: number, lo: number, total: number, pos: () => number): SimModel {
  return {
    stamp(s) {
      const p = clamp(pos(), 0, 1);
      s.conductance(hi, wiper, 1 / (total * (1 - p) + 0.5));
      s.conductance(wiper, lo, 1 / (total * p + 0.5));
    },
  };
}

export const potentiometerModel: ModelFactory = (el, part, ctx) => {
  const changed = () => ctx.markDirty();
  el.addEventListener('input', changed);
  const r = Number(part.props.resistance) || 10000;
  return {
    ...divider(ctx.node('VCC'), ctx.node('SIG'), ctx.node('GND'), r, () => (el.value - el.min) / (el.max - el.min)),
    dispose: () => el.removeEventListener('input', changed),
  };
};

export const slidePotModel: ModelFactory = (el, part, ctx) => {
  const changed = () => ctx.markDirty();
  el.addEventListener('input', changed);
  const r = Number(part.props.resistance) || 10000;
  return {
    ...divider(ctx.node('VCC'), ctx.node('SIG'), ctx.node('GND'), r, () => (el.value - el.min) / (el.max - el.min)),
    dispose: () => el.removeEventListener('input', changed),
  };
};

export const joystickModel: ModelFactory = (el, _part, ctx) => {
  const vcc = ctx.node('VCC');
  const gnd = ctx.node('GND');
  const changed = () => ctx.markDirty();
  el.addEventListener('input', changed);
  el.addEventListener('button-press', changed);
  el.addEventListener('button-release', changed);
  const horz = divider(vcc, ctx.node('HORZ'), gnd, 10000, () => (1 + el.xValue) / 2);
  const vert = divider(vcc, ctx.node('VERT'), gnd, 10000, () => (1 + el.yValue) / 2);
  const sel = contact(ctx.node('SEL'), gnd, () => !!el.pressed);
  return {
    stamp(s) {
      horz.stamp!(s);
      vert.stamp!(s);
      sel.stamp!(s);
    },
    dispose() {
      el.removeEventListener('input', changed);
      el.removeEventListener('button-press', changed);
      el.removeEventListener('button-release', changed);
    },
  };
};

/**
 * Helper for powered sensor modules: drives output pins at a fraction of the
 * module's supply voltage (VCC - GND), only while the module is powered.
 */
class PoweredModule {
  supply = 0;
  ground = 0;
  constructor(
    private vcc: number,
    private gnd: number,
  ) {}
  get powered() {
    return this.supply > 2.7;
  }
  drive(s: Solver, out: number, fraction: number) {
    if (this.powered) s.source(out, this.ground + clamp(fraction, 0, 1) * this.supply, G_MODULE);
  }
  check(v: Float64Array) {
    const supply = v[this.vcc] - v[this.gnd];
    const ground = v[this.gnd];
    if (Math.abs(supply - this.supply) > 0.02 || Math.abs(ground - this.ground) > 0.02) {
      this.supply = supply;
      this.ground = ground;
      return true;
    }
    return false;
  }
}

export const photoresistorModel: ModelFactory = (el, part, ctx) => {
  const mod = new PoweredModule(ctx.node('VCC'), ctx.node('GND'));
  const ao = ctx.node('AO');
  const dout = ctx.node('DO');
  const fraction = () => {
    const lux = Math.max(0.01, Number(part.props.lux) || 0.01);
    const r = (50e3 * Math.pow(10, 0.7)) / Math.pow(lux, 0.7);
    return r / (r + 10000);
  };
  return {
    stamp(s) {
      const f = fraction();
      mod.drive(s, ao, f);
      mod.drive(s, dout, f > 0.5 ? 1 : 0);
    },
    check: (v) => mod.check(v),
    frame() {
      el.ledPower = mod.powered;
      el.ledDO = mod.powered && fraction() <= 0.5;
    },
    dispose() {
      el.ledPower = false;
      el.ledDO = false;
    },
  };
};

export const ntcModel: ModelFactory = (_el, part, ctx) => {
  const mod = new PoweredModule(ctx.node('VCC'), ctx.node('GND'));
  const out = ctx.node('OUT');
  return {
    stamp(s) {
      const t = Number(part.props.temperature ?? 24) + 273.15;
      const x = Math.exp(3950 * (1 / t - 1 / 298.15));
      mod.drive(s, out, x / (x + 1));
    },
    check: (v) => mod.check(v),
  };
};

export const tiltModel: ModelFactory = (_el, part, ctx) => {
  const mod = new PoweredModule(ctx.node('VCC'), ctx.node('GND'));
  const out = ctx.node('OUT');
  return {
    stamp: (s) => mod.drive(s, out, part.props.tilted ? 1 : 0),
    check: (v) => mod.check(v),
  };
};

export const pirModel: ModelFactory = (_el, part, ctx) => {
  const mod = new PoweredModule(ctx.node('VCC'), ctx.node('GND'));
  const out = ctx.node('OUT');
  let until = -1;
  const model: SimModel & { trigger(): void } = {
    stamp: (s) => mod.drive(s, out, ctx.time() < until ? 1 : 0),
    check: (v) => mod.check(v),
    trigger() {
      const delay = Number(part.props.delay) || 5;
      until = ctx.time() + delay;
      ctx.markDirty();
      ctx.schedule(delay, () => ctx.markDirty());
    },
  };
  return model;
};

export const ultrasonicModel: ModelFactory = (_el, part, ctx) => {
  const mod = new PoweredModule(ctx.node('VCC'), ctx.node('GND'));
  const trig = ctx.node('TRIG');
  const echoPin = ctx.node('ECHO');
  let echo = false;
  let trigHigh = false;
  let trigStart = 0;
  let busy = false;
  return {
    stamp: (s) => mod.drive(s, echoPin, echo ? 1 : 0),
    check: (v) => mod.check(v),
    update(v, t) {
      const high = v[trig] - mod.ground > HIGH;
      if (high && !trigHigh) trigStart = t;
      if (!high && trigHigh && t - trigStart >= 8e-6 && !busy && mod.powered) {
        busy = true;
        const cm = clamp(Number(part.props.distance) || 0, 2, 400);
        ctx.schedule(250e-6, () => {
          echo = true;
          ctx.markDirty();
          ctx.schedule(cm * 58e-6, () => {
            echo = false;
            busy = false;
            ctx.markDirty();
          });
        });
      }
      trigHigh = high;
    },
  };
};

export const servoModel: ModelFactory = (el, _part, ctx) => {
  const gnd = ctx.node('GND');
  const pwm = ctx.node('PWM');
  let high = false;
  let riseAt = 0;
  let target = el.angle ?? 0;
  let angle = target;
  let lastFrame = 0;
  return {
    update(v, t) {
      const h = v[pwm] - v[gnd] > HIGH;
      if (h && !high) riseAt = t;
      if (!h && high) {
        const us = (t - riseAt) * 1e6;
        if (us >= 400 && us <= 2600) target = clamp(((us - 544) / (2400 - 544)) * 180, 0, 180);
      }
      high = h;
    },
    frame(t) {
      const dt = Math.min(0.1, t - lastFrame);
      lastFrame = t;
      const maxStep = 600 * dt; // ~0.1 s / 60°
      angle += clamp(target - angle, -maxStep, maxStep);
      el.angle = angle;
    },
  };
};

export const buzzerModel: ModelFactory = (el, part, ctx) => {
  const p1 = ctx.node('1');
  const p2 = ctx.node('2');
  const active = part.props.kind === 'active';
  let high = false;
  let lastRise = -1;
  let lastEdge = -1;
  let freq = 0;
  let osc: OscillatorNode | null = null;
  let gain: GainNode | null = null;
  const stop = () => {
    if (osc) {
      osc.stop();
      osc.disconnect();
      osc = null;
    }
  };
  return {
    update(v, t) {
      const h = Math.abs(v[p2] - v[p1]) > HIGH;
      if (h !== high) {
        lastEdge = t;
        if (h) {
          if (lastRise >= 0) freq = 1 / (t - lastRise);
          lastRise = t;
        }
        high = h;
      }
    },
    frame(t) {
      let f = 0;
      if (active) {
        if (high) f = 2300;
      } else if (lastEdge >= 0 && t - lastEdge < 0.04 && freq >= 20 && freq <= 20000) {
        f = freq;
      }
      el.hasSignal = f > 0;
      const audio = ctx.audio();
      if (!audio) return;
      if (f > 0) {
        if (!osc) {
          gain = gain ?? audio.createGain();
          gain.gain.value = 0.05;
          gain.connect(audio.destination);
          osc = audio.createOscillator();
          osc.type = 'square';
          osc.connect(gain);
          osc.start();
        }
        osc.frequency.setTargetAtTime(f, audio.currentTime, 0.005);
      } else stop();
    },
    dispose() {
      stop();
      gain?.disconnect();
      el.hasSignal = false;
    },
  };
};

/** Parts without electrical behaviour (breadboard, etc.). */
export const passiveModel: ModelFactory = () => ({});

export type { SimContext };

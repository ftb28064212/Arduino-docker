/**
 * Models for motors, ICs, LED strips, IR and RFID parts.
 */
import { t as tr } from '../i18n';
import type { ModelFactory, SimContext, SimModel } from './model';
import type { Solver } from './solver';

const G_SWITCH = 100;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const amps = (i: number) => (Math.abs(i) < 1 ? `${(i * 1000).toFixed(0)} mA` : `${i.toFixed(2)} A`);

/**
 * Supply rails of a chip or module (VCC - GND), measured from the last solution.
 * `check` asks for another solve when they moved, so outputs follow the supply.
 */
class Rails {
  supply = 0;
  ground = 0;
  constructor(
    private vcc: number,
    private gnd: number,
    private min = 2.5,
  ) {}
  get on() {
    return this.supply >= this.min;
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
  /** CMOS input: HIGH above half the supply. */
  high(v: Float64Array, node: number) {
    return v[node] - v[this.gnd] > (v[this.vcc] - v[this.gnd]) / 2;
  }
  /** Drive a push-pull output HIGH or LOW. */
  drive(s: Solver, node: number, high: boolean, g: number, drop = 0) {
    s.source(node, this.ground + (high ? this.supply - drop : 0), g);
  }
}

/** Read an input pin, with a default for when nothing is connected to it. */
function input(ctx: SimContext, pin: string, rails: Rails, unconnected: boolean) {
  const node = ctx.connected(pin) ? ctx.node(pin) : -1;
  return (v: Float64Array) => (node < 0 ? unconnected : rails.high(v, node));
}

// ------------------------------------------------------------------ photoresistor

/** Bare LDR: about 15 kΩ at 10 lux, falling with more light (γ = 0.7). */
export const ldrModel: ModelFactory = (_el, part, ctx) => {
  const a = ctx.node('1');
  const b = ctx.node('2');
  return {
    stamp(s) {
      const lux = Math.max(0.01, Number(part.props.lux) || 0.01);
      const r = clamp(15e3 * Math.pow(10 / lux, 0.7), 100, 2e6);
      s.conductance(a, b, 1 / r);
    },
  };
};

// ------------------------------------------------------------------ keypad

export const keypadModel: ModelFactory = (el, part, ctx) => {
  const pressed = new Map<string, [number, number]>();
  const rows = [1, 2, 3, 4].map((i) => ctx.node(`R${i}`));
  const cols = (String(part.props.columns) === '3' ? [1, 2, 3] : [1, 2, 3, 4]).map((i) => ctx.node(`C${i}`));
  const down = (e: Event) => {
    const { key, row, column } = (e as CustomEvent).detail;
    pressed.set(key, [row, column]);
    ctx.markDirty();
  };
  const up = (e: Event) => {
    pressed.delete((e as CustomEvent).detail.key);
    ctx.markDirty();
  };
  el.addEventListener('button-press', down);
  el.addEventListener('button-release', up);
  return {
    stamp(s) {
      for (const [row, col] of pressed.values()) {
        if (rows[row] !== undefined && cols[col] !== undefined) s.conductance(rows[row], cols[col], G_SWITCH);
      }
    },
    dispose() {
      el.removeEventListener('button-press', down);
      el.removeEventListener('button-release', up);
    },
  };
};

// ------------------------------------------------------------------ DC motor

/**
 * Small hobby DC motor (about 6 V): 5 Ω winding with back-EMF proportional to
 * speed, so it speeds up gradually, slows down under PWM and draws a stall
 * current when blocked.
 */
export const dcMotorModel: ModelFactory = (el, _part, ctx) => {
  const p = ctx.node('+');
  const m = ctx.node('-');
  const R = 5;
  const K = 0.0064; // V·s/rad: about 9000 RPM at 6 V without load
  const J = 8e-7; // rotor inertia
  const B = 6.8e-7; // viscous friction
  const T_STATIC = 3.2e-4; // friction torque to overcome before it turns
  let w = 0; // rad/s
  let current = 0;
  let angle = 0;
  let lastFrame = -1;
  let peak = 0;
  const model: SimModel = {
    transient: true,
    stamp(s) {
      const g = 1 / R;
      s.conductance(p, m, g);
      s.current(p, m, K * w * g);
    },
    update(v) {
      current = (v[p] - v[m] - K * w) / R;
      peak = Math.max(peak, Math.abs(current));
    },
    step(v, h) {
      const i = (v[p] - v[m] - K * w) / R;
      const torque = K * i;
      let next: number;
      if (w === 0 && Math.abs(torque) <= T_STATIC) {
        next = 0;
      } else {
        next = w + ((torque - B * w - Math.sign(w || torque) * T_STATIC) / J) * h;
        if (w !== 0 && Math.sign(next) !== Math.sign(w) && Math.abs(torque) <= T_STATIC) next = 0;
      }
      const change = Math.abs(next - w) * K;
      w = next;
      return change;
    },
    frame(t) {
      const dt = lastFrame < 0 ? 0 : Math.min(0.1, t - lastFrame);
      lastFrame = t;
      const rpm = (w * 60) / (2 * Math.PI);
      // Shown slowed down (3 turns/s at 9000 RPM) so the flag or fan stays readable
      angle = (angle + (rpm / 9000) * 1080 * dt) % 360;
      el.speed = { angle, rpm };
      model.warning =
        peak > 1.5 ? tr('Motor current {i}: too much for this small motor (keep below ~1 A).', { i: amps(peak) }) : undefined;
      peak = Math.abs(current);
    },
    dispose() {
      el.speed = null;
    },
  };
  return model;
};

// ------------------------------------------------------------------ stepper motor

/**
 * Bipolar stepper (200 steps/rev). Each coil is a 20 Ω winding; the rotor turns
 * to follow the magnetic field set up by the two coil currents, so it works with
 * any driver (A4988, H-bridges, ...).
 */
export const stepperMotorModel: ModelFactory = (el, _part, ctx) => {
  const ap = ctx.node('A+');
  const am = ctx.node('A-');
  const bp = ctx.node('B+');
  const bm = ctx.node('B-');
  const RC = 20;
  // Electrical angle (radians); 4 full steps per electrical turn. Drivers hold full steps
  // with both coils on (45°, 135°, ...), so the rotor starts on one and that is 0°.
  let elec = Math.PI / 4;
  return {
    stamp(s) {
      s.conductance(ap, am, 1 / RC);
      s.conductance(bp, bm, 1 / RC);
    },
    update(v) {
      const ia = (v[ap] - v[am]) / RC;
      const ib = (v[bp] - v[bm]) / RC;
      if (Math.hypot(ia, ib) < 0.02) return; // no holding torque: stays put
      let d = Math.atan2(ib, ia) - elec;
      d = ((((d + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;
      if (Math.abs(d) < Math.PI * 0.95) elec += d;
    },
    frame() {
      const steps = (elec - Math.PI / 4) / (Math.PI / 2);
      const deg = (((steps * 1.8) % 360) + 360) % 360;
      el.angle = deg;
      el.value = deg.toFixed(0);
      el.units = '°';
    },
  };
};

// ------------------------------------------------------------------ A4988 driver

const MICROSTEPS: Record<string, number> = { '000': 1, '100': 2, '010': 4, '110': 8, '111': 16 };

/** A4988 stepper driver: one (micro)step per rising edge on STEP, direction from DIR. */
export const a4988Model: ModelFactory = (el, _part, ctx) => {
  const gnd = ctx.node('GND');
  const vmot = ctx.node('VMOT');
  const logic = new Rails(ctx.node('VDD'), gnd, 3);
  const motor = new Rails(vmot, gnd, 1);
  const en = input(ctx, 'EN', logic, false); // pulled down on the board: enabled
  const ms = ['MS1', 'MS2', 'MS3'].map((p) => input(ctx, p, logic, false));
  const reset = input(ctx, 'RESET', logic, true);
  const sleep = input(ctx, 'SLEEP', logic, true);
  const step = input(ctx, 'STEP', logic, false);
  const dir = input(ctx, 'DIR', logic, false);
  const outs = { a1: ctx.node('1A'), b1: ctx.node('1B'), a2: ctx.node('2A'), b2: ctx.node('2B') };
  let pos = 0; // in 1/16 steps
  let lastStep = false;
  let active = false;
  const G = 1 / 0.5;
  const model: SimModel = {
    stamp(s) {
      if (!active || !motor.on) return;
      const th = Math.PI / 4 + (pos * Math.PI) / 32;
      const vm = motor.supply;
      const g0 = motor.ground;
      const c = Math.cos(th);
      const sn = Math.sin(th);
      s.source(outs.a1, g0 + vm * (0.5 + 0.5 * c), G);
      s.source(outs.b1, g0 + vm * (0.5 - 0.5 * c), G);
      s.source(outs.a2, g0 + vm * (0.5 + 0.5 * sn), G);
      s.source(outs.b2, g0 + vm * (0.5 - 0.5 * sn), G);
    },
    check(v) {
      const a = logic.check(v);
      const b = motor.check(v);
      return a || b;
    },
    update(v) {
      const on = logic.on && !en(v) && sleep(v) && reset(v);
      if (logic.on && !reset(v)) pos = 0;
      if (on !== active) {
        active = on;
        ctx.markDirty();
      }
      const s = step(v);
      if (s && !lastStep && active) {
        const micro = MICROSTEPS[ms.map((m) => (m(v) ? '1' : '0')).join('')] ?? 1;
        pos += (dir(v) ? 1 : -1) * (16 / micro);
        ctx.markDirty();
      }
      lastStep = s;
    },
    frame() {
      el.active = active && motor.on;
      const vm = motor.supply;
      model.warning =
        active && vm > 1 && vm < 8
          ? tr('VMOT is {v} V; the A4988 needs 8–35 V for the motor.', { v: vm.toFixed(1) })
          : active && vm > 35
            ? tr('VMOT is {v} V; the A4988 allows at most 35 V.', { v: vm.toFixed(1) })
            : undefined;
    },
    dispose() {
      el.active = false;
    },
  };
  return model;
};

// ------------------------------------------------------------------ TA6586 H-bridge

/** TA6586 motor driver: FI/BI choose forward, reverse, brake (both HIGH) or coast (both LOW). */
export const ta6586Model: ModelFactory = (_el, _part, ctx) => {
  const gnd = ctx.node('GND');
  const rails = new Rails(ctx.node('VCC'), gnd, 2.5);
  const fiNode = ctx.node('FI');
  const biNode = ctx.node('BI');
  const fo = ctx.node('FO');
  const bo = ctx.node('BO');
  const G = 1 / 0.5;
  let fi = false;
  let bi = false;
  const model: SimModel = {
    stamp(s) {
      if (!rails.on || (!fi && !bi)) return; // unpowered or coasting: outputs open
      rails.drive(s, fo, fi && !bi, G, 0.3);
      rails.drive(s, bo, bi && !fi, G, 0.3);
    },
    check(v) {
      let changed = rails.check(v);
      // TTL-compatible inputs
      const f = v[fiNode] - v[gnd] > 2;
      const b = v[biNode] - v[gnd] > 2;
      if (f !== fi || b !== bi) {
        fi = f;
        bi = b;
        changed = true;
      }
      return changed;
    },
    frame() {
      model.warning = rails.supply > 14 ? tr('TA6586 supply is {v} V (maximum 14 V).', { v: rails.supply.toFixed(1) }) : undefined;
    },
  };
  return model;
};

// ------------------------------------------------------------------ 74HC595 shift register

export const hc595Model: ModelFactory = (_el, _part, ctx) => {
  const gnd = ctx.node('GND');
  const rails = new Rails(ctx.node('VCC'), gnd, 2);
  const q = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => ctx.node(`Q${i}`));
  const q7s = ctx.node('Q7S');
  const ds = input(ctx, 'DS', rails, false);
  const shcp = input(ctx, 'SH_CP', rails, false);
  const stcp = input(ctx, 'ST_CP', rails, false);
  const mr = input(ctx, 'MR', rails, true); // beginners often leave these open: treat as wired correctly
  const oe = input(ctx, 'OE', rails, false);
  const looseMR = !ctx.connected('MR');
  const looseOE = !ctx.connected('OE');
  let shift = 0;
  let latch = 0;
  let enabled = true;
  let lastSh = false;
  let lastSt = false;
  const G = 1 / 50;
  const model: SimModel = {
    stamp(s) {
      if (!rails.on) return;
      if (enabled) q.forEach((node, i) => rails.drive(s, node, ((latch >> i) & 1) === 1, G));
      rails.drive(s, q7s, (shift & 0x80) !== 0, G);
    },
    check: (v) => rails.check(v),
    update(v) {
      if (!rails.on) return;
      const before = latch * 512 + shift * 2 + (enabled ? 1 : 0);
      const sh = shcp(v);
      const st = stcp(v);
      if (!mr(v)) shift = 0;
      else if (sh && !lastSh) shift = ((shift << 1) | (ds(v) ? 1 : 0)) & 0xff;
      if (st && !lastSt) latch = shift;
      enabled = !oe(v);
      lastSh = sh;
      lastSt = st;
      if (latch * 512 + shift * 2 + (enabled ? 1 : 0) !== before) ctx.markDirty();
    },
    frame() {
      model.warning =
        looseMR && looseOE
          ? tr('Connect MR (pin 10) to 5V and OE (pin 13) to GND; on a real chip they must not be left open.')
          : looseMR
            ? tr('Connect MR (pin 10) to 5V; on a real chip it must not be left open.')
            : looseOE
              ? tr('Connect OE (pin 13) to GND; on a real chip it must not be left open.')
              : undefined;
    },
  };
  return model;
};

// ------------------------------------------------------------------ 555 timer

export const ne555Model: ModelFactory = (_el, _part, ctx) => {
  const gnd = ctx.node('GND');
  const vcc = ctx.node('VCC');
  const rails = new Rails(vcc, gnd, 2);
  const ctrl = ctx.node('CTRL');
  const trig = ctx.node('TRIG');
  const thr = ctx.node('THR');
  const out = ctx.node('OUT');
  const dis = ctx.node('DIS');
  const resetNode = ctx.connected('RESET') ? ctx.node('RESET') : -1;
  let q = false;
  return {
    stamp(s) {
      if (!rails.on) return;
      // Internal 5k/5k/5k divider: CTRL sits at 2/3 VCC, the trigger reference at 1/3
      s.conductance(vcc, ctrl, 1 / 5000);
      s.conductance(ctrl, gnd, 1 / 10000);
      rails.drive(s, out, q, 1 / 10, 1.5);
      if (!q) s.conductance(dis, gnd, 1 / 10);
    },
    check: (v) => rails.check(v),
    update(v) {
      if (!rails.on) {
        q = false;
        return;
      }
      const g = v[gnd];
      const vc = v[ctrl] - g;
      const reset = resetNode >= 0 && v[resetNode] - g < 0.7;
      const next = reset ? false : v[trig] - g < vc / 2 ? true : v[thr] - g > vc ? false : q;
      if (next !== q) {
        q = next;
        ctx.markDirty();
      }
    },
  };
};

// ------------------------------------------------------------------ WS2812 strip

/** WS2812 supply current at 5 V: about 1 mA per LED idle, plus 20 mA per colour channel at full brightness. */
const WS2812_IDLE = 0.001;
const WS2812_CHANNEL = 0.02;

export const ws2812Model: ModelFactory = (el, part, ctx) => {
  const gnd = ctx.node('GND');
  const vdd = ctx.node('5V');
  const rails = new Rails(vdd, gnd, 3.5);
  const din = ctx.node('DIN');
  const count = Math.max(1, Math.min(144, Math.round(Number(part.props.count) || 8)));
  let colors: [number, number, number][] = Array.from({ length: count }, () => [0, 0, 0] as [number, number, number]);
  const bits: number[] = [];
  let level = false;
  let riseAt = 0;
  let lastFall = -1;
  let edges = 0;
  let changed = true;
  /** The strip's load on its supply, as a conductance drawing the right current at 5 V. */
  const load = () => {
    let amps = count * WS2812_IDLE;
    for (const [r, g, b] of colors) amps += ((r + g + b) / 255) * WS2812_CHANNEL;
    return amps / 5;
  };
  let g = load();
  const latch = () => {
    if (!bits.length) return;
    const byte = (i: number) => {
      let b = 0;
      for (let k = 0; k < 8; k++) b = (b << 1) | (bits[i * 8 + k] ?? 0);
      return b;
    };
    // Each LED takes the first 24 bits (green, red, blue) and passes the rest on
    const next = colors.map((c, i) =>
      i * 24 + 23 < bits.length ? ([byte(i * 3 + 1), byte(i * 3), byte(i * 3 + 2)] as [number, number, number]) : c,
    );
    colors = next;
    bits.length = 0;
    changed = true;
    g = load();
    ctx.markDirty();
  };
  return {
    stamp(s) {
      s.conductance(vdd, gnd, g);
    },
    check: (v) => rails.check(v),
    update(v, t) {
      if (!rails.on) return;
      const high = v[din] - v[gnd] > rails.supply * 0.6;
      if (high === level) return;
      level = high;
      if (high) {
        if (lastFall >= 0 && t - lastFall > 50e-6) latch(); // reset code: start of a new frame
        riseAt = t;
      } else {
        bits.push(t - riseAt > 0.6e-6 ? 1 : 0);
        lastFall = t;
        const mine = ++edges;
        ctx.schedule(60e-6, () => {
          if (edges === mine) latch();
        });
      }
    },
    frame() {
      const on = rails.on;
      if (changed || !on) {
        el.colors = on ? colors : [];
        changed = false;
      }
    },
    dispose() {
      el.colors = [];
    },
  };
};

// ------------------------------------------------------------------ IR remote and receiver

/** Links IR remotes to IR receivers during a simulation. */
const irBus = new EventTarget();

/** NEC remote (address 0): one frame per press, repeat codes while held. */
export const irRemoteModel: ModelFactory = (el, _part, ctx) => {
  let held = 0;
  const send = (code: number, repeat: boolean) => irBus.dispatchEvent(new CustomEvent('ir', { detail: { code, repeat } }));
  const down = (e: Event) => {
    const code = (e as CustomEvent).detail.irCode;
    if (code === undefined) return;
    const press = ++held;
    send(code, false);
    const again = () => {
      if (held !== press) return;
      send(code, true);
      ctx.schedule(0.108, again);
    };
    ctx.schedule(0.108, again);
  };
  const up = () => {
    held++;
  };
  el.addEventListener('button-press', down);
  el.addEventListener('button-release', up);
  return {
    dispose() {
      el.removeEventListener('button-press', down);
      el.removeEventListener('button-release', up);
    },
  };
};

/** IR receiver (38 kHz demodulator): DAT idles HIGH and goes LOW while IR light is received. */
export const irReceiverModel: ModelFactory = (_el, _part, ctx) => {
  const gnd = ctx.node('GND');
  const rails = new Rails(ctx.node('VCC'), gnd, 2.5);
  const dat = ctx.node('DAT');
  let mark = false;
  let busyUntil = -1;
  const play = (pulses: number[]) => {
    // pulses: alternating mark / space durations in µs, starting with a mark
    let at = 0;
    pulses.forEach((us, i) => {
      const on = i % 2 === 0;
      ctx.schedule(Math.max(1e-6, at), () => {
        mark = on;
        ctx.markDirty();
      });
      at += us * 1e-6;
    });
    ctx.schedule(at, () => {
      mark = false;
      ctx.markDirty();
    });
    busyUntil = ctx.time() + at;
  };
  const receive = (e: Event) => {
    if (!rails.on || ctx.time() < busyUntil) return;
    const { code, repeat } = (e as CustomEvent).detail as { code: number; repeat: boolean };
    if (repeat) return play([9000, 2250, 562]);
    const pulses = [9000, 4500];
    for (const byte of [0x00, 0xff, code & 0xff, ~code & 0xff]) {
      for (let k = 0; k < 8; k++) pulses.push(562, (byte >> k) & 1 ? 1687 : 562);
    }
    pulses.push(562);
    play(pulses);
  };
  irBus.addEventListener('ir', receive);
  return {
    stamp(s) {
      if (!rails.on) return;
      if (mark) s.source(dat, rails.ground, 1 / 100);
      else s.source(dat, rails.ground + rails.supply, 1 / 10000); // internal pull-up
    },
    check: (v) => rails.check(v),
    dispose() {
      irBus.removeEventListener('ir', receive);
    },
  };
};

// ------------------------------------------------------------------ MFRC522 RFID

/** ISO 14443-A CRC (as computed by the MFRC522), low byte first. */
export function crcA(data: number[]): [number, number] {
  let crc = 0x6363;
  for (let b of data) {
    b = (b ^ (crc & 0xff)) & 0xff;
    b = (b ^ (b << 4)) & 0xff;
    crc = ((crc >> 8) ^ (b << 8) ^ (b << 3) ^ (b >> 4)) & 0xffff;
  }
  return [crc & 0xff, crc >> 8];
}

export const RFID_TAGS: Record<string, { label: string; uid: number[] }> = {
  card: { label: 'White card', uid: [0xa3, 0x5f, 0x12, 0x9c] },
  fob: { label: 'Blue key fob', uid: [0x04, 0x7b, 0xc2, 0x1e] },
};

/** A MIFARE Classic 1K tag: 64 blocks of 16 bytes. */
class MifareTag {
  state: 'idle' | 'ready' | 'active' | 'halt' = 'idle';
  memory: Uint8Array;
  pendingWrite = -1;
  constructor(public uid: number[]) {
    this.memory = new Uint8Array(64 * 16);
    const bcc = uid.reduce((a, b) => a ^ b, 0);
    this.memory.set([...uid, bcc, 0x08, 0x04, 0x00, 0x62, 0x63, 0x64, 0x65, 0x66, 0x67, 0x68, 0x69], 0);
    for (let sector = 0; sector < 16; sector++) {
      // Sector trailer: key A (reads as zeros), access bits, key B
      this.memory.set([0, 0, 0, 0, 0, 0, 0xff, 0x07, 0x80, 0x69, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff], (sector * 4 + 3) * 16);
    }
  }
  get bcc() {
    return this.uid.reduce((a, b) => a ^ b, 0);
  }
  /** Answer a frame from the reader; null = no answer. `bits` is the length of the last byte of the answer. */
  receive(frame: number[], lastBits: number): { data: number[]; bits: number } | null {
    const cmd = frame[0];
    const withCrc = (d: number[]) => ({ data: [...d, ...crcA(d)], bits: 0 });
    if (this.pendingWrite >= 0) {
      const block = this.pendingWrite;
      this.pendingWrite = -1;
      if (frame.length >= 16 && block > 0) this.memory.set(frame.slice(0, 16), block * 16);
      return { data: [0x0a], bits: 4 };
    }
    if (lastBits === 7 && frame.length === 1 && (cmd === 0x26 || cmd === 0x52)) {
      // REQA / WUPA
      if (this.state === 'idle' || (cmd === 0x52 && this.state === 'halt')) {
        this.state = 'ready';
        return { data: [0x04, 0x00], bits: 0 };
      }
      return null;
    }
    if (this.state === 'idle' || this.state === 'halt') return null;
    if (cmd === 0x93) {
      if (frame[1] === 0x20) return { data: [...this.uid, this.bcc], bits: 0 }; // anticollision
      if (frame[1] === 0x70 && frame.slice(2, 6).every((b, i) => b === this.uid[i])) {
        this.state = 'active';
        return withCrc([0x08]); // SAK: MIFARE Classic 1K
      }
      return null;
    }
    if (cmd === 0x50) {
      this.state = 'halt'; // HLTA: no answer
      return null;
    }
    if (this.state !== 'active') return null;
    if (cmd === 0x30 && frame[1] < 64) return withCrc([...this.memory.slice(frame[1] * 16, frame[1] * 16 + 16)]);
    if (cmd === 0xa0 && frame[1] < 64) {
      this.pendingWrite = frame[1];
      return { data: [0x0a], bits: 4 };
    }
    return { data: [0x04], bits: 4 }; // NAK for anything else
  }
}

/** MFRC522 reader on the hardware SPI bus, register-level, enough for the MFRC522 library. */
export const mfrc522Model: ModelFactory = (el, part, ctx) => {
  const gnd = ctx.node('GND');
  const rails = new Rails(ctx.node('3.3V'), gnd, 2.5);
  const sda = ctx.node('SDA');
  const rstNode = ctx.connected('RST') ? ctx.node('RST') : -1;
  const regs = new Uint8Array(64);
  let fifo: number[] = [];
  let selected = false;
  let inReset = false;
  let readAddr = -1; // register whose value goes out with the next byte
  let writeAddr = -1;
  let first = true;
  let lastBits = 0;
  let tagKey = '';
  let tag: MifareTag | null = null;
  const tags = new Map<string, MifareTag>(); // keep tag memory while the simulation runs

  const resetRegs = () => {
    regs.fill(0);
    regs[0x01] = 0x20; // CommandReg
    regs[0x14] = 0x80; // TxControlReg
    regs[0x37] = 0x92; // VersionReg: MFRC522 v2.0
    fifo = [];
  };
  resetRegs();

  const currentTag = () => {
    const key = String(part.props.tag ?? 'none');
    if (key !== tagKey) {
      tagKey = key;
      const spec = RFID_TAGS[key];
      if (spec && !tags.has(key)) tags.set(key, new MifareTag(spec.uid));
      tag = spec ? tags.get(key)! : null;
      if (tag) tag.state = 'idle'; // a tag brought into the field starts afresh
    }
    return tag;
  };

  const transceive = () => {
    const frame = fifo;
    fifo = [];
    const answer = currentTag()?.receive(frame, regs[0x0d] & 0x07) ?? null;
    if (!answer) {
      regs[0x04] |= 0x01; // TimerIRq: no answer (timeout)
      return;
    }
    fifo = answer.data.slice();
    lastBits = answer.bits;
    regs[0x04] |= 0x70; // TxIRq | RxIRq | IdleIRq
  };

  const readReg = (r: number) => {
    switch (r) {
      case 0x09:
        return fifo.length ? fifo.shift()! : 0;
      case 0x0a:
        return Math.min(64, fifo.length);
      case 0x0c:
        return lastBits & 0x07;
      case 0x37:
        return 0x92;
      default:
        return regs[r];
    }
  };

  const writeReg = (r: number, val: number) => {
    switch (r) {
      case 0x01: {
        const cmd = val & 0x0f;
        if (cmd === 0x0f) {
          resetRegs();
          return;
        }
        regs[0x01] = cmd;
        if (cmd === 0x03) {
          // CalcCRC over the FIFO
          const [lo, hi] = crcA(fifo);
          fifo = [];
          regs[0x22] = lo;
          regs[0x21] = hi;
          regs[0x05] |= 0x04;
        } else if (cmd === 0x0e) {
          // MFAuthent: the reader handles the crypto; accept the key
          fifo = [];
          regs[0x08] |= 0x08;
          regs[0x04] |= 0x10;
        } else if (cmd === 0x0c && regs[0x0d] & 0x80) {
          transceive();
        }
        return;
      }
      case 0x04:
      case 0x05:
        // Set1 bit: 1 sets the marked bits, 0 clears them
        if (val & 0x80) regs[r] |= val & 0x7f;
        else regs[r] &= ~val & 0xff;
        return;
      case 0x09:
        if (fifo.length < 64) fifo.push(val);
        return;
      case 0x0a:
        if (val & 0x80) fifo = [];
        return;
      case 0x0d:
        regs[0x0d] = val & 0x7f;
        if (val & 0x80 && regs[0x01] === 0x0c) transceive();
        return;
      default:
        regs[r] = val;
    }
  };

  const wired = ctx.spi({
    pins: { sck: 'SCK', mosi: 'MOSI', miso: 'MISO' },
    selected: () => selected && rails.on && !inReset,
    transfer(byte) {
      const out = readAddr >= 0 ? readReg(readAddr) : 0;
      if (first) {
        first = false;
        const addr = (byte >> 1) & 0x3f;
        if (byte & 0x80) readAddr = addr;
        else {
          writeAddr = addr;
          readAddr = -1;
        }
      } else if (writeAddr >= 0) {
        writeReg(writeAddr, byte);
      } else {
        // In a read, each further byte names the next register (0 ends it)
        readAddr = byte & 0x80 ? (byte >> 1) & 0x3f : -1;
      }
      return out;
    },
  });

  const model: SimModel = {
    check: (v) => rails.check(v),
    update(v) {
      const g = v[gnd];
      const sel = v[sda] - g < 1.2;
      if (sel !== selected) {
        selected = sel;
        first = true;
        readAddr = -1;
        writeAddr = -1;
      }
      const rst = rstNode >= 0 && v[rstNode] - g < 1.0;
      if (inReset && !rst) resetRegs();
      inReset = rst;
    },
    frame() {
      el.powered = rails.on;
      model.warning = wired
        ? undefined
        : tr('Wire the reader to the hardware SPI pins: SCK → D13, MOSI → D11, MISO → D12 (SDA can go to any pin, e.g. D10).');
    },
    dispose() {
      el.powered = false;
    },
  };
  return model;
};

// ------------------------------------------------------------------ SSD1306 OLED

/** Parameter bytes that follow each multi-byte SSD1306 command. */
const SSD1306_PARAMS: Record<number, number> = {
  0x20: 1, 0x21: 2, 0x22: 2, 0x26: 6, 0x27: 6, 0x29: 5, 0x2a: 5, 0x81: 1, 0x8d: 1,
  0xa3: 2, 0xa8: 1, 0xad: 1, 0xd3: 1, 0xd5: 1, 0xd8: 1, 0xd9: 1, 0xda: 1, 0xdb: 1,
};

/**
 * SSD1306 128x64 OLED controller on I2C: the command set the Adafruit and
 * U8g2 libraries use (addressing modes, column/page ranges, contrast, invert,
 * flips, start line and offset). Scrolling commands are accepted but ignored.
 */
export const ssd1306Model: ModelFactory = (el, part, ctx) => {
  const rails = new Rails(ctx.node('VCC'), ctx.node('GND'), 2.5);
  const ram = new Uint8Array(1024); // 8 pages x 128 columns, LSB = top pixel
  const lit = new Uint8Array(128 * 64);
  let dirty = true;
  // Controller state (reset values from the datasheet)
  let displayOn = false, invert = false, allOn = false, remap = false, comDec = false;
  let contrast = 0x7f, startLine = 0, offset = 0, mode = 2;
  let col = 0, page = 0, colStart = 0, colEnd = 127, pageStart = 0, pageEnd = 7;
  // Transaction state
  let control = true; // the next byte is a control byte
  let single = false; // Co = 1: one byte, then another control byte
  let isData = false;
  let cmd: number[] = [];
  let wasOn = false;

  const reset = () => {
    ram.fill(0);
    displayOn = invert = allOn = remap = comDec = false;
    contrast = 0x7f; startLine = offset = 0; mode = 2;
    col = page = colStart = pageStart = 0; colEnd = 127; pageEnd = 7;
    cmd = [];
    dirty = true;
  };

  const command = (c: number[]) => {
    const op = c[0];
    if (op <= 0x0f) col = (col & 0xf0) | op;
    else if (op <= 0x1f) col = ((op & 0x0f) << 4) | (col & 0x0f);
    else if (op === 0x20) mode = c[1] & 3;
    else if (op === 0x21) { colStart = col = c[1] & 127; colEnd = c[2] & 127; }
    else if (op === 0x22) { pageStart = page = c[1] & 7; pageEnd = c[2] & 7; }
    else if (op >= 0x40 && op <= 0x7f) startLine = op & 63;
    else if (op === 0x81) contrast = c[1];
    else if (op === 0xa0 || op === 0xa1) remap = op === 0xa1;
    else if (op === 0xa4 || op === 0xa5) allOn = op === 0xa5;
    else if (op === 0xa6 || op === 0xa7) invert = op === 0xa7;
    else if (op === 0xae || op === 0xaf) displayOn = op === 0xaf;
    else if (op >= 0xb0 && op <= 0xb7) page = op & 7;
    else if (op === 0xc0 || op === 0xc8) comDec = op === 0xc8;
    else if (op === 0xd3) offset = c[1] & 63;
    dirty = true;
  };

  const commandByte = (b: number) => {
    cmd.push(b);
    if (cmd.length > (SSD1306_PARAMS[cmd[0]] ?? 0)) {
      command(cmd);
      cmd = [];
    }
  };

  const dataByte = (b: number) => {
    ram[page * 128 + col] = b;
    dirty = true;
    if (mode === 0) {
      if (++col > colEnd) {
        col = colStart;
        if (++page > pageEnd) page = pageStart;
      }
    } else if (mode === 1) {
      if (++page > pageEnd) {
        page = pageStart;
        if (++col > colEnd) col = colStart;
      }
    } else if (++col > 127) col = 0;
  };

  const address = () => (String(part.props.address) === '0x3D' ? 0x3d : 0x3c);
  const wired = ctx.i2c({
    pins: { sda: 'SDA', scl: 'SCL' },
    answers: (a) => rails.on && a === address(),
    begin() {
      control = true;
    },
    write(b) {
      if (control) {
        single = (b & 0x80) !== 0;
        isData = (b & 0x40) !== 0;
        control = false;
      } else {
        if (isData) dataByte(b);
        else commandByte(b);
        if (single) control = true;
      }
      return true;
    },
    read: () => (displayOn ? 0x00 : 0x40), // status byte: bit 6 = display off
  });

  const render = () => {
    for (let y = 0; y < 64; y++) {
      const com = comDec ? y : 63 - y;
      const row = (com + startLine + offset) & 63;
      const base = (row >> 3) * 128;
      const bit = 1 << (row & 7);
      for (let x = 0; x < 128; x++) {
        const c = remap ? x : 127 - x;
        const on = allOn || (ram[base + c] & bit) !== 0;
        lit[y * 128 + x] = on !== invert ? 1 : 0;
      }
    }
  };

  const model: SimModel = {
    check(v) {
      const changed = rails.check(v);
      if (rails.on !== wasOn) {
        wasOn = rails.on;
        if (wasOn) reset(); // power-on reset
        dirty = true;
      }
      return changed;
    },
    frame() {
      const on = rails.on;
      if (dirty) {
        dirty = false;
        if (on && displayOn) {
          render();
          el.show(lit, contrast / 255);
        } else el.show(null);
      }
      const bus = ctx.i2cPins();
      model.warning = wired
        ? undefined
        : bus
          ? tr('Wire the display to the I²C pins: SDA → {sda}, SCL → {scl}.', bus)
          : tr('Wire the display to an Arduino or ATtiny: SDA and SCL go to its I²C pins.');
    },
    dispose() {
      el.show(null);
    },
  };
  return model;
};

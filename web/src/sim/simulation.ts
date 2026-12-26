import { t as tr } from '../i18n';
import { avrInstruction, type AVRTWI, type CPU, type TWIEventHandler } from 'avr8js';
import { AVRRunner } from './avr';
import { PinI2cBus } from './usi';
import { SoftSerial } from './mcu';
import { Solver } from './solver';
import { referenceModel, TIME_STEP } from './analog';
import { RmsMeter } from './ac';
import type { I2cDevice, SimContext, SimModel, SpiDevice } from './model';
import { buildNetlist } from '../circuit/netlist';
import { partDef } from '../circuit/parts';
import { pinKey, type PartData, type WireData, type WorldPin } from '../types';

export interface SimulationOptions {
  parts: PartData[];
  wires: WireData[];
  /** Compiled firmware; empty when the circuit has no Arduino. */
  hex: string;
  elementOf(id: string): any;
  pinsOf(id: string): WorldPin[];
  /** Baud rate the sketch opens Serial at, for chips that bit-bang it; null when it doesn't use Serial. */
  serialBaud?: number | null;
  onSerial(text: string): void;
  onStatus(status: { speed: number; time: number }): void;
  onWarning(partId: string, warning: string | undefined): void;
  log(msg: string): void;
}

/** A measured voltage: RMS if `ac`. */
export interface Measured {
  value: number;
  ac: boolean;
  /** Still being measured */
  pending?: boolean;
}

interface Probe {
  a: number;
  /** Reference node, or -1 for 0 V */
  b: number;
  meter: RmsMeter;
  /** When it was last read (wall clock) */
  used: number;
}

const MAX_ITERATIONS = 40;
/** Max wall-clock time spent executing per animation frame. */
const FRAME_BUDGET_MS = 28;

export class Simulation {
  readonly avr: AVRRunner;
  /** Clock rate of the simulated microcontroller. */
  readonly clockHz: number;
  private softSerial: SoftSerial | null = null;
  /** Part type of the simulated Arduino board, or null when the circuit has none. */
  readonly boardType: string | null;
  /** Part id of the simulated Arduino board, or null. */
  readonly boardId: string | null;
  private solver = new Solver();
  private models: { id: string; model: SimModel; warning?: string; groundWarning?: string }[] = [];
  private boardModel: (SimModel & { halted?: boolean }) | null = null;
  private nodeOfNet = new Map<number, number>();
  private netOf = new Map<string, number>();
  /** Fixed-step integration (capacitors) */
  private stepCycles = 0;
  private tickDue = false;
  private settled = false;
  private dirty = true;
  private running = false;
  private raf = 0;
  private lastTs = 0;
  private audioCtx: AudioContext | null = null;
  private rxQueue: number[] = [];
  private serialBuf = '';
  private txLedUntil = 0;
  private boardEl: any;
  /** Nodes of circuits fed by a mains outlet: their voltages are read as averages, not at one instant */
  private acNodes = new Set<number>();
  /** Node pairs being averaged because a meter or the pointer is on them */
  private probes = new Map<string, Probe>();

  constructor(private opts: SimulationOptions) {
    const boards = opts.parts.filter((p) => partDef(p.type).board);
    const sources = opts.parts.filter((p) => partDef(p.type).source);
    if (boards.length === 0 && sources.length === 0) {
      throw new Error(tr('Add an Arduino board or a power source (battery, power supply) to the circuit first.'));
    }
    if (boards.length > 1) opts.log(tr('Note: only the first Arduino board is simulated.'));
    // Without a board the CPU never executes; it only keeps time and runs scheduled events.
    this.avr = new AVRRunner(boards.length ? opts.hex : '', boards.length ? partDef(boards[0].type).board!.mcu : undefined);
    this.clockHz = this.avr.clockHz;
    this.boardType = boards[0]?.type ?? null;
    this.boardId = boards[0]?.id ?? null;

    const net = buildNetlist(opts.parts, opts.wires, opts.pinsOf);
    this.isConnected = (partId, pin) => {
      const netId = net.netOf.get(pinKey(partId, pin));
      if (netId === undefined) return false;
      return (net.members.get(netId) ?? []).some((k) => {
        const owner = k.slice(0, k.indexOf(':'));
        return owner !== partId && !containers.has(owner);
      });
    };
    this.netOf = net.netOf;
    const nodeOfNet = this.nodeOfNet;
    const nodeFor = (key: string) => {
      let netId = net.netOf.get(key);
      if (netId === undefined) {
        netId = -1 - nodeOfNet.size; // unknown pin: give it a private node
        net.netOf.set(key, netId);
      }
      let node = nodeOfNet.get(netId);
      if (node === undefined) {
        node = nodeOfNet.size;
        nodeOfNet.set(netId, node);
      }
      return node;
    };
    const containers = new Set(opts.parts.filter((p) => partDef(p.type).type.startsWith('breadboard')).map((p) => p.id));

    try {
      this.audioCtx = new AudioContext();
    } catch {
      this.audioCtx = null;
    }

    const circuitOf = this.circuits(net.netOf);
    const cut = this.signalsWithoutGround(net, circuitOf, containers);
    let board: SimModel | null = null;
    const spiDevices: SpiDevice[] = [];
    const i2cDevices: I2cDevice[] = [];
    const sameNet = (a: string, b: string) => {
      const na = net.netOf.get(a);
      return na !== undefined && na === net.netOf.get(b);
    };
    for (const part of opts.parts) {
      const def = partDef(part.type);
      if (def.board && part !== boards[0]) continue;
      const el = opts.elementOf(part.id);
      const lost = cut.get(part.id);
      const ctx: SimContext = {
        // A signal with no common ground reads as an unconnected pin
        node: (pin) => (lost?.includes(pin) ? nodeFor(pinKey(part.id, `${pin}#nc`)) : nodeFor(pinKey(part.id, pin))),
        connected: (pin) => this.isConnected(part.id, pin),
        time: () => this.avr.cpu.cycles / this.clockHz,
        schedule: (seconds, fn) => {
          this.avr.cpu.addClockEvent(fn, Math.max(1, Math.round(seconds * this.clockHz)));
        },
        markDirty: () => {
          this.dirty = true;
        },
        audio: () => this.audioCtx,
        avr: def.board ? this.avr : undefined,
        log: opts.log,
        spi: (device) => {
          const b = boards[0];
          if (!b || [device.pins.sck, device.pins.mosi, device.pins.miso].some((p) => lost?.includes(p))) return false;
          const wired =
            sameNet(pinKey(part.id, device.pins.sck), pinKey(b.id, '13')) &&
            sameNet(pinKey(part.id, device.pins.mosi), pinKey(b.id, '11')) &&
            sameNet(pinKey(part.id, device.pins.miso), pinKey(b.id, '12'));
          if (wired) spiDevices.push(device);
          return wired;
        },
        i2c: (device) => {
          const b = boards[0];
          const pins = b && partDef(b.type).board!.i2c;
          if (!pins || [device.pins.sda, device.pins.scl].some((p) => lost?.includes(p))) return false;
          const wired =
            sameNet(pinKey(part.id, device.pins.sda), pinKey(b.id, pins.sda)) &&
            sameNet(pinKey(part.id, device.pins.scl), pinKey(b.id, pins.scl));
          if (wired) i2cDevices.push(device);
          return wired;
        },
        i2cPins: () => (boards[0] && partDef(boards[0].type).board!.i2c) || null,
      };
      // Models keep a reference to part.props so live edits (sensor sliders) apply immediately
      for (const [k, v] of Object.entries(def.defaults)) if (!(k in part.props)) part.props[k] = v;
      const model = def.model(el, part, ctx);
      if (def.board) {
        board = model;
        this.boardEl = el;
      }
      const groundWarning = lost
        ? tr('No common ground on {pins}: connect this part’s GND to the GND of the circuit at the other end (for example the Arduino’s GND).', {
            pins: lost.map((pin) => def.board?.pins.find((p) => p.pin === pin)?.label ?? pin).join(', '),
          })
        : undefined;
      this.models.push({ id: part.id, model, groundWarning });
    }
    this.boardModel = board;
    if (spiDevices.length) {
      const spi = this.avr.spi!;
      spi.onByte = (value) => {
        let reply = 0xff; // MISO idles high
        for (const dev of spiDevices) if (dev.selected()) reply = dev.transfer(value);
        this.avr.cpu.addClockEvent(() => spi.completeTransfer(reply), spi.transferCycles);
      };
    }
    if (i2cDevices.length && this.avr.twi) this.avr.twi.eventHandler = new I2cBus(this.avr.cpu, this.avr.twi, i2cDevices, this.clockHz);
    else if (i2cDevices.length && this.avr.usi) {
      // No TWI: follow the bus pin by pin (the ATtiny's USI)
      const usi = this.avr.usi;
      usi.bus = new PinI2cBus(usi.sdaPin, usi.sclPin, i2cDevices);
      const pins = partDef(boards[0].type).board!.i2c!;
      this.avr.busPins.add(pins.sda).add(pins.scl);
    }
    this.addReferences(net.netOf, circuitOf, board ? boards[0] : null, sources);
    this.warnMainsContact(net.netOf, circuitOf);
    this.solver.setNodeCount(nodeOfNet.size);
    if (this.models.some((m) => m.model.transient)) {
      this.stepCycles = Math.round(TIME_STEP * this.clockHz);
      this.avr.cpu.addClockEvent(this.onStep, this.stepCycles);
    }

    const received = (byte: number) => {
      this.serialBuf += String.fromCharCode(byte);
      this.txLedUntil = this.avr.cpu.cycles + this.clockHz * 0.05;
    };
    if (this.avr.usart) {
      this.avr.usart.onByteTransmit = received;
    } else if (boards.length && this.avr.spec.softSerial && opts.serialBaud) {
      const { tx, rx } = this.avr.spec.softSerial;
      this.softSerial = new SoftSerial(
        this.avr.cpu,
        this.clockHz,
        opts.serialBaud,
        [this.avr.port(tx[0]), tx[1]],
        [this.avr.port(rx[0]), rx[1]],
        this.avr.comparator,
        received,
      );
    }
  }

  /**
   * Which circuit each net belongs to: nets joined through a part (a resistor,
   * a module's supply pins, the Arduino) share one. Relay contacts and other
   * isolated pin groups don't join, and neither do logic signal pins, which
   * carry no return current: a signal needs a common ground as well.
   */
  private circuits(netOf: Map<string, number>): (netId: number) => number {
    const parent = new Map<number, number>();
    const find = (n: number): number => {
      while (parent.has(n) && parent.get(n) !== n) n = parent.get(n)!;
      return n;
    };
    const union = (a: number, b: number) => {
      const ra = find(a);
      const rb = find(b);
      if (ra !== rb) parent.set(ra, rb);
    };
    for (const part of this.opts.parts) {
      const def = partDef(part.type);
      const pins = this.opts.pinsOf(part.id).map((p) => p.name);
      for (const group of def.isolated ?? [pins]) {
        const nets = group
          .filter((pin) => !isSignal(def, pin))
          .map((pin) => netOf.get(pinKey(part.id, pin)))
          .filter((n): n is number => n !== undefined);
        for (let i = 1; i < nets.length; i++) union(nets[0], nets[i]);
      }
    }
    return find;
  }

  /**
   * Signal pins whose part has no ground in common with anything at the other
   * end of the wire, by part id. A signal passes when some other part on its
   * net is referenced to the same circuit as this part's GND.
   */
  private signalsWithoutGround(
    net: { netOf: Map<string, number>; members: Map<number, string[]> },
    circuitOf: (netId: number) => number,
    containers: Set<string>,
  ) {
    const typeOf = new Map(this.opts.parts.map((p) => [p.id, p.type]));
    /** The circuit a part's signals are referenced to: its GND's (undefined if GND is unwired). */
    const groundOf = (partId: string) => {
      const n = net.netOf.get(pinKey(partId, groundPin(partDef(typeOf.get(partId)!))));
      return n === undefined ? undefined : circuitOf(n);
    };
    // Circuits with a ground of their own: they hold a power source, or the supply
    // pins of a board or module. Signal pins don't join circuits, so a passive
    // network between them (a resistor in a data line, a button from one Arduino
    // pin to another) has none: it takes the ground of the signals on it.
    const powered = new Set<number>();
    const signalsIn = new Map<number, { partId: string; pin: string }[]>();
    for (const part of this.opts.parts) {
      const def = partDef(part.type);
      for (const { name } of this.opts.pinsOf(part.id)) {
        const n = net.netOf.get(pinKey(part.id, name));
        if (n === undefined) continue;
        const c = circuitOf(n);
        if (isSignal(def, name)) signalsIn.set(c, [...(signalsIn.get(c) ?? []), { partId: part.id, pin: name }]);
        else if (def.source || def.board || def.signals) powered.add(c);
      }
    }
    const cut = new Map<string, string[]>();
    for (const part of this.opts.parts) {
      const def = partDef(part.type);
      for (const pin of signalPins(def)) {
        const n = net.netOf.get(pinKey(part.id, pin));
        if (n === undefined) continue;
        const wired = (net.members.get(n) ?? []).some((k) => {
          const owner = k.slice(0, k.indexOf(':'));
          return owner !== part.id && !containers.has(owner);
        });
        if (!wired) continue;
        const mine = groundOf(part.id);
        if (mine === undefined) {
          cut.set(part.id, [...(cut.get(part.id) ?? []), pin]);
          continue;
        }
        // Grounds at the other end: the circuit's own, if it has one, and those of the signals on it
        const c = circuitOf(n);
        const base = pin.replace(/\.\d+$/, '');
        const shared =
          (powered.has(c) && c === mine) ||
          (signalsIn.get(c) ?? []).some(
            (sg) => !(sg.partId === part.id && sg.pin.replace(/\.\d+$/, '') === base) && groundOf(sg.partId) === mine,
          );
        if (!shared) cut.set(part.id, [...(cut.get(part.id) ?? []), pin]);
      }
    }
    return cut;
  }

  /**
   * Every electrically separate circuit (e.g. the load side of a relay powered
   * by its own supply) gets a 0 V reference: the Arduino's GND, or else the
   * negative terminal of its first battery / power supply.
   */
  private addReferences(netOf: Map<string, number>, circuitOf: (netId: number) => number, board: PartData | null, sources: PartData[]) {
    const referenced = new Set<number>();
    if (board) {
      const gnd = netOf.get(pinKey(board.id, partDef(board.type).board!.gnd));
      if (gnd !== undefined) referenced.add(circuitOf(gnd));
    }
    for (const src of sources) {
      const key = pinKey(src.id, partDef(src.type).reference ?? '-');
      const netId = netOf.get(key);
      if (netId === undefined || referenced.has(circuitOf(netId))) continue;
      referenced.add(circuitOf(netId));
      const node = this.nodeOfNet.get(netId);
      if (node !== undefined) this.models.push({ id: '', model: referenceModel(node) });
    }
  }

  /**
   * Find what the mains outlets feed. Low-voltage parts must stay separate from
   * them (behind relay contacts, an SSR or an isolated supply): warn on an outlet
   * joined to a board, a module or a battery. A 24 V transformer is exempt.
   */
  private warnMainsContact(netOf: Map<string, number>, circuitOf: (netId: number) => number) {
    const circuitsOf = (part: PartData, pins: string[]) =>
      pins.map((pin) => netOf.get(pinKey(part.id, pin))).filter((n): n is number => n !== undefined).map(circuitOf);
    const outlets = this.opts.parts.filter((p) => partDef(p.type).mains);
    if (!outlets.length) return;
    const fed = new Set(outlets.flatMap((p) => circuitsOf(p, ['L', 'N'])));
    for (const [net, node] of this.nodeOfNet) if (fed.has(circuitOf(net))) this.acNodes.add(node);
    for (const outlet of outlets) {
      if (String(outlet.props.standard) === '24') continue;
      const mine = new Set(circuitsOf(outlet, ['L', 'N']));
      const touched = this.opts.parts.filter((p) => {
        const def = partDef(p.type);
        if (def.mains) return false;
        const lowVoltage = this.opts.pinsOf(p.id).map((q) => q.name).filter((pin) =>
          def.board ? true : def.signals ? isSignal(def, pin) || pin === 'GND' : def.source ? pin === '+' || pin === '-' : false,
        );
        return circuitsOf(p, lowVoltage).some((c) => mine.has(c));
      });
      if (!touched.length) continue;
      this.models.find((m) => m.id === outlet.id)!.groundWarning = tr(
        'Danger: mains voltage reaches {parts}. In real life this destroys them and can kill. Keep the mains side separate: only relay contacts, a solid-state relay’s load terminals or an AC-DC supply’s input may touch it.',
        { parts: touched.map((p) => p.id).join(', ') },
      );
    }
  }

  get isRunning() {
    return this.running;
  }

  /** Live properties (sensor readings etc.) changed: re-solve the circuit. */
  markDirty() {
    this.dirty = true;
  }

  /** Invoke an action on a part's model (e.g. PIR "trigger"). */
  action(partId: string, name: string) {
    const m = this.models.find((m) => m.id === partId)?.model as any;
    m?.[name]?.();
  }

  /** Whether a pin is connected to another part (not just to breadboard holes). */
  isConnected: (partId: string, pin: string) => boolean;

  /** Extra readings of a part's model for its meter window (e.g. currents). */
  readingsOf(partId: string): [string, string][] {
    return this.models.find((m) => m.id === partId)?.model.readings?.() ?? [];
  }

  private nodeAt(partId: string, pin: string): number | null {
    const netId = this.netOf.get(pinKey(partId, pin));
    return (netId === undefined ? undefined : this.nodeOfNet.get(netId)) ?? null;
  }

  /**
   * Voltage of a pin relative to GND, or to another pin of the part; null if
   * nothing electrical is attached to it. In a circuit fed by the mains it is
   * measured over 0.1 s from the first call on (`pending` until then): the RMS
   * voltage where it alternates, otherwise the average.
   */
  measure(partId: string, pin: string, ref?: string): Measured | null {
    const a = this.nodeAt(partId, pin);
    const b = ref === undefined ? -1 : this.nodeAt(partId, ref);
    if (a === null || b === null) return null;
    const v = this.solver.voltages;
    const now = () => v[a] - (b < 0 ? 0 : v[b]);
    if (!this.acNodes.has(a) && !this.acNodes.has(b)) return { value: now(), ac: false };
    const key = `${a}:${b}`;
    const t = this.avr.cpu.cycles / this.clockHz;
    let probe = this.probes.get(key);
    if (!probe) {
      probe = { a, b, meter: new RmsMeter(t), used: 0 };
      probe.meter.set(now(), 0, t);
      this.probes.set(key, probe);
    }
    probe.used = performance.now();
    const m = probe.meter;
    m.advance(t);
    if (!m.ready) return { value: 0, ac: true, pending: true };
    // A rectified and smoothed voltage still ripples a little: that is DC
    const ripple = Math.sqrt(Math.max(0, m.vrms * m.vrms - m.mean * m.mean));
    return ripple > 0.5 * Math.abs(m.mean) && ripple > 1e-3 ? { value: m.vrms, ac: true } : { value: m.mean, ac: false };
  }

  private onStep = () => {
    if (!this.settled) {
      this.tickDue = true;
      this.dirty = true;
    }
    this.avr.cpu.addClockEvent(this.onStep, this.stepCycles);
  };

  /** Send text to the Arduino's serial port. */
  serialWrite(text: string) {
    const bytes = [...text].map((ch) => ch.charCodeAt(0) & 0xff);
    if (this.softSerial) this.softSerial.write(bytes);
    else this.rxQueue.push(...bytes);
  }

  start() {
    this.running = true;
    this.audioCtx?.resume().catch(() => {});
    this.lastTs = performance.now();
    this.solve();
    this.raf = requestAnimationFrame(this.frame);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
    for (const { id, model } of this.models) {
      model.dispose?.();
      this.opts.onWarning(id, undefined);
    }
    this.audioCtx?.close().catch(() => {});
  }

  private solve() {
    this.dirty = false;
    const s = this.solver;
    const models = this.models;
    let v: Float64Array = s.voltages;
    for (let iter = 0; iter < MAX_ITERATIONS; iter++) {
      s.begin();
      for (let i = 0; i < models.length; i++) models[i].model.stamp?.(s);
      v = s.solve();
      let changed = false;
      for (let i = 0; i < models.length; i++) {
        const m = models[i].model;
        if (m.check && m.check(v)) changed = true;
      }
      if (!changed) break;
    }
    const t = this.avr.cpu.cycles / this.clockHz;
    for (let i = 0; i < models.length; i++) models[i].model.update?.(v, t);
    for (const p of this.probes.values()) p.meter.set(v[p.a] - (p.b < 0 ? 0 : v[p.b]), 0, t);
    if (this.tickDue) {
      // Commit the time step; once nothing moves any more, stop stepping until the next change
      this.tickDue = false;
      let change = 0;
      for (let i = 0; i < models.length; i++) {
        const m = models[i].model;
        if (m.step) change = Math.max(change, m.step(v, TIME_STEP));
      }
      this.settled = change < 1e-6;
    } else {
      this.settled = false;
    }
  }

  /** Let time pass without executing code, still running scheduled events. */
  private idle(until: number) {
    const cpu = this.avr.cpu as any;
    while (cpu.cycles < until) {
      const next: number | undefined = cpu.nextClockEvent?.cycles;
      cpu.cycles = next !== undefined && next < until ? Math.max(cpu.cycles, next) : until;
      cpu.tick();
      if (this.dirty) this.solve();
    }
  }

  private frame = (ts: number) => {
    if (!this.running) return;
    const dt = Math.min(0.05, Math.max(0, (ts - this.lastTs) / 1000));
    this.lastTs = ts;
    const { cpu } = this.avr;
    const startCycles = cpu.cycles;
    const target = cpu.cycles + dt * this.clockHz;
    const deadline = performance.now() + FRAME_BUDGET_MS;
    try {
      while (cpu.cycles < target && performance.now() < deadline) {
        const chunkEnd = Math.min(target, cpu.cycles + 20000);
        if (this.rxQueue.length && this.avr.usart?.writeByte(this.rxQueue[0])) this.rxQueue.shift();
        if (!this.boardModel || this.boardModel.halted) {
          // No Arduino, or held in reset
          this.idle(chunkEnd);
          continue;
        }
        const words = this.avr.program.length;
        while (cpu.cycles < chunkEnd) {
          avrInstruction(cpu);
          // Relative jumps wrap around the end of flash (avr-gcc relies on it on 8 KB chips)
          if (cpu.pc >>> 0 >= words) cpu.pc = ((cpu.pc % words) + words) % words;
          cpu.tick();
          if (this.dirty) this.solve();
        }
      }
    } catch (e) {
      this.opts.log(tr('Simulation error: {error}', { error: (e as Error).message }));
      this.stop();
      return;
    }
    if (this.dirty) this.solve();
    const t = cpu.cycles / this.clockHz;
    for (const entry of this.models) {
      entry.model.frame?.(t);
      const warning = entry.groundWarning ?? entry.model.warning;
      if (warning !== entry.warning) {
        entry.warning = warning;
        this.opts.onWarning(entry.id, entry.warning);
      }
    }
    for (const [key, p] of this.probes) if (performance.now() - p.used > 1000) this.probes.delete(key);
    if (this.boardEl) this.boardEl.ledTX = cpu.cycles < this.txLedUntil;
    if (this.serialBuf) {
      this.opts.onSerial(this.serialBuf);
      this.serialBuf = '';
    }
    this.opts.onStatus({ speed: dt > 0 ? (cpu.cycles - startCycles) / (dt * this.clockHz) : 1, time: t });
    this.raf = requestAnimationFrame(this.frame);
  };
}

/**
 * Whether a pin is a logic signal: one of the part's declared signals, or any
 * I/O pin of a board (header duplicates such as A4.2 included). Signals are
 * read or driven relative to the part's ground and carry no return current.
 */
function isSignal(def: ReturnType<typeof partDef>, pin: string) {
  if (def.signals?.includes(pin)) return true;
  const base = pin.replace(/\.\d+$/, '');
  return !!def.board?.pins.some((p) => p.pin === base);
}

/** The signal pins to check for a common ground, without header duplicates. */
function signalPins(def: ReturnType<typeof partDef>): string[] {
  return def.signals ?? def.board?.pins.map((p) => p.pin) ?? [];
}

/** The pin a part's signals are referenced to. */
const groundPin = (def: ReturnType<typeof partDef>) => def.board?.gnd ?? 'GND';

/**
 * The Arduino's I²C bus with devices on it. Each byte takes as long as it
 * would at the SCL clock rate the sketch set (Wire defaults to 100 kHz).
 * Addresses nobody answers to are NACKed.
 */
class I2cBus implements TWIEventHandler {
  private current: I2cDevice | null = null;
  constructor(
    private cpu: CPU,
    private twi: AVRTWI,
    private devices: I2cDevice[],
    private clockHz: number,
  ) {}
  private after(bits: number, fn: () => void) {
    const cycles = Math.max(1, Math.round((bits * this.clockHz) / this.twi.sclFrequency));
    this.cpu.addClockEvent(fn, cycles);
  }
  private finish() {
    this.current?.end?.();
    this.current = null;
  }
  start() {
    this.finish();
    this.after(1, () => this.twi.completeStart());
  }
  stop() {
    this.finish();
    this.after(1, () => this.twi.completeStop());
  }
  connectToSlave(addr: number, write: boolean) {
    this.current = this.devices.find((d) => d.answers(addr)) ?? null;
    this.current?.begin?.(!write);
    const ack = this.current !== null;
    this.after(9, () => this.twi.completeConnect(ack));
  }
  writeByte(value: number) {
    const ack = this.current?.write?.(value) ?? false;
    this.after(9, () => this.twi.completeWrite(ack));
  }
  readByte() {
    const value = this.current?.read?.() ?? 0xff;
    this.after(9, () => this.twi.completeRead(value));
  }
}

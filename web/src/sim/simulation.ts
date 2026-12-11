import { avrInstruction } from 'avr8js';
import { AVRRunner, CLOCK_HZ } from './avr';
import { Solver } from './solver';
import type { SimContext, SimModel } from './model';
import { buildNetlist } from '../circuit/netlist';
import { partDef } from '../circuit/parts';
import { pinKey, type PartData, type WireData, type WorldPin } from '../types';

export interface SimulationOptions {
  parts: PartData[];
  wires: WireData[];
  hex: string;
  elementOf(id: string): any;
  pinsOf(id: string): WorldPin[];
  onSerial(text: string): void;
  onStatus(status: { speed: number; time: number }): void;
  onWarning(partId: string, warning: string | undefined): void;
  log(msg: string): void;
}

const MAX_ITERATIONS = 40;
/** Max wall-clock time spent executing per animation frame. */
const FRAME_BUDGET_MS = 28;

export class Simulation {
  readonly avr: AVRRunner;
  private solver = new Solver();
  private models: { id: string; model: SimModel; warning?: string }[] = [];
  private boardModel: SimModel & { halted?: boolean };
  private dirty = true;
  private running = false;
  private raf = 0;
  private lastTs = 0;
  private audioCtx: AudioContext | null = null;
  private rxQueue: number[] = [];
  private serialBuf = '';
  private txLedUntil = 0;
  private boardEl: any;

  constructor(private opts: SimulationOptions) {
    const boards = opts.parts.filter((p) => partDef(p.type).board);
    if (boards.length === 0) throw new Error('Add an Arduino board to the circuit first.');
    if (boards.length > 1) opts.log('Note: only the first Arduino board is simulated.');
    this.avr = new AVRRunner(opts.hex);

    const net = buildNetlist(opts.parts, opts.wires, opts.pinsOf);
    const nodeOfNet = new Map<number, number>();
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

    let board: SimModel | null = null;
    for (const part of opts.parts) {
      const def = partDef(part.type);
      if (def.board && part !== boards[0]) continue;
      const el = opts.elementOf(part.id);
      const ctx: SimContext = {
        node: (pin) => nodeFor(pinKey(part.id, pin)),
        connected: (pin) => {
          const netId = net.netOf.get(pinKey(part.id, pin));
          if (netId === undefined) return false;
          return net.members.get(netId)!.some((k) => {
            const owner = k.slice(0, k.indexOf(':'));
            return owner !== part.id && !containers.has(owner);
          });
        },
        time: () => this.avr.cpu.cycles / CLOCK_HZ,
        schedule: (seconds, fn) => {
          this.avr.cpu.addClockEvent(fn, Math.max(1, Math.round(seconds * CLOCK_HZ)));
        },
        markDirty: () => {
          this.dirty = true;
        },
        audio: () => this.audioCtx,
        avr: def.board ? this.avr : undefined,
        log: opts.log,
      };
      // Models keep a reference to part.props so live edits (sensor sliders) apply immediately
      for (const [k, v] of Object.entries(def.defaults)) if (!(k in part.props)) part.props[k] = v;
      const model = def.model(el, part, ctx);
      if (def.board) {
        board = model;
        this.boardEl = el;
      }
      this.models.push({ id: part.id, model });
    }
    this.boardModel = board!;
    this.solver.setNodeCount(nodeOfNet.size);

    this.avr.usart.onByteTransmit = (byte) => {
      this.serialBuf += String.fromCharCode(byte);
      this.txLedUntil = this.avr.cpu.cycles + CLOCK_HZ * 0.05;
    };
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

  /** Send text to the Arduino's serial port. */
  serialWrite(text: string) {
    for (const ch of text) this.rxQueue.push(ch.charCodeAt(0) & 0xff);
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
    const t = this.avr.cpu.cycles / CLOCK_HZ;
    for (let i = 0; i < models.length; i++) models[i].model.update?.(v, t);
  }

  private frame = (ts: number) => {
    if (!this.running) return;
    const dt = Math.min(0.05, Math.max(0, (ts - this.lastTs) / 1000));
    this.lastTs = ts;
    const { cpu } = this.avr;
    const startCycles = cpu.cycles;
    const target = cpu.cycles + dt * CLOCK_HZ;
    const deadline = performance.now() + FRAME_BUDGET_MS;
    try {
      while (cpu.cycles < target && performance.now() < deadline) {
        const chunkEnd = Math.min(target, cpu.cycles + 20000);
        if (this.rxQueue.length && this.avr.usart.writeByte(this.rxQueue[0])) this.rxQueue.shift();
        if (this.boardModel.halted) {
          // Held in reset: let time pass without executing code.
          cpu.cycles = chunkEnd;
          cpu.tick();
          if (this.dirty) this.solve();
          continue;
        }
        while (cpu.cycles < chunkEnd) {
          avrInstruction(cpu);
          cpu.tick();
          if (this.dirty) this.solve();
        }
      }
    } catch (e) {
      this.opts.log(`Simulation error: ${(e as Error).message}`);
      this.stop();
      return;
    }
    if (this.dirty) this.solve();
    const t = cpu.cycles / CLOCK_HZ;
    for (const entry of this.models) {
      entry.model.frame?.(t);
      if (entry.model.warning !== entry.warning) {
        entry.warning = entry.model.warning;
        this.opts.onWarning(entry.id, entry.warning);
      }
    }
    if (this.boardEl) this.boardEl.ledTX = cpu.cycles < this.txLedUntil;
    if (this.serialBuf) {
      this.opts.onSerial(this.serialBuf);
      this.serialBuf = '';
    }
    this.opts.onStatus({ speed: dt > 0 ? (cpu.cycles - startCycles) / (dt * CLOCK_HZ) : 1, time: t });
    this.raf = requestAnimationFrame(this.frame);
  };
}

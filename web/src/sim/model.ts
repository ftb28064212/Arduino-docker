import type { Solver } from './solver';
import type { AVRRunner } from './avr';
import type { PartData } from '../types';

export interface SimContext {
  /** Solver node index of one of this part's pins. */
  node(pin: string): number;
  /** Whether the pin is connected to anything besides itself. */
  connected(pin: string): boolean;
  /** Current simulated time in seconds. */
  time(): number;
  /** Run `fn` after `seconds` of simulated time. */
  schedule(seconds: number, fn: () => void): void;
  /** Request a new circuit solution (call after internal state changed). */
  markDirty(): void;
  audio(): AudioContext | null;
  /** Only for board parts. */
  avr?: AVRRunner;
  /** Report a log line (e.g. to the output panel). */
  log(msg: string): void;
  /**
   * Attach an SPI device to the Arduino's hardware SPI bus (D13 SCK, D11 MOSI,
   * D12 MISO). Returns false when its SCK/MOSI/MISO pins are not wired there.
   */
  spi(device: SpiDevice): boolean;
  /**
   * Attach an I²C device to the microcontroller's I²C bus (A4 SDA, A5 SCL on an
   * Arduino). Returns false when its SDA/SCL pins are not wired there.
   */
  i2c(device: I2cDevice): boolean;
  /** The pins the microcontroller's I²C bus is on, or null without one. */
  i2cPins(): { sda: string; scl: string } | null;
}

export interface I2cDevice {
  /** The device's pin names for the bus lines. */
  pins: { sda: string; scl: string };
  /** Whether the device answers to this 7-bit address right now (false while unpowered). */
  answers(address: number): boolean;
  /** A transaction addressed to the device begins (after START + address). */
  begin?(read: boolean): void;
  /** The Arduino wrote a byte; return true to ACK it. */
  write?(byte: number): boolean;
  /** The Arduino reads a byte. */
  read?(): number;
  /** STOP (or a repeated START) ends the transaction. */
  end?(): void;
}

export interface SpiDevice {
  /** The device's pin names for the bus lines. */
  pins: { sck: string; mosi: string; miso: string };
  /** Whether the device's chip select is active right now. */
  selected(): boolean;
  /** Exchange one byte: receives what the Arduino sent, returns the reply. */
  transfer(byte: number): number;
}

export interface SimModel {
  /** Add the part's conductances and sources to the circuit. */
  stamp?(s: Solver): void;
  /**
   * Inspect a tentative solution. Return true if the model changed its
   * internal state (e.g. a diode switched on) and the circuit must be
   * solved again.
   */
  check?(v: Float64Array): boolean;
  /** Final solution at simulated time t (seconds). */
  update?(v: Float64Array, t: number): void;
  /**
   * Models with internal state over time (capacitors) set this; the circuit is
   * then also solved at fixed time steps.
   */
  transient?: boolean;
  /**
   * Commit the solution of a fixed time step of `h` seconds. Returns how much
   * the state changed (volts), so the simulation can idle once settled.
   */
  step?(v: Float64Array, h: number): number;
  /** Extra lines for the part's meter window, as [label, value] (e.g. the current through it). */
  readings?(): [string, string][];
  /** Called once per animation frame to refresh visuals. */
  frame?(t: number): void;
  /** Called after the simulation stopped. */
  dispose?(): void;
  /** A warning to display next to the part (e.g. LED over-current). */
  warning?: string;
}

export type ModelFactory = (el: any, part: PartData, ctx: SimContext) => SimModel;

/** Time-weighted average of a value (used for PWM brightness, etc.). */
export class Averager {
  private value = 0;
  private since = 0;
  private acc = 0;
  private start = 0;

  set(value: number, t: number) {
    if (value === this.value) return;
    this.acc += this.value * (t - this.since);
    this.value = value;
    this.since = t;
  }

  /** Average since the previous read. */
  read(t: number): number {
    const span = t - this.start;
    const acc = this.acc + this.value * (t - this.since);
    this.acc = 0;
    this.since = t;
    this.start = t;
    return span > 0 ? acc / span : this.value;
  }
}

import { avrInstruction, AVRTWI, CPU, type AVRIOPort, type TWIEventHandler } from 'avr8js';
import { MCUS, type McuId, type McuPeripherals, type McuSpec } from './mcu';


/** Parse an Intel HEX file into a flash image. */
export function loadHex(source: string, target: Uint8Array) {
  let base = 0;
  for (const raw of source.split('\n')) {
    const line = raw.trim();
    if (!line.startsWith(':')) continue;
    const bytes = line.slice(1).match(/../g)!.map((b) => parseInt(b, 16));
    const [count, hi, lo, type] = bytes;
    const addr = (hi << 8) | lo;
    if (type === 0) {
      for (let i = 0; i < count; i++) {
        const a = base + addr + i;
        if (a < target.length) target[a] = bytes[4 + i];
      }
    } else if (type === 2) {
      base = ((bytes[4] << 8) | bytes[5]) << 4;
    } else if (type === 4) {
      base = ((bytes[4] << 8) | bytes[5]) << 16;
    } else if (type === 1) {
      break;
    }
  }
}

/**
 * I2C bus with no devices attached: every address is NACKed so that sketches
 * using Wire don't hang forever waiting for a reply.
 */
class EmptyTWIBus implements TWIEventHandler {
  constructor(private twi: AVRTWI) {}
  start() {
    this.twi.completeStart();
  }
  stop() {
    this.twi.completeStop();
  }
  connectToSlave() {
    this.twi.completeConnect(false);
  }
  writeByte() {
    this.twi.completeWrite(false);
  }
  readByte() {
    this.twi.completeRead(0xff);
  }
}

/** A microcontroller (ATmega328P, ATtiny85, ...) with its peripherals. */
export class AVRRunner {
  readonly spec: McuSpec;
  readonly program: Uint16Array;
  readonly cpu: CPU;
  readonly ports: McuPeripherals['ports'];
  readonly usart: McuPeripherals['usart'];
  readonly adc: McuPeripherals['adc'];
  readonly eeprom: McuPeripherals['eeprom'];
  readonly twi: McuPeripherals['twi'];
  readonly spi: McuPeripherals['spi'];
  readonly comparator: McuPeripherals['comparator'];
  readonly usi: McuPeripherals['usi'];
  /** Pins a digital bus model (pin-level I²C) sets the input level of, not the circuit solver. */
  readonly busPins = new Set<string>();

  constructor(hex: string, mcu: McuId = 'atmega328p') {
    this.spec = MCUS[mcu];
    this.program = new Uint16Array(this.spec.flashBytes / 2);
    loadHex(hex, new Uint8Array(this.program.buffer));
    this.cpu = new CPU(this.program, this.spec.sramBytes);
    const p = this.spec.build(this.cpu);
    this.ports = p.ports;
    this.usart = p.usart;
    this.adc = p.adc;
    this.eeprom = p.eeprom;
    this.twi = p.twi;
    this.spi = p.spi;
    this.comparator = p.comparator;
    this.usi = p.usi;
    if (this.twi) this.twi.eventHandler = new EmptyTWIBus(this.twi);
  }

  get clockHz() {
    return this.spec.clockHz;
  }

  port(name: string): AVRIOPort {
    return (this.ports as Record<string, AVRIOPort>)[name];
  }

  /** Execute instructions until the cycle counter reaches `until`. */
  run(until: number, afterInstruction: () => void) {
    const { cpu } = this;
    const words = this.program.length;
    while (cpu.cycles < until) {
      avrInstruction(cpu);
      // Relative jumps wrap around the end of flash (avr-gcc relies on it on 8 KB chips)
      if (cpu.pc >>> 0 >= words) cpu.pc = ((cpu.pc % words) + words) % words;
      cpu.tick();
      afterInstruction();
    }
  }

  reset() {
    this.cpu.reset();
    this.usi?.reset();
  }
}

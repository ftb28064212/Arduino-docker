import {
  avrInstruction,
  AVRADC,
  adcConfig,
  AVREEPROM,
  EEPROMMemoryBackend,
  eepromConfig,
  AVRIOPort,
  AVRSPI,
  AVRTimer,
  AVRTWI,
  AVRUSART,
  CPU,
  portBConfig,
  portCConfig,
  portDConfig,
  spiConfig,
  timer0Config,
  timer1Config,
  timer2Config,
  twiConfig,
  usart0Config,
  type TWIEventHandler,
} from 'avr8js';

export const CLOCK_HZ = 16_000_000;
const FLASH_BYTES = 0x8000;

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

/** An ATmega328P (Arduino Uno / Nano) with its peripherals. */
export class AVRRunner {
  readonly program = new Uint16Array(FLASH_BYTES / 2);
  readonly cpu: CPU;
  readonly portB: AVRIOPort;
  readonly portC: AVRIOPort;
  readonly portD: AVRIOPort;
  readonly usart: AVRUSART;
  readonly adc: AVRADC;
  readonly eeprom: AVREEPROM;
  readonly twi: AVRTWI;
  readonly spi: AVRSPI;

  constructor(hex: string) {
    loadHex(hex, new Uint8Array(this.program.buffer));
    this.cpu = new CPU(this.program);
    new AVRTimer(this.cpu, timer0Config);
    new AVRTimer(this.cpu, timer1Config);
    new AVRTimer(this.cpu, timer2Config);
    this.portB = new AVRIOPort(this.cpu, portBConfig);
    this.portC = new AVRIOPort(this.cpu, portCConfig);
    this.portD = new AVRIOPort(this.cpu, portDConfig);
    this.usart = new AVRUSART(this.cpu, usart0Config, CLOCK_HZ);
    this.adc = new AVRADC(this.cpu, adcConfig);
    this.eeprom = new AVREEPROM(this.cpu, new EEPROMMemoryBackend(1024), eepromConfig);
    this.twi = new AVRTWI(this.cpu, twiConfig, CLOCK_HZ);
    this.twi.eventHandler = new EmptyTWIBus(this.twi);
    this.spi = new AVRSPI(this.cpu, spiConfig, CLOCK_HZ);
  }

  /** Execute instructions until the cycle counter reaches `until`. */
  run(until: number, afterInstruction: () => void) {
    const { cpu } = this;
    while (cpu.cycles < until) {
      avrInstruction(cpu);
      cpu.tick();
      afterInstruction();
    }
  }

  reset() {
    this.cpu.reset();
  }
}

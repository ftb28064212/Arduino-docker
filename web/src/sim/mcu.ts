import {
  ADCMuxInputType,
  ADCReference,
  adcConfig,
  AVRADC,
  AVREEPROM,
  AVRIOPort,
  AVRSPI,
  AVRTimer,
  AVRTWI,
  AVRUSART,
  ATtinyTimer1,
  attinyTimer1Config,
  EEPROMMemoryBackend,
  eepromConfig,
  portBConfig,
  portCConfig,
  portDConfig,
  spiConfig,
  timer0Config,
  timer1Config,
  timer2Config,
  twiConfig,
  usart0Config,
  type ADCConfig,
  type AVRPortConfig,
  type AVRTimerConfig,
  PinState,
  type CPU,
} from 'avr8js';
import { Usi } from './usi';

type AVRInterruptConfig = Parameters<CPU['setInterruptFlag']>[0];

export type McuId = 'atmega328p' | 'attiny85' | 'attiny84';
export type PortName = 'A' | 'B' | 'C' | 'D';

/** One microcontroller pin as a board or chip names it. */
export interface McuPin {
  /** The pin's name on the part (what wires connect to). */
  pin: string;
  /** Its name in the pin activity window. */
  label: string;
  /** What else the pin is used for, shown after its name. */
  note?: string;
  port?: PortName;
  bit?: number;
  adc?: number;
  pwm?: boolean;
}

/** The peripherals a chip has once it is built. */
export interface McuPeripherals {
  ports: Partial<Record<PortName, AVRIOPort>>;
  adc: AVRADC;
  eeprom: AVREEPROM;
  usart?: AVRUSART;
  twi?: AVRTWI;
  spi?: AVRSPI;
  comparator?: AnalogComparator;
  usi?: Usi;
}

export interface McuSpec {
  id: McuId;
  name: string;
  clockHz: number;
  flashBytes: number;
  sramBytes: number;
  eepromBytes: number;
  build(cpu: CPU): McuPeripherals;
  /**
   * Serial without a UART: the Arduino core bit-bangs TX on one pin and reads RX
   * on another (through the analog comparator interrupt, on ATTinyCore).
   */
  softSerial?: { tx: [PortName, number]; rx: [PortName, number] };
}

// ------------------------------------------------------------ ATmega328P (Uno, Nano)

const atmega328p: McuSpec = {
  id: 'atmega328p',
  name: 'ATmega328P',
  clockHz: 16_000_000,
  flashBytes: 0x8000,
  sramBytes: 8192,
  eepromBytes: 1024,
  build(cpu) {
    new AVRTimer(cpu, timer0Config);
    new AVRTimer(cpu, timer1Config);
    new AVRTimer(cpu, timer2Config);
    const twi = new AVRTWI(cpu, twiConfig, this.clockHz);
    return {
      ports: {
        B: new AVRIOPort(cpu, portBConfig),
        C: new AVRIOPort(cpu, portCConfig),
        D: new AVRIOPort(cpu, portDConfig),
      },
      usart: new AVRUSART(cpu, usart0Config, this.clockHz),
      adc: new AVRADC(cpu, adcConfig),
      eeprom: new AVREEPROM(cpu, new EEPROMMemoryBackend(this.eepromBytes), eepromConfig),
      twi,
      spi: new AVRSPI(cpu, spiConfig, this.clockHz),
    };
  },
};

/** Arduino Uno / Nano pin names. */
export function atmega328Pins(nano: boolean): McuPin[] {
  const notes: Record<string, string> = { 0: 'RX', 1: 'TX', 13: 'LED', A4: 'SDA', A5: 'SCL' };
  const pwm = new Set([3, 5, 6, 9, 10, 11]);
  const pins: McuPin[] = [];
  for (let i = 0; i <= 13; i++) {
    pins.push({ pin: String(i), label: `D${i}`, note: notes[i], port: i < 8 ? 'D' : 'B', bit: i < 8 ? i : i - 8, pwm: pwm.has(i) });
  }
  for (let i = 0; i <= 5; i++) pins.push({ pin: `A${i}`, label: `A${i}`, note: notes[`A${i}`], port: 'C', bit: i, adc: i });
  if (nano) for (const i of [6, 7]) pins.push({ pin: `A${i}`, label: `A${i}`, adc: i });
  return pins;
}

// ------------------------------------------------------------ ATtiny shared parts

/** Data-space addresses (I/O address + 0x20) shared by the ATtiny25/45/85 and 24/44/84. */
const GIMSK = 0x5b;
const GIFR = 0x5a;
const MCUCR = 0x55;
const ACSR = 0x28;

const tinyInt0 = { EICR: MCUCR, EIMSK: GIMSK, EIFR: GIFR, iscOffset: 0, index: 6, interrupt: 1 };
const tinyEeprom = { EECR: 0x3c, EEDR: 0x3d, EEARL: 0x3e, EEARH: 0x3f, eraseCycles: 14400, writeCycles: 14400 };

const singleEnded = (n: number) => {
  const mux: ADCConfig['muxChannels'] = {};
  for (let i = 0; i < n; i++) mux[i] = { type: ADCMuxInputType.SingleEnded, channel: i };
  return mux;
};

/**
 * The analog comparator, just far enough for ATTinyCore's Serial: its receive
 * interrupt fires when the RX pin falls at the start of a byte. Writing 1 to ACI
 * clears the flag; ACIE enables the interrupt.
 */
export class AnalogComparator {
  private readonly irq: AVRInterruptConfig;
  constructor(
    private cpu: CPU,
    vector: number,
  ) {
    const ACI = 0x10;
    const ACO = 0x20;
    this.irq = { address: vector, flagRegister: ACSR, flagMask: ACI, enableRegister: ACSR, enableMask: 0x08 };
    cpu.writeHooks[ACSR] = (value, old) => {
      cpu.data[ACSR] = (value & ~(ACI | ACO)) | (old & (ACI | ACO));
      cpu.clearInterruptByFlag(this.irq, value);
      cpu.updateInterruptEnable(this.irq, value);
      return true;
    };
  }
  /** Whether the comparator is switched on (ACD clear). */
  get enabled() {
    return !(this.cpu.data[ACSR] & 0x80);
  }
  /** The comparator's output changed the way ACIS selects: raise the interrupt. */
  trigger() {
    if (this.enabled) this.cpu.setInterruptFlag(this.irq);
  }
}

/**
 * avr8js's ATtiny85 Timer1 flags compare matches in PWM mode but never switches
 * the OC1A / OC1B pins, so analogWrite() on PB1 and PB4 would stay LOW. In PWM
 * mode the pin is cleared on a compare match and set when the counter wraps
 * after OCR1C (the other way round with COM = 3, toggled with COM = 1).
 */
function addTimer1Pwm(cpu: CPU, timer: ATtinyTimer1) {
  const t = timer as any;
  const base = t.timerUpdated.bind(t);
  const { compPortB, compPinA, compPinB } = attinyTimer1Config;
  const SET = 2;
  const CLEAR = 3;
  const TOGGLE = 4;
  t.timerUpdated = (value: number, prev: number) => {
    base(value, prev);
    const port = cpu.gpioByPort[compPortB];
    if (!port) return;
    for (const ch of ['A', 'B'] as const) {
      const pwm = ch === 'A' ? t.pwmA : t.pwmB;
      const com: number = ch === 'A' ? t.comA : t.comB;
      if (!pwm || !com) continue;
      const ocr: number = ch === 'A' ? t.ocrA : t.ocrB;
      const pin = ch === 'A' ? compPinA : compPinB;
      const wrapped = value < prev;
      const matched = wrapped ? ocr <= value || prev < ocr : prev < ocr && ocr <= value;
      if (com === 1) {
        if (matched) port.timerOverridePin(pin, TOGGLE);
        continue;
      }
      // Whichever came last in this step decides the level: the match, or the wrap to 0
      const matchLast = matched && (!wrapped || ocr <= value);
      if (matchLast) port.timerOverridePin(pin, com === 3 ? SET : CLEAR);
      else if (wrapped) port.timerOverridePin(pin, com === 3 ? CLEAR : SET);
    }
  };
}

// ------------------------------------------------------------ ATtiny85

const attiny85: McuSpec = {
  id: 'attiny85',
  name: 'ATtiny85',
  clockHz: 8_000_000,
  flashBytes: 8192,
  sramBytes: 512,
  eepromBytes: 512,
  softSerial: { tx: ['B', 0], rx: ['B', 1] },
  build(cpu) {
    const portB: AVRPortConfig = {
      PIN: 0x36,
      DDR: 0x37,
      PORT: 0x38,
      pinChange: { PCIE: 5, PCICR: GIMSK, PCIFR: GIFR, PCMSK: 0x35, pinChangeInterrupt: 2, mask: 0x3f, offset: 0 },
      externalInterrupts: [null, null, tinyInt0],
    };
    // Timer0 must come before Timer1: they share TIFR and TIMSK, and Timer1 chains the earlier hooks
    const timer0: AVRTimerConfig = {
      ...timer0Config,
      compAInterrupt: 10,
      compBInterrupt: 11,
      ovfInterrupt: 5,
      TIFR: 0x58,
      TIMSK: 0x59,
      OCRA: 0x49,
      OCRB: 0x48,
      TCNT: 0x52,
      TCCRA: 0x4a,
      TCCRB: 0x53,
      TOV: 1 << 1,
      OCFA: 1 << 4,
      OCFB: 1 << 3,
      TOIE: 1 << 1,
      OCIEA: 1 << 4,
      OCIEB: 1 << 3,
      compPortA: 0x38,
      compPinA: 0,
      compPortB: 0x38,
      compPinB: 1,
      externalClockPort: 0x38,
      externalClockPin: 2,
    };
    new AVRTimer(cpu, timer0);
    addTimer1Pwm(cpu, new ATtinyTimer1(cpu, attinyTimer1Config));
    const adc: ADCConfig = {
      ADMUX: 0x27,
      ADCSRA: 0x26,
      ADCSRB: 0x23,
      ADCL: 0x24,
      ADCH: 0x25,
      DIDR0: 0x34,
      adcInterrupt: 8,
      numChannels: 4,
      muxInputMask: 0x0f,
      muxChannels: {
        ...singleEnded(4),
        12: { type: ADCMuxInputType.Constant, voltage: 1.1 },
        13: { type: ADCMuxInputType.Constant, voltage: 0 },
        15: { type: ADCMuxInputType.Temperature },
      },
      adcReferences: [ADCReference.AVCC, ADCReference.AREF, ADCReference.Internal1V1, ADCReference.Internal2V56],
    };
    const B = new AVRIOPort(cpu, portB);
    return {
      ports: { B },
      adc: new AVRADC(cpu, adc),
      eeprom: new AVREEPROM(cpu, new EEPROMMemoryBackend(this.eepromBytes), { ...tinyEeprom, eepromReadyInterrupt: 6 }),
      comparator: new AnalogComparator(cpu, 7),
      usi: new Usi(cpu, { port: B, bit: 0 }, { port: B, bit: 2 }, { start: 13, ovf: 14 }),
    };
  },
};

/** ATtiny85 pins: ATTinyCore's pin numbers are the PBx numbers (pin 3 is PB3). */
export const attiny85Pins: McuPin[] = [
  { pin: 'PB0', label: 'PB0', note: 'TX SDA', port: 'B', bit: 0, pwm: true },
  { pin: 'PB1', label: 'PB1', note: 'RX', port: 'B', bit: 1, pwm: true },
  { pin: 'PB2', label: 'PB2', note: 'A1 SCL', port: 'B', bit: 2, adc: 1 },
  { pin: 'PB3', label: 'PB3', note: 'A3', port: 'B', bit: 3, adc: 3 },
  { pin: 'PB4', label: 'PB4', note: 'A2', port: 'B', bit: 4, adc: 2, pwm: true },
];

// ------------------------------------------------------------ ATtiny84

const attiny84: McuSpec = {
  id: 'attiny84',
  name: 'ATtiny84',
  clockHz: 8_000_000,
  flashBytes: 8192,
  sramBytes: 512,
  eepromBytes: 512,
  softSerial: { tx: ['A', 1], rx: ['A', 2] },
  build(cpu) {
    const portA: AVRPortConfig = {
      PIN: 0x39,
      DDR: 0x3a,
      PORT: 0x3b,
      pinChange: { PCIE: 4, PCICR: GIMSK, PCIFR: GIFR, PCMSK: 0x32, pinChangeInterrupt: 2, mask: 0xff, offset: 0 },
      externalInterrupts: [],
    };
    const portB: AVRPortConfig = {
      PIN: 0x36,
      DDR: 0x37,
      PORT: 0x38,
      pinChange: { PCIE: 5, PCICR: GIMSK, PCIFR: GIFR, PCMSK: 0x40, pinChangeInterrupt: 3, mask: 0x0f, offset: 0 },
      externalInterrupts: [null, null, tinyInt0],
    };
    new AVRTimer(cpu, {
      ...timer0Config,
      compAInterrupt: 9,
      compBInterrupt: 10,
      ovfInterrupt: 11,
      TIFR: 0x58,
      TIMSK: 0x59,
      OCRA: 0x56,
      OCRB: 0x5c,
      TCNT: 0x52,
      TCCRA: 0x50,
      TCCRB: 0x53,
      compPortA: 0x38,
      compPinA: 2,
      compPortB: 0x3b,
      compPinB: 7,
      externalClockPort: 0x3b,
      externalClockPin: 3,
    });
    new AVRTimer(cpu, {
      ...timer1Config,
      captureInterrupt: 5,
      compAInterrupt: 6,
      compBInterrupt: 7,
      ovfInterrupt: 8,
      TIFR: 0x2b,
      TIMSK: 0x2c,
      OCRA: 0x4a,
      OCRB: 0x48,
      ICR: 0x44,
      TCNT: 0x4c,
      TCCRA: 0x4f,
      TCCRB: 0x4e,
      TCCRC: 0x42,
      compPortA: 0x3b,
      compPinA: 6,
      compPortB: 0x3b,
      compPinB: 5,
      externalClockPort: 0x3b,
      externalClockPin: 4,
    });
    const adc: ADCConfig = {
      ADMUX: 0x27,
      ADCSRA: 0x26,
      ADCSRB: 0x23,
      ADCL: 0x24,
      ADCH: 0x25,
      DIDR0: 0x21,
      adcInterrupt: 13,
      numChannels: 8,
      muxInputMask: 0x3f,
      muxChannels: {
        ...singleEnded(8),
        0x20: { type: ADCMuxInputType.Constant, voltage: 0 },
        0x21: { type: ADCMuxInputType.Constant, voltage: 1.1 },
        0x22: { type: ADCMuxInputType.Temperature },
      },
      adcReferences: [ADCReference.AVCC, ADCReference.AREF, ADCReference.Internal1V1, ADCReference.Reserved],
    };
    const A = new AVRIOPort(cpu, portA);
    return {
      ports: { A, B: new AVRIOPort(cpu, portB) },
      adc: new AVRADC(cpu, adc),
      eeprom: new AVREEPROM(cpu, new EEPROMMemoryBackend(this.eepromBytes), { ...tinyEeprom, eepromReadyInterrupt: 14 }),
      comparator: new AnalogComparator(cpu, 12),
      usi: new Usi(cpu, { port: A, bit: 6 }, { port: A, bit: 4 }, { start: 15, ovf: 16 }),
    };
  },
};

/** ATtiny84 pins in ATTinyCore's clockwise numbering (the default): 0–7 are PA0–PA7, 8–10 are PB2–PB0. */
export const attiny84Pins: McuPin[] = [
  { pin: 'PA0', label: 'PA0', note: 'A0', port: 'A', bit: 0, adc: 0 },
  { pin: 'PA1', label: 'PA1', note: 'TX', port: 'A', bit: 1, adc: 1 },
  { pin: 'PA2', label: 'PA2', note: 'RX', port: 'A', bit: 2, adc: 2 },
  { pin: 'PA3', label: 'PA3', note: 'A3', port: 'A', bit: 3, adc: 3 },
  { pin: 'PA4', label: 'PA4', note: 'A4 SCL', port: 'A', bit: 4, adc: 4 },
  { pin: 'PA5', label: 'PA5', note: 'A5', port: 'A', bit: 5, adc: 5, pwm: true },
  { pin: 'PA6', label: 'PA6', note: 'A6 SDA', port: 'A', bit: 6, adc: 6, pwm: true },
  { pin: 'PA7', label: 'PA7', note: 'A7', port: 'A', bit: 7, adc: 7, pwm: true },
  { pin: 'PB2', label: 'PB2', note: 'D8', port: 'B', bit: 2, pwm: true },
  { pin: 'PB1', label: 'PB1', note: 'D9', port: 'B', bit: 1 },
  { pin: 'PB0', label: 'PB0', note: 'D10', port: 'B', bit: 0 },
];

export const MCUS: Record<McuId, McuSpec> = { atmega328p, attiny85, attiny84 };

/** Data-space address of a port's PIN register (what an input reads). */
export function pinRegister(port: AVRIOPort): number {
  return port.portConfig.PIN;
}

/**
 * Serial on a chip without a UART. The core bit-bangs bytes out of the TX pin:
 * this samples it in the middle of each bit, at the baud rate the sketch set.
 * Typed text goes in on the RX pin, a bit at a time, and the falling start bit
 * raises the analog comparator interrupt the core receives with.
 */
export class SoftSerial {
  private bitCycles: number;
  private txBusy = false;
  private rxBusy = false;
  private queue: number[] = [];

  constructor(
    private cpu: CPU,
    clockHz: number,
    baud: number,
    private tx: [AVRIOPort, number],
    private rx: [AVRIOPort, number],
    private comparator: AnalogComparator | undefined,
    private onByte: (byte: number) => void,
  ) {
    this.bitCycles = clockHz / baud;
    const [port, bit] = tx;
    port.addListener((value, old) => {
      if (!this.txBusy && old & (1 << bit) && !(value & (1 << bit))) this.receiveFromChip();
    });
  }

  private txHigh() {
    const [port, bit] = this.tx;
    return port.pinState(bit) !== PinState.Low;
  }

  /** A start bit began on TX: read the byte that follows. */
  private receiveFromChip() {
    this.txBusy = true;
    const T = this.bitCycles;
    let k = 0;
    let byte = 0;
    let last = this.cpu.cycles;
    const start = last;
    const sample = () => {
      const high = this.txHigh();
      if (k === 0 && high) {
        this.txBusy = false; // a glitch, not a start bit
        return;
      }
      if (k >= 1 && k <= 8 && high) byte |= 1 << (k - 1);
      if (k === 9) {
        this.txBusy = false;
        if (high) this.onByte(byte);
        return;
      }
      k++;
      const next = Math.round(start + (k + 0.5) * T);
      this.cpu.addClockEvent(sample, Math.max(1, next - last));
      last = next;
    };
    const first = Math.round(start + 0.5 * T);
    this.cpu.addClockEvent(sample, Math.max(1, first - start));
    last = first;
  }

  /** Text typed in the Serial Monitor, sent to the chip's RX pin. */
  write(bytes: number[]) {
    this.queue.push(...bytes);
    if (!this.rxBusy) this.sendNext();
  }

  private sendNext() {
    const byte = this.queue.shift();
    if (byte === undefined) {
      this.rxBusy = false;
      return;
    }
    this.rxBusy = true;
    const [port, bit] = this.rx;
    // start bit, 8 data bits (LSB first), stop bit, then a bit of idle line
    const levels = [false];
    for (let i = 0; i < 8; i++) levels.push(!!(byte & (1 << i)));
    levels.push(true, true);
    const T = this.bitCycles;
    const start = this.cpu.cycles;
    let k = 0;
    const step = () => {
      port.setPin(bit, levels[k]);
      if (k === 0) this.comparator?.trigger();
      k++;
      if (k < levels.length) {
        this.cpu.addClockEvent(step, Math.max(1, Math.round(start + k * T) - this.cpu.cycles));
      } else {
        this.cpu.addClockEvent(() => this.sendNext(), Math.round(2 * T));
      }
    };
    step();
  }
}

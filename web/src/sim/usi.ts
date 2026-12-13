import { PinState, type AVRIOPort, type CPU } from 'avr8js';
import type { I2cDevice } from './model';

type AVRInterruptConfig = Parameters<CPU['setInterruptFlag']>[0];

// USI registers (data space addresses, the same on the ATtiny85 and ATtiny84)
const USICR = 0x2d;
const USISR = 0x2e;
const USIDR = 0x2f;
const USIBR = 0x30;
// USISR bits
const USICNT = 0x0f;
const USIPF = 1 << 5;
const USIOIF = 1 << 6;
const USISIF = 1 << 7;
// USICR bits
const USITC = 1 << 0;
const USICLK = 1 << 1;
const USIOIE = 1 << 6;
const USISIE = 1 << 7;

const OVERRIDE_NONE = 0;
const OVERRIDE_CLEAR = 3;

/** One pin of a port. */
export interface PortPin {
  port: AVRIOPort;
  bit: number;
}

/** Whether the chip itself pulls this pin low. */
const drivenLow = (p: PortPin) => p.port.pinState(p.bit) === PinState.Low;

/**
 * The ATtiny's Universal Serial Interface, as ATTinyCore's Wire library uses it
 * for I²C (two-wire mode): a shift register clocked by SCL edges, a 4-bit edge
 * counter with an overflow flag, START and STOP detection, and open-drain SDA
 * and SCL with SDA following the shift register's top bit, latched while SCL is
 * low. Three-wire (SPI) mode and clocking from Timer0 are not emulated.
 */
export class Usi {
  /** The I²C bus on the pins, when a device is wired to them. */
  bus: PinI2cBus | null = null;
  private latch = 1;
  private sda = true;
  private scl = true;
  private overriding = false;
  private readonly start: AVRInterruptConfig;
  private readonly ovf: AVRInterruptConfig;

  constructor(
    private cpu: CPU,
    readonly sdaPin: PortPin,
    readonly sclPin: PortPin,
    vectors: { start: number; ovf: number },
  ) {
    this.start = { address: vectors.start, flagRegister: USISR, flagMask: USISIF, enableRegister: USICR, enableMask: USISIE };
    this.ovf = { address: vectors.ovf, flagRegister: USISR, flagMask: USIOIF, enableRegister: USICR, enableMask: USIOIE };
    const sense = () => this.sense();
    sdaPin.port.addListener(sense);
    if (sclPin.port !== sdaPin.port) sclPin.port.addListener(sense);

    cpu.writeHooks[USIDR] = (value) => {
      cpu.data[USIDR] = value;
      if (!this.scl) this.setLatch();
      return true;
    };
    cpu.writeHooks[USISR] = (value) => {
      cpu.data[USISR] = (cpu.data[USISR] & (USISIF | USIOIF | USIPF) & ~value) | (value & USICNT);
      cpu.clearInterruptByFlag(this.start, value);
      cpu.clearInterruptByFlag(this.ovf, value);
      return true;
    };
    cpu.writeHooks[USICR] = (value) => {
      cpu.data[USICR] = value & ~(USICLK | USITC);
      cpu.updateInterruptEnable(this.start, value);
      cpu.updateInterruptEnable(this.ovf, value);
      this.applyMode();
      if (value & USICLK && this.clockSource === 0) {
        // Software clock strobe: shift and count at once
        this.shift();
        this.count();
      }
      if (value & USITC) {
        // Toggle the SCL pin's PORT bit; the edge it makes shifts and counts in sense()
        const { port, bit } = this.sclPin;
        const pin = port.portConfig.PIN;
        cpu.writeHooks[pin](1 << bit, cpu.data[pin], pin, 0xff);
      }
      return true;
    };
  }

  /** Back to the reset state: USI off, both pins plain GPIO again. */
  reset() {
    const { data } = this.cpu;
    data[USICR] = data[USISR] = data[USIDR] = data[USIBR] = 0;
    this.latch = 0;
    this.applyMode();
  }

  private get wireMode() {
    return (this.cpu.data[USICR] >> 4) & 3;
  }

  private get clockSource() {
    return (this.cpu.data[USICR] >> 2) & 3;
  }

  /** The level of a bus line: pulled up unless something holds it low. */
  private line(p: PortPin) {
    return this.bus ? this.bus.level(p) : !drivenLow(p);
  }

  private applyMode() {
    const twoWire = this.wireMode >= 2;
    const sdaMask = 1 << this.sdaPin.bit;
    const sclMask = 1 << this.sclPin.bit;
    // In two-wire mode both pins only ever pull low
    if (twoWire) {
      this.sdaPin.port.openCollector |= sdaMask;
      this.sclPin.port.openCollector |= sclMask;
    } else {
      this.sdaPin.port.openCollector &= ~sdaMask;
      this.sclPin.port.openCollector &= ~sclMask;
    }
    this.drive();
  }

  private setLatch() {
    this.latch = this.cpu.data[USIDR] >> 7;
    this.drive();
  }

  /** SDA is pulled low when its PORT bit or the latched data bit is 0. */
  private drive() {
    const want = this.wireMode >= 2 && !this.latch;
    if (want === this.overriding) return;
    this.overriding = want;
    this.sdaPin.port.timerOverridePin(this.sdaPin.bit, want ? OVERRIDE_CLEAR : OVERRIDE_NONE);
  }

  private shift() {
    const bit = this.line(this.sdaPin) ? 1 : 0;
    this.cpu.data[USIDR] = ((this.cpu.data[USIDR] << 1) | bit) & 0xff;
  }

  private count() {
    const { cpu } = this;
    const n = (cpu.data[USISR] + 1) & USICNT;
    cpu.data[USISR] = (cpu.data[USISR] & ~USICNT) | n;
    if (n === 0) {
      cpu.data[USIBR] = cpu.data[USIDR];
      cpu.setInterruptFlag(this.ovf);
    }
  }

  /** Follow the SDA and SCL lines after a pin changed. */
  private sense() {
    this.bus?.update();
    const sda = this.line(this.sdaPin);
    const scl = this.line(this.sclPin);
    const twoWire = this.wireMode >= 2;
    if (twoWire && scl && this.scl && sda !== this.sda) {
      if (!sda) this.cpu.setInterruptFlag(this.start);
      else this.cpu.data[USISR] |= USIPF;
    }
    this.sda = sda;
    if (scl !== this.scl) {
      this.scl = scl;
      const src = this.clockSource;
      if (twoWire && src >= 2) {
        // Data is sampled on one SCL edge; the counter counts both
        if (scl === (src === 2)) this.shift();
        this.count();
      }
      if (!scl) this.setLatch();
    }
  }
}

/**
 * An I²C bus followed pin by pin, for chips without a TWI peripheral: the USI,
 * or any bit-banged I²C. The lines are pulled up (as the OLED module does) and
 * low when the chip or the addressed device holds them low; the devices see
 * START, address, data, ACK and STOP decoded from the edges, so timing comes
 * from the sketch itself.
 */
export class PinI2cBus {
  private sda = true;
  private scl = true;
  /** The addressed device is pulling SDA low (an ACK or a 0 data bit). */
  private holdSda = false;
  private state: 'idle' | 'address' | 'write' | 'ack' | 'read' | 'masterAck' = 'idle';
  private afterAck: 'write' | 'read' | 'idle' = 'idle';
  private bits = 0;
  private byte = 0;
  private nack = false;
  private current: I2cDevice | null = null;

  constructor(
    readonly sdaPin: PortPin,
    readonly sclPin: PortPin,
    private devices: I2cDevice[],
  ) {
    this.publish();
  }

  /** The level of one of the bus lines. */
  level(p: PortPin) {
    if (p === this.sdaPin || (p.port === this.sdaPin.port && p.bit === this.sdaPin.bit)) return this.sda;
    return this.scl;
  }

  private publish() {
    this.sda = !drivenLow(this.sdaPin) && !this.holdSda;
    this.scl = !drivenLow(this.sclPin);
    this.sdaPin.port.setPin(this.sdaPin.bit, this.sda);
    this.sclPin.port.setPin(this.sclPin.bit, this.scl);
  }

  private finish() {
    this.current?.end?.();
    this.current = null;
    this.holdSda = false;
  }

  /** Re-read the lines after the chip changed a pin, and run the protocol. */
  update() {
    const sda0 = this.sda;
    const scl0 = this.scl;
    this.publish();
    if (this.scl && scl0 && this.sda !== sda0) {
      this.finish();
      if (!this.sda) {
        // START (or repeated START)
        this.state = 'address';
        this.bits = 0;
        this.byte = 0;
      } else this.state = 'idle'; // STOP
      this.publish();
      return;
    }
    if (this.scl && !scl0) this.rising();
    else if (!this.scl && scl0) {
      this.falling();
      this.publish();
    }
  }

  private rising() {
    if (this.state === 'address' || this.state === 'write') {
      this.byte = ((this.byte << 1) | (this.sda ? 1 : 0)) & 0xff;
      this.bits++;
    } else if (this.state === 'read') {
      this.bits++;
    } else if (this.state === 'masterAck') {
      this.nack = this.sda;
    }
  }

  private falling() {
    switch (this.state) {
      case 'address':
        if (this.bits < 8) return;
        {
          const read = (this.byte & 1) === 1;
          this.current = this.devices.find((d) => d.answers(this.byte >> 1)) ?? null;
          this.current?.begin?.(read);
          this.holdSda = this.current !== null;
          this.afterAck = this.current ? (read ? 'read' : 'write') : 'idle';
          this.state = 'ack';
        }
        return;
      case 'write':
        if (this.bits < 8) return;
        this.holdSda = this.current?.write?.(this.byte) ?? false;
        this.afterAck = this.holdSda ? 'write' : 'idle';
        this.state = 'ack';
        return;
      case 'ack':
        // The ninth clock is over: let go of SDA
        this.holdSda = false;
        this.state = this.afterAck;
        if (this.state === 'write') {
          this.bits = 0;
          this.byte = 0;
        } else if (this.state === 'read') this.load();
        return;
      case 'read':
        if (this.bits < 8) {
          this.holdSda = !((this.byte << this.bits) & 0x80);
        } else {
          this.holdSda = false; // the master ACKs or NACKs
          this.state = 'masterAck';
        }
        return;
      case 'masterAck':
        if (this.nack) this.state = 'idle';
        else this.load();
        return;
    }
  }

  /** Fetch the next byte from the device and put its first bit on SDA. */
  private load() {
    this.byte = (this.current?.read?.() ?? 0xff) & 0xff;
    this.bits = 0;
    this.state = 'read';
    this.holdSda = !(this.byte & 0x80);
  }
}

import { PinState, type AVRIOPort } from 'avr8js';
import type { ModelFactory, SimModel } from './model';

const G_PIN = 1 / 25; // ~25 Ω output driver
const G_PULLUP = 1 / 35000; // internal pull-up resistor
const G_SUPPLY = 1000; // regulated supply rails
const G_RESET_PULLUP = 1 / 10000;

interface PinMap {
  name: string;
  port?: 'B' | 'C' | 'D';
  bit?: number;
  adc?: number;
}

/** Arduino Uno / Nano (ATmega328P) pin mapping. */
export function atmega328Pins(withA6A7: boolean): PinMap[] {
  const pins: PinMap[] = [];
  for (let i = 0; i <= 7; i++) pins.push({ name: String(i), port: 'D', bit: i });
  for (let i = 8; i <= 13; i++) pins.push({ name: String(i), port: 'B', bit: i - 8 });
  for (let i = 0; i <= 5; i++) pins.push({ name: `A${i}`, port: 'C', bit: i, adc: i });
  if (withA6A7) {
    pins.push({ name: 'A6', adc: 6 });
    pins.push({ name: 'A7', adc: 7 });
  }
  return pins;
}

export const boardModel =
  (withA6A7: boolean): ModelFactory =>
  (el, _part, ctx) => {
    const avr = ctx.avr!;
    const ports: Record<string, AVRIOPort> = { B: avr.portB, C: avr.portC, D: avr.portD };
    const pins = atmega328Pins(withA6A7).map((p) => ({
      ...p,
      node: ctx.connected(p.name) ? ctx.node(p.name) : -1,
      level: false,
    }));
    const supplies: [string, number][] = [
      ['5V', 5],
      ['3.3V', 3.3],
      ['IOREF', 5],
      ['VIN', 5],
      ['GND.1', 0],
    ];
    const supplyNodes = supplies
      .filter(([name]) => ctx.connected(name))
      .map(([name, v]) => [ctx.node(name), v] as const);
    const resetNode = ctx.connected('RESET') ? ctx.node('RESET') : -1;
    const gndNode = ctx.node('GND.1');
    let inReset = false;

    const onPortChange = () => ctx.markDirty();
    for (const port of Object.values(ports)) port.addListener(onPortChange);

    // Pins that are not connected to anything: reflect pull-ups directly.
    const applyUnconnected = () => {
      for (const p of pins) {
        if (p.node >= 0 || !p.port) continue;
        const port = ports[p.port];
        const state = port.pinState(p.bit!);
        if (state === PinState.Input || state === PinState.InputPullUp) {
          const high = state === PinState.InputPullUp;
          if (high !== p.level) {
            p.level = high;
            port.setPin(p.bit!, high);
          }
        }
      }
    };

    const resetPress = () => {
      avr.reset();
      ctx.markDirty();
    };
    el.addEventListener('button-press', resetPress);

    const model: SimModel & { readonly halted: boolean } = {
      stamp(s) {
        for (const [node, v] of supplyNodes) s.source(node, v, G_SUPPLY);
        if (gndNode >= 0) s.source(gndNode, 0, G_SUPPLY);
        if (resetNode >= 0) s.source(resetNode, 5, G_RESET_PULLUP);
        for (const p of pins) {
          if (p.node < 0 || !p.port) continue;
          switch (ports[p.port].pinState(p.bit!)) {
            case PinState.High:
              s.source(p.node, 5, G_PIN);
              break;
            case PinState.Low:
              s.source(p.node, 0, G_PIN);
              break;
            case PinState.InputPullUp:
              s.source(p.node, 5, G_PULLUP);
              break;
          }
        }
      },
      update(v) {
        applyUnconnected();
        for (const p of pins) {
          if (p.node < 0) continue;
          const volts = v[p.node];
          if (p.adc !== undefined) avr.adc.channelValues[p.adc] = Math.min(5, Math.max(0, volts));
          if (!p.port) continue;
          // Schmitt trigger input with a little hysteresis
          const level = p.level ? volts > 1.5 : volts > 3.0;
          if (level !== p.level) {
            p.level = level;
            ports[p.port].setPin(p.bit!, level);
          }
        }
        if (resetNode >= 0) {
          const low = v[resetNode] < 1.5;
          if (low && !inReset) avr.reset();
          inReset = low;
        }
      },
      frame() {
        el.led13 = ports.B.pinState(5) === PinState.High;
        el.ledPower = true;
      },
      dispose() {
        for (const port of Object.values(ports)) port.removeListener(onPortChange);
        el.removeEventListener('button-press', resetPress);
        el.led13 = false;
        el.ledPower = false;
        el.ledTX = false;
        el.ledRX = false;
      },
      get halted() {
        return inReset;
      },
    };
    return model;
  };

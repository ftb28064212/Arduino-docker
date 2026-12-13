import { PinState, type AVRIOPort } from 'avr8js';
import type { ModelFactory, SimModel } from './model';
import type { McuId, McuPin } from './mcu';
import { t } from '../i18n';

const G_PIN = 1 / 25; // ~25 Ω output driver
const G_PULLUP = 1 / 35000; // internal pull-up resistor
const G_SUPPLY = 1000; // regulated supply rails
const G_RESET_PULLUP = 1 / 10000; // the Uno's reset pull-up
const G_CHIP_RESET_PULLUP = 1 / 40000; // the internal one on a bare chip's RESET pin
const G_CHIP_LOAD = 1 / 3000; // a running ATtiny draws about a milliamp
/** Below this supply voltage a bare chip stays in brown-out reset. */
const MIN_VCC = 1.8;
const MAX_VCC = 5.5;

/** How a board or chip is wired to the microcontroller in it. */
export interface BoardSpec {
  fqbn: string;
  mcu: McuId;
  pins: McuPin[];
  gnd: string;
  reset?: string;
  /**
   * The pin a bare chip is powered from: outputs then switch between this pin and
   * GND, and logic thresholds follow its voltage. Boards with a regulator leave it
   * out and drive their `supplies` instead.
   */
  vcc?: string;
  supplies?: [string, number][];
  /** The pins an I²C device's SDA and SCL go to. */
  i2c?: { sda: string; scl: string };
  /** The on-board LED (the Uno's "L"). */
  led?: { port: string; bit: number };
}

export const boardModel =
  (spec: BoardSpec): ModelFactory =>
  (el, _part, ctx) => {
    const avr = ctx.avr!;
    const ports = avr.ports as Record<string, AVRIOPort>;
    const pins = spec.pins.map((p) => ({
      ...p,
      node: ctx.connected(p.pin) ? ctx.node(p.pin) : -1,
      level: false,
    }));
    const supplyNodes = (spec.supplies ?? [])
      .filter(([name]) => ctx.connected(name))
      .map(([name, v]) => [ctx.node(name), v] as const);
    const resetNode = spec.reset && ctx.connected(spec.reset) ? ctx.node(spec.reset) : -1;
    const gndNode = ctx.node(spec.gnd);
    const bare = spec.vcc !== undefined;
    const vccNode = bare && ctx.connected(spec.vcc!) ? ctx.node(spec.vcc!) : -1;
    const gndWired = !bare || ctx.connected(spec.gnd);
    /** Supply voltage the logic runs at. */
    let vcc = bare ? 0 : 5;
    let powered = !bare;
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

    // Drive a pin towards the supply or to ground
    const drive = (s: Parameters<NonNullable<SimModel['stamp']>>[0], node: number, high: boolean, g: number) => {
      if (vccNode >= 0) s.conductance(node, high ? vccNode : gndNode, g);
      else if (!bare) s.source(node, high ? 5 : 0, g);
    };

    const model: SimModel & { readonly halted: boolean } = {
      stamp(s) {
        for (const [node, v] of supplyNodes) s.source(node, v, G_SUPPLY);
        if (gndNode >= 0) s.source(gndNode, 0, G_SUPPLY);
        if (vccNode >= 0) s.conductance(vccNode, gndNode, G_CHIP_LOAD);
        if (resetNode >= 0) {
          if (bare) {
            if (vccNode >= 0) s.conductance(resetNode, vccNode, G_CHIP_RESET_PULLUP);
          } else {
            s.source(resetNode, 5, G_RESET_PULLUP);
          }
        }
        if (!powered) return; // an unpowered chip's pins float
        for (const p of pins) {
          if (p.node < 0 || !p.port) continue;
          switch (ports[p.port].pinState(p.bit!)) {
            case PinState.High:
              drive(s, p.node, true, G_PIN);
              break;
            case PinState.Low:
              drive(s, p.node, false, G_PIN);
              break;
            case PinState.InputPullUp:
              drive(s, p.node, true, G_PULLUP);
              break;
          }
        }
      },
      update(v) {
        if (bare) {
          vcc = vccNode >= 0 && gndWired ? v[vccNode] - v[gndNode] : 0;
          const on = vcc >= MIN_VCC;
          if (on !== powered) {
            powered = on;
            if (on) avr.reset(); // power-on reset
            ctx.markDirty();
          }
          model.warning = !gndWired || vcc < 0.05
            ? t('No power: connect VCC to 1.8–5.5 V and GND to ground')
            : !powered
              ? t('Supply too low ({v} V): the chip needs at least 1.8 V', { v: vcc.toFixed(2) })
              : vcc > MAX_VCC + 0.3
                ? t('Supply too high ({v} V): the chip is rated for 5.5 V at most', { v: vcc.toFixed(1) })
                : undefined;
          avr.adc.avcc = vcc;
        }
        applyUnconnected();
        const ground = gndNode >= 0 ? v[gndNode] : 0;
        for (const p of pins) {
          if (p.node < 0) continue;
          const volts = v[p.node] - ground;
          if (p.adc !== undefined) avr.adc.channelValues[p.adc] = Math.min(vcc, Math.max(0, volts));
          if (!p.port || avr.busPins.has(p.pin)) continue;
          // Schmitt trigger input with a little hysteresis
          const level = p.level ? volts > 0.3 * vcc : volts > 0.6 * vcc;
          if (level !== p.level) {
            p.level = level;
            ports[p.port].setPin(p.bit!, level);
          }
        }
        if (resetNode >= 0) {
          const low = v[resetNode] - ground < 0.3 * Math.max(vcc, 1);
          if (low && !inReset) avr.reset();
          inReset = low;
        }
      },
      frame() {
        if (spec.led) el.led13 = ports[spec.led.port].pinState(spec.led.bit) === PinState.High;
        if (!bare) el.ledPower = true;
      },
      dispose() {
        for (const port of Object.values(ports)) port.removeListener(onPortChange);
        el.removeEventListener('button-press', resetPress);
        if (bare) return;
        el.led13 = false;
        el.ledPower = false;
        el.ledTX = false;
        el.ledRX = false;
      },
      get halted() {
        return inReset || !powered;
      },
    };
    return model;
  };

import '@wokwi/elements';
import './breadboard';
import { breadboardGroups } from './breadboard';
import type { ModelFactory } from '../sim/model';
import {
  barGraphModel,
  buzzerModel,
  dipSwitchModel,
  joystickModel,
  ledModel,
  ntcModel,
  passiveModel,
  photoresistorModel,
  pirModel,
  potentiometerModel,
  pushbuttonModel,
  resistorModel,
  rgbLedModel,
  servoModel,
  sevenSegmentModel,
  slidePotModel,
  slideSwitchModel,
  tiltModel,
  ultrasonicModel,
} from '../sim/models';
import { lcdModel } from '../sim/lcd';
import { boardModel } from '../sim/board';
import './svg-parts';
import {
  batteryModel,
  BJTS,
  bjtModel,
  capacitorModel,
  diodeModel,
  DIODES,
  MOSFETS,
  mosfetModel,
  powerSupplyModel,
  relayModuleModel,
  ssrModel,
  zenerModel,
} from '../sim/analog';
import { formatFarads } from './svg-parts';

export interface PropDef {
  key: string;
  label: string;
  type: 'select' | 'number' | 'range' | 'boolean' | 'action';
  options?: (string | [string, string])[];
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  /** Suggested values for number inputs. */
  presets?: number[];
  /** Can be changed while the simulation is running. */
  live?: boolean;
}

export interface PartDef {
  type: string;
  label: string;
  category: 'Boards' | 'Basic' | 'Power' | 'Semiconductors' | 'Relays' | 'Input' | 'Output' | 'Sensors' | 'Displays';
  tag: string;
  description: string;
  defaults: Record<string, any>;
  props?: PropDef[];
  /** Push the part's props to its element. */
  apply?(el: any, props: Record<string, any>): void;
  /** Groups of pins connected inside the part. */
  internal?(props: Record<string, any>): string[][];
  /** Friendly pin descriptions shown on hover. */
  pinLabels?: Record<string, string>;
  model: ModelFactory;
  board?: { fqbn: string };
  /** Other parts can be plugged into this one (they move with it). */
  container?: boolean;
  /** Can act as the circuit's 0 V reference when there is no Arduino (its "-" pin). */
  source?: boolean;
  /** Pin groups that are electrically isolated from each other inside the part (relays). */
  isolated?: string[][];
}

const COLORS = ['red', 'green', 'blue', 'yellow', 'orange', 'white', 'purple'];

export const PARTS: PartDef[] = [
  {
    type: 'arduino-uno',
    label: 'Arduino Uno',
    category: 'Boards',
    tag: 'wokwi-arduino-uno',
    description: 'ATmega328P microcontroller board, 16 MHz.',
    defaults: {},
    board: { fqbn: 'arduino:avr:uno' },
    container: true,
    internal: () => [
      ['GND.1', 'GND.2', 'GND.3'],
      ['A4', 'A4.2'],
      ['A5', 'A5.2'],
    ],
    model: boardModel(false),
  },
  {
    type: 'arduino-nano',
    label: 'Arduino Nano',
    category: 'Boards',
    tag: 'wokwi-arduino-nano',
    description: 'Compact ATmega328P board. Drop it across the middle of a breadboard and its pins plug into the holes.',
    defaults: {},
    board: { fqbn: 'arduino:avr:nano' },
    internal: () => [
      ['GND.1', 'GND.2', 'GND.3'],
      ['5V', '5V.2'],
      ['11', '11.2'],
      ['12', '12.2'],
      ['13', '13.2'],
      ['RESET', 'RESET.2', 'RESET.3'],
    ],
    model: boardModel(true),
  },
  {
    type: 'breadboard-half',
    label: 'Breadboard (half)',
    category: 'Basic',
    tag: 'sim-breadboard',
    description: '30 columns with power rails. Legs dropped on holes connect automatically. Breadboards snap together edge to edge and then move as one; hold Shift while dragging, or click Un-snap, to separate one.',
    defaults: {},
    container: true,
    apply: (el) => (el.cols = 30),
    internal: () => breadboardGroups(30),
    isolated: [],
    model: passiveModel,
  },
  {
    type: 'breadboard-full',
    label: 'Breadboard (full)',
    category: 'Basic',
    tag: 'sim-breadboard',
    description: '63 columns with power rails. Breadboards snap together edge to edge and then move as one; hold Shift while dragging, or click Un-snap, to separate one.',
    defaults: {},
    container: true,
    apply: (el) => (el.cols = 63),
    internal: () => breadboardGroups(63),
    isolated: [],
    model: passiveModel,
  },
  {
    type: 'resistor',
    label: 'Resistor',
    category: 'Basic',
    tag: 'wokwi-resistor',
    description: 'Limits current. Use 220 Ω with LEDs, 10 kΩ as pull-up/down.',
    defaults: { value: 220 },
    props: [
      {
        key: 'value',
        label: 'Resistance',
        type: 'number',
        unit: 'Ω',
        min: 1,
        presets: [100, 220, 330, 470, 1000, 2200, 4700, 10000, 47000, 100000, 1000000],
      },
    ],
    apply: (el, p) => (el.value = String(p.value)),
    model: resistorModel,
  },
  {
    type: 'led',
    label: 'LED',
    category: 'Output',
    tag: 'wokwi-led',
    description: 'Light emitting diode. Long leg (anode) to +, short leg (cathode) to GND.',
    defaults: { color: 'red' },
    props: [{ key: 'color', label: 'Color', type: 'select', options: COLORS }],
    apply: (el, p) => (el.color = p.color),
    pinLabels: { A: 'Anode (+)', C: 'Cathode (−)' },
    model: ledModel,
  },
  {
    type: 'rgb-led',
    label: 'RGB LED',
    category: 'Output',
    tag: 'wokwi-rgb-led',
    description: 'Three LEDs in one package. Mix colors with analogWrite().',
    defaults: { common: 'cathode' },
    props: [{ key: 'common', label: 'Common pin', type: 'select', options: [['cathode', 'Common cathode (−)'], ['anode', 'Common anode (+)']] }],
    pinLabels: { R: 'Red', G: 'Green', B: 'Blue', COM: 'Common' },
    model: rgbLedModel,
  },
  {
    type: 'buzzer',
    label: 'Buzzer',
    category: 'Output',
    tag: 'wokwi-buzzer',
    description: 'Piezo buzzer. Use tone(pin, freq). Plays sound in your browser.',
    defaults: { kind: 'passive' },
    props: [{ key: 'kind', label: 'Type', type: 'select', options: [['passive', 'Passive (needs tone())'], ['active', 'Active (beeps on HIGH)']] }],
    pinLabels: { '1': 'Negative (−)', '2': 'Positive (+)' },
    model: buzzerModel,
  },
  {
    type: 'servo',
    label: 'Servo motor',
    category: 'Output',
    tag: 'wokwi-servo',
    description: 'Hobby servo (0–180°). Control with the Servo library.',
    defaults: { horn: 'single' },
    props: [{ key: 'horn', label: 'Horn', type: 'select', options: ['single', 'double', 'cross'] }],
    apply: (el, p) => (el.horn = p.horn),
    pinLabels: { GND: 'GND (brown)', 'V+': '+5V (red)', PWM: 'Signal (orange)' },
    model: servoModel,
  },
  {
    type: 'led-bar-graph',
    label: 'LED bar graph',
    category: 'Output',
    tag: 'wokwi-led-bar-graph',
    description: '10 LEDs in a row. Anodes A1–A10, cathodes C1–C10.',
    defaults: { color: 'red' },
    props: [{ key: 'color', label: 'Color', type: 'select', options: ['red', 'green', 'yellow', 'lime', 'GYR', 'BCYR'] }],
    apply: (el, p) => (el.color = p.color),
    model: barGraphModel,
  },
  {
    type: 'pushbutton',
    label: 'Pushbutton',
    category: 'Input',
    tag: 'wokwi-pushbutton',
    description: 'Momentary switch. Pins on the same side (1.l/1.r, 2.l/2.r) are always connected.',
    defaults: { color: 'green' },
    props: [{ key: 'color', label: 'Color', type: 'select', options: ['red', 'green', 'blue', 'yellow', 'white', 'black'] }],
    apply: (el, p) => (el.color = p.color),
    internal: () => [
      ['1.l', '1.r'],
      ['2.l', '2.r'],
    ],
    model: pushbuttonModel,
  },
  {
    type: 'pushbutton-6mm',
    label: 'Pushbutton (small)',
    category: 'Input',
    tag: 'wokwi-pushbutton-6mm',
    description: 'Small 6 mm tactile switch.',
    defaults: { color: 'red' },
    props: [{ key: 'color', label: 'Color', type: 'select', options: ['red', 'green', 'blue', 'yellow', 'white', 'black'] }],
    apply: (el, p) => (el.color = p.color),
    internal: () => [
      ['1.l', '1.r'],
      ['2.l', '2.r'],
    ],
    model: pushbuttonModel,
  },
  {
    type: 'slide-switch',
    label: 'Slide switch',
    category: 'Input',
    tag: 'wokwi-slide-switch',
    description: 'SPDT switch: the middle pin connects to pin 1 or pin 3. Click to toggle.',
    defaults: {},
    pinLabels: { '2': 'Common' },
    model: slideSwitchModel,
  },
  {
    type: 'dip-switch-8',
    label: 'DIP switch (8)',
    category: 'Input',
    tag: 'wokwi-dip-switch-8',
    description: 'Eight independent on/off switches.',
    defaults: {},
    model: dipSwitchModel,
  },
  {
    type: 'potentiometer',
    label: 'Potentiometer',
    category: 'Input',
    tag: 'wokwi-potentiometer',
    description: 'Rotary knob. Read the middle pin with analogRead(). Drag the knob while simulating.',
    defaults: { resistance: 10000 },
    props: [{ key: 'resistance', label: 'Resistance', type: 'select', options: [['1000', '1 kΩ'], ['10000', '10 kΩ'], ['100000', '100 kΩ']] }],
    pinLabels: { SIG: 'Signal (wiper)' },
    model: potentiometerModel,
  },
  {
    type: 'slide-potentiometer',
    label: 'Slide potentiometer',
    category: 'Input',
    tag: 'wokwi-slide-potentiometer',
    description: 'Linear fader.',
    defaults: { resistance: 10000 },
    model: slidePotModel,
  },
  {
    type: 'analog-joystick',
    label: 'Joystick',
    category: 'Input',
    tag: 'wokwi-analog-joystick',
    description: 'Two-axis analog joystick with push button (SEL, active LOW).',
    defaults: {},
    model: joystickModel,
  },
  {
    type: 'photoresistor',
    label: 'Light sensor (LDR)',
    category: 'Sensors',
    tag: 'wokwi-photoresistor-sensor',
    description: 'Photoresistor module. AO: analog (brighter = lower), DO: HIGH when dark.',
    defaults: { lux: 500 },
    props: [{ key: 'lux', label: 'Light', type: 'range', min: 0.1, max: 2000, step: 0.1, unit: 'lux', live: true }],
    model: photoresistorModel,
  },
  {
    type: 'ntc-temperature',
    label: 'Temperature (NTC)',
    category: 'Sensors',
    tag: 'wokwi-ntc-temperature-sensor',
    description: 'NTC thermistor module (β = 3950, 10 kΩ). Read OUT with analogRead().',
    defaults: { temperature: 24 },
    props: [{ key: 'temperature', label: 'Temperature', type: 'range', min: -24, max: 80, step: 0.5, unit: '°C', live: true }],
    model: ntcModel,
  },
  {
    type: 'hc-sr04',
    label: 'Ultrasonic (HC-SR04)',
    category: 'Sensors',
    tag: 'wokwi-hc-sr04',
    description: 'Distance sensor. Pulse TRIG for 10 µs, measure ECHO with pulseIn().',
    defaults: { distance: 100 },
    props: [{ key: 'distance', label: 'Distance', type: 'range', min: 2, max: 400, step: 1, unit: 'cm', live: true }],
    model: ultrasonicModel,
  },
  {
    type: 'pir',
    label: 'Motion sensor (PIR)',
    category: 'Sensors',
    tag: 'wokwi-pir-motion-sensor',
    description: 'OUT goes HIGH when motion is detected.',
    defaults: { delay: 5 },
    props: [
      { key: 'delay', label: 'Hold time', type: 'number', min: 0.5, max: 60, step: 0.5, unit: 's', live: true },
      { key: 'trigger', label: 'Simulate motion', type: 'action', live: true },
    ],
    model: pirModel,
  },
  {
    type: 'tilt-switch',
    label: 'Tilt sensor',
    category: 'Sensors',
    tag: 'wokwi-tilt-switch',
    description: 'OUT is HIGH while the sensor is tilted.',
    defaults: { tilted: false },
    props: [{ key: 'tilted', label: 'Tilted', type: 'boolean', live: true }],
    model: tiltModel,
  },
  {
    type: 'lcd1602',
    label: 'LCD 16×2',
    category: 'Displays',
    tag: 'wokwi-lcd1602',
    description: 'HD44780 character display. Use the LiquidCrystal library (4-bit mode).',
    defaults: { color: 'black', background: 'green' },
    props: [
      { key: 'background', label: 'Backlight', type: 'select', options: ['green', 'blue'] },
    ],
    apply: (el, p) => {
      el.background = p.background;
      el.color = p.background === 'blue' ? 'white' : 'black';
    },
    pinLabels: { VSS: 'GND', VDD: '+5V', V0: 'Contrast', RS: 'Register select', RW: 'Read/Write (GND)', E: 'Enable', A: 'Backlight +', K: 'Backlight −' },
    model: lcdModel,
  },
  {
    type: '7segment',
    label: '7-segment display',
    category: 'Displays',
    tag: 'wokwi-7segment',
    description: 'Single digit. Each segment is an LED.',
    defaults: { color: 'red', common: 'cathode' },
    props: [
      { key: 'color', label: 'Color', type: 'select', options: ['red', 'green', 'blue', 'yellow', 'white'] },
      { key: 'common', label: 'Common pin', type: 'select', options: [['cathode', 'Common cathode (−)'], ['anode', 'Common anode (+)']] },
    ],
    apply: (el, p) => (el.color = p.color),
    internal: () => [['COM.1', 'COM.2']],
    model: sevenSegmentModel,
  },
];


const farads = (values: number[]): [string, string][] => values.map((v) => [String(v), formatFarads(v)]);
const options = <T extends { label: string }>(specs: Record<string, T>, keys: string[]): [string, string][] =>
  keys.map((k) => [k, specs[k].label]);
const setProps = (el: any, p: Record<string, any>) => (el.props = p);

const ANALOG_PARTS: PartDef[] = [
  {
    type: 'capacitor',
    label: 'Capacitor (ceramic)',
    category: 'Basic',
    tag: 'sim-capacitor',
    description: 'Non-polarized capacitor. Stores charge; use for filtering and RC timing.',
    defaults: { value: 1e-7 },
    props: [{ key: 'value', label: 'Capacitance', type: 'select', options: farads([1e-11, 1e-10, 1e-9, 1e-8, 1e-7, 4.7e-7, 1e-6]) }],
    apply: setProps,
    model: capacitorModel(false),
  },
  {
    type: 'capacitor-electrolytic',
    label: 'Capacitor (electrolytic)',
    category: 'Basic',
    tag: 'sim-electrolytic',
    description: 'Polarized capacitor for large values. The striped leg (−) goes to the lower voltage.',
    defaults: { value: 1e-4, rating: 16 },
    props: [
      { key: 'value', label: 'Capacitance', type: 'select', options: farads([1e-6, 1e-5, 4.7e-5, 1e-4, 2.2e-4, 4.7e-4, 1e-3, 2.2e-3]) },
      { key: 'rating', label: 'Voltage rating', type: 'select', options: [['6.3', '6.3 V'], ['16', '16 V'], ['25', '25 V'], ['50', '50 V']] },
    ],
    apply: setProps,
    pinLabels: { '+': 'Positive (+)', '-': 'Negative (−, striped side)' },
    model: capacitorModel(true),
  },
  {
    type: 'battery-9v',
    label: '9V battery',
    category: 'Power',
    tag: 'sim-battery',
    description: '9 V battery (about 1.5 Ω internal resistance).',
    defaults: { kind: '9V' },
    apply: setProps,
    pinLabels: { '+': 'Positive (+)', '-': 'Negative (−)' },
    model: batteryModel,
    source: true,
  },
  {
    type: 'battery-aa',
    label: 'AA battery pack',
    category: 'Power',
    tag: 'sim-battery',
    description: '1 to 4 AA cells in series (1.5 V each).',
    defaults: { kind: 'AA', cells: 2 },
    props: [{ key: 'cells', label: 'Cells', type: 'select', options: [['1', '1 × AA (1.5 V)'], ['2', '2 × AA (3 V)'], ['3', '3 × AA (4.5 V)'], ['4', '4 × AA (6 V)']] }],
    apply: setProps,
    pinLabels: { '+': 'Positive (+)', '-': 'Negative (−)' },
    model: batteryModel,
    source: true,
  },
  {
    type: 'battery-coin',
    label: 'Coin cell (CR2032)',
    category: 'Power',
    tag: 'sim-battery',
    description: '3 V lithium coin cell. High internal resistance (~15 Ω).',
    defaults: { kind: 'coin' },
    apply: setProps,
    pinLabels: { '+': 'Positive (+)', '-': 'Negative (−)' },
    model: batteryModel,
    source: true,
  },
  {
    type: 'power-supply',
    label: 'Power supply (1–12 V)',
    category: 'Power',
    tag: 'sim-power-supply',
    description: 'Adjustable bench supply with current limit. Change the voltage while simulating.',
    defaults: { voltage: 5, currentLimit: 1 },
    props: [
      { key: 'voltage', label: 'Voltage', type: 'range', min: 1, max: 12, step: 0.1, unit: 'V', live: true },
      { key: 'currentLimit', label: 'Current limit', type: 'select', live: true, options: [['0.1', '100 mA'], ['0.5', '500 mA'], ['1', '1 A'], ['2', '2 A'], ['3', '3 A']] },
    ],
    apply: setProps,
    pinLabels: { '+': 'Positive (+)', '-': 'Negative (−)' },
    model: powerSupplyModel,
    source: true,
  },
  {
    type: 'diode',
    label: 'Diode',
    category: 'Semiconductors',
    tag: 'sim-diode',
    description: 'Lets current flow from anode to cathode (banded end) only.',
    defaults: { model: '1N4007' },
    props: [{ key: 'model', label: 'Type', type: 'select', options: options(DIODES, Object.keys(DIODES)) }],
    apply: (el, p) => (el.props = { label: p.model, style: DIODES[p.model]?.style }),
    pinLabels: { A: 'Anode (+)', C: 'Cathode (−, banded end)' },
    model: diodeModel,
  },
  {
    type: 'zener',
    label: 'Zener diode',
    category: 'Semiconductors',
    tag: 'sim-diode',
    description: 'Conducts in reverse above its Zener voltage. Use with a resistor as a voltage reference.',
    defaults: { voltage: 5.1 },
    props: [{ key: 'voltage', label: 'Zener voltage', type: 'select', options: [['3.3', '3.3 V'], ['5.1', '5.1 V'], ['9.1', '9.1 V'], ['12', '12 V']] }],
    apply: (el, p) => (el.props = { label: `${p.voltage}V Z`, style: 'glass' }),
    pinLabels: { A: 'Anode', C: 'Cathode (banded end)' },
    model: zenerModel,
  },
  {
    type: 'npn',
    label: 'NPN transistor',
    category: 'Semiconductors',
    tag: 'sim-transistor',
    description: 'Switch or amplify: a small base current lets a larger current flow from collector to emitter.',
    defaults: { model: '2N2222' },
    props: [{ key: 'model', label: 'Type', type: 'select', options: options(BJTS, ['2N2222', '2N3904', 'TIP120']) }],
    apply: (el, p) => (el.props = { label: p.model, package: BJTS[p.model]?.pkg, pins: BJTS[p.model]?.pins }),
    pinLabels: { B: 'Base', C: 'Collector', E: 'Emitter' },
    model: bjtModel(false),
  },
  {
    type: 'pnp',
    label: 'PNP transistor',
    category: 'Semiconductors',
    tag: 'sim-transistor',
    description: 'Mirror of the NPN: conducts from emitter to collector when the base is pulled low.',
    defaults: { model: '2N3906' },
    props: [{ key: 'model', label: 'Type', type: 'select', options: options(BJTS, ['2N3906', 'TIP125']) }],
    apply: (el, p) => (el.props = { label: p.model, package: BJTS[p.model]?.pkg, pins: BJTS[p.model]?.pins }),
    pinLabels: { B: 'Base', C: 'Collector', E: 'Emitter' },
    model: bjtModel(true),
  },
  {
    type: 'nmos',
    label: 'MOSFET (N-channel)',
    category: 'Semiconductors',
    tag: 'sim-transistor',
    description: 'Voltage-controlled switch: gate HIGH connects drain to source. Great for motors and LED strips.',
    defaults: { model: 'IRLZ44N' },
    props: [{ key: 'model', label: 'Type', type: 'select', options: options(MOSFETS, ['2N7000', 'IRLZ44N']) }],
    apply: (el, p) => (el.props = { label: p.model, package: MOSFETS[p.model]?.pkg, pins: MOSFETS[p.model]?.pins }),
    pinLabels: { G: 'Gate', D: 'Drain', S: 'Source' },
    model: mosfetModel(false),
  },
  {
    type: 'pmos',
    label: 'MOSFET (P-channel)',
    category: 'Semiconductors',
    tag: 'sim-transistor',
    description: 'High-side switch: conducts from source to drain when the gate is below the source.',
    defaults: { model: 'IRF9540N' },
    props: [{ key: 'model', label: 'Type', type: 'select', options: options(MOSFETS, ['BS250', 'IRF9540N']) }],
    apply: (el, p) => (el.props = { label: p.model, package: MOSFETS[p.model]?.pkg, pins: MOSFETS[p.model]?.pins }),
    pinLabels: { G: 'Gate', D: 'Drain', S: 'Source' },
    model: mosfetModel(true),
  },
  {
    type: 'relay-module',
    label: 'Relay module (5V)',
    category: 'Relays',
    tag: 'sim-relay',
    description: '5 V relay board with driver. IN controls the relay; COM switches between NC and NO.',
    defaults: { trigger: 'high' },
    props: [{ key: 'trigger', label: 'Trigger', type: 'select', options: [['high', 'Active HIGH'], ['low', 'Active LOW']] }],
    apply: setProps,
    pinLabels: { VCC: '+5V', GND: 'GND', IN: 'Control input', COM: 'Common', NO: 'Normally open', NC: 'Normally closed' },
    model: relayModuleModel,
    isolated: [['VCC', 'GND', 'IN'], ['COM', 'NO', 'NC']],
  },
  {
    type: 'ssr',
    label: 'Solid-state relay',
    category: 'Relays',
    tag: 'sim-ssr',
    description: 'DC solid-state relay. 3–32 V on IN+/IN− switches the load between L1 and L2. Silent, no coil.',
    defaults: {},
    apply: setProps,
    pinLabels: { L1: 'Load terminal 1', L2: 'Load terminal 2', 'IN+': 'Control + (3–32 V)', 'IN-': 'Control −' },
    model: ssrModel,
    isolated: [['IN+', 'IN-'], ['L1', 'L2']],
  },
];
PARTS.push(...ANALOG_PARTS);

export const PART_MAP = new Map(PARTS.map((p) => [p.type, p]));

export function partDef(type: string): PartDef {
  const def = PART_MAP.get(type);
  if (!def) throw new Error(`Unknown part type: ${type}`);
  return def;
}

export function createPartElement(type: string, props: Record<string, any>): HTMLElement {
  const def = partDef(type);
  const el = document.createElement(def.tag);
  def.apply?.(el, { ...def.defaults, ...props });
  return el;
}

/** Short id prefix for each part type, used to name new parts (led1, led2...). */
export const idPrefix = (type: string) =>
  type
    .replace(/^arduino-/, '')
    .replace(/-(half|full|6mm|8)$/, '').replace(/[^a-z0-9]/gi, '').replace(/^(\d)/, 'p$1');

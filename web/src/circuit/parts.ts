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
  category: 'Boards' | 'Basic' | 'Input' | 'Output' | 'Sensors' | 'Displays';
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
    description: 'Compact ATmega328P board, breadboard friendly.',
    defaults: {},
    board: { fqbn: 'arduino:avr:nano' },
    container: true,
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
    description: '30 columns with power rails. Legs dropped on holes connect automatically.',
    defaults: {},
    container: true,
    apply: (el) => (el.cols = 30),
    internal: () => breadboardGroups(30),
    model: passiveModel,
  },
  {
    type: 'breadboard-full',
    label: 'Breadboard (full)',
    category: 'Basic',
    tag: 'sim-breadboard',
    description: '63 columns with power rails.',
    defaults: {},
    container: true,
    apply: (el) => (el.cols = 63),
    internal: () => breadboardGroups(63),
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

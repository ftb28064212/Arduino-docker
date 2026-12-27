import '@wokwi/elements';
import { t as tr } from '../i18n';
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
  sevenSegment4Model,
  slidePotModel,
  slideSwitchModel,
  tiltModel,
  ultrasonicModel,
} from '../sim/models';
import { lcdModel } from '../sim/lcd';
import { boardModel, type BoardSpec } from '../sim/board';
import { atmega328Pins, attiny84Pins, attiny85Pins } from '../sim/mcu';
import './svg-parts';
import './svg-ac';
import { AC_DC, AC_MOTORS, acDcModel, acDimmerModel, acHeaterModel, acLampModel, acMotorModel, acRelayModel, acSourceModel, acSsrModel, MAINS, rockerSwitchModel } from '../sim/ac';
import {
  batteryModel,
  BJTS,
  bjtModel,
  capacitorModel,
  CONVERTERS,
  converterModel,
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
import { fixIrRemoteLabels, OLED_COLORS } from './svg-devices';
import { fmtTime } from './svg-tools';
import { oscilloscopeModel, TIMEBASES, voltmeterModel, VOLTS_PER_DIV } from '../sim/instruments';
import {
  a4988Model,
  dcMotorModel,
  hc595Model,
  irReceiverModel,
  irRemoteModel,
  keypadModel,
  ldrModel,
  mfrc522Model,
  ne555Model,
  RFID_TAGS,
  ssd1306Model,
  stepperMotorModel,
  ta6586Model,
  ws2812Model,
} from '../sim/devices';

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
  category:
    | 'Boards'
    | 'Breadboards'
    | 'Passive'
    | 'Power'
    | 'Mains (AC)'
    | 'Semiconductors'
    | 'ICs'
    | 'Relays'
    | 'Motors'
    | 'Input'
    | 'Output'
    | 'Sensors'
    | 'Displays'
    | 'Tools';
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
  board?: BoardSpec;
  /** Other parts can be plugged into this one (they move with it). */
  container?: boolean;
  /** Can act as the circuit's 0 V reference when there is no Arduino (its "-" pin). */
  source?: boolean;
  /** The pin of a `source` that is the 0 V reference, if not "-". */
  reference?: string;
  /** A mains outlet: everything joined to it is at a dangerous voltage. */
  mains?: boolean;
  /** Pin groups that are electrically isolated from each other inside the part (relays). */
  isolated?: string[][];
  /**
   * Logic signal pins (inputs or outputs), read or driven relative to the part's
   * GND pin. A signal only gets through when that GND shares a circuit with the
   * other end of the wire: without a common ground there is no return path.
   */
  signals?: string[];
  /** What the part's meter window shows (false: no meter, e.g. breadboards). */
  meter?: MeterSpec | false;
}

/**
 * A part's meter window. Without a spec, a two-pin part shows the voltage
 * across it and other parts list the voltage of each connected pin. Model
 * readings (SimModel.readings, e.g. currents) are added below.
 */
export interface MeterSpec {
  /** Voltage across pin pairs: [label, + pin, − pin]. */
  across?: [string, string, string][];
  /** Pins whose voltage to ground is listed. */
  pins?: string[];
  /** Resistance from the part's settings, as [label, ohms] (shown while stopped too). */
  resistance?(props: Record<string, any>, el: any): [string, number][];
  /** Ohmic part: also show current (and power) from the first `across` voltage and the first resistance. */
  ohmic?: boolean;
}

const COLORS = ['red', 'green', 'blue', 'yellow', 'orange', 'white', 'purple'];

/** A DIP chip; `inside` prints the (short) pin names on the chip instead of beside its legs. */
const dip = (label: string, pins: string[], labels?: Record<string, string>, inside = false) => (el: any) =>
  (el.props = { label, pins, labels, inside });

const ARDUINO_SUPPLIES: [string, number][] = [
  ['5V', 5],
  ['3.3V', 3.3],
  ['IOREF', 5],
  ['VIN', 5],
];
const UNO: BoardSpec = {
  fqbn: 'arduino:avr:uno',
  mcu: 'atmega328p',
  pins: atmega328Pins(false),
  gnd: 'GND.1',
  reset: 'RESET',
  supplies: ARDUINO_SUPPLIES,
  led: { port: 'B', bit: 5 },
  i2c: { sda: 'A4', scl: 'A5' },
};
const NANO: BoardSpec = { ...UNO, fqbn: 'arduino:avr:nano', pins: atmega328Pins(true) };
const ATTINY85: BoardSpec = {
  fqbn: 'ATTinyCore:avr:attinyx5:chip=85,clock=8internal',
  mcu: 'attiny85',
  pins: attiny85Pins,
  gnd: 'GND',
  vcc: 'VCC',
  reset: 'RESET',
  i2c: { sda: 'PB0', scl: 'PB2' },
};
const ATTINY84: BoardSpec = {
  fqbn: 'ATTinyCore:avr:attinyx4:chip=84,clock=8internal,pinmapping=anew',
  mcu: 'attiny84',
  pins: attiny84Pins,
  gnd: 'GND',
  vcc: 'VCC',
  reset: 'RESET',
  i2c: { sda: 'PA6', scl: 'PA4' },
};

export const PARTS: PartDef[] = [
  {
    type: 'arduino-uno',
    label: 'Arduino Uno',
    category: 'Boards',
    tag: 'wokwi-arduino-uno',
    description: 'ATmega328P microcontroller board, 16 MHz.',
    defaults: {},
    board: UNO,
    container: true,
    internal: () => [
      ['GND.1', 'GND.2', 'GND.3'],
      ['A4', 'A4.2'],
      ['A5', 'A5.2'],
    ],
    model: boardModel(UNO),
  },
  {
    type: 'arduino-nano',
    label: 'Arduino Nano',
    category: 'Boards',
    tag: 'wokwi-arduino-nano',
    description: 'Compact ATmega328P board. Drop it across the middle of a breadboard and its pins plug into the holes.',
    defaults: {},
    board: NANO,
    internal: () => [
      ['GND.1', 'GND.2', 'GND.3'],
      ['5V', '5V.2'],
      ['11', '11.2'],
      ['12', '12.2'],
      ['13', '13.2'],
      ['RESET', 'RESET.2', 'RESET.3'],
    ],
    model: boardModel(NANO),
  },
  {
    type: 'attiny85',
    label: 'ATtiny85',
    category: 'Boards',
    tag: 'sim-dip',
    description:
      'Tiny 8-pin microcontroller (8 KB flash, 8 MHz internal clock), programmed like an Arduino. Plug it into a breadboard and power it from VCC and GND with 1.8–5.5 V, for example a coin cell or the power supply. Pins 0–4 are PB0–PB4; analogWrite() works on 0, 1 and 4. Serial sends on PB0 and receives on PB1. I²C (for the OLED) is on PB0 (SDA) and PB2 (SCL).',
    defaults: {},
    board: ATTINY85,
    apply: dip('ATtiny85', ['RESET', 'PB3', 'PB4', 'GND', 'PB0', 'PB1', 'PB2', 'VCC'], { RESET: 'RST' }, true),
    pinLabels: {
      RESET: '1: Reset (active LOW, internal pull-up) · PB5 · A0',
      PB3: '2: PB3 · pin 3 · A3',
      PB4: '3: PB4 · pin 4 · A2 · PWM',
      GND: '4: GND',
      PB0: '5: PB0 · pin 0 · PWM · Serial TX · I²C SDA',
      PB1: '6: PB1 · pin 1 · PWM · Serial RX',
      PB2: '7: PB2 · pin 2 · A1 · INT0 · I²C SCL',
      VCC: '8: Supply (1.8–5.5 V)',
    },
    model: boardModel(ATTINY85),
  },
  {
    type: 'attiny84',
    label: 'ATtiny84',
    category: 'Boards',
    tag: 'sim-dip',
    description:
      '14-pin microcontroller (8 KB flash, 8 MHz internal clock) with 11 I/O pins, programmed like an Arduino. Plug it into a breadboard and power it from VCC and GND with 1.8–5.5 V. Pins 0–7 are PA0–PA7 (all analog inputs), 8–10 are PB2, PB1, PB0; analogWrite() works on 5, 6, 7 and 8. Serial sends on PA1 and receives on PA2. I²C (for the OLED) is on PA6 (SDA) and PA4 (SCL).',
    defaults: {},
    board: ATTINY84,
    apply: dip('ATtiny84', ['VCC', 'PB0', 'PB1', 'RESET', 'PB2', 'PA7', 'PA6', 'PA5', 'PA4', 'PA3', 'PA2', 'PA1', 'PA0', 'GND'], { RESET: 'RST' }, true),
    pinLabels: {
      VCC: '1: Supply (1.8–5.5 V)',
      PB0: '2: PB0 · pin 10',
      PB1: '3: PB1 · pin 9',
      RESET: '4: Reset (active LOW, internal pull-up) · PB3',
      PB2: '5: PB2 · pin 8 · PWM · INT0',
      PA7: '6: PA7 · pin 7 · A7 · PWM',
      PA6: '7: PA6 · pin 6 · A6 · PWM · I²C SDA',
      PA5: '8: PA5 · pin 5 · A5 · PWM',
      PA4: '9: PA4 · pin 4 · A4 · I²C SCL',
      PA3: '10: PA3 · pin 3 · A3',
      PA2: '11: PA2 · pin 2 · A2 · Serial RX',
      PA1: '12: PA1 · pin 1 · A1 · Serial TX',
      PA0: '13: PA0 · pin 0 · A0',
      GND: '14: GND',
    },
    model: boardModel(ATTINY84),
  },
  {
    type: 'breadboard-half',
    label: 'Breadboard (half)',
    category: 'Breadboards',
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
    category: 'Breadboards',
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
    category: 'Passive',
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
    category: 'Motors',
    tag: 'wokwi-servo',
    description: 'Hobby servo (0–180°). Control with the Servo library.',
    defaults: { horn: 'single' },
    props: [{ key: 'horn', label: 'Horn', type: 'select', options: ['single', 'double', 'cross'] }],
    apply: (el, p) => (el.horn = p.horn),
    pinLabels: { GND: 'GND (brown)', 'V+': '+5V (red)', PWM: 'Signal (orange)' },
    signals: ['PWM'],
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
    tag: 'sim-joystick',
    description: 'Two-axis analog joystick with push button. While simulating, drag the stick: HORZ and VERT follow it smoothly (about 512 in the middle, higher to the left and up) and it springs back when you let go. Hold SEL to press the stick (reads LOW).',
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
    signals: ['TRIG', 'ECHO'],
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
    signals: ['OUT'],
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
  {
    type: '7segment-4',
    label: '4-digit 7-segment display',
    category: 'Displays',
    tag: 'wokwi-7segment',
    description:
      'Four digits sharing segment pins A–G and DP; DIG1–DIG4 are each digit\'s common pin. Light one digit at a time and scan them quickly (multiplexing), with a resistor on each segment pin. CLN and COM are the colon.',
    defaults: { color: 'red', common: 'cathode' },
    props: [
      { key: 'color', label: 'Color', type: 'select', options: ['red', 'green', 'blue', 'yellow', 'white'] },
      { key: 'common', label: 'Common pin', type: 'select', options: [['cathode', 'Common cathode (−)'], ['anode', 'Common anode (+)']] },
    ],
    apply: (el, p) => {
      el.digits = 4;
      el.colon = true;
      el.color = p.color;
    },
    pinLabels: {
      A: 'Segment A (top)', B: 'Segment B (top right)', C: 'Segment C (bottom right)', D: 'Segment D (bottom)',
      E: 'Segment E (bottom left)', F: 'Segment F (top left)', G: 'Segment G (middle)', DP: 'Decimal point',
      DIG1: 'Digit 1 common (left)', DIG2: 'Digit 2 common', DIG3: 'Digit 3 common', DIG4: 'Digit 4 common (right)',
      CLN: 'Colon', COM: 'Colon common',
    },
    model: sevenSegment4Model,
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
    category: 'Passive',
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
    category: 'Passive',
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
    type: 'buck-converter',
    label: 'Buck converter (LM2596)',
    category: 'Power',
    tag: 'sim-converter',
    description:
      'Step-down DC-DC converter: 4.5–40 V in, adjustable 1.25–35 V out (at least 1.5 V below the input), up to 3 A, about 88% efficient. IN− and OUT− are connected. Adjust the output while simulating.',
    defaults: { kind: 'buck', voltage: 5 },
    props: [{ key: 'voltage', label: 'Output', type: 'range', min: 1.25, max: 35, step: 0.05, unit: 'V', live: true }],
    apply: setProps,
    internal: () => [['IN-', 'OUT-']],
    pinLabels: { 'IN+': 'Input + (4.5–40 V)', 'IN-': 'Input − (ground, same as OUT−)', 'OUT+': 'Output +', 'OUT-': 'Output − (ground)' },
    model: converterModel(CONVERTERS.buck),
  },
  {
    type: 'boost-converter',
    label: 'Boost converter (MT3608)',
    category: 'Power',
    tag: 'sim-converter',
    description:
      'Step-up DC-DC converter: 2–24 V in, adjustable 5–28 V out (never below the input), up to 2 A, about 90% efficient. IN− and OUT− are connected. Adjust the output while simulating.',
    defaults: { kind: 'boost', voltage: 9 },
    props: [{ key: 'voltage', label: 'Output', type: 'range', min: 5, max: 28, step: 0.1, unit: 'V', live: true }],
    apply: setProps,
    internal: () => [['IN-', 'OUT-']],
    pinLabels: { 'IN+': 'Input + (2–24 V)', 'IN-': 'Input − (ground, same as OUT−)', 'OUT+': 'Output +', 'OUT-': 'Output − (ground)' },
    model: converterModel(CONVERTERS.boost),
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
    signals: ['IN'],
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

/** DIP chips: pin names in pin-number order (pin 1 first). */

const DEVICE_PARTS: PartDef[] = [
  {
    type: 'voltmeter',
    label: 'Voltmeter',
    category: 'Tools',
    tag: 'sim-voltmeter',
    description:
      'Digital voltmeter (10 MΩ input). Wire COM to the reference point (usually GND) and V to the point to measure. DC shows the average voltage (a 50% PWM signal reads half), AC the RMS of the varying part.',
    defaults: { mode: 'dc' },
    props: [{ key: 'mode', label: 'Mode', type: 'select', options: [['dc', 'DC volts (V⎓)'], ['ac', 'AC volts, RMS (V~)']], live: true }],
    apply: setProps,
    pinLabels: { COM: 'COM (black probe, reference)', V: 'V (red probe)' },
    model: voltmeterModel,
    meter: false,
  },
  {
    type: 'oscilloscope',
    label: 'Oscilloscope',
    category: 'Tools',
    tag: 'sim-oscilloscope',
    description:
      'Two-channel oscilloscope (1 MΩ inputs). Wire CH1/CH2 to the signals and GND to the circuit ground. The trigger keeps repeating signals still: it starts each sweep where CH1 rises through the trigger level. Shows frequency, peak-to-peak and average voltage. All settings can be changed while simulating.',
    defaults: { timebase: '0.001', ch1div: '2', ch2div: '2', ch1pos: 0.5, ch2pos: -3, trigger: 'auto', level: 2.5 },
    props: [
      { key: 'timebase', label: 'Time/div', type: 'select', options: TIMEBASES.map((t) => [String(t), `${fmtTime(t)} / div`] as [string, string]), live: true },
      { key: 'ch1div', label: 'CH1 volts/div', type: 'select', options: VOLTS_PER_DIV.map((v) => [String(v), `${v} V / div`] as [string, string]), live: true },
      { key: 'ch1pos', label: 'CH1 position', type: 'range', min: -4, max: 4, step: 0.5, unit: 'div', live: true },
      { key: 'ch2div', label: 'CH2 volts/div', type: 'select', options: VOLTS_PER_DIV.map((v) => [String(v), `${v} V / div`] as [string, string]), live: true },
      { key: 'ch2pos', label: 'CH2 position', type: 'range', min: -4, max: 4, step: 0.5, unit: 'div', live: true },
      {
        key: 'trigger',
        label: 'Trigger',
        type: 'select',
        options: [['auto', 'Auto (CH1 rising)'], ['normal', 'Normal (hold last sweep)'], ['roll', 'Off (roll)']],
        live: true,
      },
      { key: 'level', label: 'Trigger level', type: 'range', min: -10, max: 15, step: 0.1, unit: 'V', live: true },
    ],
    apply: setProps,
    pinLabels: { CH1: 'Channel 1 probe', CH2: 'Channel 2 probe', GND: 'Ground clip' },
    model: oscilloscopeModel,
    meter: false,
  },
  {
    type: 'oled-ssd1306',
    label: 'OLED 128×64 (I²C)',
    category: 'Displays',
    tag: 'sim-oled',
    description:
      '0.96" SSD1306 graphic OLED. Wire SDA → A4, SCL → A5, VCC → 5V (or 3.3V) and GND. Use the Adafruit SSD1306 library (address 0x3C) or U8g2. On an ATtiny, wire it to the chip\'s SDA and SCL pins and use Tiny4kOLED.',
    defaults: { color: 'white', address: '0x3C' },
    props: [
      { key: 'color', label: 'Colour', type: 'select', options: options(OLED_COLORS, Object.keys(OLED_COLORS)), live: true },
      { key: 'address', label: 'I²C address', type: 'select', options: [['0x3C', '0x3C (default)'], ['0x3D', '0x3D (address jumper moved)']] },
    ],
    apply: setProps,
    pinLabels: { GND: 'GND', VCC: '+5V or 3.3V', SCL: 'I²C clock (A5)', SDA: 'I²C data (A4)' },
    signals: ['SDA', 'SCL'],
    model: ssd1306Model,
  },
  {
    type: 'ldr',
    label: 'Photoresistor',
    category: 'Sensors',
    tag: 'sim-ldr',
    description:
      'Bare light-dependent resistor: about 15 kΩ at 10 lux, a few hundred Ω in bright light. Use it with a 10 kΩ resistor as a voltage divider and read it with analogRead().',
    defaults: { lux: 500 },
    props: [{ key: 'lux', label: 'Light', type: 'range', min: 0.1, max: 2000, step: 0.1, unit: 'lux', live: true }],
    model: ldrModel,
  },
  {
    type: 'membrane-keypad',
    label: 'Matrix keypad',
    category: 'Input',
    tag: 'wokwi-membrane-keypad',
    description:
      '4×4 (or 4×3) membrane keypad. A key connects its row pin (R1–R4) to its column pin (C1–C4); scan it with the Keypad library.',
    defaults: { columns: '4' },
    props: [{ key: 'columns', label: 'Columns', type: 'select', options: [['4', '4 × 4 (with A–D)'], ['3', '4 × 3']] }],
    apply: (el, p) => {
      el.columns = String(p.columns);
      el.connector = true;
    },
    pinLabels: { R1: 'Row 1', R2: 'Row 2', R3: 'Row 3', R4: 'Row 4', C1: 'Column 1', C2: 'Column 2', C3: 'Column 3', C4: 'Column 4' },
    model: keypadModel,
  },
  {
    type: 'ir-remote',
    label: 'IR remote',
    category: 'Input',
    tag: 'wokwi-ir-remote',
    description:
      'Infrared remote control (NEC protocol, address 0). Click its buttons while the simulation runs; every IR receiver in the circuit picks up the signal. No wiring needed.',
    defaults: {},
    apply: (el) => void fixIrRemoteLabels(el),
    model: irRemoteModel,
  },
  {
    type: 'ir-receiver',
    label: 'IR receiver',
    category: 'Sensors',
    tag: 'wokwi-ir-receiver',
    description:
      '38 kHz infrared receiver (like the VS1838B). DAT idles HIGH and goes LOW while IR light arrives; decode it with the IRremote library.',
    defaults: {},
    pinLabels: { GND: 'GND', VCC: '+5V', DAT: 'Data out (active LOW)' },
    signals: ['DAT'],
    model: irReceiverModel,
  },
  {
    type: 'rfid-rc522',
    label: 'RFID reader (RC522)',
    category: 'Sensors',
    tag: 'sim-rfid',
    description:
      'MFRC522 13.56 MHz RFID reader with a MIFARE Classic 1K card and key fob. Wire SCK → D13, MOSI → D11, MISO → D12, SDA → D10, RST → D9, 3.3V and GND, then pick a tag to hold over the reader. Use the MFRC522 library.',
    defaults: { tag: 'none' },
    props: [
      {
        key: 'tag',
        label: 'Tag on reader',
        type: 'select',
        options: [['none', 'None'], ...Object.entries(RFID_TAGS).map(([k, t]) => [k, `${tr(t.label)} (UID ${t.uid.map((b) => b.toString(16).toUpperCase().padStart(2, '0')).join(' ')})`] as [string, string])],
        live: true,
      },
    ],
    apply: setProps,
    pinLabels: {
      SDA: 'SPI chip select (SS)',
      SCK: 'SPI clock → D13',
      MOSI: 'SPI data in → D11',
      MISO: 'SPI data out → D12',
      IRQ: 'Interrupt (not used)',
      GND: 'GND',
      RST: 'Reset (active LOW)',
      '3.3V': '+3.3V supply',
    },
    signals: ['SDA', 'SCK', 'MOSI', 'MISO', 'IRQ', 'RST'],
    model: mfrc522Model,
  },
  {
    type: 'ws2812-strip',
    label: 'RGB LED strip (WS2812)',
    category: 'Output',
    tag: 'sim-ws2812',
    description:
      'Addressable RGB LEDs (NeoPixel). Each LED can show any colour; control them all from one data pin with the Adafruit NeoPixel library. Each LED draws up to 60 mA at full white.',
    defaults: { count: 8 },
    props: [{ key: 'count', label: 'LEDs', type: 'number', min: 1, max: 144, step: 1, presets: [1, 8, 16, 30, 60] }],
    apply: (el, p) => (el.props = { count: Math.max(1, Math.min(144, Math.round(Number(p.count) || 8))) }),
    pinLabels: { GND: 'GND', DIN: 'Data in', '5V': '+5V' },
    signals: ['DIN'],
    model: ws2812Model,
  },
  {
    type: 'dc-motor',
    label: 'DC motor',
    category: 'Motors',
    tag: 'sim-dc-motor',
    description:
      'Small 3–6 V hobby motor. Never drive it straight from an Arduino pin: use a transistor/MOSFET with a flyback diode, or a motor driver such as the TA6586. Add a flag or fan to the shaft to see it spin.',
    defaults: { attachment: 'fan' },
    props: [{ key: 'attachment', label: 'On the shaft', type: 'select', options: [['none', 'Nothing'], ['flag', 'Flag'], ['fan', 'Fan']], live: true }],
    apply: setProps,
    pinLabels: { '+': 'Motor +', '-': 'Motor −' },
    model: dcMotorModel,
  },
  {
    type: 'stepper-motor',
    label: 'Stepper motor',
    category: 'Motors',
    tag: 'sim-stepper',
    description:
      'Bipolar stepper motor, 200 steps per turn (1.8° per step). Drive its two coils (A and B) with an A4988 driver or two H-bridges. Attach an arm to the shaft to read its position against the scale.',
    defaults: { attachment: 'arm' },
    props: [
      {
        key: 'attachment',
        label: 'On the shaft',
        type: 'select',
        options: [['arm', 'Arm with scale'], ['arrow', 'Small arrow'], ['none', 'Nothing']],
        live: true,
      },
    ],
    apply: setProps,
    pinLabels: { 'A-': 'Coil A −', 'A+': 'Coil A +', 'B+': 'Coil B +', 'B-': 'Coil B −' },
    model: stepperMotorModel,
  },
  {
    type: 'a4988',
    label: 'Stepper driver (A4988)',
    category: 'Motors',
    tag: 'sim-a4988',
    description:
      'Stepper motor driver: each pulse on STEP moves the motor one step, DIR sets the direction. Motor supply 8–35 V on VMOT, logic 5 V on VDD. MS1–MS3 select 1/2 to 1/16 microsteps.',
    defaults: {},
    internal: () => [['GND', 'GND.2']],
    pinLabels: {
      EN: 'Enable (active LOW)',
      MS1: 'Microstep select 1',
      MS2: 'Microstep select 2',
      MS3: 'Microstep select 3',
      RESET: 'Reset (active LOW)',
      SLEEP: 'Sleep (active LOW)',
      STEP: 'Step pulse',
      DIR: 'Direction',
      VMOT: 'Motor supply (8–35 V)',
      GND: 'GND',
      'GND.2': 'GND',
      '2B': 'Coil B −',
      '2A': 'Coil B +',
      '1A': 'Coil A +',
      '1B': 'Coil A −',
      VDD: 'Logic supply (3–5.5 V)',
    },
    signals: ['EN', 'MS1', 'MS2', 'MS3', 'RESET', 'SLEEP', 'STEP', 'DIR'],
    model: a4988Model,
  },
  {
    type: 'ne555',
    label: '555 timer',
    category: 'ICs',
    tag: 'sim-dip',
    description:
      'Timer IC. Its primary use is making pulses without a microcontroller: blinking an LED or making a tone (astable), a timed one-shot delay (monostable), or PWM. Supply 4.5–15 V.',
    defaults: {},
    apply: dip('NE555', ['GND', 'TRIG', 'OUT', 'RESET', 'CTRL', 'THR', 'DIS', 'VCC']),
    pinLabels: {
      GND: '1: GND',
      TRIG: '2: Trigger (starts when below ⅓ VCC)',
      OUT: '3: Output',
      RESET: '4: Reset (active LOW; tie to VCC)',
      CTRL: '5: Control voltage (⅔ VCC)',
      THR: '6: Threshold (stops when above ⅔ VCC)',
      DIS: '7: Discharge',
      VCC: '8: Supply (4.5–15 V)',
    },
    model: ne555Model,
  },
  {
    type: '74hc595',
    label: 'Shift register (74HC595)',
    category: 'ICs',
    tag: 'sim-dip',
    description:
      '8-bit serial-in, parallel-out shift register. Its primary use is adding 8 extra outputs (LEDs, 7-segment displays) using only 3 Arduino pins; chain several for more. Use shiftOut() on DS and SH_CP, then pulse ST_CP.',
    defaults: {},
    apply: dip('74HC595', ['Q1', 'Q2', 'Q3', 'Q4', 'Q5', 'Q6', 'Q7', 'GND', 'Q7S', 'MR', 'SH_CP', 'ST_CP', 'OE', 'DS', 'Q0', 'VCC']),
    pinLabels: {
      Q0: '15: Output 0',
      Q1: '1: Output 1',
      Q2: '2: Output 2',
      Q3: '3: Output 3',
      Q4: '4: Output 4',
      Q5: '5: Output 5',
      Q6: '6: Output 6',
      Q7: '7: Output 7',
      GND: '8: GND',
      Q7S: "9: Serial out (to the next chip's DS)",
      MR: '10: Master reset (active LOW; tie to 5V)',
      SH_CP: '11: Shift clock (SRCLK)',
      ST_CP: '12: Latch clock (RCLK)',
      OE: '13: Output enable (active LOW; tie to GND)',
      DS: '14: Serial data in',
      VCC: '16: Supply (2–6 V)',
    },
    signals: ['DS', 'SH_CP', 'ST_CP', 'OE', 'MR', 'Q7S'],
    model: hc595Model,
  },
  {
    type: 'ta6586',
    label: 'Motor driver (TA6586)',
    category: 'ICs',
    tag: 'sim-dip',
    description:
      'H-bridge motor driver IC. Its primary use is running a DC motor forwards and backwards from two Arduino pins (PWM one of them for speed), up to about 5 A. FI HIGH = forward, BI HIGH = reverse, both HIGH = brake, both LOW = coast. Supply 3–14 V.',
    defaults: {},
    apply: dip('TA6586', ['BI', 'FI', 'GND', 'VCC', 'FO', 'FO.2', 'BO', 'BO.2'], { 'FO.2': 'FO', 'BO.2': 'BO' }),
    internal: () => [
      ['FO', 'FO.2'],
      ['BO', 'BO.2'],
    ],
    pinLabels: {
      BI: '1: Backward input',
      FI: '2: Forward input',
      GND: '3: GND',
      VCC: '4: Supply (3–14 V)',
      FO: '5: Forward output (to motor)',
      'FO.2': '6: Forward output (to motor)',
      BO: '7: Backward output (to motor)',
      'BO.2': '8: Backward output (to motor)',
    },
    signals: ['FI', 'BI'],
    model: ta6586Model,
  },
];

const RATED: PropDef = { key: 'rated', label: 'Made for', type: 'select', options: [['24', '24 V AC'], ['120', '120 V AC'], ['230', '230 V AC']] };
const wattages = (...w: number[]): PropDef => ({ key: 'watts', label: 'Power', type: 'select', options: w.map((x) => [String(x), `${x} W`] as [string, string]) });
const LINE_LABELS = { L: 'Live (L)', N: 'Neutral (N)' };
/** Their models report RMS values; the voltage at one instant would just flicker. */
const RMS_METER: MeterSpec = { pins: [], across: [] };

const AC_PARTS: PartDef[] = [
  {
    type: 'ac-outlet',
    label: 'AC outlet (mains)',
    category: 'Mains (AC)',
    tag: 'sim-ac-outlet',
    description:
      'Mains voltage from a wall outlet, behind a circuit breaker that trips on a short circuit or overload. Keep it separate from the Arduino: switch it through relay contacts or a solid-state relay. Mains voltage can kill: this is only a simulation, so leave real mains wiring to a qualified person.',
    defaults: { standard: '120', on: true },
    props: [
      { key: 'standard', label: 'Voltage', type: 'select', options: options(MAINS, ['120', '230', '24']) },
      { key: 'on', label: 'Switched on', type: 'boolean', live: true },
    ],
    apply: setProps,
    pinLabels: LINE_LABELS,
    model: acSourceModel,
    source: true,
    reference: 'N',
    mains: true,
    meter: RMS_METER,
  },
  {
    type: 'ac-lamp',
    label: 'AC light bulb',
    category: 'Mains (AC)',
    tag: 'sim-ac-lamp',
    description: 'Incandescent or LED bulb for mains voltage. Choose the voltage it is made for: too much burns it out, too little leaves it dim.',
    defaults: { kind: 'incandescent', rated: '120', watts: '60' },
    props: [{ key: 'kind', label: 'Type', type: 'select', options: [['incandescent', 'Incandescent'], ['led', 'LED bulb']] }, RATED, wattages(5, 10, 25, 40, 60, 100)],
    apply: setProps,
    pinLabels: LINE_LABELS,
    model: acLampModel,
    meter: RMS_METER,
  },
  {
    type: 'ac-motor',
    label: 'AC motor',
    category: 'Mains (AC)',
    tag: 'sim-ac-motor',
    description:
      'Induction motor with a fan (about 1700 RPM at 60 Hz, 1400 at 50 Hz) or a slow synchronous gear motor. Its speed depends on the mains frequency, not the voltage, and it draws extra current while starting. It does not turn on DC.',
    defaults: { kind: 'fan', rated: '120' },
    props: [{ key: 'kind', label: 'Type', type: 'select', options: options(AC_MOTORS, ['fan', 'gear']) }, RATED],
    apply: setProps,
    pinLabels: LINE_LABELS,
    model: acMotorModel,
    meter: RMS_METER,
  },
  {
    type: 'ac-heater',
    label: 'Heating element',
    category: 'Mains (AC)',
    tag: 'sim-ac-heater',
    description: 'Resistive heater for mains voltage. It takes several seconds to heat up and glow, and to cool down. Watch the current: a relay module switches at most 10 A.',
    defaults: { rated: '120', watts: '500' },
    props: [RATED, wattages(100, 500, 1000, 1500, 2000)],
    apply: setProps,
    pinLabels: LINE_LABELS,
    model: acHeaterModel,
    meter: RMS_METER,
  },
  {
    type: 'ac-switch',
    label: 'Mains switch',
    category: 'Mains (AC)',
    tag: 'sim-rocker',
    description: 'Rocker switch for mains voltage. Click it while simulating to switch it. Put it in the live (L) wire.',
    defaults: { on: false },
    props: [{ key: 'on', label: 'Switched on', type: 'boolean', live: true }],
    apply: setProps,
    pinLabels: { '1': 'Terminal 1', '2': 'Terminal 2' },
    model: rockerSwitchModel,
    meter: { across: [['Voltage', '1', '2']] },
  },
  {
    type: 'ac-relay',
    label: 'Relay (AC coil)',
    category: 'Mains (AC)',
    tag: 'sim-ac-relay',
    description:
      'Relay whose coil runs on AC, as used in heating controls and machines. With AC between A1 and A2, COM connects to NO; without it, to NC. Contacts up to 10 A. An Arduino pin cannot drive its coil: use the relay module for that.',
    defaults: { rated: '120' },
    props: [{ ...RATED, label: 'Coil voltage' }],
    apply: setProps,
    pinLabels: { A1: 'Coil (AC)', A2: 'Coil (AC)', COM: 'Common', NO: 'Normally open', NC: 'Normally closed' },
    model: acRelayModel,
    isolated: [['A1', 'A2'], ['COM', 'NO', 'NC']],
    meter: RMS_METER,
  },
  {
    type: 'ac-ssr',
    label: 'Solid-state relay (AC)',
    category: 'Mains (AC)',
    tag: 'sim-ssr',
    description:
      'Solid-state relay for AC loads, up to 25 A. The control input takes 3–32 V DC (straight from an Arduino pin) or mains voltage. It switches on at a zero crossing and off when the current crosses zero, so it cannot switch off a DC load.',
    defaults: { control: 'dc' },
    props: [{ key: 'control', label: 'Control input', type: 'select', options: [['dc', '3–32 V DC'], ['ac', '80–250 V AC']] }],
    apply: (el, p) => (el.props = { ...p, load: 'ac' }),
    pinLabels: { L1: 'Load terminal 1', L2: 'Load terminal 2', 'IN+': 'Control +', 'IN-': 'Control −' },
    model: acSsrModel,
    isolated: [['IN+', 'IN-'], ['L1', 'L2']],
    meter: RMS_METER,
  },
  {
    type: 'ac-dimmer',
    label: 'TRIAC dimmer module',
    category: 'Mains (AC)',
    tag: 'sim-ac-dimmer',
    description:
      'Dims a bulb or slows a fan motor by switching on part-way through each half cycle of the mains (phase control). ZC goes HIGH at every zero crossing; wait, then pulse GATE HIGH: the longer the wait, the dimmer the lamp. It needs this timing, so analogWrite() only makes the lamp flicker. Up to 8 A.',
    defaults: {},
    apply: setProps,
    pinLabels: { VCC: '+5V', GND: 'GND', GATE: 'Trigger: HIGH fires the triac', ZC: 'Zero-crossing output', ...LINE_LABELS, 'OUT-L': 'To the load: dimmed live', 'OUT-N': 'To the load: neutral' },
    signals: ['GATE', 'ZC'],
    model: acDimmerModel,
    isolated: [['VCC', 'GND', 'GATE', 'ZC'], ['L', 'N', 'OUT-L', 'OUT-N']],
    meter: RMS_METER,
  },
  {
    type: 'ac-dc',
    label: 'AC-DC power supply',
    category: 'Mains (AC)',
    tag: 'sim-ac-dc',
    description: 'Isolated supply module: 85–264 V AC in, 5, 12 or 24 V DC out. Runs low-voltage parts such as LED strips or an ATtiny from the mains, safely separated from it.',
    defaults: { output: '5' },
    props: [{ key: 'output', label: 'Output', type: 'select', options: options(AC_DC, ['5', '12', '24']) }],
    apply: setProps,
    pinLabels: { ...LINE_LABELS, '+': 'Positive (+)', '-': 'Negative (−)' },
    model: acDcModel,
    source: true,
    isolated: [['L', 'N'], ['+', '-']],
    meter: RMS_METER,
  },
];

PARTS.push(...ANALOG_PARTS, ...AC_PARTS, ...DEVICE_PARTS);

const potResistance = (props: Record<string, any>, el: any): [string, number][] => {
  const r = Number(props.resistance) || 10000;
  const span = el && el.max > el.min ? (el.value - el.min) / (el.max - el.min) : 0.5;
  const pos = Math.min(1, Math.max(0, Number.isFinite(span) ? span : 0.5));
  return [
    ['VCC – GND', r],
    ['SIG – GND', r * pos],
    ['SIG – VCC', r * (1 - pos)],
  ];
};
const METERS: Record<string, MeterSpec | false> = {
  'breadboard-half': false,
  'breadboard-full': false,
  resistor: { resistance: (p) => [['Resistance', Number(p.value) || 220]], ohmic: true },
  potentiometer: { resistance: potResistance, pins: ['SIG'] },
  'slide-potentiometer': { resistance: potResistance, pins: ['SIG'] },
  ldr: {
    resistance: (p) => [['Resistance', Math.min(2e6, Math.max(100, 15e3 * Math.pow(10 / Math.max(0.01, Number(p.lux) || 0.01), 0.7)))]],
    ohmic: true,
  },
  photoresistor: {
    resistance: (p) => [['LDR', (50e3 * Math.pow(10, 0.7)) / Math.pow(Math.max(0.01, Number(p.lux) || 0.01), 0.7)]],
    pins: ['AO', 'DO'],
  },
  'ntc-temperature': {
    resistance: (p) => [['Thermistor', 10e3 * Math.exp(3950 * (1 / (Number(p.temperature ?? 24) + 273.15) - 1 / 298.15))]],
    pins: ['OUT'],
  },
  'buck-converter': { pins: [], across: [] },
  'boost-converter': { pins: [], across: [] },
};
for (const [type, spec] of Object.entries(METERS)) PARTS.find((p) => p.type === type)!.meter = spec;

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

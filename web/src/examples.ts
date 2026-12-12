import type { Rotation } from './types';


export interface ExamplePart {
  id: string;
  type: string;
  x?: number;
  y?: number;
  rotate?: Rotation;
  props?: Record<string, any>;
  /** Place the part so that its pin sits on another part's pin: [myPin, otherPart, otherPin] */
  on?: [string, string, string];
  /** Place the part so that its pin is at a world position: [myPin, x, y] */
  pinAt?: [string, number, number];
  /** Show the part's meter window. */
  meter?: boolean;
  /** Move the meter window from its default spot (world units). */
  meterOffset?: [number, number];
}

export interface Example {
  name: string;
  description: string;
  code: string;
  parts: ExamplePart[];
  /** [from "part:pin", to "part:pin", color?, bend points?] */
  wires: [string, string, string?, [number, number][]?][];
}

/** Arduino Uno header pin x positions (top header at y = 9, bottom at y = 191.5). */
const UNO_X: Record<string, number> = { '13': 125, '12': 134.5, '11': 144, '10': 153.5, '9': 163, '8': 173, '7': 189 };

/** A vertical resistor above an Uno pin, then an LED, cathode wired to GND. */
function ledOnPin(pin: string, color: string, wireColor: string, ohms = 220) {
  const x = UNO_X[pin];
  return {
    parts: [
      { id: 'resistor1', type: 'resistor', rotate: 90 as Rotation, props: { value: ohms }, pinAt: ['2', x, -40] as [string, number, number] },
      { id: 'led1', type: 'led', props: { color }, pinAt: ['A', x, -125] as [string, number, number] },
    ],
    wires: [
      [`uno1:${pin}`, 'resistor1:2', wireColor],
      ['resistor1:1', 'led1:A', wireColor],
      ['led1:C', 'uno1:GND.1', BLACK, [[x - 10, -100], [115.5, -100]]],
    ] as [string, string, string?, [number, number][]?][],
  };
}

const RED = '#d32f2f';
const BLACK = '#212121';
const GREEN = '#2e7d32';
const BLUE = '#1565c0';
const YELLOW = '#f9a825';
const ORANGE = '#ef6c00';

export const EMPTY_SKETCH = `void setup() {
  // put your setup code here, to run once:

}

void loop() {
  // put your main code here, to run repeatedly:

}
`;

export const EXAMPLES: Example[] = [
  {
    name: 'Blink',
    description: 'Blink an LED on a breadboard (and the built-in LED on pin 13).',
    code: `// Blink: turns an LED on for one second, then off for one second.
const int LED_PIN = 13;

void setup() {
  pinMode(LED_PIN, OUTPUT);
}

void loop() {
  digitalWrite(LED_PIN, HIGH);
  delay(1000);
  digitalWrite(LED_PIN, LOW);
  delay(1000);
}
`,
    parts: [
      { id: 'uno1', type: 'arduino-uno', x: 0, y: 0 },
      { id: 'breadboard1', type: 'breadboard-half', x: 320, y: 10 },
      { id: 'led1', type: 'led', props: { color: 'red' }, on: ['C', 'breadboard1', 'e12'] },
      { id: 'resistor1', type: 'resistor', props: { value: 220 }, on: ['1', 'breadboard1', 'c16'] },
    ],
    wires: [
      ['uno1:13', 'breadboard1:a22', GREEN],
      ['breadboard1:a13', 'breadboard1:a16', YELLOW],
      ['breadboard1:a12', 'breadboard1:tn.11', BLACK],
      ['uno1:GND.1', 'breadboard1:tn.2', BLACK],
    ],
  },
  {
    name: 'Nano on a breadboard',
    description: 'An Arduino Nano plugged straight into a breadboard blinks an LED on D2.',
    code: `// The Nano straddles the breadboard's middle channel, so each of its pins
// has its own 5-hole strip. D2 is wired to a resistor and an LED.
const int LED_PIN = 2;

void setup() {
  pinMode(LED_PIN, OUTPUT);
}

void loop() {
  digitalWrite(LED_PIN, HIGH);
  delay(500);
  digitalWrite(LED_PIN, LOW);
  delay(500);
}
`,
    parts: [
      { id: 'breadboard1', type: 'breadboard-half', x: 0, y: 0 },
      { id: 'nano1', type: 'arduino-nano', on: ['12', 'breadboard1', 'd1'] },
      { id: 'resistor1', type: 'resistor', props: { value: 220 }, on: ['1', 'breadboard1', 'c18'] },
      { id: 'led1', type: 'led', props: { color: 'green' }, on: ['A', 'breadboard1', 'e24'] },
    ],
    wires: [
      ['breadboard1:a11', 'breadboard1:a18', GREEN],
      ['breadboard1:a23', 'breadboard1:tn.23', BLACK],
      ['breadboard1:a12', 'breadboard1:tn.13', BLACK],
    ],
  },
  {
    name: 'Button',
    description: 'Turn an LED on while a pushbutton is pressed (INPUT_PULLUP).',
    code: `// Button: the LED lights up while the button is pressed.
const int BUTTON_PIN = 2;
const int LED_PIN = 8;

void setup() {
  pinMode(BUTTON_PIN, INPUT_PULLUP); // pressed = LOW
  pinMode(LED_PIN, OUTPUT);
  Serial.begin(9600);
}

bool lastPressed = false;

void loop() {
  bool pressed = digitalRead(BUTTON_PIN) == LOW;
  digitalWrite(LED_PIN, pressed ? HIGH : LOW);
  if (pressed != lastPressed) {
    Serial.println(pressed ? "Pressed" : "Released");
    lastPressed = pressed;
  }
  delay(10);
}
`,
    parts: [
      { id: 'uno1', type: 'arduino-uno', x: 0, y: 0 },
      { id: 'btn1', type: 'pushbutton', props: { color: 'blue' }, pinAt: ['1.l', 310, 60] },
      ...ledOnPin('8', 'green', YELLOW).parts,
    ],
    wires: [
      ['uno1:2', 'btn1:1.l', GREEN, [[236.5, 60]]],
      ['btn1:2.r', 'uno1:GND.2', BLACK, [[395, 79], [395, 225], [169.5, 225]]],
      ...ledOnPin('8', 'green', YELLOW).wires,
    ],
  },
  {
    name: 'Fade (PWM)',
    description: 'Fade an LED in and out with analogWrite().',
    code: `// Fade: uses PWM on pin 9 to fade an LED.
const int LED_PIN = 9;
int brightness = 0;
int step = 5;

void setup() {
  pinMode(LED_PIN, OUTPUT);
}

void loop() {
  analogWrite(LED_PIN, brightness);
  brightness += step;
  if (brightness <= 0 || brightness >= 255) step = -step;
  delay(30);
}
`,
    parts: [
      { id: 'uno1', type: 'arduino-uno', x: 0, y: 0 },
      ...ledOnPin('9', 'blue', ORANGE).parts,
    ],
    wires: ledOnPin('9', 'blue', ORANGE).wires,
  },
  {
    name: 'Potentiometer + Serial',
    description: 'Read a knob with analogRead(), print it and dim an LED.',
    code: `// Turn the knob while the simulation runs and watch the Serial Monitor.
const int POT_PIN = A0;
const int LED_PIN = 10;

void setup() {
  Serial.begin(9600);
  pinMode(LED_PIN, OUTPUT);
}

void loop() {
  int value = analogRead(POT_PIN);         // 0..1023
  float volts = value * 5.0 / 1023.0;
  analogWrite(LED_PIN, value / 4);         // 0..255
  Serial.print("analogRead = ");
  Serial.print(value);
  Serial.print("  (");
  Serial.print(volts, 2);
  Serial.println(" V)");
  delay(200);
}
`,
    parts: [
      { id: 'uno1', type: 'arduino-uno', x: 0, y: 0 },
      { id: 'pot1', type: 'potentiometer', x: 200, y: 260, props: { resistance: 10000 } },
      ...ledOnPin('10', 'yellow', YELLOW).parts,
    ],
    wires: [
      ['pot1:GND', 'uno1:GND.2', BLACK],
      ['pot1:VCC', 'uno1:5V', RED],
      ['pot1:SIG', 'uno1:A0', GREEN],
      ...ledOnPin('10', 'yellow', YELLOW).wires,
    ],
  },
  {
    name: 'Servo knob',
    description: 'Control a servo with a potentiometer using the Servo library.',
    code: `#include <Servo.h>

Servo servo;

void setup() {
  servo.attach(9);
}

void loop() {
  int value = analogRead(A0);
  int angle = map(value, 0, 1023, 0, 180);
  servo.write(angle);
  delay(15);
}
`,
    parts: [
      { id: 'uno1', type: 'arduino-uno', x: 0, y: 0 },
      { id: 'servo1', type: 'servo', x: 360, y: -60 },
      { id: 'pot1', type: 'potentiometer', x: 200, y: 260 },
    ],
    wires: [
      ['servo1:GND', 'uno1:GND.1', BLACK],
      ['servo1:V+', 'uno1:5V', RED],
      ['servo1:PWM', 'uno1:9', ORANGE],
      ['pot1:GND', 'uno1:GND.2', BLACK],
      ['pot1:VCC', 'uno1:5V', RED],
      ['pot1:SIG', 'uno1:A0', GREEN],
    ],
  },
  {
    name: 'LCD Hello World',
    description: '16×2 character LCD with the LiquidCrystal library.',
    code: `#include <LiquidCrystal.h>

// RS, E, D4, D5, D6, D7
LiquidCrystal lcd(12, 11, 5, 4, 3, 2);

void setup() {
  lcd.begin(16, 2);
  lcd.print("Hello, world!");
}

void loop() {
  lcd.setCursor(0, 1);
  lcd.print("Uptime: ");
  lcd.print(millis() / 1000);
  lcd.print(" s");
  delay(100);
}
`,
    parts: [
      { id: 'uno1', type: 'arduino-uno', x: 0, y: 0 },
      { id: 'lcd1', type: 'lcd1602', x: 20, y: -250 },
    ],
    wires: [
      ['lcd1:VSS', 'uno1:GND.1', BLACK],
      ['lcd1:VDD', 'uno1:5V', RED],
      ['lcd1:V0', 'uno1:GND.1', BLACK],
      ['lcd1:RS', 'uno1:12', BLUE],
      ['lcd1:RW', 'uno1:GND.1', BLACK],
      ['lcd1:E', 'uno1:11', BLUE],
      ['lcd1:D4', 'uno1:5', GREEN],
      ['lcd1:D5', 'uno1:4', GREEN],
      ['lcd1:D6', 'uno1:3', GREEN],
      ['lcd1:D7', 'uno1:2', GREEN],
      ['lcd1:A', 'uno1:5V', RED],
      ['lcd1:K', 'uno1:GND.1', BLACK],
    ],
  },
  {
    name: 'Ultrasonic distance',
    description: 'Measure distance with an HC-SR04 and pulseIn().',
    code: `const int TRIG = 9;
const int ECHO = 10;

void setup() {
  Serial.begin(9600);
  pinMode(TRIG, OUTPUT);
  pinMode(ECHO, INPUT);
}

void loop() {
  digitalWrite(TRIG, LOW);
  delayMicroseconds(2);
  digitalWrite(TRIG, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG, LOW);
  unsigned long duration = pulseIn(ECHO, HIGH);
  float cm = duration / 58.0;
  Serial.print("Distance: ");
  Serial.print(cm);
  Serial.println(" cm");
  delay(500);
}
`,
    parts: [
      { id: 'uno1', type: 'arduino-uno', x: 0, y: 0 },
      { id: 'sonar1', type: 'hc-sr04', x: 60, y: -170, props: { distance: 120 } },
    ],
    wires: [
      ['sonar1:VCC', 'uno1:5V', RED],
      ['sonar1:GND', 'uno1:GND.1', BLACK],
      ['sonar1:TRIG', 'uno1:9', BLUE],
      ['sonar1:ECHO', 'uno1:10', GREEN],
    ],
  },
  {
    name: 'Melody',
    description: 'Play a tune on a piezo buzzer with tone().',
    code: `const int BUZZER = 8;
int notes[] = {262, 294, 330, 349, 392, 440, 494, 523};

void setup() {
  for (int i = 0; i < 8; i++) {
    tone(BUZZER, notes[i], 250);
    delay(300);
  }
}

void loop() {
  tone(BUZZER, 440, 100);
  delay(1000);
}
`,
    parts: [
      { id: 'uno1', type: 'arduino-uno', x: 0, y: 0 },
      { id: 'buzzer1', type: 'buzzer', x: 150, y: -140 },
    ],
    wires: [
      ['buzzer1:2', 'uno1:8', RED],
      ['buzzer1:1', 'uno1:GND.1', BLACK],
    ],
  },
  {
    name: 'Light sensor',
    description: 'Night light: LED turns on when the photoresistor reads dark.',
    code: `const int LDR = A0;
const int LED_PIN = 7;

void setup() {
  Serial.begin(9600);
  pinMode(LED_PIN, OUTPUT);
}

void loop() {
  int light = analogRead(LDR);   // higher = darker
  Serial.println(light);
  digitalWrite(LED_PIN, light > 600 ? HIGH : LOW);
  delay(250);
}
`,
    parts: [
      { id: 'uno1', type: 'arduino-uno', x: 0, y: 0 },
      { id: 'ldr1', type: 'photoresistor', x: 60, y: 250, props: { lux: 500 } },
      ...ledOnPin('7', 'white', YELLOW).parts,
    ],
    wires: [
      ['ldr1:VCC', 'uno1:5V', RED, [[260, 266], [260, 225], [160, 225]]],
      ['ldr1:GND', 'uno1:GND.2', BLACK, [[270, 276], [270, 215], [169.5, 215]]],
      ['ldr1:AO', 'uno1:A0', GREEN, [[280, 295.5], [280, 235], [208, 235]]],
      ...ledOnPin('7', 'white', YELLOW).wires,
    ],
  },
  {
    name: 'Transistor switch',
    description: 'An NPN transistor lets a small pin current switch a bigger LED current.',
    code: `// The Arduino pin only supplies ~4 mA of base current through R1;
// the transistor switches the LED current from the 5V supply.
const int BASE_PIN = 9;

void setup() {
  pinMode(BASE_PIN, OUTPUT);
}

void loop() {
  digitalWrite(BASE_PIN, HIGH);  // transistor on  -> LED on
  delay(1000);
  digitalWrite(BASE_PIN, LOW);   // transistor off -> LED off
  delay(1000);
}
`,
    parts: [
      { id: 'uno1', type: 'arduino-uno', x: 0, y: 0 },
      { id: 'q1', type: 'npn', props: { model: '2N2222' }, pinAt: ['B', 360, 60] },
      { id: 'r1', type: 'resistor', props: { value: 1000 }, pinAt: ['1', 290, -40] },
      { id: 'r2', type: 'resistor', rotate: 90, props: { value: 220 }, pinAt: ['2', 369.6, -40] },
      { id: 'led1', type: 'led', props: { color: 'green' }, pinAt: ['C', 369.6, -120] },
    ],
    wires: [
      ['uno1:9', 'r1:1', ORANGE, [[163, -40]]],
      ['r1:2', 'q1:B', ORANGE, [[360, -40]]],
      ['q1:E', 'uno1:GND.2', BLACK, [[350.4, 225], [169.5, 225]]],
      ['q1:C', 'r2:2', YELLOW],
      ['r2:1', 'led1:C', YELLOW, [[369.6, -110]]],
      ['led1:A', 'uno1:5V', RED, [[379.6, -150], [440, -150], [440, 235], [160, 235]]],
    ],
  },
  {
    name: 'Capacitor fade (no Arduino)',
    description: 'A 9 V battery charges a capacitor while the button is pressed; the LED fades as it discharges.',
    code: `// This circuit has no Arduino: it runs on the 9 V battery alone.
// Press and release the button, then watch the LED fade out as the
// 1000 µF capacitor discharges through the 1 kΩ resistor (τ = R·C ≈ 1 s).
// Hover over a pin while simulating to see its voltage.
void setup() {}
void loop() {}
`,
    parts: [
      { id: 'bat1', type: 'battery-9v', rotate: 90, pinAt: ['+', 60, -40] },
      { id: 'btn1', type: 'pushbutton', pinAt: ['1.l', 120, -40] },
      { id: 'r1', type: 'resistor', props: { value: 100 }, pinAt: ['1', 230, -21] },
      { id: 'c1', type: 'capacitor-electrolytic', props: { value: 1e-3, rating: 16 }, pinAt: ['+', 310, 60] },
      { id: 'r2', type: 'resistor', props: { value: 1000 }, pinAt: ['1', 340, -21] },
      { id: 'led1', type: 'led', props: { color: 'red' }, pinAt: ['A', 430, 20] },
    ],
    wires: [
      ['bat1:+', 'btn1:1.l', RED],
      ['btn1:2.r', 'r1:1', YELLOW],
      ['r1:2', 'c1:+', YELLOW, [[310, -21]]],
      ['r1:2', 'r2:1', YELLOW],
      ['r2:2', 'led1:A', YELLOW, [[430, -21]]],
      ['led1:C', 'bat1:-', BLACK, [[420, 120], [80, 120], [80, -30.4]]],
      ['c1:-', 'bat1:-', BLACK, [[300.4, 120], [80, 120], [80, -30.4]]],
    ],
  },
  {
    name: 'Relays & power supply',
    description: 'The Arduino switches 12 V LED loads with a relay module and a solid-state relay.',
    code: `// Pin 7 drives the relay module, pin 8 the solid-state relay.
// Both loads (LED + 1 kΩ) are powered by the 12 V bench supply,
// which is electrically separate from the Arduino.
const int RELAY_PIN = 7;
const int SSR_PIN = 8;

void setup() {
  pinMode(RELAY_PIN, OUTPUT);
  pinMode(SSR_PIN, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  digitalWrite(RELAY_PIN, HIGH);
  digitalWrite(SSR_PIN, LOW);
  Serial.println("Relay ON, SSR off");
  delay(1500);
  digitalWrite(RELAY_PIN, LOW);
  digitalWrite(SSR_PIN, HIGH);
  Serial.println("Relay off, SSR ON");
  delay(1500);
}
`,
    parts: [
      { id: 'uno1', type: 'arduino-uno', x: 0, y: 0 },
      { id: 'relay1', type: 'relay-module', pinAt: ['IN', 340, 130] },
      { id: 'ssr1', type: 'ssr', pinAt: ['IN+', 440, -60] },
      { id: 'psu1', type: 'power-supply', props: { voltage: 12, currentLimit: 0.5 }, pinAt: ['+', 700, 100] },
      { id: 'led1', type: 'led', rotate: 180, props: { color: 'red' }, pinAt: ['A', 470, 180] },
      { id: 'r1', type: 'resistor', props: { value: 1000 }, pinAt: ['1', 500, 180] },
      { id: 'r2', type: 'resistor', props: { value: 1000 }, pinAt: ['1', 530, -40] },
      { id: 'led2', type: 'led', rotate: 180, props: { color: 'blue' }, pinAt: ['A', 600, -40] },
    ],
    wires: [
      ['uno1:7', 'relay1:IN', GREEN, [[189, -20], [300, -20], [300, 130]]],
      ['uno1:5V', 'relay1:VCC', RED, [[160, 225], [310, 225], [310, 110.8]]],
      ['uno1:GND.2', 'relay1:GND', BLACK, [[169.5, 215], [320, 215], [320, 120.4]]],
      ['uno1:8', 'ssr1:IN+', ORANGE, [[173, -90], [440, -90]]],
      ['ssr1:IN-', 'uno1:GND.1', BLACK, [[459.2, -100], [115.5, -100]]],
      ['psu1:+', 'relay1:COM', RED, [[700, 118], [455, 118], [455, 120.4]]],
      ['relay1:NO', 'led1:A', YELLOW, [[470, 130]]],
      ['led1:C', 'r1:1', YELLOW],
      ['r1:2', 'psu1:-', BLACK, [[728.8, 180]]],
      ['psu1:+', 'ssr1:L1', RED, [[700, 118], [800, 118], [800, -110], [478.4, -110]]],
      ['ssr1:L2', 'r2:1', YELLOW, [[497.6, -75], [520, -75], [520, -40]]],
      ['r2:2', 'led2:A', YELLOW],
      ['led2:C', 'psu1:-', BLACK, [[620, -40], [620, 0], [780, 0], [780, 140], [728.8, 140]]],
    ],
  },
];

/** x of a half-size breadboard column at `bx`, and y of its rows at `by`. */
const col = (bx: number, n: number) => bx + 14.4 + (n - 1) * 9.6;

EXAMPLES.push(
  {
    name: 'DC motor (TA6586)',
    description: 'A TA6586 motor driver runs a DC motor forwards (speeding up with PWM), brakes, then reverses.',
    code: `// The TA6586 is an H-bridge: two inputs choose the motor's direction.
//   FI HIGH, BI LOW  -> forward      FI LOW,  BI HIGH -> backward
//   both HIGH        -> brake        both LOW         -> coast (free-wheel)
// PWM (analogWrite) on the active input sets the speed.
// The motor has its own 6 V supply; only the grounds are shared.
const int FI_PIN = 5;  // forward input  (PWM)
const int BI_PIN = 6;  // backward input (PWM)

void setup() {
  pinMode(FI_PIN, OUTPUT);
  pinMode(BI_PIN, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  Serial.println("Forward, speeding up");
  digitalWrite(BI_PIN, LOW);
  for (int speed = 0; speed <= 255; speed += 5) {
    analogWrite(FI_PIN, speed);
    delay(40);
  }
  delay(1000);

  Serial.println("Brake");
  digitalWrite(FI_PIN, HIGH);
  digitalWrite(BI_PIN, HIGH);
  delay(1000);

  Serial.println("Backward, half speed");
  digitalWrite(FI_PIN, LOW);
  analogWrite(BI_PIN, 128);
  delay(2500);

  Serial.println("Coast");
  digitalWrite(BI_PIN, LOW);
  delay(2000);
}
`,
    parts: [
      { id: 'uno1', type: 'arduino-uno', x: 0, y: 0 },
      { id: 'ic1', type: 'ta6586', x: 300, y: 60 },
      { id: 'motor1', type: 'dc-motor', props: { attachment: 'fan' }, x: 400, y: -60 },
      { id: 'psu1', type: 'power-supply', props: { voltage: 6, currentLimit: 1 }, x: 480, y: 120 },
    ],
    wires: [
      ['uno1:6', 'ic1:BI', ORANGE, [[198.5, -30], [280, -30], [280, 125], [309.6, 125]]],
      ['uno1:5', 'ic1:FI', YELLOW, [[208, -20], [270, -20], [270, 135], [319.2, 135]]],
      ['ic1:FO', 'motor1:+', BLUE, [[338.4, 60], [449.6, 60]]],
      ['ic1:BO.2', 'motor1:-', GREEN, [[309.6, 52], [430.4, 52]]],
      ['psu1:+', 'ic1:VCC', RED, [[530.4, 160], [338.4, 160]]],
      ['psu1:-', 'ic1:GND', BLACK, [[559.2, 215], [328.8, 215]]],
      ['uno1:GND.2', 'ic1:GND', BLACK, [[169.5, 215], [328.8, 215]]],
    ],
  },
  {
    name: 'Stepper motor (A4988)',
    description: 'An A4988 driver turns a stepper motor one revolution each way: one pulse on STEP = one step.',
    code: `// A4988 stepper driver: every pulse on STEP moves the motor one step
// (1.8 degrees, 200 steps per turn); DIR sets the direction.
// The motor runs from the 12 V supply on VMOT, the driver's logic from 5 V.
// RESET is wired to SLEEP to keep the driver awake.
const int STEP_PIN = 3;
const int DIR_PIN = 4;
const int STEPS_PER_TURN = 200;

void setup() {
  pinMode(STEP_PIN, OUTPUT);
  pinMode(DIR_PIN, OUTPUT);
  Serial.begin(9600);
}

void turn(bool clockwise, int stepDelayUs) {
  digitalWrite(DIR_PIN, clockwise ? HIGH : LOW);
  for (int i = 0; i < STEPS_PER_TURN; i++) {
    digitalWrite(STEP_PIN, HIGH);
    delayMicroseconds(10);
    digitalWrite(STEP_PIN, LOW);
    delayMicroseconds(stepDelayUs);
  }
}

void loop() {
  Serial.println("One turn clockwise");
  turn(true, 10000);
  delay(1000);
  Serial.println("One turn back, faster");
  turn(false, 4000);
  delay(1000);
}
`,
    parts: [
      { id: 'uno1', type: 'arduino-uno', x: 0, y: 0 },
      { id: 'driver1', type: 'a4988', x: 300, y: 100 },
      { id: 'stepper1', type: 'stepper-motor', x: 430, y: -4 },
      { id: 'psu1', type: 'power-supply', props: { voltage: 12, currentLimit: 2 }, pinAt: ['-', 179, 330] },
    ],
    wires: [
      ['uno1:3', 'driver1:STEP', ORANGE, [[227, -10], [367.2, -10]]],
      ['uno1:4', 'driver1:DIR', YELLOW, [[217.5, -20], [376.8, -20]]],
      ['driver1:RESET', 'driver1:SLEEP', GREEN, [[348, 96], [357.6, 96]]],
      ['uno1:GND.1', 'driver1:GND.2', BLACK, [[115.5, -40], [400, -40], [400, 165], [376.8, 165]]],
      ['uno1:5V', 'driver1:VDD', RED, [[160, 215], [-20, 215], [-20, -50], [410, -50], [410, 175], [367.2, 175]]],
      ['driver1:1B', 'stepper1:A-', BLUE, [[357.6, 185], [496.8, 185]]],
      ['driver1:1A', 'stepper1:A+', BLUE, [[348, 192], [506.4, 192]]],
      ['driver1:2A', 'stepper1:B+', GREEN, [[338.4, 199], [516, 199]]],
      ['driver1:2B', 'stepper1:B-', GREEN, [[328.8, 206], [525.6, 206]]],
      ['driver1:VMOT', 'psu1:+', RED, [[309.6, 345], [150.2, 345]]],
      ['psu1:-', 'uno1:GND.3', BLACK],
    ],
  },
  {
    name: 'Shift register (74HC595)',
    description: 'A 74HC595 drives 8 LEDs from 3 Arduino pins, counting up in binary.',
    code: `// The 74HC595 turns serial data into 8 parallel outputs.
// shiftOut() sends 8 bits on DS (data) while pulsing SH_CP (clock);
// a pulse on ST_CP (latch) then copies them to the outputs Q0-Q7 at once.
// OE (output enable) is active LOW; MR (reset) is tied to 5V.
const int DATA_PIN = 7;   // DS
const int OE_PIN = 8;     // OE
const int LATCH_PIN = 9;  // ST_CP
const int CLOCK_PIN = 10; // SH_CP

void setup() {
  pinMode(DATA_PIN, OUTPUT);
  pinMode(OE_PIN, OUTPUT);
  pinMode(LATCH_PIN, OUTPUT);
  pinMode(CLOCK_PIN, OUTPUT);
  digitalWrite(OE_PIN, LOW);  // outputs on
}

void loop() {
  // Count 0..255: the rightmost LED is bit 0 (Q0)
  for (int value = 0; value < 256; value++) {
    digitalWrite(LATCH_PIN, LOW);
    shiftOut(DATA_PIN, CLOCK_PIN, MSBFIRST, value);
    digitalWrite(LATCH_PIN, HIGH);
    delay(200);
  }
}
`,
    parts: [
      { id: 'uno1', type: 'arduino-uno', x: 0, y: 0 },
      { id: 'breadboard1', type: 'breadboard-half', x: 300, y: -60 },
      { id: 'ic1', type: '74hc595', on: ['VCC', 'breadboard1', 'e2'] },
      ...[7, 6, 5, 4, 3, 2, 1, 0].flatMap((bit, i) => [
        { id: `led${bit}`, type: 'led', props: { color: ['red', 'yellow', 'green', 'blue'][bit % 4] }, on: ['C', 'breadboard1', `f${13 + 2 * i}`] as [string, string, string] },
        { id: `r${bit}`, type: 'resistor', rotate: 90 as Rotation, props: { value: 220 }, on: ['1', 'breadboard1', `g${13 + 2 * i}`] as [string, string, string] },
      ]),
    ],
    wires: [
      ['uno1:10', 'breadboard1:b7', GREEN, [[153.5, -90], [col(300, 7), -90]]],
      ['uno1:9', 'breadboard1:b6', BLUE, [[163, -80], [col(300, 6), -80]]],
      ['uno1:8', 'breadboard1:b5', ORANGE, [[173, -70], [col(300, 5), -70]]],
      ['uno1:7', 'breadboard1:b4', YELLOW, [[189, -60], [col(300, 4), -60]]],
      ['breadboard1:a2', 'breadboard1:tp.2', RED],
      ['breadboard1:a8', 'breadboard1:tp.8', RED],
      ['breadboard1:j9', 'breadboard1:bn.9', BLACK],
      ['uno1:5V', 'breadboard1:tp.1', RED, [[160, 215], [295, 215], [295, -36]]],
      ['uno1:GND.2', 'breadboard1:bn.1', BLACK, [[169.5, 205], [305, 205], [305, 117.6]]],
      ...[8, 7, 6, 5, 4, 3, 2].map(
        (c, i) =>
          [`breadboard1:j${c}`, `breadboard1:j${14 + 2 * i}`, YELLOW, [[col(300, c), 140 + 6 * i], [col(300, 14 + 2 * i), 140 + 6 * i]]] as [string, string, string, [number, number][]],
      ),
      ['breadboard1:c3', 'breadboard1:i28', YELLOW, [[590, 2.4], [590, 79.2]]],
    ],
  },
  {
    name: '555 blinker (no Arduino)',
    description: 'The classic 555 astable circuit flashes an LED about 1.5 times a second, no code needed.',
    code: `// This circuit has no Arduino: the 555 timer does the blinking.
// The capacitor charges through R1 + R2 until it reaches 2/3 of the
// supply (THR), then discharges through R2 into DIS until it falls to 1/3
// (TRIG), over and over. Frequency = 1.44 / ((R1 + 2*R2) * C) ≈ 1.5 Hz.
// Change R2 or C in the inspector to blink faster or slower.
void setup() {}
void loop() {}
`,
    parts: [
      { id: 'bat1', type: 'battery-9v', x: 0, y: 60 },
      { id: 'breadboard1', type: 'breadboard-half', x: 100, y: 0 },
      { id: 'ic1', type: 'ne555', on: ['VCC', 'breadboard1', 'e10'] },
      { id: 'r1', type: 'resistor', props: { value: 1000 }, on: ['1', 'breadboard1', 'b5'] },
      { id: 'r2', type: 'resistor', props: { value: 47000 }, on: ['1', 'breadboard1', 'c11'] },
      { id: 'c1', type: 'capacitor-electrolytic', rotate: 180, props: { value: 1e-5, rating: 16 }, on: ['+', 'breadboard1', 'j17'] },
      { id: 'r3', type: 'resistor', props: { value: 470 }, on: ['1', 'breadboard1', 'h6'] },
      { id: 'led1', type: 'led', props: { color: 'red' }, on: ['C', 'breadboard1', 'g5'] },
    ],
    wires: [
      ['bat1:+', 'breadboard1:tp.1', RED, [[18.4, 24]]],
      ['bat1:-', 'breadboard1:bn.1', BLACK, [[37.6, 40], [90, 40], [90, 177.6]]],
      ['breadboard1:tp.29', 'breadboard1:bp.29', RED, [[395, 24], [395, 168]]],
      ['breadboard1:tn.29', 'breadboard1:bn.29', BLACK, [[402, 14.4], [402, 177.6]]],
      ['breadboard1:a5', 'breadboard1:tp.5', RED],
      ['breadboard1:a10', 'breadboard1:tp.10', RED],
      ['breadboard1:d12', 'breadboard1:d17', BLUE],
      ['breadboard1:e17', 'breadboard1:f17', BLUE],
      ['breadboard1:g11', 'breadboard1:g17', BLUE],
      ['breadboard1:i18', 'breadboard1:bn.20', BLACK, [[col(100, 20), 139.2]]],
      ['breadboard1:j10', 'breadboard1:bn.10', BLACK],
      ['breadboard1:j13', 'breadboard1:bp.13', RED],
      ['breadboard1:j5', 'breadboard1:bn.5', BLACK],
    ],
  },
  {
    name: 'RGB LED strip (WS2812)',
    description: 'A rainbow scrolls along a strip of 16 addressable RGB LEDs (Adafruit NeoPixel library).',
    code: `// WS2812 ("NeoPixel") LEDs are daisy-chained: one data pin controls them all.
// Each LED can draw up to 60 mA at full white, so long strips need their
// own 5 V supply; here the brightness is turned down to stay within USB power.
#include <Adafruit_NeoPixel.h>

const int DATA_PIN = 6;
const int NUM_LEDS = 16;  // match the "LEDs" setting of the strip

Adafruit_NeoPixel strip(NUM_LEDS, DATA_PIN, NEO_GRB + NEO_KHZ800);

void setup() {
  strip.begin();
  strip.setBrightness(60);  // 0..255
}

void loop() {
  // Shift the rainbow's starting hue a little each frame
  for (long hue = 0; hue < 65536; hue += 2048) {
    strip.rainbow(hue);
    strip.show();
    delay(30);
  }
}
`,
    parts: [
      { id: 'uno1', type: 'arduino-uno', x: 0, y: 0 },
      { id: 'strip1', type: 'ws2812-strip', props: { count: 16 }, x: 320, y: -80 },
    ],
    wires: [
      ['uno1:6', 'strip1:DIN', GREEN, [[198.5, -60.8]]],
      ['uno1:GND.1', 'strip1:GND', BLACK, [[115.5, -70.4]]],
      ['uno1:5V', 'strip1:5V', RED, [[160, 215], [300, 215], [300, -51.2]]],
    ],
  },
  {
    name: 'Matrix keypad',
    description: 'Read a 4×4 keypad with the Keypad library; type 1234 then # to unlock.',
    code: `// A matrix keypad connects a row wire to a column wire when a key is pressed.
// The Keypad library scans the rows and columns to find which key it is.
// Click the keys while the simulation runs. * clears, # checks the code.
#include <Keypad.h>

const byte ROWS = 4;
const byte COLS = 4;
char keys[ROWS][COLS] = {
  {'1', '2', '3', 'A'},
  {'4', '5', '6', 'B'},
  {'7', '8', '9', 'C'},
  {'*', '0', '#', 'D'},
};
byte rowPins[ROWS] = {9, 8, 7, 6};  // R1..R4
byte colPins[COLS] = {5, 4, 3, 2};  // C1..C4
Keypad keypad = Keypad(makeKeymap(keys), rowPins, colPins, ROWS, COLS);

const String SECRET = "1234";
String entered = "";

void setup() {
  pinMode(LED_BUILTIN, OUTPUT);
  Serial.begin(9600);
  Serial.println("Type the code, then press #");
}

void loop() {
  char key = keypad.getKey();
  if (!key) return;
  Serial.print("Key: ");
  Serial.println(key);
  if (key == '*') {
    entered = "";
    digitalWrite(LED_BUILTIN, LOW);
    Serial.println("Cleared");
  } else if (key == '#') {
    if (entered == SECRET) {
      Serial.println("Unlocked!");
      digitalWrite(LED_BUILTIN, HIGH);
    } else {
      Serial.println("Wrong code");
    }
    entered = "";
  } else {
    entered += key;
  }
}
`,
    parts: [
      { id: 'uno1', type: 'arduino-uno', x: 0, y: 0 },
      { id: 'keypad1', type: 'membrane-keypad', x: 300, y: -400 },
    ],
    wires: (
      [
        ['9', 'R1'],
        ['8', 'R2'],
        ['7', 'R3'],
        ['6', 'R4'],
        ['5', 'C1'],
        ['4', 'C2'],
        ['3', 'C3'],
        ['2', 'C4'],
      ] as const
    ).map(([pin, key], i) => {
      const x = { '9': 163, '8': 173, '7': 189, '6': 198.5, '5': 208, '4': 217.5, '3': 227, '2': 236.5 }[pin];
      const kx = [400, 410, 419.5, 429, 438.5, 448, 457.75, 467.5][i];
      const y = -55 + 5 * i;
      return [`uno1:${pin}`, `keypad1:${key}`, i < 4 ? ORANGE : BLUE, [[x, y], [kx, y]]] as [string, string, string, [number, number][]];
    }),
  },
  {
    name: 'IR remote',
    description: 'Decode the buttons of an infrared remote with the IRremote library.',
    code: `// The IR receiver turns the remote's 38 kHz light pulses into a digital
// signal; the IRremote library decodes it (NEC protocol).
// Click the remote's buttons while the simulation runs.
// POWER toggles the built-in LED; holding a button sends repeat codes.
#include <IRremote.hpp>

const int IR_PIN = 2;
bool ledOn = false;

void setup() {
  pinMode(LED_BUILTIN, OUTPUT);
  Serial.begin(9600);
  IrReceiver.begin(IR_PIN);
  Serial.println("Press a button on the remote");
}

const char *buttonName(uint8_t command) {
  switch (command) {
    case 0xA2: return "POWER";
    case 0xE2: return "MENU";
    case 0x22: return "TEST";
    case 0x02: return "PLUS";
    case 0xC2: return "BACK";
    case 0xE0: return "PREV";
    case 0xA8: return "PLAY";
    case 0x90: return "NEXT";
    case 0x98: return "MINUS";
    case 0xB0: return "C";
    case 0x68: return "0";
    case 0x30: return "1";
    case 0x18: return "2";
    case 0x7A: return "3";
    case 0x10: return "4";
    case 0x38: return "5";
    case 0x5A: return "6";
    case 0x42: return "7";
    case 0x4A: return "8";
    case 0x52: return "9";
    default: return "?";
  }
}

void loop() {
  if (!IrReceiver.decode()) return;
  uint8_t command = IrReceiver.decodedIRData.command;
  if (IrReceiver.decodedIRData.flags & IRDATA_FLAGS_IS_REPEAT) {
    Serial.println("  (repeat)");
  } else {
    Serial.print("Button: ");
    Serial.print(buttonName(command));
    Serial.print("  code 0x");
    Serial.println(command, HEX);
    if (command == 0xA2) {
      ledOn = !ledOn;
      digitalWrite(LED_BUILTIN, ledOn);
    }
  }
  IrReceiver.resume();
}
`,
    parts: [
      { id: 'uno1', type: 'arduino-uno', x: 0, y: 0 },
      { id: 'ir1', type: 'ir-receiver', x: 330, y: 100 },
      { id: 'remote1', type: 'ir-remote', x: 450, y: -140 },
    ],
    wires: [
      ['uno1:5V', 'ir1:VCC', RED, [[160, 215], [360.6, 215]]],
      ['uno1:GND.2', 'ir1:GND', BLACK, [[169.5, 205], [351, 205]]],
      ['uno1:2', 'ir1:DAT', GREEN, [[236.5, -10], [390, -10], [390, 225], [370.2, 225]]],
    ],
  },
  {
    name: 'RFID reader (RC522)',
    description: 'Read the UID of an RFID card or key fob with the MFRC522 library; pick the tag in the inspector.',
    code: `// The RC522 talks to the Arduino over SPI (pins 13, 12, 11 + SDA on 10).
// Select the reader and choose a tag under "Tag on reader" in the inspector
// while the simulation runs: the white card is allowed, the fob is not.
#include <SPI.h>
#include <MFRC522.h>

const int SS_PIN = 10;
const int RST_PIN = 9;
MFRC522 rfid(SS_PIN, RST_PIN);

const byte ALLOWED[4] = {0xA3, 0x5F, 0x12, 0x9C};  // the white card

void setup() {
  Serial.begin(9600);
  SPI.begin();
  rfid.PCD_Init();
  Serial.println("Hold a tag over the reader...");
}

void loop() {
  if (!rfid.PICC_IsNewCardPresent() || !rfid.PICC_ReadCardSerial()) return;

  Serial.print("Tag UID:");
  bool allowed = rfid.uid.size == 4;
  for (byte i = 0; i < rfid.uid.size; i++) {
    Serial.print(rfid.uid.uidByte[i] < 0x10 ? " 0" : " ");
    Serial.print(rfid.uid.uidByte[i], HEX);
    if (i < 4 && rfid.uid.uidByte[i] != ALLOWED[i]) allowed = false;
  }
  Serial.println();
  Serial.println(allowed ? "Access granted" : "Access denied");

  rfid.PICC_HaltA();  // wait for the next tag
}
`,
    parts: [
      { id: 'uno1', type: 'arduino-uno', x: 0, y: 0 },
      { id: 'rfid1', type: 'rfid-rc522', props: { tag: 'none' }, x: 330, y: -150 },
    ],
    wires: [
      ['uno1:GND.1', 'rfid1:GND', BLACK, [[115.5, -33], [387.6, -33]]],
      ['uno1:13', 'rfid1:SCK', GREEN, [[125, -28], [349.2, -28]]],
      ['uno1:12', 'rfid1:MISO', BLUE, [[134.5, -23], [368.4, -23]]],
      ['uno1:11', 'rfid1:MOSI', ORANGE, [[144, -18], [358.8, -18]]],
      ['uno1:10', 'rfid1:SDA', YELLOW, [[153.5, -13], [339.6, -13]]],
      ['uno1:9', 'rfid1:RST', '#8e24aa', [[163, -8], [397.2, -8]]],
      ['uno1:3.3V', 'rfid1:3.3V', RED, [[150, 225], [420, 225], [420, -37]]],
    ],
  },
  {
    name: 'OLED display',
    description: 'Draw text and a bouncing ball on a 128×64 SSD1306 OLED with the Adafruit SSD1306 library (I²C).',
    code: `// An SSD1306 OLED has 128x64 pixels. The Adafruit GFX library draws text,
// lines and shapes into a buffer in the Arduino's RAM, then display() sends
// the whole buffer to the screen over I2C (SDA = A4, SCL = A5).
#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>

Adafruit_SSD1306 display(128, 64, &Wire, -1);  // -1: the module has no reset pin

int x = 20, y = 44;   // ball position
int dx = 3, dy = 2;   // ball speed

void setup() {
  Serial.begin(9600);
  Wire.begin();
  Wire.beginTransmission(0x3C);  // does anything answer at address 0x3C?
  if (Wire.endTransmission() != 0) {
    Serial.println("No display at 0x3C - check the wiring and the address");
  }
  if (!display.begin(SSD1306_SWITCHCAPVCC, 0x3C)) {
    Serial.println("SSD1306 allocation failed");  // not enough RAM for its buffer
    for (;;);
  }
  Serial.println("Display ready");
}

void loop() {
  display.clearDisplay();
  display.setTextColor(SSD1306_WHITE);

  display.setTextSize(2);        // 16 pixels tall: fills the yellow band
  display.setCursor(4, 0);
  display.print("Hello!");

  display.setTextSize(1);
  display.setCursor(4, 19);
  display.print("Uptime: ");
  display.print(millis() / 1000);
  display.print(" s");

  display.drawRect(0, 30, 128, 34, SSD1306_WHITE);
  display.fillCircle(x, y, 4, SSD1306_WHITE);
  display.display();

  x += dx;
  y += dy;
  if (x <= 6 || x >= 121) dx = -dx;
  if (y <= 36 || y >= 57) dy = -dy;
}
`,
    parts: [
      { id: 'uno1', type: 'arduino-uno', x: 0, y: 0 },
      { id: 'oled1', type: 'oled-ssd1306', x: 10.2, y: -170, props: { color: 'yellow-blue', address: '0x3C' } },
    ],
    wires: [
      // Up and around the module, so no wire crosses the screen
      ['oled1:SCL', 'uno1:A5.2', YELLOW, [[87, -192], [183, -192], [183, -25], [87, -25]]],
      ['oled1:SDA', 'uno1:A4.2', BLUE, [[96.6, -185], [175, -185], [175, -15], [97, -15]]],
      ['oled1:VCC', 'uno1:5V', RED, [[77.4, -188], [-20, -188], [-20, 225], [160, 225]]],
      ['oled1:GND', 'uno1:GND.2', BLACK, [[67.8, -181], [-10, -181], [-10, 215], [169.5, 215]]],
    ],
  },
  {
    name: 'Buck & boost converters (no Arduino)',
    description: 'A 9 V battery feeds a buck converter (down to 5 V) and a boost converter (up to 12 V); meters show the voltages and currents.',
    code: `// This circuit has no Arduino: it shows two DC-DC converters.
// The buck converter steps 9 V down to 5 V for a 100 Ω load, and the boost
// converter steps it up to 12 V for an LED with a 470 Ω resistor.
// The meter windows show each part's voltage and current: compare the power
// going in with the power coming out (the converters are ~90% efficient).
// Change a converter's output voltage in the inspector while simulating.
// Select any part and press M (or click Meter) to show or hide its meter.
void setup() {}
void loop() {}
`,
    parts: [
      { id: 'bat1', type: 'battery-9v', x: -120, y: 60, meter: true },
      { id: 'buck1', type: 'buck-converter', x: 60, y: -40, props: { voltage: 5 }, meter: true, meterOffset: [-160, -64] },
      { id: 'boost1', type: 'boost-converter', x: 60, y: 140, props: { voltage: 12 }, meter: true, meterOffset: [-131, -64] },
      { id: 'r1', type: 'resistor', rotate: 90 as Rotation, props: { value: 100 }, pinAt: ['1', 300, -20.8], meter: true },
      { id: 'r2', type: 'resistor', props: { value: 470 }, pinAt: ['1', 260, 159.2] },
      { id: 'led1', type: 'led', rotate: 180 as Rotation, props: { color: 'red' }, pinAt: ['A', 340, 159.2], meter: true },
    ],
    wires: [
      ['bat1:+', 'buck1:IN+', RED, [[-101.6, -20.8]]],
      ['bat1:-', 'buck1:IN-', BLACK, [[-82.4, 17.6]]],
      ['buck1:IN+', 'boost1:IN+', RED, [[40, -20.8], [40, 159.2]]],
      ['buck1:IN-', 'boost1:IN-', BLACK, [[50, 17.6], [50, 197.6]]],
      ['buck1:OUT+', 'r1:1', ORANGE],
      ['r1:2', 'buck1:OUT-', BLACK, [[300, 50], [214, 50], [214, 17.6]]],
      ['boost1:OUT+', 'r2:1', ORANGE],
      ['r2:2', 'led1:A', ORANGE],
      ['led1:C', 'boost1:OUT-', BLACK, [[350, 140], [385, 140], [385, 215], [185, 215], [185, 197.6]]],
    ],
  },
  {
    name: 'Oscilloscope & voltmeter',
    description: 'Watch a PWM signal and a tone on the oscilloscope while the voltmeter reads the PWM average.',
    code: `// Pin 9 fades the LED with PWM: a 490 Hz square wave whose duty cycle
// (the fraction of time it is HIGH) sets the brightness. Pin 8 plays a
// 1 kHz tone.
//   - The oscilloscope shows pin 9 on CH1 (yellow) and pin 8 on CH2 (cyan),
//     with each signal's frequency, peak-to-peak and average voltage.
//   - The voltmeter (DC) reads pin 9's average: duty cycle x 5 V.
// Select the oscilloscope to change its time/div, volts/div and trigger.
const int PWM_PIN = 9;
const int TONE_PIN = 8;

void setup() {
  tone(TONE_PIN, 1000);
}

void loop() {
  for (int duty = 0; duty <= 255; duty += 5) {
    analogWrite(PWM_PIN, duty);
    delay(80);
  }
  for (int duty = 255; duty >= 0; duty -= 5) {
    analogWrite(PWM_PIN, duty);
    delay(80);
  }
}
`,
    parts: [
      { id: 'uno1', type: 'arduino-uno', x: 0, y: 0 },
      ...ledOnPin('9', 'red', ORANGE).parts,
      { id: 'scope1', type: 'oscilloscope', x: 250, y: -260 },
      { id: 'meter1', type: 'voltmeter', x: -60, y: -300 },
    ],
    wires: [
      ...ledOnPin('9', 'red', ORANGE).wires,
      ['uno1:9', 'scope1:CH1', YELLOW, [[163, -18], [470.8, -18]]],
      ['uno1:8', 'scope1:CH2', '#00acc1', [[173, -8], [494.8, -8]]],
      ['scope1:GND', 'uno1:GND.2', BLACK, [[518.8, 225], [169.5, 225]]],
      ['meter1:V', 'uno1:9', RED, [[16.8, -28], [163, -28]]],
      ['meter1:COM', 'uno1:GND.1', BLACK, [[-21.6, -10], [115.5, -10]]],
    ],
  },
);

// ------------------------------------------------------------------ layout helpers for the examples below

type XY = [number, number];
type Wire = [string, string, string?, XY[]?];
const PURPLE = '#6a1b9a';

const P = 9.6;
const BB_ROW: Record<string, number> = { tn: 1, tp: 2, a: 4, b: 5, c: 6, d: 7, e: 8, f: 11, g: 12, h: 13, i: 14, j: 15, bp: 17, bn: 18 };
/** World position of a breadboard hole ("j12", "bn.3") on a breadboard at (bx, by). */
function hole(bx: number, by: number, name: string): XY {
  const m = /^(tn|tp|bp|bn)\.(\d+)$/.exec(name) ?? /^([a-j])(\d+)$/.exec(name)!;
  return [bx + P * (Number(m[2]) + 0.5), by + P * (0.5 + BB_ROW[m[1]])];
}
/** Arduino Uno header pins, relative to the board's corner. */
const UNO_PIN: Record<string, XY> = {
  'GND.1': [115.5, 9], '13': [125, 9], '12': [134.5, 9], '11': [144, 9], '10': [153.5, 9], '9': [163, 9], '8': [173, 9],
  '7': [189, 9], '6': [198.5, 9], '5': [208, 9], '4': [217.5, 9], '3': [227, 9], '2': [236.5, 9],
  '5V': [160, 191.5], 'GND.2': [169.5, 191.5], 'GND.3': [179, 191.5], A0: [208, 191.5], A1: [217.5, 191.5], A2: [227, 191.5],
};
const unoPin = (ux: number, uy: number, pin: string): XY => [ux + UNO_PIN[pin][0], uy + UNO_PIN[pin][1]];
/** Bend points for a wire that leaves `a` straight up or down to height `y`, then runs across to `b`. */
const lane = (a: XY, b: XY, y: number): XY[] => [[a[0], y], [b[0], y]];
/**
 * Resistors standing across a breadboard's middle gap, one in each of `cols`.
 * They alternate between rows b–f and e–i so that neighbouring bodies don't touch.
 */
function gapResistors(prefix: string, board: string, cols: number[], ohms: number): ExamplePart[] {
  return cols.map((c, i) => ({
    id: `${prefix}${i + 1}`,
    type: 'resistor',
    rotate: 90 as Rotation,
    props: { value: ohms },
    on: ['1', board, `${i % 2 ? 'e' : 'b'}${c}`] as [string, string, string],
  }));
}

EXAMPLES.push(
  {
    name: 'Joystick servo control',
    description: 'Drag the joystick and two servos follow it in real time; press SEL to hold them where they are.',
    code: `// Joystick servo control: two servos follow the joystick as you move it.
// Each axis of the joystick is a potentiometer: about 512 in the middle,
// 0 at one end and 1023 at the other. map() turns that into 0..180 degrees.
// (In the simulator: start it, then drag the joystick's stick.)
// Press SEL to hold the servos still (the L LED lights); press again to let go.
#include <Servo.h>

const int SERVO_X_PIN = 9;    // follows left/right (HORZ)
const int SERVO_Y_PIN = 10;   // follows up/down (VERT)
const int SEL_PIN = 2;        // joystick button, LOW while pressed
const int HOLD_LED = 13;      // the built-in L LED

Servo servoX, servoY;
bool holding = false;

void setup() {
  servoX.attach(SERVO_X_PIN);
  servoY.attach(SERVO_Y_PIN);
  pinMode(SEL_PIN, INPUT_PULLUP);
  pinMode(HOLD_LED, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  // Toggle hold on each press of SEL (not while it is held down)
  static bool wasPressed = false;
  bool pressed = digitalRead(SEL_PIN) == LOW;
  if (pressed && !wasPressed) {
    holding = !holding;
    digitalWrite(HOLD_LED, holding);
  }
  wasPressed = pressed;

  int horz = analogRead(A1);   // high = stick to the left
  int vert = analogRead(A0);   // high = stick up
  if (!holding) {
    servoX.write(map(horz, 0, 1023, 0, 180));
    servoY.write(map(vert, 0, 1023, 0, 180));
  }

  static unsigned long lastPrint = 0;
  if (millis() - lastPrint > 250) {
    lastPrint = millis();
    Serial.print("HORZ ");
    Serial.print(horz);
    Serial.print("  VERT ");
    Serial.print(vert);
    Serial.println(holding ? "  (holding)" : "");
  }
  delay(15);
}
`,
    parts: [
      { id: 'uno1', type: 'arduino-uno', x: 0, y: 0 },
      { id: 'servo1', type: 'servo', x: 360, y: -200 },
      { id: 'servo2', type: 'servo', x: 360, y: -50, props: { horn: 'double' } },
      { id: 'joystick1', type: 'analog-joystick', x: 330, y: 150 },
    ],
    wires: [
      ['servo1:GND', 'uno1:GND.1', BLACK, [[115.5, -150]]],
      ['servo1:V+', 'uno1:5V', RED, [[330, -140.5], [330, 300], [160, 300]]],
      ['servo1:PWM', 'uno1:9', ORANGE, [[163, -131]]],
      ['servo2:GND', 'uno1:GND.1', BLACK, [[340, 0], [340, -150], [115.5, -150]]],
      ['servo2:V+', 'uno1:5V', RED, [[330, 9.5], [330, 300], [160, 300]]],
      ['servo2:PWM', 'uno1:10', ORANGE, [[350, 19], [350, -10], [153.5, -10]]],
      ['joystick1:VCC', 'uno1:5V', RED, [[363, 300], [160, 300]]],
      ['joystick1:GND', 'uno1:GND.3', BLACK, [[401.4, 290], [179, 290]]],
      ['joystick1:VERT', 'uno1:A0', GREEN, [[372.6, 280], [208, 280]]],
      ['joystick1:HORZ', 'uno1:A1', BLUE, [[382.2, 270], [217.5, 270]]],
      ['joystick1:SEL', 'uno1:2', PURPLE, [[391.8, 140], [300, 140], [300, -30], [236.5, -30]]],
    ],
  },
  (() => {
    // Full breadboard at (0, 0) with the Uno below it, digital header facing the board.
    const h = (n: string) => hole(0, 0, n);
    const ux = -52.7, uy = 215;
    const u = (pin: string) => unoPin(ux, uy, pin);
    const pots = [27, 37, 47]; // GND column of each knob: red, green, blue
    const analog = ['A2', 'A1', 'A0'];
    return {
      name: 'RGB color mixer',
      description: 'Three knobs set the red, green and blue brightness of an RGB LED.',
      code: `// RGB color mixer: each knob sets one color's brightness, 0..255.
// An RGB LED is three LEDs (red, green, blue) in one case sharing a common
// pin. Mixing them makes other colors: red + green = yellow, all = white.
const int RED_PIN = 11;    // PWM pins, each through its own resistor
const int GREEN_PIN = 10;
const int BLUE_PIN = 9;

const int RED_KNOB = A2;   // left knob
const int GREEN_KNOB = A1; // middle knob
const int BLUE_KNOB = A0;  // right knob

void setup() {
  pinMode(RED_PIN, OUTPUT);
  pinMode(GREEN_PIN, OUTPUT);
  pinMode(BLUE_PIN, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  int r = analogRead(RED_KNOB) / 4;   // 0..1023 -> 0..255
  int g = analogRead(GREEN_KNOB) / 4;
  int b = analogRead(BLUE_KNOB) / 4;
  analogWrite(RED_PIN, r);
  analogWrite(GREEN_PIN, g);
  analogWrite(BLUE_PIN, b);

  static unsigned long lastPrint = 0;
  if (millis() - lastPrint > 500) {
    lastPrint = millis();
    Serial.print("R ");
    Serial.print(r);
    Serial.print("  G ");
    Serial.print(g);
    Serial.print("  B ");
    Serial.println(b);
  }
  delay(20);
}
`,
      parts: [
        { id: 'uno1', type: 'arduino-uno', x: ux, y: uy },
        { id: 'breadboard1', type: 'breadboard-full', x: 0, y: 0 },
        { id: 'rgb1', type: 'rgb-led', on: ['R', 'breadboard1', 'a8'] }, // COM b9, G a10, B a11
        { id: 'r1', type: 'resistor', rotate: 90, props: { value: 220 }, on: ['1', 'breadboard1', 'b8'] },
        { id: 'r2', type: 'resistor', rotate: 90, props: { value: 220 }, on: ['1', 'breadboard1', 'b10'] },
        { id: 'r3', type: 'resistor', rotate: 90, props: { value: 220 }, on: ['1', 'breadboard1', 'e11'] },
        ...pots.map((c, i) => ({ id: `pot${i + 1}`, type: 'potentiometer', on: ['GND', 'breadboard1', `a${c}`] as [string, string, string] })),
      ],
      wires: [
        ['breadboard1:e9', 'breadboard1:bn.9', BLACK],
        ['breadboard1:j8', 'uno1:11', RED, lane(h('j8'), u('11'), 200)],
        ['breadboard1:j10', 'uno1:10', GREEN],
        ['breadboard1:j11', 'uno1:9', BLUE],
        ['uno1:GND.1', 'breadboard1:bn.7', BLACK, [[u('GND.1')[0], 196], [h('bn.7')[0], 196]]],
        ['uno1:5V', 'breadboard1:bp.1', RED, [[u('5V')[0], 430], [ux - 20, 430], [ux - 20, h('bp.1')[1]]]],
        ...pots.flatMap((c, i): Wire[] => [
          [`breadboard1:e${c}`, `breadboard1:bn.${c}`, BLACK],
          [`breadboard1:e${c + 2}`, `breadboard1:bp.${c + 2}`, RED],
          [`breadboard1:e${c + 1}`, `uno1:${analog[i]}`, [RED, GREEN, BLUE][i], lane(h(`e${c + 1}`), u(analog[i]), 445 + 10 * i)],
        ]),
      ],
    };
  })(),
  (() => {
    const h = (n: string) => hole(0, 0, n);
    // The Uno sits above the board, turned round (180°) so its digital header faces the resistors.
    const ux = -3.9, uy = -238;
    const u = (pin: string): XY => [ux + 274 - UNO_PIN[pin][0], uy + 202 - UNO_PIN[pin][1]];
    const unoTop = (pin: string): XY => [ux + 274 - ({ '5V': 160, 'GND.2': 169.5, A0: 208 } as Record<string, number>)[pin], uy + 10.5];
    const resCols = [3, 4, 5, 6, 7, 8, 10, 11, 12, 13]; // under pins 2..11 (the gap at 9 matches the header's gap)
    const barCol = (k: number) => 28 - k; // column of the bar driven through resistor k
    const pot = { x: 300, y: -235 }; // turned round too, so its pins face up: VCC, SIG, GND from the left
    const potPin = (name: string): XY => [pot.x + 76 - ({ GND: 29, SIG: 39, VCC: 49 } as Record<string, number>)[name], pot.y + 7.5];
    return {
      name: 'LED bar graph level',
      description: 'Turn the knob to light more or fewer of the bar graph\'s ten bars.',
      code: `// Bar graph level meter: the knob chooses how many of the 10 bars are lit.
// The bar graph is ten separate LEDs in one case. Each has its own anode
// (through a 220 ohm resistor to a pin) and cathode (to GND).
// Bar 1 (green, on the left) is on pin 11, bar 2 on pin 10 ... bar 10 (red) on pin 2.
const int FIRST_PIN = 11;
const int BARS = 10;
const int KNOB = A0;

void setup() {
  for (int i = 0; i < BARS; i++) pinMode(FIRST_PIN - i, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  int value = analogRead(KNOB);                  // 0..1023
  int lit = (long)value * (BARS + 1) / 1024;     // 0..10 bars
  for (int i = 0; i < BARS; i++) {
    digitalWrite(FIRST_PIN - i, i < lit ? HIGH : LOW);
  }

  static int lastLit = -1;
  if (lit != lastLit) {
    lastLit = lit;
    Serial.print(lit);
    Serial.println(" bars lit");
  }
  delay(20);
}
`,
      parts: [
        { id: 'uno1', type: 'arduino-uno', x: ux, y: uy, rotate: 180 },
        { id: 'breadboard1', type: 'breadboard-full', x: 0, y: 0 },
        ...gapResistors('r', 'breadboard1', resCols, 220),
        // turned to 270°: bar 1 (green) on the left, anodes in row f, cathodes in row e
        { id: 'bar1', type: 'led-bar-graph', rotate: 270, props: { color: 'GYR' }, on: ['A1', 'breadboard1', 'f19'] },
        { id: 'pot1', type: 'potentiometer', x: pot.x, y: pot.y, rotate: 180 },
      ],
      wires: [
        ...resCols.flatMap((c, k): Wire[] => [
          // Uno pin -> top of the resistor
          [`uno1:${2 + k}`, `breadboard1:a${c}`, [YELLOW, GREEN][k % 2], lane(u(String(2 + k)), h(`a${c}`), -25)],
          // bottom of the resistor -> the bar's anode, in arcs below the board
          [`breadboard1:j${c}`, `breadboard1:j${barCol(k)}`, [YELLOW, GREEN][k % 2], lane(h(`j${c}`), h(`j${barCol(k)}`), 195 + 8 * (9 - k))],
          // the bar's cathode -> GND rail (column 24 has no rail hole: jump to 23's strip instead)
          barCol(k) === 24 ? ['breadboard1:b24', 'breadboard1:b23', BLACK] : [`breadboard1:a${barCol(k)}`, `breadboard1:tn.${barCol(k)}`, BLACK],
        ]),
        ['uno1:GND.1', 'breadboard1:tn.16', BLACK, lane(u('GND.1'), h('tn.16'), -25)],
        ['pot1:VCC', 'uno1:5V', RED, lane(potPin('VCC'), unoTop('5V'), -250)],
        ['pot1:SIG', 'uno1:A0', BLUE, lane(potPin('SIG'), unoTop('A0'), -258)],
        ['pot1:GND', 'breadboard1:tn.40', BLACK, [[potPin('GND')[0], -240], [h('tn.40')[0], -240]]],
      ],
    };
  })(),
  (() => {
    const h = (n: string) => hole(0, 0, n);
    const ux = -87.7, uy = 215;
    const u = (pin: string) => unoPin(ux, uy, pin);
    // segment -> [resistor column, Uno pin]; the display sits above columns 9-13
    const seg: [string, number, string][] = [['F', 7, '10'], ['G', 8, '9'], ['E', 9, '8'], ['D', 10, '7'], ['C', 12, '5'], ['B', 14, '3'], ['A', 15, '2']];
    const topCol: Record<string, number> = { G: 9, F: 10, A: 12, B: 13 }; // columns above which the top-row pins sit
    const top = (pin: string, col: number, y: number) => lane(h(`a${topCol[pin]}`), h(`a${col}`), y);
    return {
      name: '7-segment counter',
      description: 'Each press of the button counts up one on a 7-segment display, from 0 to 9 and round again.',
      code: `// 7-segment counter: press the button to count 0, 1, 2 ... 9, 0 ...
// The display is seven LED bars (segments A-G) sharing a common cathode
// (the COM pins, to GND). Light the right segments to draw a digit.
//
//      A
//    F   B
//      G
//    E   C
//      D
const int SEGMENT_PINS[7] = {2, 3, 5, 7, 8, 10, 9};  // pins for A, B, C, D, E, F, G
const int BUTTON_PIN = 12;                           // to GND when pressed

// Which segments (bit 0 = A ... bit 6 = G) make each digit
const byte DIGITS[10] = {
  0b0111111, // 0
  0b0000110, // 1
  0b1011011, // 2
  0b1001111, // 3
  0b1100110, // 4
  0b1101101, // 5
  0b1111101, // 6
  0b0000111, // 7
  0b1111111, // 8
  0b1101111, // 9
};

int count = 0;

void show(int digit) {
  for (int s = 0; s < 7; s++) {
    digitalWrite(SEGMENT_PINS[s], bitRead(DIGITS[digit], s));
  }
}

void setup() {
  for (int s = 0; s < 7; s++) pinMode(SEGMENT_PINS[s], OUTPUT);
  pinMode(BUTTON_PIN, INPUT_PULLUP);
  Serial.begin(9600);
  show(count);
}

void loop() {
  static bool wasPressed = false;
  bool pressed = digitalRead(BUTTON_PIN) == LOW;
  if (pressed && !wasPressed) {   // count once per press, not while held
    count = (count + 1) % 10;
    show(count);
    Serial.print("count ");
    Serial.println(count);
  }
  wasPressed = pressed;
  delay(10);                      // also debounces the button
}
`,
      parts: [
        { id: 'uno1', type: 'arduino-uno', x: ux, y: uy },
        { id: 'breadboard1', type: 'breadboard-half', x: 0, y: 0 },
        { id: 'sevseg1', type: '7segment', props: { color: 'red', common: 'cathode' }, pinAt: ['E', h('a9')[0], -22] },
        ...gapResistors('r', 'breadboard1', seg.map((s) => s[1]), 220),
        { id: 'btn1', type: 'pushbutton', rotate: 90, props: { color: 'green' }, on: ['1.l', 'breadboard1', 'a4'] },
      ],
      wires: [
        ...seg.map(([name, col, pin], i): Wire => [`uno1:${pin}`, `breadboard1:j${col}`, [YELLOW, GREEN][i % 2], lane(u(pin), h(`j${col}`), 200)]),
        ['sevseg1:E', 'breadboard1:a9', ORANGE],
        ['sevseg1:D', 'breadboard1:a10', ORANGE],
        ['sevseg1:C', 'breadboard1:a12', ORANGE],
        ['sevseg1:COM.1', 'breadboard1:tn.11', BLACK],
        ['sevseg1:G', 'breadboard1:a8', ORANGE, top('G', 8, -98)],
        ['sevseg1:F', 'breadboard1:a7', ORANGE, top('F', 7, -106)],
        ['sevseg1:B', 'breadboard1:a14', ORANGE, top('B', 14, -98)],
        ['sevseg1:A', 'breadboard1:a15', ORANGE, top('A', 15, -106)],
        ['uno1:12', 'breadboard1:j4', BLUE],
        ['breadboard1:j2', 'breadboard1:bn.2', BLACK],
        ['uno1:GND.1', 'breadboard1:bn.3', BLACK],
        ['breadboard1:bn.1', 'breadboard1:tn.1', BLACK, [[-8, h('bn.1')[1]], [-8, h('tn.1')[1]]]],
      ],
    };
  })(),
  (() => {
    const h = (n: string) => hole(0, 0, n);
    const ux = 62.2, uy = 262;
    const u = (pin: string) => unoPin(ux, uy, pin);
    // Display pins: the bottom row drops straight into columns 22-27; the top row loops round the display.
    // [display pin, breadboard column, Uno pin, resistor?, lane rank below the board]
    const nets: [string, number, string, boolean, number][] = [
      ['F', 12, '13', true, 8], ['A', 13, '12', true, 7], ['DIG1', 14, '11', false, 6],
      ['E', 22, '10', true, 5], ['D', 23, '9', true, 4], ['DP', 24, '8', true, 3], ['C', 25, '7', true, 2], ['G', 26, '6', true, 1], ['DIG4', 27, '5', false, 0],
      ['B', 36, '4', true, 0], ['DIG3', 37, '3', false, 1], ['DIG2', 38, '2', false, 2],
    ];
    const pinX = (offset: number) => h('a22')[0] + 9.6 * offset; // x of the display's pin column `offset`
    const loops: [string, number, number, number][] = [ // [pin, its column offset, target column, arc height]
      ['DIG1', 0, 14, -102], ['A', 1, 13, -110], ['F', 2, 12, -118],
      ['B', 5, 36, -102], ['DIG3', 4, 37, -110], ['DIG2', 3, 38, -118],
    ];
    const resistorCols = nets.filter((n) => n[3]).map((n) => n[1]);
    return {
      name: '4-digit stopwatch',
      description: 'A 4-digit 7-segment display counts seconds and tenths, lighting one digit at a time (multiplexing).',
      code: `// 4-digit stopwatch: shows seconds and tenths, 000.0 to 999.9.
// All four digits share the segment pins A-G and DP, and each digit has its
// own common cathode pin (DIG1-DIG4). Only one digit is lit at a time: set
// the segments for that digit, pull its DIG pin LOW, wait a moment, move on.
// Done fast enough, the eye sees all four at once. This is multiplexing.
//
//      A
//    F   B
//      G
//    E   C
//      D   DP
const int SEGMENT_PINS[8] = {12, 4, 7, 9, 10, 13, 6, 8}; // A, B, C, D, E, F, G, DP
const int DIGIT_PINS[4] = {11, 2, 3, 5};                 // DIG1 (left) .. DIG4 (right)

const byte DIGITS[10] = {  // bit 0 = A ... bit 6 = G
  0b0111111, 0b0000110, 0b1011011, 0b1001111, 0b1100110,
  0b1101101, 0b1111101, 0b0000111, 0b1111111, 0b1101111,
};

void setup() {
  for (int s = 0; s < 8; s++) pinMode(SEGMENT_PINS[s], OUTPUT);
  for (int d = 0; d < 4; d++) {
    pinMode(DIGIT_PINS[d], OUTPUT);
    digitalWrite(DIGIT_PINS[d], HIGH);   // HIGH = digit off (common cathode)
  }
}

// Light one digit for a few milliseconds
void showDigit(int position, int value, bool point) {
  byte segments = DIGITS[value];
  for (int s = 0; s < 7; s++) digitalWrite(SEGMENT_PINS[s], bitRead(segments, s));
  digitalWrite(SEGMENT_PINS[7], point);
  digitalWrite(DIGIT_PINS[position], LOW);   // on
  delay(3);
  digitalWrite(DIGIT_PINS[position], HIGH);  // off again before the segments change
}

void loop() {
  unsigned long tenths = (millis() / 100) % 10000;   // 0..9999 = 000.0..999.9 s
  showDigit(0, tenths / 1000, false);
  showDigit(1, tenths / 100 % 10, false);
  showDigit(2, tenths / 10 % 10, true);    // decimal point after the seconds
  showDigit(3, tenths % 10, false);
}
`,
      parts: [
        { id: 'uno1', type: 'arduino-uno', x: ux, y: uy },
        { id: 'breadboard1', type: 'breadboard-full', x: 0, y: 0 },
        { id: 'sevseg1', type: '7segment-4', props: { color: 'red', common: 'cathode' }, pinAt: ['E', pinX(0), -22] },
        ...gapResistors('r', 'breadboard1', resistorCols, 220),
      ],
      wires: [
        // bottom row of the display straight down into the board
        ...['E', 'D', 'DP', 'C', 'G', 'DIG4'].map((pin, i): Wire => [`sevseg1:${pin}`, `breadboard1:a${22 + i}`, ORANGE]),
        // top row round the sides of the display
        ...loops.map(([pin, offset, col, y]): Wire => [`sevseg1:${pin}`, `breadboard1:a${col}`, ORANGE, lane([pinX(offset), 0], h(`a${col}`), y)]),
        // digit pins have no resistor: a jumper carries them across the gap
        ...nets.filter((n) => !n[3]).map(([, col]): Wire => [`breadboard1:e${col}`, `breadboard1:f${col}`, PURPLE]),
        // bottom half of each column to its Uno pin
        ...nets.map(([pin, col, uno, , rank]): Wire =>
          [`breadboard1:j${col}`, `uno1:${uno}`, pin.startsWith('DIG') ? PURPLE : [YELLOW, GREEN][col % 2], lane(h(`j${col}`), u(uno), 192 + 7 * rank)]),
      ],
    };
  })(),
);

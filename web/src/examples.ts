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
const BROWN = '#8d4a1f';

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
      ['uno1:13', 'breadboard1:a22', GREEN, [[125, -10], [536, -10]]],
      ['breadboard1:a13', 'breadboard1:a16', YELLOW],
      ['breadboard1:a12', 'breadboard1:tn.11', BLACK, [[440, 43.6], [430.4, 43.6]]],
      ['uno1:GND.1', 'breadboard1:tn.25', BLACK, [[115.5, -20], [564.8, -20]]],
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
      ['breadboard1:a12', 'breadboard1:tn.13', BLACK, [[120, 33.6], [129.6, 33.6]]],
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
      ['uno1:2', 'btn1:1.l', GREEN, [[236.5, -15], [290, -15], [290, 60]]],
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
      // The pot's pins are on its bottom edge: its wires go down, round its left side and up.
      ['pot1:GND', 'uno1:GND.2', BLACK, [[229, 344], [192, 344], [192, 235], [169.5, 235]]],
      ['pot1:SIG', 'uno1:A0', GREEN, [[239, 352], [184, 352], [184, 225], [208, 225]]],
      ['pot1:VCC', 'uno1:5V', RED, [[249, 360], [176, 360], [176, 245], [160, 245]]],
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
      { id: 'servo1', type: 'servo', x: 360, y: -120 },
      { id: 'pot1', type: 'potentiometer', x: 200, y: 260 },
    ],
    wires: [
      ['servo1:GND', 'uno1:GND.1', BLACK, [[115.5, -70]]],
      ['servo1:PWM', 'uno1:9', ORANGE, [[163, -51]]],
      ['servo1:V+', 'uno1:5V', RED, [[340, -60.5], [340, 370], [160, 370]]],
      // The pot's pins are on its bottom edge: its wires go down, round its left side and up.
      ['pot1:GND', 'uno1:GND.2', BLACK, [[229, 344], [192, 344], [192, 235], [169.5, 235]]],
      ['pot1:SIG', 'uno1:A0', GREEN, [[239, 352], [184, 352], [184, 225], [208, 225]]],
      ['pot1:VCC', 'uno1:5V', RED, [[249, 360], [176, 360], [176, 245], [160, 245]]],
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
      // Each wire drops from the LCD to its own height, runs across, then drops onto the header.
      ['lcd1:VSS', 'uno1:GND.1', BLACK, [[52, -6], [115.5, -6]]],
      ['lcd1:VDD', 'uno1:5V', RED, [[61.5, -50], [-22, -50], [-22, 207], [160, 207]]],
      ['lcd1:V0', 'uno1:GND.1', BLACK, [[71.5, -12], [115.5, -12]]],
      ['lcd1:RS', 'uno1:12', BLUE, [[80.5, -26], [134.5, -26]]],
      ['lcd1:RW', 'uno1:GND.1', BLACK, [[90.5, -18], [115.5, -18]]],
      ['lcd1:E', 'uno1:11', BLUE, [[100, -34], [144, -34]]],
      ['lcd1:D4', 'uno1:5', GREEN, [[148, -44], [208, -44]]],
      ['lcd1:D5', 'uno1:4', GREEN, [[157.5, -54], [217.5, -54]]],
      ['lcd1:D6', 'uno1:3', GREEN, [[167, -64], [227, -64]]],
      ['lcd1:D7', 'uno1:2', GREEN, [[176.5, -74], [236.5, -74]]],
      ['lcd1:A', 'uno1:5V', RED, [[186.5, -88], [300, -88], [300, 217], [160, 217]]],
      ['lcd1:K', 'uno1:GND.3', BLACK, [[196, -98], [310, -98], [310, 207], [179, 207]]],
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
      ['sonar1:VCC', 'uno1:5V', RED, [[131.3, -40], [-20, -40], [-20, 225], [160, 225]]],
      ['sonar1:GND', 'uno1:GND.3', BLACK, [[161.3, -50], [290, -50], [290, 215], [179, 215]]],
      ['sonar1:TRIG', 'uno1:9', BLUE, [[141.3, -15], [163, -15]]],
      ['sonar1:ECHO', 'uno1:10', GREEN, [[151.3, -25], [153.5, -25]]],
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
      { id: 'buzzer1', type: 'buzzer', x: 136, y: -140 },
    ],
    wires: [
      ['buzzer1:2', 'uno1:8', RED],
      ['buzzer1:1', 'uno1:GND.1', BLACK, [[163, -30], [115.5, -30]]],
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
      { id: 'r1', type: 'resistor', props: { value: 1000 }, pinAt: ['1', 240, -40] },
      { id: 'r2', type: 'resistor', rotate: 90, props: { value: 220 }, pinAt: ['2', 400, -40] },
      { id: 'led1', type: 'led', props: { color: 'green' }, pinAt: ['C', 400, -120] },
    ],
    wires: [
      ['uno1:9', 'r1:1', ORANGE, [[163, -40]]],
      ['r1:2', 'q1:B', ORANGE, [[320, -40], [320, 85], [360, 85]]],
      ['q1:E', 'uno1:GND.1', BLACK, [[350.4, 70], [335, 70], [335, -60], [115.5, -60]]],
      ['q1:C', 'r2:2', YELLOW, [[369.6, 75], [400, 75]]],
      ['r2:1', 'led1:C', YELLOW],
      ['led1:A', 'uno1:5V', RED, [[410, -105], [440, -105], [440, 235], [160, 235]]],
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
      ['led1:C', 'bat1:-', BLACK, [[420, 120], [80, 120], [80, -20.8]]],
      ['c1:-', 'bat1:-', BLACK, [[300.4, 120], [80, 120], [80, -20.8]]],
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
      ['uno1:6', 'ic1:BI', ORANGE, [[198.5, -30], [294, -30], [294, 125], [309.6, 125]]],
      ['uno1:5', 'ic1:FI', YELLOW, [[208, -20], [286, -20], [286, 135], [319.2, 135]]],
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
      ['joystick1:SEL', 'uno1:2', PURPLE, [[391.8, 312], [305, 312], [305, -30], [236.5, -30]]],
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
        ['breadboard1:j11', 'uno1:9', BLUE, [[110.4, 200], [110.3, 200]]],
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
        ['uno1:12', 'breadboard1:j4', BLUE, [[46.8, 200], [43.2, 200]]],
        ['breadboard1:j2', 'breadboard1:bn.2', BLACK],
        ['uno1:GND.1', 'breadboard1:bn.3', BLACK, [[27.8, 195], [33.6, 195]]],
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

// ------------------------------------------------------------------ more examples, built on the circuits above

/** A copy of an example above, with new text and code, some parts removed or changed and some added. */
function variant(
  baseName: string,
  name: string,
  description: string,
  code: string,
  opts: {
    drop?: string[];
    dropWires?: (w: Wire) => boolean;
    change?: Record<string, Partial<ExamplePart>>;
    parts?: ExamplePart[];
    wires?: Wire[];
  } = {},
): Example {
  const base = EXAMPLES.find((e) => e.name === baseName);
  if (!base) throw new Error(`variant: no example "${baseName}"`);
  const drop = new Set(opts.drop ?? []);
  const touches = (end: string) => drop.has(end.split(':')[0]);
  return {
    name,
    description,
    code,
    parts: [
      ...base.parts.filter((p) => !drop.has(p.id)).map((p) => ({ ...structuredClone(p), ...(opts.change?.[p.id] ?? {}) })),
      ...(opts.parts ?? []),
    ],
    wires: [
      ...base.wires.filter((w) => !touches(w[0]) && !touches(w[1]) && !opts.dropWires?.(w as Wire)).map((w) => structuredClone(w)),
      ...(opts.wires ?? []),
    ],
  };
}

/** A potentiometer below the Uno, wired to 5V, GND and an analog pin. */
const knob = (id = 'pot1', x = 200, y = 260, analog = 'A0') => {
  // The pins are on the pot's bottom edge, so its wires go down, round its left side and up
  // to the Uno's lower header, clear of the knob.
  return {
    parts: [{ id, type: 'potentiometer', x, y }] as ExamplePart[],
    wires: [
      [`${id}:GND`, 'uno1:GND.2', BLACK, [[x + 29, y + 84], [x - 8, y + 84], [x - 8, 235], [169.5, 235]]],
      [`${id}:SIG`, `uno1:${analog}`, GREEN, [[x + 39, y + 92], [x - 16, y + 92], [x - 16, 225], [unoPin(0, 0, analog)[0], 225]]],
      [`${id}:VCC`, 'uno1:5V', RED, [[x + 49, y + 100], [x - 24, y + 100], [x - 24, 245], [160, 245]]],
    ] as Wire[],
  };
};

/** A servo turned round (180°) on the Uno's left, its signal wire running in just above the board to `pin`. */
const servoLeft = (pin: string, id = 'servo1') => ({
  parts: [{ id, type: 'servo', rotate: 180 as Rotation, pinAt: ['PWM', -30, -9] as [string, number, number] }] as ExamplePart[],
  wires: [
    [`${id}:PWM`, `uno1:${pin}`, ORANGE, [[unoPin(0, 0, pin)[0], -9]]],
    [`${id}:V+`, 'uno1:5V', RED, [[-10, 0.5], [-10, 225], [160, 225]]],
    [`${id}:GND`, 'uno1:GND.2', BLACK, [[-20, 10], [-20, 235], [169.5, 235]]],
  ] as Wire[],
});

/** NTC temperature module on the Uno's left. */
const ntcLeft = () => ({
  parts: [{ id: 'ntc1', type: 'ntc-temperature', x: -210, y: 80, props: { temperature: 24 } }] as ExamplePart[],
  wires: [
    ['ntc1:GND', 'uno1:GND.2', BLACK, [[-55, 106.2], [-55, 225], [169.5, 225]]],
    ['ntc1:VCC', 'uno1:5V', RED, [[-65, 115.8], [-65, 235], [160, 235]]],
    ['ntc1:OUT', 'uno1:A0', GREEN, [[-45, 125.5], [-45, 245], [208, 245]]],
  ] as Wire[],
});

const NTC_CODE = `// The NTC module is a 10 kOhm thermistor in a voltage divider: it reads
// lower as it warms up. This formula turns the reading into degrees C.
const float BETA = 3950;  // the thermistor's beta coefficient

float readCelsius() {
  int value = analogRead(A0);
  return 1 / (log(1 / (1023.0 / value - 1)) / BETA + 1.0 / 298.15) - 273.15;
}
`;

EXAMPLES.push(
  variant(
    'RGB color mixer',
    'RGB color cycle',
    'An RGB LED fades smoothly round the color wheel: red, yellow, green, cyan, blue, magenta and back.',
    `// RGB color cycle: fade an RGB LED all the way round the color wheel.
// Each color channel is a PWM pin (0-255). Two channels cross-fade at a
// time: red -> green, green -> blue, blue -> red.
const int RED_PIN = 11;
const int GREEN_PIN = 10;
const int BLUE_PIN = 9;

void setColor(int r, int g, int b) {
  analogWrite(RED_PIN, r);
  analogWrite(GREEN_PIN, g);
  analogWrite(BLUE_PIN, b);
}

void setup() {
  pinMode(RED_PIN, OUTPUT);
  pinMode(GREEN_PIN, OUTPUT);
  pinMode(BLUE_PIN, OUTPUT);
}

void loop() {
  for (int i = 0; i < 256; i++) { setColor(255 - i, i, 0); delay(8); }  // red -> green
  for (int i = 0; i < 256; i++) { setColor(0, 255 - i, i); delay(8); }  // green -> blue
  for (int i = 0; i < 256; i++) { setColor(i, 0, 255 - i); delay(8); }  // blue -> red
}
`,
    {
      drop: ['pot1', 'pot2', 'pot3'],
      dropWires: (w) => /uno1:(A\d|5V)|breadboard1:[a-j](2[7-9]|[34]\d)$/.test(`${w[0]} ${w[1]}`) || /breadboard1:[a-j](2[7-9]|[34]\d)\b/.test(w[0]),
      change: { breadboard1: { type: 'breadboard-half' } },
    },
  ),
  variant(
    'LED bar graph level',
    'Bar graph scanner',
    'A single lit bar sweeps back and forth along the LED bar graph.',
    `// Bar graph scanner: one bar runs from end to end and back again.
// Bar 1 (green, on the left) is on pin 11, bar 2 on pin 10 ... bar 10 on pin 2.
const int FIRST_PIN = 11;
const int BARS = 10;

void setup() {
  for (int i = 0; i < BARS; i++) pinMode(FIRST_PIN - i, OUTPUT);
}

void show(int bar) {
  for (int i = 0; i < BARS; i++) digitalWrite(FIRST_PIN - i, i == bar ? HIGH : LOW);
  delay(60);
}

void loop() {
  for (int bar = 0; bar < BARS - 1; bar++) show(bar);   // left to right
  for (int bar = BARS - 1; bar > 0; bar--) show(bar);   // and back
}
`,
    { drop: ['pot1'] },
  ),
  variant(
    'RGB LED strip (WS2812)',
    'LED strip level meter',
    'A knob lights more or fewer LEDs on a WS2812 strip, shading from green through yellow to red.',
    `// LED strip level meter: the knob sets how many of the 16 LEDs are lit.
// Low LEDs are green, the middle ones yellow and the top ones red.
#include <Adafruit_NeoPixel.h>

const int DATA_PIN = 6;
const int NUM_LEDS = 16;
Adafruit_NeoPixel strip(NUM_LEDS, DATA_PIN, NEO_GRB + NEO_KHZ800);

void setup() {
  strip.begin();
  strip.setBrightness(80);
}

void loop() {
  int lit = map(analogRead(A0), 0, 1023, 0, NUM_LEDS);
  for (int i = 0; i < NUM_LEDS; i++) {
    uint32_t color = 0;  // off
    if (i < lit) {
      if (i < 8) color = strip.Color(0, 255, 0);         // green
      else if (i < 12) color = strip.Color(255, 160, 0); // yellow
      else color = strip.Color(255, 0, 0);               // red
    }
    strip.setPixelColor(i, color);
  }
  strip.show();
  delay(30);
}
`,
    { parts: knob().parts, wires: knob().wires },
  ),
  variant(
    '7-segment counter',
    '7-segment dice',
    'Press the button to roll a die: the display spins through numbers and stops on 1 to 6.',
    `// 7-segment dice: press the button to roll.
//      A
//    F   B
//      G
//    E   C
//      D
const int SEGMENT_PINS[7] = {2, 3, 5, 7, 8, 10, 9};  // pins for A, B, C, D, E, F, G
const int BUTTON_PIN = 12;                           // to GND when pressed

const byte DIGITS[10] = {  // bit 0 = A ... bit 6 = G
  0b0111111, 0b0000110, 0b1011011, 0b1001111, 0b1100110,
  0b1101101, 0b1111101, 0b0000111, 0b1111111, 0b1101111,
};
const byte DASH = 0b1000000;  // just the middle segment

void showSegments(byte segments) {
  for (int s = 0; s < 7; s++) digitalWrite(SEGMENT_PINS[s], bitRead(segments, s));
}

void setup() {
  for (int s = 0; s < 7; s++) pinMode(SEGMENT_PINS[s], OUTPUT);
  pinMode(BUTTON_PIN, INPUT_PULLUP);
  Serial.begin(9600);
  showSegments(DASH);
}

void loop() {
  if (digitalRead(BUTTON_PIN) == HIGH) return;  // wait for a press
  randomSeed(micros());                         // the press time makes it random
  int value = 1;
  for (int spin = 0; spin < 12; spin++) {       // spin, slowing down
    value = random(1, 7);
    showSegments(DIGITS[value]);
    delay(40 + spin * 15);
  }
  Serial.print("Rolled a ");
  Serial.println(value);
  while (digitalRead(BUTTON_PIN) == LOW) delay(10);  // wait for release
}
`,
  ),
  variant(
    'Shift register (74HC595)',
    'Shift register chaser',
    'A 74HC595 runs a light back and forth along its 8 LEDs, using only 3 data pins.',
    `// Shift register chaser: one lit LED runs back and forth along the 8 outputs.
const int DATA_PIN = 7;   // DS
const int OE_PIN = 8;     // OE
const int LATCH_PIN = 9;  // ST_CP
const int CLOCK_PIN = 10; // SH_CP

void show(byte pattern) {
  digitalWrite(LATCH_PIN, LOW);
  shiftOut(DATA_PIN, CLOCK_PIN, MSBFIRST, pattern);
  digitalWrite(LATCH_PIN, HIGH);
  delay(90);
}

void setup() {
  pinMode(DATA_PIN, OUTPUT);
  pinMode(OE_PIN, OUTPUT);
  pinMode(LATCH_PIN, OUTPUT);
  pinMode(CLOCK_PIN, OUTPUT);
  digitalWrite(OE_PIN, LOW);  // outputs on
}

void loop() {
  for (int i = 0; i < 7; i++) show(1 << i);   // Q0 -> Q7
  for (int i = 7; i > 0; i--) show(1 << i);   // and back
}
`,
  ),
  variant(
    'Button',
    'Button toggle',
    'Each press of the button switches the LED on or off, with debouncing.',
    `// Button toggle: press once for on, again for off.
// A real button "bounces" (flickers on and off for a few ms when pressed),
// so a change only counts once the button has been steady for 30 ms.
const int BUTTON_PIN = 2;
const int LED_PIN = 8;

bool ledOn = false;
bool lastReading = HIGH;
bool steadyState = HIGH;
unsigned long lastChange = 0;

void setup() {
  pinMode(BUTTON_PIN, INPUT_PULLUP);  // pressed = LOW
  pinMode(LED_PIN, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  bool reading = digitalRead(BUTTON_PIN);
  if (reading != lastReading) lastChange = millis();
  lastReading = reading;

  if (millis() - lastChange > 30 && reading != steadyState) {
    steadyState = reading;
    if (steadyState == LOW) {  // a new press
      ledOn = !ledOn;
      digitalWrite(LED_PIN, ledOn);
      Serial.println(ledOn ? "LED on" : "LED off");
    }
  }
}
`,
  ),
  variant(
    'Servo knob',
    'Servo sweep',
    'A servo sweeps slowly from 0° to 180° and back using the Servo library.',
    `// Servo sweep: move the servo one degree at a time, 0 to 180 and back.
#include <Servo.h>

Servo servo;

void setup() {
  servo.attach(9);
}

void loop() {
  for (int angle = 0; angle <= 180; angle++) {
    servo.write(angle);
    delay(15);
  }
  for (int angle = 180; angle >= 0; angle--) {
    servo.write(angle);
    delay(15);
  }
}
`,
    { drop: ['pot1'] },
  ),
  variant(
    'Stepper motor (A4988)',
    'Stepper knob',
    'Turn the knob and the stepper motor follows it, step by step, to the matching position.',
    `// Stepper knob: the stepper's arm follows the knob.
// The knob (0..1023) is mapped to a target step (0..199, one full turn).
// Each time round the loop the motor takes one step towards the target.
const int STEP_PIN = 3;
const int DIR_PIN = 4;
const int STEPS_PER_TURN = 200;

int position = 0;  // where the motor is now, in steps

void setup() {
  pinMode(STEP_PIN, OUTPUT);
  pinMode(DIR_PIN, OUTPUT);
}

void loop() {
  int target = map(analogRead(A0), 0, 1023, 0, STEPS_PER_TURN - 1);
  if (target == position) return;
  bool forward = target > position;
  digitalWrite(DIR_PIN, forward ? HIGH : LOW);
  digitalWrite(STEP_PIN, HIGH);
  delayMicroseconds(10);
  digitalWrite(STEP_PIN, LOW);
  position += forward ? 1 : -1;
  delay(4);  // top speed
}
`,
    {
      // the motor supply moves to the right (turned round, terminals up) to make room for the knob
      change: { psu1: { rotate: 180, pinAt: ['-', 640.8, 260] } },
      dropWires: (w) => w[0].startsWith('psu1:') || w[1].startsWith('psu1:'),
      parts: knob().parts,
      wires: [
        ...knob().wires,
        ['driver1:GND', 'psu1:-', BLACK, [[319.2, 230], [640.8, 230]]],
        ['driver1:VMOT', 'psu1:+', RED, [[309.6, 240], [669.6, 240]]],
      ],
    },
  ),
  variant(
    'DC motor (TA6586)',
    'Motor speed knob',
    'A knob drives a DC motor: center is stop, turn right to go forwards and left for backwards, faster the further you turn.',
    `// Motor speed knob: the knob sets the motor's speed and direction.
// Center (about 512) stops the motor. Further from the center = faster.
const int FI_PIN = 5;  // forward input of the TA6586 (PWM)
const int BI_PIN = 6;  // backward input (PWM)
const int DEAD_ZONE = 40;

void setup() {
  pinMode(FI_PIN, OUTPUT);
  pinMode(BI_PIN, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  int offset = analogRead(A0) - 512;   // -512 .. 511
  int speed = 0;
  if (offset > DEAD_ZONE) {
    speed = map(offset, DEAD_ZONE, 511, 60, 255);
    analogWrite(FI_PIN, speed);
    digitalWrite(BI_PIN, LOW);
  } else if (offset < -DEAD_ZONE) {
    speed = map(-offset, DEAD_ZONE, 512, 60, 255);
    digitalWrite(FI_PIN, LOW);
    analogWrite(BI_PIN, speed);
    speed = -speed;
  } else {
    digitalWrite(FI_PIN, LOW);   // both LOW = coast to a stop
    digitalWrite(BI_PIN, LOW);
  }

  static unsigned long lastPrint = 0;
  if (millis() - lastPrint > 500) {
    lastPrint = millis();
    Serial.print("speed ");
    Serial.println(speed);
  }
  delay(20);
}
`,
    { parts: knob().parts, wires: knob().wires },
  ),
);

/** Joystick parts and wiring from "Joystick servo control" (the stick at the Uno's lower right). */
const joystickRight = () => {
  const base = EXAMPLES.find((e) => e.name === 'Joystick servo control')!;
  return {
    parts: base.parts.filter((p) => p.id === 'joystick1').map((p) => structuredClone(p)),
    wires: base.wires.filter((w) => w[0].startsWith('joystick1:')).map((w) => structuredClone(w)) as Wire[],
  };
};

/** A piezo buzzer at the Uno's lower right, on `pin` (2), its GND to GND.2. */
const buzzerRight = (x = 285, y = 80) => ({
  parts: [{ id: 'buzzer1', type: 'buzzer', x, y }] as ExamplePart[],
  wires: [
    ['buzzer1:2', 'uno1:2', ORANGE, [[x + 37, y + 100], [x + 80, y + 100], [x + 80, -40], [236.5, -40]]],
    ['buzzer1:1', 'uno1:GND.2', BLACK, [[x + 27, 235], [169.5, 235]]],
  ] as Wire[],
});

EXAMPLES.push(
  variant(
    'LCD Hello World',
    'LCD thermometer',
    'An NTC temperature sensor reads the temperature and the 16×2 LCD shows it in °C and °F.',
    `// LCD thermometer: read an NTC temperature sensor and show it on the LCD.
// Change the temperature in the sensor's inspector while the simulation runs.
#include <LiquidCrystal.h>

LiquidCrystal lcd(12, 11, 5, 4, 3, 2);  // RS, E, D4, D5, D6, D7

${NTC_CODE}
void setup() {
  lcd.begin(16, 2);
  lcd.print("Temperature:");
}

void loop() {
  float c = readCelsius();
  lcd.setCursor(0, 1);
  lcd.print(c, 1);
  lcd.print((char)223);  // the degree sign on this LCD
  lcd.print("C  ");
  lcd.print(c * 9 / 5 + 32, 1);
  lcd.print((char)223);
  lcd.print("F   ");
  delay(500);
}
`,
    { parts: ntcLeft().parts, wires: ntcLeft().wires },
  ),
  variant(
    'Melody',
    'Temperature alarm',
    'Above 30 °C the buzzer beeps and the L LED flashes; set the temperature in the sensor\'s inspector.',
    `// Temperature alarm: beep and flash when it gets too hot.
// Change the temperature in the NTC sensor's inspector while simulating.
const int BUZZER_PIN = 8;
const float ALARM_AT = 30.0;  // degrees C

${NTC_CODE}
void setup() {
  pinMode(LED_BUILTIN, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  float c = readCelsius();
  Serial.print(c, 1);
  Serial.println(" C");
  if (c > ALARM_AT) {
    digitalWrite(LED_BUILTIN, HIGH);
    tone(BUZZER_PIN, 2000, 150);   // 2 kHz for 150 ms
    delay(300);
    digitalWrite(LED_BUILTIN, LOW);
    delay(200);
  } else {
    delay(500);
  }
}
`,
    { parts: ntcLeft().parts, wires: ntcLeft().wires },
  ),
  variant(
    'Ultrasonic distance',
    'Parking sensor',
    'The closer an object is to the ultrasonic sensor, the faster the buzzer beeps, like a car\'s parking sensor.',
    `// Parking sensor: beep faster as things get closer.
// Change the distance in the HC-SR04's inspector while the simulation runs.
const int TRIG_PIN = 9;
const int ECHO_PIN = 10;
const int BUZZER_PIN = 2;

long readCm() {
  digitalWrite(TRIG_PIN, LOW);
  delayMicroseconds(2);
  digitalWrite(TRIG_PIN, HIGH);   // a 10 us pulse starts a measurement
  delayMicroseconds(10);
  digitalWrite(TRIG_PIN, LOW);
  long us = pulseIn(ECHO_PIN, HIGH, 30000);  // echo time, 0 if nothing
  return us / 58;                 // sound takes about 58 us per cm, there and back
}

void setup() {
  pinMode(TRIG_PIN, OUTPUT);
  pinMode(ECHO_PIN, INPUT);
  Serial.begin(9600);
}

void loop() {
  long cm = readCm();
  Serial.print(cm);
  Serial.println(" cm");
  if (cm == 0 || cm > 100) {      // nothing near: stay quiet
    noTone(BUZZER_PIN);
    delay(200);
  } else if (cm < 10) {           // very close: a steady tone
    tone(BUZZER_PIN, 1500);
    delay(200);
  } else {                        // beep, with a gap that grows with the distance
    tone(BUZZER_PIN, 1500, 80);
    delay(80 + cm * 6);
  }
}
`,
    { change: { sonar1: { props: { distance: 40 } } }, parts: buzzerRight(300, 60).parts, wires: buzzerRight(300, 60).wires },
  ),
  {
    name: 'Motion alarm',
    description: 'A PIR motion sensor sets off a buzzer and the L LED; trigger it with "Simulate motion" in its inspector.',
    code: `// Motion alarm: a PIR sensor's OUT goes HIGH for a few seconds after it
// sees movement. Select the sensor and click "Simulate motion" while running.
const int PIR_PIN = 3;
const int BUZZER_PIN = 2;

void setup() {
  pinMode(PIR_PIN, INPUT);
  pinMode(LED_BUILTIN, OUTPUT);
  Serial.begin(9600);
  Serial.println("Watching for motion...");
}

void loop() {
  static bool wasMoving = false;
  bool moving = digitalRead(PIR_PIN) == HIGH;
  if (moving != wasMoving) {
    Serial.println(moving ? "Motion detected!" : "All quiet");
    wasMoving = moving;
  }
  if (moving) {
    digitalWrite(LED_BUILTIN, HIGH);
    tone(BUZZER_PIN, 880, 120);
    delay(200);
    digitalWrite(LED_BUILTIN, LOW);
    tone(BUZZER_PIN, 660, 120);
    delay(200);
  } else {
    delay(50);
  }
}
`,
    parts: [
      { id: 'uno1', type: 'arduino-uno', x: 0, y: 0 },
      { id: 'pir1', type: 'pir', x: 180, y: -170, props: { delay: 4 } },
      ...buzzerRight().parts,
    ],
    wires: [
      ['pir1:OUT', 'uno1:3', GREEN, [[225.9, -30], [227, -30]]],
      ['pir1:VCC', 'uno1:5V', RED, [[216.2, -50], [-20, -50], [-20, 225], [160, 225]]],
      ['pir1:GND', 'uno1:GND.2', BLACK, [[235.6, -60], [390, -60], [390, 235], [169.5, 235]]],
      ...buzzerRight().wires,
    ],
  },
  variant(
    'Melody',
    'Tilt alarm',
    'When the tilt switch is tipped over the buzzer sounds; tick "Tilted" in its inspector while simulating.',
    `// Tilt alarm: sound the buzzer while the tilt switch is tipped.
// A tilt switch has a little ball that closes a contact when tilted.
// Tick "Tilted" in the sensor's inspector while the simulation runs.
const int TILT_PIN = A1;     // analog pins work as digital inputs too
const int BUZZER_PIN = 8;

void setup() {
  pinMode(TILT_PIN, INPUT);
  pinMode(LED_BUILTIN, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  static bool wasTilted = false;
  bool tilted = digitalRead(TILT_PIN) == HIGH;
  if (tilted != wasTilted) {
    Serial.println(tilted ? "Tilted!" : "Level again");
    wasTilted = tilted;
  }
  digitalWrite(LED_BUILTIN, tilted);
  if (tilted) {
    tone(BUZZER_PIN, 1200, 100);
    delay(150);
  } else {
    delay(20);
  }
}
`,
    {
      parts: [{ id: 'tilt1', type: 'tilt-switch', x: -150, y: 88 }],
      wires: [
        ['tilt1:GND', 'uno1:GND.2', BLACK, [[-25, 106], [-25, 225], [169.5, 225]]],
        ['tilt1:VCC', 'uno1:5V', RED, [[-35, 115.8], [-35, 215], [160, 215]]],
        ['tilt1:OUT', 'uno1:A1', GREEN, [[-15, 125.5], [-15, 245], [217.5, 245]]],
      ],
    },
  ),
  (() => {
    const bx = 300, by = 40;
    const h = (n: string) => hole(bx, by, n);
    return {
      name: 'Night light',
      description: 'A light-dependent resistor (LDR) senses how dark it is, and an LED glows brighter as the light fades.',
      code: `// Night light: the darker it gets, the brighter the LED.
// The LDR and the 10 kOhm resistor form a voltage divider on A0: in bright
// light the LDR's resistance is low and A0 reads high; in the dark it reads low.
// Change the light level in the LDR's inspector while the simulation runs.
const int SENSOR_PIN = A0;
const int LED_PIN = 9;   // PWM pin

void setup() {
  pinMode(LED_PIN, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  int light = analogRead(SENSOR_PIN);              // 0 (dark) .. 1023 (bright)
  int brightness = map(light, 0, 1023, 255, 0);    // the reverse for the LED
  analogWrite(LED_PIN, brightness);

  Serial.print("light ");
  Serial.print(light);
  Serial.print("  LED ");
  Serial.println(brightness);
  delay(250);
}
`,
      parts: [
        { id: 'uno1', type: 'arduino-uno', x: 0, y: 0 },
        { id: 'breadboard1', type: 'breadboard-half', x: bx, y: by },
        { id: 'ldr1', type: 'ldr', props: { lux: 50 }, on: ['1', 'breadboard1', 'f2'] },
        { id: 'r1', type: 'resistor', props: { value: 10000 }, on: ['1', 'breadboard1', 'h3'] },
        { id: 'led1', type: 'led', props: { color: 'yellow' }, on: ['C', 'breadboard1', 'f14'] },
        { id: 'r2', type: 'resistor', props: { value: 220 }, on: ['1', 'breadboard1', 'h15'] },
      ],
      wires: [
        ['uno1:A0', 'breadboard1:j3', GREEN, [[208, 225], [h('j3')[0], 225]]],
        ['uno1:GND.2', 'breadboard1:bn.5', BLACK, [[169.5, 235], [h('bn.5')[0], 235]]],
        ['uno1:5V', 'breadboard1:bp.7', RED, [[160, 245], [h('bp.7')[0], 245]]],
        ['breadboard1:j2', 'breadboard1:bp.2', RED],
        ['breadboard1:j9', 'breadboard1:bn.9', BLACK],
        ['breadboard1:j14', 'breadboard1:bn.14', BLACK],
        ['uno1:9', 'breadboard1:i21', ORANGE, [[163, -20], [h('i21')[0], -20]]],
      ],
    };
  })(),
  variant(
    'OLED display',
    'Joystick sketchpad',
    'Drag the joystick to draw lines on the OLED display, like an etch-a-sketch; press SEL to wipe it clean.',
    `// Joystick sketchpad: a dot moves with the joystick and leaves a trail on
// the OLED. Drag the stick while the simulation runs; press SEL to clear.
#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>

Adafruit_SSD1306 display(128, 64, &Wire, -1);
const int SEL_PIN = 2;
float x = 64, y = 32;   // pen position

void setup() {
  pinMode(SEL_PIN, INPUT_PULLUP);
  display.begin(SSD1306_SWITCHCAPVCC, 0x3C);
  display.clearDisplay();
  display.display();
}

void loop() {
  // Center is about 512; HORZ is high to the left, VERT high when pushed up
  x -= (analogRead(A1) - 512) / 200.0;
  y -= (analogRead(A0) - 512) / 200.0;
  x = constrain(x, 0, 127);
  y = constrain(y, 0, 63);
  if (digitalRead(SEL_PIN) == LOW) display.clearDisplay();
  display.drawPixel((int)x, (int)y, SSD1306_WHITE);
  display.display();
  delay(20);
}
`,
    { parts: joystickRight().parts, wires: joystickRight().wires },
  ),
  variant(
    'Matrix keypad',
    'Keypad door lock',
    'Type the code 2580 and # on the keypad to swing a servo "lock" open for five seconds.',
    `// Keypad door lock: the right code opens a servo-driven latch.
// Click the keys while the simulation runs: 2 5 8 0 then #.
// * clears what you have typed.
#include <Keypad.h>
#include <Servo.h>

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

Servo latch;
const int LOCKED_ANGLE = 0, OPEN_ANGLE = 90;  // servo positions
const String SECRET = "2580";
String entered = "";

void setup() {
  latch.attach(10);
  latch.write(LOCKED_ANGLE);
  pinMode(LED_BUILTIN, OUTPUT);
  Serial.begin(9600);
  Serial.println("Locked. Enter the code and press #");
}

void loop() {
  char key = keypad.getKey();
  if (!key) return;
  if (key == '*') {
    entered = "";
    Serial.println("Cleared");
  } else if (key == '#') {
    if (entered == SECRET) {
      Serial.println("Open!");
      digitalWrite(LED_BUILTIN, HIGH);
      latch.write(OPEN_ANGLE);
      delay(5000);
      latch.write(LOCKED_ANGLE);
      digitalWrite(LED_BUILTIN, LOW);
      Serial.println("Locked again");
    } else {
      Serial.println("Wrong code");
    }
    entered = "";
  } else {
    entered += key;
    Serial.print('*');  // don't show the digits
  }
}
`,
    { parts: servoLeft('10').parts, wires: servoLeft('10').wires },
  ),
  variant(
    'IR remote',
    'IR remote dimmer',
    'Control an LED with the remote: POWER switches it on and off, + and − change the brightness, 0–9 pick a level.',
    `// IR remote dimmer: an LED controlled by the infrared remote.
// Click the remote's buttons while the simulation runs.
#include <IRremote.hpp>

const int IR_PIN = 2;
const int LED_PIN = 9;     // PWM pin
bool on = true;
int level = 5;             // brightness 0..9

void update() {
  int brightness = on ? map(level, 0, 9, 0, 255) : 0;
  analogWrite(LED_PIN, brightness);
  Serial.print(on ? "On, level " : "Off, level ");
  Serial.println(level);
}

void setup() {
  pinMode(LED_PIN, OUTPUT);
  Serial.begin(9600);
  IrReceiver.begin(IR_PIN);
  update();
}

void loop() {
  if (!IrReceiver.decode()) return;
  if (!(IrReceiver.decodedIRData.flags & IRDATA_FLAGS_IS_REPEAT)) {
    switch (IrReceiver.decodedIRData.command) {
      case 0xA2: on = !on; break;                          // POWER
      case 0x02: level = min(level + 1, 9); on = true; break; // PLUS
      case 0x98: level = max(level - 1, 0); break;            // MINUS
      case 0x68: level = 0; break;  case 0x30: level = 1; break;  // 0, 1
      case 0x18: level = 2; break;  case 0x7A: level = 3; break;  // 2, 3
      case 0x10: level = 4; break;  case 0x38: level = 5; break;  // 4, 5
      case 0x5A: level = 6; break;  case 0x42: level = 7; break;  // 6, 7
      case 0x4A: level = 8; break;  case 0x52: level = 9; break;  // 8, 9
    }
    update();
  }
  IrReceiver.resume();
}
`,
    { parts: ledOnPin('9', 'red', ORANGE).parts, wires: ledOnPin('9', 'red', ORANGE).wires },
  ),
  variant(
    'RFID reader (RC522)',
    'RFID door lock',
    'Only the white card opens the servo lock; the key fob is refused. Pick the tag in the reader\'s inspector.',
    `// RFID door lock: the allowed card turns the servo latch open for 3 s.
// Select the reader and choose a tag under "Tag on reader" while simulating.
#include <SPI.h>
#include <MFRC522.h>
#include <Servo.h>

MFRC522 rfid(10, 9);   // SDA (SS) on 10, RST on 9
Servo latch;
const byte ALLOWED[4] = {0xA3, 0x5F, 0x12, 0x9C};  // the white card

void setup() {
  Serial.begin(9600);
  SPI.begin();
  rfid.PCD_Init();
  latch.attach(6);
  latch.write(0);   // locked
  Serial.println("Locked. Hold a tag over the reader...");
}

void loop() {
  if (!rfid.PICC_IsNewCardPresent() || !rfid.PICC_ReadCardSerial()) return;
  bool allowed = rfid.uid.size == 4;
  for (byte i = 0; i < 4 && allowed; i++) {
    if (rfid.uid.uidByte[i] != ALLOWED[i]) allowed = false;
  }
  if (allowed) {
    Serial.println("Welcome! Unlocked");
    digitalWrite(LED_BUILTIN, HIGH);
    latch.write(90);
    delay(3000);
    latch.write(0);
    digitalWrite(LED_BUILTIN, LOW);
    Serial.println("Locked");
  } else {
    Serial.println("Access denied");
  }
  rfid.PICC_HaltA();
}
`,
    {
      dropWires: (w) => w[1] === 'rfid1:3.3V',
      parts: [{ id: 'servo1', type: 'servo', rotate: 90, pinAt: ['PWM', 440, 120] }],
      wires: [
        ['uno1:3.3V', 'rfid1:3.3V', RED, [[150, 330], [560, 330], [560, -37]]],
        ['servo1:PWM', 'uno1:6', ORANGE, [[440, -3], [198.5, -3]]],
        ['servo1:V+', 'uno1:5V', RED, [[449.5, 105], [530, 105], [530, 310], [160, 310]]],
        ['servo1:GND', 'uno1:GND.2', BLACK, [[459, 110], [520, 110], [520, 300], [169.5, 300]]],
      ],
    },
  ),
  variant(
    'Relays & power supply',
    'Relay timer',
    'Press the button and the relay switches a 12 V lamp on for five seconds, then off again.',
    `// Relay timer: one press turns the relay (and its 12 V LED) on for 5 s.
// The relay module lets a 5 V Arduino pin switch a separate 12 V circuit.
const int BUTTON_PIN = 12;   // to GND when pressed
const int RELAY_PIN = 7;     // the relay module's IN (active HIGH)
const unsigned long ON_TIME = 5000;

void setup() {
  pinMode(BUTTON_PIN, INPUT_PULLUP);
  pinMode(RELAY_PIN, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  if (digitalRead(BUTTON_PIN) == LOW) {
    Serial.println("Relay on");
    digitalWrite(RELAY_PIN, HIGH);
    for (int s = ON_TIME / 1000; s > 0; s--) {
      Serial.print(s);
      Serial.println(" s left");
      delay(1000);
    }
    digitalWrite(RELAY_PIN, LOW);
    Serial.println("Relay off");
  }
}
`,
    {
      drop: ['ssr1', 'r2', 'led2'],
      dropWires: (w) => w[0] === 'psu1:+' && w[1] === 'ssr1:L1',
      parts: [{ id: 'btn1', type: 'pushbutton', props: { color: 'green' }, pinAt: ['1.l', 250, -60] }],
      wires: [
        ['uno1:12', 'btn1:1.l', GREEN, [[134.5, -60]]],
        ['btn1:2.r', 'uno1:GND.1', BLACK, [[330, -41], [330, -80], [115.5, -80]]],
      ],
    },
  ),
  variant(
    'Transistor switch',
    'Transistor fan',
    'A transistor lets a PWM pin run a DC motor fan, speeding it up and slowing it down; a diode protects it.',
    `// Transistor fan: an Arduino pin can only give about 20 mA, far too little
// for a motor. A transistor switches the motor's bigger current instead,
// and PWM on its base sets the speed. The diode across the motor soaks up
// the voltage spike the motor makes when it is switched off.
const int FAN_PIN = 9;   // PWM pin, through 1 kOhm to the transistor's base

void setup() {
  pinMode(FAN_PIN, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  Serial.println("Speeding up");
  for (int speed = 0; speed <= 255; speed += 5) {
    analogWrite(FAN_PIN, speed);
    delay(60);
  }
  delay(1500);
  Serial.println("Slowing down");
  for (int speed = 255; speed >= 0; speed -= 5) {
    analogWrite(FAN_PIN, speed);
    delay(60);
  }
  delay(1500);
}
`,
    {
      drop: ['r2', 'led1'],
      parts: [
        { id: 'motor1', type: 'dc-motor', props: { attachment: 'fan' }, pinAt: ['-', 400, -40] },
        { id: 'd1', type: 'diode', rotate: 270, pinAt: ['C', 470, -10] },
      ],
      wires: [
        ['q1:C', 'd1:A', YELLOW, [[369.6, 75], [470, 75]]],
        ['motor1:-', 'd1:A', YELLOW, [[400, 38]]],
        ['motor1:+', 'd1:C', RED, [[419.2, -10]]],
        ['d1:C', 'uno1:5V', RED, [[490, -10], [490, 235], [160, 235]]],
      ],
    },
  ),
  {
    name: 'DIP switch binary',
    description: 'Eight DIP switches make an 8-bit binary number; the Serial Monitor shows it in decimal and binary.',
    code: `// DIP switch binary: each switch is one bit of a number from 0 to 255.
// Switch 1 (left) is the highest bit, switch 8 (right) the lowest.
// A switch that is ON connects its pin to GND, so ON reads LOW.
// Click the switches while the simulation runs.
const int SWITCH_PINS[8] = {9, 8, 7, 6, 5, 4, 3, 2};  // switches 1..8

void setup() {
  for (int i = 0; i < 8; i++) pinMode(SWITCH_PINS[i], INPUT_PULLUP);
  Serial.begin(9600);
}

void loop() {
  static int last = -1;
  int value = 0;
  for (int i = 0; i < 8; i++) {
    value = value * 2 + (digitalRead(SWITCH_PINS[i]) == LOW ? 1 : 0);
  }
  if (value != last) {
    last = value;
    Serial.print(value);
    Serial.print("  = 0b");
    for (int bit = 7; bit >= 0; bit--) Serial.print(bitRead(value, bit));
    Serial.println();
  }
  delay(20);
}
`,
    parts: [
      { id: 'uno1', type: 'arduino-uno', x: 0, y: 0 },
      { id: 'dip1', type: 'dip-switch-8', pinAt: ['1a', 163, -40] },
    ],
    wires: [
      ...['9', '8', '7', '6', '5', '4', '3', '2'].map((pin, i): Wire =>
        [`dip1:${i + 1}a`, `uno1:${pin}`, [YELLOW, GREEN][i % 2], [[163 + 9.6 * i, -20], [unoPin(0, 0, pin)[0], -20]]]),
      ...[1, 2, 3, 4, 5, 6, 7].map((i): Wire => [`dip1:${i}b`, `dip1:${i + 1}b`, BLACK, [[163 + 9.6 * (i - 1), -100], [163 + 9.6 * i, -100]]]),
      ['dip1:1b', 'uno1:GND.1', BLACK, [[163, -100], [115.5, -100]]],
    ],
  },
  {
    name: 'Voltage divider',
    description: 'Two resistors split a 9 V battery\'s voltage; the voltmeter shows the lower resistor\'s share (no Arduino).',
    code: `// This circuit has no Arduino: it runs on the 9 V battery alone.
// Two resistors in series share the battery's voltage in proportion to
// their values: Vout = 9 V x R2 / (R1 + R2) = 9 x 4.7k / 14.7k = about 2.88 V.
// Change R1 or R2 in the inspector and watch the voltmeter while simulating.
void setup() {}
void loop() {}
`,
    parts: [
      { id: 'bat1', type: 'battery-9v', x: 0, y: 0 },
      { id: 'r1', type: 'resistor', rotate: 90, props: { value: 10000 }, pinAt: ['1', 120, -80], meter: true },
      { id: 'r2', type: 'resistor', rotate: 90, props: { value: 4700 }, pinAt: ['1', 120, -21.2] },
      { id: 'meter1', type: 'voltmeter', x: 200, y: -40 },
    ],
    wires: [
      ['bat1:+', 'r1:1', RED, [[18.4, -80]]],
      ['r2:2', 'bat1:-', BLACK, [[120, 50], [70, 50], [70, -10], [37.6, -10]]],
      ['meter1:V', 'r1:2', RED, [[276.8, 140], [330, 140], [330, -60], [140, -60], [140, -21.2]]],
      ['meter1:COM', 'r2:2', BLACK, [[238.4, 155], [120, 155]]],
    ],
  },
);

/**
 * The Examples menu: examples sorted by the component they show off. An example can sit under
 * several components. `section` starts a new heading in the menu.
 */
// ------------------------------------------------------------ ATtiny chips

EXAMPLES.push({
  name: 'ATtiny85 blink',
  description: 'An ATtiny85 on a breadboard blinks an LED, powered by a 3 V coin cell: no Arduino board needed.',
  code: `// ATtiny85 blink. The chip runs on its own, powered by a 3 V coin cell
// (anything from 1.8 to 5.5 V will do), at 8 MHz from its internal clock.
// Pin numbers are the PBx numbers: pin 1 is PB1, physical pin 6,
// which ATTinyCore also calls LED_BUILTIN.
const int LED_PIN = 1;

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
    { id: 'bat1', type: 'battery-coin', x: 0, y: 60 },
    { id: 'breadboard1', type: 'breadboard-half', x: 100, y: 0 },
    { id: 'ic1', type: 'attiny85', on: ['VCC', 'breadboard1', 'e10'] },
    { id: 'r1', type: 'resistor', rotate: 90, props: { value: 220 }, on: ['1', 'breadboard1', 'b18'] },
    { id: 'led1', type: 'led', rotate: 180, props: { color: 'red' }, on: ['A', 'breadboard1', 'g18'] },
  ],
  wires: [
    ['bat1:+', 'breadboard1:tp.1', RED, [[14.4, 125], [-6, 125], [-6, 24]]],
    ['bat1:-', 'breadboard1:bn.1', BLACK, [[33.6, 177.6]]],
    ['breadboard1:a10', 'breadboard1:tp.10', RED],
    ['breadboard1:j13', 'breadboard1:bn.13', BLACK],
    ['breadboard1:a12', 'breadboard1:a18', ORANGE],
    ['breadboard1:f19', 'breadboard1:bn.21', BLACK, [[306.4, 110.4]]],
  ],
});

EXAMPLES.push({
  name: 'ATtiny85 knob dimmer',
  description: 'Turn the knob and an ATtiny85 dims an LED with PWM, printing the reading over its software Serial.',
  code: `// ATtiny85 dimmer: the knob on A1 (PB2, physical pin 7) sets the
// brightness of the LED on PB4 (physical pin 3) with analogWrite().
//
// The ATtiny85 has no serial port, so ATTinyCore sends Serial in software:
// TX is PB0 (physical pin 5) and RX is PB1 (pin 6). On a real chip you
// would read it with a USB-serial adapter; here the Serial Monitor shows it.
// Type a number from 0 to 1023 to set the brightness instead of the knob.
const int KNOB = A1;    // PB2
const int LED_PIN = 4;  // PB4, PWM

int manual = -1;  // set from the Serial Monitor

void setup() {
  pinMode(LED_PIN, OUTPUT);
  Serial.begin(9600);
  Serial.println("ATtiny85 dimmer");
}

void loop() {
  if (Serial.available()) {
    manual = Serial.parseInt();
    while (Serial.available()) Serial.read();  // drop the rest of the line
    Serial.print("Set to ");
    Serial.println(manual);
  }
  int level = analogRead(KNOB);
  if (manual >= 0) level = manual;
  analogWrite(LED_PIN, level / 4);
  Serial.print("Level: ");
  Serial.println(level);
  delay(500);
}
`,
  parts: [
    { id: 'bat1', type: 'battery-aa', props: { cells: 3 }, x: 0, y: 60 },
    { id: 'breadboard1', type: 'breadboard-half', x: 100, y: 0 },
    { id: 'ic1', type: 'attiny85', on: ['VCC', 'breadboard1', 'e10'] },
    { id: 'pot1', type: 'potentiometer', x: 171.4, y: -90 },
    { id: 'r1', type: 'resistor', rotate: 90, props: { value: 220 }, on: ['1', 'breadboard1', 'e18'] },
    { id: 'led1', type: 'led', props: { color: 'yellow' }, on: ['A', 'breadboard1', 'd18'] },
  ],
  wires: [
    ['bat1:+', 'breadboard1:tp.1', RED, [[9.8, 24]]],
    ['bat1:-', 'breadboard1:bn.1', BLACK, [[19.4, 40], [90, 40], [90, 177.6]]],
    ['breadboard1:tn.29', 'breadboard1:bn.29', BLACK, [[402, 14.4], [402, 177.6]]],
    ['breadboard1:a10', 'breadboard1:tp.10', RED],
    ['breadboard1:j13', 'breadboard1:bn.13', BLACK],
    ['breadboard1:j12', 'breadboard1:j18', ORANGE],
    ['breadboard1:e17', 'breadboard1:tn.14', BLACK, [[244, 81.6]]],
    ['pot1:SIG', 'breadboard1:a11', GREEN],
    ['pot1:VCC', 'breadboard1:tp.13', RED, [[220.4, -3], [229.6, -3]]],
    ['pot1:GND', 'breadboard1:tn.9', BLACK, [[200.4, 4], [191.2, 4]]],
  ],
});

EXAMPLES.push({
  name: 'ATtiny85 OLED display',
  description: 'An ATtiny85 drives a 128×64 OLED over I²C with the Tiny4kOLED library: text, its uptime and a bouncing block.',
  code: `// ATtiny85 + SSD1306 OLED. The ATtiny85 has no I²C hardware, but its USI
// (Universal Serial Interface) does the job: SDA is PB0 (physical pin 5)
// and SCL is PB2 (physical pin 7). ATTinyCore's Wire library uses it.
//
// The Adafruit SSD1306 library needs a 1 KB screen buffer and the chip has
// only 512 bytes of RAM, so this sketch uses Tiny4kOLED, which writes
// straight to the display instead.
#include <Tiny4kOLED.h>

int pos = 0;   // left edge of the bouncing block
int step = 4;

void setup() {
  // 128x64 screen, the right way up ("r" = rotated init sequence)
  oled.begin(128, 64, sizeof(tiny4koled_init_128x64r), tiny4koled_init_128x64r);
  oled.clear();
  oled.on();
  oled.setFont(FONT8X16);
  oled.setCursor(32, 0);   // x in pixels, y in 8-pixel pages
  oled.print(F("ATtiny85"));
  oled.setFont(FONT6X8);
  oled.setCursor(13, 2);
  oled.print(F("OLED over USI I2C"));
}

void loop() {
  // Uptime in seconds, in the big font
  oled.setFont(FONT8X16);
  oled.setCursor(0, 4);
  oled.print(F("Up: "));
  oled.print(millis() / 1000);
  oled.print(F(" s"));
  oled.clearToEOL();

  // A block bouncing along the bottom page: one byte is 8 pixels tall
  oled.setCursor(0, 7);
  oled.startData();
  for (int x = 0; x < 128; x++) {
    oled.sendData(x >= pos && x < pos + 16 ? 0x3C : 0x00);
  }
  oled.endData();
  pos += step;
  if (pos <= 0 || pos >= 112) step = -step;
  delay(20);
}
`,
  parts: [
    { id: 'bat1', type: 'battery-aa', props: { cells: 3 }, x: 0, y: 60 },
    { id: 'breadboard1', type: 'breadboard-half', x: 100, y: 0 },
    { id: 'ic1', type: 'attiny85', on: ['VCC', 'breadboard1', 'e10'] },
    { id: 'oled1', type: 'oled-ssd1306', x: 239.2, y: 215, props: { color: 'white', address: '0x3C' } },
  ],
  wires: [
    ['bat1:+', 'breadboard1:tp.1', RED, [[9.8, 24]]],
    ['bat1:-', 'breadboard1:bn.1', BLACK, [[19.4, 40], [90, 40], [90, 177.6]]],
    ['breadboard1:tp.29', 'breadboard1:bp.29', RED, [[395, 24], [395, 168]]],
    ['breadboard1:a10', 'breadboard1:tp.10', RED],
    ['breadboard1:j13', 'breadboard1:bn.13', BLACK],
    ['oled1:GND', 'breadboard1:bn.20', BLACK],
    ['oled1:VCC', 'breadboard1:bp.21', RED],
    ['oled1:SDA', 'breadboard1:a13', BLUE, [[325.6, 205], [414, 205], [414, -10], [229.6, -10]]],
    ['oled1:SCL', 'breadboard1:a11', YELLOW, [[316, 198], [423.6, 198], [423.6, -19.6], [210.4, -19.6]]],
  ],
});

EXAMPLES.push({
  name: 'ATtiny84 pedestrian crossing',
  description: 'An ATtiny84 runs a traffic light: press the button and it turns red so pedestrians can cross.',
  code: `// Pedestrian crossing on an ATtiny84, powered by three AA cells (4.5 V).
// ATTinyCore numbers the pins clockwise: 0-7 are PA0-PA7 and
// 8, 9, 10 are PB2, PB1, PB0. See the pin labels on the chip.
const int RED_LED = 5;     // PA5, physical pin 8
const int YELLOW_LED = 4;  // PA4, physical pin 9
const int GREEN_LED = 3;   // PA3, physical pin 10
const int BUTTON = 10;     // PB0, physical pin 2, to GND when pressed

void light(int pin) {
  digitalWrite(RED_LED, pin == RED_LED);
  digitalWrite(YELLOW_LED, pin == YELLOW_LED);
  digitalWrite(GREEN_LED, pin == GREEN_LED);
}

void setup() {
  pinMode(RED_LED, OUTPUT);
  pinMode(YELLOW_LED, OUTPUT);
  pinMode(GREEN_LED, OUTPUT);
  pinMode(BUTTON, INPUT_PULLUP);
  light(GREEN_LED);
}

void loop() {
  if (digitalRead(BUTTON) == LOW) {  // someone wants to cross
    delay(1000);
    light(YELLOW_LED);
    delay(2000);
    light(RED_LED);                   // cars stop, pedestrians walk
    delay(5000);
    for (int i = 0; i < 4; i++) {     // nearly time to go again
      digitalWrite(YELLOW_LED, HIGH);
      delay(300);
      digitalWrite(YELLOW_LED, LOW);
      delay(300);
    }
    light(GREEN_LED);
  }
}
`,
  parts: [
    { id: 'bat1', type: 'battery-aa', props: { cells: 3 }, x: 0, y: 60 },
    { id: 'breadboard1', type: 'breadboard-half', x: 100, y: 0 },
    { id: 'ic1', type: 'attiny84', on: ['GND', 'breadboard1', 'e5'] },
    { id: 'r1', type: 'resistor', rotate: 90, props: { value: 220 }, on: ['1', 'breadboard1', 'b14'] },
    { id: 'r2', type: 'resistor', rotate: 90, props: { value: 220 }, on: ['1', 'breadboard1', 'b18'] },
    { id: 'r3', type: 'resistor', rotate: 90, props: { value: 220 }, on: ['1', 'breadboard1', 'b22'] },
    { id: 'led1', type: 'led', rotate: 180, props: { color: 'red' }, on: ['A', 'breadboard1', 'g14'] },
    { id: 'led2', type: 'led', rotate: 180, props: { color: 'yellow' }, on: ['A', 'breadboard1', 'g18'] },
    { id: 'led3', type: 'led', rotate: 180, props: { color: 'green' }, on: ['A', 'breadboard1', 'g22'] },
    { id: 'btn1', type: 'pushbutton', rotate: 90, props: { color: 'blue' }, on: ['1.l', 'breadboard1', 'a28'] },
  ],
  wires: [
    ['bat1:+', 'breadboard1:tp.1', RED, [[9.8, 24]]],
    ['bat1:-', 'breadboard1:bn.1', BLACK, [[19.4, 40], [90, 40], [90, 177.6]]],
    ['breadboard1:tp.29', 'breadboard1:bp.29', RED, [[395, 24], [395, 168]]],
    ['breadboard1:tn.29', 'breadboard1:bn.29', BLACK, [[402, 14.4], [402, 177.6]]],
    ['breadboard1:a5', 'breadboard1:tn.5', BLACK],
    ['breadboard1:j5', 'breadboard1:bp.5', RED],
    ['breadboard1:a11', 'breadboard1:a14', ORANGE, [[210.4, -8], [239.2, -8]]],
    ['breadboard1:a10', 'breadboard1:a18', YELLOW, [[200.8, -16], [277.6, -16]]],
    ['breadboard1:a9', 'breadboard1:a22', GREEN, [[191.2, -24], [316, -24]]],
    ['breadboard1:f15', 'breadboard1:bn.16', BLACK, [[258.4, 110.4]]],
    ['breadboard1:f19', 'breadboard1:bn.20', BLACK, [[296.8, 110.4]]],
    ['breadboard1:f23', 'breadboard1:bn.25', BLACK, [[344.8, 110.4]]],
    ['breadboard1:j6', 'breadboard1:j28', BLUE, [[162.4, 195], [373.6, 195]]],
    ['breadboard1:j26', 'breadboard1:bn.26', BLACK],
  ],
});

// ------------------------------------------------------------ Mains (AC)

EXAMPLES.push(
  {
    name: 'AC lamp on a relay',
    description: 'A button switches a mains light bulb on and off through a relay module.',
    code: `// A 5 V pin can't switch a mains bulb, but it can switch a relay. The
// relay's contacts (COM and NO) sit in the bulb's live wire, and nothing
// connects the mains side to the Arduino side.
//
// SIMULATION ONLY: mains voltage can kill. Don't build this without
// someone qualified to work on mains wiring.
const int BUTTON_PIN = 12;   // to GND when pressed
const int RELAY_PIN = 7;     // the relay module's IN (active HIGH)

bool lampOn = false;
int lastButton = HIGH;

void setup() {
  pinMode(BUTTON_PIN, INPUT_PULLUP);
  pinMode(RELAY_PIN, OUTPUT);
  Serial.begin(9600);
  Serial.println("Press the button to switch the lamp");
}

void loop() {
  int button = digitalRead(BUTTON_PIN);
  if (button == LOW && lastButton == HIGH) {   // just pressed
    lampOn = !lampOn;
    digitalWrite(RELAY_PIN, lampOn ? HIGH : LOW);
    Serial.println(lampOn ? "Lamp on" : "Lamp off");
    delay(50);                                 // skip the contact bounce
  }
  lastButton = button;
}
`,
    parts: [
      { id: 'uno1', type: 'arduino-uno', x: 0, y: 0 },
      { id: 'btn1', type: 'pushbutton', props: { color: 'green' }, pinAt: ['1.l', 200, -75] },
      { id: 'relay1', type: 'relay-module', pinAt: ['IN', 340, 130] },
      { id: 'outlet1', type: 'ac-outlet', pinAt: ['L', 540, 60] },
      { id: 'lamp1', type: 'ac-lamp', pinAt: ['L', 540, 240], meter: true, meterOffset: [-248, 72] },
    ],
    wires: [
      ['uno1:12', 'btn1:1.l', GREEN, [[134.5, -75]]],
      ['btn1:2.r', 'uno1:GND.1', BLACK, [[280, -56], [280, -100], [115.5, -100]]],
      ['uno1:7', 'relay1:IN', GREEN, [[189, -20], [300, -20], [300, 130]]],
      ['uno1:5V', 'relay1:VCC', RED, [[160, 225], [310, 225], [310, 110.8]]],
      ['uno1:GND.2', 'relay1:GND', BLACK, [[169.5, 215], [320, 215], [320, 120.4]]],
      ['outlet1:L', 'relay1:COM', BROWN, [[540, 85], [470, 85], [470, 120.4]]],
      ['relay1:NO', 'lamp1:L', BROWN, [[470, 130], [470, 265], [540, 265]]],
      ['outlet1:N', 'lamp1:N', BLUE, [[568.8, 85], [625, 85], [625, 265], [559.2, 265]]],
    ],
  },
  {
    name: 'AC fan thermostat (SSR)',
    description: 'A temperature sensor runs a mains fan through an AC solid-state relay, straight from an Arduino pin.',
    code: `// Fan thermostat: the solid-state relay (SSR) needs only a few mA, so an
// Arduino pin drives its input directly. Inside, light links the input to
// the mains side, so the two stay separate.
//
// While it runs, click the sensor and drag its temperature above 28.
//
// SIMULATION ONLY: mains voltage can kill. Don't build this without
// someone qualified to work on mains wiring.
const int SSR_PIN = 8;
const float FAN_ON = 28.0;    // switches on above this...
const float FAN_OFF = 26.0;   // ...and off below this, so it doesn't flicker

bool fan = false;

void setup() {
  pinMode(SSR_PIN, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  // 10k NTC thermistor (beta 3950) with a 10k resistor
  int raw = constrain(analogRead(A0), 1, 1022);
  float celsius = 1.0 / (log(1.0 / (1023.0 / raw - 1.0)) / 3950.0 + 1.0 / 298.15) - 273.15;

  if (celsius > FAN_ON) fan = true;
  if (celsius < FAN_OFF) fan = false;
  digitalWrite(SSR_PIN, fan ? HIGH : LOW);

  Serial.print(celsius, 1);
  Serial.println(fan ? " C  fan ON" : " C  fan off");
  delay(500);
}
`,
    parts: [
      { id: 'uno1', type: 'arduino-uno', x: 0, y: 0 },
      { id: 'ntc1', type: 'ntc-temperature', x: -210, y: 80, props: { temperature: 32 } },
      { id: 'ssr1', type: 'ac-ssr', pinAt: ['IN+', 340, 60] },
      { id: 'outlet1', type: 'ac-outlet', pinAt: ['L', 540, 20] },
      { id: 'motor1', type: 'ac-motor', pinAt: ['L', 540, 220], meter: true, meterOffset: [-268, 75] },
    ],
    wires: [
      ['ntc1:GND', 'uno1:GND.2', BLACK, [[-55, 106.2], [-55, 225], [169.5, 225]]],
      ['ntc1:VCC', 'uno1:5V', RED, [[-65, 115.8], [-65, 235], [160, 235]]],
      ['ntc1:OUT', 'uno1:A0', GREEN, [[-45, 125.5], [-45, 245], [208, 245]]],
      ['uno1:8', 'ssr1:IN+', ORANGE, [[173, -25], [340, -25]]],
      ['uno1:GND.1', 'ssr1:IN-', BLACK, [[115.5, -40], [359.2, -40]]],
      ['outlet1:L', 'ssr1:L1', BROWN, [[540, 35], [378.4, 35]]],
      ['ssr1:L2', 'motor1:L', BROWN, [[397.6, 47], [460, 47], [460, 240], [540, 240]]],
      ['outlet1:N', 'motor1:N', BLUE, [[568.8, 35], [625, 35], [625, 240], [559.2, 240]]],
    ],
  },
  {
    name: 'AC light dimmer (TRIAC)',
    description: 'A knob dims a mains light bulb with a TRIAC dimmer module, timed from its zero-crossing signal.',
    code: `// Mains dimmer using phase control. The module's ZC output goes HIGH each
// time the mains voltage crosses zero. The sketch then waits before it pulses
// GATE, which switches the bulb on for the rest of that half cycle:
//   short wait = bright, long wait = dim.
//
// While it runs, turn the knob: it starts at zero, with the lamp off.
// Timer 1 does the waiting, so the timing stays exact whatever loop() does.
//
// SIMULATION ONLY: mains voltage can kill. Don't build this without
// someone qualified to work on mains wiring.
const int ZC_PIN = 2;     // must be an interrupt pin (2 or 3 on the Uno)
const int GATE_PIN = 3;
const int KNOB_PIN = A0;

const long HALF_CYCLE = 8333;   // microseconds at 60 Hz; use 10000 at 50 Hz
const long SHORTEST = 500;      // ZC rises just before the crossing itself
const long LONGEST = HALF_CYCLE - 1000;

volatile unsigned int waitTime = LONGEST;   // microseconds
volatile bool lampOn = false;

void zeroCross() {
  TCNT1 = 0;                        // start timing this half cycle
  OCR1A = waitTime * 2;             // the timer counts half microseconds
  OCR1B = waitTime * 2 + 200;       // the pulse lasts 100 microseconds
}

ISR(TIMER1_COMPA_vect) {
  if (lampOn) digitalWrite(GATE_PIN, HIGH);   // fire the triac
}

ISR(TIMER1_COMPB_vect) {
  digitalWrite(GATE_PIN, LOW);      // it stays on until the next crossing
}

void setup() {
  pinMode(GATE_PIN, OUTPUT);
  pinMode(ZC_PIN, INPUT);
  Serial.begin(9600);

  noInterrupts();
  TCCR1A = 0;
  TCCR1B = _BV(CS11);                    // 16 MHz / 8 = 2 counts per microsecond
  TIMSK1 = _BV(OCIE1A) | _BV(OCIE1B);
  interrupts();
  attachInterrupt(digitalPinToInterrupt(ZC_PIN), zeroCross, RISING);
}

void loop() {
  int knob = analogRead(KNOB_PIN);
  unsigned int wait = map(knob, 0, 1023, LONGEST, SHORTEST);

  noInterrupts();           // waitTime has two bytes: change both together
  waitTime = wait;
  lampOn = knob > 10;       // fully off at the end of the knob's travel
  interrupts();

  Serial.print("Knob ");
  Serial.print(map(knob, 0, 1023, 0, 100));
  Serial.print("%  wait ");
  Serial.print(wait);
  Serial.println(" us");
  delay(300);
}
`,
    parts: [
      { id: 'uno1', type: 'arduino-uno', x: 0, y: 0 },
      { id: 'pot1', type: 'potentiometer', x: -150, y: 90 },
      { id: 'dimmer1', type: 'ac-dimmer', pinAt: ['GATE', 350, 110.8] },
      { id: 'outlet1', type: 'ac-outlet', pinAt: ['L', 540, 20] },
      { id: 'lamp1', type: 'ac-lamp', pinAt: ['L', 540, 290], meter: true, meterOffset: [-190, 12] },
    ],
    wires: [
      ['uno1:3', 'dimmer1:GATE', ORANGE, [[227.4, -30], [330, -30], [330, 110.8]]],
      ['uno1:2', 'dimmer1:ZC', GREEN, [[237, -20], [320, -20], [320, 120.4]]],
      ['uno1:GND.3', 'dimmer1:GND', BLACK, [[179, 215], [310, 215], [310, 130]]],
      ['uno1:5V', 'dimmer1:VCC', RED, [[160, 255], [320, 255], [320, 139.6]]],
      ['pot1:VCC', 'uno1:5V', RED, [[-101, 225], [160, 225]]],
      ['pot1:SIG', 'uno1:A0', GREEN, [[-111, 245], [208, 245]]],
      ['pot1:GND', 'uno1:GND.2', BLACK, [[-121, 235], [169.5, 235]]],
      ['outlet1:L', 'dimmer1:L', BROWN, [[540, 96.4]]],
      ['outlet1:N', 'dimmer1:N', BLUE, [[568.8, 115.6]]],
      ['dimmer1:OUT-L', 'lamp1:L', BROWN, [[495, 134.8], [495, 315], [540, 315]]],
      ['dimmer1:OUT-N', 'lamp1:N', BLUE, [[485, 154], [485, 325], [559.2, 325]]],
    ],
  },
  {
    name: 'AC-coil relay (no Arduino)',
    description: 'A mains switch works a relay with an AC coil, which swaps power between two bulbs.',
    code: `// This circuit needs no Arduino: press Start Simulation, then click the
// red switch.
//
// The switch feeds mains voltage to the relay's coil (A1 and A2). With the
// coil on, COM connects to NO and the LED bulb lights; with it off, COM
// connects to NC and the incandescent bulb lights.

void setup() {}
void loop() {}
`,
    parts: [
      { id: 'outlet1', type: 'ac-outlet', pinAt: ['L', 60, 140] },
      { id: 'switch1', type: 'ac-switch', pinAt: ['1', 140, 230] },
      { id: 'relay1', type: 'ac-relay', pinAt: ['A1', 270, 230], meter: true, meterOffset: [-110, -110] },
      { id: 'lamp1', type: 'ac-lamp', pinAt: ['L', 460, 130], props: { kind: 'incandescent', watts: '60' } },
      { id: 'lamp2', type: 'ac-lamp', pinAt: ['L', 460, 330], props: { kind: 'led', watts: '10' } },
    ],
    wires: [
      ['outlet1:L', 'switch1:1', BROWN, [[60, 230]]],
      ['switch1:2', 'relay1:A1', BROWN],
      ['outlet1:N', 'relay1:A2', BLUE, [[88.8, 170], [120, 170], [120, 290], [250, 290], [250, 249.2]]],
      ['outlet1:L', 'relay1:COM', BROWN, [[60, 310], [400, 310], [400, 239.6]]],
      ['relay1:NC', 'lamp1:L', BROWN, [[410, 230], [410, 150], [460, 150]]],
      ['relay1:NO', 'lamp2:L', BROWN, [[385, 249.2], [385, 350], [460, 350]]],
      ['outlet1:N', 'lamp1:N', BLUE, [[88.8, 160], [479.2, 160]]],
      ['lamp1:N', 'lamp2:N', BLUE, [[479.2, 160], [540, 160], [540, 350], [479.2, 350]]],
    ],
  },
);

export interface ExampleGroup {
  section?: string;
  name: string;
  examples: string[];
}

export const EXAMPLE_GROUPS: ExampleGroup[] = [
  { section: 'Lights', name: 'LEDs', examples: ['Blink', 'Fade (PWM)', 'Nano on a breadboard'] },
  { name: 'RGB LEDs', examples: ['RGB color mixer', 'RGB color cycle'] },
  { name: 'LED bar graph', examples: ['LED bar graph level', 'Bar graph scanner'] },
  { name: 'LED strips (WS2812)', examples: ['RGB LED strip (WS2812)', 'LED strip level meter'] },
  { section: 'Displays', name: '7-segment displays', examples: ['7-segment counter', '7-segment dice', '4-digit stopwatch'] },
  { name: 'LCD 16×2', examples: ['LCD Hello World', 'LCD thermometer'] },
  { name: 'OLED display', examples: ['OLED display', 'Joystick sketchpad'] },
  { section: 'Inputs', name: 'Buttons & switches', examples: ['Button', 'Button toggle', 'DIP switch binary'] },
  { name: 'Potentiometers', examples: ['Potentiometer + Serial', 'Servo knob', 'RGB color mixer', 'LED bar graph level'] },
  { name: 'Joystick', examples: ['Joystick servo control', 'Joystick sketchpad'] },
  { name: 'Keypad', examples: ['Matrix keypad', 'Keypad door lock'] },
  { name: 'IR remote', examples: ['IR remote', 'IR remote dimmer'] },
  { name: 'RFID reader', examples: ['RFID reader (RC522)', 'RFID door lock'] },
  { section: 'Sensors', name: 'Light sensors', examples: ['Light sensor', 'Night light'] },
  { name: 'Temperature sensor', examples: ['LCD thermometer', 'Temperature alarm'] },
  { name: 'Ultrasonic sensor', examples: ['Ultrasonic distance', 'Parking sensor'] },
  { name: 'Motion & tilt sensors', examples: ['Motion alarm', 'Tilt alarm'] },
  { section: 'Sound & motion', name: 'Buzzer', examples: ['Melody', 'Parking sensor', 'Motion alarm', 'Temperature alarm'] },
  { name: 'Servo motors', examples: ['Servo sweep', 'Servo knob', 'Joystick servo control', 'Keypad door lock', 'RFID door lock'] },
  { name: 'DC motors', examples: ['DC motor (TA6586)', 'Motor speed knob', 'Transistor fan'] },
  { name: 'Stepper motors', examples: ['Stepper motor (A4988)', 'Stepper knob'] },
  { section: 'Power & circuits', name: 'Relays', examples: ['Relays & power supply', 'Relay timer', 'AC lamp on a relay', 'AC-coil relay (no Arduino)'] },
  { name: 'Mains (AC)', examples: ['AC lamp on a relay', 'AC light dimmer (TRIAC)', 'AC fan thermostat (SSR)', 'AC-coil relay (no Arduino)'] },
  { name: 'Transistors', examples: ['Transistor switch', 'Transistor fan'] },
  { name: 'Chips (555, 74HC595)', examples: ['Shift register (74HC595)', 'Shift register chaser', '555 blinker (no Arduino)'] },
  { name: 'Capacitors', examples: ['Capacitor fade (no Arduino)', '555 blinker (no Arduino)'] },
  { name: 'Power & converters', examples: ['Buck & boost converters (no Arduino)', 'Relays & power supply', 'Voltage divider'] },
  { name: 'Measuring tools', examples: ['Oscilloscope & voltmeter', 'Voltage divider', 'Buck & boost converters (no Arduino)'] },
  { section: 'Microcontrollers', name: 'ATtiny chips', examples: ['ATtiny85 blink', 'ATtiny85 knob dimmer', 'ATtiny85 OLED display', 'ATtiny84 pedestrian crossing'] },
];

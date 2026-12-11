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
];

# Arduino Sim Lab

A browser-based Arduino simulator that runs in Docker. You build circuits by dragging parts onto a canvas and wiring them, the way Tinkercad Circuits works. You write the sketch in a code editor and run it on an emulated ATmega328P (Arduino Uno or Nano), or on a bare ATtiny85 or ATtiny84 chip.

![The editor running the Button example: parts palette, circuit canvas, code editor and Serial Monitor](https://raw.githubusercontent.com/ftb28064212/Arduino-docker/screenshots/screenshots/overview.png?v=1e1eae8)

- **Real firmware.** Sketches are compiled with the official `arduino-cli` and AVR toolchain inside the container. The resulting `.hex` runs instruction by instruction in the browser on [avr8js](https://github.com/wokwi/avr8js), with its timers, PWM, ADC, USART and interrupts.
- **Electrical simulation.** Wires, breadboard strips and every part are combined into a circuit, and a nodal-analysis solver works out the voltages over time, including capacitors charging and transistors switching. A missing pull-up, a wrong resistor or a backwards LED behaves the way it would on a real bench. So does a missing ground: a module, sensor or potentiometer powered from its own supply only exchanges signals with the Arduino when its supply's ground is wired to the Arduino's GND. Without it, the pins read as unconnected and a ⚠ warning names them. Parts that are overloaded (an LED without a resistor, a transistor without a base resistor, a reversed electrolytic capacitor) show a ⚠ warning. While the simulation runs, hover over any pin to read its voltage, or turn on a part's **meter**: a small window next to it with its live voltage, current or resistance.
- **With or without an Arduino.** Circuits powered only by a battery or the bench power supply simulate too.
- **Drag and drop editor.** Parts come from a palette. Their legs snap into breadboard holes (and into each other), and wires are drawn pin to pin with bend points. You can rotate, duplicate, undo/redo, zoom and pan.
- **Code editor.** CodeMirror with C++ highlighting. Compiler errors are underlined inline, and there are a Serial Monitor (with input) and a library manager.

## Screenshots

### Building circuits

| | |
|---|---|
| ![An Arduino Nano plugged into a breadboard, blinking an LED](https://raw.githubusercontent.com/ftb28064212/Arduino-docker/screenshots/screenshots/nano-breadboard.png?v=1e1eae8) | ![Three breadboards snapped together, with the Un-snap button in the selected board's panel](https://raw.githubusercontent.com/ftb28064212/Arduino-docker/screenshots/screenshots/breadboards-snapped.png?v=1e1eae8) |
| **Nano on a breadboard:** the Nano's pins plug straight into the holes. | **Snapped breadboards:** boards lock together and move as one; **Un-snap** separates one, keeping its parts and wires. |
| ![An ATtiny85 on a breadboard powered by AA cells, dimming an LED from a knob, with its Serial output shown](https://raw.githubusercontent.com/ftb28064212/Arduino-docker/screenshots/screenshots/attiny85.png?v=1e1eae8) | ![An ATtiny84 running a pedestrian crossing with three LEDs and a button](https://raw.githubusercontent.com/ftb28064212/Arduino-docker/screenshots/screenshots/attiny84.png?v=1e1eae8) |
| **ATtiny85:** a bare chip on a breadboard, powered by AA cells; its software Serial shows in the Serial Monitor. | **ATtiny84:** a pedestrian crossing traffic light with a button. |
| ![An ATtiny85 driving a 128×64 OLED display over I²C, showing its uptime](https://raw.githubusercontent.com/ftb28064212/Arduino-docker/screenshots/screenshots/attiny85-oled.png?v=1e1eae8) | |
| **ATtiny85 with an OLED:** the chip's USI drives the display over I²C, with the Tiny4kOLED library. | |

### Measuring and debugging

| | |
|---|---|
| ![Hovering the transistor's base pin shows 0.72 V](https://raw.githubusercontent.com/ftb28064212/Arduino-docker/screenshots/screenshots/voltage-probe.png?v=1e1eae8) | ![A buck and a boost converter fed from a 9 V battery, with meter windows showing voltages and currents](https://raw.githubusercontent.com/ftb28064212/Arduino-docker/screenshots/screenshots/converters-meters.png?v=1e1eae8) |
| **Voltage probe:** hover over any pin while simulating to read its voltage. | **Meters:** small windows beside each part show its live voltage, current and power. |
| ![A two-channel oscilloscope showing a PWM signal and a tone, and a voltmeter reading the PWM average](https://raw.githubusercontent.com/ftb28064212/Arduino-docker/screenshots/screenshots/oscilloscope.png?v=1e1eae8) | ![The pin activity window beside the RGB color mixer, showing three PWM outputs and three analog inputs](https://raw.githubusercontent.com/ftb28064212/Arduino-docker/screenshots/screenshots/pin-activity.png?v=1e1eae8) |
| **Oscilloscope and voltmeter:** the scope shows pin 9's PWM and a 1 kHz tone; the voltmeter reads the PWM average. | **Pin activity:** a window listing what every Arduino pin is doing, with PWM duty, frequency and analog voltages. |

### Displays and lights

| | |
|---|---|
| ![A 16×2 LCD showing the temperature read from an NTC sensor](https://raw.githubusercontent.com/ftb28064212/Arduino-docker/screenshots/screenshots/lcd.png?v=1e1eae8) | ![A 128×64 OLED display showing text and a bouncing ball](https://raw.githubusercontent.com/ftb28064212/Arduino-docker/screenshots/screenshots/oled.png?v=1e1eae8) |
| **LCD thermometer:** an NTC sensor's temperature on a 16×2 LCD, in °C and °F. | **OLED display:** an SSD1306 128×64 OLED over I²C, drawn by the Adafruit SSD1306 library. |
| ![A 4-digit 7-segment display counting seconds and tenths on a breadboard](https://raw.githubusercontent.com/ftb28064212/Arduino-docker/screenshots/screenshots/stopwatch-4digit.png?v=1e1eae8) | ![A WS2812 LED strip showing a rainbow](https://raw.githubusercontent.com/ftb28064212/Arduino-docker/screenshots/screenshots/ws2812-strip.png?v=1e1eae8) |
| **4-digit stopwatch:** a multiplexed 7-segment display counts seconds and tenths. | **RGB LED strip:** 16 WS2812 LEDs driven by the Adafruit NeoPixel library. |

### Inputs and sensors

| | |
|---|---|
| ![Dragging the analog joystick while two servos follow it](https://raw.githubusercontent.com/ftb28064212/Arduino-docker/screenshots/screenshots/joystick-servos.png?v=1e1eae8) | ![An RC522 RFID reader with a card on it](https://raw.githubusercontent.com/ftb28064212/Arduino-docker/screenshots/screenshots/rfid.png?v=1e1eae8) |
| **Analog joystick:** drag the stick while simulating and two servos follow it in real time. | **RFID reader:** pick a card or key fob in the reader's panel; the MFRC522 library reads its UID. |
| ![An ultrasonic sensor and a buzzer wired to the Uno](https://raw.githubusercontent.com/ftb28064212/Arduino-docker/screenshots/screenshots/parking-sensor.png?v=1e1eae8) | ![A light-dependent resistor and an LED on a breadboard, the LED glowing in the dark](https://raw.githubusercontent.com/ftb28064212/Arduino-docker/screenshots/screenshots/night-light.png?v=1e1eae8) |
| **Parking sensor:** the closer the object in front of the ultrasonic sensor, the faster the buzzer beeps. | **Night light:** a light-dependent resistor senses the dark and the LED glows brighter. |

### Motors and power

| | |
|---|---|
| ![A DC motor with a fan spun by a TA6586 motor driver](https://raw.githubusercontent.com/ftb28064212/Arduino-docker/screenshots/screenshots/dc-motor.png?v=1e1eae8) | ![A stepper motor with a position arm, driven by an A4988](https://raw.githubusercontent.com/ftb28064212/Arduino-docker/screenshots/screenshots/stepper-arm.png?v=1e1eae8) |
| **DC motor:** a TA6586 H-bridge speeds a motor up with PWM; the fan shows direction and speed. | **Stepper motor:** an A4988 driver turns the motor; the arm and scale show its position. |
| ![A relay module and a solid-state relay switching 12 V LED loads from the bench power supply](https://raw.githubusercontent.com/ftb28064212/Arduino-docker/screenshots/screenshots/relays-power-supply.png?v=1e1eae8) | ![A 9 V battery, capacitor and LED with no Arduino](https://raw.githubusercontent.com/ftb28064212/Arduino-docker/screenshots/screenshots/capacitor-fade.png?v=1e1eae8) |
| **Relays and power supply:** a relay module and a solid-state relay switch 12 V loads. | **No Arduino needed:** a battery charges a capacitor, and the LED fades out as it discharges. |
| ![A mains light bulb switched on by the Arduino through a relay module](https://raw.githubusercontent.com/ftb28064212/Arduino-docker/screenshots/screenshots/ac-lamp-relay.png?v=1e1eae8) | ![A mains fan motor driven from an Arduino pin through an AC solid-state relay](https://raw.githubusercontent.com/ftb28064212/Arduino-docker/screenshots/screenshots/ac-fan-ssr.png?v=1e1eae8) |
| **Mains lamp:** a relay module switches a 120 V bulb, with a meter showing its RMS voltage and current. | **Mains fan:** an AC solid-state relay runs a fan motor when the temperature sensor gets warm. |
| ![A mains light bulb dimmed by a knob through a TRIAC dimmer module](https://raw.githubusercontent.com/ftb28064212/Arduino-docker/screenshots/screenshots/ac-dimmer.png?v=1e1eae8) | |
| **Mains dimmer:** a TRIAC module, timed by the sketch, sets the bulb's brightness from a knob. | |

### The editor

| | |
|---|---|
| ![The Examples menu, sorted by component, showing the servo motor examples](https://raw.githubusercontent.com/ftb28064212/Arduino-docker/screenshots/screenshots/examples-menu.png?v=1e1eae8) | ![A missing semicolon underlined in the code editor, with the compiler message in the Output tab](https://raw.githubusercontent.com/ftb28064212/Arduino-docker/screenshots/screenshots/compile-error.png?v=1e1eae8) |
| **Examples:** 60 ready-made circuits, sorted by component. | **Compiler errors:** mistakes are underlined in the code, with the message from the compiler below. |
| ![Dark mode: the stepper knob example running on a mid-grey canvas](https://raw.githubusercontent.com/ftb28064212/Arduino-docker/screenshots/screenshots/dark-mode.png?v=1e1eae8) | ![The interface in Spanish, with the Settings menu open](https://raw.githubusercontent.com/ftb28064212/Arduino-docker/screenshots/screenshots/settings-spanish.png?v=1e1eae8) |
| **Dark mode:** a mid-grey canvas keeps dark parts and black wires easy to see. | **Settings and languages:** dark mode, the code panel, pin activity and English / Español / Français. |
| ![The Arduino reference window open on the Servo library, after pressing F1 on servo.write in the sketch](https://raw.githubusercontent.com/ftb28064212/Arduino-docker/screenshots/screenshots/reference.png?v=1e1eae8) | |
| **Coding reference:** the Arduino language and the libraries the examples use, searchable; F1 in the code looks up the word at the cursor. It can pop out into a separate window. | |

The screenshots live on a separate `screenshots` branch, so cloning the project as shown below does not download them.

## Quick start

These steps are for a Linux machine (for example Ubuntu or Debian) that will run the simulator. You type the commands into a terminal; copy and paste them one at a time.

### 1. Install Git and Docker (skip what you already have)

Check whether they are installed:

```bash
git --version
docker compose version
```

If either command says "command not found", install it.

On Ubuntu or Debian, install Git with:

```bash
sudo apt update && sudo apt install -y git
```

On Fedora, use `sudo dnf install -y git` instead.

Install Docker (including Docker Compose) with Docker's official install script:

```bash
curl -fsSL https://get.docker.com | sudo sh
```

Let your user run Docker without typing `sudo` every time:

```bash
sudo usermod -aG docker $USER
```

Then **log out and log back in** (or reboot) so the change takes effect.

### 2. Download the project with Git

This copies the project from GitHub into a new folder called `Arduino-docker`:

```bash
git clone --single-branch -b claude/great-clarke-rh4cim https://github.com/ftb28064212/Arduino-docker.git
```

`-b claude/great-clarke-rh4cim` picks the branch the simulator is on. Once it has been merged into `main`, use `-b main` instead. `--single-branch` downloads only that branch, so the screenshots shown above (kept on their own branch) are not downloaded and later `git pull`s stay small.

If the repository is private, Git asks for a username and password. Enter your GitHub username, and as the password a **personal access token** (create one on GitHub under Settings → Developer settings → Personal access tokens), not your GitHub password.

Go into the new folder:

```bash
cd Arduino-docker
```

### 3. (Optional) Choose a different port

By default the simulator uses port **8080**. If another program or Docker container on this machine already uses 8080, starting the simulator fails with an error like `port is already allocated` or `address already in use`.

To see which ports your existing containers use:

```bash
docker ps --format "table {{.Names}}\t{{.Ports}}"
```

To pick another port, create a file named `.env` in the `Arduino-docker` folder that holds the port number. For example, to use port 9090:

```bash
echo "HOST_PORT=9090" > .env
```

Then use your new port number in the address in step 5. Keep the port in this `.env` file rather than editing `docker-compose.yml`: Git ignores `.env`, so your setting survives updates and never blocks `git pull`.

To check which port is set, run `cat .env`. To go back to 8080, delete the file with `rm .env`.

### 4. Build and start the simulator

```bash
docker compose up -d --build
```

The first build downloads `arduino-cli`, the Arduino AVR compiler and the Servo / LiquidCrystal libraries, so it takes a few minutes. After that, compiling a sketch takes a few seconds, and an unchanged sketch comes back from the cache straight away. `-d` runs it in the background, and it starts again automatically after a reboot.

### 5. Open it

In a web browser, go to `http://<address-of-the-machine>:8080`. On the machine itself that is <http://localhost:8080>. To find the machine's address, run `hostname -I`; the first number shown is usually the one to use. If the page does not load from another computer, the machine's firewall may be blocking the port; on Ubuntu, allow it with `sudo ufw allow 8080/tcp` (with your port number).

### Everyday commands

Run these inside the `Arduino-docker` folder.

| What | Command |
|---|---|
| Show the simulator's log (stop watching with `Ctrl+C`) | `docker compose logs -f` |
| Stop the simulator | `docker compose down` |
| Start it again | `docker compose up -d` |
| Update to the newest version | `git pull` and then `docker compose up -d --build` |

If `git pull` stops with `Your local changes to the following files would be overwritten by merge`, you changed one of the project's files (most often `docker-compose.yml`, to set the port). Run `git checkout -- docker-compose.yml` (with the file name from the message) to undo your change to that file, run `git pull` again, and set the port in `.env` as described in step 3.

After an update, browser tabs that already have the simulator open show a **"A new version is available"** banner (when you switch back to the tab, or within a few minutes). Click **Reload** to load the new version; your current circuit and sketch are saved first and come back after the reload.

Your saved projects and the libraries you install are kept in Docker volumes, so stopping, updating or rebuilding does not delete them.

### Without Docker Compose

```bash
docker build -t arduino-sim-lab .
docker run -d -p 8080:8080 -v arduino-projects:/data --name arduino-sim-lab arduino-sim-lab
```

To use another port here, change the first `8080` in `-p 8080:8080`.

## Using it

1. **Add parts.** The palette groups parts into sections; click a section's title to open or close it (**Expand all** / **Collapse all** do every section, and the layout is remembered). Searching shows matching parts in every section. Drag parts from the palette, or click a tile to drop it in the middle of the view. Drop a part near a breadboard and its legs snap into the holes. Hovering a hole highlights the strip it is connected to. Breadboards snap together like real ones: drop one next to another and it locks flush against its edge, with both boards' holes on the same grid. Joined breadboards (and everything plugged into them) then move as one; hold **Shift** while dragging to pull a breadboard off, or select it and click **Un-snap** in its panel. Un-snap moves the breadboard a one-hole gap away from the others, taking everything plugged into it along; wires stay connected and stretch to follow. A part plugged into two breadboards at once stays with the other breadboard, and a notice says so. Joined boards are not connected electrically, just as on a real bench, so wire across them where needed.
2. **Wire.** Click a pin, then click another pin. Clicking on empty canvas along the way adds bend points. Segments close to horizontal, vertical or 45° snap to exactly that angle, and a bend lines up with the pin the wire ends on; hold Shift to lock every segment to a multiple of 45°. Press Esc (or right-click) to cancel. Select a wire to change its color. Double-click a wire to add a bend point, and double-click a point to remove it. With **Auto-route wires** on (in **⚙ Settings ▾**), you only click the two pins: while you hover the second pin the wire shows the route it will take, and when you click, it finds a clean path of straight runs around the parts, with few bends, keeping clear of other wires (wires that share a pin may run together). Wires it would cross or run along are re-routed too, if that makes things tidier, and when you move a part its wires (and any wire it now sits on) find new routes. A wire only runs over a part when there is no other way. Under it, shown while auto-routing is on, **Keep parts apart** (on by default) keeps parts off each other: a part dropped on top of another one (other than a breadboard) moves to the nearest spot that leaves room for a wire between them, its legs plug only into breadboards, not into the Arduino's headers or other parts, and **Re-route all wires** first moves parts that sit on top of others off them. Parts plugged into a breadboard or a header stay where they are, so the circuit doesn't change. Turn it off to keep parts exactly where you put them; the wires then route around them as well as they can. **Re-route all wires** in the same menu tidies every wire in the circuit at once; Undo puts them back.
3. **Edit.** Select a part to see its properties (LED color, resistance, ...). **📟 Meter** in its panel (or `M`) shows a small window next to the part with live readings: the voltage across two-pin parts, the current through resistors, LEDs, diodes, batteries and converters, the resistance of resistors, potentiometers, photoresistors and thermistors (shown while stopped too), and the voltage of each connected pin on other parts. Drag a meter by its title bar to move it, double-click the title bar to put it back, and click × to hide it. Meters are saved with the project and can be toggled while simulating. `R` rotates, `Del` deletes, `Ctrl+D` duplicates, `Ctrl+Z` / `Ctrl+Y` undo and redo. The mouse wheel zooms, and dragging the background pans. **⚙ Settings ▾** in the toolbar has switches for **Dark mode**, **Show code panel**, **Show pin activity**, **Auto-route wires** and **Keep parts apart**, a **Re-route all wires** button, and a **Language** choice (English, Español, Français), all remembered between visits. The language follows the browser's until you pick one; changing it reloads the page with your circuit kept (undo history starts fresh). Sketches, compiler messages and the printing on the parts stay in English. Dark mode follows the system setting until you pick one, and keeps the canvas a mid grey so dark parts and black wires stay easy to see. Hiding the code panel gives the circuit the full width. **Show pin activity** opens a window, which you can drag by its title bar, listing every pin of the Arduino while the simulation runs: whether the sketch uses it as an output, an input or an input with pull-up, its level (HIGH or LOW), the duty cycle and frequency of PWM and servo signals, the voltage on analog inputs, and a trace of the last 10 seconds. Pins the sketch doesn't use and nothing is wired to are greyed out.
4. **Code.** Write the sketch in the right panel. **✓ Verify** compiles it without running it. **📖 Reference** in the toolbar opens and closes an Arduino coding reference: about 90 entries in 22 topics, from `setup()`, `digitalWrite()` and `millis()` to the Servo, LiquidCrystal, SSD1306, Tiny4kOLED, NeoPixel, Keypad, IRremote, MFRC522 and Wire libraries the examples use. Each entry shows the syntax, the parameters, what it returns and a short example. Pick a topic on the left or type in the search box, then click **Insert into sketch** to add the example at the cursor or **Copy** to copy it. In the code editor, **F1** looks up the word under the cursor (`Serial.println`, `lcd.print`, `INPUT_PULLUP`…). Drag the window by its title bar, resize it from its corner, and close it with × or Esc; it remembers whether it was open and where it was. The button next to × (an arrow up into a corner) pops it out into a separate browser window, for example to put it on another screen. It keeps its place, and **Insert into sketch** still works from there. The same button, its arrow now pointing down, puts it back. The toolbar button opens it the same way next time. (When the page loads, it opens back in the simulator window, because browsers block windows that pages open by themselves.) It is translated along with the interface, and links to the full reference on docs.arduino.cc.
5. **Simulate.** **▶ Start Simulation** compiles the sketch and runs it. While it runs you can:
   - press buttons, flip switches and turn knobs on the canvas,
   - select a sensor to change its reading (light level, temperature, distance, motion, tilt), or the power supply to turn its voltage,
   - click keys on the keypad or buttons on the IR remote, or select the RFID reader to hold a card or fob over it,
   - hover over a pin to see its voltage, or watch the meters,
   - measure with the **Tools**: wire a voltmeter's COM and V probes across what you want to measure, or an oscilloscope's CH1/CH2 to signals and its GND to ground, and select the oscilloscope to change its time/div, volts/div and trigger while it runs. The scope records every voltage change at the exact moment it happens, so PWM edges, `tone()` and capacitor curves are drawn exactly; after you stop the simulation its last sweep stays on screen,
   - read and send text in the **Serial Monitor**,
   - hear `tone()` on the buzzer.

   **⟲ Reset Simulation** restarts the sketch from the beginning, like pressing the board's reset button. The circuit is locked while the simulation runs; stop it to edit again.
6. **Save.** **Save** (Ctrl+S) stores the project on the server, in the `/data` volume, and **Open** lists saved projects. **File ▾** downloads or imports projects as JSON, and also exports the sketch or the compiled `.hex`. The current project is also autosaved in the browser.

**Examples ▾** contains 60 ready-made circuits, sorted by component. Point at a component on the left, such as LEDs, Potentiometers, Servo motors or Relays, to see its examples on the right; click one to load it. Most components have two to five examples, from a first test to a small project: for example, servo motors have a sweep, a knob, a joystick, a keypad door lock and an RFID door lock. A few examples need no Arduino at all (the 555 blinker, Capacitor fade, Buck & boost converters, Voltage divider and AC-coil relay), and four run on an ATtiny chip instead (under Microcontrollers → ATtiny chips).

These libraries are pre-installed: Servo, LiquidCrystal, Stepper, Keypad, MFRC522, Adafruit NeoPixel, IRremote, Adafruit SSD1306 (with Adafruit GFX and BusIO) and Tiny4kOLED. Install others from **Libraries**. Libraries installed from **Libraries** are kept in the `libraries` volume, so they survive rebuilds. When an update brings new pre-installed libraries, the server copies them into that volume at startup; it never replaces a library you installed yourself.

### ATtiny chips

Besides the Uno and Nano, **Boards** in the palette has two bare microcontroller chips, the **ATtiny85** (8 pins) and the **ATtiny84** (14 pins). They are programmed like an Arduino and compiled with [ATTinyCore](https://github.com/SpenceKonde/ATTinyCore), at 8 MHz from the chip's internal clock (its factory setting, no crystal needed). A chip is not a board: plug it into a breadboard and power it yourself, from VCC and GND with 1.8–5.5 V (a coin cell, AA cells or the power supply). Its outputs switch between its own VCC and GND, so a 3 V supply gives 3 V outputs, and the battery's meter shows the current the circuit draws. The chip warns, and does not run, when VCC or GND isn't connected or the supply is below 1.8 V, and warns above 5.5 V.

- **Pin numbers.** On the ATtiny85, pin numbers are the PBx numbers: `digitalWrite(3, HIGH)` drives PB3, physical pin 2. On the ATtiny84, pins 0–7 are PA0–PA7 and 8, 9, 10 are PB2, PB1, PB0 (ATTinyCore's default clockwise numbering). The pins are printed on the chip, and hovering a pin shows its number, analog channel and what else it does.
- **PWM.** `analogWrite()` works on pins 0, 1 and 4 of the ATtiny85, and 5, 6, 7 and 8 of the ATtiny84.
- **Analog inputs.** A1–A3 on the ATtiny85 (PB2, PB4, PB3), A0–A7 on the ATtiny84. They read relative to the chip's supply voltage.
- **Serial.** These chips have no serial port, so ATTinyCore sends and receives Serial in software: TX is PB0 and RX is PB1 on the ATtiny85 (PA1 and PA2 on the ATtiny84). The Serial Monitor shows what the chip sends and types into its RX pin, at the rate set by `Serial.begin()`. Like the real thing, it can't receive while it is sending, so read a whole line before answering it rather than echoing each character.
- **I²C and the OLED.** These chips have no I²C hardware either; ATTinyCore's `Wire` library uses the chip's USI (Universal Serial Interface) instead, which the simulator emulates. Wire the OLED's SDA to PB0 and SCL to PB2 on the ATtiny85 (PA6 and PA4 on the ATtiny84). The Adafruit SSD1306 library needs a 1 KB screen buffer, more than the chips' 512 bytes of RAM, so use **Tiny4kOLED** (pre-installed), which draws straight to the display: see the *ATtiny85 OLED display* example. On the ATtiny85, PB0 is also Serial's TX pin, so a sketch can't use the OLED and Serial at the same time.
- **Reset.** The RESET pin (PB5 on the ATtiny85, PB3 on the ATtiny84) has an internal pull-up; pulling it LOW restarts the sketch.
- **Pin activity** lists the chip's own pins.


### Mains (AC)

> **Simulation only.** Mains voltage can kill and start fires. These parts are for learning how such circuits work; leave real mains wiring to a qualified person.

The **Mains (AC)** section of the palette has an outlet and things to run from it. Pick the outlet's voltage in its panel (120 V, 230 V or 24 V), and give each load the same voltage under **Made for**: a 120 V bulb on 230 V burns out, and a 230 V one on 120 V stays dim.

- **Switching from the Arduino.** Put the contacts of the **5V relay module** (COM and NO), or the load terminals of the **AC solid-state relay** (L1 and L2), in the live (L) wire. The Arduino's side stays completely separate; joining the two, or wiring the mains to an Arduino pin, shows a ⚠ danger warning on the outlet.
- **AC solid-state relay.** An Arduino pin can drive its input directly. Like a real zero-crossing type, it switches on where the voltage crosses zero and off where the current does, so it can't switch off a DC load. The older **Solid-state relay** under Relays is for DC loads only.
- **TRIAC dimmer module.** It dims a bulb or slows a fan motor by phase control. **ZC** goes HIGH at every zero crossing; wire it to an interrupt pin (2 or 3 on the Uno). After a delay, pulse **GATE** HIGH to switch the load on for the rest of the half cycle: the longer the delay, the less power. A GATE that stays HIGH gives full power, and `analogWrite()` only makes the lamp flicker, because it isn't in step with the mains. The **AC light dimmer (TRIAC)** example shows the timing; connect the oscilloscope to OUT L and OUT N to see the cut waveform.
- **Relay with an AC coil.** Its coil runs from the mains (or 24 V AC) through a switch or another relay, not from an Arduino pin.
- **Circuit breaker.** A short circuit, or a lasting load above 15 A (16 A at 230 V, 4 A at 24 V), trips it. Fix the circuit, then switch the outlet off and on in its panel.
- **Measuring.** In mains circuits, meters and the hover voltage show RMS values, marked `~` (for example `120.0 V~`). Set the voltmeter to AC, or use the oscilloscope at 50 or 100 V per division to see the sine wave. A rectified and smoothed voltage reads as DC.

### Components

| Category | Parts |
|---|---|
| Boards | Arduino Uno, Arduino Nano (ATmega328P @ 16 MHz). Drop the Nano across the middle channel of a breadboard and its pins plug into the holes; it then moves with the breadboard. ATtiny85 and ATtiny84 chips (8 MHz internal clock), powered from their own VCC and GND pins: see [ATtiny chips](#attiny-chips). |
| Breadboards | Half and full size, with power rails. They snap together edge to edge. |
| Passive | Resistor, ceramic capacitor (10 pF – 1 µF), electrolytic capacitor (1 µF – 2200 µF, polarized) |
| Power | 9V battery, AA battery pack (1–4 cells), CR2032 coin cell, bench power supply (1–12 V, adjustable while running, current limit 100 mA – 3 A, live V/A readout), buck converter (LM2596: 4.5–40 V in, 1.25–35 V out, 3 A), boost converter (MT3608: 2–24 V in, 5–28 V out, 2 A); both converters are adjustable while running, about 90% efficient (the input draws the output power), limit their output current, and show the output voltage on a small display |
| Mains (AC) | Outlet (120 V 60 Hz, 230 V 50 Hz or a 24 V transformer, behind a circuit breaker), light bulb (incandescent or LED), AC motor (induction with a fan, or a slow synchronous gear motor), heating element (100 W – 2 kW), rocker switch, relay with an AC coil, AC solid-state relay (3–32 V DC or mains control input), TRIAC dimmer module (zero-crossing output, 8 A), isolated AC-DC supply (5, 12 or 24 V out): see [Mains (AC)](#mains-ac) |
| Tools | Voltmeter (10 MΩ input; DC reads the average, so 50% PWM reads half the supply; AC reads true RMS), two-channel oscilloscope (1 MΩ inputs; 10 µs – 1 s per division, 0.1 – 100 V per division, channel positions, CH1 rising-edge trigger in auto, normal or roll mode; shows frequency, peak-to-peak and average of each channel) |
| Semiconductors | Diodes (1N4148, 1N4007, 1N5819 Schottky), Zener diodes (3.3 / 5.1 / 9.1 / 12 V), NPN (2N2222, 2N3904, TIP120 Darlington), PNP (2N3906, TIP125), N-MOSFET (2N7000, IRLZ44N), P-MOSFET (BS250, IRF9540N) |
| ICs | All three straddle a breadboard's middle channel. **555 timer:** makes pulses without a microcontroller, such as blinking an LED or making a tone (astable), a timed one-shot delay (monostable) or PWM. **74HC595 shift register:** adds 8 outputs (LEDs, 7-segment digits) using 3 Arduino pins; chips can be chained for more. **TA6586 H-bridge:** runs a DC motor forwards and backwards from two pins, with PWM for speed, brake and coast. |
| Motors | Servo (0–180°, Servo library), DC motor (3–6 V, with back-EMF and inertia; put a flag or fan on the shaft to see direction and speed, with a live RPM readout), bipolar stepper motor (200 steps per turn, works with any driver; put an arm on the shaft to read its position against a 30° scale), A4988 stepper driver (STEP/DIR, 1/2–1/16 microstepping, 8–35 V motor supply) |
| Relays | 5V relay module (active HIGH or LOW, COM/NO/NC), DC solid-state relay (3–32 V input) |
| Output | LED (7 colors), RGB LED (common anode/cathode), LED bar graph, WS2812 RGB LED strip (NeoPixel, 1–144 LEDs), piezo buzzer (passive/active) |
| Input | Pushbutton (2 sizes), slide switch, 8× DIP switch, potentiometer, slide potentiometer, analog joystick, 4×4 / 4×3 matrix keypad, IR remote control (NEC; every IR receiver in the circuit picks it up, no wiring) |
| Sensors | Photoresistor (LDR) module, bare photoresistor, NTC temperature module, HC-SR04 ultrasonic, PIR motion, tilt switch, IR receiver (38 kHz), MFRC522 RFID reader with a MIFARE Classic 1K card and key fob (SPI; read and write) |
| Displays | 16×2 LCD (HD44780, parallel 4/8-bit), 7-segment digit, 4-digit 7-segment display (multiplexed, with a colon), 0.96" 128×64 OLED (SSD1306 over I²C at 0x3C or 0x3D; white, blue or yellow/blue panel) |

Most part graphics come from [@wokwi/elements](https://github.com/wokwi/wokwi-elements) (MIT). The breadboard, capacitors, diodes, transistors, batteries, relays, power supply, bare photoresistor, DC motor, DIP chips, A4988, WS2812 strip, RFID reader, OLED module and mains parts are custom elements.

## Architecture

```
┌──────────────────────── browser ────────────────────────┐        ┌──────── Docker container ────────┐
│ Circuit editor (drag & drop, wires, breadboard snapping)│        │ server/server.js (Node, no deps) │
│ CodeMirror editor · Serial monitor · Inspector          │  HTTP  │  POST /api/compile → arduino-cli │
│                                                         │ ─────▶ │  /api/projects  (JSON in /data)  │
│ Simulation                                              │ ◀───── │  /api/libraries (lib manager)    │
│  ├─ avr8js CPU + timers/USART/ADC/GPIO (runs the .hex)  │  .hex  │  serves the built web app        │
│  ├─ netlist (wires + breadboard strips + plugged legs)  │        └──────────────────────────────────┘
│  └─ MNA circuit solver + part models (LED, servo, LCD…) │
└─────────────────────────────────────────────────────────┘
```

| Path | What it does |
|---|---|
| `web/src/circuit/editor.ts` | Canvas: placing and dragging parts, snapping, wiring, selection, undo, zoom |
| `web/src/circuit/router.ts` | Auto-routing: finds a clean path of straight runs for a wire, around parts and other wires |
| `web/src/circuit/parts.ts` | Part registry: palette entries, properties, internal connections, simulation model |
| `web/src/circuit/breadboard.ts` | Breadboard web component (holes on a 0.1" grid, strips, power rails) |
| `web/src/circuit/netlist.ts` | Turns wires, breadboard strips and touching pins into electrical nets |
| `web/src/sim/avr.ts` | The microcontroller: CPU and peripherals for the chosen chip; Intel HEX loader |
| `web/src/sim/mcu.ts` | Chip definitions (ATmega328P, ATtiny85, ATtiny84): clock, memory, register addresses and pins; ATtiny Timer1 PWM, analog comparator and software Serial |
| `web/src/sim/solver.ts` | Nodal-analysis DC solver with cached LU factorisations |
| `web/src/sim/simulation.ts` | Main loop: runs the CPU, re-solves the circuit whenever a pin changes |
| `web/src/sim/usi.ts` | The ATtiny's USI in I²C mode, and an I²C bus followed pin by pin for chips without I²C hardware |
| `web/src/sim/board.ts` | Board or chip pins ↔ circuit (output drivers, pull-ups, ADC inputs, reset, an ATtiny's supply) |
| `web/src/sim/models.ts`, `lcd.ts` | Behaviour of the digital and sensor parts |
| `web/src/sim/analog.ts` | Capacitors, diodes, transistors, batteries, power supply, buck and boost converters, relays |
| `web/src/sim/ac.ts` | Mains parts: outlet and breaker, bulbs, heater, motors, switch, AC-coil relay, AC solid-state relay, TRIAC dimmer, AC-DC supply; RMS measurement |
| `web/src/sim/devices.ts` | Motors, stepper driver, 555, 74HC595, TA6586, WS2812, IR, RFID (SPI), SSD1306 OLED (I²C) |
| `web/src/circuit/svg-parts.ts`, `svg-devices.ts`, `svg-ac.ts` | Graphics for the custom parts |
| `web/src/reference.ts`, `web/src/ui/reference.ts` | Arduino coding reference: the entries, and the window that searches and shows them |
| `web/src/ui/float-win.ts` | Movable windows (reference, pin activity): dragging by the title bar, keeping it on screen, remembering the position |
| `web/src/ui/meter.ts`, `web/src/sim/format.ts` | Contents of the meter windows, and number formatting |
| `web/src/i18n/` | Interface translations: `t('English text')` looks the text up in `es.ts` / `fr.ts` and falls back to English; add a language by adding a dictionary there |
| `web/src/sim/instruments.ts`, `web/src/circuit/svg-tools.ts` | Voltmeter and oscilloscope: models (waveform recording, trigger, measurements) and graphics |
| `server/server.js` | Static files, compile API, project storage, library manager |

How the simulation works: every time the firmware writes to a port, the circuit is solved again at that exact CPU cycle. Output pins are modelled as 5 V or 0 V behind about 25 Ω, `INPUT_PULLUP` as a 35 kΩ pull-up, diodes and transistors as piecewise-linear elements (cut-off / active / saturation for bipolar transistors, a gate-controlled resistance for MOSFETs), and capacitors with a backward-Euler companion model stepped every 20 µs while their voltages change. A mains outlet is a true sine wave, solved again every 50 µs. The solved voltages are fed back to the input pins (through a Schmitt trigger) and to the ADC. Because each topology's LU factorisation is cached, a pin toggle usually costs only one forward/back substitution, which keeps PWM, `tone()`, `pulseIn()` and LCD bit-banging accurate.

### Adding a component

1. Write a model in `web/src/sim/models.ts`. A model is a function that returns `{ stamp, check?, update?, frame?, dispose? }`:
   - `stamp` adds conductances and sources to the solver,
   - `update` reads the solved voltages at a given time,
   - `frame` updates the graphics once per animation frame.
2. Register the part in `PARTS` in `web/src/circuit/parts.ts`, with its tag (any custom element that exposes `pinInfo`), default properties and inspector fields.

## Development (without Docker)

You need Node 20+ and, for compiling, `arduino-cli` with the `arduino:avr` core on your `PATH`. For the ATtiny chips also install ATTinyCore: `arduino-cli core install ATTinyCore:avr --additional-urls http://drazzy.com/package_drazzy.com_index.json`.

```bash
cd web && npm install && npm run build   # build the frontend once
cd ../server && npm start                # http://localhost:8080
```

For hot reload, run `npm run dev` in `web/` (port 5173, with `/api` proxied to the server on 8080).

### Server configuration (environment variables)

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `8080` | HTTP port |
| `DATA_DIR` | `/data` in Docker | Where projects are stored |
| `ARDUINO_CLI` | `arduino-cli` | Path to the arduino-cli binary |
| `COMPILE_CONCURRENCY` | `2` | Compiles that may run at the same time |
| `COMPILE_TIMEOUT_MS` | `120000` | Time limit for one compile |
| `ALLOW_LIBRARY_INSTALL` | `true` | Set to `false` to stop users installing libraries from the UI |

Build arguments: `ARDUINO_CLI_VERSION` (default `1.6.0`), `ATTINY_CORE_URL` (the board manager index ATTinyCore is installed from, default `http://drazzy.com/package_drazzy.com_index.json`; if it can't be reached, the image is built without ATtiny support and the build log says so) and `ARDUINO_LIBRARIES` (a comma-separated list, default `"Servo,LiquidCrystal,Stepper,Keypad,MFRC522,Adafruit NeoPixel,IRremote,Adafruit SSD1306,Adafruit GFX Library,Adafruit BusIO,Tiny4kOLED"`), for example `docker build --build-arg ARDUINO_LIBRARIES="Servo,LiquidCrystal,Adafruit NeoPixel" .`

## Limitations

- A circuit holds one microcontroller: an Arduino Uno or Nano, or an ATtiny chip. While it has one, the board tiles in the palette are greyed out; delete it to switch to another kind. Projects saved before this rule that contain several boards still open, and the first board is the one simulated. The RFID reader is the only SPI part, and it must be wired to the hardware SPI pins (D13 SCK, D11 MOSI, D12 MISO). The OLED is the only I²C part; wire it to SDA (A4) and SCL (A5), or to the Uno's SDA/SCL header (on an ATtiny, to the pins under *I²C and the OLED* above). Other I²C addresses are not acknowledged, so an I²C scanner finds only the OLED. The OLED emulates the SSD1306 commands that the Adafruit SSD1306, U8g2 and Tiny4kOLED libraries use; its hardware scrolling commands are accepted but do nothing. The RFID reader emulates the commands the MFRC522 library uses to find tags, read their UID and read or write blocks; key authentication always succeeds.
- On the ATtiny chips, the RFID reader doesn't work (its SPI would go through the USI, whose three-wire mode isn't emulated; only its I²C mode is), and the analog comparator is only modelled as far as Serial needs it. The simulator reads Serial's baud rate from `Serial.begin()` in the sketch; if that is a variable rather than a number, it assumes 9600. Only the 8 MHz internal clock is offered.
- Transistor and diode models are simplified (piecewise linear), which is right for switching and biasing but not for analog amplifier design. Motors are modelled electrically (winding resistance and back-EMF), but coil inductance and flyback spikes are not, so a missing flyback diode goes unnoticed. Mains loads are modelled as resistances, so an AC motor's power factor and inductive kick-back are left out too. There are no inductors yet. The 555 is a behavioural model (thresholds at ⅓ and ⅔ of CTRL), and the IR link only carries the NEC protocol.
- The server compiles code submitted by whoever can reach it. Run it on a trusted network, or put authentication in front of it, before exposing it to the internet.

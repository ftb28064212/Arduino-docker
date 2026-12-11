# Arduino Sim Lab

A browser-based Arduino simulator that runs in Docker. You build circuits by dragging parts onto a canvas and wiring them, the way Tinkercad Circuits works. You write the sketch in a code editor and run it on an emulated ATmega328P.

- **Real firmware.** Sketches are compiled with the official `arduino-cli` and AVR toolchain inside the container. The resulting `.hex` runs instruction by instruction in the browser on [avr8js](https://github.com/wokwi/avr8js), with its timers, PWM, ADC, USART and interrupts.
- **Electrical simulation.** Wires, breadboard strips, resistors, switches and LEDs are combined into a circuit, and a small nodal-analysis solver works out the voltages. A missing pull-up, a wrong resistor or a backwards LED behaves the way it would on a real bench, and an LED that draws too much current shows a ⚠ warning.
- **Drag and drop editor.** Parts come from a palette. Their legs snap into breadboard holes (and into each other), and wires are drawn pin to pin with bend points. You can rotate, duplicate, undo/redo, zoom and pan.
- **Code editor.** CodeMirror with C++ highlighting. Compiler errors are underlined inline, and there are a Serial Monitor (with input) and a library manager.

## Quick start

```bash
docker compose up --build
```

Then open <http://localhost:8080>.

The first build downloads `arduino-cli`, the Arduino AVR core and the Servo / LiquidCrystal libraries, which takes a few minutes. After that, compiling a sketch takes a few seconds, and an unchanged sketch comes back from the cache straight away.

Without Compose:

```bash
docker build -t arduino-sim-lab .
docker run -p 8080:8080 -v arduino-projects:/data arduino-sim-lab
```

## Using it

1. **Add parts.** Drag them from the left palette, or click a tile to drop it in the middle of the view. Drop a part near a breadboard and its legs snap into the holes. Hovering a hole highlights the strip it is connected to.
2. **Wire.** Click a pin, then click another pin. Clicking on empty canvas along the way adds bend points; hold Shift for straight segments and press Esc (or right-click) to cancel. Select a wire to change its color. Double-click a wire to add a bend point, and double-click a point to remove it.
3. **Edit.** Select a part to see its properties (LED color, resistance, ...). `R` rotates, `Del` deletes, `Ctrl+D` duplicates, `Ctrl+Z` / `Ctrl+Y` undo and redo. The mouse wheel zooms, and dragging the background pans.
4. **Code.** Write the sketch in the right panel. **✓ Verify** compiles it without running it.
5. **Simulate.** **▶ Start Simulation** compiles the sketch and runs it. While it runs you can:
   - press buttons, flip switches and turn knobs on the canvas,
   - select a sensor to change its reading (light level, temperature, distance, motion, tilt),
   - read and send text in the **Serial Monitor**,
   - hear `tone()` on the buzzer.

   The circuit is locked while the simulation runs; stop it to edit again.
6. **Save.** **Save** (Ctrl+S) stores the project on the server, in the `/data` volume, and **Open** lists saved projects. **File ▾** downloads or imports projects as JSON, and also exports the sketch or the compiled `.hex`. The current project is also autosaved in the browser.

**Examples ▾** contains ready-made circuits: Blink, Button, Fade (PWM), Potentiometer + Serial, Servo knob, LCD Hello World, Ultrasonic distance, Melody and Light sensor.

### Components

| Category | Parts |
|---|---|
| Boards | Arduino Uno, Arduino Nano (ATmega328P @ 16 MHz) |
| Basic | Breadboard (half / full), resistor |
| Output | LED (7 colors), RGB LED (common anode/cathode), LED bar graph, piezo buzzer (passive/active), servo |
| Input | Pushbutton (2 sizes), slide switch, 8× DIP switch, potentiometer, slide potentiometer, analog joystick |
| Sensors | Photoresistor (LDR) module, NTC temperature module, HC-SR04 ultrasonic, PIR motion, tilt switch |
| Displays | 16×2 LCD (HD44780, parallel 4/8-bit), 7-segment digit |

Part graphics come from [@wokwi/elements](https://github.com/wokwi/wokwi-elements) (MIT). The breadboard is a custom element.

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
| `web/src/circuit/parts.ts` | Part registry: palette entries, properties, internal connections, simulation model |
| `web/src/circuit/breadboard.ts` | Breadboard web component (holes on a 0.1" grid, strips, power rails) |
| `web/src/circuit/netlist.ts` | Turns wires, breadboard strips and touching pins into electrical nets |
| `web/src/sim/avr.ts` | ATmega328P built from avr8js peripherals; Intel HEX loader |
| `web/src/sim/solver.ts` | Nodal-analysis DC solver with cached LU factorisations |
| `web/src/sim/simulation.ts` | Main loop: runs the CPU, re-solves the circuit whenever a pin changes |
| `web/src/sim/board.ts` | Arduino pins ↔ circuit (output drivers, pull-ups, ADC inputs, reset) |
| `web/src/sim/models.ts`, `lcd.ts` | Behaviour of each part |
| `server/server.js` | Static files, compile API, project storage, library manager |

How the simulation works: every time the firmware writes to a port, the circuit is solved again at that exact CPU cycle. Output pins are modelled as 5 V or 0 V behind about 25 Ω, `INPUT_PULLUP` as a 35 kΩ pull-up, and diodes as piecewise-linear elements. The solved voltages are fed back to the input pins (through a Schmitt trigger) and to the ADC. Because each topology's LU factorisation is cached, a pin toggle usually costs only one forward/back substitution, which keeps PWM, `tone()`, `pulseIn()` and LCD bit-banging accurate.

### Adding a component

1. Write a model in `web/src/sim/models.ts`. A model is a function that returns `{ stamp, check?, update?, frame?, dispose? }`:
   - `stamp` adds conductances and sources to the solver,
   - `update` reads the solved voltages at a given time,
   - `frame` updates the graphics once per animation frame.
2. Register the part in `PARTS` in `web/src/circuit/parts.ts`, with its tag (any custom element that exposes `pinInfo`), default properties and inspector fields.

## Development (without Docker)

You need Node 20+ and, for compiling, `arduino-cli` with the `arduino:avr` core on your `PATH`.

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

Build arguments: `ARDUINO_CLI_VERSION` (default `1.6.0`) and `ARDUINO_LIBRARIES` (default `"Servo LiquidCrystal"`), for example `docker build --build-arg ARDUINO_LIBRARIES="Servo LiquidCrystal Stepper" .`

## Limitations

- Only one board is simulated (the first Uno/Nano in the circuit). I²C and SPI buses exist on the MCU, but no I²C or SPI parts are modelled yet, so sketches using `Wire` see no devices.
- The circuit model is DC with ideal switches: no capacitors, inductors or motor back-EMF, and supply rails are ideal.
- The server compiles code submitted by whoever can reach it. Run it on a trusted network, or put authentication in front of it, before exposing it to the internet.

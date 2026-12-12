import { PinState, type AVRIOPort } from 'avr8js';
import { CLOCK_HZ } from '../sim/avr';
import type { Simulation } from '../sim/simulation';
import { t } from '../i18n';

/** How often the window refreshes, in milliseconds of real time. */
const SAMPLE_MS = 100;
/** Samples kept for each pin's activity trace (10 s at 100 ms). */
const HISTORY = 100;
const POSITION_KEY = 'arduino-sim-lab:pin-monitor-position';

interface PinRow {
  name: string;
  /** What the pin is also used for, shown after its name. */
  note: string;
  port?: 'B' | 'C' | 'D';
  bit?: number;
  adc?: number;
  pwm?: boolean;
  /** Whether anything in the circuit is wired to the pin. */
  wired: boolean;
  // Measured over the current sample window (outputs only)
  level: boolean;
  since: number;
  high: number;
  edges: number;
  history: number[];
  el?: { row: HTMLTableRowElement; mode: HTMLElement; main: HTMLElement; extra: HTMLElement; dot: HTMLElement; trace: HTMLCanvasElement };
}

/** The ATmega328P's pins as an Arduino Uno or Nano names them. */
function boardPins(nano: boolean): PinRow[] {
  const notes: Record<string, string> = { D0: 'RX', D1: 'TX', D13: 'LED', A4: 'SDA', A5: 'SCL' };
  const pwm = new Set([3, 5, 6, 9, 10, 11]);
  const rows: Omit<PinRow, 'level' | 'since' | 'high' | 'edges' | 'history' | 'wired'>[] = [];
  for (let i = 0; i <= 13; i++) {
    const name = `D${i}`;
    rows.push({ name, note: notes[name] ?? '', port: i < 8 ? 'D' : 'B', bit: i < 8 ? i : i - 8, pwm: pwm.has(i) });
  }
  for (let i = 0; i <= 5; i++) rows.push({ name: `A${i}`, note: notes[`A${i}`] ?? '', port: 'C', bit: i, adc: i });
  if (nano) for (const i of [6, 7]) rows.push({ name: `A${i}`, note: '', adc: i });
  return rows.map((r) => ({ ...r, wired: false, level: false, since: 0, high: 0, edges: 0, history: [] }));
}

/**
 * A movable window listing every Arduino pin: whether the sketch uses it as an
 * input or output, its level, PWM duty and frequency, analog voltage, and a trace
 * of the last ten seconds.
 */
export class PinMonitor {
  readonly win: HTMLElement;
  private body: HTMLElement;
  private note: HTMLElement;
  private sim: Simulation | null = null;
  private pins: PinRow[] = [];
  private ports: Record<string, AVRIOPort> = {};
  private listeners: [AVRIOPort, (value: number, old: number) => void][] = [];
  private timer = 0;
  private windowStart = 0;

  constructor(private onClose: () => void) {
    this.win = document.createElement('div');
    this.win.id = 'pin-monitor';
    this.win.className = 'float-win';
    this.win.hidden = true;
    this.win.setAttribute('role', 'dialog');
    this.win.innerHTML = `
      <div class="float-win-head">
        <span class="float-win-title"></span>
        <button class="float-win-close">✕</button>
      </div>
      <p class="pin-note"></p>
      <div class="float-win-body"></div>`;
    this.win.querySelector('.float-win-title')!.textContent = t('Pin activity');
    const close = this.win.querySelector<HTMLButtonElement>('.float-win-close')!;
    close.title = t('Close');
    close.onclick = () => this.onClose();
    this.note = this.win.querySelector('.pin-note')!;
    this.body = this.win.querySelector('.float-win-body')!;
    document.body.append(this.win);
    this.makeDraggable(this.win.querySelector('.float-win-head')!);
    this.build(false);
    this.showIdle();
  }

  show(visible: boolean) {
    this.win.hidden = !visible;
    if (visible) {
      this.placeWindow();
      if (this.sim) this.attach(this.sim);
    } else {
      this.stopSampling();
    }
  }

  /** Follow a simulation that has just started. */
  attach(sim: Simulation) {
    this.detach();
    this.sim = sim;
    if (this.win.hidden) return;
    if (!sim.boardType) {
      this.build(false);
      this.showIdle(t('There is no Arduino in this circuit.'));
      return;
    }
    this.build(sim.boardType.includes('nano'));
    const { avr } = sim;
    this.ports = { B: avr.portB, C: avr.portC, D: avr.portD };
    const now = avr.cpu.cycles;
    this.windowStart = now;
    for (const p of this.pins) {
      p.wired = sim.boardId !== null && sim.isConnected(sim.boardId, p.name.replace(/^D/, ''));
      p.since = now;
      p.level = p.port ? this.ports[p.port].pinState(p.bit!) === PinState.High : false;
    }
    for (const [name, port] of Object.entries(this.ports)) {
      const listener = (value: number, old: number) => this.onPortChange(name, value, old);
      port.addListener(listener);
      this.listeners.push([port, listener]);
    }
    this.note.classList.add('quiet');
    this.timer = window.setInterval(() => this.sample(), SAMPLE_MS);
  }

  /** The simulation stopped: keep the window, but show that nothing runs. */
  detach() {
    this.stopSampling();
    this.sim = null;
    this.showIdle();
  }

  private stopSampling() {
    clearInterval(this.timer);
    this.timer = 0;
    for (const [port, listener] of this.listeners) port.removeListener(listener);
    this.listeners = [];
  }

  private showIdle(message = t('Start the simulation to see the pins change.')) {
    this.note.textContent = message;
    this.note.classList.remove('quiet');
    for (const p of this.pins) {
      p.history = [];
      if (!p.el) continue;
      p.el.mode.textContent = '';
      p.el.main.textContent = '';
      p.el.extra.textContent = '';
      p.el.row.className = 'idle';
      this.drawTrace(p);
    }
  }

  private build(nano: boolean) {
    this.pins = boardPins(nano);
    const table = document.createElement('table');
    table.className = 'pin-table';
    // Fixed column widths, so the table doesn't shift as the values change
    const cols = document.createElement('colgroup');
    for (const cls of ['col-pin', 'col-mode', 'col-level', 'col-trace']) {
      cols.append(Object.assign(document.createElement('col'), { className: cls }));
    }
    table.append(cols);
    const head = table.createTHead().insertRow();
    for (const label of ['Pin', 'Mode', 'Level', 'Last 10 s']) {
      const th = document.createElement('th');
      th.textContent = t(label);
      head.append(th);
    }
    const tbody = table.createTBody();
    for (const p of this.pins) {
      const row = tbody.insertRow();
      const name = row.insertCell();
      name.className = 'pin-name';
      name.textContent = p.name + (p.pwm ? ' ~' : '');
      if (p.note) name.append(Object.assign(document.createElement('small'), { textContent: p.note }));
      if (p.pwm) name.title = t('Can output PWM with analogWrite()');
      const mode = row.insertCell();
      mode.className = 'pin-mode';
      const valueCell = row.insertCell();
      valueCell.className = 'pin-value';
      const dot = document.createElement('span');
      dot.className = 'pin-dot';
      // The main reading (HIGH, LOW, a duty cycle or a voltage) sits in a box of fixed width,
      // so it always starts at the same place and the frequency after it doesn't move either
      const main = document.createElement('span');
      main.className = 'pin-main';
      const extra = document.createElement('span');
      extra.className = 'pin-extra';
      valueCell.append(dot, main, extra);
      const traceCell = row.insertCell();
      const trace = document.createElement('canvas');
      trace.width = 100;
      trace.height = 16;
      trace.className = 'pin-trace';
      traceCell.append(trace);
      p.el = { row, mode, main, extra, dot, trace };
    }
    this.body.replaceChildren(table);
  }

  /** An output changed: add up how long each pin spent high. */
  private onPortChange(port: string, value: number, old: number) {
    const changed = value ^ old;
    if (!changed || !this.sim) return;
    const now = this.sim.avr.cpu.cycles;
    for (const p of this.pins) {
      if (p.port !== port || !(changed & (1 << p.bit!))) continue;
      if (p.level) p.high += now - p.since;
      p.level = !!(value & (1 << p.bit!));
      p.since = now;
      p.edges++;
    }
  }

  private sample() {
    if (!this.sim) return;
    const { avr } = this.sim;
    const now = avr.cpu.cycles;
    const span = now - this.windowStart;
    if (span <= 0) return; // paused or still compiling the first frame
    const seconds = span / CLOCK_HZ;
    for (const p of this.pins) {
      const el = p.el!;
      let duty: number;
      let mode = '';
      let value = '';
      let extra = '';
      let state = 'idle';
      if (p.port) {
        const pinState = this.ports[p.port].pinState(p.bit!);
        const output = pinState === PinState.High || pinState === PinState.Low;
        if (output) {
          if (p.level) p.high += now - p.since;
          p.since = now;
          duty = Math.min(1, p.high / span);
          mode = t('Output');
          if (p.edges >= 4 && duty > 0 && duty < 1) {
            // Changing faster than the window: show it as a PWM signal
            const hz = p.edges / 2 / seconds;
            value = formatDuty(duty);
            extra = `· ${hz >= 1000 ? `${(hz / 1000).toFixed(1)} kHz` : `${Math.round(hz)} Hz`}`;
            state = 'pwm';
          } else {
            const high = pinState === PinState.High;
            value = high ? 'HIGH' : 'LOW';
            state = high ? 'high' : 'low';
          }
        } else if (pinState === PinState.Input && !p.wired) {
          // Nothing wired and the sketch doesn't use it: grey it out
          duty = 0;
          mode = t('Not used');
          state = 'idle';
        } else {
          // Inputs: read what the pin sees right now
          const high = !!(avr.cpu.data[pinRegister(p.port)] & (1 << p.bit!));
          duty = high ? 1 : 0;
          mode = pinState === PinState.InputPullUp ? t('Input pull-up') : t('Input');
          value = high ? 'HIGH' : 'LOW';
          state = high ? 'high' : 'low';
        }
      } else {
        // A6 and A7 on the Nano are analog inputs only
        duty = 0;
        mode = p.wired ? t('Analog in') : t('Not used');
      }
      if (p.adc !== undefined && p.wired && (mode === t('Input') || mode === t('Analog in'))) {
        // A wired analog pin read as a plain input: its voltage says more than HIGH/LOW
        const volts = avr.adc.channelValues[p.adc] ?? 0;
        mode = t('Analog in');
        value = `${volts.toFixed(2)} V`;
        state = 'analog';
        duty = volts / 5;
      }
      p.high = 0;
      p.edges = 0;
      if (state === 'idle') {
        p.history = []; // an unused pin has nothing to trace
      } else {
        p.history.push(duty);
        if (p.history.length > HISTORY) p.history.shift();
      }
      if (el.mode.textContent !== mode) {
        el.mode.textContent = mode;
        el.mode.title = mode;
      }
      if (el.main.textContent !== value) el.main.textContent = value;
      if (el.extra.textContent !== extra) el.extra.textContent = extra;
      el.row.className = state;
      this.drawTrace(p);
    }
    this.windowStart = now;
  }

  /** The trace shows the share of each sample the pin was high, or the voltage of an analog input. */
  private drawTrace(p: PinRow) {
    const c = p.el!.trace;
    const g = c.getContext('2d');
    if (!g) return;
    const style = getComputedStyle(this.win);
    g.clearRect(0, 0, c.width, c.height);
    g.strokeStyle = style.getPropertyValue('--border') || '#ccc';
    g.beginPath();
    g.moveTo(0, c.height - 0.5);
    g.lineTo(c.width, c.height - 0.5);
    g.stroke();
    if (!p.history.length) return;
    g.strokeStyle = style.getPropertyValue('--accent') || '#008184';
    g.lineWidth = 1.5;
    g.beginPath();
    const step = c.width / HISTORY;
    const x0 = c.width - p.history.length * step;
    p.history.forEach((d, i) => {
      const y = 1.5 + (1 - d) * (c.height - 3);
      if (i === 0) g.moveTo(x0, y);
      else g.lineTo(x0 + i * step, y);
      g.lineTo(x0 + (i + 1) * step, y);
    });
    g.stroke();
  }

  // ------------------------------------------------------------ moving the window

  private placeWindow() {
    const saved = localStorage.getItem(POSITION_KEY);
    let x = window.innerWidth - this.win.offsetWidth - 490;
    let y = 70;
    if (saved) {
      try {
        [x, y] = JSON.parse(saved);
      } catch {
        /* keep the default */
      }
    }
    this.moveTo(x, y);
  }

  private moveTo(x: number, y: number) {
    // Keep the title bar on screen so the window can always be moved back
    const maxX = window.innerWidth - Math.min(this.win.offsetWidth, 120);
    const maxY = window.innerHeight - 40;
    this.win.style.left = `${Math.round(Math.max(0, Math.min(maxX, x)))}px`;
    this.win.style.top = `${Math.round(Math.max(0, Math.min(maxY, y)))}px`;
  }

  private makeDraggable(handle: HTMLElement) {
    handle.addEventListener('pointerdown', (e) => {
      if ((e.target as HTMLElement).closest('button') || e.button !== 0) return;
      e.preventDefault();
      const start = { x: e.clientX, y: e.clientY, left: this.win.offsetLeft, top: this.win.offsetTop };
      handle.setPointerCapture(e.pointerId);
      const move = (ev: PointerEvent) => this.moveTo(start.left + ev.clientX - start.x, start.top + ev.clientY - start.y);
      const up = () => {
        handle.removeEventListener('pointermove', move);
        handle.removeEventListener('pointerup', up);
        handle.removeEventListener('pointercancel', up);
        localStorage.setItem(POSITION_KEY, JSON.stringify([this.win.offsetLeft, this.win.offsetTop]));
      };
      handle.addEventListener('pointermove', move);
      handle.addEventListener('pointerup', up);
      handle.addEventListener('pointercancel', up);
    });
    window.addEventListener('resize', () => {
      if (!this.win.hidden) this.moveTo(this.win.offsetLeft, this.win.offsetTop);
    });
  }
}

/** Data-space address of each port's PIN register (what an input reads). */
function pinRegister(port: 'B' | 'C' | 'D'): number {
  return { B: 0x23, C: 0x26, D: 0x29 }[port];
}

/**
 * A PWM duty cycle as a percentage. Whole numbers in between, but one decimal near the ends,
 * so a pin that is still pulsing never reads 0% or 100%: analogWrite(254) is 99.6%, while
 * analogWrite(255) turns PWM off and the pin reads HIGH.
 */
function formatDuty(duty: number): string {
  const pct = duty * 100;
  if (pct < 1 || pct > 99) return `${Math.min(99.9, Math.max(0.1, pct)).toFixed(1)}%`;
  return `${Math.round(pct)}%`;
}

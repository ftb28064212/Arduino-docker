/**
 * More custom SVG parts: bare photoresistor, DC motor (with flag/fan), DIP ICs,
 * A4988 stepper driver, WS2812 LED strip and MFRC522 RFID reader. Pins sit on
 * the 0.1" (9.6 px) grid so the parts plug into breadboards.
 */
import { define, esc, leg, P, SvgPart, type Drawing } from './svg-parts';

/** Bare photoresistor (LDR): a disc with a zig-zag track and two legs. */
export class PhotoresistorElement extends SvgPart {
  protected draw(): Drawing {
    const w = 26;
    const h = 40;
    const x1 = w / 2 - P / 2;
    const x2 = w / 2 + P / 2;
    let track = `M${w / 2 - 7} 5.5`;
    for (let i = 0; i < 5; i++) track += ` h${i % 2 ? -14 : 14} v2.6`;
    track += ' h14';
    return {
      w,
      h,
      pins: [
        { name: '1', x: x1, y: h - 2 },
        { name: '2', x: x2, y: h - 2 },
      ],
      svg: `${leg(x1, 20, x1, h - 2)}${leg(x2, 20, x2, h - 2)}
        <circle cx="${w / 2}" cy="12" r="11" fill="#f2e3c6" stroke="#b8a37a"/>
        <path d="${track}" fill="none" stroke="#c0392b" stroke-width="1.1"/>
        <circle cx="${w / 2}" cy="12" r="11" fill="none" stroke="#e8d7b0" stroke-width="0.8"/>`,
    };
  }
}

/** Small DC motor seen from the front, with an optional flag or fan on the shaft. */
export class DcMotorElement extends SvgPart {
  private rotor: SVGGElement | null = null;
  private label: SVGTextElement | null = null;
  protected afterRender() {
    this.rotor = this.querySelector('.rotor');
    this.label = this.querySelector('.rpm');
  }
  /** Shaft angle in degrees and speed (RPM; negative = reverse), or null when stopped. */
  set speed(s: { angle: number; rpm: number } | null) {
    this.rotor?.setAttribute('transform', `rotate(${(s?.angle ?? 0).toFixed(1)} 40 38)`);
    if (this.label) {
      const rpm = s?.rpm ?? 0;
      this.label.textContent = Math.abs(rpm) < 1 ? '' : `${rpm < 0 ? '↺' : '↻'} ${Math.abs(rpm).toFixed(0)} RPM`;
    }
  }
  protected draw(p: Record<string, any>): Drawing {
    const w = 80;
    const h = 104;
    const xm = 40 - P; // − terminal
    const xp = 40 + P; // + terminal
    const cx = 40;
    const cy = 38;
    let attachment = '';
    if (p.attachment === 'flag') {
      attachment = `<line x1="${cx}" y1="${cy}" x2="${cx}" y2="${cy - 34}" stroke="#6d4c41" stroke-width="2.2" stroke-linecap="round"/>
        <path d="M${cx + 1} ${cy - 34} L${cx + 22} ${cy - 27} L${cx + 1} ${cy - 20} Z" fill="#e53935" stroke="#b71c1c" stroke-width="0.8"/>`;
    } else if (p.attachment === 'fan') {
      const blade = (a: number) =>
        `<path d="M${cx} ${cy} C${cx - 8} ${cy - 14} ${cx - 4} ${cy - 33} ${cx + 5} ${cy - 33} C${cx + 12} ${cy - 30} ${cx + 9} ${cy - 14} ${cx} ${cy} Z"
          fill="#42a5f5" fill-opacity="0.9" stroke="#1565c0" stroke-width="0.8" transform="rotate(${a} ${cx} ${cy})"/>`;
      attachment = `${blade(0)}${blade(120)}${blade(240)}<circle cx="${cx}" cy="${cy}" r="5" fill="#1565c0"/>`;
    } else {
      attachment = `<line x1="${cx}" y1="${cy}" x2="${cx + 7}" y2="${cy}" stroke="#555" stroke-width="1.5"/>`;
    }
    return {
      w,
      h,
      pins: [
        { name: '-', x: xm, y: h - 2 },
        { name: '+', x: xp, y: h - 2 },
      ],
      svg: `${leg(xm, 70, xm, h - 2)}${leg(xp, 70, xp, h - 2)}
        <rect x="${xm - 3}" y="66" width="6" height="8" fill="#c9a227"/><rect x="${xp - 3}" y="66" width="6" height="8" fill="#c9a227"/>
        <circle cx="${cx}" cy="${cy}" r="30" fill="#c7ccd1" stroke="#8a9096" stroke-width="1.5"/>
        <circle cx="${cx}" cy="${cy}" r="24" fill="#b3b9bf"/>
        <circle cx="${cx}" cy="${cy}" r="7" fill="#9aa1a8" stroke="#7d848b"/>
        <text x="${xm}" y="${h - 14}" font-size="7" text-anchor="middle" fill="#333">−</text>
        <text x="${xp}" y="${h - 14}" font-size="7" text-anchor="middle" fill="#c62828">+</text>
        <g class="rotor">${attachment}</g>
        <circle cx="${cx}" cy="${cy}" r="2" fill="#666"/>
        <text class="rpm" x="${cx}" y="${cy + 26}" font-size="6.5" text-anchor="middle" fill="#263238" font-weight="bold"></text>`,
    };
  }
}

/**
 * Dual in-line package. `pins` lists the pin names in pin-number order; pin 1 is
 * bottom left (notch on the left), numbering runs counter-clockwise. The two rows
 * are 0.3" apart, so the chip straddles a breadboard's middle channel.
 */
export class DipElement extends SvgPart {
  protected draw(p: Record<string, any>): Drawing {
    const names: string[] = p.pins ?? ['1', '2', '3', '4', '5', '6', '7', '8'];
    const half = names.length / 2;
    const w = (half + 1) * P;
    const top = 22; // room for the pin names
    const bottom = top + 3 * P;
    const h = bottom + 22;
    const pins = names.map((name, i) => {
      const n = i + 1;
      return n <= half ? { name, x: P * n, y: bottom } : { name, x: P * (names.length - n + 1), y: top };
    });
    const inside = !!p.inside;
    const label = (pin: { name: string; x: number; y: number }) => {
      const text = esc(p.labels?.[pin.name] ?? pin.name);
      if (inside) {
        // Along the chip's edge, next to the leg, the right way up
        const y = pin.y === top ? top + 8.6 : bottom - 5;
        // Squeezed to fit between the neighbouring legs (they are one pitch apart)
        const fit = text.length > 2 ? ` textLength="${P - 2.6}" lengthAdjust="spacingAndGlyphs"` : '';
        return `<text x="${pin.x}" y="${y}" font-size="5" text-anchor="middle" fill="#cfd8dc"${fit}>${text}</text>`;
      }
      return pin.y === top
        ? `<text x="${pin.x + 1.3}" y="${top - 4}" font-size="5.5" fill="#455a64" transform="rotate(-90 ${pin.x + 1.3} ${top - 4})">${text}</text>`
        : `<text x="${pin.x + 1.3}" y="${bottom + 4}" font-size="5.5" fill="#455a64" text-anchor="end" transform="rotate(-90 ${pin.x + 1.3} ${bottom + 4})">${text}</text>`;
    };
    return {
      w,
      h,
      pins,
      svg: `${pins.map((pin) => `<rect x="${pin.x - 1.6}" y="${pin.y - 2.6}" width="3.2" height="5.2" fill="#c0c6cc"/>`).join('')}
        <rect x="2" y="${top + 2}" width="${w - 4}" height="${bottom - top - 4}" rx="1.5" fill="#2b2b2b" stroke="#111"/>
        <path d="M2 ${top + P * 1.5 - 3.5} a3.5 3.5 0 0 1 0 7" fill="#1a1a1a"/>
        ${inside ? '' : `<circle cx="7" cy="${bottom - 6}" r="1.4" fill="#555"/>`}
        <text x="${w / 2}" y="${(top + bottom) / 2 + (inside ? 2 : 2.6)}" font-size="${inside ? 5.6 : 7.5}" text-anchor="middle" fill="#e0e0e0" font-family="monospace">${esc(p.label ?? '')}</text>
        ${pins.map(label).join('')}`,
    };
  }
}

/** A4988 stepper driver carrier: control pins on the top row, power and coils on the bottom row. */
export class A4988Element extends SvgPart {
  private led: SVGElement | null = null;
  protected afterRender() {
    this.led = this.querySelector('.led');
  }
  set active(on: boolean) {
    this.led?.setAttribute('fill', on ? '#64ffda' : '#1b3a33');
  }
  protected draw(): Drawing {
    const topNames = ['EN', 'MS1', 'MS2', 'MS3', 'RESET', 'SLEEP', 'STEP', 'DIR'];
    const bottomNames = ['VMOT', 'GND', '2B', '2A', '1A', '1B', 'VDD', 'GND.2'];
    const w = 9 * P;
    const top = 6;
    const bottom = top + 5 * P;
    const h = bottom + 6;
    const pins = [
      ...topNames.map((name, i) => ({ name, x: P * (i + 1), y: top })),
      ...bottomNames.map((name, i) => ({ name, x: P * (i + 1), y: bottom })),
    ];
    const short = (n: string) => n.replace('RESET', 'RST').replace('SLEEP', 'SLP').replace('.2', '');
    return {
      w,
      h,
      pins,
      svg: `<rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="2" fill="#1f7a4d" stroke="#145233"/>
        ${pins.map((pin) => `<circle cx="${pin.x}" cy="${pin.y}" r="2.6" fill="#d4af37" stroke="#8a6d1d" stroke-width="0.6"/>`).join('')}
        ${pins
          .map((pin) => {
            const x = pin.x + 1.2;
            const y = pin.y === top ? top + 4 : bottom - 4;
            return `<text x="${x}" y="${y}" font-size="5" text-anchor="${pin.y === top ? 'end' : 'start'}" fill="#fff" transform="rotate(-90 ${x} ${y})">${short(pin.name)}</text>`;
          })
          .join('')}
        <rect x="${w / 2 - 14}" y="${top + 15}" width="28" height="${bottom - top - 30}" rx="1" fill="#222"/>
        <text x="${w / 2}" y="${(top + bottom) / 2 + 2}" font-size="5.5" text-anchor="middle" fill="#ddd" font-family="monospace">A4988</text>
        <circle cx="${w - 14}" cy="${(top + bottom) / 2}" r="3.2" fill="#e0e0e0" stroke="#999"/><line x1="${w - 16}" y1="${(top + bottom) / 2}" x2="${w - 12}" y2="${(top + bottom) / 2}" stroke="#666"/>
        <circle class="led" cx="12" cy="${(top + bottom) / 2}" r="2" fill="#1b3a33"/>`,
    };
  }
}

/** WS2812 ("NeoPixel") LED strip with a configurable number of LEDs. */
export class Ws2812StripElement extends SvgPart {
  private dots: SVGElement[] = [];
  protected afterRender() {
    this.dots = [...this.querySelectorAll<SVGElement>('.px')];
  }
  /** One [r, g, b] (0-255) per LED. */
  set colors(c: [number, number, number][]) {
    const boost = (x: number) => Math.round(255 * Math.sqrt(x / 255)); // make dim LEDs visible
    this.dots.forEach((dot, i) => {
      const [r, g, b] = c[i] ?? [0, 0, 0];
      const lit = r + g + b > 0;
      dot.setAttribute('fill', lit ? `rgb(${boost(r)},${boost(g)},${boost(b)})` : '#f4f4f4');
      dot.style.filter = lit ? `drop-shadow(0 0 3px rgb(${r},${g},${b}))` : '';
    });
  }
  protected draw(p: Record<string, any>): Drawing {
    const count = Math.max(1, Math.min(144, Math.round(Number(p.count) || 8)));
    const pitch = 2 * P;
    const x0 = 20;
    const w = x0 + count * pitch + 4;
    const h = 4 * P;
    const ys = [P, 2 * P, 3 * P];
    const names = ['GND', 'DIN', '5V'];
    let leds = '';
    for (let i = 0; i < count; i++) {
      const x = x0 + i * pitch + pitch / 2;
      leds += `<rect x="${x - 6}" y="${h / 2 - 6}" width="12" height="12" rx="1" fill="#fff" stroke="#ccc" stroke-width="0.6"/>
        <circle class="px" cx="${x}" cy="${h / 2}" r="4.2" fill="#f4f4f4" stroke="#ddd" stroke-width="0.5"/>`;
    }
    return {
      w,
      h,
      pins: names.map((name, i) => ({ name, x: 4, y: ys[i] })),
      svg: `<rect x="8" y="3" width="${w - 9}" height="${h - 6}" rx="2" fill="#1c1c1c"/>
        ${ys.map((y) => `<rect x="1" y="${y - 2}" width="10" height="4" fill="#c0c6cc"/>`).join('')}
        ${names.map((n, i) => `<text x="12" y="${ys[i] + 1.6}" font-size="5.4" fill="#ccc">${n}</text>`).join('')}
        ${leds}`,
    };
  }
}

const TAG_LABELS: Record<string, string> = { card: 'card', fob: 'fob' };

/** MFRC522 RFID reader board, with an optional tag (card or key fob) held over it. */
export class Mfrc522Element extends SvgPart {
  private led: SVGElement | null = null;
  protected afterRender() {
    this.led = this.querySelector('.led');
  }
  set powered(on: boolean) {
    this.led?.setAttribute('fill', on ? '#ff3b30' : '#5a1a1a');
  }
  protected draw(p: Record<string, any>): Drawing {
    const names = ['SDA', 'SCK', 'MOSI', 'MISO', 'IRQ', 'GND', 'RST', '3.3V'];
    const w = 9 * P;
    const h = 118;
    const pinY = h - 5;
    let tag = '';
    if (TAG_LABELS[p.tag] === 'card') {
      tag = `<g transform="rotate(-12 44 40)"><rect x="14" y="14" width="64" height="42" rx="4" fill="#fafafa" fill-opacity="0.93" stroke="#90a4ae"/>
        <text x="46" y="38" font-size="6.5" text-anchor="middle" fill="#607d8b">RFID CARD</text></g>`;
    } else if (TAG_LABELS[p.tag] === 'fob') {
      tag = `<g transform="rotate(20 46 40)"><path d="M46 12 C62 12 66 28 66 40 C66 56 56 66 46 66 C36 66 26 56 26 40 C26 28 30 12 46 12 Z" fill="#1e88e5" fill-opacity="0.95" stroke="#0d47a1"/>
        <circle cx="46" cy="20" r="3.5" fill="#fff"/><text x="46" y="46" font-size="5.5" text-anchor="middle" fill="#e3f2fd">KEY FOB</text></g>`;
    }
    return {
      w,
      h,
      pins: names.map((name, i) => ({ name, x: P * (i + 1), y: pinY })),
      svg: `<rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="3" fill="#1c5fb8" stroke="#123f7a"/>
        <rect x="9" y="8" width="${w - 18}" height="62" rx="6" fill="none" stroke="#9cc3f5" stroke-width="2"/>
        <rect x="14" y="13" width="${w - 28}" height="52" rx="5" fill="none" stroke="#9cc3f5" stroke-width="2"/>
        <rect x="19" y="18" width="${w - 38}" height="42" rx="4" fill="none" stroke="#9cc3f5" stroke-width="2"/>
        <rect x="${w / 2 - 10}" y="76" width="20" height="16" rx="1" fill="#222"/>
        <text x="${w / 2}" y="86" font-size="5" text-anchor="middle" fill="#bbb">RC522</text>
        <circle class="led" cx="${w - 12}" cy="84" r="2.4" fill="#5a1a1a"/>
        ${names.map((n, i) => `<circle cx="${P * (i + 1)}" cy="${pinY}" r="2.6" fill="#d4af37" stroke="#8a6d1d" stroke-width="0.6"/>
          <text x="${P * (i + 1) + 1.4}" y="${pinY - 5}" font-size="5.2" fill="#fff" transform="rotate(-90 ${P * (i + 1) + 1.4} ${pinY - 5})">${n}</text>`).join('')}
        ${tag}`,
    };
  }
}

/**
 * Stepper motor: the wokwi NEMA 17 graphic with an optional arm on the shaft
 * (and a scale on the face) so the shaft position can be read at a glance.
 */
export class StepperMotorElement extends HTMLElement {
  readonly motor = document.createElement('wokwi-stepper-motor') as any;
  private overlay = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  private _props: Record<string, any> = {};
  private _angle = 0;
  /** Shaft centre in px (half of the 42.3 mm frame). */
  static readonly CX = (42.3 / 2) * 3.78;

  constructor() {
    super();
    this.motor.size = 17;
    this.motor.style.display = 'block';
    this.overlay.setAttribute('width', '164');
    this.overlay.setAttribute('height', '164');
    this.overlay.style.cssText = 'position:absolute;left:0;top:0;overflow:visible;pointer-events:none';
  }
  get updateComplete() {
    return this.motor.updateComplete;
  }
  get pinInfo() {
    return this.motor.pinInfo;
  }
  connectedCallback() {
    if (this.motor.parentNode !== this) {
      this.style.display = 'block';
      this.style.position = 'relative';
      this.append(this.motor, this.overlay);
      this.draw();
    }
  }
  get props() {
    return this._props;
  }
  set props(p: Record<string, any>) {
    this._props = { ...p };
    this.draw();
  }
  set angle(a: number) {
    this._angle = a;
    this.motor.angle = a;
    this.overlay.querySelector('.arm')?.setAttribute('transform', `rotate(${a.toFixed(2)} ${StepperMotorElement.CX} ${StepperMotorElement.CX})`);
  }
  get angle() {
    return this._angle;
  }
  set value(v: string) {
    this.motor.value = v;
  }
  set units(u: string) {
    this.motor.units = u;
  }
  private draw() {
    const c = StepperMotorElement.CX;
    const kind = this._props.attachment ?? 'arm';
    this.motor.arrow = kind === 'arrow' ? '#e53935' : '';
    if (kind !== 'arm') {
      this.overlay.innerHTML = '';
      return;
    }
    // Scale: a tick every 30°, longer ones every 90°
    let ticks = '';
    for (let deg = 0; deg < 360; deg += 30) {
      const long = deg % 90 === 0;
      const r1 = long ? 64 : 67;
      const a = (deg * Math.PI) / 180;
      ticks += `<line x1="${c + Math.sin(a) * r1}" y1="${c - Math.cos(a) * r1}" x2="${c + Math.sin(a) * 72}" y2="${c - Math.cos(a) * 72}" stroke="#37474f" stroke-width="${long ? 2 : 1.2}" stroke-linecap="round"/>`;
    }
    this.overlay.innerHTML = `${ticks}
      <g class="arm" transform="rotate(${this._angle} ${c} ${c})">
        <path d="M${c - 8} ${c + 14} L${c - 5} ${c - 56} L${c} ${c - 66} L${c + 5} ${c - 56} L${c + 8} ${c + 14} Z"
          fill="#eceff1" stroke="#546e7a" stroke-width="1.2" stroke-linejoin="round" opacity="0.95"/>
        <path d="M${c - 5} ${c - 56} L${c} ${c - 66} L${c + 5} ${c - 56} Z" fill="#e53935"/>
        <circle cx="${c}" cy="${c}" r="10" fill="#b0bec5" stroke="#546e7a" stroke-width="1.2"/>
        <circle cx="${c}" cy="${c}" r="2.6" fill="#455a64"/>
      </g>`;
  }
}

/** Panel colours of common 0.96" OLED modules: [top 16 rows, the rest]. */
export const OLED_COLORS: Record<string, { label: string; top: string; rest: string }> = {
  white: { label: 'White', top: '#eef6ff', rest: '#eef6ff' },
  blue: { label: 'Blue', top: '#4fc3f7', rest: '#4fc3f7' },
  'yellow-blue': { label: 'Yellow top, blue bottom', top: '#ffd740', rest: '#4fc3f7' },
};

/**
 * 0.96" 128x64 I2C OLED module (SSD1306) with the usual GND VCC SCL SDA
 * header. The screen is a canvas with one canvas pixel per OLED pixel.
 */
export class OledElement extends SvgPart {
  static readonly SCREEN = { x: 8, y: 36 };
  private canvas = document.createElement('canvas');
  private image = new ImageData(128, 64);
  private lit: Uint8Array | null = null;
  private brightness = 1;
  constructor() {
    super();
    this.canvas.width = 128;
    this.canvas.height = 64;
    Object.assign(this.canvas.style, {
      position: 'absolute',
      left: `${OledElement.SCREEN.x}px`,
      top: `${OledElement.SCREEN.y}px`,
      width: '128px',
      height: '64px',
      imageRendering: 'pixelated',
      pointerEvents: 'none',
    });
  }
  protected afterRender() {
    this.style.position = 'relative';
    this.appendChild(this.canvas);
    this.paint();
  }
  /** Show a frame: `lit` holds one byte per pixel, row by row (null = screen off). */
  show(lit: Uint8Array | null, brightness = 1) {
    this.lit = lit;
    this.brightness = brightness;
    this.paint();
  }
  private paint() {
    const ctx = this.canvas.getContext('2d');
    if (!ctx) return;
    const colors = OLED_COLORS[this.props.color] ?? OLED_COLORS.white;
    const rgb = (hex: string) => [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * (0.35 + 0.65 * this.brightness)));
    const top = rgb(colors.top);
    const rest = rgb(colors.rest);
    const d = this.image.data;
    for (let i = 0; i < 128 * 64; i++) {
      const on = this.lit?.[i];
      const c = i < 128 * 16 ? top : rest;
      d[i * 4] = on ? c[0] : 8;
      d[i * 4 + 1] = on ? c[1] : 10;
      d[i * 4 + 2] = on ? c[2] : 14;
      d[i * 4 + 3] = 255;
    }
    ctx.putImageData(this.image, 0, 0);
  }
  protected draw(): Drawing {
    const names = ['GND', 'VCC', 'SCL', 'SDA'];
    const w = 15 * P;
    const h = 128;
    const { x: sx, y: sy } = OledElement.SCREEN;
    const hole = (x: number, y: number) => `<circle cx="${x}" cy="${y}" r="4" fill="#f4f4f4" stroke="#c9a54a" stroke-width="1.6"/>`;
    return {
      w,
      h,
      pins: names.map((name, i) => ({ name, x: P * (i + 6), y: 7 })),
      svg: `<rect x="0.5" y="0.5" width="${w - 1}" height="${h - 1}" rx="5" fill="#1d4f91" stroke="#123a6c"/>
        ${hole(8, 8)}${hole(w - 8, 8)}${hole(8, h - 8)}${hole(w - 8, h - 8)}
        ${names.map((n, i) => `<circle cx="${P * (i + 6)}" cy="7" r="3" fill="#d4af37" stroke="#8a6d1d" stroke-width="0.6"/>
          <text x="${P * (i + 6) + 1.6}" y="23" font-size="5.4" fill="#fff" transform="rotate(-90 ${P * (i + 6) + 1.6} 23)">${n}</text>`).join('')}
        <rect x="${sx - 5}" y="${sy - 11}" width="${128 + 10}" height="${64 + 22}" rx="2" fill="#111417" stroke="#2b3036"/>
        <rect x="${sx - 1}" y="${sy - 1}" width="130" height="66" fill="#080a0e"/>
        <rect x="${w / 2 - 14}" y="${sy + 75}" width="28" height="6" fill="#c7a062" opacity="0.9"/>`,
    };
  }
}

/**
 * DC-DC converter module (LM2596 buck or MT3608 boost) with a small voltmeter
 * showing the output. IN+/IN− on the left, OUT+/OUT− on the right.
 */
export class ConverterElement extends SvgPart {
  private display: SVGTextElement | null = null;
  protected afterRender() {
    this.display = this.querySelector('.readout');
    this.reading = null;
  }
  set reading(r: { vout: number; on: boolean } | null) {
    if (!this.display) return;
    const fmt = (v: number) => (v >= 9.995 ? v.toFixed(1) : v.toFixed(2));
    if (!r) {
      this.display.textContent = fmt(Number(this.props.voltage) || 5);
      this.display.setAttribute('opacity', '0.35');
    } else {
      this.display.textContent = r.on || r.vout > 0.05 ? fmt(Math.max(0, r.vout)) : '';
      this.display.setAttribute('opacity', '1');
    }
  }
  protected draw(p: Record<string, any>): Drawing {
    const boost = p.kind === 'boost';
    const w = (boost ? 13 : 16) * P;
    const h = 8 * P;
    const y1 = 2 * P;
    const y2 = 6 * P;
    const pad = (x: number, y: number) =>
      `<rect x="${x - 4.5}" y="${y - 4.5}" width="9" height="9" rx="1.5" fill="#d9b44a" stroke="#8a6d1d" stroke-width="0.6"/><circle cx="${x}" cy="${y}" r="2.2" fill="#6b5414"/>`;
    const label = (x: number, y: number, t: string, anchor: string) =>
      `<text x="${x}" y="${y}" font-size="5.5" font-weight="700" fill="#fff" text-anchor="${anchor}">${t}</text>`;
    const cx = w / 2;
    // Inductor, controller chip, trimmer and the display, laid out between the pads
    const inductor = boost
      ? `<rect x="${cx - 31}" y="14" width="22" height="22" rx="3" fill="#2b2b2b"/><text x="${cx - 20}" y="28" font-size="6" text-anchor="middle" fill="#bbb">22</text>`
      : `<circle cx="${cx - 26}" cy="${h / 2 - 4}" r="17" fill="#2a2a2a" stroke="#111"/><circle cx="${cx - 26}" cy="${h / 2 - 4}" r="11" fill="#b87333"/><circle cx="${cx - 26}" cy="${h / 2 - 4}" r="5" fill="#2a2a2a"/>`;
    const chip = boost
      ? `<rect x="${cx - 3}" y="16" width="10" height="7" fill="#222"/><text x="${cx + 2}" y="29" font-size="3.6" text-anchor="middle" fill="#ddd">MT3608</text>`
      : `<rect x="${cx + 2}" y="8" width="22" height="16" rx="1" fill="#222"/><rect x="${cx + 4}" y="4" width="18" height="5" fill="#bbb"/><text x="${cx + 13}" y="18" font-size="4" text-anchor="middle" fill="#ddd">LM2596</text>`;
    const trimX = boost ? cx + 20 : cx + 40;
    const trim = `<rect x="${trimX - 7}" y="10" width="14" height="14" rx="1" fill="#1e5bd8" stroke="#0d3a99"/><circle cx="${trimX}" cy="17" r="3.4" fill="#e0c068"/><line x1="${trimX - 2.4}" y1="17" x2="${trimX + 2.4}" y2="17" stroke="#7a5c10" stroke-width="1"/>`;
    const dw = boost ? 34 : 40;
    const dx = boost ? cx - 12 : cx + 4;
    const dy = h - 30;
    return {
      w,
      h,
      pins: [
        { name: 'IN+', x: P, y: y1 },
        { name: 'IN-', x: P, y: y2 },
        { name: 'OUT+', x: w - P, y: y1 },
        { name: 'OUT-', x: w - P, y: y2 },
      ],
      svg: `<rect x="0.5" y="0.5" width="${w - 1}" height="${h - 1}" rx="3" fill="${boost ? '#1b6e3a' : '#174a9c'}" stroke="${boost ? '#0f4424' : '#0f3370'}"/>
        ${pad(P, y1)}${pad(P, y2)}${pad(w - P, y1)}${pad(w - P, y2)}
        ${label(P + 7, y1 + 2, 'IN+', 'start')}${label(P + 7, y2 + 2, 'IN−', 'start')}
        ${label(w - P - 7, y1 + 2, 'OUT+', 'end')}${label(w - P - 7, y2 + 2, 'OUT−', 'end')}
        ${inductor}${chip}${trim}
        <rect x="${dx}" y="${dy}" width="${dw}" height="16" rx="1.5" fill="#1a0505" stroke="#000"/>
        <text class="readout" x="${dx + dw - 4}" y="${dy + 12.2}" font-size="11" font-family="monospace" font-weight="700" text-anchor="end" fill="#ff3b30"></text>
        <text x="${cx}" y="${h - 4}" font-size="4.6" text-anchor="middle" fill="#cfe0ff">${boost ? 'BOOST · MT3608' : 'BUCK · LM2596'}</text>`,
    };
  }
}

/**
 * Analog thumb joystick module. While simulating, drag the stick: xValue and yValue follow it
 * continuously from -1 to 1 (left and up are positive, as on the real module, whose HORZ and VERT
 * read high to the left and up) and spring back to the centre on release. Hold the SEL button to
 * press the stick. Same size and pins as the wokwi joystick, so circuits keep their wiring.
 */
export class JoystickElement extends SvgPart {
  xValue = 0;
  yValue = 0;
  pressed = false;
  private cap: SVGGElement | null = null;
  private dot: SVGCircleElement | null = null;
  private static readonly CX = 51.5;
  private static readonly CY = 50;
  private static readonly TRAVEL = 17;

  protected draw(): Drawing {
    const { CX, CY } = JoystickElement;
    const pins = ['VCC', 'VERT', 'HORZ', 'SEL', 'GND'];
    const px = (i: number) => 33 + 9.6 * i;
    return {
      w: 103,
      h: 120,
      pins: pins.map((name, i) => ({ name, x: px(i), y: 115.8 })),
      svg: `<rect x="0.5" y="0.5" width="102" height="112" rx="4" fill="#c0102e" stroke="#8a0a20"/>
        ${[[8, 8], [95, 8], [8, 95], [95, 95]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4.2" fill="#fff" stroke="#e0e0e0"/>`).join('')}
        <rect x="14" y="11.5" width="75" height="77" rx="5" fill="#1d1d1f"/>
        <circle cx="${CX}" cy="${CY}" r="35" fill="#2c2c2e" stroke="#444" stroke-width="1.2"/>
        <circle cx="${CX}" cy="${CY}" r="${JoystickElement.TRAVEL + 3}" fill="none" stroke="#555" stroke-dasharray="2 3"/>
        <line x1="${CX - 33}" y1="${CY}" x2="${CX + 33}" y2="${CY}" stroke="#3d3d40" stroke-width="0.8"/>
        <line x1="${CX}" y1="${CY - 33}" x2="${CX}" y2="${CY + 33}" stroke="#3d3d40" stroke-width="0.8"/>
        <g class="cap" style="cursor:grab">
          <circle cx="${CX}" cy="${CY}" r="19" fill="#505055" stroke="#1a1a1a" stroke-width="1.5"/>
          <circle cx="${CX}" cy="${CY}" r="15" fill="#626268"/>
          ${[0, 1, 2, 3, 4, 5].map((i) => `<circle cx="${CX + 9 * Math.cos((i * Math.PI) / 3)}" cy="${CY + 9 * Math.sin((i * Math.PI) / 3)}" r="1.3" fill="#4a4a4f"/>`).join('')}
          <circle class="dot" cx="${CX}" cy="${CY}" r="3.5" fill="#4a4a4f"/>
        </g>
        <g class="sel" style="cursor:pointer">
          <rect x="74" y="91" width="22" height="13" rx="3" fill="#202022" stroke="#000"/>
          <text x="85" y="100.3" font-size="7" text-anchor="middle" fill="#fff" font-weight="bold">SEL</text>
        </g>
        <text x="8" y="104" font-size="5.5" fill="#fff">Analog</text><text x="8" y="110" font-size="5.5" fill="#fff">Joystick</text>
        ${pins.map((name, i) => `<rect x="${px(i) - 3}" y="108" width="6" height="12" fill="#bbb"/><text transform="translate(${px(i) + 1.8} 106) rotate(-90)" font-size="5" fill="#fff">${name}</text>`).join('')}`,
    };
  }

  protected afterRender() {
    this.cap = this.querySelector('.cap');
    this.dot = this.querySelector('.dot');
    const svg = this.querySelector('svg')!;
    const live = () => !!this.closest('.canvas.running');
    const local = (e: PointerEvent) => {
      const m = svg.getScreenCTM();
      if (!m) return { x: 0, y: 0 };
      const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
      return { x: pt.x, y: pt.y };
    };

    this.cap!.addEventListener('pointerdown', (e) => {
      if (!live() || e.button !== 0) return;
      e.preventDefault();
      const start = local(e);
      const from = { x: this.xValue, y: this.yValue };
      const T = JoystickElement.TRAVEL;
      const capEl = this.cap!;
      capEl.setPointerCapture(e.pointerId);
      capEl.style.cursor = 'grabbing';
      const move = (ev: PointerEvent) => {
        const p = local(ev);
        let x = from.x - (p.x - start.x) / T;
        let y = from.y - (p.y - start.y) / T;
        const r = Math.hypot(x, y);
        if (r > 1) {
          x /= r;
          y /= r;
        }
        this.setPosition(x, y);
      };
      const up = () => {
        capEl.removeEventListener('pointermove', move);
        capEl.removeEventListener('pointerup', up);
        capEl.removeEventListener('pointercancel', up);
        capEl.style.cursor = 'grab';
        this.setPosition(0, 0); // springs back to the centre
      };
      capEl.addEventListener('pointermove', move);
      capEl.addEventListener('pointerup', up);
      capEl.addEventListener('pointercancel', up);
    });

    const sel = this.querySelector('.sel') as SVGGElement;
    sel.addEventListener('pointerdown', (e) => {
      if (!live() || e.button !== 0) return;
      e.preventDefault();
      sel.setPointerCapture(e.pointerId);
      this.setPressed(true);
      const up = () => {
        sel.removeEventListener('pointerup', up);
        sel.removeEventListener('pointercancel', up);
        this.setPressed(false);
      };
      sel.addEventListener('pointerup', up);
      sel.addEventListener('pointercancel', up);
    });
    this.showPosition();
  }

  /** Move the stick (both values -1..1) and tell the simulation. */
  setPosition(x: number, y: number) {
    this.xValue = Math.max(-1, Math.min(1, x));
    this.yValue = Math.max(-1, Math.min(1, y));
    this.showPosition();
    this.dispatchEvent(new InputEvent('input'));
  }

  setPressed(pressed: boolean) {
    if (pressed === this.pressed) return;
    this.pressed = pressed;
    const rect = this.querySelector('.sel rect');
    rect?.setAttribute('fill', pressed ? '#00897b' : '#202022');
    this.dot?.setAttribute('fill', pressed ? '#00897b' : '#4a4a4f');
    this.dispatchEvent(new Event(pressed ? 'button-press' : 'button-release'));
  }

  private showPosition() {
    const T = JoystickElement.TRAVEL;
    this.cap?.setAttribute('transform', `translate(${(-this.xValue * T).toFixed(2)} ${(-this.yValue * T).toFixed(2)})`);
  }
}

define('sim-ldr', PhotoresistorElement);
define('sim-joystick', JoystickElement);
define('sim-stepper', StepperMotorElement);
define('sim-dc-motor', DcMotorElement);
define('sim-dip', DipElement);
define('sim-a4988', A4988Element);
define('sim-ws2812', Ws2812StripElement);
define('sim-rfid', Mfrc522Element);
define('sim-oled', OledElement);
define('sim-converter', ConverterElement);

/**
 * The wokwi IR remote positions every letter of its labels for one particular
 * font, so with other fonts MENU and TEST spill out of their buttons and the
 * digits sit off-centre. Replace those labels with centred text of a fixed width.
 */
export async function fixIrRemoteLabels(el: any) {
  await el.updateComplete;
  const svg: SVGSVGElement | null | undefined = el.shadowRoot?.querySelector('svg');
  if (!svg || svg.querySelector('.sim-labels')) return;
  const overlay = svg.querySelector('g[style*="pointer-events"]');
  for (const text of [...svg.querySelectorAll('text')]) text.remove();
  const NS = 'http://www.w3.org/2000/svg';
  const g = document.createElementNS(NS, 'g');
  g.setAttribute('class', 'sim-labels');
  g.setAttribute('font-family', 'Arial, Helvetica, "Liberation Sans", sans-serif');
  g.setAttribute('font-weight', '700');
  g.setAttribute('text-anchor', 'middle');
  g.style.pointerEvents = 'none';
  const label = (x: number, y: number, s: string, size: number, fill: string, width?: number) => {
    const t = document.createElementNS(NS, 'text');
    t.setAttribute('x', String(x));
    // Baseline below the centre by about half the cap height
    t.setAttribute('y', String(y + size * 0.36));
    t.setAttribute('font-size', `${size}px`);
    t.setAttribute('fill', fill);
    if (width) {
      t.setAttribute('textLength', String(width));
      t.setAttribute('lengthAdjust', 'spacingAndGlyphs');
    }
    t.textContent = s;
    g.appendChild(t);
  };
  label(121.4, 37.9, 'MENU', 7.6, '#e6252e', 22);
  label(29.6, 75.2, 'TEST', 7.6, '#e6252e', 19);
  const cols = [29.6, 75.5, 121.4];
  label(cols[0], 152, '0', 14, '#121115');
  label(cols[2], 152, 'C', 14, '#121115');
  ['1', '2', '3', '4', '5', '6', '7', '8', '9'].forEach((d, i) => label(cols[i % 3], [190, 228, 266][Math.floor(i / 3)], d, 14, '#121115'));
  (overlay ?? svg).appendChild(g);
}

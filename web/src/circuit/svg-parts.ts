/**
 * Simple SVG components that are not part of @wokwi/elements: capacitors,
 * diodes, transistors and batteries. Pins sit on a 0.1" (9.6 px) grid so the
 * parts plug into breadboards.
 */

export const P = 9.6;

export interface Drawing {
  w: number;
  h: number;
  svg: string;
  pins: { name: string; x: number; y: number }[];
}

export const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** Base class: set `props` and the element redraws itself. */
export abstract class SvgPart extends HTMLElement {
  readonly updateComplete = Promise.resolve(true);
  private _props: Record<string, any> = {};
  private drawing: Drawing | null = null;

  get props() {
    return this._props;
  }
  set props(p: Record<string, any>) {
    this._props = { ...p };
    this.render();
  }

  get pinInfo() {
    if (!this.drawing) this.drawing = this.draw(this._props);
    return this.drawing.pins.map((p) => ({ ...p, signals: [] }));
  }

  connectedCallback() {
    this.render();
  }

  protected abstract draw(p: Record<string, any>): Drawing;

  private render() {
    const d = (this.drawing = this.draw(this._props));
    this.style.display = 'block';
    this.style.width = `${d.w}px`;
    this.style.height = `${d.h}px`;
    this.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="${d.w}" height="${d.h}" viewBox="0 0 ${d.w} ${d.h}"
      font-family="sans-serif">${d.svg}</svg>`;
    this.afterRender();
  }

  /** Subclasses look up the SVG nodes they animate here. */
  protected afterRender() {}
}

export const leg = (x1: number, y1: number, x2: number, y2: number) =>
  `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#a7acb1" stroke-width="1.3" stroke-linecap="round"/>`;

/** Format a value in farads, e.g. 1e-7 -> "100nF". */
export function formatFarads(f: number) {
  const units: [number, string][] = [[1e-3, 'mF'], [1e-6, 'µF'], [1e-9, 'nF'], [1e-12, 'pF']];
  for (const [scale, unit] of units) {
    if (f >= scale * 0.999) return `${+(f / scale).toPrecision(3)}${unit}`;
  }
  return `${f}F`;
}

/** Three-digit ceramic capacitor code, e.g. 100 nF -> "104". */
function ceramicCode(f: number) {
  const pf = Math.round(f * 1e12);
  if (pf < 100) return String(pf);
  const exp = Math.floor(Math.log10(pf)) - 1;
  return `${Math.round(pf / 10 ** exp)}${exp}`;
}

export class CeramicCapacitorElement extends SvgPart {
  protected draw(p: Record<string, any>): Drawing {
    const w = 28;
    const h = 40;
    const x1 = w / 2 - P / 2;
    const x2 = w / 2 + P / 2;
    return {
      w,
      h,
      pins: [
        { name: '1', x: x1, y: h - 2 },
        { name: '2', x: x2, y: h - 2 },
      ],
      svg: `${leg(x1, 18, x1, h - 2)}${leg(x2, 18, x2, h - 2)}
        <ellipse cx="${w / 2}" cy="13" rx="12" ry="11" fill="#e3a23c" stroke="#b97a1f"/>
        <text x="${w / 2}" y="15.5" font-size="7" text-anchor="middle" fill="#5a3a0a">${esc(ceramicCode(Number(p.value) || 1e-7))}</text>`,
    };
  }
}

export class ElectrolyticCapacitorElement extends SvgPart {
  protected draw(p: Record<string, any>): Drawing {
    const w = 30;
    const h = 60;
    const xm = w / 2 - P / 2; // negative leg
    const xp = w / 2 + P / 2; // positive leg
    return {
      w,
      h,
      pins: [
        { name: '-', x: xm, y: h - 2 },
        { name: '+', x: xp, y: h - 2 },
      ],
      svg: `${leg(xm, 40, xm, h - 2)}${leg(xp, 40, xp, h - 2)}
        <rect x="2" y="1" width="${w - 4}" height="42" rx="4" fill="#1f4aa8" stroke="#14316f"/>
        <rect x="2" y="1" width="7" height="42" rx="3" fill="#c9d3e6"/>
        <text x="5.5" y="12" font-size="6" text-anchor="middle" fill="#1f4aa8">−</text>
        <text x="5.5" y="24" font-size="6" text-anchor="middle" fill="#1f4aa8">−</text>
        <text x="5.5" y="36" font-size="6" text-anchor="middle" fill="#1f4aa8">−</text>
        <ellipse cx="${w / 2}" cy="3" rx="${w / 2 - 3}" ry="2" fill="#9aa6b8"/>
        <text x="18.5" y="25" font-size="5.5" text-anchor="middle" fill="#fff" transform="rotate(-90 18.5 22)">${esc(formatFarads(Number(p.value) || 1e-4))}</text>
        <text x="${xp}" y="${h - 6}" font-size="5" text-anchor="middle" fill="#c62828" dx="4">+</text>`,
    };
  }
}

const DIODE_STYLES: Record<string, { body: string; band: string }> = {
  glass: { body: '#e8823a', band: '#222' },
  black: { body: '#1d1d1d', band: '#cfd3d6' },
};

export class DiodeElement extends SvgPart {
  protected draw(p: Record<string, any>): Drawing {
    const w = 58;
    const h = 12;
    const style = DIODE_STYLES[p.style] ?? DIODE_STYLES.black;
    const glass = p.style === 'glass';
    return {
      w,
      h,
      pins: [
        { name: 'A', x: 5, y: h / 2 },
        { name: 'C', x: 5 + 5 * P, y: h / 2 },
      ],
      svg: `${leg(5, h / 2, w - 5, h / 2)}
        <rect x="17" y="${glass ? 2.5 : 1.5}" width="24" height="${glass ? 7 : 9}" rx="2.5" fill="${style.body}" ${glass ? 'fill-opacity="0.85"' : ''}/>
        <rect x="35" y="${glass ? 2.5 : 1.5}" width="3" height="${glass ? 7 : 9}" fill="${style.band}"/>
        ${p.label ? `<text x="26" y="${h / 2 + 1.8}" font-size="4.6" text-anchor="middle" fill="${glass ? '#4a2200' : '#ddd'}">${esc(p.label)}</text>` : ''}`,
    };
  }
}

/** TO-92 (small) or TO-220 (power) transistor. `pins` lists the leg names left to right. */
export class TransistorElement extends SvgPart {
  protected draw(p: Record<string, any>): Drawing {
    const names: string[] = p.pins ?? ['E', 'B', 'C'];
    const label: string = p.label ?? '';
    if (p.package === 'TO-220') {
      const w = 40;
      const h = 78;
      const xs = [w / 2 - P, w / 2, w / 2 + P];
      return {
        w,
        h,
        pins: names.map((name, i) => ({ name, x: xs[i], y: h - 2 })),
        svg: `${xs.map((x) => leg(x, 46, x, h - 2)).join('')}
          <rect x="2" y="1" width="${w - 4}" height="22" rx="1.5" fill="#b8bec4" stroke="#8a9198"/>
          <circle cx="${w / 2}" cy="10" r="4.2" fill="#f4f5f7" stroke="#8a9198"/>
          <rect x="2" y="19" width="${w - 4}" height="29" rx="1.5" fill="#1e1e1e"/>
          <text x="${w / 2}" y="31" font-size="5.2" text-anchor="middle" fill="#ddd">${esc(label)}</text>
          ${names.map((n, i) => `<text x="${xs[i]}" y="44" font-size="5" text-anchor="middle" fill="#bbb">${esc(n)}</text>`).join('')}`,
      };
    }
    const w = 30;
    const h = 46;
    const xs = [w / 2 - P, w / 2, w / 2 + P];
    return {
      w,
      h,
      pins: names.map((name, i) => ({ name, x: xs[i], y: h - 2 })),
      svg: `${xs.map((x) => leg(x, 22, x, h - 2)).join('')}
        <path d="M2 24 L2 10 Q2 1 15 1 Q28 1 28 10 L28 24 Z" fill="#1e1e1e"/>
        <text x="${w / 2}" y="11" font-size="4.6" text-anchor="middle" fill="#ddd">${esc(label)}</text>
        ${names.map((n, i) => `<text x="${xs[i]}" y="21" font-size="5" text-anchor="middle" fill="#bbb">${esc(n)}</text>`).join('')}`,
    };
  }
}

export class BatteryElement extends SvgPart {
  protected draw(p: Record<string, any>): Drawing {
    const kind: string = p.kind ?? '9V';
    if (kind === '9V') {
      const w = 56;
      const h = 98;
      const xp = w / 2 - P;
      const xm = w / 2 + P;
      return {
        w,
        h,
        pins: [
          { name: '+', x: xp, y: 6 },
          { name: '-', x: xm, y: 6 },
        ],
        svg: `<rect x="2" y="12" width="${w - 4}" height="${h - 14}" rx="4" fill="#2b2b2b"/>
          <rect x="2" y="12" width="${w - 4}" height="30" rx="4" fill="#d9a520"/>
          <rect x="2" y="36" width="${w - 4}" height="6" fill="#d9a520"/>
          <circle cx="${xp}" cy="7" r="5" fill="#c7cbd0" stroke="#8a9198"/>
          <path d="M${xm - 5} 3 h10 l-2 8 h-6 z" fill="#c7cbd0" stroke="#8a9198"/>
          <text x="${xp}" y="24" font-size="9" text-anchor="middle" fill="#7a1010" font-weight="bold">+</text>
          <text x="${xm}" y="24" font-size="9" text-anchor="middle" fill="#222" font-weight="bold">−</text>
          <text x="${w / 2}" y="72" font-size="16" text-anchor="middle" fill="#eee" font-weight="bold">9V</text>`,
      };
    }
    if (kind === 'coin') {
      const w = 48;
      const h = 50;
      const xp = w / 2 - P;
      const xm = w / 2 + P;
      return {
        w,
        h,
        pins: [
          { name: '+', x: xp, y: h - 2 },
          { name: '-', x: xm, y: h - 2 },
        ],
        svg: `${leg(xp, 36, xp, h - 2)}${leg(xm, 36, xm, h - 2)}
          <rect x="3" y="2" width="${w - 6}" height="38" rx="5" fill="#222"/>
          <circle cx="${w / 2}" cy="20" r="16" fill="#d7dbe0" stroke="#9aa2aa"/>
          <text x="${w / 2}" y="19" font-size="6.5" text-anchor="middle" fill="#555">CR2032</text>
          <text x="${w / 2}" y="27" font-size="6" text-anchor="middle" fill="#555">3V +</text>`,
      };
    }
    // AA battery pack with 1-4 cells
    const cells = Math.min(4, Math.max(1, Number(p.cells) || 2));
    const cw = 19.2;
    const w = cells * cw + 10;
    const h = 84;
    const cellsSvg = Array.from({ length: cells }, (_, i) => {
      const x = 5 + i * cw;
      const up = i % 2 === 0;
      return `<rect x="${x + 1.5}" y="16" width="${cw - 3}" height="62" rx="3" fill="#1d6b3a"/>
        <rect x="${x + 1.5}" y="${up ? 16 : 66}" width="${cw - 3}" height="12" rx="3" fill="#c9cdd2"/>
        <text x="${x + cw / 2}" y="51" font-size="6" text-anchor="middle" fill="#fff" transform="rotate(-90 ${x + cw / 2} 49)">AA 1.5V</text>`;
    }).join('');
    return {
      w,
      h,
      pins: [
        { name: '+', x: 5 + P * 0.5, y: 4 },
        { name: '-', x: 5 + P * 1.5, y: 4 },
      ],
      svg: `<rect x="1" y="10" width="${w - 2}" height="${h - 11}" rx="4" fill="#202020"/>${cellsSvg}
        ${leg(5 + P * 0.5, 4, 5 + P * 0.5, 14).replace('#a7acb1', '#d32f2f').replace('1.3', '2.4')}
        ${leg(5 + P * 1.5, 4, 5 + P * 1.5, 14).replace('#a7acb1', '#111').replace('1.3', '2.4')}
        <text x="${w - 6}" y="9" font-size="6.5" text-anchor="end" fill="#444">${(cells * 1.5).toFixed(1)}V</text>`,
    };
  }
}

/** 5 V relay module: VCC/GND/IN header on the left, NC/COM/NO terminals on the right. */
export class RelayModuleElement extends SvgPart {
  private led: SVGElement | null = null;
  private blade: SVGElement | null = null;
  protected afterRender() {
    this.led = this.querySelector('.led');
    this.blade = this.querySelector('.blade');
  }
  set active(on: boolean) {
    this.led?.setAttribute('fill', on ? '#ff3b30' : '#5a1a1a');
    this.blade?.setAttribute('transform', on ? 'rotate(18 79 30)' : '');
  }
  protected draw(): Drawing {
    const w = 100;
    const h = 62;
    const ys = [20.4, 30, 39.6];
    return {
      w,
      h,
      pins: [
        { name: 'VCC', x: 4, y: ys[0] },
        { name: 'GND', x: 4, y: ys[1] },
        { name: 'IN', x: 4, y: ys[2] },
        { name: 'NC', x: w - 4, y: ys[0] },
        { name: 'COM', x: w - 4, y: ys[1] },
        { name: 'NO', x: w - 4, y: ys[2] },
      ],
      svg: `<rect x="8" y="2" width="${w - 16}" height="${h - 4}" rx="3" fill="#1d58b8" stroke="#143f85"/>
        ${ys.map((y) => `<rect x="1" y="${y - 2}" width="8" height="4" fill="#d4af37"/>`).join('')}
        ${['VCC', 'GND', 'IN'].map((n, i) => `<text x="11" y="${ys[i] + 1.8}" font-size="5" fill="#fff">${n}</text>`).join('')}
        <rect x="27" y="10" width="38" height="42" rx="2" fill="#2f6fd6" stroke="#0e2f66"/>
        <text x="46" y="28" font-size="5" text-anchor="middle" fill="#e8f0ff">RELAY</text>
        <text x="46" y="35" font-size="4.5" text-anchor="middle" fill="#e8f0ff">5VDC</text>
        <circle class="led" cx="18" cy="52" r="2.6" fill="#5a1a1a"/>
        <rect x="${w - 22}" y="12" width="18" height="36" rx="1.5" fill="#1e8a3c"/>
        ${ys.map((y) => `<circle cx="${w - 13}" cy="${y}" r="3.2" fill="#c7cbd0" stroke="#666"/>`).join('')}
        ${['NC', 'COM', 'NO'].map((n, i) => `<text x="${w - 27}" y="${ys[i] + 1.8}" font-size="4.5" text-anchor="end" fill="#fff">${n}</text>`).join('')}
        <line class="blade" x1="68" y1="30" x2="74" y2="22" stroke="#fff" stroke-width="1.2"/>`,
    };
  }
}

/** Solid-state relay: control input (IN+ / IN-) and a load switch (L1 / L2), for DC or AC loads. */
export class SolidStateRelayElement extends SvgPart {
  private led: SVGElement | null = null;
  protected afterRender() {
    this.led = this.querySelector('.led');
  }
  set active(on: boolean) {
    this.led?.setAttribute('fill', on ? '#ff3b30' : '#4a1515');
  }
  protected draw(p: Record<string, any>): Drawing {
    const w = 82;
    const h = 60;
    const input = p.control === 'ac' ? '80-250VAC' : '3-32VDC';
    const label = (n: string) => (p.control === 'ac' && n.startsWith('IN') ? 'IN ~' : n);
    const xs = [11.8, 31, 50.2, 69.4];
    const names = ['IN+', 'IN-', 'L1', 'L2'];
    return {
      w,
      h,
      pins: names.map((name, i) => ({ name, x: xs[i], y: 5 })),
      svg: `<rect x="1" y="9" width="${w - 2}" height="${h - 10}" rx="3" fill="#222" stroke="#000"/>
        ${xs.map((x) => `<rect x="${x - 6}" y="1" width="12" height="11" rx="1.5" fill="#c7cbd0" stroke="#777"/><circle cx="${x}" cy="5" r="2.4" fill="#888"/>`).join('')}
        ${names.map((n, i) => `<text x="${xs[i]}" y="21" font-size="5.5" text-anchor="middle" fill="${i === 0 ? '#ff8a80' : i === 1 ? '#9ecbff' : '#ddd'}">${label(n)}</text>`).join('')}
        <text x="${w / 2}" y="36" font-size="7" text-anchor="middle" fill="#eee" font-weight="bold">${p.load === 'ac' ? (p.control === 'ac' ? 'SSR-AA' : 'SSR-DA') : 'SSR-DD'}</text>
        <text x="${w / 2}" y="45" font-size="4.2" text-anchor="middle" fill="#aaa">IN ${input} · ${p.load === 'ac' ? '24-280VAC' : 'LOAD DC'}</text>
        <circle class="led" cx="${w - 9}" cy="${h - 8}" r="2.4" fill="#4a1515"/>`,
    };
  }
}

/** Bench power supply with a live voltage/current readout. */
export class PowerSupplyElement extends SvgPart {
  private display: SVGTextElement | null = null;
  private cc: SVGTextElement | null = null;
  protected afterRender() {
    this.display = this.querySelector('.readout');
    this.cc = this.querySelector('.cc');
  }
  set reading(r: { v: number; i: number; limited: boolean } | null) {
    if (this.display) {
      this.display.textContent = r
        ? `${r.v.toFixed(2)}V  ${r.i < 1 ? `${(r.i * 1000).toFixed(0)}mA` : `${r.i.toFixed(2)}A`}`
        : `${(Number(this.props.voltage) || 5).toFixed(2)}V  ----`;
    }
    if (this.cc) this.cc.setAttribute('fill', r?.limited ? '#ff5252' : '#333');
  }
  protected draw(p: Record<string, any>): Drawing {
    const w = 120;
    const h = 86;
    const xp = 50.4;
    const xm = xp + 3 * P;
    return {
      w,
      h,
      pins: [
        { name: '+', x: xp, y: h - 10 },
        { name: '-', x: xm, y: h - 10 },
      ],
      svg: `<rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="5" fill="#e9ecef" stroke="#9aa2aa"/>
        <rect x="8" y="9" width="${w - 16}" height="24" rx="2" fill="#0d2618"/>
        <text class="readout" x="${w / 2}" y="25.5" font-size="11" text-anchor="middle" fill="#43ff8a" font-family="monospace">${(Number(p.voltage) || 5).toFixed(2)}V  ----</text>
        <text class="cc" x="${w - 12}" y="44" font-size="6" text-anchor="end" fill="#333">CC</text>
        <text x="10" y="44" font-size="6" fill="#333">DC POWER 1–12V</text>
        <circle cx="22" cy="64" r="11" fill="#30363d"/><line x1="22" y1="64" x2="22" y2="55" stroke="#fff" stroke-width="1.5"/>
        <circle cx="${xp}" cy="${h - 10}" r="6.5" fill="#d32f2f" stroke="#7a1010"/>
        <circle cx="${xm}" cy="${h - 10}" r="6.5" fill="#222" stroke="#000"/>
        <text x="${xp}" y="${h - 20}" font-size="7" text-anchor="middle" fill="#d32f2f" font-weight="bold">+</text>
        <text x="${xm}" y="${h - 20}" font-size="7" text-anchor="middle" fill="#222" font-weight="bold">−</text>`,
    };
  }
}

export const define = (tag: string, cls: CustomElementConstructor) => {
  if (!customElements.get(tag)) customElements.define(tag, cls);
};
define('sim-capacitor', CeramicCapacitorElement);
define('sim-electrolytic', ElectrolyticCapacitorElement);
define('sim-diode', DiodeElement);
define('sim-transistor', TransistorElement);
define('sim-battery', BatteryElement);
define('sim-relay', RelayModuleElement);
define('sim-ssr', SolidStateRelayElement);
define('sim-power-supply', PowerSupplyElement);

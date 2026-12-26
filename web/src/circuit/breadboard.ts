/**
 * A solderless breadboard drawn as SVG. Holes are on a 0.1" (9.6 px) grid so
 * that the legs of the other components line up with them.
 *
 * Pin names:
 *   a1..j<N>          terminal strips (a-e and f-j of each column are connected)
 *   tn.<c> / tp.<c>   top power rails (- and +)
 *   bp.<c> / bn.<c>   bottom power rails (+ and -)
 */
export const PITCH = 9.6;
const ROWS_TOP = 'abcde';
const ROWS_BOTTOM = 'fghij';
const ROW_Y: Record<string, number> = {
  tn: 1, tp: 2,
  a: 4, b: 5, c: 6, d: 7, e: 8,
  f: 11, g: 12, h: 13, i: 14, j: 15,
  bp: 17, bn: 18,
};
const RAILS = ['tn', 'tp', 'bp', 'bn'];

export interface Hole {
  name: string;
  x: number;
  y: number;
}

const hasRailHole = (c: number) => c % 6 !== 5;

export function breadboardHoles(cols: number): Hole[] {
  const holes: Hole[] = [];
  const x = (c: number) => PITCH * (1.5 + c);
  const y = (row: string) => PITCH * (0.5 + ROW_Y[row]);
  for (let c = 0; c < cols; c++) {
    for (const r of ROWS_TOP + ROWS_BOTTOM) holes.push({ name: `${r}${c + 1}`, x: x(c), y: y(r) });
  }
  for (const rail of RAILS) {
    for (let c = 0; c < cols - 1; c++) {
      if (hasRailHole(c)) holes.push({ name: `${rail}.${c + 1}`, x: x(c), y: y(rail) });
    }
  }
  return holes;
}

/** Groups of internally connected holes. */
export function breadboardGroups(cols: number): string[][] {
  const groups: string[][] = [];
  for (let c = 1; c <= cols; c++) {
    groups.push([...ROWS_TOP].map((r) => `${r}${c}`));
    groups.push([...ROWS_BOTTOM].map((r) => `${r}${c}`));
  }
  for (const rail of RAILS) {
    const g: string[] = [];
    for (let c = 0; c < cols - 1; c++) if (hasRailHole(c)) g.push(`${rail}.${c + 1}`);
    groups.push(g);
  }
  return groups;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

export class BreadboardElement extends HTMLElement {
  static observedAttributes = ['cols'];
  private holes: Hole[] = [];
  private holeEls = new Map<string, SVGRectElement>();
  private groupOf = new Map<string, string[]>();
  readonly updateComplete = Promise.resolve(true);

  get cols() {
    return Number(this.getAttribute('cols')) || 30;
  }
  set cols(v: number) {
    this.setAttribute('cols', String(v));
  }

  get pinInfo() {
    return this.holes.map((h) => ({ name: h.name, x: h.x, y: h.y, signals: [] }));
  }

  connectedCallback() {
    this.render();
  }
  attributeChangedCallback() {
    if (this.isConnected) this.render();
  }

  /** Mark the holes that have a component leg in them. */
  setOccupied(names: Set<string>) {
    for (const [name, el] of this.holeEls) el.classList.toggle('occupied', names.has(name));
  }

  /** Highlight the strip connected to `hole` (or clear with null). */
  highlight(hole: string | null) {
    for (const el of this.holeEls.values()) el.classList.remove('hl');
    if (!hole) return;
    for (const name of this.groupOf.get(hole) ?? []) this.holeEls.get(name)?.classList.add('hl');
  }

  private render() {
    const cols = this.cols;
    this.holes = breadboardHoles(cols);
    this.groupOf.clear();
    for (const g of breadboardGroups(cols)) for (const n of g) this.groupOf.set(n, g);
    const w = PITCH * (cols + 2);
    const h = PITCH * 20;
    this.style.display = 'block';
    this.style.width = `${w}px`;
    this.style.height = `${h}px`;
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('width', String(w));
    svg.setAttribute('height', String(h));
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    const el = (tag: string, attrs: Record<string, string | number>, text?: string) => {
      const e = document.createElementNS(SVG_NS, tag);
      for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
      if (text) e.textContent = text;
      svg.appendChild(e);
      return e;
    };
    const style = el('style', {});
    style.textContent = `
      .hole { fill: #3d3d3d; }
      .hole.occupied { fill: #2fae4a; }
      .hole.hl { fill: #43c25d; }
      sim-breadboard text { font: 5.5px sans-serif; fill: #8a8a8a; user-select: none; }
    `;
    el('rect', { x: 0.5, y: 0.5, width: w - 1, height: h - 1, rx: 4, fill: '#ecebe6', stroke: '#c9c7bf' });
    // Center channel
    el('rect', { x: PITCH * 0.5, y: PITCH * 9.6, width: w - PITCH, height: PITCH * 0.8, fill: '#dcdad2' });
    // Rail stripes
    const stripe = (row: string, color: string, dy: number) =>
      el('line', {
        x1: PITCH, x2: w - PITCH,
        y1: PITCH * (0.5 + ROW_Y[row]) + dy, y2: PITCH * (0.5 + ROW_Y[row]) + dy,
        stroke: color, 'stroke-width': 1,
      });
    stripe('tn', '#2b6fd6', -6.5);
    stripe('tp', '#d63131', 6.5);
    stripe('bp', '#d63131', -6.5);
    stripe('bn', '#2b6fd6', 6.5);
    for (const [row, sign] of [['tn', '−'], ['tp', '+'], ['bp', '+'], ['bn', '−']] as const) {
      const y = PITCH * (0.5 + ROW_Y[row]) + 2;
      el('text', { x: 2, y, fill: row.endsWith('n') ? '#2b6fd6' : '#d63131' }, sign);
      el('text', { x: w - 7, y, fill: row.endsWith('n') ? '#2b6fd6' : '#d63131' }, sign);
    }
    for (const r of ROWS_TOP + ROWS_BOTTOM) {
      const y = PITCH * (0.5 + ROW_Y[r]) + 2;
      el('text', { x: 3, y }, r);
      el('text', { x: w - 8, y }, r);
    }
    for (let c = 1; c <= cols; c++) {
      if (c === 1 || c % 5 === 0) {
        const x = PITCH * (0.5 + c) - (c >= 10 ? 3 : 1.5);
        el('text', { x, y: PITCH * 3.9 }, String(c));
        el('text', { x, y: PITCH * 16.6 + 2 }, String(c));
      }
    }
    this.holeEls.clear();
    for (const hole of this.holes) {
      const r = el('rect', {
        class: 'hole', x: hole.x - 1.7, y: hole.y - 1.7, width: 3.4, height: 3.4, rx: 0.6,
      }) as SVGRectElement;
      this.holeEls.set(hole.name, r);
    }
    this.replaceChildren(svg);
  }
}

if (!customElements.get('sim-breadboard')) customElements.define('sim-breadboard', BreadboardElement);

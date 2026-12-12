import { t } from '../i18n';
/**
 * Test instruments: a handheld digital voltmeter and a two-channel
 * oscilloscope. Their screens are drawn from the simulation every frame.
 */
import type { ScopeView } from '../sim/instruments';
import { define, P, SvgPart, type Drawing } from './svg-parts';

/** Digits the way a 4-digit meter shows them (auto-ranging). */
function meterDigits(v: number) {
  const a = Math.abs(v);
  if (a >= 1000) return 'OL';
  if (a < 0.0005) v = 0;
  return a < 10 ? v.toFixed(3) : a < 100 ? v.toFixed(2) : v.toFixed(1);
}

export class VoltmeterElement extends SvgPart {
  private display: SVGTextElement | null = null;
  private unit: SVGTextElement | null = null;
  protected afterRender() {
    this.display = this.querySelector('.readout');
    this.unit = this.querySelector('.unit');
    this.reading = null;
  }
  set reading(r: { value: number; mode: 'dc' | 'ac' } | null) {
    if (!this.display || !this.unit) return;
    const ac = (r?.mode ?? this.props.mode) === 'ac';
    this.unit.textContent = ac ? 'V AC' : 'V DC';
    this.display.textContent = r ? meterDigits(r.value) : '----';
    this.display.setAttribute('opacity', r ? '1' : '0.35');
  }
  protected draw(p: Record<string, any>): Drawing {
    const w = 12 * P;
    const h = 184;
    const ac = p.mode === 'ac';
    const cx = w / 2;
    const cy = 104;
    // Rotary switch: the pointer sits on the selected range
    const angle = ac ? 40 : -40;
    const rad = (angle * Math.PI) / 180;
    const jack = (x: number, color: string, label: string) =>
      `<circle cx="${x}" cy="${h - 18}" r="8" fill="#1b1b1b" stroke="${color}" stroke-width="2.4"/><circle cx="${x}" cy="${h - 18}" r="3" fill="#777"/>
       <text x="${x}" y="${h - 31}" font-size="6.5" font-weight="700" text-anchor="middle" fill="${color === '#111' ? '#ddd' : color}">${label}</text>`;
    return {
      w,
      h,
      pins: [
        { name: 'COM', x: 4 * P, y: h - 18 },
        { name: 'V', x: 8 * P, y: h - 18 },
      ],
      svg: `<rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="14" fill="#f5c400" stroke="#b38f00" stroke-width="1.5"/>
        <rect x="7" y="7" width="${w - 14}" height="${h - 14}" rx="10" fill="#2d3136"/>
        <rect x="14" y="14" width="${w - 28}" height="44" rx="4" fill="#b8c7a4" stroke="#7d8b6b"/>
        <text class="readout" x="${w - 20}" y="44" font-size="22" font-family="ui-monospace, Menlo, Consolas, monospace" font-weight="700" text-anchor="end" fill="#1d2418">----</text>
        <text class="unit" x="${w - 20}" y="54" font-size="7" text-anchor="end" fill="#1d2418">${ac ? 'V AC' : 'V DC'}</text>
        <text x="20" y="24" font-size="5.5" fill="#3b4632">AUTO</text>
        <text x="${cx}" y="70" font-size="6" text-anchor="middle" fill="#cfd5db">VOLTMETER</text>
        <text x="${cx - 30}" y="${cy - 20}" font-size="8" font-weight="700" text-anchor="middle" fill="${ac ? '#8d969e' : '#fff'}">V⎓</text>
        <text x="${cx + 30}" y="${cy - 20}" font-size="8" font-weight="700" text-anchor="middle" fill="${ac ? '#fff' : '#8d969e'}">V~</text>
        <circle cx="${cx}" cy="${cy}" r="21" fill="#1c1f22" stroke="#555"/>
        <circle cx="${cx}" cy="${cy}" r="15" fill="#3a3f45"/>
        <line x1="${cx}" y1="${cy}" x2="${cx + Math.sin(rad) * 19}" y2="${cy - Math.cos(rad) * 19}" stroke="#f5c400" stroke-width="3" stroke-linecap="round"/>
        ${jack(4 * P, '#111', 'COM')}${jack(8 * P, '#e53935', 'V')}`,
    };
  }
}

const SCREEN = { x: 14, y: 14, w: 200, h: 160 };
const DIV = 20; // CSS pixels per division
const COLORS = { ch1: '#ffd600', ch2: '#22d3ee', grid: 'rgba(120,170,140,0.28)', axis: 'rgba(150,200,170,0.5)', text: '#cfe8d6' };

function fmtVolts(v: number) {
  const a = Math.abs(v);
  return a < 1 ? `${(v * 1000).toFixed(0)}mV` : `${v.toFixed(a < 10 ? 2 : 1)}V`;
}
function fmtFreq(f: number) {
  if (f >= 1e6) return `${(f / 1e6).toFixed(2)}MHz`;
  if (f >= 1e3) return `${(f / 1e3).toFixed(f >= 1e4 ? 1 : 2)}kHz`;
  return `${f.toFixed(f >= 100 ? 0 : 1)}Hz`;
}
export function fmtTime(s: number) {
  if (s >= 1) return `${s}s`;
  if (s >= 1e-3) return `${+(s * 1e3).toPrecision(3)}ms`;
  return `${+(s * 1e6).toPrecision(3)}µs`;
}

export class OscilloscopeElement extends SvgPart {
  /** Columns the model computes per sweep: one per screen pixel. */
  readonly columns = SCREEN.w;
  private canvas = document.createElement('canvas');
  private last: { view: ScopeView; on1: boolean; on2: boolean } | null = null;
  constructor() {
    super();
    this.canvas.width = SCREEN.w * 2;
    this.canvas.height = SCREEN.h * 2;
    Object.assign(this.canvas.style, {
      position: 'absolute',
      left: `${SCREEN.x}px`,
      top: `${SCREEN.y}px`,
      width: `${SCREEN.w}px`,
      height: `${SCREEN.h}px`,
      pointerEvents: 'none',
    });
  }
  protected afterRender() {
    this.style.position = 'relative';
    this.appendChild(this.canvas);
    this.paint();
  }
  show(data: { view: ScopeView; on1: boolean; on2: boolean } | null) {
    this.last = data;
    this.paint();
  }
  private paint() {
    const ctx = this.canvas.getContext('2d');
    if (!ctx) return;
    const { w, h } = SCREEN;
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.fillStyle = '#06110b';
    ctx.fillRect(0, 0, w, h);
    // Graticule: 10 x 8 divisions with minor ticks on the centre lines
    ctx.lineWidth = 0.5;
    ctx.strokeStyle = COLORS.grid;
    ctx.beginPath();
    for (let x = DIV; x < w; x += DIV) ctx.moveTo(x + 0.25, 0), ctx.lineTo(x + 0.25, h);
    for (let y = DIV; y < h; y += DIV) ctx.moveTo(0, y + 0.25), ctx.lineTo(w, y + 0.25);
    ctx.stroke();
    ctx.strokeStyle = COLORS.axis;
    ctx.beginPath();
    for (let x = 0; x < w; x += DIV / 5) ctx.moveTo(x, h / 2 - 1.5), ctx.lineTo(x, h / 2 + 1.5);
    for (let y = 0; y < h; y += DIV / 5) ctx.moveTo(w / 2 - 1.5, y), ctx.lineTo(w / 2 + 1.5, y);
    ctx.stroke();

    const p = this.props;
    const vdiv1 = Number(p.ch1div) || 2;
    const vdiv2 = Number(p.ch2div) || 2;
    const pos1 = Number(p.ch1pos ?? 0.5);
    const pos2 = Number(p.ch2pos ?? -3);
    const yOf = (v: number, vdiv: number, pos: number) => h / 2 - (v / vdiv + pos) * DIV;
    ctx.font = '7px ui-monospace, Menlo, Consolas, monospace';
    ctx.textBaseline = 'top';

    const marker = (y: number, color: string, label: string, right = false) => {
      if (y < 3 || y > h - 3) return;
      ctx.fillStyle = color;
      ctx.beginPath();
      if (right) ctx.moveTo(w, y - 3.5), ctx.lineTo(w - 5, y), ctx.lineTo(w, y + 3.5);
      else ctx.moveTo(0, y - 3.5), ctx.lineTo(5, y), ctx.lineTo(0, y + 3.5);
      ctx.fill();
      ctx.fillText(label, right ? w - 12 : 6, y - 3.5);
    };
    const data = this.last;
    const on1 = data ? data.on1 : true;
    const on2 = data ? data.on2 : true;
    if (on1) marker(yOf(0, vdiv1, pos1), COLORS.ch1, '1');
    if (on2) marker(yOf(0, vdiv2, pos2), COLORS.ch2, '2');
    if ((p.trigger ?? 'auto') !== 'roll') marker(yOf(Number(p.level ?? 2.5), vdiv1, pos1), '#ff9100', 'T', true);

    if (data) {
      const v = data.view;
      const trace = (min: Float32Array, max: Float32Array, vdiv: number, pos: number, color: string) => {
        ctx.fillStyle = color;
        for (let c = 0; c < min.length; c++) {
          if (Number.isNaN(min[c])) continue;
          const y1 = yOf(max[c], vdiv, pos);
          const y2 = yOf(min[c], vdiv, pos);
          ctx.fillRect(c, Math.min(y1, y2) - 0.6, 1, Math.max(1.2, Math.abs(y2 - y1) + 1.2));
        }
      };
      ctx.save();
      ctx.shadowBlur = 3;
      if (on2) {
        ctx.shadowColor = COLORS.ch2;
        trace(v.min2, v.max2, vdiv2, pos2, COLORS.ch2);
      }
      if (on1) {
        ctx.shadowColor = COLORS.ch1;
        trace(v.min1, v.max1, vdiv1, pos1, COLORS.ch1);
      }
      ctx.restore();
      if (v.waiting) {
        ctx.fillStyle = COLORS.text;
        ctx.textAlign = 'center';
        ctx.fillText(t('Waiting for trigger…'), w / 2, h / 2 - 12);
        ctx.textAlign = 'left';
      }
      // Measurements
      const line = (y: number, color: string, n: string, s: ScopeView['ch1']) => {
        if (!s) return;
        ctx.fillStyle = 'rgba(6,17,11,0.78)';
        ctx.fillRect(0, y - 1, w, 9);
        ctx.fillStyle = color;
        ctx.fillText(`${n}: ${s.freq ? fmtFreq(s.freq).padEnd(8) : '-'.padEnd(8)} Vpp ${fmtVolts(s.max - s.min).padEnd(7)} avg ${fmtVolts(s.avg)}`, 3, y);
      };
      if (on1) line(h - (on2 ? 19 : 10), COLORS.ch1, '1', v.ch1);
      if (on2) line(h - 10, COLORS.ch2, '2', v.ch2);
    }
    // Settings
    ctx.fillStyle = 'rgba(6,17,11,0.78)';
    ctx.fillRect(0, 0, w, 10);
    ctx.fillStyle = COLORS.ch1;
    ctx.fillText(`1 ${vdiv1}V`, 3, 3);
    ctx.fillStyle = COLORS.ch2;
    ctx.fillText(`2 ${vdiv2}V`, 36, 3);
    ctx.fillStyle = COLORS.text;
    const mode = p.trigger ?? 'auto';
    const status = !data ? 'Stop' : mode === 'roll' ? 'Roll' : data.view.triggered ? "Trig'd" : mode === 'normal' ? 'Hold' : 'Auto';
    ctx.textAlign = 'right';
    ctx.fillText(`${fmtTime(Number(p.timebase) || 1e-3)}/div  ${status}`, w - 3, 3);
    ctx.textAlign = 'left';
  }
  protected draw(): Drawing {
    const w = 30 * P;
    const h = 192;
    const { x, y, w: sw, h: sh } = SCREEN;
    const bnc = (px: number, color: string, label: string) =>
      `<text x="${px}" y="${h - 29}" font-size="6" font-weight="700" text-anchor="middle" fill="${color}">${label}</text>
       <circle cx="${px}" cy="${h - 16}" r="7.5" fill="#c9ced3" stroke="#7b8288"/><circle cx="${px}" cy="${h - 16}" r="3.6" fill="#2a2e33"/>`;
    const knob = (cx: number, cy: number, label: string) =>
      `<circle cx="${cx}" cy="${cy}" r="9" fill="#2a2e33" stroke="#11151a"/><line x1="${cx}" y1="${cy}" x2="${cx + 5}" y2="${cy - 6}" stroke="#ddd" stroke-width="1.4" stroke-linecap="round"/>
       <text x="${cx}" y="${cy + 16}" font-size="4.6" text-anchor="middle" fill="#3c4247">${label}</text>`;
    const px = (n: number) => n * P;
    return {
      w,
      h,
      pins: [
        { name: 'CH1', x: px(23), y: h - 16 },
        { name: 'CH2', x: px(25.5), y: h - 16 },
        { name: 'GND', x: px(28), y: h - 16 },
      ],
      svg: `<rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="7" fill="#dfe3e6" stroke="#8c949b" stroke-width="1.2"/>
        <rect x="${x - 6}" y="${y - 6}" width="${sw + 12}" height="${sh + 12}" rx="4" fill="#23282d"/>
        <text x="${px(25.5)}" y="17" font-size="6.5" font-weight="700" text-anchor="middle" fill="#2f363c">OSCILLOSCOPE</text>
        <text x="${px(25.5)}" y="25" font-size="4.6" text-anchor="middle" fill="#59616a">2 CH · 1 MΩ</text>
        ${knob(px(24.1), 46, 'TIME/DIV')}${knob(px(27.6), 46, 'TRIGGER')}
        ${knob(px(24.1), 86, 'CH1 V/DIV')}${knob(px(27.6), 86, 'CH2 V/DIV')}
        <rect x="${px(22.2)}" y="114" width="${px(6.6)}" height="26" rx="3" fill="#cfd4d8"/>
        <text x="${px(25.5)}" y="125" font-size="4.6" text-anchor="middle" fill="#3c4247">Settings: select the</text>
        <text x="${px(25.5)}" y="132" font-size="4.6" text-anchor="middle" fill="#3c4247">scope and use its panel</text>
        ${bnc(px(23), '#c9a400', 'CH1')}${bnc(px(25.5), '#0e9fb8', 'CH2')}${bnc(px(28), '#2f363c', 'GND')}`,
    };
  }
}

define('sim-voltmeter', VoltmeterElement);
define('sim-oscilloscope', OscilloscopeElement);

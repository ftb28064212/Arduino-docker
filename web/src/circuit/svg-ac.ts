/** Graphics for the mains (AC) parts: outlet, bulb, heater, motor, rocker switch, AC-coil relay and AC-DC supply. */
import { define, leg, P, SvgPart, type Drawing } from './svg-parts';

const LINE = '#8d4a1f'; // live terminal
const NEUTRAL = '#1e63b5';

/** A screw terminal with its name. */
const terminal = (x: number, y: number, name: string, color: string, dx: number, dy: number) =>
  `<circle cx="${x}" cy="${y}" r="4.6" fill="#c7cbd0" stroke="${color}" stroke-width="1.8"/><line x1="${x - 2.4}" y1="${y + 2.4}" x2="${x + 2.4}" y2="${y - 2.4}" stroke="#666" stroke-width="1"/>
   <text x="${x + dx}" y="${y + dy}" font-size="6.5" font-weight="700" text-anchor="middle" fill="${color}">${name}</text>`;

/** Outlet: American or European face, or a 24 V transformer. */
export class AcOutletElement extends SvgPart {
  set live(on: boolean) {
    this.querySelector('.lamp')?.setAttribute('fill', on ? '#ff5a36' : '#5b2a22');
  }
  protected draw(p: Record<string, any>): Drawing {
    const w = 90;
    const h = 114;
    const cx = w / 2;
    const xl = cx - 1.5 * P;
    const xn = cx + 1.5 * P;
    const std = String(p.standard ?? '120');
    const face =
      std === '230'
        ? `<circle cx="${cx}" cy="41" r="25" fill="#e3e7ea" stroke="#b4bbc1"/><circle cx="${cx}" cy="41" r="21" fill="#d3d8dc"/>
           <circle cx="${cx - 9}" cy="41" r="3.4" fill="#30363b"/><circle cx="${cx + 9}" cy="41" r="3.4" fill="#30363b"/>
           <rect x="${cx - 3}" y="19" width="6" height="4" fill="#a5adb3"/><rect x="${cx - 3}" y="59" width="6" height="4" fill="#a5adb3"/>`
        : std === '24'
          ? `<rect x="${cx - 26}" y="18" width="52" height="46" rx="3" fill="#59636b" stroke="#3c444a"/>
           ${[0, 1, 2, 3].map((i) => `<path d="M${cx - 15} ${26 + i * 8} q5 4 0 8 M${cx + 15} ${26 + i * 8} q-5 4 0 8" fill="none" stroke="#e08a3c" stroke-width="2"/>`).join('')}
           <path d="M${cx - 3} 25 v34 M${cx + 3} 25 v34" stroke="#cfd6db" stroke-width="1.6"/>`
          : `<rect x="${cx - 22}" y="16" width="44" height="50" rx="14" fill="#eceff1" stroke="#b4bbc1"/>
           <rect x="${cx - 12}" y="26" width="3.6" height="14" rx="1" fill="#30363b"/><rect x="${cx + 8.4}" y="28" width="3.6" height="11" rx="1" fill="#30363b"/>
           <path d="M${cx - 5} 55 v-4 a5 5 0 0 1 10 0 v4 z" fill="#30363b"/>`;
    const text = std === '230' ? '230 V~ 50 Hz' : std === '24' ? '24 V~ 60 Hz' : '120 V~ 60 Hz';
    return {
      w,
      h,
      pins: [
        { name: 'L', x: xl, y: h - 8 },
        { name: 'N', x: xn, y: h - 8 },
      ],
      svg: `<rect x="2" y="2" width="${w - 4}" height="${h - 4}" rx="7" fill="#fafbfc" stroke="#aab2b9" stroke-width="1.4"/>
        ${face}
        <circle class="lamp" cx="${w - 11}" cy="11" r="3" fill="#5b2a22"/>
        <text x="${cx}" y="77" font-size="7.5" font-weight="700" text-anchor="middle" fill="#37424a">${text}</text>
        <path d="M${cx - 5.5} 97 L${cx} 87.5 L${cx + 5.5} 97 Z" fill="#ffcf33" stroke="#7a5c00" stroke-width="0.9" stroke-linejoin="round"/><path d="M${cx + 0.8} 89.8 l-2.2 3.4 h2.4 l-1.4 2.8" fill="none" stroke="#333" stroke-width="0.9"/>
        ${terminal(xl, h - 8, 'L', LINE, -9.5, 2.4)}${terminal(xn, h - 8, 'N', NEUTRAL, 9.5, 2.4)}`,
    };
  }
}

/** Screw-base bulb: clear glass with a filament, or an LED bulb. */
export class AcLampElement extends SvgPart {
  /** Brightness 0..1 (a little more when overdriven). */
  set glow(g: { level: number; burnt: boolean } | null) {
    const k = g?.level ?? 0;
    this.querySelectorAll('.halo').forEach((c, i) => c.setAttribute('opacity', (Math.min(1, k) * [0.14, 0.2, 0.3][i]).toFixed(3)));
    this.querySelector('.light')?.setAttribute('opacity', Math.min(1, k * 1.1).toFixed(3));
    this.querySelector('.soot')?.setAttribute('opacity', g?.burnt ? '0.55' : '0');
    this.querySelector('.filament')?.setAttribute('stroke', g?.burnt ? '#222' : k > 0.02 ? '#fff3c4' : '#7d7d7d');
  }
  protected draw(p: Record<string, any>): Drawing {
    const w = 80;
    const h = 124;
    const cx = w / 2;
    const led = p.kind === 'led';
    const light = led ? '#fffbe9' : '#ffdf7a';
    const glass = `M${cx - 11} 73 C${cx - 12} 62 ${cx - 25} 56 ${cx - 25} 38 A25 25 0 0 1 ${cx + 25} 38 C${cx + 25} 56 ${cx + 12} 62 ${cx + 11} 73 Z`;
    return {
      w,
      h,
      pins: [
        { name: 'L', x: cx - P, y: h - 3 },
        { name: 'N', x: cx + P, y: h - 3 },
      ],
      svg: `<circle class="halo" cx="${cx}" cy="38" r="38" fill="#ffc93c" opacity="0"/><circle class="halo" cx="${cx}" cy="38" r="33" fill="#ffd65c" opacity="0"/><circle class="halo" cx="${cx}" cy="38" r="29" fill="#ffe48a" opacity="0"/>
        ${leg(cx - P, 104, cx - P, h - 3)}${leg(cx + P, 104, cx + P, h - 3)}
        <path d="${glass}" fill="${led ? '#eef1f3' : '#dfeaf0'}" fill-opacity="${led ? 1 : 0.65}" stroke="#93a1ab"/>
        <path class="light" d="${glass}" fill="${light}" opacity="0"/>
        <path class="soot" d="${glass}" fill="#3a3330" opacity="0"/>
        ${
          led
            ? `<path d="M${cx - 21} 54 C${cx - 16} 62 ${cx - 12} 64 ${cx - 11} 75 H${cx + 11} C${cx + 12} 64 ${cx + 16} 62 ${cx + 21} 54 Z" fill="#c3cad0" stroke="#93a1ab"/><text x="${cx}" y="68" font-size="7" font-weight="700" text-anchor="middle" fill="#4a565e">LED</text>`
            : `<path d="M${cx - 4} 73 L${cx - 10} 40 M${cx + 4} 73 L${cx + 10} 40" stroke="#8b979f" fill="none"/><path class="filament" d="M${cx - 10} 40 l3.3 -5 l3.3 5 l3.4 -5 l3.4 5 l3.3 -5 l3.3 5" fill="none" stroke="#7d7d7d" stroke-width="1.5" stroke-linejoin="round"/>`
        }
        <rect x="${cx - 12}" y="73" width="24" height="17" fill="#b9bfc4" stroke="#868d93"/>
        ${[77, 81.5, 86].map((y) => `<line x1="${cx - 12.5}" y1="${y + 1}" x2="${cx + 12.5}" y2="${y - 1}" stroke="#868d93" stroke-width="1.3"/>`).join('')}
        <rect x="${cx - 17}" y="89" width="34" height="18" rx="3" fill="#2f3438"/>
        <text x="${cx - P}" y="101" font-size="6.5" text-anchor="middle" fill="#f0b48c" font-weight="700">L</text><text x="${cx + P}" y="101" font-size="6.5" text-anchor="middle" fill="#9ecbff" font-weight="700">N</text>`,
    };
  }
}

/** Electric heating element: a coil in a frame that glows red. */
export class AcHeaterElement extends SvgPart {
  set glow(g: { level: number; burnt: boolean } | null) {
    const k = Math.min(1, g?.level ?? 0);
    const mix = (a: number, b: number) => Math.round(a + (b - a) * k);
    const coil = this.querySelector('.coil');
    coil?.setAttribute('stroke', g?.burnt ? '#1c1c1c' : `rgb(${mix(118, 255)},${mix(110, 92)},${mix(104, 32)})`);
    coil?.setAttribute('stroke-dasharray', g?.burnt ? '150 12 1000' : 'none');
    this.querySelector('.halo')?.setAttribute('opacity', (k * 0.55).toFixed(3));
  }
  protected draw(p: Record<string, any>): Drawing {
    const w = 124;
    const h = 84;
    const cx = w / 2;
    const xl = cx - 4 * P;
    const xn = cx + 4 * P;
    let coil = `M${xl} 60 V16`;
    for (let i = 1; i <= 8; i++) coil += ` q${P / 2} ${i % 2 ? -8 : 8} ${P} 0 V${i === 8 ? 60 : i % 2 ? 48 : 16}`;
    return {
      w,
      h,
      pins: [
        { name: 'L', x: xl, y: h - 8 },
        { name: 'N', x: xn, y: h - 8 },
      ],
      svg: `<rect x="2" y="2" width="${w - 4}" height="${h - 4}" rx="5" fill="#3a4147" stroke="#23282c"/>
        <rect x="9" y="7" width="${w - 18}" height="51" rx="3" fill="#22272b"/>
        <rect class="halo" x="9" y="7" width="${w - 18}" height="51" rx="3" fill="#ff5a1f" opacity="0"/>
        <path class="coil" d="${coil}" fill="none" stroke="#766e68" stroke-width="3" stroke-linejoin="round"/>
        <text x="${cx}" y="${h - 9}" font-size="7" text-anchor="middle" fill="#d6dbdf">HEATER ${Number(p.watts) || 1000} W</text>
        ${terminal(xl, h - 8, '', LINE, 0, 0)}${terminal(xn, h - 8, '', NEUTRAL, 0, 0)}
        <text x="${xl - 11}" y="${h - 5.6}" font-size="6.5" font-weight="700" text-anchor="middle" fill="#f0b48c">L</text><text x="${xn + 11}" y="${h - 5.6}" font-size="6.5" font-weight="700" text-anchor="middle" fill="#9ecbff">N</text>`,
    };
  }
}

/** AC motor seen from the front: a finned induction motor with a fan, or a gear motor with an arm. */
export class AcMotorElement extends SvgPart {
  set speed(s: { angle: number; rpm: number } | null) {
    this.querySelector('.rotor')?.setAttribute('transform', `rotate(${(s?.angle ?? 0).toFixed(1)} 50 46)`);
    const label = this.querySelector('.rpm');
    const rpm = s?.rpm ?? 0;
    if (label) label.textContent = rpm < 0.5 ? '' : `${rpm.toFixed(0)} RPM`;
  }
  protected draw(p: Record<string, any>): Drawing {
    const w = 100;
    const h = 132;
    const cx = 50;
    const cy = 46;
    const gear = p.kind === 'gear';
    const fins = Array.from({ length: 24 }, (_, i) => `<rect x="${cx - 1.6}" y="${cy - 43}" width="3.2" height="8" rx="1" fill="#4d6f86" transform="rotate(${i * 15} ${cx} ${cy})"/>`).join('');
    const blade = (a: number) =>
      `<path d="M${cx} ${cy} C${cx - 9} ${cy - 13} ${cx - 8} ${cy - 30} ${cx + 5} ${cy - 32} C${cx + 14} ${cy - 27} ${cx + 9} ${cy - 11} ${cx} ${cy} Z" fill="#dfe6ea" fill-opacity="0.95" stroke="#8c9aa3" stroke-width="0.8" transform="rotate(${a} ${cx} ${cy})"/>`;
    return {
      w,
      h,
      pins: [
        { name: 'L', x: cx - P, y: h - 3 },
        { name: 'N', x: cx + P, y: h - 3 },
      ],
      svg: `${leg(cx - P, 114, cx - P, h - 3)}${leg(cx + P, 114, cx + P, h - 3)}
        ${
          gear
            ? `<circle cx="${cx}" cy="${cy}" r="37" fill="#c9ced3" stroke="#8a9096" stroke-width="1.5"/>${[0, 90, 180, 270].map((a) => `<circle cx="${cx}" cy="${cy - 32}" r="2.4" fill="#8a9096" transform="rotate(${a + 45} ${cx} ${cy})"/>`).join('')}<circle cx="${cx}" cy="${cy}" r="25" fill="#b7bdc3"/>`
            : `<path d="M${cx - 30} 98 L${cx - 22} 78 H${cx + 22} L${cx + 30} 98 Z" fill="#3f5f74"/>${fins}<circle cx="${cx}" cy="${cy}" r="37" fill="#5d839c" stroke="#3f5f74" stroke-width="1.5"/><circle cx="${cx}" cy="${cy}" r="33" fill="#34495a"/>`
        }
        <g class="rotor">${
          gear
            ? `<path d="M${cx - 3} ${cy} L${cx - 1.6} ${cy - 30} H${cx + 1.6} L${cx + 3} ${cy} Z" fill="#e53935" stroke="#b71c1c" stroke-width="0.7"/>`
            : [0, 72, 144, 216, 288].map(blade).join('')
        }<circle cx="${cx}" cy="${cy}" r="6" fill="#7d8a93" stroke="#56636c"/></g>
        <rect x="${cx - 24}" y="92" width="48" height="24" rx="3" fill="#2f3438"/>
        <text class="rpm" x="${cx}" y="101.5" font-size="7" text-anchor="middle" fill="#7dffa8" font-weight="700"></text>
        <text x="${cx - P}" y="112" font-size="6.5" text-anchor="middle" fill="#f0b48c" font-weight="700">L</text><text x="${cx + P}" y="112" font-size="6.5" text-anchor="middle" fill="#9ecbff" font-weight="700">N</text>`,
    };
  }
}

/** Rocker switch; it fires `switch-toggle` when clicked while simulating. */
export class RockerSwitchElement extends SvgPart {
  protected afterRender() {
    const rocker = this.querySelector<SVGGElement>('.rocker')!;
    const toggle = () => {
      if (this.closest('.canvas.running')) this.dispatchEvent(new CustomEvent('switch-toggle'));
    };
    rocker.addEventListener('click', toggle);
    rocker.addEventListener('keydown', (e) => {
      if (e.key !== ' ' && e.key !== 'Enter') return;
      e.preventDefault();
      toggle();
      this.querySelector<SVGGElement>('.rocker')?.focus(); // redrawn by the toggle
    });
  }
  protected draw(p: Record<string, any>): Drawing {
    const w = 7 * P;
    const h = 46;
    const cy = h / 2;
    const on = !!p.on;
    const [l, r] = [15, w - 15];
    const mid = w / 2;
    return {
      w,
      h,
      pins: [
        { name: '1', x: P / 2, y: cy },
        { name: '2', x: w - P / 2, y: cy },
      ],
      svg: `<rect x="1" y="${cy - 3}" width="10" height="6" fill="#d4af37"/><rect x="${w - 11}" y="${cy - 3}" width="10" height="6" fill="#d4af37"/>
        <rect x="9" y="3" width="${w - 18}" height="${h - 6}" rx="4" fill="#24282b" stroke="#111"/>
        <g class="rocker" tabindex="0" role="switch" aria-checked="${on}" style="cursor:pointer;outline:none">
          <rect x="${l}" y="9" width="${mid - l}" height="${h - 18}" rx="2" fill="${on ? '#a31818' : '#6b1010'}"/>
          <rect x="${mid}" y="9" width="${r - mid}" height="${h - 18}" rx="2" fill="${on ? '#ff3b30' : '#8f1717'}"/>
          <text x="${(l + mid) / 2}" y="${cy + 3.6}" font-size="10" text-anchor="middle" fill="#fff" fill-opacity="${on ? 0.45 : 0.9}">O</text>
          <text x="${(mid + r) / 2}" y="${cy + 3.6}" font-size="10" text-anchor="middle" fill="#fff" fill-opacity="${on ? 1 : 0.45}">I</text>
        </g>`,
    };
  }
}

/** Plug-in relay with an AC coil, in a clear case: coil on the left, contacts on the right. */
export class AcRelayElement extends SvgPart {
  set active(on: boolean) {
    this.querySelector('.blade')?.setAttribute('y2', on ? '45' : '33');
    this.querySelector('.coil')?.setAttribute('fill', on ? '#e08a3c' : '#b0673a');
    this.querySelector('.led')?.setAttribute('fill', on ? '#ff3b30' : '#5a1a1a');
  }
  protected draw(p: Record<string, any>): Drawing {
    const w = 104;
    const h = 78;
    const ya = 39 - P;
    const yb = 39 + P;
    const label = (x: number, y: number, s: string, anchor: string) => `<text x="${x}" y="${y}" font-size="5.5" text-anchor="${anchor}" fill="#37424a" font-weight="700">${s}</text>`;
    const pins = [
      { name: 'A1', x: 4, y: ya },
      { name: 'A2', x: 4, y: yb },
      { name: 'NC', x: w - 4, y: ya },
      { name: 'COM', x: w - 4, y: 39 },
      { name: 'NO', x: w - 4, y: yb },
    ];
    return {
      w,
      h,
      pins,
      svg: `${pins.map((q) => `<rect x="${q.x - 3}" y="${q.y - 2.4}" width="12" height="4.8" fill="#d4af37" transform="translate(${q.x < 50 ? 0 : -6} 0)"/>`).join('')}
        <rect x="9" y="3" width="${w - 18}" height="${h - 6}" rx="4" fill="#dcebf2" fill-opacity="0.92" stroke="#7f95a1" stroke-width="1.4"/>
        <rect x="26" y="20" width="22" height="38" rx="2" fill="#8d9aa3"/><rect class="coil" x="24" y="25" width="26" height="28" rx="2" fill="#b0673a"/>
        ${[29, 33, 37, 41, 45, 49].map((y) => `<line x1="24" y1="${y}" x2="50" y2="${y}" stroke="#7a4524" stroke-width="0.8"/>`).join('')}
        <path d="M75 ${ya} H62 V32 M75 ${yb} H62 V46" fill="none" stroke="#a88a2a" stroke-width="1.8"/>
        <line class="blade" x1="75" y1="39" x2="60" y2="33" stroke="#5d4a10" stroke-width="2.2" stroke-linecap="round"/>
        ${label(12, ya - 4, 'A1', 'start')}${label(12, yb + 8.5, 'A2', 'start')}${label(w - 12, ya - 4, 'NC', 'end')}${label(w - 12, 41, 'COM', 'end')}${label(w - 12, yb + 8.5, 'NO', 'end')}
        <text x="${w / 2}" y="13" font-size="6.5" text-anchor="middle" fill="#37424a" font-weight="700">COIL ${Number(p.rated) || 120} V~</text>
        <text x="${w / 2}" y="70" font-size="5.5" text-anchor="middle" fill="#37424a">10 A 250 V~</text><circle class="led" cx="17" cy="66" r="2.4" fill="#5a1a1a"/>`,
    };
  }
}

/** Sealed AC-DC supply module: mains on the left, DC on the right. */
export class AcDcElement extends SvgPart {
  set active(on: boolean) {
    this.querySelector('.led')?.setAttribute('fill', on ? '#4cff7a' : '#1d4a2a');
  }
  protected draw(p: Record<string, any>): Drawing {
    const w = 124;
    const h = 62;
    const ya = 31 - P;
    const yb = 31 + P;
    const out = { '5': '5V⎓ 3A', '12': '12V⎓ 2A', '24': '24V⎓ 1A' }[String(p.output ?? '5')] ?? '';
    return {
      w,
      h,
      pins: [
        { name: 'L', x: 9, y: ya },
        { name: 'N', x: 9, y: yb },
        { name: '+', x: w - 9, y: ya },
        { name: '-', x: w - 9, y: yb },
      ],
      svg: `<rect x="1" y="2" width="${w - 2}" height="${h - 4}" rx="4" fill="#1f2426" stroke="#000"/>
        <rect x="32" y="7" width="${w - 64}" height="${h - 14}" rx="2" fill="#eceff1"/>
        <text x="${w / 2}" y="19" font-size="7.5" font-weight="700" text-anchor="middle" fill="#263238">AC → DC</text>
        <text x="${w / 2}" y="32" font-size="7.5" font-weight="700" text-anchor="middle" fill="#00695c">${out}</text>
        <text x="${w / 2}" y="42" font-size="4.8" text-anchor="middle" fill="#455a64">IN 85-264V~</text>
        <text x="${w / 2}" y="49.5" font-size="4.8" text-anchor="middle" fill="#455a64">ISOLATED</text>
        <circle class="led" cx="${w - 24}" cy="${h - 9}" r="2.3" fill="#1d4a2a"/>
        ${terminal(9, ya, '', LINE, 0, 0)}${terminal(9, yb, '', NEUTRAL, 0, 0)}${terminal(w - 9, ya, '', '#d32f2f', 0, 0)}${terminal(w - 9, yb, '', '#90a4ae', 0, 0)}
        <text x="22" y="${ya + 2.5}" font-size="7.5" font-weight="700" text-anchor="middle" fill="#f0b48c">L</text><text x="22" y="${yb + 2.5}" font-size="7.5" font-weight="700" text-anchor="middle" fill="#9ecbff">N</text>
        <text x="${w - 22}" y="${ya + 2.5}" font-size="8" font-weight="700" text-anchor="middle" fill="#ff8a80">+</text><text x="${w - 22}" y="${yb + 2.5}" font-size="8" font-weight="700" text-anchor="middle" fill="#cfd8dc">−</text>`,
    };
  }
}


/** TRIAC dimmer module: logic pins on the left, mains terminals on the right. */
export class AcDimmerElement extends SvgPart {
  set active(on: boolean) {
    this.querySelector('.led')?.setAttribute('fill', on ? '#ff3b30' : '#5b1a1a');
  }
  protected draw(): Drawing {
    const w = 124;
    const h = 90;
    const left = ['GATE', 'ZC', 'GND', 'VCC'].map((name, i) => ({ name, x: 3, y: 45 + (i - 1.5) * P }));
    const right = ['L', 'N', 'OUT-L', 'OUT-N'].map((name, i) => ({ name, x: w - 9, y: 45 + (i - 1.5) * 2 * P }));
    const label = (x: number, y: number, text: string, color = '#fff') =>
      `<text x="${x}" y="${y + 2}" font-size="5.6" font-weight="700" fill="${color}">${text}</text>`;
    return {
      w,
      h,
      pins: [...left, ...right],
      svg: `<rect x="6" y="2" width="${w - 7}" height="${h - 4}" rx="3" fill="#1d6b45" stroke="#0f4a2e"/>
        ${left.map((p) => `<rect x="0" y="${p.y - 1.7}" width="9" height="3.4" fill="#d4af37"/>${label(11, p.y, p.name)}`).join('')}
        <rect x="35" y="8" width="38" height="25" rx="1.5" fill="#9aa3a9" stroke="#6d767c"/>
        ${[0, 1, 2, 3, 4].map((i) => `<line x1="${39 + i * 7.5}" y1="10" x2="${39 + i * 7.5}" y2="31" stroke="#6d767c" stroke-width="1.6"/>`).join('')}
        <rect x="42" y="33" width="24" height="17" rx="1" fill="#22272a"/><text x="54" y="43.5" font-size="5" text-anchor="middle" fill="#cfd8dc">BTA08</text>
        <rect x="37" y="58" width="14" height="10" rx="1" fill="#22272a"/><rect x="57" y="58" width="14" height="10" rx="1" fill="#22272a"/>
        <text x="50" y="79.5" font-size="5.4" font-weight="700" text-anchor="middle" fill="#fff">AC DIMMER 8 A</text>
        <circle class="led" cx="17" cy="14" r="2.3" fill="#5b1a1a"/>
        <rect x="${w - 18}" y="6" width="17" height="${h - 12}" rx="1.5" fill="#2f7d32"/>
        ${right.map((p, i) => terminal(p.x, p.y, '', i % 2 ? NEUTRAL : LINE, 0, 0)).join('')}
        <text x="${w - 22}" y="${right[0].y + 2.4}" font-size="6.5" font-weight="700" text-anchor="end" fill="#ffc9a8">L</text><text x="${w - 22}" y="${right[1].y + 2.4}" font-size="6.5" font-weight="700" text-anchor="end" fill="#bcdcff">N</text>
        <text x="${w - 22}" y="${right[2].y + 2.4}" font-size="5.4" font-weight="700" text-anchor="end" fill="#ffc9a8">OUT L</text><text x="${w - 22}" y="${right[3].y + 2.4}" font-size="5.4" font-weight="700" text-anchor="end" fill="#bcdcff">OUT N</text>`,
    };
  }
}
define('sim-ac-dimmer', AcDimmerElement);
define('sim-ac-outlet', AcOutletElement);
define('sim-ac-lamp', AcLampElement);
define('sim-ac-heater', AcHeaterElement);
define('sim-ac-motor', AcMotorElement);
define('sim-rocker', RockerSwitchElement);
define('sim-ac-relay', AcRelayElement);
define('sim-ac-dc', AcDcElement);

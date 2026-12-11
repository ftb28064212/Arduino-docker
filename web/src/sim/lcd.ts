import type { ModelFactory } from './model';

/**
 * HD44780 character LCD controller (as used by the LiquidCrystal library),
 * driven over the parallel bus in 4-bit or 8-bit mode. Data is latched on the
 * falling edge of E.
 */
export const lcdModel: ModelFactory = (el, _part, ctx) => {
  const n = (p: string) => ctx.node(p);
  const vss = n('VSS');
  const vdd = n('VDD');
  const rs = n('RS');
  const rw = n('RW');
  const e = n('E');
  const data = ['D0', 'D1', 'D2', 'D3', 'D4', 'D5', 'D6', 'D7'].map(n);
  const anode = n('A');
  const cathode = n('K');
  const cols = 16;

  const ddram = new Uint8Array(128).fill(0x20);
  const cgram = new Uint8Array(64);
  const baseFont: Uint8Array = el.font;
  const font = new Uint8Array(baseFont);
  let ac = 0;
  let cgMode = false;
  let increment = true;
  let shiftOnWrite = false;
  let shift = 0;
  let displayOn = false;
  let cursorOn = false;
  let blinkOn = false;
  let eightBit = true;
  let pendingNibble: number | null = null;
  let lastE = false;
  let dirty = true;
  let fontDirty = false;
  let powered = false;
  let backlight = false;

  const reset = () => {
    ddram.fill(0x20);
    ac = 0;
    shift = 0;
    cgMode = false;
    increment = true;
    shiftOnWrite = false;
    displayOn = false;
    eightBit = true;
    pendingNibble = null;
    dirty = true;
  };

  const command = (v: number) => {
    if (v & 0x80) {
      cgMode = false;
      ac = v & 0x7f;
    } else if (v & 0x40) {
      cgMode = true;
      ac = v & 0x3f;
    } else if (v & 0x20) {
      eightBit = !!(v & 0x10);
      pendingNibble = null;
    } else if (v & 0x10) {
      const displayShift = !!(v & 0x08);
      const right = !!(v & 0x04);
      if (displayShift) shift += right ? -1 : 1;
      else ac = (ac + (right ? 1 : -1)) & 0x7f;
    } else if (v & 0x08) {
      displayOn = !!(v & 0x04);
      cursorOn = !!(v & 0x02);
      blinkOn = !!(v & 0x01);
    } else if (v & 0x04) {
      increment = !!(v & 0x02);
      shiftOnWrite = !!(v & 0x01);
    } else if (v & 0x02) {
      ac = 0;
      shift = 0;
      cgMode = false;
    } else if (v & 0x01) {
      ddram.fill(0x20);
      ac = 0;
      shift = 0;
      cgMode = false;
      increment = true;
    }
    dirty = true;
  };

  const writeData = (v: number) => {
    if (cgMode) {
      cgram[ac & 0x3f] = v;
      ac = (ac + (increment ? 1 : -1)) & 0x3f;
      fontDirty = true;
    } else {
      ddram[ac & 0x7f] = v;
      ac = (ac + (increment ? 1 : -1)) & 0x7f;
      if (shiftOnWrite) shift += increment ? 1 : -1;
    }
    dirty = true;
  };

  const write = (isData: boolean, v: number) => (isData ? writeData(v) : command(v));

  const render = () => {
    const chars = new Uint8Array(32);
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < cols; col++) {
        const pos = (((col + shift) % 40) + 40) % 40;
        chars[row * cols + col] = displayOn && powered ? ddram[row * 0x40 + pos] : 0x20;
      }
    }
    if (fontDirty) {
      // CGRAM characters 0-7 (mirrored at 8-15); HD44780 bit 4 is the leftmost pixel.
      for (let c = 0; c < 16; c++) {
        for (let row = 0; row < 8; row++) {
          const b = cgram[(c & 7) * 8 + row];
          let rev = 0;
          for (let px = 0; px < 5; px++) if (b & (1 << (4 - px))) rev |= 1 << px;
          font[c * 8 + row] = rev;
        }
      }
      el.font = new Uint8Array(font);
      fontDirty = false;
    }
    el.characters = chars;
    const addr = ac & 0x7f;
    const row = addr >= 0x40 ? 1 : 0;
    const col = (addr - row * 0x40 - shift + 40) % 40;
    el.cursor = displayOn && powered && cursorOn && col < cols;
    el.blink = displayOn && powered && blinkOn && col < cols;
    el.cursorX = col;
    el.cursorY = row;
  };

  return {
    update(v) {
      const gnd = v[vss];
      const on = v[vdd] - gnd > 4;
      if (on !== powered) {
        powered = on;
        if (!on) reset();
        dirty = true;
      }
      backlight = v[anode] - v[cathode] > 2.5;
      const eHigh = v[e] - gnd > 2.5;
      if (powered && lastE && !eHigh && v[rw] - gnd < 2.5) {
        const isData = v[rs] - gnd > 2.5;
        let byte = 0;
        for (let i = 0; i < 8; i++) if (v[data[i]] - gnd > 2.5) byte |= 1 << i;
        if (eightBit) {
          write(isData, byte);
        } else if (pendingNibble === null) {
          pendingNibble = byte & 0xf0;
        } else {
          write(isData, pendingNibble | (byte >> 4));
          pendingNibble = null;
        }
      }
      lastE = eHigh;
    },
    frame() {
      el.backlight = backlight && powered;
      if (dirty) {
        render();
        dirty = false;
      }
    },
    dispose() {
      el.characters = new Uint8Array(32).fill(0x20);
      el.cursor = false;
      el.blink = false;
      el.backlight = true;
      el.font = baseFont;
    },
  };
};

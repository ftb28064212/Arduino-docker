/** Number formatting for readouts. */

const trim = (v: number, digits: number) => {
  const s = v.toFixed(digits);
  return s === `-${(0).toFixed(digits)}` ? s.slice(1) : s;
};

export function volts(v: number) {
  if (Math.abs(v) < 0.0005) return '0.00 V';
  if (Math.abs(v) < 1) return `${trim(v * 1000, 0)} mV`;
  return `${trim(v, 2)} V`;
}

export function amps(i: number) {
  const a = Math.abs(i);
  if (a < 5e-7) return '0 mA';
  if (a < 1e-3) return `${trim(i * 1e6, 0)} µA`;
  if (a < 1) return `${trim(i * 1000, a < 0.01 ? 2 : 1)} mA`;
  return `${trim(i, 2)} A`;
}

export function ohms(r: number) {
  if (!Number.isFinite(r)) return '∞ Ω';
  if (r >= 1e6) return `${+(r / 1e6).toPrecision(3)} MΩ`;
  if (r >= 1e3) return `${+(r / 1e3).toPrecision(3)} kΩ`;
  return `${+r.toPrecision(3)} Ω`;
}

export function watts(p: number) {
  return Math.abs(p) < 1 ? `${trim(p * 1000, 0)} mW` : `${trim(p, 2)} W`;
}

/** An RMS (AC) voltage. */
export const acVolts = (v: number) => (v < 1 ? `${trim(v * 1000, 0)} mV~` : `${trim(v, v < 10 ? 2 : 1)} V~`);

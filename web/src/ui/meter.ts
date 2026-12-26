/**
 * Contents of the floating meter windows: a live view of a part's voltages
 * (and currents) while simulating, and its resistance where it has one.
 */
import { t } from '../i18n';
import { partDef } from '../circuit/parts';
import { acVolts, amps, ohms, volts, watts } from '../sim/format';
import type { Measured, Simulation } from '../sim/simulation';
import type { PartData } from '../types';

export interface MeterContent {
  lines: [string, string][];
  note?: string;
}

const MAX_PINS = 10;

/** A voltage as text, marked ~ when it is an RMS value. */
export const voltageText = (m: Measured) => (m.pending ? '…' : m.ac ? acVolts(m.value) : volts(m.value));

/** The part's pin names, in order, without duplicates. */
function pinNames(el: any): string[] {
  const names: string[] = [];
  for (const p of (el?.pinInfo ?? []) as { name: string }[]) if (!names.includes(p.name)) names.push(p.name);
  return names;
}

/** Which way round to measure a two-pin part. */
function defaultPair(pins: string[]): [string, string] | null {
  if (pins.length !== 2) return null;
  for (const [a, b] of [['+', '-'], ['A', 'C'], ['IN+', 'IN-']]) if (pins.includes(a) && pins.includes(b)) return [a, b];
  return [pins[0], pins[1]];
}

export function meterContent(part: PartData, el: any, sim: Simulation | null): MeterContent {
  const def = partDef(part.type);
  const spec = def.meter || {};
  const lines: [string, string][] = [];
  const resistances = spec.resistance?.(part.props, el) ?? [];
  for (const [label, r] of resistances) lines.push([label, ohms(r)]);
  if (!sim) return { lines, note: t('Start the simulation for live readings') };

  const pins = pinNames(el);
  const pair = defaultPair(pins);
  const across = spec.across ?? (spec.pins === undefined && pair ? [['Voltage', pair[0], pair[1]] as [string, string, string]] : []);
  across.forEach(([label, a, b], i) => {
    if (!sim.isConnected(part.id, a) && !sim.isConnected(part.id, b)) {
      lines.push([label, t('not connected')]);
      return;
    }
    const m = sim.measure(part.id, a, b) ?? { value: 0, ac: false };
    const v = m.value;
    lines.push([label, voltageText(m)]);
    if (i === 0 && spec.ohmic && resistances.length) {
      const current = v / resistances[0][1];
      lines.push(['Current', amps(current)], ['Power|meter', watts(v * current)]);
    }
  });

  const listed = spec.pins ?? (across.length ? [] : pins.filter((p) => sim.isConnected(part.id, p)));
  for (const pin of listed.slice(0, MAX_PINS)) {
    const v = sim.measure(part.id, pin);
    lines.push([pin, v === null || !sim.isConnected(part.id, pin) ? t('not connected') : voltageText(v)]);
  }
  if (listed.length > MAX_PINS) lines.push(['', t('+ {n} more pins', { n: listed.length - MAX_PINS })]);
  lines.push(...sim.readingsOf(part.id));
  return lines.length ? { lines } : { lines, note: t('Nothing connected') };
}

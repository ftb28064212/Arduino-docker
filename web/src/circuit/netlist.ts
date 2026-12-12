import { pinKey, type PartData, type WireData, type WorldPin } from '../types';
import { partDef } from './parts';

/** Two pins closer than this (in px) are considered plugged into each other. */
export const PLUG_DISTANCE = 3.5;

export interface Netlist {
  /** pin key -> net id */
  netOf: Map<string, number>;
  /** net id -> member pin keys */
  members: Map<number, string[]>;
}

class UnionFind {
  parent = new Map<string, string>();
  find(a: string): string {
    if (!this.parent.has(a)) {
      this.parent.set(a, a);
      return a;
    }
    let root = a;
    while (this.parent.get(root) !== root) root = this.parent.get(root)!;
    // Path compression
    while (a !== root) {
      const next = this.parent.get(a)!;
      this.parent.set(a, root);
      a = next;
    }
    return root;
  }
  union(a: string, b: string) {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) this.parent.set(ra, rb);
  }
}

/** Find pairs of pins on different parts that sit on top of each other. */
export function findPluggedPins(
  parts: PartData[],
  pinsOf: (id: string) => WorldPin[],
): [string, string][] {
  const cell = PLUG_DISTANCE * 2;
  const grid = new Map<string, { part: string; pin: WorldPin; board: boolean }[]>();
  const pairs: [string, string][] = [];
  for (const part of parts) {
    // Breadboard holes only take legs: two breadboards never connect to each other
    const board = part.type.startsWith('breadboard');
    for (const pin of pinsOf(part.id)) {
      if (pin.noPlug) continue;
      const gx = Math.floor(pin.x / cell);
      const gy = Math.floor(pin.y / cell);
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          for (const other of grid.get(`${gx + dx},${gy + dy}`) ?? []) {
            if (other.part === part.id || (board && other.board)) continue;
            if (Math.hypot(other.pin.x - pin.x, other.pin.y - pin.y) <= PLUG_DISTANCE) {
              pairs.push([pinKey(other.part, other.pin.name), pinKey(part.id, pin.name)]);
            }
          }
        }
      }
      const k = `${gx},${gy}`;
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k)!.push({ part: part.id, pin, board });
    }
  }
  return pairs;
}

export function buildNetlist(
  parts: PartData[],
  wires: WireData[],
  pinsOf: (id: string) => WorldPin[],
): Netlist {
  const uf = new UnionFind();
  for (const part of parts) {
    const def = partDef(part.type);
    for (const pin of pinsOf(part.id)) uf.find(pinKey(part.id, pin.name));
    for (const group of def.internal?.({ ...def.defaults, ...part.props }) ?? []) {
      for (let i = 1; i < group.length; i++) uf.union(pinKey(part.id, group[0]), pinKey(part.id, group[i]));
    }
  }
  for (const w of wires) uf.union(pinKey(w.from.part, w.from.pin), pinKey(w.to.part, w.to.pin));
  for (const [a, b] of findPluggedPins(parts, pinsOf)) uf.union(a, b);

  const ids = new Map<string, number>();
  const netOf = new Map<string, number>();
  const members = new Map<number, string[]>();
  for (const key of uf.parent.keys()) {
    const root = uf.find(key);
    let id = ids.get(root);
    if (id === undefined) {
      id = ids.size;
      ids.set(root, id);
      members.set(id, []);
    }
    netOf.set(key, id);
    members.get(id)!.push(key);
  }
  return { netOf, members };
}

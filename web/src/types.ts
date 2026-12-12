export type Rotation = 0 | 90 | 180 | 270;

export interface PartData {
  id: string;
  type: string;
  x: number;
  y: number;
  rotate: Rotation;
  props: Record<string, any>;
}

export interface PinRef {
  part: string;
  pin: string;
}

export interface WireData {
  id: string;
  from: PinRef;
  to: PinRef;
  /** Intermediate bend points, in world coordinates. */
  points: [number, number][];
  color: string;
}

export interface ProjectData {
  version: 1;
  name: string;
  code: string;
  parts: PartData[];
  wires: WireData[];
}

export interface Point {
  x: number;
  y: number;
}

export interface WorldPin extends Point {
  name: string;
  /** The pin does not plug into breadboard holes or other pins (e.g. an upward-facing ICSP header). */
  noPlug?: boolean;
}

export const pinKey = (part: string, pin: string) => `${part}:${pin}`;

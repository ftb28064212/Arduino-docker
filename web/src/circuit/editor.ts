import { t } from '../i18n';
import { createPartElement, idPrefix, partDef, PARTS } from './parts';
import { findPluggedPins, PLUG_DISTANCE } from './netlist';
import { PITCH, type BreadboardElement } from './breadboard';
import type { PartData, PinRef, Point, ProjectData, Rotation, WireData, WorldPin } from '../types';
import type { Example } from '../examples';
import { ESCAPE, Router, type Endpoint } from './router';
import { acVolts } from '../sim/format';
import type { Measured } from '../sim/simulation';

const SVG_NS = 'http://www.w3.org/2000/svg';
const SNAP_DISTANCE = 8;
/** How close (in px) a breadboard edge must come to another's to snap onto it. */
const BOARD_SNAP_DISTANCE = 24;
const isBreadboard = (p: PartData) => p.type.startsWith('breadboard');
const GRID = 4.8;
/** How far off 0°, 45°, 90°, … a wire segment may be and still snap to that angle. */
const ANGLE_SNAP = (7 * Math.PI) / 180;
/** Offset across a segment that still counts as straight, for a segment `along` long. */
const alignTolerance = (along: number) => Math.max(GRID * 0.75, along * Math.tan(ANGLE_SNAP));

export type Selection = { kind: 'part'; id: string } | { kind: 'wire'; id: string } | null;

interface PartView {
  wrap: HTMLDivElement;
  el: any;
  w: number;
  h: number;
  localPins: WorldPin[];
}

type DragState =
  | { kind: 'pan'; sx: number; sy: number; px: number; py: number }
  | {
      kind: 'parts';
      start: Point;
      orig: Map<string, Point>;
      wirePoints: Map<string, [number, number][]>;
      moved: boolean;
      primary: string;
    }
  | { kind: 'wire-point'; wire: string; index: number; moved: boolean };

export const WIRE_COLORS = ['#2e7d32', '#d32f2f', '#212121', '#1565c0', '#f9a825', '#ef6c00', '#6a1b9a', '#eeeeee', '#795548', '#9e9e9e'];

export interface EditorEvents {
  change(): void;
  select(sel: Selection): void;
  /** Tell the user why something they tried was not done. */
  notice(text: string): void;
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * Whether a pointer press landed on one of a part's own controls: a key, a button
 * or a knob of a Wokwi element (focusable, or a real button), or a custom control
 * that took the press itself (preventDefault).
 */
function onControl(e: PointerEvent, partEl: Element): boolean {
  if (e.defaultPrevented) return true;
  for (const node of e.composedPath()) {
    if (node === partEl) break;
    if (node instanceof Element && node.matches('button, input, select, [tabindex]')) return true;
  }
  return false;
}

export class CircuitEditor {
  parts: PartData[] = [];
  wires: WireData[] = [];
  selection: Selection = null;
  running = false;
  /** Settings → Auto-route wires: new wires, and wires of moved parts, find their own route. */
  autoRoute = false;
  /** Settings → Keep parts apart (part of auto-routing): parts are not left on top of each other. */
  keepApart = true;
  private get apart() {
    return this.autoRoute && this.keepApart;
  }

  private world: HTMLDivElement;
  private svg: SVGSVGElement;
  private wireLayer: SVGGElement;
  private overlay: SVGGElement;
  private tooltip: HTMLDivElement;
  private meterLayer: HTMLDivElement;
  private meters = new Map<string, HTMLDivElement>();
  private metersRefreshed = 0;
  /** Contents of a part's meter window (set by the app; knows about the simulation). */
  meterSource: ((partId: string) => { lines: [string, string][]; note?: string }) | null = null;
  private views = new Map<string, PartView>();
  private pinCache = new Map<string, WorldPin[]>();
  private pan = { x: 40, y: 40 };
  private zoom = 1;
  private drag: DragState | null = null;
  private drawing: { from: PinRef; points: [number, number][] } | null = null;
  private mouse: Point = { x: 0, y: 0 };
  /** Where a press on a part began while simulating, to select it on the click */
  private runningPress: { id: string; x: number; y: number } | null = null;
  private shiftHeld = false;
  private hoverPin: { part: string; pin: WorldPin } | null = null;
  private undoStack: string[] = [];
  private redoStack: string[] = [];
  private highlightedBoard: BreadboardElement | null = null;
  private occupancyQueued = false;
  private routePreview: { key: string; pts: Point[] | null } | null = null;

  constructor(
    private root: HTMLElement,
    private events: EditorEvents,
  ) {
    root.classList.add('canvas');
    this.world = document.createElement('div');
    this.world.className = 'world';
    this.svg = document.createElementNS(SVG_NS, 'svg');
    this.svg.classList.add('wires');
    this.wireLayer = document.createElementNS(SVG_NS, 'g');
    this.overlay = document.createElementNS(SVG_NS, 'g');
    this.svg.append(this.wireLayer, this.overlay);
    this.world.appendChild(this.svg);
    this.tooltip = document.createElement('div');
    this.tooltip.className = 'pin-tooltip';
    this.meterLayer = document.createElement('div');
    this.meterLayer.className = 'meter-layer';
    root.append(this.world, this.meterLayer, this.tooltip);
    this.bindEvents();
    this.applyTransform();
  }

  // ---------------------------------------------------------------- model

  /** The circuit's Arduino board, if it has one. */
  boardPart(): PartData | undefined {
    return this.parts.find((p) => partDef(p.type).board);
  }

  async load(project: Pick<ProjectData, 'parts' | 'wires'>) {
    for (const v of this.views.values()) v.wrap.remove();
    this.views.clear();
    this.pinCache.clear();
    this.parts = structuredClone(project.parts);
    this.wires = structuredClone(project.wires);
    this.selection = null;
    this.drawing = null;
    await Promise.all(this.parts.map((p) => this.createView(p)));
    this.renderWires();
    this.syncMeters();
    this.queueOccupancy();
    this.events.select(null);
    // Older projects may hold several boards: keep them, but say which one runs
    const boards = this.parts.filter((p) => partDef(p.type).board);
    if (boards.length > 1) {
      this.events.notice(
        t('This circuit has {n} Arduino boards, but only one is allowed: {id} is the one simulated. Delete the others.', { n: boards.length, id: boards[0].id }),
      );
    }
  }

  /** Load a circuit described by an example (parts may be anchored onto other parts' pins). */
  async loadExample(ex: Example) {
    const parts: PartData[] = ex.parts.map((p) => ({
      id: p.id,
      type: p.type,
      x: p.x ?? 0,
      y: p.y ?? 0,
      rotate: p.rotate ?? 0,
      props: { ...partDef(p.type).defaults, ...(p.props ?? {}) },
      ...(p.meter ? { meter: true } : {}),
      ...(p.meterOffset ? { meterOffset: p.meterOffset } : {}),
    }));
    const ref = (s: string): PinRef => {
      const i = s.indexOf(':');
      return { part: s.slice(0, i), pin: s.slice(i + 1) };
    };
    const wires: WireData[] = ex.wires.map(([a, b, color, points], i) => ({
      id: `w${i + 1}`,
      from: ref(a),
      to: ref(b),
      points: points ?? [],
      color: color ?? this.defaultWireColor(ref(a), ref(b)),
    }));
    await this.load({ parts, wires: [] });
    for (const spec of ex.parts) {
      if (!spec.on && !spec.pinAt) continue;
      const pin = spec.on?.[0] ?? spec.pinAt![0];
      const part = this.getPart(spec.id)!;
      const mine = this.pinsOf(part.id).find((p) => p.name === pin);
      const target = spec.on
        ? this.pinPos({ part: spec.on[1], pin: spec.on[2] })
        : { x: spec.pinAt![1], y: spec.pinAt![2] };
      if (!mine || !target) continue;
      part.x += target.x - mine.x;
      part.y += target.y - mine.y;
      this.updateView(part);
    }
    this.wires = wires;
    this.renderWires();
    this.queueOccupancy();
    this.clearHistory();
  }

  snapshotData() {
    return { parts: structuredClone(this.parts), wires: structuredClone(this.wires) };
  }

  private checkpoint() {
    this.undoStack.push(JSON.stringify({ parts: this.parts, wires: this.wires }));
    if (this.undoStack.length > 100) this.undoStack.shift();
    this.redoStack.length = 0;
  }

  async undo() {
    if (this.running || !this.undoStack.length) return;
    this.redoStack.push(JSON.stringify({ parts: this.parts, wires: this.wires }));
    await this.load(JSON.parse(this.undoStack.pop()!));
    this.events.change();
  }

  async redo() {
    if (this.running || !this.redoStack.length) return;
    this.undoStack.push(JSON.stringify({ parts: this.parts, wires: this.wires }));
    await this.load(JSON.parse(this.redoStack.pop()!));
    this.events.change();
  }

  clearHistory() {
    this.undoStack.length = 0;
    this.redoStack.length = 0;
  }

  private nextId(type: string) {
    const prefix = idPrefix(type);
    let i = 1;
    while (this.parts.some((p) => p.id === `${prefix}${i}`)) i++;
    return `${prefix}${i}`;
  }

  /** Add a part centered on world point (x, y). */
  async addPart(type: string, at: Point, props: Record<string, any> = {}) {
    if (this.running) return;
    const def = partDef(type);
    // Only one board is simulated, so a circuit may hold only one Arduino
    const board = def.board && this.boardPart();
    if (board) {
      this.events.notice(
        t('Only one Arduino or ATtiny per circuit: this one already has {board} ({id}). Delete it first to use a different one.', { board: t(partDef(board.type).label), id: board.id }),
      );
      return;
    }
    this.checkpoint();
    const part: PartData = { id: this.nextId(type), type, x: at.x, y: at.y, rotate: 0, props: { ...def.defaults, ...props } };
    this.parts.push(part);
    const view = await this.createView(part);
    part.x = Math.round(at.x - view.w / 2);
    part.y = Math.round(at.y - view.h / 2);
    this.snapPart(part);
    if (this.apart && !this.isPlugged(part)) this.keepClear([part.id]);
    this.updateView(part);
    this.select({ kind: 'part', id: part.id });
    this.afterChange();
    return part;
  }

  updateProps(id: string, patch: Record<string, any>, record = true) {
    const part = this.parts.find((p) => p.id === id);
    if (!part) return;
    if (record) this.checkpoint();
    Object.assign(part.props, patch);
    const view = this.views.get(id);
    if (view) {
      partDef(part.type).apply?.(view.el, part.props);
      this.remeasure(part);
    }
    this.afterChange();
  }

  getPart(id: string) {
    return this.parts.find((p) => p.id === id);
  }

  elementOf(id: string) {
    return this.views.get(id)?.el;
  }

  deleteSelection() {
    if (this.running || !this.selection) return;
    this.checkpoint();
    if (this.selection.kind === 'part') {
      const id = this.selection.id;
      this.parts = this.parts.filter((p) => p.id !== id);
      this.wires = this.wires.filter((w) => w.from.part !== id && w.to.part !== id);
      this.views.get(id)?.wrap.remove();
      this.views.delete(id);
      this.pinCache.delete(id);
    } else {
      const id = this.selection.id;
      this.wires = this.wires.filter((w) => w.id !== id);
    }
    this.select(null);
    this.afterChange();
  }

  rotateSelection() {
    if (this.running || this.selection?.kind !== 'part') return;
    const part = this.getPart(this.selection.id);
    if (!part) return;
    this.checkpoint();
    part.rotate = ((part.rotate + 90) % 360) as Rotation;
    this.pinCache.delete(part.id);
    this.updateView(part);
    this.afterChange();
  }

  async duplicateSelection() {
    if (this.running || this.selection?.kind !== 'part') return;
    const part = this.getPart(this.selection.id);
    if (!part) return;
    const view = this.views.get(part.id)!;
    const copy = await this.addPart(part.type, { x: part.x + view.w / 2 + 20, y: part.y + view.h / 2 + 20 }, structuredClone(part.props));
    if (copy) {
      copy.rotate = part.rotate;
      this.pinCache.delete(copy.id);
      this.updateView(copy);
      this.afterChange();
    }
  }

  setWireColor(id: string, color: string) {
    const wire = this.wires.find((w) => w.id === id);
    if (!wire) return;
    this.checkpoint();
    wire.color = color;
    this.afterChange();
  }

  setRunning(running: boolean) {
    this.running = running;
    this.root.classList.toggle('running', running);
    this.cancelWire();
    this.refreshMeters(true);
  }

  // ---------------------------------------------------------------- meters

  /** Whether a part type can show a meter window. */
  hasMeter(id: string) {
    const part = this.getPart(id);
    return !!part && partDef(part.type).meter !== false;
  }

  /** Show or hide the floating meter window of a part (allowed while simulating). */
  setMeter(id: string, on: boolean) {
    const part = this.getPart(id);
    if (!part || !this.hasMeter(id) || !!part.meter === on) return;
    if (!this.running) this.checkpoint();
    if (on) part.meter = true;
    else {
      delete part.meter;
      delete part.meterOffset;
    }
    this.syncMeters();
    this.events.change();
  }

  /** Create and remove meter windows to match the parts' `meter` flags. */
  private syncMeters() {
    for (const [id, box] of this.meters) {
      const part = this.getPart(id);
      if (!part?.meter) {
        box.remove();
        this.meters.delete(id);
      }
    }
    for (const part of this.parts) {
      if (!part.meter || this.meters.has(part.id) || !this.hasMeter(part.id)) continue;
      const box = document.createElement('div');
      box.className = 'meter';
      box.dataset.id = part.id;
      box.innerHTML = `<header title="${t('Drag to move')}"><span class="meter-title"></span><button class="meter-close" title="${t('Hide meter (M)')}" aria-label="${t('Hide meter')}">×</button></header><div class="meter-body"></div>`;
      this.makeMeterDraggable(box.querySelector('header')!, part.id);
      box.querySelector('.meter-title')!.textContent = part.id;
      box.querySelector<HTMLButtonElement>('.meter-close')!.onclick = (e) => {
        e.stopPropagation();
        this.setMeter(part.id, false);
      };
      // Don't start a canvas pan or selection from the meter's button
      box.querySelector('.meter-close')!.addEventListener('pointerdown', (e) => e.stopPropagation());
      this.meterLayer.appendChild(box);
      this.meters.set(part.id, box);
    }
    this.positionMeters();
    this.refreshMeters(true);
  }

  /** Drag a meter window by its title bar (it keeps its place relative to the part). */
  private makeMeterDraggable(handle: HTMLElement, id: string) {
    handle.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || (e.target as HTMLElement).closest('.meter-close')) return;
      e.stopPropagation();
      e.preventDefault();
      const part = this.getPart(id);
      if (!part) return;
      const start = { x: e.clientX, y: e.clientY };
      const orig = part.meterOffset ?? [0, 0];
      let moved = false;
      handle.setPointerCapture(e.pointerId);
      const move = (ev: PointerEvent) => {
        const dx = (ev.clientX - start.x) / this.zoom;
        const dy = (ev.clientY - start.y) / this.zoom;
        if (!moved && Math.hypot(ev.clientX - start.x, ev.clientY - start.y) < 3) return;
        moved = true;
        part.meterOffset = [Math.round(orig[0] + dx), Math.round(orig[1] + dy)];
        this.positionMeters(id);
      };
      const up = () => {
        handle.removeEventListener('pointermove', move);
        handle.removeEventListener('pointerup', up);
        handle.removeEventListener('pointercancel', up);
        if (moved) this.events.change();
      };
      handle.addEventListener('pointermove', move);
      handle.addEventListener('pointerup', up);
      handle.addEventListener('pointercancel', up);
    });
    // Double-click the title bar to put the meter back beside its part
    handle.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      const part = this.getPart(id);
      if (!part?.meterOffset) return;
      delete part.meterOffset;
      this.positionMeters(id);
      this.events.change();
    });
  }

  /** Keep each meter window next to the top-right corner of its part, at a fixed size on screen. */
  private positionMeters(only?: string) {
    for (const [id, box] of this.meters) {
      if (only && id !== only) continue;
      const part = this.getPart(id);
      if (!part || !this.views.has(id)) continue;
      const b = this.partBounds(part);
      const [dx, dy] = part.meterOffset ?? [0, 0];
      const x = this.pan.x + (b.x + b.w + dx) * this.zoom + 6;
      const y = this.pan.y + (b.y + dy) * this.zoom;
      box.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    }
  }

  /** Update the readings (at most ~8 times a second unless forced). */
  refreshMeters(force = false) {
    if (!this.meters.size || !this.meterSource) return;
    const now = performance.now();
    if (!force && now - this.metersRefreshed < 125) return;
    this.metersRefreshed = now;
    for (const [id, box] of this.meters) {
      const { lines, note } = this.meterSource(id);
      const body = box.querySelector('.meter-body')!;
      const html =
        lines.map(([k, v]) => `<div class="meter-row"><span>${esc(t(k))}</span><b>${esc(v)}</b></div>`).join('') +
        (note ? `<div class="meter-note">${esc(note)}</div>` : '');
      if (body.innerHTML !== html) body.innerHTML = html;
    }
  }

  setWarning(id: string, warning: string | undefined) {
    const view = this.views.get(id);
    if (!view) return;
    if (warning) {
      view.wrap.dataset.warning = '⚠';
      view.wrap.title = warning;
    } else {
      delete view.wrap.dataset.warning;
      view.wrap.removeAttribute('title');
    }
  }

  private afterChange() {
    this.syncMeters();
    this.renderWires();
    this.queueOccupancy();
    this.events.change();
  }

  select(sel: Selection) {
    this.selection = sel;
    for (const [id, v] of this.views) v.wrap.classList.toggle('selected', sel?.kind === 'part' && sel.id === id);
    this.renderWires();
    this.events.select(sel);
  }

  // ---------------------------------------------------------------- views

  private async createView(part: PartData): Promise<PartView> {
    const def = partDef(part.type);
    const wrap = document.createElement('div');
    wrap.className = 'part';
    wrap.dataset.id = part.id;
    wrap.dataset.type = part.type;
    const el = createPartElement(part.type, part.props);
    el.style.display = 'block';
    const hit = document.createElement('div');
    hit.className = 'hit';
    wrap.append(el, hit);
    const view: PartView = { wrap, el, w: 0, h: 0, localPins: [] };
    this.views.set(part.id, view);
    this.restack();
    await (el as any).updateComplete;
    def.apply?.(el, { ...def.defaults, ...part.props });
    await (el as any).updateComplete;
    this.measure(view);
    this.updateView(part);
    return view;
  }

  /**
   * Order parts and their DOM elements by layer: breadboards at the bottom,
   * then boards, then components. Within a layer the list order is kept.
   */
  private restack() {
    const layer = (p: PartData) => (p.type.startsWith('breadboard') ? 0 : partDef(p.type).board ? 1 : 2);
    this.parts = this.parts
      .map((p, i) => ({ p, i }))
      .sort((a, b) => layer(a.p) - layer(b.p) || a.i - b.i)
      .map(({ p }) => p);
    for (const p of this.parts) {
      const wrap = this.views.get(p.id)?.wrap;
      if (wrap) this.world.insertBefore(wrap, this.svg);
    }
  }

  private measure(view: PartView) {
    view.w = view.el.offsetWidth;
    view.h = view.el.offsetHeight;
    view.wrap.style.width = `${view.w}px`;
    view.wrap.style.height = `${view.h}px`;
    view.localPins = (view.el.pinInfo ?? []).map((p: any) => ({ name: p.name, x: p.x, y: p.y, noPlug: !!p.noBreadboard || undefined }));
  }

  private async remeasure(part: PartData) {
    const view = this.views.get(part.id);
    if (!view) return;
    await view.el.updateComplete;
    this.measure(view);
    this.pinCache.delete(part.id);
    this.updateView(part);
    this.renderWires();
  }

  private updateView(part: PartData) {
    const view = this.views.get(part.id);
    if (!view) return;
    view.wrap.style.transformOrigin = `${view.w / 2}px ${view.h / 2}px`;
    view.wrap.style.transform = `translate(${part.x}px, ${part.y}px) rotate(${part.rotate}deg)`;
    this.pinCache.delete(part.id);
    if (this.meters.has(part.id)) this.positionMeters(part.id);
  }

  /** World coordinates of a part's pins. */
  pinsOf = (id: string): WorldPin[] => {
    const cached = this.pinCache.get(id);
    if (cached) return cached;
    const part = this.getPart(id);
    const view = this.views.get(id);
    if (!part || !view) return [];
    const cx = view.w / 2;
    const cy = view.h / 2;
    const rad = (part.rotate * Math.PI) / 180;
    const cos = Math.round(Math.cos(rad));
    const sin = Math.round(Math.sin(rad));
    const pins = view.localPins.map((p) => {
      const dx = p.x - cx;
      const dy = p.y - cy;
      return { name: p.name, x: part.x + cx + dx * cos - dy * sin, y: part.y + cy + dx * sin + dy * cos, noPlug: p.noPlug };
    });
    this.pinCache.set(id, pins);
    return pins;
  };

  private pinPos(ref: PinRef): Point | null {
    return this.pinsOf(ref.part).find((p) => p.name === ref.pin) ?? null;
  }

  private partBounds(part: PartData) {
    const v = this.views.get(part.id)!;
    const rotated = part.rotate === 90 || part.rotate === 270;
    const w = rotated ? v.h : v.w;
    const h = rotated ? v.w : v.h;
    const cx = part.x + v.w / 2;
    const cy = part.y + v.h / 2;
    return { x: cx - w / 2, y: cy - h / 2, w, h };
  }

  /**
   * Keep parts apart: if the parts in `group` (moved together) overlap any other part,
   * move the group the shortest distance, in whole 0.1" steps, to where there is room
   * for a wire between them. Breadboards may be covered. True if the group moved.
   */
  private keepClear(group: string[]): boolean {
    const ids = new Set(group);
    const mine = group.map((id) => this.getPart(id)!).filter((p) => p && !isBreadboard(p)).map((p) => this.partBounds(p));
    const others = this.parts.filter((p) => !ids.has(p.id) && !isBreadboard(p) && this.views.has(p.id)).map((p) => this.partBounds(p));
    if (!mine.length || !others.length) return false;
    const hits = (dx: number, dy: number, gap: number) =>
      mine.some((b) =>
        others.some((o) => b.x + dx < o.x + o.w + gap && o.x < b.x + dx + b.w + gap && b.y + dy < o.y + o.h + gap && o.y < b.y + dy + b.h + gap),
      );
    if (!hits(0, 0, -1)) return false; // touching or close is fine; only overlaps are moved
    const GAP = 3 * PITCH; // room for a wire to pass between the parts
    let best: { dx: number; dy: number; d: number } | null = null;
    for (let r = 1; r <= 100 && (!best || (r - 1) * PITCH < best.d); r++) {
      for (let i = -r; i <= r; i++) {
        for (let j = -r; j <= r; j++) {
          if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
          const dx = i * PITCH, dy = j * PITCH, d = Math.hypot(dx, dy);
          if (best && d >= best.d) continue;
          if (!hits(dx, dy, GAP)) best = { dx, dy, d };
        }
      }
    }
    if (!best) return false; // nowhere clear nearby: leave it where it was dropped
    for (const id of group) {
      const p = this.getPart(id);
      if (!p) continue;
      p.x += best.dx;
      p.y += best.dy;
      this.pinCache.delete(id);
    }
    return true;
  }

  /** Whether any of a part's legs is plugged into another part (a breadboard hole, a header). */
  private isPlugged(part: PartData) {
    const mine = this.pinsOf(part.id).filter((p) => !p.noPlug);
    return this.parts.some(
      (o) => o.id !== part.id && this.pinsOf(o.id).some((q) => !q.noPlug && mine.some((p) => Math.abs(p.x - q.x) < 1 && Math.abs(p.y - q.y) < 1)),
    );
  }

  /** Keep parts apart: move loose parts off the ones they overlap. Returns the parts moved. */
  private spreadParts(): string[] {
    const movable = this.parts.filter((p) => !isBreadboard(p) && !partDef(p.type).container && !this.isPlugged(p));
    const moved = new Set<string>();
    for (let pass = 0; pass < 3; pass++) {
      let any = false;
      for (const p of movable) {
        if (this.keepClear([p.id])) {
          moved.add(p.id);
          any = true;
        }
      }
      if (!any) break;
    }
    for (const id of moved) this.updateView(this.getPart(id)!);
    return [...moved];
  }

  /** Move a non-container part so that its nearest pin lands on another part's pin. */
  private snapPart(part: PartData, moving: Set<string> = new Set([part.id])) {
    if (isBreadboard(part)) return this.snapBreadboard(part, moving);
    if (partDef(part.type).container) return;
    this.pinCache.delete(part.id);
    const mine = this.pinsOf(part.id).filter((p) => !p.noPlug);
    let best: { dx: number; dy: number; d: number } | null = null;
    for (const other of this.parts) {
      if (other.id === part.id) continue;
      // With auto-routing, parts connect by wires: their legs only plug into breadboards
      if (this.apart && !isBreadboard(other)) continue;
      for (const op of this.pinsOf(other.id)) {
        if (op.noPlug) continue;
        for (const p of mine) {
          const dx = op.x - p.x;
          const dy = op.y - p.y;
          if (Math.abs(dx) > SNAP_DISTANCE || Math.abs(dy) > SNAP_DISTANCE) continue;
          const d = Math.hypot(dx, dy);
          if (d <= SNAP_DISTANCE && (!best || d < best.d)) best = { dx, dy, d };
        }
      }
    }
    if (best) {
      part.x += best.dx;
      part.y += best.dy;
      this.pinCache.delete(part.id);
    }
  }

  /**
   * Like real breadboards' dovetail joints: a breadboard dropped next to another one
   * snaps flush against its edge, with the holes of both boards on one 0.1" grid.
   * `moving` holds the boards being dragged together (they don't snap to each other).
   */
  private snapBreadboard(part: PartData, moving: Set<string>) {
    const b = this.partBounds(part);
    let best: { dx: number; dy: number; d: number; other: string } | null = null;
    let current = '';
    const others = this.parts.filter((o) => !moving.has(o.id) && isBreadboard(o)).map((o) => this.partBounds(o));
    const consider = (dx: number, dy: number) => {
      const d = Math.hypot(dx, dy);
      if (best && d >= best.d) return;
      // A snap position must not overlap any other breadboard
      const x = b.x + dx, y = b.y + dy, tol = 1;
      const overlaps = others.some(
        (o) => x + b.w - tol > o.x && o.x + o.w - tol > x && y + b.h - tol > o.y && o.y + o.h - tol > y,
      );
      if (!overlaps) best = { dx, dy, d, other: current };
    };
    /** Offset along a shared edge: line up the ends if close, otherwise keep the hole grid. */
    const along = (pos: number, size: number, opos: number, osize: number) => {
      const starts = opos - pos;
      const ends = opos + osize - (pos + size);
      if (Math.abs(starts) <= BOARD_SNAP_DISTANCE) return starts;
      if (Math.abs(ends) <= BOARD_SNAP_DISTANCE) return ends;
      // Smallest move that puts this board's holes on the other board's grid
      const shift = starts - Math.round(starts / PITCH) * PITCH;
      const overlap = Math.min(pos + shift + size, opos + osize) - Math.max(pos + shift, opos);
      return overlap >= PITCH * 2 ? shift : null;
    };
    for (const other of this.parts) {
      if (moving.has(other.id) || !isBreadboard(other)) continue;
      const o = this.partBounds(other);
      current = other.id;
      // Stacked above or below
      for (const dy of [o.y + o.h - b.y, o.y - (b.y + b.h)]) {
        if (Math.abs(dy) > BOARD_SNAP_DISTANCE) continue;
        const dx = along(b.x, b.w, o.x, o.w);
        if (dx !== null) consider(dx, dy);
      }
      // Side by side
      for (const dx of [o.x + o.w - b.x, o.x - (b.x + b.w)]) {
        if (Math.abs(dx) > BOARD_SNAP_DISTANCE) continue;
        const dy = along(b.y, b.h, o.y, o.h);
        if (dy !== null) consider(dx, dy);
      }
    }
    const snap = best as { dx: number; dy: number; other: string } | null;
    if (snap) {
      part.x += snap.dx;
      part.y += snap.dy;
      this.pinCache.delete(part.id);
      // Part sizes are measured in whole pixels; nudge so the holes sit exactly on the other board's grid
      const mine = this.pinsOf(part.id)[0];
      const theirs = this.pinsOf(snap.other)[0];
      if (mine && theirs) {
        const off = (a: number, b: number) => b - a - Math.round((b - a) / PITCH) * PITCH;
        part.x += off(mine.x, theirs.x);
        part.y += off(mine.y, theirs.y);
        this.pinCache.delete(part.id);
      }
    }
  }

  /** Breadboards joined edge to edge with this one (directly or through others), itself included. */
  /** Whether two breadboards are joined: flush along an edge they share. */
  private boardsTouch(a: PartData, c: PartData) {
    const p = this.partBounds(a);
    const q = this.partBounds(c);
    const tol = 0.5;
    const xOverlap = Math.min(p.x + p.w, q.x + q.w) - Math.max(p.x, q.x);
    const yOverlap = Math.min(p.y + p.h, q.y + q.h) - Math.max(p.y, q.y);
    const flushY = Math.abs(p.y + p.h - q.y) < tol || Math.abs(q.y + q.h - p.y) < tol;
    const flushX = Math.abs(p.x + p.w - q.x) < tol || Math.abs(q.x + q.w - p.x) < tol;
    return (flushY && xOverlap >= PITCH) || (flushX && yOverlap >= PITCH);
  }

  private joinedBoards(id: string): string[] {
    const boards = this.parts.filter(isBreadboard);
    const seen = new Set([id]);
    const queue = [this.getPart(id)!];
    while (queue.length) {
      const cur = queue.pop()!;
      for (const other of boards) {
        if (!seen.has(other.id) && this.boardsTouch(cur, other)) {
          seen.add(other.id);
          queue.push(other);
        }
      }
    }
    return [...seen];
  }

  /** Whether a breadboard is snapped to at least one other breadboard. */
  isSnapped(id: string): boolean {
    const part = this.getPart(id);
    return !!part && isBreadboard(part) && this.parts.some((o) => o !== part && isBreadboard(o) && this.boardsTouch(part, o));
  }

  /**
   * Separate a breadboard from the breadboards it is snapped to: it moves the shortest
   * distance (in whole holes) that leaves a gap of at least one hole to every other
   * breadboard, taking the parts plugged into it along. Wires stay connected.
   * Returns the ids of parts that were plugged into this and another breadboard too
   * (they stay with the other breadboard), or null if nothing was done.
   */
  unsnapBreadboard(id: string): string[] | null {
    const part = this.getPart(id);
    if (this.running || !part || !this.isSnapped(id)) return null;
    const b = this.partBounds(part);
    const others = this.parts.filter((o) => o !== part && isBreadboard(o)).map((o) => this.partBounds(o));
    const clear = (dx: number, dy: number) => {
      const x = b.x + dx, y = b.y + dy, gap = PITCH - 0.5;
      return others.every(
        (o) => x + b.w + gap <= o.x || o.x + o.w + gap <= x || y + b.h + gap <= o.y || o.y + o.h + gap <= y,
      );
    };
    let move: [number, number] | null = null;
    for (let steps = 1; steps <= 400 && !move; steps++) {
      const d = steps * PITCH;
      move = ([[0, d], [0, -d], [d, 0], [-d, 0]] as [number, number][]).find(([dx, dy]) => clear(dx, dy)) ?? null;
    }
    if (!move) return null;

    // Parts plugged into this breadboard; those also plugged into another breadboard stay behind
    const pairs = findPluggedPins(this.parts, this.pinsOf);
    const boardsOf = new Map<string, Set<string>>();
    for (const [a, c] of pairs) {
      const pa = a.slice(0, a.indexOf(':'));
      const pc = c.slice(0, c.indexOf(':'));
      for (const [x, y] of [[pa, pc], [pc, pa]]) {
        if (isBreadboard(this.getPart(y)!) && !isBreadboard(this.getPart(x)!)) {
          if (!boardsOf.has(x)) boardsOf.set(x, new Set());
          boardsOf.get(x)!.add(y);
        }
      }
    }
    const carried = new Set([id]);
    const left: string[] = [];
    for (const pid of this.attachedTo(id)) {
      if ([...(boardsOf.get(pid) ?? [])].some((bid) => bid !== id)) left.push(pid);
      else carried.add(pid);
    }

    this.checkpoint();
    const [dx, dy] = move;
    for (const pid of carried) {
      const p = this.getPart(pid)!;
      p.x += dx;
      p.y += dy;
      this.updateView(p);
    }
    // Bend points of wires between carried parts move along; other wires simply stretch
    for (const w of this.wires) {
      if (carried.has(w.from.part) && carried.has(w.to.part)) w.points = w.points.map(([x, y]) => [x + dx, y + dy]);
    }
    this.afterChange();
    return left;
  }


  /** Parts plugged into a container part (they move along with it). */
  private attachedTo(containerId: string): string[] {
    const pairs = findPluggedPins(this.parts, this.pinsOf);
    const result = new Set<string>();
    for (const [a, b] of pairs) {
      const pa = a.slice(0, a.indexOf(':'));
      const pb = b.slice(0, b.indexOf(':'));
      if (pa === containerId && !partDef(this.getPart(pb)!.type).container) result.add(pb);
      if (pb === containerId && !partDef(this.getPart(pa)!.type).container) result.add(pa);
    }
    return [...result];
  }

  private queueOccupancy() {
    if (this.occupancyQueued) return;
    this.occupancyQueued = true;
    requestAnimationFrame(() => {
      this.occupancyQueued = false;
      const occupied = new Map<string, Set<string>>();
      for (const [a, b] of findPluggedPins(this.parts, this.pinsOf)) {
        for (const key of [a, b]) {
          const [part, pin] = [key.slice(0, key.indexOf(':')), key.slice(key.indexOf(':') + 1)];
          if (!occupied.has(part)) occupied.set(part, new Set());
          occupied.get(part)!.add(pin);
        }
      }
      for (const part of this.parts) {
        if (!part.type.startsWith('breadboard')) continue;
        (this.views.get(part.id)?.el as BreadboardElement | undefined)?.setOccupied(occupied.get(part.id) ?? new Set());
      }
    });
  }

  // ---------------------------------------------------------------- wires

  private defaultWireColor(from: PinRef, to: PinRef) {
    const names = `${from.pin} ${to.pin}`.toUpperCase();
    if (/GND|VSS|TN\.|BN\.|COM|^C$|\bK\b/.test(names)) return WIRE_COLORS[2];
    if (/5V|VCC|VDD|V\+|TP\.|BP\.|3\.3V|VIN/.test(names)) return WIRE_COLORS[1];
    return WIRE_COLORS[0];
  }

  private finishWire(to: PinRef) {
    const d = this.drawing!;
    if (d.from.part === to.part && d.from.pin === to.pin) return;
    this.checkpoint();
    let i = 1;
    while (this.wires.some((w) => w.id === `w${i}`)) i++;
    const a = this.pinPos(d.from), b = this.pinPos(to);
    const points = a && b ? this.alignedToEnd(d.points, a, b) : d.points;
    const wire: WireData = { id: `w${i}`, from: d.from, to, points, color: this.defaultWireColor(d.from, to) };
    this.wires.push(wire);
    if (this.autoRoute) {
      const router = this.makeRouter();
      if (this.routeWire(router, wire)) this.improveWires(router, [wire.id, ...this.wiresTouching(wire.id)]);
    }
    this.drawing = null;
    this.select({ kind: 'wire', id: wire.id });
    this.afterChange();
  }

  // ---------------------------------------------------------------- auto-routing

  /** A pin as a route end: on a part, the wire leaves straight out of the part's nearest edge. */
  private endpoint(ref: PinRef): Endpoint | null {
    const p = this.pinPos(ref);
    const part = this.getPart(ref.part);
    if (!p || !part || !this.views.has(part.id)) return null;
    if (isBreadboard(part)) return { x: p.x, y: p.y, dir: -1 };
    const r = this.partBounds(part);
    const gaps = [r.x + r.w - p.x, r.y + r.h - p.y, p.x - r.x, p.y - r.y]; // right, down, left, up
    // Leave by the nearest edge that no other pin of the part is in the way of
    const others = this.pinsOf(part.id).filter((q) => q.name !== ref.pin);
    const blocked = (d: number) =>
      others.some((q) => {
        const along = [q.x - p.x, q.y - p.y, p.x - q.x, p.y - q.y][d];
        const across = d % 2 ? q.x - p.x : q.y - p.y;
        return along > 0.5 && along <= gaps[d] && Math.abs(across) < 3;
      });
    const order = [0, 1, 2, 3].sort((a, b) => gaps[a] - gaps[b]);
    const dir = order.find((d) => !blocked(d)) ?? order[0];
    const dist = Math.max(gaps[dir] + ESCAPE, 2.4);
    const esc = { x: p.x + [1, 0, -1, 0][dir] * dist, y: p.y + [0, 1, 0, -1][dir] * dist };
    return { x: p.x, y: p.y, dir, esc };
  }

  /** A router for the circuit as it is, with every wire in it. */
  private makeRouter(extra: PinRef[] = []): Router {
    const obstacles = this.parts.filter((p) => !isBreadboard(p) && this.views.has(p.id)).map((p) => this.partBounds(p));
    const coords: Point[] = [];
    const addEnd = (ref: PinRef) => {
      const e = this.endpoint(ref);
      if (e) coords.push(e, ...(e.esc ? [e.esc] : []));
    };
    for (const w of this.wires) {
      coords.push(...(this.wirePoints(w) ?? []));
      addEnd(w.from);
      addEnd(w.to);
    }
    extra.forEach(addEnd);
    const router = new Router(obstacles, coords);
    for (const w of this.wires) router.setWire(w.id, this.wirePoints(w));
    return router;
  }

  private findRoute(router: Router, from: PinRef, to: PinRef, self: string | null) {
    const a = this.endpoint(from), b = this.endpoint(to);
    if (!a || !b) return null;
    const friends = this.friendsOf(from, to, self);
    const pts = router.route(a, b, self, friends);
    // Pins that face each other in a straight line are best joined directly
    if (Math.abs(a.x - b.x) < 0.01 || Math.abs(a.y - b.y) < 0.01) {
      const direct = [{ x: a.x, y: a.y }, { x: b.x, y: b.y }];
      if (!pts || router.cost(direct, self, friends) <= router.cost(pts, self, friends)) return direct;
    }
    return pts;
  }

  /** Wires that share a pin with a wire from `from` to `to`: they may run together. */
  private friendsOf(from: PinRef, to: PinRef, self: string | null) {
    const same = (p: PinRef, q: PinRef) => p.part === q.part && p.pin === q.pin;
    return this.wires
      .filter((w) => w.id !== self && [w.from, w.to].some((p) => same(p, from) || same(p, to)))
      .map((w) => w.id);
  }

  private wireCost(router: Router, w: WireData, pts: Point[] | null = this.wirePoints(w)) {
    return pts ? router.cost(pts, w.id, this.friendsOf(w.from, w.to, w.id)) : 0;
  }

  /** Give a wire its best route; false if there is none. */
  private routeWire(router: Router, w: WireData) {
    const pts = this.findRoute(router, w.from, w.to, w.id);
    if (!pts) return false;
    w.points = pts.slice(1, -1).map((p) => [p.x, p.y]);
    router.setWire(w.id, pts);
    return true;
  }

  /** Re-route each of these wires in turn, keeping a new route only when it is better. */
  private improveWires(router: Router, ids: string[], passes = 2) {
    for (let pass = 0; pass < passes; pass++) {
      let better = false;
      for (const id of ids) {
        const w = this.wires.find((w) => w.id === id);
        const cur = w && this.wirePoints(w);
        if (!w || !cur) continue;
        const pts = this.findRoute(router, w.from, w.to, id);
        if (pts && this.wireCost(router, w, pts) < this.wireCost(router, w, cur) - 0.5) {
          w.points = pts.slice(1, -1).map((p) => [p.x, p.y]);
          router.setWire(id, pts);
          better = true;
        }
      }
      if (!better) break;
    }
  }

  /** Wires that cross, overlap or touch the given wire (other than at a shared pin). */
  private wiresTouching(id: string): string[] {
    const w = this.wires.find((w) => w.id === id);
    const pts = w && this.wirePoints(w);
    if (!pts) return [];
    const ends = [pts[0], pts[pts.length - 1]];
    const out: string[] = [];
    for (const o of this.wires) {
      if (o.id === id) continue;
      const q = this.wirePoints(o);
      if (q && polylinesTouch(pts, q, ends)) out.push(o.id);
    }
    return out;
  }

  /** Settings → Re-route all wires. False if the wires could not be improved. */
  rerouteAll(): boolean {
    if (this.running || !this.wires.length) return false;
    const saved = JSON.stringify({ parts: this.parts, wires: this.wires });
    // With Keep parts apart on, parts left on top of others are moved off them first
    const spread = this.apart ? this.spreadParts().length > 0 : false;
    const router = this.makeRouter();
    const total = () => this.wires.reduce((sum, w) => sum + this.wireCost(router, w), 0);
    const before = spread ? Infinity : total();
    const old = new Map(this.wires.map((w) => [w.id, w.points]));
    for (const w of this.wires) router.setWire(w.id, null);
    const dist = (w: WireData) => {
      const a = this.pinPos(w.from), b = this.pinPos(w.to);
      return a && b ? Math.abs(a.x - b.x) + Math.abs(a.y - b.y) : 0;
    };
    for (const w of [...this.wires].sort((a, b) => dist(a) - dist(b))) {
      if (!this.routeWire(router, w)) router.setWire(w.id, this.wirePoints(w));
    }
    this.improveWires(router, this.wires.map((w) => w.id), 3);
    if (total() >= before - 1) {
      for (const w of this.wires) w.points = old.get(w.id)!;
      return false;
    }
    this.undoStack.push(saved);
    this.redoStack.length = 0;
    this.afterChange();
    return true;
  }

  /** The route a wire being drawn would take to the pin under the mouse. */
  private previewRoute(from: PinRef, to: { part: string; pin: WorldPin }): Point[] | null {
    const ref = { part: to.part, pin: to.pin.name };
    const key = `${from.part}:${from.pin}>${ref.part}:${ref.pin}`;
    if (this.routePreview?.key !== key) {
      const same = from.part === ref.part && from.pin === ref.pin;
      this.routePreview = { key, pts: same ? null : this.findRoute(this.makeRouter([from, ref]), from, ref, null) };
    }
    return this.routePreview.pts;
  }

  private cancelWire() {
    this.drawing = null;
    this.renderOverlay();
  }

  private wirePath(points: Point[]) {
    return points.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  }

  private wirePoints(w: WireData): Point[] | null {
    const a = this.pinPos(w.from);
    const b = this.pinPos(w.to);
    if (!a || !b) return null;
    return [a, ...w.points.map(([x, y]) => ({ x, y })), b];
  }

  renderWires() {
    const frag = document.createDocumentFragment();
    for (const w of this.wires) {
      const pts = this.wirePoints(w);
      if (!pts) continue;
      const d = this.wirePath(pts);
      const g = document.createElementNS(SVG_NS, 'g');
      g.classList.add('wire');
      g.dataset.id = w.id;
      const selected = this.selection?.kind === 'wire' && this.selection.id === w.id;
      if (selected) g.classList.add('selected');
      const mk = (cls: string, attrs: Record<string, string>) => {
        const p = document.createElementNS(SVG_NS, 'path');
        p.setAttribute('class', cls);
        p.setAttribute('d', d);
        for (const [k, v] of Object.entries(attrs)) p.setAttribute(k, v);
        g.appendChild(p);
      };
      mk('wire-outline', {});
      mk('wire-core', { stroke: w.color });
      mk('wire-hit', {});
      for (const end of [pts[0], pts[pts.length - 1]]) {
        const c = document.createElementNS(SVG_NS, 'circle');
        c.setAttribute('class', 'wire-end');
        c.setAttribute('cx', String(end.x));
        c.setAttribute('cy', String(end.y));
        c.setAttribute('r', '2.2');
        c.setAttribute('fill', w.color);
        g.appendChild(c);
      }
      if (selected && !this.running) {
        w.points.forEach(([x, y], index) => {
          const h = document.createElementNS(SVG_NS, 'circle');
          h.setAttribute('class', 'wire-handle');
          h.setAttribute('cx', String(x));
          h.setAttribute('cy', String(y));
          h.setAttribute('r', '3.5');
          h.dataset.index = String(index);
          g.appendChild(h);
        });
      }
      frag.appendChild(g);
    }
    this.wireLayer.replaceChildren(frag);
    this.renderOverlay();
  }

  private renderOverlay() {
    const frag = document.createDocumentFragment();
    if (this.drawing) {
      const start = this.pinPos(this.drawing.from);
      if (start) {
        const end = this.hoverPin?.pin;
        const bends = end ? this.alignedToEnd(this.drawing.points, start, end) : this.drawing.points;
        let pts = [start, ...bends.map(([x, y]) => ({ x, y })), end ?? this.constrained(this.mouse, this.shiftHeld)];
        if (this.autoRoute && this.hoverPin) pts = this.previewRoute(this.drawing.from, this.hoverPin) ?? pts;
        const p = document.createElementNS(SVG_NS, 'path');
        p.setAttribute('class', 'wire-draft');
        p.setAttribute('d', this.wirePath(pts));
        frag.appendChild(p);
      }
    }
    if (this.hoverPin && !this.running) {
      const c = document.createElementNS(SVG_NS, 'circle');
      c.setAttribute('class', 'pin-hover');
      c.setAttribute('cx', String(this.hoverPin.pin.x));
      c.setAttribute('cy', String(this.hoverPin.pin.y));
      c.setAttribute('r', '4');
      frag.appendChild(c);
    }
    this.overlay.replaceChildren(frag);
  }

  /** The last fixed point of the wire being drawn: its last bend, or the pin it starts at. */
  private drawAnchor(): Point | null {
    if (!this.drawing) return null;
    const pts = this.drawing.points;
    return pts.length ? { x: pts[pts.length - 1][0], y: pts[pts.length - 1][1] } : this.pinPos(this.drawing.from);
  }

  /**
   * Snap a bend point. Pins are not on the grid, so snapping both coordinates to the
   * grid would leave every segment slightly crooked. Instead a segment that is close to
   * 0°, 45°, 90°, … from a neighbouring point is set to exactly that angle, measured
   * from the neighbour's exact position. Anything else snaps to the grid. Holding Shift
   * always locks the segment from `prev` to the nearest multiple of 45°.
   */
  private constrained(p: Point, shift = false, prev: Point | null = this.drawAnchor(), next: Point | null = null): Point {
    if (shift && prev) return this.snapAngle(p, prev, true) ?? { x: prev.x, y: prev.y };
    if (prev) {
      const diag = this.snapAngle(p, prev, false, true);
      if (diag) return diag;
    }
    let x = Math.round(p.x / GRID) * GRID;
    let y = Math.round(p.y / GRID) * GRID;
    let bestX = Infinity, bestY = Infinity;
    for (const n of [prev, next]) {
      if (!n) continue;
      const dx = Math.abs(p.x - n.x), dy = Math.abs(p.y - n.y);
      // Line up vertically (same x) or horizontally (same y) with this neighbour
      if (dx <= alignTolerance(dy) && dx < bestX) { x = n.x; bestX = dx; }
      if (dy <= alignTolerance(dx) && dy < bestY) { y = n.y; bestY = dy; }
    }
    return { x, y };
  }

  /**
   * Put `p` on the nearest 45° ray from `from`, at a whole number of grid steps along
   * the axis. Unless `force`, only when it is already within ANGLE_SNAP of that ray;
   * `diagonalOnly` skips the axes, which the caller lines up on its own.
   */
  private snapAngle(p: Point, from: Point, force: boolean, diagonalOnly = false): Point | null {
    const dx = p.x - from.x, dy = p.y - from.y;
    const len = Math.hypot(dx, dy);
    if (len < GRID) return null;
    const step = Math.PI / 4;
    const k = Math.round(Math.atan2(dy, dx) / step);
    const off = Math.abs(Math.atan2(dy, dx) - k * step);
    if (!force && off > ANGLE_SNAP) return null;
    const ux = Math.round(Math.cos(k * step)), uy = Math.round(Math.sin(k * step));
    if (diagonalOnly && (ux === 0 || uy === 0)) return null;
    // Distance along x (or y), so diagonals keep equal steps on both axes
    const along = ux !== 0 ? Math.abs(dx) : Math.abs(dy);
    const d = Math.max(1, Math.round(along / GRID)) * GRID;
    return { x: from.x + ux * d, y: from.y + uy * d };
  }

  /**
   * The bends of a wire about to end at `end`: if the last segment is nearly straight,
   * slide the last bend so it lines up exactly with the pin, as long as that keeps the
   * segment before it at its angle (sliding a corner along a horizontal keeps it horizontal).
   */
  private alignedToEnd(points: [number, number][], start: Point, end: Point): [number, number][] {
    if (!points.length) return points;
    const out = points.map(([x, y]) => [x, y] as [number, number]);
    const last = out[out.length - 1];
    const before = out.length > 1 ? { x: out[out.length - 2][0], y: out[out.length - 2][1] } : start;
    const dx = Math.abs(last[0] - end.x), dy = Math.abs(last[1] - end.y);
    if (dx > 1e-6 && dx <= alignTolerance(dy) && before.x !== last[0]) {
      if (before.y === last[1]) last[0] = end.x;
      else if (out.length === 1 || !this.isStraight(before, { x: last[0], y: last[1] })) last[0] = end.x;
    } else if (dy > 1e-6 && dy <= alignTolerance(dx) && before.y !== last[1]) {
      if (before.x === last[0]) last[1] = end.y;
      else if (out.length === 1 || !this.isStraight(before, { x: last[0], y: last[1] })) last[1] = end.y;
    }
    return out;
  }

  /** Whether a segment already runs at an exact multiple of 45°. */
  private isStraight(a: Point, b: Point) {
    const dx = Math.abs(b.x - a.x), dy = Math.abs(b.y - a.y);
    return dx < 1e-6 || dy < 1e-6 || Math.abs(dx - dy) < 1e-6;
  }

  // ---------------------------------------------------------------- viewport

  private applyTransform() {
    this.world.style.transform = `translate(${this.pan.x}px, ${this.pan.y}px) scale(${this.zoom})`;
    this.positionMeters();
    const g = 9.6 * this.zoom * 2;
    this.root.style.backgroundSize = `${g}px ${g}px`;
    this.root.style.backgroundPosition = `${this.pan.x}px ${this.pan.y}px`;
  }

  toWorld(clientX: number, clientY: number): Point {
    const r = this.root.getBoundingClientRect();
    return { x: (clientX - r.left - this.pan.x) / this.zoom, y: (clientY - r.top - this.pan.y) / this.zoom };
  }

  viewCenter(): Point {
    const r = this.root.getBoundingClientRect();
    return this.toWorld(r.left + r.width / 2, r.top + r.height / 2);
  }

  zoomBy(factor: number, clientX?: number, clientY?: number) {
    const r = this.root.getBoundingClientRect();
    const cx = clientX ?? r.left + r.width / 2;
    const cy = clientY ?? r.top + r.height / 2;
    const before = this.toWorld(cx, cy);
    this.zoom = Math.min(4, Math.max(0.2, this.zoom * factor));
    this.pan.x = cx - r.left - before.x * this.zoom;
    this.pan.y = cy - r.top - before.y * this.zoom;
    this.applyTransform();
  }

  fit() {
    if (!this.parts.length) {
      this.zoom = 1;
      this.pan = { x: 40, y: 40 };
      this.applyTransform();
      return;
    }
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of this.parts) {
      if (!this.views.has(p.id)) continue;
      const b = this.partBounds(p);
      x0 = Math.min(x0, b.x);
      y0 = Math.min(y0, b.y);
      x1 = Math.max(x1, b.x + b.w);
      y1 = Math.max(y1, b.y + b.h);
    }
    for (const w of this.wires) for (const [x, y] of w.points) {
      x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
    }
    const r = this.root.getBoundingClientRect();
    const pad = 40;
    this.zoom = Math.min(2, Math.max(0.2, Math.min((r.width - pad * 2) / (x1 - x0), (r.height - pad * 2) / (y1 - y0))));
    this.pan.x = (r.width - (x1 - x0) * this.zoom) / 2 - x0 * this.zoom;
    this.pan.y = (r.height - (y1 - y0) * this.zoom) / 2 - y0 * this.zoom;
    this.applyTransform();
  }

  // ---------------------------------------------------------------- input

  private findPin(p: Point): { part: string; pin: WorldPin } | null {
    const base = Math.max(4.2, 6 / this.zoom);
    let best: { part: string; pin: WorldPin; d: number } | null = null;
    // Prefer pins of parts drawn on top (later in the list)
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const part = this.parts[i];
      // Breadboard holes are dense: use a smaller radius so the board stays draggable
      const radius = part.type.startsWith('breadboard') ? Math.min(3.4, base) : base;
      for (const pin of this.pinsOf(part.id)) {
        const d = Math.hypot(pin.x - p.x, pin.y - p.y);
        if (d <= radius && (!best || d < best.d - 0.5)) best = { part: part.id, pin, d };
      }
    }
    return best;
  }

  private partLabel(id: string) {
    const part = this.getPart(id);
    return part ? `${part.id} (${t(partDef(part.type).label)})` : id;
  }

  /** While simulating: returns a pin's voltage (null if not connected). */
  voltageProbe: ((part: string, pin: string) => Measured | null) | null = null;

  private pinTooltip(partId: string, pin: string) {
    const part = this.getPart(partId)!;
    const label = partDef(part.type).pinLabels?.[pin];
    const text = `${this.partLabel(partId)} · ${pin}${label ? ` — ${t(label)}` : ''}`;
    if (!this.running || !this.voltageProbe) return text;
    const v = this.voltageProbe(partId, pin);
    return `${text}:  ${v === null ? t('not connected') : v.pending ? '…' : v.ac ? acVolts(v.value) : `${(Math.abs(v.value) < 0.005 ? 0 : v.value).toFixed(2)} V`}`;
  }

  /** Refresh the hover tooltip (voltages change while simulating). */
  refreshProbe() {
    this.refreshMeters();
    if (this.hoverPin && this.running) this.tooltip.textContent = this.pinTooltip(this.hoverPin.part, this.hoverPin.pin.name);
  }

  private setHover(hit: { part: string; pin: WorldPin } | null, clientX: number, clientY: number) {
    const same = hit?.part === this.hoverPin?.part && hit?.pin.name === this.hoverPin?.pin.name;
    this.hoverPin = hit;
    if (hit) {
      this.tooltip.textContent = this.pinTooltip(hit.part, hit.pin.name);
      const r = this.root.getBoundingClientRect();
      this.tooltip.style.transform = `translate(${clientX - r.left + 14}px, ${clientY - r.top + 14}px)`;
      this.tooltip.style.display = 'block';
    } else {
      this.tooltip.style.display = 'none';
    }
    if (!same) {
      this.highlightedBoard?.highlight(null);
      this.highlightedBoard = null;
      if (hit && !this.running && this.getPart(hit.part)!.type.startsWith('breadboard')) {
        this.highlightedBoard = this.views.get(hit.part)!.el as BreadboardElement;
        this.highlightedBoard.highlight(hit.pin.name);
      }
    }
  }

  private bindEvents() {
    const root = this.root;
    root.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      if (this.drawing) this.cancelWire();
    });

    root.addEventListener('click', (e) => {
      const press = this.runningPress;
      this.runningPress = null;
      if (!this.running || !press) return;
      const partEl = (e.target as Element).closest('.part') as HTMLElement | null;
      // A drag (turning a knob, sliding a slider) doesn't select the part
      if (partEl?.dataset.id === press.id && Math.hypot(e.clientX - press.x, e.clientY - press.y) < 5) {
        this.select({ kind: 'part', id: press.id });
      }
    });

    root.addEventListener('pointerdown', (e) => {
      if (e.button === 2) return;
      const target = e.target as Element;
      const world = this.toWorld(e.clientX, e.clientY);
      this.mouse = world;
      const partEl = target.closest('.part') as HTMLElement | null;
      const wireEl = target.closest('.wire') as SVGGElement | null;

      if (e.button === 1) {
        this.startPan(e);
        return;
      }

      if (this.running) {
        // Let the part's own element handle the pointer (buttons, keys, knobs...).
        // Elsewhere on the part, it is selected on the click, once released: the
        // inspector it opens can cover the part, and the part must see the release.
        // A press on one of its controls (a key, a button, a knob) doesn't select it at all.
        this.runningPress = partEl && !onControl(e, partEl) ? { id: partEl.dataset.id!, x: e.clientX, y: e.clientY } : null;
        if (!partEl && !wireEl) this.startPan(e);
        return;
      }

      // Bend-point handles of the selected wire
      if (target.classList.contains('wire-handle') && wireEl) {
        this.checkpoint();
        this.drag = { kind: 'wire-point', wire: wireEl.dataset.id!, index: Number((target as SVGElement).dataset.index), moved: false };
        root.setPointerCapture(e.pointerId);
        return;
      }

      const pin = this.findPin(world);
      if (pin) {
        e.preventDefault();
        if (this.drawing) this.finishWire({ part: pin.part, pin: pin.pin.name });
        else {
          this.drawing = { from: { part: pin.part, pin: pin.pin.name }, points: [] };
          this.routePreview = null;
          this.select(null);
          this.renderOverlay();
        }
        return;
      }

      if (this.drawing && this.autoRoute) return; // the route is worked out when the wire is finished
      if (this.drawing) {
        const p = this.constrained(world, e.shiftKey);
        this.drawing.points.push([p.x, p.y]);
        this.renderOverlay();
        return;
      }

      if (wireEl) {
        this.select({ kind: 'wire', id: wireEl.dataset.id! });
        return;
      }

      if (partEl) {
        const id = partEl.dataset.id!;
        const part = this.getPart(id)!;
        this.select({ kind: 'part', id });
        // Bring to front (within its layer, so breadboards never cover parts)
        this.parts = [...this.parts.filter((p) => p !== part), part];
        this.restack();
        // Joined breadboards move together; Shift or Alt pulls one breadboard off on its own
        const group = isBreadboard(part) && !e.shiftKey && !e.altKey ? this.joinedBoards(id) : [id];
        const ids = [
          ...new Set(group.flatMap((g) => [g, ...(partDef(this.getPart(g)!.type).container ? this.attachedTo(g) : [])])),
        ];
        const orig = new Map(ids.map((pid) => {
          const p = this.getPart(pid)!;
          return [pid, { x: p.x, y: p.y }];
        }));
        const idSet = new Set(ids);
        const wirePoints = new Map(
          this.wires
            .filter((w) => idSet.has(w.from.part) && idSet.has(w.to.part) && w.points.length)
            .map((w) => [w.id, w.points.map(([x, y]) => [x, y] as [number, number])]),
        );
        this.checkpoint();
        this.drag = { kind: 'parts', start: world, orig, wirePoints, moved: false, primary: id };
        root.setPointerCapture(e.pointerId);
        return;
      }

      this.select(null);
      this.startPan(e);
    });

    root.addEventListener('pointermove', (e) => {
      const world = this.toWorld(e.clientX, e.clientY);
      this.mouse = world;
      this.shiftHeld = e.shiftKey;
      const d = this.drag;
      if (d?.kind === 'pan') {
        this.pan.x = d.px + e.clientX - d.sx;
        this.pan.y = d.py + e.clientY - d.sy;
        this.applyTransform();
        return;
      }
      if (d?.kind === 'parts') {
        const dx = world.x - d.start.x;
        const dy = world.y - d.start.y;
        if (!d.moved && Math.hypot(dx, dy) < 2) return;
        d.moved = true;
        for (const [id, o] of d.orig) {
          const p = this.getPart(id)!;
          // Round the move, not the position, so parts keep their exact spacing
          p.x = o.x + Math.round(dx);
          p.y = o.y + Math.round(dy);
          this.updateView(p);
        }
        for (const [wid, pts] of d.wirePoints) {
          const w = this.wires.find((w) => w.id === wid);
          if (w) w.points = pts.map(([x, y]) => [x + Math.round(dx), y + Math.round(dy)]);
        }
        this.renderWires();
        return;
      }
      if (d?.kind === 'wire-point') {
        const w = this.wires.find((w) => w.id === d.wire);
        const pts = w && this.wirePoints(w);
        if (w && pts) {
          // pts starts with the wire's first pin, so the dragged bend's neighbours are i and i + 2
          const p = this.constrained(world, e.shiftKey, pts[d.index], pts[d.index + 2]);
          w.points[d.index] = [p.x, p.y];
          d.moved = true;
          this.renderWires();
        }
        return;
      }
      this.setHover(this.findPin(world), e.clientX, e.clientY);
      if (this.drawing) this.renderOverlay();
      else this.renderOverlay();
    });

    const endDrag = (e: PointerEvent) => {
      const d = this.drag;
      this.drag = null;
      if (root.hasPointerCapture(e.pointerId)) root.releasePointerCapture(e.pointerId);
      if (d?.kind === 'parts') {
        if (!d.moved) {
          this.undoStack.pop();
          return;
        }
        const primary = this.getPart(d.primary)!;
        const before = { x: primary.x, y: primary.y };
        this.snapPart(primary, new Set([...d.orig.keys()].filter((id) => isBreadboard(this.getPart(id)!))));
        const sdx = primary.x - before.x;
        const sdy = primary.y - before.y;
        if (sdx || sdy) {
          // Container moves carry their attached parts; keep them aligned
          for (const id of d.orig.keys()) {
            if (id === primary.id) continue;
            const p = this.getPart(id)!;
            p.x += sdx;
            p.y += sdy;
          }
        }
        // A single part dropped into a breadboard stays where it was put
        if (this.apart && !(d.orig.size === 1 && this.isPlugged(primary))) this.keepClear([...d.orig.keys()]);
        for (const id of d.orig.keys()) this.updateView(this.getPart(id)!);
        if (this.autoRoute) {
          const moved = new Set(d.orig.keys());
          // The moved parts' own wires, and any wire they now sit on
          const boxes = [...moved].map((id) => this.getPart(id)!).filter((p) => !isBreadboard(p)).map((p) => this.partBounds(p));
          const ids = this.wires
            .filter((w) => {
              if (moved.has(w.from.part) !== moved.has(w.to.part)) return true;
              if (moved.has(w.from.part)) return false; // carried along with the parts
              const pts = this.wirePoints(w);
              return !!pts && boxes.some((b) => polylineHitsRect(pts, b));
            })
            .map((w) => w.id);
          if (ids.length) {
            const router = this.makeRouter();
            for (const id of ids) this.routeWire(router, this.wires.find((w) => w.id === id)!);
            this.improveWires(router, [...new Set([...ids, ...ids.flatMap((id) => this.wiresTouching(id))])]);
          }
        }
        this.afterChange();
        // A breadboard may have snapped on or come off: refresh the inspector (Un-snap button)
        if (isBreadboard(primary)) this.events.select(this.selection);
      } else if (d?.kind === 'wire-point') {
        if (d.moved) this.afterChange();
        else this.undoStack.pop();
      }
    };
    root.addEventListener('pointerup', endDrag);
    root.addEventListener('pointercancel', endDrag);
    root.addEventListener('pointerleave', () => this.setHover(null, 0, 0));

    root.addEventListener('dblclick', (e) => {
      if (this.running) return;
      const target = e.target as Element;
      const wireEl = target.closest('.wire') as SVGGElement | null;
      if (!wireEl) return;
      const w = this.wires.find((w) => w.id === wireEl.dataset.id);
      if (!w) return;
      if (target.classList.contains('wire-handle')) {
        this.checkpoint();
        w.points.splice(Number((target as SVGElement).dataset.index), 1);
        this.afterChange();
        return;
      }
      // Insert a bend point on the closest segment
      const pts = this.wirePoints(w);
      if (!pts) return;
      const m = this.toWorld(e.clientX, e.clientY);
      let bestIndex = 0;
      let bestDist = Infinity;
      for (let i = 0; i < pts.length - 1; i++) {
        const d = distToSegment(m, pts[i], pts[i + 1]);
        if (d < bestDist) {
          bestDist = d;
          bestIndex = i;
        }
      }
      this.checkpoint();
      const p = this.constrained(m, false, pts[bestIndex], pts[bestIndex + 1]);
      w.points.splice(bestIndex, 0, [p.x, p.y]);
      this.select({ kind: 'wire', id: w.id });
      this.afterChange();
    });

    root.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        if (e.ctrlKey || Math.abs(e.deltaY) > 0) this.zoomBy(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), e.clientX, e.clientY);
      },
      { passive: false },
    );

    // Drag & drop from the component palette
    root.addEventListener('dragover', (e) => {
      if (e.dataTransfer?.types.includes('application/x-part')) {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
      }
    });
    root.addEventListener('drop', (e) => {
      const type = e.dataTransfer?.getData('application/x-part');
      if (!type || !PARTS.some((p) => p.type === type)) return;
      e.preventDefault();
      this.addPart(type, this.toWorld(e.clientX, e.clientY));
    });

    // Turning a knob changes a potentiometer's resistance readout, even while stopped
    root.addEventListener('input', () => this.refreshMeters(true));

    // Redraw the wire preview when Shift's angle lock turns on or off
    const trackShift = (e: KeyboardEvent) => {
      if (e.key !== 'Shift' || this.shiftHeld === e.shiftKey) return;
      this.shiftHeld = e.shiftKey;
      if (this.drawing) this.renderOverlay();
    };
    window.addEventListener('keyup', trackShift);
    window.addEventListener('keydown', (e) => {
      trackShift(e);
      const t = e.target as HTMLElement;
      if (t.closest('input, textarea, select, .cm-editor, [contenteditable]')) return;
      const mod = e.ctrlKey || e.metaKey;
      if (e.key === 'Escape') {
        this.cancelWire();
        this.select(null);
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && this.selection) {
        e.preventDefault();
        this.deleteSelection();
      } else if (e.key.toLowerCase() === 'r' && !mod) {
        this.rotateSelection();
      } else if (e.key.toLowerCase() === 'm' && !mod && this.selection?.kind === 'part') {
        const part = this.getPart(this.selection.id);
        if (part) {
          this.setMeter(part.id, !part.meter);
          this.events.select(this.selection); // refresh the inspector's toggle
        }
      } else if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) this.redo();
        else this.undo();
      } else if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        this.redo();
      } else if (mod && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        this.duplicateSelection();
      }
    });
  }

  private startPan(e: PointerEvent) {
    this.drag = { kind: 'pan', sx: e.clientX, sy: e.clientY, px: this.pan.x, py: this.pan.y };
    this.root.setPointerCapture(e.pointerId);
  }
}

function distToSegment(p: Point, a: Point, b: Point) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = dx * dx + dy * dy;
  const t = len ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len)) : 0;
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

export { PLUG_DISTANCE };

/** Whether two polylines cross, overlap or touch anywhere but at the points in `except`. */
function polylinesTouch(a: Point[], b: Point[], except: Point[]) {
  const near = (p: Point) => except.some((e) => Math.abs(e.x - p.x) < 0.5 && Math.abs(e.y - p.y) < 0.5);
  for (let i = 0; i + 1 < a.length; i++) {
    for (let j = 0; j + 1 < b.length; j++) {
      const p = segmentsMeet(a[i], a[i + 1], b[j], b[j + 1]);
      if (p && !near(p)) return true;
    }
  }
  return false;
}

/** A point where segments p1-p2 and q1-q2 meet (any point of an overlap), or null. */
function segmentsMeet(p1: Point, p2: Point, q1: Point, q2: Point): Point | null {
  const rx = p2.x - p1.x, ry = p2.y - p1.y, sx = q2.x - q1.x, sy = q2.y - q1.y;
  const den = rx * sy - ry * sx;
  const qpx = q1.x - p1.x, qpy = q1.y - p1.y;
  if (Math.abs(den) < 1e-9) {
    // Parallel: they meet only if collinear and overlapping
    if (Math.abs(qpx * ry - qpy * rx) > 1e-6) return null;
    const len2 = rx * rx + ry * ry;
    if (!len2) return null;
    const t0 = (qpx * rx + qpy * ry) / len2, t1 = t0 + (sx * rx + sy * ry) / len2;
    const lo = Math.max(0, Math.min(t0, t1)), hi = Math.min(1, Math.max(t0, t1));
    if (lo > hi + 1e-9) return null;
    const t = (lo + hi) / 2;
    return { x: p1.x + rx * t, y: p1.y + ry * t };
  }
  const t = (qpx * sy - qpy * sx) / den, u = (qpx * ry - qpy * rx) / den;
  if (t < -1e-9 || t > 1 + 1e-9 || u < -1e-9 || u > 1 + 1e-9) return null;
  return { x: p1.x + rx * t, y: p1.y + ry * t };
}

/** Whether a polyline runs through the inside of a rectangle. */
function polylineHitsRect(pts: Point[], r: { x: number; y: number; w: number; h: number }) {
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], b = pts[i + 1];
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 2));
    for (let k = 0; k <= n; k++) {
      const x = a.x + ((b.x - a.x) * k) / n, y = a.y + ((b.y - a.y) * k) / n;
      if (x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h) return true;
    }
  }
  return false;
}

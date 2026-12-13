import { t } from '../i18n';
import { partDef, type PropDef } from '../circuit/parts';
import { WIRE_COLORS, type CircuitEditor, type Selection } from '../circuit/editor';

export interface InspectorHooks {
  /** A property changed (live props may change while the simulation runs). */
  propChanged(partId: string, prop: PropDef): void;
  action(partId: string, key: string): void;
  isRunning(): boolean;
  /** Show a short notice to the user. */
  notify(text: string): void;
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

function formatOhms(v: number) {
  if (v >= 1e6) return `${+(v / 1e6).toFixed(2)} MΩ`;
  if (v >= 1e3) return `${+(v / 1e3).toFixed(2)} kΩ`;
  return `${v} Ω`;
}

export class Inspector {
  constructor(
    private root: HTMLElement,
    private editor: CircuitEditor,
    private hooks: InspectorHooks,
  ) {}

  render(sel: Selection) {
    const root = this.root;
    root.replaceChildren();
    root.hidden = !sel;
    if (!sel) return;
    const running = this.hooks.isRunning();

    if (sel.kind === 'wire') {
      const wire = this.editor.wires.find((w) => w.id === sel.id);
      if (!wire) return;
      root.innerHTML = `
        <header><strong>${t('Wire')}</strong><span class="muted">${esc(wire.from.part)}:${esc(wire.from.pin)} → ${esc(wire.to.part)}:${esc(wire.to.pin)}</span></header>
        <div class="row"><label>${t('Color')}</label><div class="swatches"></div></div>
        <p class="hint">${t('Double-click a wire to add a bend point. Drag points to move them; double-click a point to remove it.')}</p>
        <div class="actions"><button data-act="delete" class="danger" ${running ? 'disabled' : ''}>${t('Delete')}</button></div>`;
      const sw = root.querySelector('.swatches')!;
      for (const c of WIRE_COLORS) {
        const b = document.createElement('button');
        b.className = 'swatch' + (c === wire.color ? ' active' : '');
        b.style.background = c;
        b.title = c;
        b.disabled = running;
        b.onclick = () => {
          this.editor.setWireColor(wire.id, c);
          this.render(sel);
        };
        sw.appendChild(b);
      }
      root.querySelector<HTMLButtonElement>('[data-act=delete]')!.onclick = () => this.editor.deleteSelection();
      return;
    }

    const part = this.editor.getPart(sel.id);
    if (!part) return;
    const def = partDef(part.type);
    root.innerHTML = `
      <header><strong>${esc(t(def.label))}</strong><span class="muted">${esc(part.id)}</span></header>
      <p class="hint">${esc(t(def.description))}</p>
      <div class="props"></div>
      <div class="actions">
        <button data-act="rotate" ${running ? 'disabled' : ''} title="${t('Rotate (R)')}">⟳ ${t('Rotate')}</button>
        ${this.editor.hasMeter(part.id) ? `<button data-act="meter" class="${part.meter ? 'active' : ''}" aria-pressed="${!!part.meter}" title="${t('Show a small window next to the part with its live voltage, current or resistance (M)')}">📟 ${t('Meter')}</button>` : ''}
        <button data-act="duplicate" ${running || def.board ? 'disabled' : ''} title="${def.board ? t('Only one Arduino or ATtiny per circuit') : t('Duplicate (Ctrl+D)')}">⧉ ${t('Duplicate')}</button>
        ${part.type.startsWith('breadboard') ? `<button data-act="unsnap" ${running || !this.editor.isSnapped(part.id) ? 'disabled' : ''} title="${this.editor.isSnapped(part.id) ? t('Separate this breadboard from the breadboards it is snapped to, keeping its parts and wires') : t('Not snapped to another breadboard')}">⇹ ${t('Un-snap')}</button>` : ''}
        <button data-act="delete" class="danger" ${running ? 'disabled' : ''} title="${t('Delete (Del)')}">${t('Delete')}</button>
      </div>`;
    const props = root.querySelector('.props')!;
    for (const prop of def.props ?? []) {
      const row = document.createElement('div');
      row.className = 'row';
      const disabled = running && !prop.live;
      const value = part.props[prop.key] ?? def.defaults[prop.key];
      const label = document.createElement('label');
      label.textContent = t(prop.label);
      row.appendChild(label);
      const commit = (v: any, record = true) => {
        this.editor.updateProps(part.id, { [prop.key]: v }, record && !running);
        this.hooks.propChanged(part.id, prop);
      };
      if (prop.type === 'select') {
        const s = document.createElement('select');
        for (const o of prop.options ?? []) {
          const [v, l] = Array.isArray(o) ? o : [o, o];
          const opt = new Option(t(l), v, false, String(value) === v);
          s.add(opt);
        }
        s.disabled = disabled;
        s.onchange = () => commit(s.value);
        row.appendChild(s);
      } else if (prop.type === 'number') {
        const wrap = document.createElement('div');
        wrap.className = 'num';
        const input = document.createElement('input');
        input.type = 'number';
        input.value = String(value);
        if (prop.min !== undefined) input.min = String(prop.min);
        if (prop.max !== undefined) input.max = String(prop.max);
        if (prop.step !== undefined) input.step = String(prop.step);
        input.disabled = disabled;
        input.onchange = () => {
          const n = Number(input.value);
          if (Number.isFinite(n) && n > 0) commit(n);
        };
        wrap.appendChild(input);
        if (prop.unit) wrap.append(Object.assign(document.createElement('span'), { textContent: prop.unit }));
        row.appendChild(wrap);
        if (prop.presets) {
          const presets = document.createElement('div');
          presets.className = 'presets';
          for (const p of prop.presets) {
            const b = document.createElement('button');
            b.textContent = prop.unit === 'Ω' ? formatOhms(p) : String(p);
            b.disabled = disabled;
            b.className = p === Number(value) ? 'active' : '';
            b.onclick = () => {
              commit(p);
              this.render(sel);
            };
            presets.appendChild(b);
          }
          row.appendChild(presets);
        }
      } else if (prop.type === 'range') {
        const wrap = document.createElement('div');
        wrap.className = 'range';
        const input = document.createElement('input');
        input.type = 'range';
        input.min = String(prop.min ?? 0);
        input.max = String(prop.max ?? 100);
        input.step = String(prop.step ?? 1);
        input.value = String(value);
        input.disabled = disabled;
        const out = document.createElement('span');
        out.textContent = `${value} ${prop.unit ?? ''}`;
        input.oninput = () => {
          out.textContent = `${input.value} ${prop.unit ?? ''}`;
          commit(Number(input.value), false);
        };
        wrap.append(input, out);
        row.appendChild(wrap);
      } else if (prop.type === 'boolean') {
        const input = document.createElement('input');
        input.type = 'checkbox';
        input.checked = !!value;
        input.disabled = disabled;
        input.onchange = () => commit(input.checked);
        row.appendChild(input);
      } else if (prop.type === 'action') {
        label.textContent = '';
        const b = document.createElement('button');
        b.textContent = t(prop.label);
        b.className = 'primary';
        b.disabled = !running;
        b.title = running ? '' : t('Start the simulation first');
        b.onclick = () => this.hooks.action(part.id, prop.key);
        row.appendChild(b);
      }
      props.appendChild(row);
    }
    root.querySelector<HTMLButtonElement>('[data-act=rotate]')!.onclick = () => this.editor.rotateSelection();
    const meterBtn = root.querySelector<HTMLButtonElement>('[data-act=meter]');
    if (meterBtn)
      meterBtn.onclick = () => {
        this.editor.setMeter(part.id, !part.meter);
        this.render(sel);
      };
    root.querySelector<HTMLButtonElement>('[data-act=duplicate]')!.onclick = () => this.editor.duplicateSelection();
    root.querySelector<HTMLButtonElement>('[data-act=delete]')!.onclick = () => this.editor.deleteSelection();
    const unsnap = root.querySelector<HTMLButtonElement>('[data-act=unsnap]');
    if (unsnap) {
      unsnap.onclick = () => {
        const left = this.editor.unsnapBreadboard(part.id);
        if (left === null) return;
        this.hooks.notify(
          left.length
            ? t(
                left.length === 1
                  ? 'Breadboard separated. {parts} was plugged into both breadboards and stayed with the other one.'
                  : 'Breadboard separated. {parts} were plugged into both breadboards and stayed with the other one.',
                { parts: left.join(', ') },
              )
            : t('Breadboard separated; its parts and wires came along.'),
        );
        this.render(sel);
      };
    }
  }
}

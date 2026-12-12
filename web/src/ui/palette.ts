import { createPartElement, PARTS, type PartDef } from '../circuit/parts';

const PREVIEW_W = 84;
const PREVIEW_H = 52;
const CATEGORIES: PartDef['category'][] = ['Boards', 'Basic', 'Power', 'Input', 'Output', 'Sensors', 'Displays', 'Motors', 'Semiconductors', 'ICs', 'Relays'];

/** Component palette: drag a tile onto the canvas (or click it) to add a part. */
export function buildPalette(root: HTMLElement, onAdd: (type: string) => void): { setBoardPresent(present: boolean): void } {
  const search = document.createElement('input');
  search.type = 'search';
  search.placeholder = 'Search components…';
  search.className = 'palette-search';
  const list = document.createElement('div');
  list.className = 'palette-list';
  root.append(search, list);

  const tiles: { def: PartDef; tile: HTMLElement }[] = [];
  const sections = new Map<string, HTMLElement>();
  for (const cat of CATEGORIES) {
    const section = document.createElement('section');
    section.innerHTML = `<h3>${cat}</h3><div class="tiles"></div>`;
    sections.set(cat, section);
    list.appendChild(section);
  }

  for (const def of PARTS) {
    const tile = document.createElement('div');
    tile.className = 'tile';
    tile.draggable = true;
    tile.title = def.description;
    const preview = document.createElement('div');
    preview.className = 'preview';
    const inner = document.createElement('div');
    inner.className = 'preview-inner';
    const el = createPartElement(def.type, {});
    el.style.display = 'block';
    inner.appendChild(el);
    preview.appendChild(inner);
    fitPreview(el, inner);
    const label = document.createElement('span');
    label.textContent = def.label;
    tile.append(preview, label);
    tile.addEventListener('dragstart', (e) => {
      e.dataTransfer!.setData('application/x-part', def.type);
      e.dataTransfer!.effectAllowed = 'copy';
    });
    tile.addEventListener('click', () => onAdd(def.type));
    sections.get(def.category)!.querySelector('.tiles')!.appendChild(tile);
    tiles.push({ def, tile });
  }

  async function fitPreview(el: HTMLElement, inner: HTMLElement) {
    await (el as any).updateComplete;
    requestAnimationFrame(() => {
      const w = el.offsetWidth || 1;
      const h = el.offsetHeight || 1;
      const s = Math.min(PREVIEW_W / w, PREVIEW_H / h, 1.3);
      inner.style.transform = `translate(${(PREVIEW_W - w * s) / 2}px, ${(PREVIEW_H - h * s) / 2}px) scale(${s})`;
    });
  }

  search.addEventListener('input', () => {
    const q = search.value.trim().toLowerCase();
    for (const { def, tile } of tiles) {
      const match = !q || def.label.toLowerCase().includes(q) || def.description.toLowerCase().includes(q);
      tile.style.display = match ? '' : 'none';
    }
    for (const section of sections.values()) {
      const any = [...section.querySelectorAll<HTMLElement>('.tile')].some((t) => t.style.display !== 'none');
      section.style.display = any ? '' : 'none';
    }
  });

  return {
    /** While the circuit has an Arduino, board tiles are greyed out and can't be dragged. */
    setBoardPresent(present: boolean) {
      for (const { def, tile } of tiles) {
        if (!def.board) continue;
        tile.classList.toggle('blocked', present);
        tile.draggable = !present;
        tile.title = present ? 'Only one Arduino per circuit. Delete the current board to use this one.' : def.description;
      }
    },
  };
}

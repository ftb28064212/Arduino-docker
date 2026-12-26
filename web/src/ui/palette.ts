import { t } from '../i18n';
import { createPartElement, PARTS, type PartDef } from '../circuit/parts';

const PREVIEW_W = 84;
const PREVIEW_H = 52;
const CATEGORIES: PartDef['category'][] = ['Boards', 'Breadboards', 'Passive', 'Power', 'Mains (AC)', 'Tools', 'Input', 'Output', 'Sensors', 'Displays', 'Motors', 'Semiconductors', 'ICs', 'Relays'];
/** Sections open the first time the app is used; afterwards the user's choice is remembered. */
const OPEN_BY_DEFAULT = ['Boards', 'Breadboards', 'Passive'];
const STORAGE_KEY = 'palette-open-sections';

function loadOpenSections(): Set<string> {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    if (Array.isArray(saved)) {
      const open = new Set<string>(saved);
      // 'Basic' was split into 'Breadboards' and 'Passive': keep an open section open
      if (open.delete('Basic')) open.add('Breadboards').add('Passive');
      return open;
    }
  } catch {
    // ignore unreadable settings
  }
  return new Set(OPEN_BY_DEFAULT);
}

/** Component palette: drag a tile onto the canvas (or click it) to add a part. */
export function buildPalette(root: HTMLElement, onAdd: (type: string) => void): { setBoardPresent(present: boolean): void } {
  const search = document.createElement('input');
  search.type = 'search';
  search.placeholder = t('Search components…');
  search.className = 'palette-search';
  const list = document.createElement('div');
  list.className = 'palette-list';
  root.append(search, list);

  const tiles: { def: PartDef; tile: HTMLElement }[] = [];
  const sections = new Map<string, HTMLElement>();
  const open = loadOpenSections();
  const saveOpen = () => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify([...open]));
    } catch {
      // storage full or disabled: the choice just isn't remembered
    }
  };
  const setOpen = (cat: string, isOpen: boolean) => {
    const section = sections.get(cat)!;
    section.classList.toggle('collapsed', !isOpen);
    section.querySelector('h3')!.setAttribute('aria-expanded', String(isOpen));
  };

  // Expand / collapse all
  const bar = document.createElement('div');
  bar.className = 'palette-bar';
  bar.innerHTML = `<button type="button" data-all="open">${t('Expand all')}</button><button type="button" data-all="close">${t('Collapse all')}</button>`;
  bar.addEventListener('click', (e) => {
    const which = (e.target as HTMLElement).closest('button')?.dataset.all;
    if (!which) return;
    for (const cat of CATEGORIES) {
      if (which === 'open') open.add(cat);
      else open.delete(cat);
      setOpen(cat, which === 'open');
    }
    saveOpen();
  });
  list.appendChild(bar);

  for (const cat of CATEGORIES) {
    const section = document.createElement('section');
    section.dataset.category = cat;
    section.innerHTML = `<h3 role="button" tabindex="0"><span class="chevron">▸</span><span class="name"></span><span class="count"></span></h3><div class="tiles"></div>`;
    const name = section.querySelector<HTMLElement>('.name')!;
    name.textContent = t(cat);
    name.classList.toggle('keep-case', /^[A-Z]{2,}s$/.test(name.textContent));
    const header = section.querySelector('h3')!;
    const toggle = () => {
      if (search.value.trim()) return; // while searching every matching section is shown
      const isOpen = !open.has(cat);
      if (isOpen) open.add(cat);
      else open.delete(cat);
      setOpen(cat, isOpen);
      saveOpen();
    };
    header.addEventListener('click', toggle);
    header.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        toggle();
      }
    });
    sections.set(cat, section);
    list.appendChild(section);
  }

  for (const def of PARTS) {
    const tile = document.createElement('div');
    tile.className = 'tile';
    tile.dataset.type = def.type;
    tile.draggable = true;
    tile.title = t(def.description);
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
    label.textContent = t(def.label);
    tile.append(preview, label);
    tile.addEventListener('dragstart', (e) => {
      e.dataTransfer!.setData('application/x-part', def.type);
      e.dataTransfer!.effectAllowed = 'copy';
    });
    tile.addEventListener('click', () => onAdd(def.type));
    sections.get(def.category)!.querySelector('.tiles')!.appendChild(tile);
    tiles.push({ def, tile });
  }
  for (const [cat, section] of sections) {
    section.querySelector('.count')!.textContent = String(section.querySelectorAll('.tile').length);
    setOpen(cat, open.has(cat));
  }

  // Tiles in collapsed sections have no size yet: fit each preview whenever its part gets one
  const fitObserver = new ResizeObserver((entries) => {
    for (const entry of entries) fit(entry.target as HTMLElement);
  });
  function fit(el: HTMLElement) {
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    if (!w || !h) return;
    const s = Math.min(PREVIEW_W / w, PREVIEW_H / h, 1.3);
    (el.parentElement as HTMLElement).style.transform = `translate(${(PREVIEW_W - w * s) / 2}px, ${(PREVIEW_H - h * s) / 2}px) scale(${s})`;
  }
  async function fitPreview(el: HTMLElement, _inner: HTMLElement) {
    await (el as any).updateComplete;
    fitObserver.observe(el);
    requestAnimationFrame(() => fit(el));
  }

  search.addEventListener('input', () => {
    const q = search.value.trim().toLowerCase();
    for (const { def, tile } of tiles) {
      // Match the English names too, which are what tutorials and datasheets use
      const match = !q || [def.label, def.description, t(def.label), t(def.description)].some((s) => s.toLowerCase().includes(q));
      tile.style.display = match ? '' : 'none';
    }
    for (const [cat, section] of sections) {
      const any = [...section.querySelectorAll<HTMLElement>('.tile')].some((t) => t.style.display !== 'none');
      section.style.display = any ? '' : 'none';
      // Show the matches even in collapsed sections; restore the user's layout when the search is cleared
      setOpen(cat, q ? true : open.has(cat));
    }
    bar.style.display = q ? 'none' : '';
    list.classList.toggle('searching', !!q);
  });

  return {
    /** While the circuit has an Arduino, board tiles are greyed out and can't be dragged. */
    setBoardPresent(present: boolean) {
      for (const { def, tile } of tiles) {
        if (!def.board) continue;
        tile.classList.toggle('blocked', present);
        tile.draggable = !present;
        tile.title = present ? t('Only one Arduino or ATtiny per circuit. Delete the current one to use this one.') : t(def.description);
      }
    },
  };
}

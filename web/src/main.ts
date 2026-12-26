import './styles.css';
import { CircuitEditor } from './circuit/editor';
import { partDef } from './circuit/parts';
import { CodeEditor } from './ui/code-editor';
import { buildPalette } from './ui/palette';
import { watchForUpdates } from './ui/update-check';
import { Inspector } from './ui/inspector';
import { meterContent } from './ui/meter';
import { SerialMonitor } from './ui/serial';
import { PinMonitor } from './ui/pin-monitor';
import { ReferenceWindow } from './ui/reference';
import { Simulation } from './sim/simulation';
import { api } from './api';
import { EMPTY_SKETCH, EXAMPLE_GROUPS, EXAMPLES, type Example } from './examples';
import type { ProjectData } from './types';
import { lang, LANGUAGES, missing as missingText, setLanguage, t, translateDom } from './i18n';

const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector(sel) as T;
const STORAGE_KEY = 'arduino-sim-lab:project';

// ------------------------------------------------------------------ state

translateDom();

let projectName = t('My circuit');
let sim: Simulation | null = null;
let lastBuild: { code: string; fqbn: string; hex: string } | null = null;
let starting = false;

const output = $('#output');
function log(text: string, cls = '') {
  const line = document.createElement('div');
  if (cls) line.className = cls;
  line.textContent = text;
  output.appendChild(line);
  output.scrollTop = output.scrollHeight;
}
function showTab(name: string) {
  document.querySelectorAll<HTMLElement>('.console .tab').forEach((t) => t.classList.toggle('active', t.dataset.tab === name));
  document.querySelectorAll<HTMLElement>('.console .tab-body').forEach((b) => (b.hidden = b.dataset.tab !== name));
}
document.querySelectorAll<HTMLElement>('.console .tab').forEach((t) => (t.onclick = () => showTab(t.dataset.tab!)));

// ------------------------------------------------------------------ editors

let palette: ReturnType<typeof buildPalette> | undefined;
/** Grey out the board tiles while the circuit already has an Arduino. */
const refreshPalette = () => palette?.setBoardPresent(!!editor.boardPart());

const editor = new CircuitEditor($('#canvas'), {
  change: () => {
    scheduleAutosave();
    updateBoardLabel();
    refreshPalette();
  },
  select: (sel) => {
    inspector.render(sel);
    refreshPalette(); // also fires when a project or example is loaded
  },
  notice: (text) => flash(text),
});

const inspector = new Inspector($('#inspector'), editor, {
  propChanged: (_id, prop) => {
    if (prop.live) sim?.markDirty();
  },
  action: (id, key) => sim?.action(id, key),
  isRunning: () => !!sim,
  notify: (text) => flash(text),
});

// ------------------------------------------------------------------ theme

const THEME_KEY = 'arduino-sim-lab:theme';
const isDark = () => document.documentElement.dataset.theme === 'dark';
function setTheme(dark: boolean, remember = true) {
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  // Until the user picks one, keep following the system setting
  if (remember) localStorage.setItem(THEME_KEY, dark ? 'dark' : 'light');
  $<HTMLInputElement>('#set-dark').checked = dark;
  code.setDark(dark);
}
$<HTMLInputElement>('#set-dark').onchange = (e) => setTheme((e.target as HTMLInputElement).checked);

const code = new CodeEditor($('#code-editor'), EMPTY_SKETCH, () => {
  scheduleAutosave();
}, isDark());
setTheme(isDark(), false); // the page script in index.html already picked the theme

const serial = new SerialMonitor($('#serial'), (text) => {
  if (!sim) return false;
  sim.serialWrite(text);
  return true;
});

palette = buildPalette($('#palette'), (type) => editor.addPart(type, editor.viewCenter()));
refreshPalette();

// ------------------------------------------------------------------ project

function currentProject(): ProjectData {
  const { parts, wires } = editor.snapshotData();
  return { version: 1, name: projectName, code: code.code, parts, wires };
}

async function loadProject(p: ProjectData) {
  if (sim) stopSimulation();
  projectName = p.name || t('Untitled');
  $<HTMLInputElement>('#project-name').value = projectName;
  code.code = p.code ?? EMPTY_SKETCH;
  await editor.load({ parts: p.parts ?? [], wires: p.wires ?? [] });
  editor.clearHistory();
  editor.fit();
  updateBoardLabel();
  lastBuild = null;
  code.showDiagnostics([]);
}

let autosaveTimer = 0;
function scheduleAutosave() {
  clearTimeout(autosaveTimer);
  autosaveTimer = window.setTimeout(saveNow, 500);
}

/** Save the current circuit and sketch to the browser right away (restored on next load). */
function saveNow() {
  clearTimeout(autosaveTimer);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(currentProject()));
  } catch {
    /* storage full or disabled */
  }
}

function boardFqbn(): string | null {
  for (const p of editor.parts) {
    const b = partDef(p.type).board;
    if (b) return b.fqbn;
  }
  return null;
}

/**
 * The baud rate a sketch opens Serial at, for chips whose Serial is bit-banged
 * (the simulator has to know it to read the bits). Null when it doesn't use Serial.
 */
function sketchBaud(source: string): number | null {
  const plain = source.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
  if (!/\bSerial\s*\.\s*begin\b/.test(plain)) return null;
  const m = plain.match(/\bSerial\s*\.\s*begin\s*\(\s*(\d+)/);
  return m ? Number(m[1]) : 9600;
}

function updateBoardLabel() {
  const board = editor.parts.find((p) => partDef(p.type).board);
  $('#board-label').textContent = board ? `→ ${t(partDef(board.type).label)}` : t('(no board in circuit)');
}

$<HTMLInputElement>('#project-name').addEventListener('change', (e) => {
  projectName = (e.target as HTMLInputElement).value.trim() || t('Untitled');
  scheduleAutosave();
});

// ------------------------------------------------------------------ compile & simulate

async function compile(): Promise<string | null> {
  const fqbn = boardFqbn() ?? 'arduino:avr:uno';
  const source = code.code;
  if (lastBuild && lastBuild.code === source && lastBuild.fqbn === fqbn) return lastBuild.hex;
  showTab('output');
  output.replaceChildren();
  log(t('Compiling for {board}…', { board: fqbn }), 'muted');
  const t0 = performance.now();
  try {
    const result = await api.compile(source, fqbn);
    code.showDiagnostics(result.diagnostics);
    if (result.output.trim()) log(result.output.trim(), result.ok ? '' : 'error');
    if (!result.ok || !result.hex) {
      log(t('Compilation failed.'), 'error');
      return null;
    }
    const secs = ((performance.now() - t0) / 1000).toFixed(1);
    log(t(result.cached ? 'Done in {s} s (cached).' : 'Done in {s} s.', { s: secs }), 'ok');
    lastBuild = { code: source, fqbn, hex: result.hex };
    return result.hex;
  } catch (e) {
    log(t('Could not reach the compiler: {error}', { error: (e as Error).message }), 'error');
    return null;
  }
}

function setSimUi(running: boolean, label?: string) {
  const btn = $<HTMLButtonElement>('#btn-sim');
  const [icon, text] = label ? ['…', label] : running ? ['■', t('Stop Simulation')] : ['▶', t('Start Simulation')];
  btn.replaceChildren(`${icon} `, Object.assign(document.createElement('span'), { className: 'label', textContent: text }));
  btn.title = text; // still readable when narrow windows show only the icon
  btn.classList.toggle('stop', running);
  $<HTMLButtonElement>('#btn-restart').disabled = !running;
  $('#status-state').textContent = running ? t('Running') : t('Stopped');
  $('#status-state').className = running ? 'running' : '';
  if (!running) {
    $('#status-time').textContent = '';
    $('#status-speed').textContent = '';
  }
  document.body.classList.toggle('sim-running', running);
}

async function startSimulation() {
  if (sim || starting) return;
  const hasSource = editor.parts.some((p) => partDef(p.type).source);
  if (!boardFqbn() && !hasSource) {
    alertDialog(t('Nothing to power the circuit'), t('Drag an Arduino Uno or Nano, an ATtiny chip, a battery or a power supply onto the canvas first.'));
    return;
  }
  starting = true;
  setSimUi(false, t('Compiling'));
  $<HTMLButtonElement>('#btn-sim').disabled = true;
  try {
    // Circuits without an Arduino (e.g. battery + LED) run without compiling
    const hex = boardFqbn() ? await compile() : '';
    if (hex === null) return;
    serial.clear();
    showTab('serial');
    sim = new Simulation({
      parts: editor.parts,
      wires: editor.wires,
      hex,
      serialBaud: sketchBaud(code.code),
      elementOf: (id) => editor.elementOf(id),
      pinsOf: editor.pinsOf,
      onSerial: (text) => serial.write(text),
      onStatus: ({ speed, time }) => {
        $('#status-time').textContent = `t = ${time.toFixed(2)} s`;
        const pct = Math.round(speed * 100);
        $('#status-speed').textContent = t('speed {pct}%', { pct });
        $('#status-speed').className = pct < 90 ? 'slow' : '';
        editor.refreshProbe();
      },
      onWarning: (id, warning) => editor.setWarning(id, warning),
      log: (msg) => log(msg),
    });
    const running = sim;
    editor.voltageProbe = (part, pin) => running.voltageOf(part, pin);
    editor.setRunning(true);
    sim.start();
    pinMonitor.attach(sim);
    setSimUi(true);
    inspector.render(editor.selection);
  } catch (e) {
    log((e as Error).message, 'error');
    showTab('output');
    sim = null;
  } finally {
    starting = false;
    $<HTMLButtonElement>('#btn-sim').disabled = false;
    if (!sim) setSimUi(false);
  }
}

function stopSimulation() {
  sim?.stop();
  sim = null;
  pinMonitor.detach();
  editor.setRunning(false);
  setSimUi(false);
  inspector.render(editor.selection);
}

$('#btn-sim').onclick = () => (sim ? stopSimulation() : startSimulation());
$('#btn-restart').onclick = async () => {
  stopSimulation();
  await startSimulation();
};
$('#btn-verify').onclick = async () => {
  lastBuild = null;
  await compile();
};

// ------------------------------------------------------------------ dialogs

const dialog = $<HTMLDialogElement>('#dialog');
function openDialog(html: string): HTMLElement {
  const body = $('#dialog-body');
  body.innerHTML = `<button class="dialog-close" title="${t('Close')}">✕</button>${html}`;
  body.querySelector<HTMLButtonElement>('.dialog-close')!.onclick = () => dialog.close();
  dialog.showModal();
  return body;
}
function alertDialog(title: string, text: string) {
  const body = openDialog(`<h2></h2><p></p><div class="actions"><button class="primary">${t('OK')}</button></div>`);
  body.querySelector('h2')!.textContent = title;
  body.querySelector('p')!.textContent = text;
  body.querySelector<HTMLButtonElement>('.actions button')!.onclick = () => dialog.close();
}
dialog.addEventListener('click', (e) => {
  if (e.target === dialog) dialog.close();
});

// ------------------------------------------------------------------ toolbar actions

$('#btn-new').onclick = async () => {
  if (!confirm(t('Start a new project? Unsaved changes in the current one will be lost.'))) return;
  await loadProject({
    version: 1,
    name: t('Untitled'),
    code: EMPTY_SKETCH,
    parts: [{ id: 'uno1', type: 'arduino-uno', x: 0, y: 0, rotate: 0, props: {} }],
    wires: [],
  });
};

/**
 * Drop-down menus: open while the mouse is over them, with a grace period so
 * that crossing the gap below the button (or overshooting the edge) does not
 * close them. A click opens a menu until an item is chosen, the button is
 * clicked again, Escape is pressed or the user clicks elsewhere.
 */
function setupMenus() {
  const menus = [...document.querySelectorAll<HTMLElement>('.menu')];
  const CLOSE_DELAY = 450;
  for (const menu of menus) {
    const button = menu.querySelector<HTMLButtonElement>(':scope > button')!;
    const list = menu.querySelector<HTMLElement>('.menu-list')!;
    let timer = 0;
    let pinned = false;
    button.setAttribute('aria-haspopup', 'true');
    button.setAttribute('aria-expanded', 'false');
    const open = (pin: boolean) => {
      clearTimeout(timer);
      for (const other of menus) if (other !== menu) other.dispatchEvent(new Event('menu-close'));
      pinned = pinned || pin;
      menu.classList.add('open');
      button.setAttribute('aria-expanded', 'true');
    };
    const close = () => {
      clearTimeout(timer);
      pinned = false;
      menu.classList.remove('open');
      button.setAttribute('aria-expanded', 'false');
    };
    menu.addEventListener('menu-close', close);
    menu.addEventListener('pointerenter', (e) => {
      if (e.pointerType === 'mouse') open(false);
    });
    menu.addEventListener('pointerleave', (e) => {
      if (e.pointerType === 'mouse' && !pinned) timer = window.setTimeout(close, CLOSE_DELAY);
    });
    button.addEventListener('click', () => (pinned ? close() : open(true)));
    // Choosing an item closes the menu (the item's own handler runs first). A button marked
    // data-keep-open, such as a component in the Examples menu, only changes what the menu shows.
    list.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button');
      if (b && !b.hasAttribute('data-keep-open')) setTimeout(close);
    });
    menu.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && menu.classList.contains('open')) {
        close();
        button.focus();
      }
    });
    // Tabbing away closes the menu. Focus moving to nothing (clicking a setting's label
    // blurs the button) does not: clicks outside are handled by pointerdown below.
    menu.addEventListener('focusout', (e) => {
      const to = e.relatedTarget as Node | null;
      if (to && !menu.contains(to) && pinned) close();
    });
    document.addEventListener('pointerdown', (e) => {
      if (!menu.contains(e.target as Node)) close();
    });
  }
}
setupMenus();

editor.meterSource = (id) => meterContent(editor.getPart(id)!, editor.elementOf(id), sim);

const examplesMenu = $('#examples-menu');

async function openExample(ex: Example) {
  (document.activeElement as HTMLElement | null)?.blur();
  if (sim) stopSimulation();
  projectName = t(ex.name);
  $<HTMLInputElement>('#project-name').value = projectName;
  code.code = ex.code;
  await editor.loadExample(ex);
  editor.fit();
  lastBuild = null;
  code.showDiagnostics([]);
  updateBoardLabel();
  scheduleAutosave();
}

/**
 * The Examples menu: components on the left (under section headings), and the examples for the
 * component under the pointer (or focus) on the right.
 */
function buildExamplesMenu() {
  const byName = new Map(EXAMPLES.map((ex) => [ex.name, ex]));
  const groupList = document.createElement('div');
  groupList.className = 'ex-groups';
  groupList.setAttribute('role', 'tablist');
  const panes = document.createElement('div');
  panes.className = 'ex-panes';
  const groupButtons: HTMLButtonElement[] = [];
  const lists: HTMLElement[] = [];
  let hoverTimer = 0;
  const show = (i: number) => {
    groupButtons.forEach((b, j) => {
      b.classList.toggle('active', i === j);
      b.setAttribute('aria-selected', String(i === j));
    });
    lists.forEach((l, j) => (l.hidden = i !== j));
  };
  EXAMPLE_GROUPS.forEach((group, i) => {
    if (group.section) {
      const h = document.createElement('h4');
      h.textContent = t(group.section);
      groupList.appendChild(h);
    }
    const examples = group.examples.map((n) => byName.get(n)).filter((ex): ex is Example => !!ex);
    const gb = document.createElement('button');
    gb.setAttribute('role', 'tab');
    gb.innerHTML = `<span></span><small></small>`;
    gb.querySelector('span')!.textContent = t(group.name);
    gb.querySelector('small')!.textContent = String(examples.length);
    // Hovering switches after a short pause, so that moving the pointer diagonally across
    // other components on the way to an example doesn't switch the list under it.
    gb.addEventListener('pointerenter', (e) => {
      if (e.pointerType !== 'mouse') return;
      clearTimeout(hoverTimer);
      hoverTimer = window.setTimeout(() => show(i), 110);
    });
    gb.addEventListener('pointerleave', () => clearTimeout(hoverTimer));
    gb.addEventListener('focus', () => show(i));
    gb.dataset.keepOpen = '';
    gb.addEventListener('click', () => show(i));
    groupButtons.push(gb);
    groupList.appendChild(gb);

    const list = document.createElement('div');
    list.className = 'ex-list';
    list.setAttribute('role', 'tabpanel');
    const title = document.createElement('h3');
    title.textContent = t(group.name);
    list.appendChild(title);
    for (const ex of examples) {
      const b = document.createElement('button');
      b.className = 'ex-item';
      b.innerHTML = `<strong></strong><small></small>`;
      b.querySelector('strong')!.textContent = t(ex.name);
      b.querySelector('small')!.textContent = t(ex.description);
      b.onclick = () => openExample(ex);
      list.appendChild(b);
    }
    lists.push(list);
    panes.appendChild(list);
  });
  examplesMenu.append(groupList, panes);
  show(0);
}
buildExamplesMenu();

async function saveToServer() {
  try {
    await api.saveProject(currentProject());
    log(t('Saved project "{name}".', { name: projectName }), 'ok');
    flash(t('Saved “{name}”', { name: projectName }));
  } catch (e) {
    alertDialog(t('Save failed'), (e as Error).message);
  }
}
$('#btn-save').onclick = saveToServer;
window.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
    e.preventDefault();
    saveToServer();
  }
});

$('#btn-open').onclick = async () => {
  const body = openDialog(`<h2>${t('Open project')}</h2><div class="project-list"><p class="muted">${t('Loading…')}</p></div>`);
  const list = body.querySelector('.project-list')!;
  try {
    const { projects } = await api.listProjects();
    list.replaceChildren();
    if (!projects.length) list.innerHTML = `<p class="muted">${t('No saved projects yet. Use “Save” to store one on the server.')}</p>`;
    for (const p of projects) {
      const row = document.createElement('div');
      row.className = 'project-row';
      row.innerHTML = `<button class="open"><strong></strong><small></small></button><button class="danger del" title="${t('Delete')}">🗑</button>`;
      row.querySelector('strong')!.textContent = p.name;
      row.querySelector('small')!.textContent = new Date(p.updated).toLocaleString();
      row.querySelector<HTMLButtonElement>('.open')!.onclick = async () => {
        dialog.close();
        await loadProject(await api.loadProject(p.name));
        scheduleAutosave();
      };
      row.querySelector<HTMLButtonElement>('.del')!.onclick = async () => {
        if (!confirm(t('Delete "{name}"?', { name: p.name }))) return;
        await api.deleteProject(p.name);
        row.remove();
      };
      list.appendChild(row);
    }
  } catch (e) {
    list.textContent = t('Could not load projects: {error}', { error: (e as Error).message });
  }
};

function download(filename: string, content: string, type = 'application/json') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([content], { type }));
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const safeName = () => projectName.replace(/[^\w.-]+/g, '_') || 'project';
$('#btn-export').onclick = () => download(`${safeName()}.json`, JSON.stringify(currentProject(), null, 2));
$('#btn-export-ino').onclick = () => download(`${safeName()}.ino`, code.code, 'text/plain');
$('#btn-export-hex').onclick = async () => {
  const hex = await compile();
  if (hex) download(`${safeName()}.hex`, hex, 'text/plain');
};
$('#btn-import').onclick = () => $<HTMLInputElement>('#file-input').click();
$<HTMLInputElement>('#file-input').addEventListener('change', async (e) => {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  try {
    const data = JSON.parse(await file.text()) as ProjectData;
    if (!Array.isArray(data.parts)) throw new Error(t('Not a project file'));
    await loadProject(data);
    scheduleAutosave();
  } catch (err) {
    alertDialog(t('Import failed'), (err as Error).message);
  }
});

$('#btn-libraries').onclick = async () => {
  const body = openDialog(`
    <h2>${t('Libraries')}</h2>
    <p class="muted">${t('Libraries are installed into the compiler inside the Docker container with arduino-cli.')}</p>
    <div class="lib-search"><input type="search" placeholder="${t('Search the Arduino library index (e.g. Adafruit NeoPixel)')}" /><button class="primary">${t('Search')}</button></div>
    <div class="lib-results"></div>
    <h3>${t('Installed')}</h3>
    <div class="lib-installed"><p class="muted">${t('Loading…')}</p></div>`);
  const installed = body.querySelector('.lib-installed')!;
  const results = body.querySelector('.lib-results')!;
  const input = body.querySelector<HTMLInputElement>('input')!;
  const refresh = async () => {
    try {
      const { libraries } = await api.installedLibraries();
      installed.replaceChildren();
      if (!libraries.length) installed.innerHTML = `<p class="muted">${t('None')}</p>`;
      for (const l of libraries) {
        const row = document.createElement('div');
        row.className = 'lib-row';
        row.innerHTML = `<div><strong></strong> <span class="muted"></span><br/><small></small></div>`;
        row.querySelector('strong')!.textContent = l.name;
        row.querySelector('span')!.textContent = l.version;
        row.querySelector('small')!.textContent = l.sentence ?? '';
        installed.appendChild(row);
      }
    } catch (e) {
      installed.textContent = (e as Error).message;
    }
  };
  const search = async () => {
    const q = input.value.trim();
    if (!q) return;
    results.innerHTML = `<p class="muted">${t('Searching…')}</p>`;
    try {
      const { libraries } = await api.searchLibraries(q);
      results.replaceChildren();
      if (!libraries.length) results.innerHTML = `<p class="muted">${t('No results.')}</p>`;
      for (const l of libraries) {
        const row = document.createElement('div');
        row.className = 'lib-row';
        row.innerHTML = `<div><strong></strong> <span class="muted"></span><br/><small></small></div><button>${t('Install')}</button>`;
        row.querySelector('strong')!.textContent = l.name;
        row.querySelector('span')!.textContent = l.version;
        row.querySelector('small')!.textContent = l.sentence ?? '';
        const btn = row.querySelector('button')!;
        btn.onclick = async () => {
          btn.disabled = true;
          btn.textContent = t('Installing…');
          try {
            const r = await api.installLibrary(l.name);
            btn.textContent = r.ok ? `${t('Installed')} ✓` : t('Failed');
            if (!r.ok) alert(r.output);
            lastBuild = null;
            refresh();
          } catch (e) {
            btn.textContent = t('Failed');
            alert((e as Error).message);
          }
        };
        results.appendChild(row);
      }
    } catch (e) {
      results.textContent = (e as Error).message;
    }
  };
  body.querySelector<HTMLButtonElement>('.lib-search button')!.onclick = search;
  input.addEventListener('keydown', (e) => e.key === 'Enter' && search());
  refresh();
};

$('#btn-undo').onclick = () => editor.undo();
$('#btn-redo').onclick = () => editor.redo();
$('#zoom-in').onclick = () => editor.zoomBy(1.25);
$('#zoom-out').onclick = () => editor.zoomBy(0.8);
$('#zoom-fit').onclick = () => editor.fit();

// Code panel toggle & resizable splitter
const CODE_PANEL_KEY = 'arduino-sim-lab:code-panel';
function showCodePanel(show: boolean) {
  $('#code-panel').classList.toggle('collapsed', !show);
  $('#splitter').hidden = !show;
  $<HTMLInputElement>('#set-code').checked = show;
  localStorage.setItem(CODE_PANEL_KEY, show ? 'shown' : 'hidden');
}
$<HTMLInputElement>('#set-code').onchange = (e) => showCodePanel((e.target as HTMLInputElement).checked);
showCodePanel(localStorage.getItem(CODE_PANEL_KEY) !== 'hidden');

// Pin activity: a movable window with the state of every Arduino pin
const PIN_MONITOR_KEY = 'arduino-sim-lab:pin-monitor';
const pinMonitor = new PinMonitor(() => showPinMonitor(false));
function showPinMonitor(show: boolean) {
  $<HTMLInputElement>('#set-pins').checked = show;
  localStorage.setItem(PIN_MONITOR_KEY, show ? 'shown' : 'hidden');
  pinMonitor.show(show);
}
$<HTMLInputElement>('#set-pins').onchange = (e) => showPinMonitor((e.target as HTMLInputElement).checked);
showPinMonitor(localStorage.getItem(PIN_MONITOR_KEY) === 'shown');

// Arduino coding reference: a movable window, opened and closed with its toolbar button
const REFERENCE_KEY = 'arduino-sim-lab:reference';
const reference = new ReferenceWindow(() => showReference(false), (snippet) => {
  if ($('#code-panel').classList.contains('collapsed')) showCodePanel(true);
  code.insert(snippet);
});
function showReference(show: boolean, byUser = true) {
  reference.show(show, byUser);
  $('#btn-reference').classList.toggle('active', show);
  $('#btn-reference').setAttribute('aria-pressed', String(show));
  localStorage.setItem(REFERENCE_KEY, show ? 'shown' : 'hidden');
}
$('#btn-reference').onclick = () => showReference(!reference.visible);
code.onHelp = (word) => {
  reference.lookUp(word);
  showReference(true);
};
showReference(localStorage.getItem(REFERENCE_KEY) === 'shown', false);

// Auto-routing of wires
const AUTO_ROUTE_KEY = 'arduino-sim-lab:auto-route';
function setAutoRoute(on: boolean) {
  editor.autoRoute = on;
  $<HTMLInputElement>('#set-route').checked = on;
  $('#set-apart').closest('label')!.hidden = !on; // a part of auto-routing: shown only with it on
  localStorage.setItem(AUTO_ROUTE_KEY, on ? 'on' : 'off');
}
$<HTMLInputElement>('#set-route').onchange = (e) => setAutoRoute((e.target as HTMLInputElement).checked);
setAutoRoute(localStorage.getItem(AUTO_ROUTE_KEY) === 'on');
const KEEP_APART_KEY = 'arduino-sim-lab:keep-apart';
function setKeepApart(on: boolean) {
  editor.keepApart = on;
  $<HTMLInputElement>('#set-apart').checked = on;
  localStorage.setItem(KEEP_APART_KEY, on ? 'on' : 'off');
}
$<HTMLInputElement>('#set-apart').onchange = (e) => setKeepApart((e.target as HTMLInputElement).checked);
setKeepApart(localStorage.getItem(KEEP_APART_KEY) !== 'off');
$('#btn-reroute').onclick = () => {
  if (sim) flash(t('Stop the simulation to change the wiring'));
  else if (!editor.wires.length) flash(t('There are no wires to re-route'));
  else if (editor.rerouteAll()) flash(t('Wires re-routed (Undo puts them back)'));
  else flash(t('The wires are already routed as cleanly as the router can manage'));
};
{
  const select = $<HTMLSelectElement>('#set-lang');
  for (const [code, name] of LANGUAGES) select.add(new Option(name, code, false, code === lang));
  select.onchange = () => {
    // The interface is built in one language, so reload; the circuit is saved first
    if (sim) stopSimulation();
    saveNow();
    setLanguage(select.value as typeof lang);
    location.reload();
  };
}
{
  const splitter = $('#splitter');
  const panel = $('#code-panel');
  splitter.addEventListener('pointerdown', (e) => {
    splitter.setPointerCapture(e.pointerId);
    const startX = e.clientX;
    const startW = panel.getBoundingClientRect().width;
    const move = (ev: PointerEvent) => {
      const w = Math.min(window.innerWidth * 0.7, Math.max(280, startW - (ev.clientX - startX)));
      panel.style.width = `${w}px`;
    };
    const up = () => {
      splitter.removeEventListener('pointermove', move);
      splitter.removeEventListener('pointerup', up);
    };
    splitter.addEventListener('pointermove', move);
    splitter.addEventListener('pointerup', up);
  });
}

function flash(text: string) {
  document.querySelectorAll('.flash').forEach((old) => old.remove()); // newest notice replaces the last
  const el = document.createElement('div');
  el.className = 'flash';
  el.textContent = text;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), Math.max(1800, text.length * 55));
}

// ------------------------------------------------------------------ boot

(async () => {
  setSimUi(false); // the button's label in the page's language
  const saved = localStorage.getItem(STORAGE_KEY);
  let restored = false;
  if (saved) {
    try {
      await loadProject(JSON.parse(saved));
      restored = true;
    } catch {
      /* ignore corrupted autosave */
    }
  }
  if (!restored) {
    const ex = EXAMPLES[0];
    projectName = t(ex.name);
    $<HTMLInputElement>('#project-name').value = projectName;
    code.code = ex.code;
    await editor.loadExample(ex);
    editor.fit();
    updateBoardLabel();
  }
  (window as any).__app = { editor, code, get sim() { return sim; }, missingText };
  watchForUpdates(saveNow);
})();

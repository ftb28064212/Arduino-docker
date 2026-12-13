import { t } from '../i18n';
import { REF_TOPICS, REFERENCE, type RefEntry } from '../reference';
import { Floating } from './float-win';

const POSITION_KEY = 'arduino-sim-lab:reference-position';
const ONLINE = 'https://docs.arduino.cc/language-reference/';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * The Arduino coding reference: a movable, resizable window with the language's
 * functions, types and operators and the libraries the examples use, each with its
 * syntax, a description and an example that can be inserted into the sketch.
 */
export class ReferenceWindow {
  readonly win: HTMLElement;
  private search: HTMLInputElement;
  private topics: HTMLElement;
  private list: HTMLElement;
  private topic = '';
  private floating: Floating;

  constructor(
    private onClose: () => void,
    /** Put an example into the sketch at the cursor. */
    private insert: (code: string) => void,
  ) {
    this.win = document.createElement('div');
    this.win.id = 'reference';
    this.win.className = 'float-win';
    this.win.hidden = true;
    this.win.setAttribute('role', 'dialog');
    this.win.innerHTML = `
      <div class="float-win-head">
        <span class="float-win-title"></span>
        <input type="search" class="ref-search" />
        <button class="float-win-close">✕</button>
      </div>
      <div class="ref-main">
        <nav class="ref-topics"></nav>
        <div class="ref-list"></div>
      </div>
      <p class="ref-foot"></p>`;
    this.win.querySelector('.float-win-title')!.textContent = t('Arduino reference');
    const close = this.win.querySelector<HTMLButtonElement>('.float-win-close')!;
    close.title = t('Close');
    close.onclick = () => this.onClose();
    this.search = this.win.querySelector('.ref-search')!;
    this.search.placeholder = t('Search the reference…');
    this.search.oninput = () => this.render();
    this.search.onkeydown = (e) => {
      if (e.key === 'Escape' && this.search.value) {
        e.stopPropagation();
        this.search.value = '';
        this.render();
      }
    };
    this.topics = this.win.querySelector('.ref-topics')!;
    this.list = this.win.querySelector('.ref-list')!;
    const link = `<a href="${ONLINE}" target="_blank" rel="noopener">docs.arduino.cc</a>`;
    this.win.querySelector('.ref-foot')!.innerHTML = esc(t('The full reference is at {link}.')).replace('{link}', link);
    this.win.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') this.onClose();
    });
    document.body.append(this.win);
    this.floating = new Floating(this.win, this.win.querySelector('.float-win-head')!, POSITION_KEY, () => [
      Math.max(0, window.innerWidth - this.win.offsetWidth - 30),
      60,
    ]);
    this.buildTopics();
    this.render();
  }

  get visible() {
    return !this.win.hidden;
  }

  show(visible: boolean) {
    this.win.hidden = !visible;
    if (visible) this.floating.place();
  }

  /** Open the window at the entry for a word from the sketch (or search for it). */
  lookUp(word: string) {
    this.show(true);
    const entry = word ? findEntry(word) : undefined;
    if (entry) {
      this.search.value = '';
      this.setTopic(entry.cat);
      const el = this.list.querySelector<HTMLElement>(`[data-name="${CSS.escape(entry.name)}"]`);
      if (el) {
        el.scrollIntoView({ block: 'start' });
        el.classList.remove('flash-entry');
        void el.offsetWidth; // restart the highlight
        el.classList.add('flash-entry');
      }
    } else {
      this.search.value = word;
      this.render();
      this.search.focus();
    }
  }

  private buildTopics() {
    const button = (id: string, label: string) => {
      const b = document.createElement('button');
      b.dataset.topic = id;
      b.textContent = label;
      b.onclick = () => {
        this.search.value = '';
        this.setTopic(id);
      };
      return b;
    };
    this.topics.append(button('', t('All topics')));
    let libraries = false;
    for (const topic of REF_TOPICS) {
      if (topic.library && !libraries) {
        libraries = true;
        const h = document.createElement('h4');
        h.textContent = t('Libraries|reference');
        this.topics.append(h);
      }
      this.topics.append(button(topic.id, t(topic.label)));
    }
  }

  private setTopic(id: string) {
    this.topic = id;
    this.render();
    this.list.scrollTop = 0;
  }

  private render() {
    const q = this.search.value.trim().toLowerCase();
    for (const b of this.topics.querySelectorAll<HTMLElement>('button')) {
      b.classList.toggle('active', !q && b.dataset.topic === this.topic);
    }
    const entries = q
      ? REFERENCE.filter((e) => searchText(e).includes(q))
      : REFERENCE.filter((e) => !this.topic || e.cat === this.topic);
    if (!entries.length) {
      this.list.innerHTML = `<p class="ref-empty">${esc(t('Nothing matches “{q}”.', { q: this.search.value.trim() }))}</p>`;
      return;
    }
    let html = '';
    let lastCat = '';
    for (const e of entries) {
      if (e.cat !== lastCat && (q || !this.topic)) {
        const topic = REF_TOPICS.find((x) => x.id === e.cat);
        html += `<h3 class="ref-topic">${esc(t(topic?.label ?? e.cat))}</h3>`;
      }
      lastCat = e.cat;
      html += renderEntry(e);
    }
    this.list.innerHTML = html;
    for (const b of this.list.querySelectorAll<HTMLButtonElement>('[data-act]')) {
      b.onclick = () => {
        const name = b.closest<HTMLElement>('.ref-entry')!.dataset.name!;
        const code = REFERENCE.find((e) => e.name === name)?.example ?? '';
        if (b.dataset.act === 'insert') this.insert(code);
        else {
          void navigator.clipboard?.writeText(code);
          b.textContent = t('Copied');
          setTimeout(() => (b.textContent = t('Copy')), 1200);
        }
      };
    }
  }
}

function renderEntry(e: RefEntry): string {
  let h = `<section class="ref-entry" data-name="${esc(e.name)}">`;
  h += `<h4>${esc(e.name)}</h4>`;
  h += `<pre class="ref-syntax">${esc(e.syntax)}</pre>`;
  h += `<p>${esc(t(e.desc))}</p>`;
  if (e.params?.length) {
    h += `<div class="ref-label">${esc(t('Parameters'))}</div><dl>`;
    for (const [name, desc] of e.params) h += `<dt><code>${esc(name)}</code></dt><dd>${esc(t(desc))}</dd>`;
    h += '</dl>';
  }
  if (e.returns) h += `<div class="ref-label">${esc(t('Returns'))}</div><p>${esc(t(e.returns))}</p>`;
  if (e.note) h += `<p class="ref-note">${esc(t(e.note))}</p>`;
  if (e.example) {
    h += `<div class="ref-label">${esc(t('Example'))}
      <span class="ref-actions"><button data-act="insert">${esc(t('Insert into sketch'))}</button><button data-act="copy">${esc(t('Copy'))}</button></span></div>`;
    h += `<pre class="ref-example">${esc(e.example)}</pre>`;
  }
  return h + '</section>';
}

function searchText(e: RefEntry) {
  return [e.name, e.syntax, t(e.desc), e.note ? t(e.note) : '', e.example ?? ''].join('\n').toLowerCase();
}

/** The entry that documents a word from a sketch, such as `analogRead` or `lcd.print`. */
function findEntry(word: string): RefEntry | undefined {
  const w = word.toLowerCase();
  const last = w.split('.').pop()!;
  const names = (e: RefEntry) => e.name.toLowerCase().split(/\s*\/\s*/).map((n) => n.replace(/\(\)$/, ''));
  const idents = (s: string) => s.toLowerCase().match(/[a-z_][\w.]*/g) ?? ([] as string[]);
  return (
    // Named exactly (`digitalWrite()`, `Serial.print() / println()`)
    REFERENCE.find((e) => names(e).includes(w)) ??
    // Used as written in an entry's syntax (`display.print` in the OLED text entry)
    (w.includes('.') ? REFERENCE.find((e) => idents(e.syntax).includes(w)) : undefined) ??
    // A method of any object (`myServo.write` → `servo.write()`)
    REFERENCE.find((e) => names(e).some((n) => n.split('.').pop() === last)) ??
    // Any entry whose syntax uses the word
    REFERENCE.find((e) => idents(e.syntax).some((x) => x === last || x.endsWith(`.${last}`)))
  );
}

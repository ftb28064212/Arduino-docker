import { t } from '../i18n';
import { REF_TOPICS, REFERENCE, type RefEntry } from '../reference';
import { Floating } from './float-win';

const POSITION_KEY = 'arduino-sim-lab:reference-position';
/** Whether the reference opens in a separate browser window */
const POPUP_KEY = 'arduino-sim-lab:reference-popup';
/** Size and place of that window on the screen */
const POPUP_BOUNDS_KEY = 'arduino-sim-lab:reference-popup-bounds';
/** A matching pair: the same arrow into a corner, up and out of the page or down and back into it */
const icon = (path: string) => `<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="${path}" /></svg>`;
const POP_OUT_ICON = icon('M2.5 13.5 10 6M5 5.5h5.5V11M5 2.5h8.5V11');
const POP_IN_ICON = icon('M2.5 2.5 10 10M5 10.5h5.5V5M5 13.5h8.5V5');
const ONLINE = 'https://docs.arduino.cc/language-reference/';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * The Arduino coding reference: a movable, resizable window with the language's
 * functions, types and operators and the libraries the examples use, each with its
 * syntax, a description and an example that can be inserted into the sketch.
 * It can also pop out into a separate browser window (to put on another screen):
 * the same element moves into that window's document and back, so it keeps its
 * search, topic and scroll position, and its buttons still reach the sketch.
 */
export class ReferenceWindow {
  readonly win: HTMLElement;
  private search: HTMLInputElement;
  private topics: HTMLElement;
  private list: HTMLElement;
  private topic = '';
  private floating: Floating;
  private popButton: HTMLButtonElement;
  /** The separate window the reference is shown in, while popped out */
  private popup: Window | null = null;
  private stopPopupSync: (() => void) | null = null;
  private preferPopup = localStorage.getItem(POPUP_KEY) === 'on';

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
        <button class="float-win-pop"></button>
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
    this.popButton = this.win.querySelector<HTMLButtonElement>('.float-win-pop')!;
    this.popButton.onclick = () => (this.popup ? this.dock() : this.popOut());
    this.updatePopButton();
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
    // The separate window can't outlive the page whose sketch it inserts into
    window.addEventListener('pagehide', () => this.popup?.close());
    this.buildTopics();
    this.render();
  }

  get visible() {
    return !this.win.hidden;
  }

  /**
   * Show or hide the reference. It opens in a separate window if it was popped out
   * last time, but only when the user asked for it (`byUser`): browsers block windows
   * that a page opens by itself, so on page load it opens in this window instead.
   */
  show(visible: boolean, byUser = false) {
    if (!visible) {
      if (this.popup) this.closePopup();
      this.win.hidden = true;
      return;
    }
    if (this.popup) {
      this.popup.focus();
      return;
    }
    this.win.hidden = false;
    if (byUser && this.preferPopup && this.popOut()) return;
    this.floating.place();
  }

  /** Move the reference into a separate browser window. False if the browser blocked it. */
  private popOut(): boolean {
    let bounds = { w: 760, h: 680, x: window.screenX + 60, y: window.screenY + 60 };
    try {
      bounds = { ...bounds, ...JSON.parse(localStorage.getItem(POPUP_BOUNDS_KEY) ?? '{}') };
    } catch {
      /* keep the default */
    }
    const popup = window.open('', 'arduino-sim-lab-reference', `popup,width=${bounds.w},height=${bounds.h},left=${bounds.x},top=${bounds.y}`);
    if (!popup) return false;
    const doc = popup.document;
    // The name may find a window left over from an earlier page: start it afresh
    doc.head.replaceChildren();
    doc.body.replaceChildren();
    doc.title = t('Arduino reference');
    const charset = doc.createElement('meta');
    charset.setAttribute('charset', 'utf-8');
    doc.head.append(charset);
    // The page's styles (absolute URLs: the new window has no address of its own)
    for (const node of document.head.querySelectorAll('style, link[rel="stylesheet"], link[rel~="icon"]')) {
      const copy = doc.importNode(node, true) as Element;
      // (instanceof would fail: the copy belongs to the other window)
      if (copy.tagName === 'LINK') copy.setAttribute('href', (node as HTMLLinkElement).href);
      doc.head.append(copy);
    }
    // Follow the page's theme and language (attributes of <html>)
    const html = document.documentElement;
    const syncRoot = () => {
      for (const a of [...doc.documentElement.attributes]) if (!html.hasAttribute(a.name)) doc.documentElement.removeAttribute(a.name);
      for (const a of [...html.attributes]) doc.documentElement.setAttribute(a.name, a.value);
    };
    syncRoot();
    const observer = new MutationObserver(syncRoot);
    observer.observe(html, { attributes: true });
    // Closing the window (its ✕, or the reference's own close button) closes the reference
    const closed = () => {
      this.saveBounds(popup);
      this.bringBack();
      this.win.hidden = true;
      this.onClose();
    };
    popup.addEventListener('pagehide', closed);
    this.stopPopupSync = () => {
      observer.disconnect();
      popup.removeEventListener('pagehide', closed);
    };
    this.win.classList.add('popped');
    this.win.hidden = false;
    doc.body.append(this.win); // moves the element, with its listeners and state
    this.popup = popup;
    this.setPreferPopup(true);
    this.updatePopButton();
    popup.focus();
    return true;
  }

  /** Put the reference back into this page as a floating window. */
  private dock() {
    this.setPreferPopup(false);
    this.closePopup();
    this.win.hidden = false;
    this.floating.place();
  }

  /** Close the separate window, moving the reference back into this page (hidden or not). */
  private closePopup() {
    const popup = this.popup;
    if (!popup) return;
    this.saveBounds(popup);
    this.bringBack();
    popup.close();
  }

  private bringBack() {
    this.stopPopupSync?.();
    this.stopPopupSync = null;
    this.popup = null;
    this.win.classList.remove('popped');
    document.body.append(this.win);
    this.updatePopButton();
  }

  private saveBounds(popup: Window) {
    if (!popup.innerWidth) return; // already gone
    localStorage.setItem(
      POPUP_BOUNDS_KEY,
      JSON.stringify({ w: popup.innerWidth, h: popup.innerHeight, x: popup.screenX, y: popup.screenY }),
    );
  }

  private setPreferPopup(on: boolean) {
    this.preferPopup = on;
    localStorage.setItem(POPUP_KEY, on ? 'on' : 'off');
  }

  private updatePopButton() {
    const label = this.popup ? t('Put back in the simulator window') : t('Open in a separate window');
    this.popButton.innerHTML = this.popup ? POP_IN_ICON : POP_OUT_ICON;
    this.popButton.title = label;
    this.popButton.setAttribute('aria-label', label);
  }

  /** Open the window at the entry for a word from the sketch (or search for it). */
  lookUp(word: string) {
    this.show(true, true);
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
          // The clipboard of the window the reference is in (it must have the focus)
          void (this.popup ?? window).navigator.clipboard?.writeText(code);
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

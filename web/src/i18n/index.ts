/**
 * Interface translations. English text is the key: `t('Save')` returns the text in the
 * chosen language, or the English text when there is no translation. `{name}` marks a
 * value filled in from `params`, and `|context` after the text tells apart words with
 * two meanings ("Power|meter" is watts, "Power" the palette section). The language is chosen once per page load; changing
 * it saves the project and reloads the page.
 */
import { es } from './es';
import { fr } from './fr';
import { referenceEs } from './reference-es';
import { referenceFr } from './reference-fr';

export type Lang = 'en' | 'es' | 'fr';
export const LANGUAGES: [Lang, string][] = [
  ['en', 'English'],
  ['es', 'Español'],
  ['fr', 'Français'],
];
const STORAGE_KEY = 'arduino-sim-lab:language';
const DICTIONARIES: Record<Exclude<Lang, 'en'>, Record<string, string>> = {
  es: { ...referenceEs, ...es },
  fr: { ...referenceFr, ...fr },
};

function pickLanguage(): Lang {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && LANGUAGES.some(([l]) => l === saved)) return saved as Lang;
  } catch {
    /* storage disabled */
  }
  // Until one is picked, follow the browser's language
  for (const l of navigator.languages ?? [navigator.language]) {
    const base = l.slice(0, 2).toLowerCase();
    if (base === 'es' || base === 'fr' || base === 'en') return base;
  }
  return 'en';
}

export const lang: Lang = pickLanguage();
document.documentElement.lang = lang;

/** Texts asked for that have no translation (for checking coverage while developing). */
export const missing = new Set<string>();

export function t(text: string, params?: Record<string, string | number>): string {
  // "Power|meter": text after | only tells words with two meanings apart; English drops it
  const bar = text.indexOf('|');
  let out = bar > 0 ? text.slice(0, bar) : text;
  if (lang !== 'en') {
    const found = DICTIONARIES[lang][text];
    if (found !== undefined) out = found;
    else if (text.trim()) missing.add(text);
  }
  if (params) out = out.replace(/\{(\w+)\}/g, (m, k: string) => (k in params ? String(params[k]) : m));
  return out;
}

export function setLanguage(l: Lang) {
  localStorage.setItem(STORAGE_KEY, l);
}

/**
 * Translate static markup: the text of elements marked `data-i18n`, and every
 * `title`, `placeholder` and `aria-label` attribute below `root`.
 */
export function translateDom(root: ParentNode = document) {
  if (lang === 'en') return;
  for (const el of root.querySelectorAll<HTMLElement>('[data-i18n]')) el.textContent = t(el.textContent!.trim());
  for (const attr of ['title', 'placeholder', 'aria-label'])
    for (const el of root.querySelectorAll<HTMLElement>(`[${attr}]`)) el.setAttribute(attr, t(el.getAttribute(attr)!));
}

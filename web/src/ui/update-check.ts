import { t } from '../i18n';
declare const __BUILD_ID__: string;

const CHECK_EVERY_MS = 5 * 60 * 1000;
/** Don't check more often than this when the tab is switched to repeatedly. */
const MIN_GAP_MS = 30 * 1000;

/**
 * Watch for a newer build on the server. Checks when the tab becomes visible again and
 * every few minutes; when the server's build differs from the one running, shows a banner
 * whose Reload button calls `beforeReload` (to save work) and then reloads the page.
 */
export function watchForUpdates(beforeReload: () => void) {
  let lastCheck = 0;
  let shown = false;

  async function check() {
    if (shown || Date.now() - lastCheck < MIN_GAP_MS) return;
    lastCheck = Date.now();
    try {
      // The query string and no-store keep browsers and proxies from answering from a cache
      const res = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) return;
      const { build } = (await res.json()) as { build?: string };
      if (build && build !== __BUILD_ID__) show();
    } catch {
      /* offline, or no version.json (development server): try again later */
    }
  }

  function show() {
    shown = true;
    const bar = document.createElement('div');
    bar.className = 'update-banner';
    bar.setAttribute('role', 'status');
    bar.innerHTML = `<span>${t('A new version of Arduino Sim Lab is available.')}</span>
      <button class="primary" data-act="reload">${t('Reload')}</button>
      <button data-act="later">${t('Later')}</button>`;
    bar.querySelector<HTMLButtonElement>('[data-act=reload]')!.onclick = () => {
      beforeReload();
      location.reload();
    };
    bar.querySelector<HTMLButtonElement>('[data-act=later]')!.onclick = () => {
      bar.remove();
      // Remind again on a later check
      setTimeout(() => (shown = false), CHECK_EVERY_MS);
    };
    document.body.appendChild(bar);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') check();
  });
  window.addEventListener('focus', check);
  setInterval(() => {
    if (document.visibilityState === 'visible') check();
  }, CHECK_EVERY_MS);
  check();
}

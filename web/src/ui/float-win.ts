/**
 * Behaviour shared by the movable windows (pin activity, Arduino reference): drag by
 * the title bar, keep the title bar on screen, and remember where the window was put.
 */
export class Floating {
  constructor(
    private win: HTMLElement,
    handle: HTMLElement,
    private positionKey: string,
    /** Where the window goes the first time it opens. */
    private defaultPosition: () => [number, number],
  ) {
    handle.addEventListener('pointerdown', (e) => {
      if ((e.target as HTMLElement).closest('button, input, select') || e.button !== 0) return;
      e.preventDefault();
      const start = { x: e.clientX, y: e.clientY, left: win.offsetLeft, top: win.offsetTop };
      handle.setPointerCapture(e.pointerId);
      const move = (ev: PointerEvent) => this.moveTo(start.left + ev.clientX - start.x, start.top + ev.clientY - start.y);
      const up = () => {
        handle.removeEventListener('pointermove', move);
        handle.removeEventListener('pointerup', up);
        handle.removeEventListener('pointercancel', up);
        localStorage.setItem(positionKey, JSON.stringify([win.offsetLeft, win.offsetTop]));
      };
      handle.addEventListener('pointermove', move);
      handle.addEventListener('pointerup', up);
      handle.addEventListener('pointercancel', up);
    });
    window.addEventListener('resize', () => {
      if (!win.hidden) this.moveTo(win.offsetLeft, win.offsetTop);
    });
  }

  /** Put the window where it was last left (or its default place). */
  place() {
    let [x, y] = this.defaultPosition();
    const saved = localStorage.getItem(this.positionKey);
    if (saved) {
      try {
        [x, y] = JSON.parse(saved);
      } catch {
        /* keep the default */
      }
    }
    this.moveTo(x, y);
  }

  moveTo(x: number, y: number) {
    // Keep the title bar on screen so the window can always be moved back
    const maxX = window.innerWidth - Math.min(this.win.offsetWidth, 120);
    const maxY = window.innerHeight - 40;
    this.win.style.left = `${Math.round(Math.max(0, Math.min(maxX, x)))}px`;
    this.win.style.top = `${Math.round(Math.max(0, Math.min(maxY, y)))}px`;
  }
}

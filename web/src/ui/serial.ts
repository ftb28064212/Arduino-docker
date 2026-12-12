import { t } from '../i18n';

/** Serial monitor: shows what the sketch prints and sends text to it. */
export class SerialMonitor {
  private out: HTMLPreElement;
  private input: HTMLInputElement;
  private ending: HTMLSelectElement;
  private autoscroll: HTMLInputElement;
  private text = '';
  private pending = false;

  constructor(
    root: HTMLElement,
    private send: (text: string) => boolean,
  ) {
    root.innerHTML = `
      <pre class="serial-out"></pre>
      <div class="serial-bar">
        <input type="text" placeholder="${t('Message (Enter to send to the Arduino)')}" />
        <select title="${t('Line ending')}">
          <option value="">${t('No line ending')}</option>
          <option value="\n" selected>${t('Newline')}</option>
          <option value="\r">${t('Carriage return')}</option>
          <option value="\r\n">${t('Both NL & CR')}</option>
        </select>
        <label class="check"><input type="checkbox" checked /> ${t('Autoscroll')}</label>
        <button class="clear">${t('Clear')}</button>
      </div>`;
    this.out = root.querySelector('pre')!;
    this.input = root.querySelector('input[type=text]')!;
    this.ending = root.querySelector('select')!;
    this.autoscroll = root.querySelector('input[type=checkbox]')!;
    root.querySelector<HTMLButtonElement>('.clear')!.onclick = () => this.clear();
    this.input.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      if (this.send(this.input.value + this.ending.value)) this.input.value = '';
    });
  }

  write(chunk: string) {
    this.text += chunk;
    if (this.text.length > 200_000) this.text = this.text.slice(-150_000);
    if (this.pending) return;
    this.pending = true;
    requestAnimationFrame(() => {
      this.pending = false;
      this.out.textContent = this.text;
      if (this.autoscroll.checked) this.out.scrollTop = this.out.scrollHeight;
    });
  }

  clear() {
    this.text = '';
    this.out.textContent = '';
  }
}

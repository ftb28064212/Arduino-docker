import { EditorView, basicSetup } from 'codemirror';
import { EditorState, Compartment } from '@codemirror/state';
import { keymap } from '@codemirror/view';
import { indentWithTab } from '@codemirror/commands';
import { cpp } from '@codemirror/lang-cpp';
import { oneDark } from '@codemirror/theme-one-dark';
import { setDiagnostics, lintGutter, type Diagnostic } from '@codemirror/lint';

export interface CompileDiagnostic {
  line: number;
  column: number;
  severity: 'error' | 'warning' | 'note';
  message: string;
}

/** One Dark's colours, on the app's dark panel colour rather than its near-black. */
// Earlier extensions take precedence, so the override comes before One Dark
const darkTheme = [
  EditorView.theme(
    {
      '&': { backgroundColor: 'var(--panel)' },
      '.cm-gutters': { backgroundColor: 'var(--panel)', borderRight: '1px solid var(--border)' },
    },
    { dark: true },
  ),
  oneDark,
];

export class CodeEditor {
  readonly view: EditorView;
  private readOnly = new Compartment();
  private theme = new Compartment();
  /** F1: look up the word at the cursor (set by the app to open the Arduino reference). */
  onHelp: ((word: string) => void) | null = null;

  constructor(parent: HTMLElement, doc: string, onChange: (code: string) => void, dark = false) {
    this.view = new EditorView({
      parent,
      state: EditorState.create({
        doc,
        extensions: [
          basicSetup,
          keymap.of([indentWithTab, { key: 'F1', preventDefault: true, run: () => (this.help(), true) }]),
          cpp(),
          lintGutter(),
          EditorState.tabSize.of(2),
          this.readOnly.of(EditorState.readOnly.of(false)),
          this.theme.of(dark ? darkTheme : []),
          EditorView.updateListener.of((u) => {
            if (u.docChanged) onChange(u.state.doc.toString());
          }),
        ],
      }),
    });
  }

  /** The identifier at (or just before) the cursor, such as `digitalWrite` or `Serial.print`. */
  wordAtCursor(): string {
    const { state } = this.view;
    const pos = state.selection.main.head;
    const line = state.doc.lineAt(pos);
    const text = line.text, at = pos - line.from;
    let a = at, b = at;
    while (a > 0 && /[\w.]/.test(text[a - 1])) a--;
    while (b < text.length && /[\w.]/.test(text[b])) b++;
    return text.slice(a, b).replace(/^\.+|\.+$/g, '');
  }

  private help() {
    this.onHelp?.(this.wordAtCursor());
  }

  /** Insert text at the cursor (on a line of its own if the cursor is inside a line). */
  insert(text: string) {
    const { state } = this.view;
    const sel = state.selection.main;
    const line = state.doc.lineAt(sel.from);
    const indent = /^\s*/.exec(line.text)![0];
    const blank = !line.text.trim();
    const body = text.split('\n').map((l) => indent + l).join('\n');
    // On a blank line, the text takes its place; otherwise it goes on a new line below
    const insert = blank ? body : `\n${body}`;
    const from = blank ? line.from : line.to;
    this.view.dispatch({
      changes: { from, to: line.to, insert },
      selection: { anchor: from + insert.length },
      scrollIntoView: true,
    });
    this.view.focus();
  }

  setDark(dark: boolean) {
    this.view.dispatch({ effects: this.theme.reconfigure(dark ? darkTheme : []) });
  }

  get code() {
    return this.view.state.doc.toString();
  }

  set code(text: string) {
    this.view.dispatch({ changes: { from: 0, to: this.view.state.doc.length, insert: text } });
  }

  showDiagnostics(list: CompileDiagnostic[]) {
    const doc = this.view.state.doc;
    const diagnostics: Diagnostic[] = list
      .filter((d) => d.line >= 1 && d.line <= doc.lines)
      .map((d) => {
        const line = doc.line(d.line);
        const from = Math.min(line.to, line.from + Math.max(0, d.column - 1));
        return {
          from,
          to: Math.max(from, line.to),
          severity: d.severity === 'note' ? 'info' : d.severity,
          message: d.message,
        };
      });
    this.view.dispatch(setDiagnostics(this.view.state, diagnostics));
  }

  goTo(line: number) {
    const doc = this.view.state.doc;
    if (line < 1 || line > doc.lines) return;
    const pos = doc.line(line).from;
    this.view.dispatch({ selection: { anchor: pos }, scrollIntoView: true });
    this.view.focus();
  }
}

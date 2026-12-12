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

  constructor(parent: HTMLElement, doc: string, onChange: (code: string) => void, dark = false) {
    this.view = new EditorView({
      parent,
      state: EditorState.create({
        doc,
        extensions: [
          basicSetup,
          keymap.of([indentWithTab]),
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

// The code editor (CodeMirror 6).
//
// The draw-function editor is a real CodeMirror 6 instance rather than a plain
// <textarea>, giving us automatic indentation, matching-bracket highlighting,
// bracket auto-closing, and Gleam syntax highlighting. React renders only an empty
// mount node (#code-editor) and never touches its contents, so the CodeMirror DOM we
// inject survives re-renders.

import { closeBrackets, closeBracketsKeymap } from "@codemirror/autocomplete";
import {
  defaultKeymap,
  history,
  historyKeymap,
  indentWithTab,
} from "@codemirror/commands";
import {
  HighlightStyle,
  StreamLanguage,
  bracketMatching,
  indentOnInput,
  indentUnit,
  syntaxHighlighting,
} from "@codemirror/language";
import { EditorState } from "@codemirror/state";
import {
  EditorView,
  drawSelection,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
} from "@codemirror/view";
import { tags } from "@lezer/highlight";
import { useEffect, useRef } from "react";

// The live editor, or null when none is mounted. The page has at most one.
let cmView: EditorView | null = null;

const theme = EditorView.theme(
  {
    "&": { color: "#d4c5a0", backgroundColor: "#0d0d1a", height: "100%" },
    ".cm-content": {
      fontFamily: "monospace",
      fontSize: "13px",
      padding: "16px 0",
    },
    ".cm-gutters": {
      backgroundColor: "#0d0d1a",
      color: "#3a3a5e",
      border: "none",
    },
    ".cm-activeLine": { backgroundColor: "#16162c" },
    ".cm-activeLineGutter": { backgroundColor: "#16162c" },
    "&.cm-focused .cm-matchingBracket": {
      backgroundColor: "#2a4a3a",
      color: "#fff",
    },
    ".cm-scroller": { overflow: "auto" },
    "&.cm-focused": { outline: "1px solid #6a6aaa" },
  },
  { dark: true },
);

const highlightStyle = HighlightStyle.define([
  { tag: tags.keyword, color: "#c792ea" },
  { tag: tags.comment, color: "#6a7a6a", fontStyle: "italic" },
  { tag: tags.string, color: "#c3e88d" },
  { tag: tags.number, color: "#f78c6c" },
  { tag: [tags.atom, tags.bool], color: "#82aaff" },
  { tag: tags.typeName, color: "#ffcb6b" },
  { tag: tags.variableName, color: "#d4c5a0" },
  { tag: tags.operator, color: "#89ddff" },
]);

// A hand-written Gleam tokenizer for syntax highlighting. (The grammar is small
// enough that a StreamLanguage tokenizer is simpler than pulling in a full Lezer
// grammar; the heavy lifting — highlighting, indentation, bracket matching — is all
// CodeMirror's.)
const GLEAM_KEYWORDS = new Set([
  "fn",
  "case",
  "let",
  "const",
  "import",
  "use",
  "type",
  "pub",
  "as",
  "if",
  "todo",
  "panic",
  "assert",
]);

const gleam = StreamLanguage.define({
  token(stream) {
    if (stream.eatSpace()) return null;
    if (stream.match(/^\/\/.*/)) return "comment";
    if (stream.match(/^"(?:[^"\\]|\\.)*"?/)) return "string";
    if (stream.match(/^[0-9]+\.[0-9]+/) || stream.match(/^[0-9]+/))
      return "number";
    if (stream.match(/^(True|False|Nil|Ok|Error)\b/)) return "atom";
    const word = stream.match(
      /^[A-Za-z_][A-Za-z0-9_]*/,
    ) as RegExpMatchArray | null;
    if (word) {
      if (GLEAM_KEYWORDS.has(word[0])) return "keyword";
      if (/^[A-Z]/.test(word[0])) return "typeName"; // Point, Path, ...
      return "variableName";
    }
    if (
      stream.match(/^(\+\.|-\.|\*\.|\/\.|<=\.|>=\.|<\.|>\.|==|!=|->|<-|\|>|=)/)
    )
      return "operator";
    stream.next();
    return null;
  },
  languageData: { commentTokens: { line: "//" } },
});

function editorExtensions(onChange: (text: string) => void) {
  return [
    lineNumbers(),
    highlightActiveLine(),
    highlightActiveLineGutter(),
    history(),
    drawSelection(),
    indentOnInput(),
    indentUnit.of("  "),
    bracketMatching(),
    closeBrackets(),
    syntaxHighlighting(highlightStyle),
    gleam,
    keymap.of([
      ...closeBracketsKeymap,
      ...defaultKeymap,
      ...historyKeymap,
      indentWithTab,
    ]),
    theme,
    EditorView.lineWrapping,
    EditorView.updateListener.of((update) => {
      if (update.docChanged) {
        onChange(update.state.doc.toString());
      }
    }),
  ];
}

/**
 * A CodeMirror editor showing `source` when it mounts, routing every edit through
 * `onChange`. CodeMirror owns the text from then on, so to replace it, remount this
 * component by giving it a new React `key`.
 */
export function CodeEditor({
  source,
  onChange,
}: {
  source: string;
  onChange: (text: string) => void;
}) {
  const mount = useRef<HTMLDivElement>(null);
  // The latest onChange, so the mount effect need not re-run per render.
  const handleChange = useRef(onChange);
  handleChange.current = onChange;

  useEffect(() => {
    const view = new EditorView({
      state: EditorState.create({
        doc: source,
        extensions: editorExtensions((text) => handleChange.current(text)),
      }),
      parent: mount.current!,
    });
    cmView = view;
    return () => {
      view.destroy();
      if (cmView === view) cmView = null;
    };
    // The document is seeded once per mount; edits then live in CodeMirror.
  }, []);

  return <div id="code-editor" className="code-editor" ref={mount} />;
}

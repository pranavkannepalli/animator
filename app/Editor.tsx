// The draw-function code pane: the CodeMirror editor, the drawing switcher, and the
// reference of built-ins. App owns the editor's state and wires it through props, so
// this module never depends back on App.

import { CodeEditor } from "./CodeEditor";

export interface EditorPanelProps {
  // The text to show, and a key that changes when that text should replace what's
  // in the editor. Replacing the editor's text doesn't change the animation. To
  // animate the new text, the caller has to update the animation too.
  source: string;
  sourceKey: number;
  onChange: (text: string) => void;
  onCollapse: () => void;
  // The drawing switcher: the names in the library, the open one, and what to do
  // when the user picks another or asks for a new one.
  drawingNames: ReadonlyArray<string>;
  currentDrawing: string;
  onSelectDrawing: (name: string) => void;
  onNewDrawing: () => void;
}

// The menu's <select> values: each drawing's is its name after a prefix, so no
// name can collide with the value of the last option, which makes a new drawing.
const drawingValue = (name: string) => `drawing:${name}`;
const NEW_DRAWING = "new";

/**
 * The code panel that sits beside the drawing: the live editor and a reference of
 * the built-in inputs and functions. The latest code that runs is rendered
 * continuously, so there is no explicit apply step.
 */
export function EditorPanel(props: EditorPanelProps) {
  const library = (
    <div className="library">
      <select
        className="drawing-select"
        data-test-id="drawing-select"
        title="Choose a drawing"
        value={drawingValue(props.currentDrawing)}
        onChange={(e) => {
          const value = e.target.value;
          if (value === NEW_DRAWING) props.onNewDrawing();
          else props.onSelectDrawing(value.slice(drawingValue("").length));
        }}
      >
        {props.drawingNames.map((name) => (
          <option key={name} value={drawingValue(name)}>
            {name}
          </option>
        ))}
        <option value={NEW_DRAWING}>+ New drawing…</option>
      </select>
    </div>
  );
  return (
    <div className="code-panel">
      <div className="code-header">
        <span className="code-title">draw code</span>
        <button
          className="icon-btn"
          title="Hide code"
          onClick={props.onCollapse}
        >
          ⟨
        </button>
      </div>
      {library}
      {/* The editor fills this wrapper. */}
      <div className="code-editor-wrap">
        <CodeEditor
          key={props.sourceKey}
          source={props.source}
          onChange={props.onChange}
        />
      </div>
      <ReferencePanel />
    </div>
  );
}

// ── Built-in reference ────────────────────────────────────────────────────────

// One entry in the reference panel: a signature (monospace) and a plain-English
// description.
type RefEntry = readonly [signature: string, description: string];

const INPUTS: ReadonlyArray<RefEntry> = [
  ["shape_slider: Int", "the shape slider value, in [0, 100]"],
];

const FUNCTIONS: ReadonlyArray<RefEntry> = [
  ["random(min: Int, max: Int) -> Int", "a random int in [min, max)"],
  ["abs(n: Int) -> Int", "the absolute value of `n`"],
  [
    "Point(x: Int, y: Int)",
    "a point on the canvas: (0, 0) is the center, x and y run from -500 to 500, and y grows downward",
  ],
  ["Line(start: Point, end: Point)", "a straight-line shape"],
  [
    "Path(shape, start: Int, end: Int, thickness: Int)",
    "draws a shape between times `start` and `end`, in 1/10 s (end <= start draws it instantly)",
  ],
  [
    "sin(degrees: Int, scale: Int) -> Int",
    "`scale` times the sine of `degrees`, rounded to an Int",
  ],
  [
    "cos(degrees: Int, scale: Int) -> Int",
    "`scale` times the cosine of `degrees`, rounded to an Int",
  ],
];

// Colors, curves and gradient fills, drawn with Path like a Line.
const COLOR_AND_CURVES: ReadonlyArray<RefEntry> = [
  ["Rgb(r: Int, g: Int, b: Int)", "a color; each channel runs from 0 to 255"],
  ["Colored(shape, color: Rgb)", "a Line or Bezier drawn in `color`"],
  [
    "Bezier(p0: Point, p1: Point, p2: Point, p3: Point)",
    "a smooth curve from `p0` to `p3`, pulled toward `p1` and `p2`",
  ],
  [
    "GradientTriangle(a: Point, b: Point, c: Point, ca: Rgb, cb: Rgb, cc: Rgb)",
    "a filled triangle whose color blends from `ca` at `a` to `cb` at `b` and `cc` at `c`",
  ],
];

// 3D shapes: a Vec3 is a point in space, and a Face is a triangle of them with a
// material. Faces are drawn with the lighting of their material.
const THREE_D: ReadonlyArray<RefEntry> = [
  [
    "Vec3(x: Int, y: Int, z: Int)",
    "a point in 3D: x runs right, y runs down, and z grows away from the viewer",
  ],
  [
    "Face(a: Vec3, b: Vec3, c: Vec3, material)",
    "a triangle, lit and shaded smoothly; on closed shapes, faces turned away from the viewer are hidden. Faces with a corner behind the camera (z ≤ −1500) are skipped",
  ],
];

// The surfaces a Face can be made of.
const MATERIALS: ReadonlyArray<RefEntry> = [
  ["Matte(color: Rgb)", "a dull surface that scatters light evenly"],
  [
    "Glossy(color: Rgb, shininess: Int)",
    "a surface with a shiny highlight; `shininess` is at least 1, and larger means a tighter highlight",
  ],
  [
    "Metal(color: Rgb)",
    "a reflective surface that mirrors its surroundings, tinted by `color`",
  ],
  [
    "Toon(color: Rgb, bands: Int)",
    "flat bands of light and shade; `bands` is at least 2",
  ],
];

// The gleam/list functions the language supports, under their real names. A
// fn(...) below is any function: a fn(x) { ... } written on the spot, a
// helper's name, or a capture like add(1, _).
const LIST_FUNCTIONS: ReadonlyArray<RefEntry> = [
  ["list.map(list, fn(a) -> b) -> List(b)", "each element through `fn`"],
  [
    "list.filter(list, fn(a) -> Bool) -> List(a)",
    "only the elements `fn` says True to",
  ],
  ["list.append(list, list) -> List(a)", "one list after the other"],
  ["list.length(list) -> Int", "the number of elements"],
  ["list.flatten(List(List(a))) -> List(a)", "the inner lists, end to end"],
];

// A collapsible panel of the inputs and built-ins available to draw, with their
// types/signatures. Uses native <details>/<summary> so it needs no state, and starts
// collapsed to leave more room for the editor.
function ReferencePanel() {
  return (
    <details className="reference">
      <summary className="reference-summary">Built-ins</summary>
      <div className="reference-body">
        <RefGroup title="Inputs" entries={INPUTS} />
        <RefGroup title="Functions" entries={FUNCTIONS} />
        <RefGroup title="Lists" entries={LIST_FUNCTIONS} />
        <RefGroup title="Color and curves" entries={COLOR_AND_CURVES} />
        <RefGroup title="3D" entries={THREE_D} />
        <RefGroup title="Materials" entries={MATERIALS} />
      </div>
    </details>
  );
}

function RefGroup({
  title,
  entries,
}: {
  title: string;
  entries: ReadonlyArray<RefEntry>;
}) {
  return (
    <div className="reference-group">
      <div className="reference-group-title">{title}</div>
      <div className="reference-rows">
        {entries.map(([signature, description]) => (
          <div className="reference-row" key={signature}>
            <code className="reference-sig">{signature}</code>
            <span className="reference-desc">{description}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

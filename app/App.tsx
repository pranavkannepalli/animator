// Animator -- an application for program-generated drawings.

import { useEffect, useState } from "react";
import {
  currentDrawing,
  loadLibrary,
  promptDrawingName,
  saveLibrary,
  withCurrent,
  withNewDrawing,
  withSource,
} from "./data";
import { EditorPanel } from "./Editor";
import { runSource } from "./interpreter";
import { renderPath, resetClock, setDrawing, setSpeed } from "./render";

// The code that a new drawing starts with.
const NEW_DRAWING_CODE =
  "fn draw(shape_slider: Int) -> List(Path) {\n  [Path(Line(Point(0, 0), Point(100, 100)), 0, 10, 2)]\n}\n";

// The range and starting value of the shape slider (the shape_slider passed to
// draw) and of the speed slider (a multiple of normal speed; negative runs the
// animation backward).
const SHAPE_MIN = 0;
const SHAPE_MAX = 100;
const SHAPE_START = 50;
const SPEED_MIN = -3;
const SPEED_MAX = 3;
const SPEED_STEP = 0.25;

/** A colour for the path at this index, cycling around the colour wheel. */
function pathColor(index: number): string {
  return `hsl(${(index * 37) % 360}, 75%, 65%)`;
}

// ── The app ───────────────────────────────────────────────────────────────────

export default function App() {
  // Every saved drawing, and which one is open. It starts as whatever was saved
  // in localStorage, or the examples.
  const [library, setLibrary] = useState(loadLibrary);
  // The code in the editor: the open drawing's source.
  const source = currentDrawing(library).source;
  // Whether the code editor is shown.
  const [codeOpen, setCodeOpen] = useState(true);
  // The text that the editor starts with, and a key that replaces what's in the
  // editor when it changes (see CodeEditor). Typing changes neither.
  const [doc, setDoc] = useState(() => ({ text: source, key: 0 }));
  // The control panel: the shape_slider value, the speed, and whether paused.
  const [shapeSlider, setShapeSlider] = useState(SHAPE_START);
  const [speed, setSpeedValue] = useState(1);
  const [paused, setPaused] = useState(false);

  // Evaluating is pure, so it happens during render; only pushing the result to
  // the canvas (which changes the page) waits for the effect below.
  const result = runSource(shapeSlider, source);
  const error = result.ok ? null : result.error;

  // Whenever the code or the shape slider changes, animate the paths draw
  // returns. Code that errors draws nothing, and its message shows over the
  // canvas instead. The clock keeps running, so a finished drawing redrawn at a
  // new slider value appears complete.
  useEffect(() => {
    setDrawing(
      result.ok ? result.paths.map((p, i) => renderPath(p, pathColor(i))) : [],
    );
  }, [source, shapeSlider]);

  // Keep localStorage up to date with every edit, switch, and new drawing.
  useEffect(() => {
    saveLibrary(library);
  }, [library]);

  // Each keystroke updates the open drawing's source.
  function handleCodeChange(text: string) {
    setLibrary((lib) => withSource(lib, text));
  }

  // Open another drawing: show its code in the editor and animate it from the
  // start.
  function openDrawing(lib: typeof library) {
    setLibrary(lib);
    setDoc({ text: currentDrawing(lib).source, key: doc.key + 1 });
    resetClock();
  }

  function handleNewDrawing() {
    const name = promptDrawingName().trim();
    if (name === "") return;
    openDrawing(withNewDrawing(library, name, NEW_DRAWING_CODE));
  }

  // The canvas runs at the slider's speed, or not at all while paused.
  useEffect(() => {
    setSpeed(paused ? 0 : speed);
  }, [speed, paused]);

  function handleSpeedChange(value: number) {
    setSpeedValue(value);
    // Moving the speed slider means the user wants to see motion.
    setPaused(false);
  }

  // ── View ──
  //
  // Two side-by-side panes: the code editor on the left and its animation on the
  // right. The code column can be hidden to expand the right pane.

  // The drawing switcher above the editor lives in these props.
  const libraryProps = {
    drawingNames: library.drawings.map((d) => d.name),
    currentDrawing: library.current,
    onSelectDrawing: (name: string) => openDrawing(withCurrent(library, name)),
    onNewDrawing: handleNewDrawing,
  };

  return (
    <div className={codeOpen ? "app" : "app code-hidden"}>
      {/* The code column still exists even when hidden (CSS collapses it) so the
          mounted CodeMirror editor keeps its state across show/hide. */}
      <div className="code-col">
        <EditorPanel
          source={doc.text}
          sourceKey={doc.key}
          onChange={handleCodeChange}
          onCollapse={() => setCodeOpen(false)}
          {...libraryProps}
        />
      </div>
      <div className="canvas-area">
        {/* The button that brings the code column back. Nothing is rendered while
            the column is already showing (its own header holds the button that
            hides it). */}
        {!codeOpen && (
          <button
            className="icon-btn reveal-code"
            title="Show code"
            onClick={() => setCodeOpen(true)}
          >
            ⟩
          </button>
        )}
        <div className="stage">
          <canvas id="animation-canvas" className="canvas" />
        </div>
        <div className="controls">
          <button
            className="icon-btn"
            title="Restart the animation"
            onClick={() => resetClock()}
          >
            ⟲
          </button>
          <button
            className="icon-btn"
            title={paused ? "Play" : "Pause"}
            onClick={() => setPaused(!paused)}
          >
            {paused ? "▶" : "⏸"}
          </button>
          <label className="control">
            <span className="control-label">shape</span>
            <input
              type="range"
              data-test-id="shape-slider"
              min={SHAPE_MIN}
              max={SHAPE_MAX}
              step={1}
              value={shapeSlider}
              onChange={(e) => setShapeSlider(Number(e.target.value))}
            />
            <span className="control-value">{shapeSlider}</span>
          </label>
          <label className="control">
            <span className="control-label">speed</span>
            <input
              type="range"
              data-test-id="speed-slider"
              min={SPEED_MIN}
              max={SPEED_MAX}
              step={SPEED_STEP}
              value={speed}
              onChange={(e) => handleSpeedChange(Number(e.target.value))}
              onDoubleClick={() => handleSpeedChange(1)}
            />
            <span className="control-value">
              {paused ? "paused" : `${speed}×`}
            </span>
          </label>
        </div>
        {error !== null && (
          <pre className="error-box" role="alert">
            {error}
          </pre>
        )}
      </div>
    </div>
  );
}

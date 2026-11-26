// Convert each shape into a list of points called a RenderPath, and provide the
// functions that control the canvas.

import { Path, Point } from "./shape";

export { resetClock, setDrawing, setSpeed } from "./canvas";

/**
 * One path as canvas.ts setDrawing consumes it: the polyline, stroke colour/width,
 * and the start and end times (in tenths of a second) between which the reveal runs
 * — so the renderer's clock needs no shape knowledge.
 */
export interface RenderPath {
  readonly points: ReadonlyArray<Point>;
  readonly thickness: number;
  readonly color: string;
  readonly start: number;
  readonly end: number;
}

export function renderPath(path: Path, color: string): RenderPath {
  const timing = {
    thickness: path.thickness,
    color,
    start: path.start,
    end: path.end,
  };
  const shape = path.shape;
  // Only lines render until the stroke shapes are supported.
  const points = shape.kind === "line" ? [shape.start, shape.end] : [];
  return { ...timing, points };
}

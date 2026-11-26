// Convert each shape into RenderItems: strokes (lines, curves and colored
// shapes as lists of points) and fills (triangles shaded per pixel, from
// gradients and 3D faces). Also re-exports the functions that control the canvas.

import { sampleBezier } from "./curves";
import { Bezier, Face, Line, Path, Point } from "./shape";
import { renderFaces } from "./three";

export { resetClock, setDrawing, setSpeed } from "./canvas";

/**
 * A stroked polyline as canvas.ts setDrawing consumes it: the points, stroke
 * colour/width, and the start and end times (in tenths of a second) between which
 * the reveal runs — so the renderer's clock needs no shape knowledge.
 */
export interface RenderStroke {
  readonly kind: "stroke";
  readonly points: ReadonlyArray<Point>;
  readonly thickness: number;
  readonly color: string;
  readonly start: number;
  readonly end: number;
}

/** A filled triangle, shaded per pixel from barycentric weights. */
export interface RenderFill {
  readonly kind: "fill";
  readonly corners: readonly [Point, Point, Point];
  readonly shade: (
    w0: number,
    w1: number,
    w2: number,
  ) => readonly [number, number, number];
  readonly layer: "2d" | "3d";
  readonly depth: number;
  readonly start: number;
  readonly end: number;
}

export type RenderItem = RenderStroke | RenderFill;
export type RenderPath = RenderItem; // the name canvas.setDrawing already takes

/** A colour for the path at this index, cycling around the colour wheel. */
function pathColor(index: number): string {
  return `hsl(${(index * 37) % 360}, 75%, 65%)`;
}

function strokePoints(shape: Line | Bezier): Point[] {
  return shape.kind === "line"
    ? [shape.start, shape.end]
    : sampleBezier(shape.p0, shape.p1, shape.p2, shape.p3);
}

export function renderPath(path: Path, color: string): RenderItem {
  const timing = { start: path.start, end: path.end };
  const shape = path.shape;
  if (shape.kind === "line" || shape.kind === "bezier") {
    return {
      kind: "stroke",
      points: strokePoints(shape),
      thickness: path.thickness,
      color,
      ...timing,
    };
  }
  if (shape.kind === "colored") {
    const c = shape.color;
    return {
      kind: "stroke",
      points: strokePoints(shape.shape),
      thickness: path.thickness,
      color: `rgb(${c.r}, ${c.g}, ${c.b})`,
      ...timing,
    };
  }
  if (shape.kind === "gradient") {
    const [ca, cb, cc] = shape.colors;
    return {
      kind: "fill",
      corners: shape.corners,
      shade: (w0, w1, w2) => [
        w0 * ca.r + w1 * cb.r + w2 * cc.r,
        w0 * ca.g + w1 * cb.g + w2 * cc.g,
        w0 * ca.b + w1 * cb.b + w2 * cc.b,
      ],
      layer: "2d",
      depth: 0,
      ...timing,
    };
  }
  // Faces are not converted here: renderDrawing collects them and hands them
  // to renderFaces as one depth-sorted group.
  return {
    kind: "stroke",
    points: [],
    thickness: path.thickness,
    color,
    ...timing,
  };
}

export function renderDrawing(paths: readonly Path[]): RenderItem[] {
  const items: RenderItem[] = [];
  const faces: { face: Face; start: number; end: number }[] = [];
  let slot = -1; // where the first face path sat among the other items
  paths.forEach((p, i) => {
    if (p.shape.kind === "face") {
      if (slot < 0) slot = items.length;
      faces.push({ face: p.shape, start: p.start, end: p.end });
      return;
    }
    items.push(renderPath(p, pathColor(i)));
  });
  if (slot >= 0) items.splice(slot, 0, ...renderFaces(faces));
  return items;
}

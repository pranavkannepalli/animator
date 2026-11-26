// The drawing types that the interpreter's result is converted to
// (interpreter.ts) and that the animator renders (render.ts).
//
// The canvas maps a 1000-wide box centred on the origin onto its full size, and
// x, y, and thickness are all in those units.

/** A point in world coordinates. */
export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface Line {
  readonly kind: "line";
  readonly start: Point;
  readonly end: Point;
}

export type Shape = Line;
/**
 * start and end are the times (in tenths of a second) between which the path is
 * drawn: the reveal runs linearly from nothing at start to the complete shape at
 * end. A path with end <= start appears complete the moment it starts.
 */
export interface Path {
  readonly shape: Shape;
  readonly start: number;
  readonly end: number;
  readonly thickness: number;
}

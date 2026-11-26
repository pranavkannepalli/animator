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

/** A color with each channel from 0 to 255. */
export interface Color {
  readonly r: number;
  readonly g: number;
  readonly b: number;
}

/** A point in 3D: x right, y down, z away from the viewer. */
export interface Vec3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export type Material =
  | { readonly kind: "matte"; readonly color: Color }
  | {
      readonly kind: "glossy";
      readonly color: Color;
      readonly shininess: number;
    }
  | { readonly kind: "metal"; readonly color: Color }
  | { readonly kind: "toon"; readonly color: Color; readonly bands: number };

/** A cubic Bezier curve. */
export interface Bezier {
  readonly kind: "bezier";
  readonly p0: Point;
  readonly p1: Point;
  readonly p2: Point;
  readonly p3: Point;
}

export interface Colored {
  readonly kind: "colored";
  readonly shape: Line | Bezier;
  readonly color: Color;
}

export interface GradientTriangle {
  readonly kind: "gradient";
  readonly corners: readonly [Point, Point, Point];
  readonly colors: readonly [Color, Color, Color];
}

export interface Face {
  readonly kind: "face";
  readonly corners: readonly [Vec3, Vec3, Vec3];
  readonly material: Material;
}

export type Shape = Line | Bezier | Colored | GradientTriangle | Face;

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

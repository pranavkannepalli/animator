// The one place where TypeScript calls Gleam. The interpreter in src/ compiles to
// JavaScript in build/, and this module converts between its types (a Gleam List,
// Result, or record) and the plain TypeScript types the rest of the app uses.

import { global_frame } from "../build/dev/javascript/animator_ts/builtins.mjs";
import { try_draw } from "../build/dev/javascript/animator_ts/drawing.mjs";
import { error_message } from "../build/dev/javascript/animator_ts/errors.mjs";
import {
  Result$Error$0,
  Result$Ok$0,
  Result$isOk,
} from "../build/dev/javascript/animator_ts/gleam.mjs";
import { parse_program } from "../build/dev/javascript/animator_ts/parser.mjs";
import * as gleamShape from "../build/dev/javascript/animator_ts/shape.mjs";
import {
  Bezier,
  Color,
  Line,
  Material,
  Path,
  Point,
  Shape,
  Vec3,
} from "./shape";

/** The paths a program draws, or a message that says why it couldn't. */
export type RunResult =
  | { readonly ok: true; readonly paths: Path[] }
  | { readonly ok: false; readonly error: string };

/**
 * Parse and evaluate a draw function at the given shape-slider value, returning
 * the paths on success, or a human-readable message on failure.
 */
export function runSource(shapeSlider: number, source: string): RunResult {
  const parsed = parse_program(source, global_frame());
  if (!Result$isOk(parsed)) {
    return { ok: false, error: Result$Error$0(parsed) };
  }
  const drawn = try_draw(shapeSlider, Result$Ok$0(parsed));
  if (!Result$isOk(drawn)) {
    return { ok: false, error: error_message(Result$Error$0(drawn)) };
  }
  return { ok: true, paths: Result$Ok$0(drawn).toArray().map(toPath) };
}

function toPath(path: gleamShape.Path$): Path {
  return {
    shape: toShape(gleamShape.Path$Path$shape(path)),
    start: gleamShape.Path$Path$start(path),
    end: gleamShape.Path$Path$end(path),
    thickness: gleamShape.Path$Path$thickness(path),
  };
}

function toShape(shape: gleamShape.Shape$): Shape {
  if (gleamShape.Shape$isBezier(shape)) return toBezier(shape);
  if (gleamShape.Shape$isColored(shape)) {
    const inner = gleamShape.Shape$Colored$shape(shape);
    return {
      kind: "colored",
      shape: gleamShape.Shape$isBezier(inner) ? toBezier(inner) : toLine(inner),
      color: toColor(gleamShape.Shape$Colored$color(shape)),
    };
  }
  if (gleamShape.Shape$isGradientTriangle(shape)) {
    return {
      kind: "gradient",
      corners: [
        toPoint(gleamShape.Shape$GradientTriangle$a(shape)),
        toPoint(gleamShape.Shape$GradientTriangle$b(shape)),
        toPoint(gleamShape.Shape$GradientTriangle$c(shape)),
      ],
      colors: [
        toColor(gleamShape.Shape$GradientTriangle$ca(shape)),
        toColor(gleamShape.Shape$GradientTriangle$cb(shape)),
        toColor(gleamShape.Shape$GradientTriangle$cc(shape)),
      ],
    };
  }
  if (gleamShape.Shape$isFace(shape)) {
    return {
      kind: "face",
      corners: [
        toVec3(gleamShape.Shape$Face$a(shape)),
        toVec3(gleamShape.Shape$Face$b(shape)),
        toVec3(gleamShape.Shape$Face$c(shape)),
      ],
      material: toMaterial(gleamShape.Shape$Face$material(shape)),
    };
  }
  return toLine(shape);
}

function toLine(shape: gleamShape.Shape$): Line {
  return {
    kind: "line",
    start: toPoint(gleamShape.Shape$Line$start(shape)),
    end: toPoint(gleamShape.Shape$Line$end(shape)),
  };
}

function toBezier(shape: gleamShape.Shape$): Bezier {
  return {
    kind: "bezier",
    p0: toPoint(gleamShape.Shape$Bezier$p0(shape)),
    p1: toPoint(gleamShape.Shape$Bezier$p1(shape)),
    p2: toPoint(gleamShape.Shape$Bezier$p2(shape)),
    p3: toPoint(gleamShape.Shape$Bezier$p3(shape)),
  };
}

function toColor(color: gleamShape.Color$): Color {
  return {
    r: gleamShape.Color$Rgb$r(color),
    g: gleamShape.Color$Rgb$g(color),
    b: gleamShape.Color$Rgb$b(color),
  };
}

function toVec3(v: gleamShape.Vec3$): Vec3 {
  return {
    x: gleamShape.Vec3$Vec3$x(v),
    y: gleamShape.Vec3$Vec3$y(v),
    z: gleamShape.Vec3$Vec3$z(v),
  };
}

function toMaterial(m: gleamShape.Material$): Material {
  if (gleamShape.Material$isGlossy(m)) {
    return {
      kind: "glossy",
      color: toColor(gleamShape.Material$Glossy$color(m)),
      shininess: gleamShape.Material$Glossy$shininess(m),
    };
  }
  if (gleamShape.Material$isMetal(m)) {
    return {
      kind: "metal",
      color: toColor(gleamShape.Material$Metal$color(m)),
    };
  }
  if (gleamShape.Material$isToon(m)) {
    return {
      kind: "toon",
      color: toColor(gleamShape.Material$Toon$color(m)),
      bands: gleamShape.Material$Toon$bands(m),
    };
  }
  return { kind: "matte", color: toColor(gleamShape.Material$Matte$color(m)) };
}

function toPoint(point: gleamShape.Point$): Point {
  return {
    x: gleamShape.Point$Point$x(point),
    y: gleamShape.Point$Point$y(point),
  };
}

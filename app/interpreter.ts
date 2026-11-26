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
import { Path, Point, Shape } from "./shape";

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
  return {
    kind: "line",
    start: toPoint(gleamShape.Shape$Line$start(shape)),
    end: toPoint(gleamShape.Shape$Line$end(shape)),
  };
}

function toPoint(point: gleamShape.Point$): Point {
  return {
    x: gleamShape.Point$Point$x(point),
    y: gleamShape.Point$Point$y(point),
  };
}

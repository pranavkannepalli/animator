// The types of what interpreter.ts uses from the Gleam interpreter, which compiles to
// JavaScript in build/dev/javascript/animator_ts/.

declare module "*/gleam.mjs" {
  export interface List<T> {
    toArray(): T[];
  }
  export interface Result<T, E> {
    readonly _value: T | E;
  }
  export function Result$isOk<T, E>(result: Result<T, E>): boolean;
  export function Result$Ok$0<T, E>(result: Result<T, E>): T;
  export function Result$Error$0<T, E>(result: Result<T, E>): E;
}

declare module "*/shape.mjs" {
  export interface Point$ {
    readonly _type: "Point";
  }
  export interface Shape$ {
    readonly _type: "Shape";
  }
  export interface Path$ {
    readonly _type: "Path";
  }
  export function Point$Point$x(point: Point$): number;
  export function Point$Point$y(point: Point$): number;
  export function Shape$Line$start(shape: Shape$): Point$;
  export function Shape$Line$end(shape: Shape$): Point$;
  export function Path$Path$shape(path: Path$): Shape$;
  export function Path$Path$start(path: Path$): number;
  export function Path$Path$end(path: Path$): number;
  export function Path$Path$thickness(path: Path$): number;
}

declare module "*/evaluator.mjs" {
  export interface GlobalFrame {
    readonly _type: "GlobalFrame";
  }
}

declare module "*/errors.mjs" {
  export interface EvalError {
    readonly _type: "EvalError";
  }
  export function error_message(error: EvalError): string;
}

declare module "*/builtins.mjs" {
  import type { GlobalFrame } from "*/evaluator.mjs";
  export function global_frame(): GlobalFrame;
}

declare module "*/parser.mjs" {
  import type { GlobalFrame } from "*/evaluator.mjs";
  import type { Result } from "*/gleam.mjs";
  export function parse_program(
    source: string,
    global: GlobalFrame,
  ): Result<GlobalFrame, string>;
}

declare module "*/drawing.mjs" {
  import type { EvalError } from "*/errors.mjs";
  import type { GlobalFrame } from "*/evaluator.mjs";
  import type { List, Result } from "*/gleam.mjs";
  import type { Path$, Point$ } from "*/shape.mjs";
  export function try_draw(
    shapeSlider: number,
    global: GlobalFrame,
  ): Result<List<Path$>, EvalError>;
}

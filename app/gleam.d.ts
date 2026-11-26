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
  export interface Color$ {
    readonly _type: "Color";
  }
  export interface Vec3$ {
    readonly _type: "Vec3";
  }
  export interface Material$ {
    readonly _type: "Material";
  }
  export function Color$Rgb$r(color: Color$): number;
  export function Color$Rgb$g(color: Color$): number;
  export function Color$Rgb$b(color: Color$): number;
  export function Vec3$Vec3$x(v: Vec3$): number;
  export function Vec3$Vec3$y(v: Vec3$): number;
  export function Vec3$Vec3$z(v: Vec3$): number;
  export function Material$isMatte(m: Material$): boolean;
  export function Material$isGlossy(m: Material$): boolean;
  export function Material$isMetal(m: Material$): boolean;
  export function Material$isToon(m: Material$): boolean;
  export function Material$Matte$color(m: Material$): Color$;
  export function Material$Glossy$color(m: Material$): Color$;
  export function Material$Glossy$shininess(m: Material$): number;
  export function Material$Metal$color(m: Material$): Color$;
  export function Material$Toon$color(m: Material$): Color$;
  export function Material$Toon$bands(m: Material$): number;
  export function Shape$isLine(s: Shape$): boolean;
  export function Shape$isBezier(s: Shape$): boolean;
  export function Shape$isColored(s: Shape$): boolean;
  export function Shape$isGradientTriangle(s: Shape$): boolean;
  export function Shape$isFace(s: Shape$): boolean;
  export function Shape$Bezier$p0(s: Shape$): Point$;
  export function Shape$Bezier$p1(s: Shape$): Point$;
  export function Shape$Bezier$p2(s: Shape$): Point$;
  export function Shape$Bezier$p3(s: Shape$): Point$;
  export function Shape$Colored$shape(s: Shape$): Shape$;
  export function Shape$Colored$color(s: Shape$): Color$;
  export function Shape$GradientTriangle$a(s: Shape$): Point$;
  export function Shape$GradientTriangle$b(s: Shape$): Point$;
  export function Shape$GradientTriangle$c(s: Shape$): Point$;
  export function Shape$GradientTriangle$ca(s: Shape$): Color$;
  export function Shape$GradientTriangle$cb(s: Shape$): Color$;
  export function Shape$GradientTriangle$cc(s: Shape$): Color$;
  export function Shape$Face$a(s: Shape$): Vec3$;
  export function Shape$Face$b(s: Shape$): Vec3$;
  export function Shape$Face$c(s: Shape$): Vec3$;
  export function Shape$Face$material(s: Shape$): Material$;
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

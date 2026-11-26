//// Drawing a program: call its draw function on the shape slider's value and
//// convert the list it returns into the Paths the animator renders.
////
//// The user's integers become the Float fields the geometry needs.

import errors.{type EvalError, BadDrawing, PathLimit}
import evaluator.{type GlobalFrame, type Value, VData, VInt, VList}
import gleam/int
import gleam/list
import gleam/result
import limits
import shape.{
  type Color, type Material, type Path, type Point, type Shape, type Vec3,
  Bezier, Colored, Face, Glossy, GradientTriangle, Line, Matte, Metal, Path,
  Point, Rgb, Toon, Vec3,
}

/// Call the program's draw function on shape_slider, returning its list of
/// paths or the evaluation error, so the app can show failures.
pub fn try_draw(
  shape_slider: Int,
  global: GlobalFrame,
) -> Result(List(Path), EvalError) {
  case evaluator.run("draw", [VInt(shape_slider)], global) {
    Ok(VList(items)) ->
      // The step allowance bounds what evaluation can build, but the
      // renderer redraws every path each frame, so a finished drawing is
      // also capped.
      case list.length(items) > limits.path_limit {
        True -> Error(PathLimit)
        False -> list.try_map(items, to_path)
      }
    Ok(_) -> Error(BadDrawing("return value of draw is not a list"))
    Error(err) -> Error(err)
  }
}

fn to_path(v: Value) -> Result(Path, EvalError) {
  case v {
    VData("Path", [shape, VInt(start), VInt(end), VInt(thickness)]) -> {
      use s <- result.try(to_shape(shape))
      Ok(Path(
        s,
        int.to_float(start),
        int.to_float(end),
        int.to_float(thickness),
      ))
    }
    _ -> Error(BadDrawing("some element is not a well-formed path"))
  }
}

fn to_shape(v: Value) -> Result(Shape, EvalError) {
  case v {
    VData("Line", [start, end]) -> {
      use a <- result.try(to_point(start))
      use b <- result.try(to_point(end))
      Ok(Line(a, b))
    }
    VData("Bezier", [p0, p1, p2, p3]) -> {
      use a <- result.try(to_point(p0))
      use b <- result.try(to_point(p1))
      use c <- result.try(to_point(p2))
      use d <- result.try(to_point(p3))
      Ok(Bezier(a, b, c, d))
    }
    VData("Colored", [inner, color]) -> {
      use s <- result.try(to_shape(inner))
      use c <- result.try(to_color(color))
      case s {
        Line(..) | Bezier(..) -> Ok(Colored(s, c))
        _ -> Error(BadDrawing("Colored can only color a Line or Bezier"))
      }
    }
    VData("GradientTriangle", [a, b, c, ca, cb, cc]) -> {
      use pa <- result.try(to_point(a))
      use pb <- result.try(to_point(b))
      use pc <- result.try(to_point(c))
      use col_a <- result.try(to_color(ca))
      use col_b <- result.try(to_color(cb))
      use col_c <- result.try(to_color(cc))
      Ok(GradientTriangle(pa, pb, pc, col_a, col_b, col_c))
    }
    VData("Face", [a, b, c, material]) -> {
      use va <- result.try(to_vec3(a))
      use vb <- result.try(to_vec3(b))
      use vc <- result.try(to_vec3(c))
      use m <- result.try(to_material(material))
      Ok(Face(va, vb, vc, m))
    }
    _ -> Error(BadDrawing("a Path's shape must be a recognized shape"))
  }
}

fn to_color(v: Value) -> Result(Color, EvalError) {
  case v {
    VData("Rgb", [VInt(r), VInt(g), VInt(b)]) ->
      case in_channel(r) && in_channel(g) && in_channel(b) {
        True -> Ok(Rgb(int.to_float(r), int.to_float(g), int.to_float(b)))
        False -> Error(BadDrawing("Rgb channels must be from 0 to 255"))
      }
    _ -> Error(BadDrawing("expected an Rgb color"))
  }
}

fn in_channel(n: Int) -> Bool {
  n >= 0 && n <= 255
}

fn to_vec3(v: Value) -> Result(Vec3, EvalError) {
  case v {
    VData("Vec3", [VInt(x), VInt(y), VInt(z)]) ->
      Ok(Vec3(int.to_float(x), int.to_float(y), int.to_float(z)))
    _ -> Error(BadDrawing("expected a Vec3"))
  }
}

fn to_material(v: Value) -> Result(Material, EvalError) {
  case v {
    VData("Matte", [color]) -> result.map(to_color(color), Matte)
    VData("Metal", [color]) -> result.map(to_color(color), Metal)
    VData("Glossy", [color, VInt(shininess)]) -> {
      use c <- result.try(to_color(color))
      case shininess >= 1 {
        True -> Ok(Glossy(c, int.to_float(shininess)))
        False -> Error(BadDrawing("Glossy shininess must be at least 1"))
      }
    }
    VData("Toon", [color, VInt(bands)]) -> {
      use c <- result.try(to_color(color))
      case bands >= 2 {
        True -> Ok(Toon(c, int.to_float(bands)))
        False -> Error(BadDrawing("Toon bands must be at least 2"))
      }
    }
    _ -> Error(BadDrawing("expected a material: Matte, Glossy, Metal, or Toon"))
  }
}

fn to_point(v: Value) -> Result(Point, EvalError) {
  case v {
    VData("Point", [VInt(x), VInt(y)]) ->
      Ok(Point(int.to_float(x), int.to_float(y)))
    _ -> Error(BadDrawing("expected a Point"))
  }
}

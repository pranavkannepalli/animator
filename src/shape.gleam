//// The drawing Path types produced by the evaluator and rendered by the
//// animator.
////
//// The canvas maps a 1000-wide box centred on the origin onto its full size, and
//// x, y, and thickness are all in those units.

/// A point in world coordinates.
pub type Point {
  Point(x: Float, y: Float)
}

/// A color with each channel from 0 to 255.
pub type Color {
  Rgb(r: Float, g: Float, b: Float)
}

/// A point in 3D: x right, y down, z away from the viewer.
pub type Vec3 {
  Vec3(x: Float, y: Float, z: Float)
}

pub type Material {
  Matte(color: Color)
  Glossy(color: Color, shininess: Float)
  Metal(color: Color)
  Toon(color: Color, bands: Float)
}

pub type Shape {
  Line(start: Point, end: Point)
  Bezier(p0: Point, p1: Point, p2: Point, p3: Point)
  Colored(shape: Shape, color: Color)
  GradientTriangle(
    a: Point,
    b: Point,
    c: Point,
    ca: Color,
    cb: Color,
    cc: Color,
  )
  Face(a: Vec3, b: Vec3, c: Vec3, material: Material)
}

pub type Path {
  // start and end are the times (in tenths of a second) between which the path is
  // drawn: the reveal runs linearly from nothing at start to the complete shape at
  // end. A path with end <= start appears complete the moment it starts.
  Path(shape: Shape, start: Float, end: Float, thickness: Float)
}

// Sphere demo: a shaded 3D sphere with three materials, built top to bottom.
// Gold metal, glossy blue and pink toon each cover a 120 degree wedge.
// shape_slider spins the sphere about the y axis (0 to 100 is one full turn),
// so drag it to turn each material into the light.
// Two ribbons orbit the sphere once it is finished.
fn draw(shape_slider: Int) -> List(Path) {
  list.flatten([
    backdrop(),
    sphere(0, 12, 24, shape_slider * 36 / 10),
    ribbons()
  ])
}

fn backdrop() -> List(Path) {
  let a = Point(-480, -480)
  let b = Point(480, -480)
  let c = Point(480, 480)
  let d = Point(-480, 480)
  let navy = Rgb(10, 20, 60)
  let purple = Rgb(70, 30, 90)
  let teal = Rgb(20, 80, 90)
  [
    Path(GradientTriangle(a, b, c, navy, purple, teal), 0, 0, 1),
    Path(GradientTriangle(a, c, d, navy, teal, purple), 0, 0, 1)
  ]
}

fn ribbons() -> List(Path) {
  [
    Path(Colored(Bezier(Point(-450, 150), Point(-200, -450), Point(250, 450), Point(450, -150)), Rgb(255, 200, 120)), 50, 70, 4),
    Path(Colored(Bezier(Point(450, 200), Point(200, 450), Point(-250, -450), Point(-450, -100)), Rgb(120, 220, 255)), 50, 70, 4)
  ]
}

fn sphere(i: Int, n: Int, segs: Int, rot: Int) -> List(Path) {
  case i == n {
    True -> []
    False -> list.append(band(i, n, 0, segs, rot), sphere(i + 1, n, segs, rot))
  }
}

fn band(i: Int, n: Int, j: Int, segs: Int, rot: Int) -> List(Path) {
  case j == segs {
    True -> []
    False -> {
      let lat0 = -90 + i * 180 / n
      let lat1 = -90 + { i + 1 } * 180 / n
      let lon0 = j * 360 / segs + rot
      let lon1 = { j + 1 } * 360 / segs + rot
      let a = vtx(lat0, lon0)
      let b = vtx(lat0, lon1)
      let c = vtx(lat1, lon1)
      let d = vtx(lat1, lon0)
      let m = material(j, segs)
      [
        Path(Face(a, b, c, m), i * 4, i * 4 + 6, 1),
        Path(Face(a, c, d, m), i * 4, i * 4 + 6, 1),
        ..band(i, n, j + 1, segs, rot)
      ]
    }
  }
}

fn vtx(lat: Int, lon: Int) -> Vec3 {
  let r = cos(lat, 300)
  Vec3(r * sin(lon, 1000) / 1000, sin(lat, 300), r * cos(lon, 1000) / 1000)
}

fn material(j: Int, segs: Int) {
  case j * 3 / segs {
    0 -> Metal(Rgb(220, 180, 90))
    1 -> Glossy(Rgb(60, 120, 230), 40)
    _ -> Toon(Rgb(230, 80, 120), 4)
  }
}

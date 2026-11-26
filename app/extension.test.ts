import { describe, expect, test } from "vitest";
import { runSource } from "./interpreter";

function draw(body: string) {
  return runSource(50, `fn draw(s: Int) -> List(Path) {\n${body}\n}\n`);
}

const C = "Rgb(10, 20, 30)";
const P = "Point(1, 2)";
const V = "Vec3(1, 2, 3)";

describe("ext language surface", () => {
  test("ext sin and cos", () => {
    const x = (e: string) => {
      const r = draw(`[Path(Line(Point(${e}, 0), Point(0, 0)), 0, 1, 1)]`);
      if (!r.ok) throw new Error(r.error);
      const shape = r.paths[0].shape;
      if (shape.kind !== "line") throw new Error("not a line");
      return shape.start.x;
    };
    expect(x("sin(30, 1000)")).toBe(500);
    expect(x("cos(60, 1000)")).toBe(500);
    expect(x("sin(-90, 7)")).toBe(-7);
    expect(x("cos(0, 1000)")).toBe(1000);
    expect(Object.is(x("sin(0, 5)"), 0)).toBe(true);
  });

  test("ext converts every new shape", () => {
    const r = draw(`[
      Path(Line(${P}, ${P}), 0, 1, 1),
      Path(Bezier(${P}, ${P}, ${P}, ${P}), 0, 1, 1),
      Path(Colored(Line(${P}, ${P}), ${C}), 0, 1, 1),
      Path(GradientTriangle(${P}, ${P}, ${P}, ${C}, ${C}, ${C}), 0, 1, 1),
      Path(Face(${V}, ${V}, ${V}, Toon(${C}, 3)), 0, 1, 1),
    ]`);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.paths.map((p) => p.shape.kind)).toEqual([
      "line",
      "bezier",
      "colored",
      "gradient",
      "face",
    ]);
    const face = r.paths[4].shape;
    if (face.kind === "face") {
      expect(face.material).toEqual({
        kind: "toon",
        color: { r: 10, g: 20, b: 30 },
        bands: 3,
      });
      expect(face.corners[0]).toEqual({ x: 1, y: 2, z: 3 });
    }
  });

  test("ext converts every material", () => {
    const r = draw(`[
      Path(Face(${V}, ${V}, ${V}, Matte(${C})), 0, 1, 1),
      Path(Face(${V}, ${V}, ${V}, Glossy(${C}, 8)), 0, 1, 1),
      Path(Face(${V}, ${V}, ${V}, Metal(${C})), 0, 1, 1),
    ]`);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const kinds = r.paths.map((p) =>
      p.shape.kind === "face" ? p.shape.material.kind : "?",
    );
    expect(kinds).toEqual(["matte", "glossy", "metal"]);
  });

  test("ext rejects bad colors", () => {
    for (const c of ["Rgb(256, 0, 0)", "Rgb(0, -1, 0)"]) {
      const r = draw(`[Path(Colored(Line(${P}, ${P}), ${c}), 0, 1, 1)]`);
      expect(r.ok).toBe(false);
      if (!r.ok)
        expect(r.error).toContain("Rgb channels must be from 0 to 255");
    }
  });

  test("ext rejects bad materials", () => {
    const f = (m: string) =>
      draw(`[Path(Face(${V}, ${V}, ${V}, ${m}), 0, 1, 1)]`);
    const a = f(`Glossy(${C}, 0)`);
    expect(a.ok).toBe(false);
    if (!a.ok) expect(a.error).toContain("shininess");
    const b = f(`Toon(${C}, 1)`);
    expect(b.ok).toBe(false);
    if (!b.ok) expect(b.error).toContain("bands");
  });

  test("ext Colored only wraps lines and curves", () => {
    const r = draw(
      `[Path(Colored(GradientTriangle(${P}, ${P}, ${P}, ${C}, ${C}, ${C}), ${C}), 0, 1, 1)]`,
    );
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain("Colored");
  });

  test("ext existing drawings unchanged", () => {
    const r = runSource(
      50,
      "fn draw(shape_slider: Int) -> List(Path) {\n  [Path(Line(Point(0, 0), Point(100, 100)), 0, 10, 2)]\n}\n",
    );
    expect(r.ok).toBe(true);
    if (r.ok)
      expect(r.paths[0].shape).toEqual({
        kind: "line",
        start: { x: 0, y: 0 },
        end: { x: 100, y: 100 },
      });
  });
});

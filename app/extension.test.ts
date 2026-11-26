import { describe, expect, test } from "vitest";
import { runSource } from "./interpreter";
import { sampleBezier } from "./curves";
import { renderPath, renderDrawing } from "./render";
import { rasterizeTriangle } from "./raster";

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

describe("ext curves and strokes", () => {
  const A = { x: 0, y: 0 };
  const B = { x: 10, y: 400 };
  const C2 = { x: 300, y: -200 };
  const D = { x: 320, y: 50 };

  test("ext bezier endpoints and count", () => {
    const pts = sampleBezier(A, B, C2, D);
    expect(pts.length).toBe(65);
    expect(pts[0]).toEqual(A);
    expect(pts[64]).toEqual(D);
  });

  test("ext bezier even spacing", () => {
    const pts = sampleBezier(A, B, C2, D);
    const lens = pts.slice(1).map((q, i) => Math.hypot(q.x - pts[i].x, q.y - pts[i].y));
    expect(Math.max(...lens) / Math.min(...lens)).toBeLessThan(1.05);
  });

  test("ext colored stroke color", () => {
    const item = renderPath(
      {
        shape: {
          kind: "colored",
          shape: { kind: "line", start: A, end: D },
          color: { r: 255, g: 0, b: 0 },
        },
        start: 0,
        end: 1,
        thickness: 1,
      },
      "hsl(0, 0%, 0%)",
    );
    expect(item.kind).toBe("stroke");
    if (item.kind === "stroke") expect(item.color).toBe("rgb(255, 0, 0)");
  });

  test("ext straight bezier is a line", () => {
    const pts = sampleBezier(
      { x: 0, y: 0 },
      { x: 20, y: 0 },
      { x: 250, y: 0 },
      { x: 300, y: 0 },
    );
    for (const q of pts) expect(q.y).toBe(0);
  });

  test("ext renderDrawing colors lines by index", () => {
    const line = { kind: "line" as const, start: A, end: D };
    const out = renderDrawing([
      { shape: line, start: 0, end: 1, thickness: 1 },
      { shape: line, start: 0, end: 1, thickness: 1 },
    ]);
    expect(out.map((o) => o.kind === "stroke" && o.color)).toEqual([
      "hsl(0, 75%, 65%)",
      "hsl(37, 75%, 65%)",
    ]);
  });
});

describe("ext rasterizer", () => {
  const tri = [
    { x: 0, y: 0 },
    { x: 40, y: 0 },
    { x: 0, y: 40 },
  ] as const;
  const rgb = (w0: number, w1: number, w2: number) =>
    [255 * w0, 255 * w1, 255 * w2] as const;
  const px = (s: NonNullable<ReturnType<typeof rasterizeTriangle>>, x: number, y: number) => {
    const i = ((y - s.y) * s.width + (x - s.x)) * 4;
    return Array.from(s.data.slice(i, i + 4));
  };

  test("ext rasterize corner colors", () => {
    const s = rasterizeTriangle(tri, rgb)!;
    expect(px(s, 1, 1)[0]).toBeGreaterThan(200);
    expect(px(s, 38, 1)[1]).toBeGreaterThan(200);
  });

  test("ext rasterize centroid blend", () => {
    const s = rasterizeTriangle(tri, rgb)!;
    for (const c of px(s, 13, 13).slice(0, 3)) expect(Math.abs(c - 85)).toBeLessThan(15);
  });

  test("ext rasterize winding independent", () => {
    const a = rasterizeTriangle(tri, rgb)!;
    const b = rasterizeTriangle([tri[2], tri[1], tri[0]], (w0, w1, w2) => rgb(w2, w1, w0))!;
    expect(Array.from(b.data)).toEqual(Array.from(a.data));
  });

  test("ext rasterize dilates edges", () => {
    const t1 = [{ x: 3.3, y: 2.2 }, { x: 30.7, y: 4.1 }, { x: 10.2, y: 31.9 }] as const;
    const t2 = [t1[1], t1[2], { x: 35.5, y: 33.3 }] as const;
    const white = () => [255, 255, 255] as const;
    const sprites = [rasterizeTriangle(t1, white)!, rasterizeTriangle(t2, white)!];
    const W = 50;
    const alpha = new Uint8Array(W * W);
    for (const s of sprites)
      for (let y = 0; y < s.height; y++)
        for (let x = 0; x < s.width; x++)
          if (s.data[(y * s.width + x) * 4 + 3] > 0) alpha[(y + s.y) * W + x + s.x] = 255;
    const [a, b] = [t1[1], t1[2]];
    let checked = 0;
    for (let y = 0; y < W; y++)
      for (let x = 0; x < W; x++) {
        const cx = x + 0.5, cy = y + 0.5;
        const cross = (b.x - a.x) * (cy - a.y) - (b.y - a.y) * (cx - a.x);
        const len = Math.hypot(b.x - a.x, b.y - a.y);
        const along = ((cx - a.x) * (b.x - a.x) + (cy - a.y) * (b.y - a.y)) / (len * len);
        if (Math.abs(cross) / len < 0.5 && along > 0.05 && along < 0.95) {
          checked++;
          expect(alpha[y * W + x]).toBe(255);
        }
      }
    expect(checked).toBeGreaterThan(10);
  });

  test("ext rasterize skips degenerate triangles", () => {
    const flat = [{ x: 0, y: 0 }, { x: 5, y: 5 }, { x: 10, y: 10 }] as const;
    expect(rasterizeTriangle(flat, rgb)).toBeNull();
    expect(rasterizeTriangle([tri[0], tri[1], { x: NaN, y: 3 }], rgb)).toBeNull();
  });

  test("ext gradient renders as a fill", () => {
    const g = {
      kind: "gradient" as const,
      corners: tri,
      colors: [{ r: 255, g: 0, b: 0 }, { r: 0, g: 255, b: 0 }, { r: 0, g: 0, b: 255 }] as const,
    };
    const out = renderPath({ shape: g, start: 1, end: 3, thickness: 1 }, "x");
    if (out.kind !== "fill") throw new Error("expected fill");
    expect(out.layer).toBe("2d");
    expect(out.depth).toBe(0);
    expect(out.shade(0.5, 0.5, 0)).toEqual([127.5, 127.5, 0]);
    expect(renderDrawing([{ shape: g, start: 0, end: 1, thickness: 1 }])[0].kind).toBe("fill");
  });
});

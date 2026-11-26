import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import App from "./App";
import { runSource } from "./interpreter";
import { sampleBezier } from "./curves";
import { renderPath, renderDrawing } from "./render";
import { rasterizeTriangle } from "./raster";
import { takeWithinBudget } from "./budget";
import {
  CAMERA_DISTANCE,
  LIGHT,
  project,
  renderFaces,
  shadeMaterial,
  vertexNormals,
} from "./three";
import type { Face, Material, Vec3 } from "./shape";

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

describe("ext 3d", () => {
  const white = { r: 255, g: 255, b: 255 };
  const gold = { r: 255, g: 200, b: 60 };
  const norm = (v: Vec3): Vec3 => {
    const l = Math.hypot(v.x, v.y, v.z);
    return { x: v.x / l, y: v.y / l, z: v.z / l };
  };
  const dot = (a: Vec3, b: Vec3) => a.x * b.x + a.y * b.y + a.z * b.z;
  const toEye: Vec3 = { x: 0, y: 0, z: -1 };
  const lum = (c: readonly number[]) => (c[0] + c[1] + c[2]) / 3;
  const matte: Material = { kind: "matte", color: white };

  function sphere(mat: Material, rows = 12, cols = 24, r = 300): Face[] {
    const pt = (i: number, j: number): Vec3 => {
      const th = (Math.PI * i) / rows;
      const ph = (2 * Math.PI * j) / cols;
      return {
        x: Math.round(r * Math.sin(th) * Math.cos(ph)),
        y: Math.round(-r * Math.cos(th)),
        z: Math.round(r * Math.sin(th) * Math.sin(ph)),
      };
    };
    const out: Face[] = [];
    for (let i = 0; i < rows; i++)
      for (let j = 0; j < cols; j++) {
        const a = pt(i, j), b = pt(i, j + 1), c = pt(i + 1, j + 1), d = pt(i + 1, j);
        out.push({ kind: "face", corners: [a, b, c], material: mat });
        out.push({ kind: "face", corners: [a, c, d], material: mat });
      }
    return out;
  }

  test("ext project center and perspective", () => {
    expect(CAMERA_DISTANCE).toBe(1500);
    const c = project({ x: 0, y: 0, z: 0 })!;
    expect(c.point.x).toBeCloseTo(0);
    expect(c.point.y).toBeCloseTo(0);
    const near = project({ x: 100, y: 0, z: 0 })!;
    const far = project({ x: 100, y: 0, z: 1500 })!;
    expect(far.point.x).toBeCloseTo(near.point.x / 2);
    expect(far.depth).toBe(1500);
    expect(project({ x: 0, y: 0, z: -1500 })).toBeNull();
  });

  test("ext faces behind the camera are dropped", () => {
    const f: Face = {
      kind: "face",
      corners: [{ x: 0, y: 0, z: -1600 }, { x: 100, y: 0, z: 0 }, { x: 0, y: 100, z: 0 }],
      material: matte,
    };
    expect(renderFaces([{ face: f, start: 0, end: 1 }])).toEqual([]);
  });

  test("ext normals ignore winding", () => {
    const v = [
      { x: 100, y: 0, z: 0 }, { x: -100, y: 0, z: 0 },
      { x: 0, y: 100, z: 0 }, { x: 0, y: -100, z: 0 },
      { x: 0, y: 0, z: 100 }, { x: 0, y: 0, z: -100 },
    ];
    const tris: [number, number, number][] = [];
    for (const sx of [0, 1]) for (const sy of [2, 3]) for (const sz of [4, 5]) tris.push([sx, sy, sz]);
    const mk = (flip: boolean): Face[] =>
      tris.map((t, i) => {
        const c = t.map((k) => v[k]) as [Vec3, Vec3, Vec3];
        if (flip && i === 3) c.reverse();
        return { kind: "face", corners: c, material: matte };
      });
    const a = vertexNormals(mk(false));
    const b = vertexNormals(mk(true));
    expect(a.length).toBe(8);
    a.forEach((fa, i) => {
      const fb = b[i]!;
      const corners = mk(false)[i].corners;
      const c = norm({
        x: corners[0].x + corners[1].x + corners[2].x,
        y: corners[0].y + corners[1].y + corners[2].y,
        z: corners[0].z + corners[1].z + corners[2].z,
      });
      // Flipped face lists its corners in reverse; compare by position.
      const flipped = mk(true)[i].corners;
      for (let k = 0; k < 3; k++) {
        const n = fa!.normals[k];
        const m = fb.normals[flipped.indexOf(corners[k])];
        expect(m.x).toBeCloseTo(n.x);
        expect(m.y).toBeCloseTo(n.y);
        expect(m.z).toBeCloseTo(n.z);
        expect(dot(n, c)).toBeGreaterThan(0.99);
      }
    });
  });

  test("ext matte lit vs unlit", () => {
    const lit = shadeMaterial(matte, LIGHT, toEye);
    const unlit = shadeMaterial(matte, { x: -LIGHT.x, y: -LIGHT.y, z: -LIGHT.z }, toEye);
    expect(lum(lit)).toBeGreaterThan(lum(unlit));
    for (const c of unlit) expect(c).toBeCloseTo(0.15 * 255, 0);
  });

  test("ext glossy highlight", () => {
    const h = norm({ x: LIGHT.x + toEye.x, y: LIGHT.y + toEye.y, z: LIGHT.z + toEye.z });
    const g = shadeMaterial({ kind: "glossy", color: { r: 80, g: 80, b: 80 }, shininess: 20 }, h, toEye);
    const m = shadeMaterial({ kind: "matte", color: { r: 80, g: 80, b: 80 } }, h, toEye);
    for (let i = 0; i < 3; i++) expect(g[i] - m[i]).toBeGreaterThan(100);
  });

  test("ext metal is not matte", () => {
    // Normals perpendicular to LIGHT (equal n.L = 0), one facing up, one down,
    // both facing the eye.
    const n1 = norm({ x: 0.7, y: -0.3, z: -0.18 });
    const n2 = norm({ x: 0, y: 0.6, z: -0.8 });
    const target = 0;
    expect(dot(n2, LIGHT)).toBeCloseTo(target, 1);
    expect(n1.y).toBeLessThan(0);
    expect(n2.y).toBeGreaterThan(0);
    const e: Vec3 = { x: 0, y: 0, z: -1 };
    const metal: Material = { kind: "metal", color: gold };
    const mattes = { kind: "matte" as const, color: gold };
    expect(Math.abs(lum(shadeMaterial(metal, n1, e)) - lum(shadeMaterial(metal, n2, e)))).toBeGreaterThan(40);
    expect(Math.abs(lum(shadeMaterial(mattes, n1, e)) - lum(shadeMaterial(mattes, n2, e)))).toBeLessThan(1);
  });

  test("ext toon bands", () => {
    const bands = 3;
    const seen = new Set<string>();
    for (let i = 0; i <= 100; i++) {
      const t = (Math.PI * i) / 100;
      // sweep from lit (along LIGHT) to unlit, staying facing the eye mostly
      const n = norm({
        x: LIGHT.x * Math.cos(t) + 0.0,
        y: LIGHT.y * Math.cos(t) - Math.sin(t) * 0.3,
        z: LIGHT.z * Math.cos(t) + Math.sin(t) * 0.0 - 0.01,
      });
      seen.add(shadeMaterial({ kind: "toon", color: gold, bands }, n, toEye).join(","));
    }
    expect(seen.size).toBeLessThanOrEqual(bands + 1);
    expect(seen.size).toBeGreaterThan(1);
  });

  test("ext sphere back faces culled", () => {
    const faces = sphere(matte);
    const out = renderFaces(faces.map((face) => ({ face, start: 0, end: 1 })));
    expect(out.length).toBeLessThan(faces.length * 0.6);
    expect(out.length).toBeGreaterThan(0);
    for (let i = 1; i < out.length; i++) expect(out[i].depth).toBeLessThanOrEqual(out[i - 1].depth);
    expect(out.every((o) => o.layer === "3d")).toBe(true);
    const px = out[0].shade(1 / 3, 1 / 3, 1 / 3);
    expect(px.every((c) => Number.isFinite(c) && c >= 0 && c <= 255)).toBe(true);
  });

  test("ext renderDrawing places 3d group at first face", () => {
    const fs = sphere(matte, 4, 8).slice(0, 6);
    const line = { kind: "line" as const, start: { x: 0, y: 0 }, end: { x: 5, y: 5 } };
    const paths = [
      { shape: line, start: 0, end: 1, thickness: 1 },
      ...fs.map((f) => ({ shape: f, start: 0, end: 1, thickness: 1 })),
      { shape: line, start: 0, end: 1, thickness: 1 },
    ];
    const out = renderDrawing(paths);
    expect(out[0].kind).toBe("stroke");
    expect(out[out.length - 1].kind).toBe("stroke");
    expect(out.slice(1, -1).every((o) => o.kind === "fill")).toBe(true);
  });

  test("ext single triangle visible in either winding", () => {
    const p: Vec3[] = [{ x: 0, y: 0, z: 0 }, { x: 100, y: 0, z: 0 }, { x: 0, y: 100, z: 0 }];
    const mk = (c: Vec3[]): Face => ({ kind: "face", corners: c as [Vec3, Vec3, Vec3], material: matte });
    const a = renderFaces([{ face: mk(p), start: 0, end: 1 }]);
    const b = renderFaces([{ face: mk([p[2], p[1], p[0]]), start: 0, end: 1 }]);
    expect(a.length).toBe(1);
    expect(b.length).toBe(1);
    expect(a[0].shade(1 / 3, 1 / 3, 1 / 3)).toEqual(b[0].shade(1 / 3, 1 / 3, 1 / 3));
  });

  test("ext separate objects keep outward normals", () => {
    const oct = (cx: number): Face[] => {
      const v = (x: number, y: number, z: number): Vec3 => ({ x: cx + x, y, z });
      const ax = [v(100, 0, 0), v(-100, 0, 0)], ay = [v(0, 100, 0), v(0, -100, 0)], az = [v(0, 0, 100), v(0, 0, -100)];
      const out: Face[] = [];
      for (const x of ax) for (const y of ay) for (const z of az)
        out.push({ kind: "face", corners: [x, y, z], material: matte });
      return out;
    };
    const fs = [...oct(-300), ...oct(300)];
    const ns = vertexNormals(fs);
    expect(ns.length).toBe(16);
    ns.forEach((fn, i) => {
      const cs = fs[i].corners;
      const cx = cs[0].x < 0 ? -300 : 300;
      const out = { x: (cs[0].x + cs[1].x + cs[2].x) / 3 - cx, y: (cs[0].y + cs[1].y + cs[2].y) / 3, z: (cs[0].z + cs[1].z + cs[2].z) / 3 };
      for (const n of fn!.normals) expect(dot(n, out)).toBeGreaterThan(0);
    });
  });

  // Deterministic pseudo-random bits for mixed winding.
  function rng(seed: number) {
    let x = seed;
    return () => {
      x = (x * 1103515245 + 12345) % 2147483648;
      return x / 2147483648;
    };
  }
  const tri = (a: Vec3, b: Vec3, c: Vec3, flip: boolean): Face => ({
    kind: "face",
    corners: flip ? [c, b, a] : [a, b, c],
    material: matte,
  });
  const close = (p: readonly number[], q: readonly number[], tol: number) => {
    for (let i = 0; i < 3; i++) expect(Math.abs(p[i] - q[i])).toBeLessThanOrEqual(tol);
  };
  /** Shade of fill `f` at the corner whose position is `v`. */
  const shadeAt = (fill: ReturnType<typeof renderFaces>[number], face: Face, v: Vec3) => {
    const k = face.corners.findIndex((c) => c.x === v.x && c.y === v.y && c.z === v.z);
    expect(k).toBeGreaterThanOrEqual(0);
    return fill.shade(k === 0 ? 1 : 0, k === 1 ? 1 : 0, k === 2 ? 1 : 0);
  };
  const tagged = (fs: Face[]) => fs.map((face, i) => ({ face, start: i, end: i + 1 }));

  // 10x10 cells, z = round(100 sin(0.9 i)) along x, 60-unit grid centred at 0.
  function waveSheet(): { faces: Face[]; at: (i: number, j: number) => Vec3; cell: (i: number, j: number) => [number, number] } {
    const r = rng(61);
    const at = (i: number, j: number): Vec3 => ({ x: (i - 5) * 60, y: (j - 5) * 60, z: Math.round(100 * Math.sin(0.9 * i)) });
    const faces: Face[] = [];
    for (let i = 0; i < 10; i++)
      for (let j = 0; j < 10; j++) {
        faces.push(tri(at(i, j), at(i + 1, j), at(i + 1, j + 1), r() < 0.5));
        faces.push(tri(at(i, j), at(i + 1, j + 1), at(i, j + 1), r() < 0.5));
      }
    return { faces, at, cell: (i, j) => [2 * (10 * i + j), 2 * (10 * i + j) + 1] };
  }

  test("ext wave sheet keeps all faces", () => {
    const { faces } = waveSheet();
    expect(renderFaces(tagged(faces)).length).toBe(200);
  });

  test("ext wave sheet shading is continuous", () => {
    // Column slopes in degrees: 52, 18, -42, -55, -42, 19, 53, 52, 17, -43. Each
    // pair below is on the same side of a crest (less than 50 degrees apart, e.g.
    // columns 3 and 4 both descend), so the shade at shared vertices must match.
    const { faces, at, cell } = waveSheet();
    const out = renderFaces(tagged(faces));
    const fill = (k: number) => {
      const f = out.find((o) => o.start === k);
      expect(f).toBeDefined();
      return f!;
    };
    for (const i of [0, 2, 3, 6, 7])
      for (let j = 0; j < 10; j++) {
        const left = cell(i, j)[0]; // corners (i,j) (i+1,j) (i+1,j+1)
        const right = cell(i + 1, j)[1]; // corners (i+1,j) (i+2,j+1) (i+1,j+1)
        for (const v of [at(i + 1, j), at(i + 1, j + 1)])
          close(shadeAt(fill(left), faces[left], v), shadeAt(fill(right), faces[right], v), 2);
      }
  });

  test("ext cube faces are flat", () => {
    const r = rng(7);
    const v = (x: number, y: number, z: number): Vec3 => ({ x: 100 * x, y: 100 * y, z: 100 * z });
    const quads: Vec3[][] = [
      [v(-1, -1, -1), v(1, -1, -1), v(1, 1, -1), v(-1, 1, -1)], // -z, toward the viewer
      [v(-1, -1, 1), v(1, -1, 1), v(1, 1, 1), v(-1, 1, 1)],
      [v(-1, -1, -1), v(-1, 1, -1), v(-1, 1, 1), v(-1, -1, 1)],
      [v(1, -1, -1), v(1, 1, -1), v(1, 1, 1), v(1, -1, 1)],
      [v(-1, -1, -1), v(1, -1, -1), v(1, -1, 1), v(-1, -1, 1)],
      [v(-1, 1, -1), v(1, 1, -1), v(1, 1, 1), v(-1, 1, 1)],
    ];
    const faces: Face[] = [];
    for (const [a, b, c, d] of quads) {
      faces.push(tri(a, b, c, r() < 0.5));
      faces.push(tri(a, c, d, r() < 0.5));
    }
    const out = renderFaces(tagged(faces));
    expect(out.length).toBeGreaterThanOrEqual(2);
    expect(out.length).toBeLessThanOrEqual(6);
    for (const k of [0, 1]) {
      const f = out.find((o) => o.start === k)!;
      expect(f).toBeDefined();
      const s = [f.shade(1, 0, 0), f.shade(0, 1, 0), f.shade(0, 0, 1)];
      close(s[0], s[1], 3);
      close(s[0], s[2], 3);
    }
  });

  test("ext sphere stays smooth", () => {
    const faces = sphere(matte);
    const out = renderFaces(tagged(faces));
    // Row 6, column 20: faces [a,b,c] and [a,c,d] share the edge a-c.
    const k = 2 * (6 * 24 + 20);
    const p = out.find((o) => o.start === k)!;
    const q = out.find((o) => o.start === k + 1)!;
    expect(p).toBeDefined();
    expect(q).toBeDefined();
    for (const vtx of [faces[k].corners[0], faces[k].corners[2]])
      close(shadeAt(p, faces[k], vtx), shadeAt(q, faces[k + 1], vtx), 2);
  });

  test("ext rasterize clamps to bounds", () => {
    const s = rasterizeTriangle(
      [{ x: -1e5, y: -1e5 }, { x: 1e5, y: -1e5 }, { x: 0, y: 1e5 }],
      () => [1, 2, 3],
      0.75,
      { width: 50, height: 50 },
    )!;
    expect(s.width).toBeLessThanOrEqual(50);
    expect(s.height).toBeLessThanOrEqual(50);
  });
});

test("ext reference lists new built-ins", () => {
  const page = renderToStaticMarkup(createElement(App));
  for (const sig of [
    "Bezier(",
    "GradientTriangle(",
    "Face(",
    "Metal(",
    "sin(",
  ]) {
    expect(page, `The built-in reference should list ${sig}`).toContain(sig);
  }
});

describe("ext sprite budget", () => {
  test("ext sprite budget stops after budget", () => {
    expect(takeWithinBudget([3, 3, 3, 3], (c) => c, 8)).toBe(3);
    expect(takeWithinBudget([20], (c) => c, 8)).toBe(1);
    expect(takeWithinBudget([], (c: number) => c, 8)).toBe(0);
  });
});

describe("ext demo", () => {
  test("ext demo sphere evaluates", () => {
    const src = readFileSync(new URL("../demo/sphere.gleam", import.meta.url), "utf8");
    for (const slider of [0, 100]) {
      const r = runSource(slider, src);
      expect(r.ok, r.ok ? "" : r.error).toBe(true);
      if (!r.ok) continue;
      const count = (k: string) => r.paths.filter((p) => p.shape.kind === k).length;
      expect(count("face")).toBe(576);
      expect(count("gradient")).toBe(2);
      expect(count("colored")).toBe(2);
      const fills = renderDrawing(r.paths).filter((o) => o.kind === "fill");
      // 2 gradients plus the sphere's front faces (192 of its 528 non-degenerate
      // faces face the perspective eye; back faces of a closed mesh are culled).
      expect(fills.length).toBeGreaterThanOrEqual(150);
      expect(fills.length).toBeLessThan(2 + 576 * 0.6);
    }
  });
});

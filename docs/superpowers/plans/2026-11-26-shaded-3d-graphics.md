# Shaded 3D Graphics Extension Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let draw functions produce colored lines, Bézier curves, barycentric gradient triangles, and lit 3D triangles (matte / glossy / metal / toon materials), with `sin`/`cos` built-ins, so a user can write a shaded 3D sphere that builds band by band.

**Architecture:** New `Shape` variants and helper record types are added in Gleam (`shape.gleam`, the `constructors` table in `evaluator.gleam`, conversion in `drawing.gleam`). `interpreter.ts` converts them to TypeScript shapes. A new `renderDrawing` in `render.ts` turns a whole drawing into render items: strokes (polylines, as today) and fills (a screen triangle plus a per-pixel `shade(w0, w1, w2)` function). 3D work (projection, welded vertex normals, lighting) lives in `app/three.ts`; per-pixel barycentric rasterization lives in `app/raster.ts`; `canvas.ts` caches each fill as a sprite and reveals it over its time window.

**Tech Stack:** Gleam 1.19 (JavaScript target) with a JS FFI file, TypeScript, React 19, Canvas 2D, Vitest.

**Spec:** `extension.txt` (the user's description) plus the design agreed in conversation, summarized in Global Constraints.

## Global Constraints

- Do not change anything in `test/`. Do not change the fields of `Point`, `Line`, or `Path` (Gleam or TS). Extend only by adding new `Shape` variants and new record types.
- Keep the names and arguments of every existing function and type in `src/evaluator.gleam`, `parser.gleam`, `builtins.gleam`, `errors.gleam`, `limits.gleam`, `mutable_dict.gleam`; `gleam test -- q1` must keep compiling. In `evaluator.gleam`, add rows to `constructors` only (AGENTS.md: the student writes the evaluator's core logic).
- Keep `App` as the default export of `app/App.tsx`, keep `renderPath(path, color)` exported from `app/render.ts`, keep the `data-test-id`s `shape-slider`, `speed-slider`, `drawing-select`, and `<canvas id="animation-canvas">`.
- Do not add the sphere demo to `app/examples.ts`: Problem 14's video must use a draw function that is not in that file. The demo goes in `docs/extension-demo.gleam`.
- New language surface, exactly:
  - `Rgb(r, g, b)` with each channel an Int in [0, 255]
  - `Colored(shape, color)`: `shape` is a `Line` or `Bezier`, `color` an `Rgb`
  - `Bezier(p0, p1, p2, p3)`: four `Point`s, a cubic Bézier
  - `GradientTriangle(a, b, c, ca, cb, cc)`: three `Point`s, three `Rgb`s
  - `Vec3(x, y, z)`: Ints; x right, y down (as for `Point`), z away from the viewer
  - `Face(a, b, c, material)`: three `Vec3`s and a material
  - Materials: `Matte(color)`, `Glossy(color, shininess)` (shininess Int ≥ 1), `Metal(color)`, `Toon(color, bands)` (bands Int ≥ 2)
  - Built-ins `sin(degrees, scale)` and `cos(degrees, scale)`, each returning `round(scale * sin/cos(degrees°))` as an Int
- Invalid uses of the new shapes produce a `BadDrawing` error with a message naming the problem (e.g. `"Rgb channels must be from 0 to 255"`). The app already shows such errors in its red error box.
- There is no git repository: in place of commits, each task ends by running the full check (`npm run check && npm test -- -t "q9|q10|q11|ext"`).

## Review Focus

1. **Seams between neighboring 3D faces.** Adjacent sphere triangles should show no background-colored cracks. Each sprite is rasterized with 0.75 px of dilation (Task 4 test `rasterize dilates edges`).
2. **Inconsistent triangle winding in user code.** The user won't know about winding order. Lighting and culling must not depend on it, so normals are oriented away from the mesh centroid (Task 5 test `normals ignore winding`).
3. **Degenerate input.** Zero-area triangles, or all three corners at one point, must neither crash nor print NaN pixels; they are skipped (Task 4 test `rasterize skips degenerate triangles`).
4. **Points behind or at the camera.** A `Vec3` with z ≤ −(camera distance) would divide by zero or flip the image. Faces with any such corner are dropped (Task 5 test `faces behind the camera are dropped`).
5. **Dragging the shape slider on a large mesh.** Each drag rebuilds all sprites. Sprites must be built lazily, and only for faces whose time has come (Task 6 step), so a 1,000-face sphere stays interactive.

---

## File Structure

| File | Change | Responsibility |
|---|---|---|
| `src/shape.gleam` | modify | Add `Color`, `Vec3`, `Material` types and the new `Shape` variants |
| `src/evaluator.gleam` | modify (table only) | Add constructor rows so the language can build the new records |
| `src/trig_ffi.mjs` | create | `sin_degrees` / `cos_degrees` in JS |
| `src/builtins.gleam` | modify | Register `sin` and `cos` |
| `src/drawing.gleam` | modify | Validate and convert the new values to `Shape` |
| `app/gleam.d.ts` | modify | Declare the new generated accessors |
| `app/shape.ts` | modify | TS types for the new shapes |
| `app/interpreter.ts` | modify | Convert Gleam shapes to TS shapes |
| `app/curves.ts` | create | Bézier sampling with arc-length resampling |
| `app/raster.ts` | create | Barycentric rasterization of one triangle to an RGBA sprite |
| `app/three.ts` | create | Camera projection, welded normals, materials and lighting |
| `app/render.ts` | modify | `RenderItem` types, `renderDrawing(paths)`; `renderPath` remains |
| `app/canvas.ts` | modify | Draw fills: sprite cache, reveal clip, 3D layer ordering |
| `app/App.tsx` | modify | Use `renderDrawing` |
| `app/Editor.tsx` | modify | Reference panel entries for the new built-ins |
| `app/extension.test.ts` | create | Vitest tests for all of the above |
| `vite.config.ts` | modify | Also include `app/**/*.test.{ts,tsx}` |
| `docs/extension-demo.gleam` | create | The sphere demo source to paste into a new drawing |

---

### Task 1: Gleam language surface (types, constructors, sin/cos, conversion)

**Files:**
- Modify: `src/shape.gleam`, `src/evaluator.gleam` (the `constructors` list only), `src/builtins.gleam`, `src/drawing.gleam`, `vite.config.ts`
- Create: `src/trig_ffi.mjs`, `app/extension.test.ts`

**Interfaces:**
- Produces (Gleam, in `shape.gleam`):
  ```gleam
  pub type Color { Rgb(r: Float, g: Float, b: Float) }
  pub type Vec3 { Vec3(x: Float, y: Float, z: Float) }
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
    GradientTriangle(a: Point, b: Point, c: Point, ca: Color, cb: Color, cc: Color)
    Face(a: Vec3, b: Vec3, c: Vec3, material: Material)
  }
  ```
- Produces: constructor rows whose names and field lists match the variants above (`#("Rgb", ["r", "g", "b"])`, …), so `Bezier(...).p0` field access works.
- Produces: built-ins `sin`, `cos` of arity 2 (Int, Int) -> Int.

- [ ] **Step 1: Add `"app/**/*.test.{ts,tsx}"` to `test.include` in `vite.config.ts`, then write failing tests in `app/extension.test.ts`** (all under `describe("ext ...")` so `-t ext` selects them). Each test calls `runSource(50, src)`:
  - `ext sin and cos`: `sin(30, 1000)` → 500, `cos(60, 1000)` → 500, `sin(-90, 7)` → -7, `cos(0, 1000)` → 1000. (Test through a draw that returns `[Path(Line(Point(sin(30, 1000), 0), Point(0, 0)), 0, 1, 1)]` and check `paths[0].shape` start x.)
  - `ext converts every new shape`: one draw that returns a Path of each new kind; assert `ok`, five paths, and `shape.kind` values `["line","bezier","colored","gradient","face"]`.
  - `ext rejects bad colors`: `Rgb(256, 0, 0)` → `ok: false`, error contains `"Rgb channels must be from 0 to 255"`.
  - `ext rejects bad materials`: `Glossy(c, 0)` → error contains `"shininess"`; `Toon(c, 1)` → error contains `"bands"`.
  - `ext Colored only wraps lines and curves`: `Colored(GradientTriangle(...), c)` → error contains `"Colored"`.
  - `ext existing drawings unchanged`: the default `Line` program still gives `{kind:"line", start:{x:0,y:0}, end:{x:100,y:100}}`.
- [ ] **Step 2: Run `npm test -- -t ext`**. Expected: FAIL (`sin` unbound / unrecognized shape).
- [ ] **Step 3: Implement.**
  - `src/trig_ffi.mjs`: `export function sin_degrees(d, s)` / `cos_degrees(d, s)` returning `Math.round(s * Math.sin(d * Math.PI / 180))` (the same with cos), normalizing `-0` to `0`.
  - `builtins.gleam`: `builtin("sin", 2, builtin_sin)` and `builtin("cos", 2, ...)` via `@external(javascript, "./trig_ffi.mjs", "sin_degrees")`. Wrong arguments → `expects("sin", "two ints")`, following `builtin_abs`.
  - `evaluator.gleam`: append rows for `Bezier`, `Colored`, `GradientTriangle`, `Face`, `Rgb`, `Vec3`, `Matte`, `Glossy`, `Metal`, `Toon`.
  - `drawing.gleam`: extend `to_shape`; add `to_color`, `to_vec3`, `to_material`, each returning `Result(_, EvalError)` with `BadDrawing(msg)`. Messages: `"Rgb channels must be from 0 to 255"`, `"Glossy shininess must be at least 1"`, `"Toon bands must be at least 2"`, `"Colored can only color a Line or Bezier"`, `"expected an Rgb color"`, `"expected a Vec3"`, `"expected a material: Matte, Glossy, Metal, or Toon"`.
  - `app/shape.ts`, `app/gleam.d.ts`, `app/interpreter.ts`: add the TS side (Task 2 defines it) so the tests can read `kind`. *Tasks 1 and 2 are both required before the tests pass; do them as one sitting.*
- [ ] **Step 4: Run `gleam build && gleam test -- q1 2>&1 | tail -3` (it compiles and runs), then `npm test -- -t ext`.** Expected: all `ext` tests PASS.

### Task 2: TypeScript shape types and conversion

**Files:** Modify `app/shape.ts`, `app/gleam.d.ts`, `app/interpreter.ts`

**Interfaces:**
- Produces (in `app/shape.ts`; `Point`, `Line`, `Path` unchanged):
  ```ts
  export interface Color { readonly r: number; readonly g: number; readonly b: number } // 0..255
  export interface Vec3 { readonly x: number; readonly y: number; readonly z: number }
  export type Material =
    | { readonly kind: "matte"; readonly color: Color }
    | { readonly kind: "glossy"; readonly color: Color; readonly shininess: number }
    | { readonly kind: "metal"; readonly color: Color }
    | { readonly kind: "toon"; readonly color: Color; readonly bands: number };
  export interface Bezier { readonly kind: "bezier"; readonly p0: Point; readonly p1: Point; readonly p2: Point; readonly p3: Point }
  export interface Colored { readonly kind: "colored"; readonly shape: Line | Bezier; readonly color: Color }
  export interface GradientTriangle { readonly kind: "gradient"; readonly corners: readonly [Point, Point, Point]; readonly colors: readonly [Color, Color, Color] }
  export interface Face { readonly kind: "face"; readonly corners: readonly [Vec3, Vec3, Vec3]; readonly material: Material }
  export type Shape = Line | Bezier | Colored | GradientTriangle | Face;
  ```
- `interpreter.ts` `toShape` dispatches on the generated `Shape$isLine` / `Shape$isBezier` / `Shape$isColored` / `Shape$isGradientTriangle` / `Shape$isFace` and reads fields via `Shape$<Variant>$<field>`, `Color$Rgb$r`, `Vec3$Vec3$x`, `Material$is<Variant>`, `Material$<Variant>$<field>`. Declare each one in `app/gleam.d.ts`, checking the names against `build/dev/javascript/animator_ts/shape.mjs`.

- [ ] **Step 1:** The Task 1 tests are the failing tests for this task too.
- [ ] **Step 2: Implement; run `npm run check`.** Expected: no type errors.
- [ ] **Step 3: Run `npm test -- -t "q9|q10|q11|ext"`.** Expected: PASS.

### Task 3: Bézier sampling and colored strokes

**Files:** Create `app/curves.ts`; modify `app/render.ts`; Test `app/extension.test.ts`

**Interfaces:**
- Produces: `sampleBezier(p0, p1, p2, p3: Point, segments = 64): Point[]`, which returns `segments + 1` points, spaced at equal arc length (sample densely at 512, then resample by cumulative length), first = p0, last = p3.
- Produces in `render.ts`:
  ```ts
  export interface RenderStroke { readonly kind: "stroke"; points; thickness; color: string; start; end }
  export interface RenderFill { readonly kind: "fill"; readonly corners: readonly [Point, Point, Point]; readonly shade: (w0: number, w1: number, w2: number) => readonly [number, number, number]; readonly layer: "2d" | "3d"; readonly depth: number; start; end }
  export type RenderItem = RenderStroke | RenderFill;
  export type RenderPath = RenderItem; // the name canvas.setDrawing already takes
  export function renderDrawing(paths: readonly Path[]): RenderItem[];
  ```
  `renderPath(path, color)` keeps its signature. It returns the stroke for `line`/`bezier`/`colored` (a `colored` stroke uses `rgb(r, g, b)` and ignores `color`), and the fill for `gradient`. `renderDrawing` gives uncolored strokes `hsl((i * 37) % 360, 75%, 65%)` (moved from App) and delegates faces to Task 5.

- [ ] **Step 1: Failing tests:**
  - `ext bezier endpoints and count`: `sampleBezier(A, B, C, D)` has 65 points, `[0]` equals A, `[64]` equals D.
  - `ext bezier even spacing`: for an asymmetric curve, `max(segment length) / min(segment length) < 1.05`.
  - `ext colored stroke color`: `renderPath` of `Colored(Line, Rgb(255,0,0))` → `color === "rgb(255, 0, 0)"`.
  - `ext straight bezier is a line`: control points on the segment (0,0)–(300,0) → every sampled y is 0.
- [ ] **Step 2: Run `npm test -- -t ext`.** Expected: new tests FAIL.
- [ ] **Step 3: Implement as specified.**
- [ ] **Step 4: Run `npm test -- -t ext`.** Expected: PASS.

### Task 4: Barycentric rasterizer and gradient triangles

**Files:** Create `app/raster.ts`; modify `app/render.ts`; Test `app/extension.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export interface Sprite { readonly x: number; readonly y: number; readonly width: number; readonly height: number; readonly data: Uint8ClampedArray } // RGBA, device pixels
  export function rasterizeTriangle(corners: readonly [Point, Point, Point], shade: RenderFill["shade"], dilate = 0.75): Sprite | null
  ```
  `corners` are in device pixels. Return `null` for a triangle with area < 0.5 px² or any non-finite corner.
- Algorithm (the part that isn't obvious): for each pixel center in the integer bounding box (grown by `ceil(dilate)`), compute barycentric weights `w0, w1, w2` from signed edge functions divided by the signed area, which makes the result independent of winding. A pixel is inside when its distance to each edge is ≥ −`dilate`; for edge i that distance is `w_i * 2 * area / |edge i|`. Clamp each weight to ≥ 0 and renormalize so they sum to 1 before calling `shade`. Write alpha 255 inside and 0 outside.
- The `gradient` fill's `shade` is `w0*ca + w1*cb + w2*cc` per channel, with `layer: "2d"` and `depth: 0`.

- [ ] **Step 1: Failing tests:**
  - `ext rasterize corner colors`: triangle (0,0),(40,0),(0,40), shading red/green/blue at the corners. The pixel at (1,1) is > 200 red; the pixel nearest (38,1) is > 200 green.
  - `ext rasterize centroid blend`: on the same triangle, the pixel at the centroid has each channel within 15 of 85.
  - `ext rasterize winding independent`: corners given in reverse order → identical `data`.
  - `ext rasterize dilates edges`: two triangles that share an edge, rasterized into one buffer. No pixel center lying on the shared edge has alpha 0.
  - `ext rasterize skips degenerate triangles`: collinear corners → `null`; a `NaN` corner → `null`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** Expected: PASS.

### Task 5: 3D projection, normals, and materials

**Files:** Create `app/three.ts`; modify `app/render.ts`; Test `app/extension.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export const CAMERA_DISTANCE = 1500; // eye at (0, 0, -1500), looking toward +z
  export const LIGHT: Vec3;            // normalize(-0.5, -0.8, -0.6): up, left, toward the viewer
  export function project(v: Vec3): { readonly point: Point; readonly depth: number } | null; // s = CAMERA_DISTANCE / (CAMERA_DISTANCE + z); point = (x*s, y*s); depth = z; null when CAMERA_DISTANCE + z <= 1
  export function vertexNormals(faces: readonly Face[]): Map<string, Vec3>; // key `${x},${y},${z}`
  export function shadeMaterial(m: Material, normal: Vec3, toEye: Vec3): readonly [number, number, number];
  export function renderFaces(faces: readonly { face: Face; start: number; end: number }[]): RenderFill[];
  ```
- `vertexNormals`: for each face, take the geometric normal `(b−a)×(c−a)`. Flip it if it points toward the centroid of all face corners, so winding doesn't matter. Add it, weighted by area, to each corner's key, then normalize.
- `renderFaces`:
  - Drop a face if any corner's `project` is null.
  - Cull it if all three vertex normals have `dot(n, toEye) < 0`.
  - Give it `layer: "3d"` and `depth` = mean corner z.
  - Its `shade(w0, w1, w2)` interpolates the three vertex normals and positions, normalizes the normal, computes `toEye = normalize(eye − position)`, and returns `shadeMaterial`.
  - Sort the result by `depth` descending (farthest first).
- Materials. Colors are 0..1 inside, ×255 out, clamped. `d = max(0, n·L)`, `h = normalize(L + toEye)`:
  - **Matte:** `color * (0.15 + 0.85 d)`.
  - **Glossy:** Matte, plus `0.6 * max(0, n·h)^shininess` in white.
  - **Metal:** no raytracing. Reflect the view, `r = reflect(−toEye, n)`, and look up a procedural environment `env(r)`:
    - a sky-to-floor gradient by `r.y`: light top (0.9), dark floor (0.08), and a bright horizon band at |r.y| < 0.08;
    - plus a hard "softbox" highlight `1.5 * smoothstep(0.92, 0.97, r·L)`.
    - Fresnel (Schlick) with F0 = color: `F = F0 + (1 − F0)(1 − n·toEye)^5`.
    - Result: `env(r) * F + 0.05 * color * d`.
  - **Toon:** `color * (0.25 + 0.75 * floor(d * bands) / (bands − 1))` capped at 1, then darkened to 20% when `n·toEye < 0.3` (a rim outline).

- [ ] **Step 1: Failing tests:**
  - `ext project center and perspective`: `project({0,0,0}).point` equals (0,0). A point at z = 1500 has half the screen offset of the same point at z = 0.
  - `ext faces behind the camera are dropped`: a face with a corner at z = −1600 → `renderFaces` returns [].
  - `ext normals ignore winding`: a cube or octahedron mesh, with one face's corners reversed, gives the same `vertexNormals` as the consistent mesh, all pointing outward.
  - `ext matte lit vs unlit`: `shadeMaterial(Matte(white), LIGHT, toEye)` is brighter than with `n = −LIGHT`. The unlit one equals the ambient 0.15·255 ≈ 38 per channel.
  - `ext glossy highlight`: with `n = normalize(L + toEye)`, Glossy is brighter than Matte by > 100 on each channel.
  - `ext metal is not matte`: Metal gold at two normals that make the same angle with L, one facing up (n.y < 0) and one down, differ by > 40 in brightness (sky vs floor reflection). Matte gives the same value for both.
  - `ext toon bands`: shading across 100 normals sweeping from lit to unlit gives at most `bands + 1` distinct colors.
  - `ext sphere back faces culled`: a 12 × 24 lat/long sphere at z = 0, radius 300 → `renderFaces` keeps less than 60% of faces, and output depths are non-increasing.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement; make `renderDrawing` collect `face` paths and append `renderFaces(...)` results.**
- [ ] **Step 4: Run.** Expected: PASS.

### Task 6: Canvas drawing of fills; App wiring

**Files:** Modify `app/canvas.ts`, `app/App.tsx`, `app/Editor.tsx` (reference rows)

**Interfaces:**
- Consumes: `RenderItem`, `rasterizeTriangle`, `renderDrawing`.
- `setDrawing(items: ReadonlyArray<RenderItem>)` keeps its name and behavior for strokes.

- [ ] **Step 1: Implement in `canvas.ts`:**
  - **Draw order:** 2D items draw in list order. The whole `"3d"` group draws at the position of the first 3D item, already sorted farthest first by Task 5.
  - **Sprite cache:** each fill's sprite is built lazily the first time `clock >= start`, by mapping world corners to device pixels with the same transform `render()` uses. Keep sprites in an `ImageBitmap`-or-canvas cache keyed by the item. Clear the cache in `setDrawing` and whenever `ensureSize` changes the size.
  - **Reveal:** with `u = penU(p)`, clip to the triangle scaled about its first corner by `u` (`a + u·(corner − a)`), then `drawImage` the sprite with an identity transform. When `u = 1`, draw without the clip.
  - **Pixel art guard:** set `imageSmoothingEnabled = false` for sprite draws.
- [ ] **Step 2:** `App.tsx`: replace the per-path `renderPath(... pathColor(i))` map with `renderDrawing(result.paths)`. Move `pathColor` into `render.ts`. `Editor.tsx`: add reference rows for `sin`, `cos`, `Rgb`, `Colored`, `Bezier`, `GradientTriangle`, `Vec3`, `Face`, and the four materials, each with a one-line description.
- [ ] **Step 3: Run `npm run check && npm test -- -t "q9|q10|q11|ext"`.** Expected: PASS, no type errors.
- [ ] **Step 4: Browser check** (`npm run dev`, headless Playwright 1.64.0 from the scratchpad).
  - Using a new drawing, render one of each 2D shape and screenshot it.
  - Confirm the 4 examples still look as before.
  - Confirm a `Colored(GradientTriangle…)` error shows in the error box.

### Task 7: Sphere demo

**Files:** Create `docs/extension-demo.gleam`

- [ ] **Step 1: Write the demo `draw`.**
  - **Sphere:** a lat/long sphere, radius 300 at z = 0, using `sin`/`cos`. `shape_slider` rotates it about the y axis (0..100 → 0..360°), and bands = 10 + shape_slider / 10.
  - **Timing:** each latitude band's faces get `start = band * 4`, `end = band * 4 + 6`, so the sphere builds top to bottom.
  - **Materials:** the top third `Metal(Rgb(220, 180, 90))` (gold), the middle `Glossy(Rgb(60, 120, 230), 40)`, the bottom `Toon(Rgb(230, 80, 120), 4)`, so one sphere shows all the textures.
  - **Extras:** two `Colored(Bezier(...))` ribbons orbit around it, and a `GradientTriangle` backdrop sits behind it.
  - **Limits:** must run within the interpreter's step and recursion limits (`src/limits.gleam`). If it doesn't, reduce the band count, not the limits.
- [ ] **Step 2: Browser check.**
  - Paste the demo into a new drawing and take screenshots at about 1 s, 3 s and finished.
  - Expected: bands appear top to bottom, the gold band shows a sharp highlight and a sky-to-floor reflection, and no seams show between faces.
  - Drag the shape slider from 0 to 100: it rotates with no visible stutter (Review Focus 5).
- [ ] **Step 3: Final check:** `gleam test -- q1` compiles; `npm test -- -t "q9|q10|q11|ext"` passes; `gleam test -- q12` passes.

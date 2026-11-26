// 3D projection, welded vertex normals, culling and the four materials. Faces
// become RenderFills whose shade() lights each pixel from interpolated normals.

import type { Point, Vec3, Face, Material } from "./shape";
import type { RenderFill } from "./render";

/** The eye sits at (0, 0, -CAMERA_DISTANCE), looking toward +z. */
export const CAMERA_DISTANCE = 1500;

const EYE: Vec3 = { x: 0, y: 0, z: -CAMERA_DISTANCE };

function normalize(x: number, y: number, z: number): Vec3 {
  const l = Math.hypot(x, y, z);
  return l > 0 ? { x: x / l, y: y / l, z: z / l } : { x: 0, y: 0, z: -1 };
}

/** Direction toward the light: up, left, and toward the viewer. */
export const LIGHT: Vec3 = normalize(-0.5, -0.8, -0.6);

export function project(
  v: Vec3,
): { readonly point: Point; readonly depth: number } | null {
  const d = CAMERA_DISTANCE + v.z;
  if (!(d > 1)) return null;
  const s = CAMERA_DISTANCE / d;
  return { point: { x: v.x * s, y: v.y * s }, depth: v.z };
}

const key = (v: Vec3) => `${v.x},${v.y},${v.z}`;

/**
 * Smooth normals welded by position: each face's area-weighted normal is added
 * to its three corners' keys. Faces that share a corner position form a connected
 * component, and each component's normals are oriented away from that component's
 * centroid, so triangle winding in the user's code does not matter. Flat faces,
 * whose orientation is ambiguous, face the eye instead.
 */
export function vertexNormals(faces: readonly Face[]): Map<string, Vec3> {
  // Connected components over welded corner keys (union-find on faces).
  const parent = faces.map((_, i) => i);
  const find = (i: number): number => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]];
      i = parent[i];
    }
    return i;
  };
  const owner = new Map<string, number>();
  faces.forEach((f, i) => {
    for (const p of f.corners) {
      const k = key(p);
      const o = owner.get(k);
      if (o === undefined) owner.set(k, i);
      else parent[find(i)] = find(o);
    }
  });
  const cent = new Map<number, [number, number, number, number]>();
  faces.forEach((f, i) => {
    const r = find(i);
    const c = cent.get(r) ?? [0, 0, 0, 0];
    for (const p of f.corners) {
      c[0] += p.x; c[1] += p.y; c[2] += p.z; c[3]++;
    }
    cent.set(r, c);
  });
  const sums = new Map<string, [number, number, number]>();
  faces.forEach((f, i) => {
    const [a, b, c] = f.corners;
    const ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z;
    const vx = c.x - a.x, vy = c.y - a.y, vz = c.z - a.z;
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz);
    if (len === 0) return;
    const fx = (a.x + b.x + c.x) / 3;
    const fy = (a.y + b.y + c.y) / 3;
    const fz = (a.z + b.z + c.z) / 3;
    const cc = cent.get(find(i))!;
    const mx = fx - cc[0] / cc[3];
    const my = fy - cc[1] / cc[3];
    const mz = fz - cc[2] / cc[3];
    let side = (nx * mx + ny * my + nz * mz) / len; // signed distance outward
    // Flat or centred faces have no meaningful outside: face the eye instead.
    if (Math.abs(side) < 1e-6 * Math.sqrt(len)) {
      side = (nx * (EYE.x - fx) + ny * (EYE.y - fy) + nz * (EYE.z - fz)) / len;
    }
    // Flip if it points toward the centroid (or away from the eye).
    if (side < 0) { nx = -nx; ny = -ny; nz = -nz; }
    for (const p of f.corners) {
      const k = key(p);
      const s = sums.get(k);
      if (s) { s[0] += nx; s[1] += ny; s[2] += nz; }
      else sums.set(k, [nx, ny, nz]);
    }
  });
  const out = new Map<string, Vec3>();
  for (const [k, s] of sums) out.set(k, normalize(s[0], s[1], s[2]));
  return out;
}

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
function smoothstep(a: number, b: number, x: number): number {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}
const out255 = (r: number, g: number, b: number): [number, number, number] => [
  clamp01(r) * 255,
  clamp01(g) * 255,
  clamp01(b) * 255,
];

/** Procedural environment: sky above (y negative), dark floor, horizon glow, softbox. */
const envOut: [number, number, number] = [0, 0, 0];
function env(rx: number, ry: number, rz: number): [number, number, number] {
  // y is down, so up is -ry. Sky 0.9 at the top to floor 0.08 at the bottom.
  const up = -ry;
  const base = 0.08 + (0.9 - 0.08) * smoothstep(-0.6, 0.6, up);
  const horizon = 1 - smoothstep(0.02, 0.08, Math.abs(ry));
  let v = base + (1 - base) * horizon * 0.8;
  const rl = rx * LIGHT.x + ry * LIGHT.y + rz * LIGHT.z;
  v += 1.5 * smoothstep(0.92, 0.97, rl);
  // Slightly cool sky, neutral floor.
  const cool = up > 0 ? 0.08 * up : 0;
  envOut[0] = v * (1 - cool);
  envOut[1] = v * (1 - cool * 0.4);
  envOut[2] = v;
  return envOut; // shared scratch: read before the next call
}

export function shadeMaterial(
  m: Material,
  normal: Vec3,
  toEye: Vec3,
): readonly [number, number, number] {
  const nx = normal.x, ny = normal.y, nz = normal.z;
  const d = Math.max(0, nx * LIGHT.x + ny * LIGHT.y + nz * LIGHT.z);
  const c = m.color;
  const cr = c.r / 255, cg = c.g / 255, cb = c.b / 255;
  const ndv = nx * toEye.x + ny * toEye.y + nz * toEye.z;
  switch (m.kind) {
    case "matte": {
      const k = 0.15 + 0.85 * d;
      return out255(cr * k, cg * k, cb * k);
    }
    case "glossy": {
      const k = 0.15 + 0.85 * d;
      let hx = LIGHT.x + toEye.x, hy = LIGHT.y + toEye.y, hz = LIGHT.z + toEye.z;
      const hl = Math.hypot(hx, hy, hz);
      if (hl > 0) { hx /= hl; hy /= hl; hz /= hl; } else { hx = 0; hy = 0; hz = -1; }
      const s = 0.6 * Math.pow(Math.max(0, nx * hx + ny * hy + nz * hz), m.shininess);
      return out255(cr * k + s, cg * k + s, cb * k + s);
    }
    case "metal": {
      const rx = -toEye.x + 2 * ndv * nx;
      const ry = -toEye.y + 2 * ndv * ny;
      const rz = -toEye.z + 2 * ndv * nz;
      const e = env(rx, ry, rz);
      const f = Math.pow(1 - clamp01(ndv), 5);
      return out255(
        e[0] * (cr + (1 - cr) * f) + 0.05 * cr * d,
        e[1] * (cg + (1 - cg) * f) + 0.05 * cg * d,
        e[2] * (cb + (1 - cb) * f) + 0.05 * cb * d,
      );
    }
    case "toon": {
      const q = Math.min(1, 0.25 + (0.75 * Math.floor(d * m.bands)) / (m.bands - 1));
      const k = ndv < 0.3 ? q * 0.2 : q;
      return out255(cr * k, cg * k, cb * k);
    }
  }
}

/** Project faces into depth-sorted, culled, per-pixel-shaded fills. */
export function renderFaces(
  faces: readonly { face: Face; start: number; end: number }[],
): RenderFill[] {
  const normals = vertexNormals(faces.map((f) => f.face));
  const result: RenderFill[] = [];
  for (const { face, start, end } of faces) {
    const [a, b, c] = face.corners;
    const pa = project(a), pb = project(b), pc = project(c);
    if (!pa || !pb || !pc) continue;
    const pos = face.corners;
    const nrm = pos.map((p) => normals.get(key(p)) ?? normalize(0, 0, -1));
    const eyeDir = pos.map((p) =>
      normalize(EYE.x - p.x, EYE.y - p.y, EYE.z - p.z),
    );
    let facing = false;
    for (let i = 0; i < 3; i++) {
      const n = nrm[i], e = eyeDir[i];
      if (n.x * e.x + n.y * e.y + n.z * e.z >= 0) facing = true;
    }
    if (!facing) continue;
    const [n0, n1, n2] = nrm;
    const material = face.material;
    const nScratch = { x: 0, y: 0, z: 0 };
    const eScratch = { x: 0, y: 0, z: 0 };
    result.push({
      kind: "fill",
      corners: [pa.point, pb.point, pc.point],
      shade: (w0, w1, w2) => {
        let x = w0 * n0.x + w1 * n1.x + w2 * n2.x;
        let y = w0 * n0.y + w1 * n1.y + w2 * n2.y;
        let z = w0 * n0.z + w1 * n1.z + w2 * n2.z;
        let l = Math.hypot(x, y, z) || 1;
        nScratch.x = x / l; nScratch.y = y / l; nScratch.z = z / l;
        x = EYE.x - (w0 * a.x + w1 * b.x + w2 * c.x);
        y = EYE.y - (w0 * a.y + w1 * b.y + w2 * c.y);
        z = EYE.z - (w0 * a.z + w1 * b.z + w2 * c.z);
        l = Math.hypot(x, y, z) || 1;
        eScratch.x = x / l; eScratch.y = y / l; eScratch.z = z / l;
        return shadeMaterial(material, nScratch, eScratch);
      },
      layer: "3d",
      depth: (a.z + b.z + c.z) / 3,
      start,
      end,
    });
  }
  return result.sort((p, q) => q.depth - p.depth);
}

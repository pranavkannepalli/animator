// 3D projection, winding-independent corner normals, culling and the four
// materials. Faces become RenderFills whose shade() lights each pixel from
// interpolated normals.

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

/** How the faces of a mesh are lit: one oriented normal per face corner. */
export interface FaceNormals {
  /** Unit normals at the face's three corners, in the order of its corners. */
  readonly normals: readonly [Vec3, Vec3, Vec3];
  /** The face's own oriented unit normal. */
  readonly normal: Vec3;
  /** True if the face belongs to a closed surface (every edge shared by two faces). */
  readonly closed: boolean;
}

/** Corner normals of faces within this angle of each other are averaged. */
const CREASE_COS = Math.cos((50 * Math.PI) / 180);

/**
 * Per-corner normals that ignore the winding of the user's triangles.
 *
 * 1. Corners are welded by position, and faces are joined into components
 *    across edges shared by exactly two faces. A breadth-first walk flips each
 *    neighbour so that the two faces traverse their shared edge in opposite
 *    directions, giving every component a consistent winding.
 * 2. Each component then picks its overall side once: outward (positive signed
 *    volume) for a closed surface, otherwise the side that the area-weighted
 *    majority of its faces show to the eye.
 * 3. A corner's normal is the area-weighted average of the oriented normals of
 *    faces at that welded vertex that lie within 50° of this face, so curved
 *    surfaces are smooth and sharp edges (like a cube's) stay sharp.
 *
 * Zero-area faces get null.
 */
export function vertexNormals(faces: readonly Face[]): (FaceNormals | null)[] {
  const ids = new Map<string, number>();
  const weld = (v: Vec3) => {
    const k = `${v.x},${v.y},${v.z}`;
    let id = ids.get(k);
    if (id === undefined) ids.set(k, (id = ids.size));
    return id;
  };
  const n = faces.length;
  const vid: [number, number, number][] = [];
  const cross: (Vec3 | null)[] = []; // unoriented (b - a) x (c - a)
  for (const f of faces) {
    const [a, b, c] = f.corners;
    vid.push([weld(a), weld(b), weld(c)]);
    const ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z;
    const vx = c.x - a.x, vy = c.y - a.y, vz = c.z - a.z;
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    cross.push(x === 0 && y === 0 && z === 0 ? null : { x, y, z });
  }
  // Edges by welded endpoints; each use records the face and its direction.
  const edges = new Map<string, { face: number; dir: number }[]>();
  const faceEdges: string[][] = [];
  for (let f = 0; f < n; f++) {
    faceEdges.push([]);
    if (!cross[f]) continue;
    const t = vid[f];
    for (let e = 0; e < 3; e++) {
      const u = t[e], v = t[(e + 1) % 3];
      const k = u < v ? `${u},${v}` : `${v},${u}`;
      const uses = edges.get(k);
      const use = { face: f, dir: u < v ? 1 : -1 };
      if (uses) uses.push(use);
      else edges.set(k, [use]);
      faceEdges[f].push(k);
    }
  }
  // Consistent winding per component, then one sign per component.
  const flip = new Array<number>(n).fill(0); // 0 = unvisited, else +1 / -1
  const closed = new Array<boolean>(n).fill(false);
  for (let seed = 0; seed < n; seed++) {
    if (!cross[seed] || flip[seed]) continue;
    flip[seed] = 1;
    const comp = [seed];
    let isClosed = true;
    for (let q = 0; q < comp.length; q++) {
      const f = comp[q];
      for (const k of faceEdges[f]) {
        const uses = edges.get(k)!;
        if (uses.length !== 2) {
          isClosed = false;
          continue; // boundary or non-manifold: does not propagate
        }
        const mine = uses[0].face === f ? uses[0] : uses[1];
        const other = uses[0].face === f ? uses[1] : uses[0];
        if (other.face === f || flip[other.face]) continue;
        // Opposite effective directions: other.dir * flip[g] = -mine.dir * flip[f].
        flip[other.face] = -mine.dir * flip[f] * other.dir;
        comp.push(other.face);
      }
    }
    let score = 0;
    for (const f of comp) {
      const c = cross[f]!, s = flip[f];
      const [a, b, d] = faces[f].corners;
      if (isClosed) {
        // Six times the signed volume of the tetrahedron (origin, a, b, d).
        score += s * (a.x * (b.y * d.z - b.z * d.y) + a.y * (b.z * d.x - b.x * d.z) + a.z * (b.x * d.y - b.y * d.x));
      } else {
        const cx = (a.x + b.x + d.x) / 3, cy = (a.y + b.y + d.y) / 3, cz = (a.z + b.z + d.z) / 3;
        const toEye = c.x * (EYE.x - cx) + c.y * (EYE.y - cy) + c.z * (EYE.z - cz);
        score += s * Math.sign(toEye) * Math.hypot(c.x, c.y, c.z);
      }
    }
    const sign = score < 0 ? -1 : 1;
    for (const f of comp) {
      flip[f] *= sign;
      closed[f] = isClosed;
    }
  }
  // Oriented area-weighted normals, then crease-limited corner averages.
  const oriented: (Vec3 | null)[] = cross.map((c, f) =>
    c ? { x: c.x * flip[f], y: c.y * flip[f], z: c.z * flip[f] } : null,
  );
  const unit = oriented.map((c) => (c ? normalize(c.x, c.y, c.z) : null));
  const around: number[][] = Array.from({ length: ids.size }, () => []);
  for (let f = 0; f < n; f++) {
    if (!cross[f]) continue;
    for (const v of new Set(vid[f])) around[v].push(f);
  }
  return faces.map((_, f) => {
    const nf = unit[f];
    if (!nf) return null;
    const corner = (v: number): Vec3 => {
      let x = 0, y = 0, z = 0;
      for (const g of around[v]) {
        const ng = unit[g]!;
        if (nf.x * ng.x + nf.y * ng.y + nf.z * ng.z < CREASE_COS) continue;
        const w = oriented[g]!;
        x += w.x; y += w.y; z += w.z;
      }
      return normalize(x, y, z);
    };
    const [i, j, k] = vid[f];
    return { normals: [corner(i), corner(j), corner(k)], normal: nf, closed: closed[f] };
  });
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
  faces.forEach(({ face, start, end }, f) => {
    const info = normals[f];
    if (!info) return; // zero area
    const [a, b, c] = face.corners;
    const pa = project(a), pb = project(b), pc = project(c);
    if (!pa || !pb || !pc) return;
    const fn = info.normal;
    const facing =
      fn.x * (EYE.x - (a.x + b.x + c.x) / 3) +
        fn.y * (EYE.y - (a.y + b.y + c.y) / 3) +
        fn.z * (EYE.z - (a.z + b.z + c.z) / 3) >= 0;
    // Closed surfaces hide their back faces; open ones are two-sided, so a face
    // seen from behind is lit as its other side.
    if (!facing && info.closed) return;
    const flipSide = facing ? 1 : -1;
    const [n0, n1, n2] = info.normals.map((v) => ({
      x: v.x * flipSide,
      y: v.y * flipSide,
      z: v.z * flipSide,
    }));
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
  });
  return result.sort((p, q) => q.depth - p.depth);
}

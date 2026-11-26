// A small barycentric triangle rasterizer that produces RGBA pixels in device
// space. It does not touch the DOM, so it can be tested directly.

import type { RenderFill } from "./render";
import type { Point } from "./shape";

/** A block of RGBA pixels whose top-left corner sits at (x, y) in device pixels. */
export interface Sprite {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly data: Uint8ClampedArray;
}

/**
 * Rasterize a triangle whose corners are in device pixels, colouring each pixel
 * with `shade(w0, w1, w2)` from its barycentric weights. Pixels within `dilate`
 * pixels of an edge count as inside, so triangles that share an edge leave no
 * crack between them. Returns null for a degenerate triangle (area under 0.5 px²
 * or a non-finite corner).
 */
export function rasterizeTriangle(
  corners: readonly [Point, Point, Point],
  shade: RenderFill["shade"],
  dilate = 0.75,
  bounds?: { readonly width: number; readonly height: number },
): Sprite | null {
  const [a, b, c] = corners;
  if (!corners.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y))) {
    return null;
  }
  const signedArea2 =
    (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y);
  const area = Math.abs(signedArea2) / 2;
  if (!(area >= 0.5)) return null;

  const grow = Math.ceil(dilate);
  let x0 = Math.floor(Math.min(a.x, b.x, c.x)) - grow;
  let y0 = Math.floor(Math.min(a.y, b.y, c.y)) - grow;
  let x1 = Math.ceil(Math.max(a.x, b.x, c.x)) + grow;
  let y1 = Math.ceil(Math.max(a.y, b.y, c.y)) + grow;
  if (bounds) {
    x0 = Math.max(x0, 0);
    y0 = Math.max(y0, 0);
    x1 = Math.min(x1, Math.ceil(bounds.width));
    y1 = Math.min(y1, Math.ceil(bounds.height));
    if (x1 <= x0 || y1 <= y0) return null;
  }
  const width = x1 - x0;
  const height = y1 - y0;
  const data = new Uint8ClampedArray(width * height * 4);

  // Edge i is opposite corner i; w_i is the signed area fraction of the triangle
  // formed by the pixel and that edge, so w_i * 2 * area / |edge| is the pixel's
  // distance to the edge (positive inside).
  const len0 = Math.hypot(c.x - b.x, c.y - b.y);
  const len1 = Math.hypot(a.x - c.x, a.y - c.y);
  const len2 = Math.hypot(b.x - a.x, b.y - a.y);
  const k = 2 * area;

  for (let j = 0; j < height; j++) {
    const py = y0 + j + 0.5;
    for (let i = 0; i < width; i++) {
      const px = x0 + i + 0.5;
      let w0 = ((c.x - b.x) * (py - b.y) - (c.y - b.y) * (px - b.x)) / signedArea2;
      let w1 = ((a.x - c.x) * (py - c.y) - (a.y - c.y) * (px - c.x)) / signedArea2;
      let w2 = ((b.x - a.x) * (py - a.y) - (b.y - a.y) * (px - a.x)) / signedArea2;
      if (
        (w0 * k) / len0 < -dilate ||
        (w1 * k) / len1 < -dilate ||
        (w2 * k) / len2 < -dilate
      ) {
        continue;
      }
      w0 = Math.max(0, w0);
      w1 = Math.max(0, w1);
      w2 = Math.max(0, w2);
      const sum = w0 + w1 + w2;
      // Snap to 1e-9 so rounding noise can't make the result depend on the
      // order the corners were given in.
      w0 = Math.round((w0 / sum) * 1e9) / 1e9;
      w1 = Math.round((w1 / sum) * 1e9) / 1e9;
      w2 = Math.round((w2 / sum) * 1e9) / 1e9;
      const [r, g, bl] = shade(w0, w1, w2);
      const o = (j * width + i) * 4;
      data[o] = r;
      data[o + 1] = g;
      data[o + 2] = bl;
      data[o + 3] = 255;
    }
  }
  return { x: x0, y: y0, width, height, data };
}

// Sampling of cubic Bezier curves into polylines.

import { Point } from "./shape";

const DENSE = 512;

function bezierAt(p0: Point, p1: Point, p2: Point, p3: Point, t: number): Point {
  const u = 1 - t;
  const a = u * u * u;
  const b = 3 * u * u * t;
  const c = 3 * u * t * t;
  const d = t * t * t;
  return {
    x: a * p0.x + b * p1.x + c * p2.x + d * p3.x,
    y: a * p0.y + b * p1.y + c * p2.y + d * p3.y,
  };
}

/**
 * Sample a cubic Bezier into segments + 1 points spaced at equal arc length
 * (so a reveal that draws a prefix of the points moves at constant speed).
 * The first point is p0 and the last is p3.
 */
export function sampleBezier(
  p0: Point,
  p1: Point,
  p2: Point,
  p3: Point,
  segments = 64,
): Point[] {
  const dense: Point[] = [];
  const cum: number[] = [0];
  for (let i = 0; i <= DENSE; i++) {
    const q = bezierAt(p0, p1, p2, p3, i / DENSE);
    if (i > 0) {
      const prev = dense[i - 1];
      cum.push(cum[i - 1] + Math.hypot(q.x - prev.x, q.y - prev.y));
    }
    dense.push(q);
  }
  const total = cum[DENSE];
  const out: Point[] = [p0];
  let j = 0;
  for (let k = 1; k < segments; k++) {
    const target = (k / segments) * total;
    while (j < DENSE - 1 && cum[j + 1] < target) j++;
    const span = cum[j + 1] - cum[j];
    const f = span > 0 ? (target - cum[j]) / span : 0;
    out.push({
      x: dense[j].x + f * (dense[j + 1].x - dense[j].x),
      y: dense[j].y + f * (dense[j + 1].y - dense[j].y),
    });
  }
  out.push(p3);
  return out;
}

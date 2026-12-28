// Plans are drawn on the ground: x to the right, z towards the street, y up. A ring runs so that its outside is on
// the right hand of its edges in the frame (along, up, out), which makes that frame right-handed on every wall.
import clipping, { type MultiPolygon, type Polygon, type Ring } from "polygon-clipping";
import { ShapeUtils, Vector2 } from "three";

export type Point = [number, number];
export type Shape = MultiPolygon;
/** The clipping library now and then loses its way where edges almost meet. Such a cut is made again with its corners on a
 *  grid: first of a hundredth of a millimetre, at most of a millimetre. */
const sure = (cut: "union" | "difference" | "intersection") => (first: Polygon | Shape, ...rest: (Polygon | Shape)[]): Shape => {
  const snap = (q: unknown, grid: number): unknown => (typeof q === "number" ? Math.round(q / grid) * grid : (q as unknown[]).map((c) => snap(c, grid)));
  let fault: unknown;
  for (const grid of [0, 1e-5, 1e-4, 3e-4, 1e-3]) try { const [a, ...b] = grid ? ([first, ...rest].map((q) => snap(q, grid)) as (Polygon | Shape)[]) : [first, ...rest]; return clipping[cut](a, ...b); } catch (error) { fault = error; }
  throw fault;
};
export const clip = { union: sure("union"), difference: sure("difference"), intersection: sure("intersection") };

export const area = (ring: readonly Point[] | Ring) => { let s = 0; for (let i = 0; i < ring.length; i++) { const [a, b] = ring[i], [c, d] = ring[(i + 1) % ring.length]; s += a * d - c * b; } return s / 2; };
export const areaOf = (shape: Shape) => shape.reduce((n, p) => n + Math.abs(area(p[0])) - p.slice(1).reduce((m, h) => m + Math.abs(area(h)), 0), 0);
const near = (a: Point, b: Point, e = 1e-6) => Math.abs(a[0] - b[0]) < e && Math.abs(a[1] - b[1]) < e;
/** Drop repeated points and points on a straight line, and turn the ring the right way round. */
export function tidy(ring: readonly Point[], hole = false): Point[] {
  let r = ring.filter((p, i) => !near(p, ring[(i + 1) % ring.length])) as Point[];
  r = r.filter((p, i) => { const a = r[(i + r.length - 1) % r.length], b = r[(i + 1) % r.length]; return Math.abs((p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0])) > 1e-6; });
  return area(r) < 0 !== hole ? r : r.reverse();
}
/** A ring without the repeated first point that the clipping library adds. */
const opened = (r: Ring) => (r.length > 1 && near(r[0] as Point, r[r.length - 1] as Point, 1e-12) ? r.slice(0, -1) : r) as Point[];
export const rings = (shape: Shape): Point[][] => shape.flatMap((p) => p.map((r, i) => tidy(opened(r), i > 0)));
export const union = (list: readonly Point[][]): Shape => list.length ? clip.union([list[0]], ...list.slice(1).map((r) => [r] as Polygon)) : [];
export const outOf = (a: Point, b: Point): Point => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; };
export const inside = (ring: readonly Point[], x: number, z: number) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [a, b] = ring[i], [d, e] = ring[j]; if (b > z !== e > z && x < ((d - a) * (z - b)) / (e - b) + a) c = !c; } return c; };
export const insideShape = (shape: Shape, x: number, z: number) => shape.some((p) => inside(p[0] as Point[], x, z) && !p.slice(1).some((h) => inside(h as Point[], x, z)));
export function toSegment(x: number, z: number, [ax, az]: Point, [bx, bz]: Point) {
  const l = (bx - ax) ** 2 + (bz - az) ** 2 || 1, t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / l));
  return Math.hypot(x - ax - (bx - ax) * t, z - az - (bz - az) * t);
}
export const toRing = (ring: readonly Point[], x: number, z: number) => ring.reduce((n, a, i) => Math.min(n, toSegment(x, z, a, ring[(i + 1) % ring.length])), Infinity);
export const toPath = (path: readonly Point[], x: number, z: number) => { let n = Infinity; for (let i = 1; i < path.length; i++) n = Math.min(n, toSegment(x, z, path[i - 1], path[i])); return n; };

/** A rectangle that may stand at any angle. `along` is the direction of its length. */
export type Rect = { centre: Point; along: Point; length: number; span: number };
export const across = ([x, z]: Point): Point => [-z, x];
export const place = (r: Rect, s: number, t: number): Point => { const q = across(r.along); return [r.centre[0] + r.along[0] * s + q[0] * t, r.centre[1] + r.along[1] * s + q[1] * t]; };
export const within = (r: Rect, x: number, z: number): Point => { const dx = x - r.centre[0], dz = z - r.centre[1], q = across(r.along); return [dx * r.along[0] + dz * r.along[1], dx * q[0] + dz * q[1]]; };
export const corners = (r: Rect, grow: [number, number, number, number] = [0, 0, 0, 0]): Point[] => {
  const l = r.length / 2, w = r.span / 2, [s1, t1, s0, t0] = grow;
  return tidy([place(r, l + s1, w + t1), place(r, -l - s0, w + t1), place(r, -l - s0, -w - t0), place(r, l + s1, -w - t0)]);
};
/** Two convex rings share some ground. */
export function overlap(a: readonly Point[], b: readonly Point[], gap = 0) {
  for (const ring of [a, b]) for (let i = 0; i < ring.length; i++) {
    const [nx, nz] = outOf(ring[i], ring[(i + 1) % ring.length]), reach = (r: readonly Point[]) => r.map(([x, z]) => x * nx + z * nz);
    const p = reach(a), q = reach(b);
    if (Math.max(...p) + gap <= Math.min(...q) || Math.max(...q) + gap <= Math.min(...p)) return false;
  }
  return true;
}

/** Keep the part of a convex polygon where a·x + b·y >= c. */
export function cut(poly: Point[], a: number, b: number, c: number): Point[] {
  const out: Point[] = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length], dp = a * p[0] + b * p[1] - c, dq = a * q[0] + b * q[1] - c;
    if (dp >= 0) out.push(p);
    if (dp > 0 && dq < 0 || dp < 0 && dq > 0) { const t = dp / (dp - dq); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
  }
  return out.length > 2 ? out : [];
}
/** Triangles of a shape with holes. */
export function triangles(shape: Shape): Point[][] {
  return shape.flatMap((polygon) => {
    const loops = polygon.map((r) => tidy(opened(r)).map(([x, y]) => new Vector2(x, y))).filter((l) => l.length > 2);
    if (!loops.length) return [];
    const all = loops.flat();
    return ShapeUtils.triangulateShape(loops[0], loops.slice(1)).map((t) => t.map((i) => [all[i].x, all[i].y] as Point));
  });
}
/** A shape in small convex pieces, cut along a grid, so that a surface can bend and change its colour. */
export function tiled(shape: Shape, us: readonly number[], vs: readonly number[]): Point[][] {
  const out: Point[][] = [];
  for (const t of triangles(shape)) {
    const x0 = Math.min(...t.map((p) => p[0])), x1 = Math.max(...t.map((p) => p[0]));
    for (let i = 0; i + 1 < us.length; i++) {
      if (us[i + 1] <= x0 || us[i] >= x1) continue;
      const column = cut(cut(t, 1, 0, us[i]), -1, 0, -us[i + 1]);
      if (!column.length) continue;
      const y0 = Math.min(...column.map((p) => p[1])), y1 = Math.max(...column.map((p) => p[1]));
      for (let j = 0; j + 1 < vs.length; j++) {
        if (vs[j + 1] <= y0 || vs[j] >= y1) continue;
        const cell = cut(cut(column, 0, 1, vs[j]), 0, -1, -vs[j + 1]);
        if (cell.length > 2 && Math.abs(area(cell)) > 1e-7) out.push(cell);
      }
    }
  }
  return out;
}
export const steps = (from: number, to: number, size: number) => { const n = Math.max(1, Math.round((to - from) / size)); return Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n); };

// The land a village stands on, and the ways that people tread across it.
// `land` follows the idea of castle-kit's ground.ts: a ground is a function from a place to a height.
import { noise3, smooth } from "./noise.ts";
import { type Point, toPath } from "./shape.ts";
import type { Ground } from "./walls.ts";

const waves = (x: number, z: number, size: number, seed: number) => noise3(x / size, seed * 7.31, z / size, seed) - 0.5;
export type River = { /** Its middle, from far north to far south. */ line: Point[]; half: number; level: number; /** Metres from its middle. */ distance(x: number, z: number): number };
export type Land = { natural: Ground; river?: River };
/** A valley: level where people settled, rolling around, with hills on the horizon, and a river if wanted. */
export function valley(seed: number, options: { relief?: number; river?: number | false } = {}): Land {
  const { relief = 1, river: at = 36 } = options, half = 4.4, bend = (z: number) => (at || 0) + 6 * (waves(3, z, 46, seed + 11) * 2) + z * 0.06;
  const line = Array.from({ length: 161 }, (_, i): Point => { const z = -400 + i * 5; return [bend(z), z]; }), distance = (x: number, z: number) => (at === false ? 999 : Math.abs(x - bend(z)) * 0.985);
  const natural: Ground = (x, z) => {
    const d = Math.hypot(x, z), w = distance(x, z), out = smooth(55, 210, d);
    const hills = waves(x, z, 88, seed + 1) * 17 * out + waves(x, z, 31, seed + 2) * (1.1 + 2.6 * out) * relief + smooth(190, 560, d) * (26 + waves(x, z, 160, seed + 3) * 80), fine = waves(x, z, 9, seed + 4) * 0.28;
    const dry = (hills + relief * 0.028 * Math.min(w, 90) + fine) * smooth(half, half + 24, w);
    return dry - (at === false ? 0 : 2.35 * (1 - smooth(half * 0.5, half * 1.35, w)));
  };
  return { natural, river: at === false ? undefined : { line, half, level: -1.3, distance } };
}

export type RouteOptions = { step?: number; /** Rise for each metre that a cart still takes gladly. */ grade?: number; keepOff?(x: number, z: number): boolean; /** Ways that are there already. A new one joins them where it can. */ along?: Point[][] };
/** The way a cart would take between two places: short, but round a steep bank, and along a road that is there. */
export function route(ground: Ground, from: Point, to: Point, { step = 2.5, grade = 0.07, keepOff, along = [] }: RouteOptions = {}): Point[] {
  const pad = 30, x0 = Math.min(from[0], to[0]) - pad, z0 = Math.min(from[1], to[1]) - pad, nx = Math.ceil((Math.abs(from[0] - to[0]) + 2 * pad) / step), nz = Math.ceil((Math.abs(from[1] - to[1]) + 2 * pad) / step), at = (k: number): Point => [x0 + (k % (nx + 1)) * step, z0 + Math.floor(k / (nx + 1)) * step], key = (p: Point) => Math.min(nz, Math.max(0, Math.round((p[1] - z0) / step))) * (nx + 1) + Math.min(nx, Math.max(0, Math.round((p[0] - x0) / step)));
  const count = (nx + 1) * (nz + 1), cost = new Float64Array(count).fill(Infinity), prior = new Int32Array(count).fill(-1), done = new Uint8Array(count), high = new Float32Array(count).fill(NaN), start = key(from), goal = key(to), heap: [number, number][] = [], h = (k: number) => (Number.isNaN(high[k]) ? (high[k] = ground(...at(k))) : high[k]);
  const push = (c: number, k: number) => { heap.push([c, k]); for (let i = heap.length - 1; i;) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop()!; if (heap.length) { heap[0] = last; for (let i = 0; ;) { let m = i; for (const c of [2 * i + 1, 2 * i + 2]) if (c < heap.length && heap[c][0] < heap[m][0]) m = c; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  cost[start] = 0; push(0, start);
  while (heap.length) {
    const [, k] = pop();
    if (done[k]) continue;
    done[k] = 1;
    if (k === goal) break;
    const i = k % (nx + 1), j = Math.floor(k / (nx + 1)), p = at(k);
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1], [2, 1], [2, -1], [-2, 1], [-2, -1], [1, 2], [1, -2], [-1, 2], [-1, -2]]) {
      const a = i + di, b = j + dj;
      if (a < 0 || b < 0 || a > nx || b > nz) continue;
      const q = b * (nx + 1) + a, c = at(q), l = Math.hypot(di, dj) * step;
      if (done[q] || (q !== goal && keepOff?.(...c))) continue;
      const slope = Math.abs(h(q) - h(k)) / l, trodden = along.some((w) => toPath(w, (p[0] + c[0]) / 2, (p[1] + c[1]) / 2) < step * 0.8) ? 0.55 : 1, price = cost[k] + l * trodden * (1 + (slope / grade) ** 2) * (0.55 + 1.3 * noise3(c[0] / 15, 7, c[1] / 15, 91));
      if (price < cost[q]) { cost[q] = price; prior[q] = k; push(price + Math.hypot(c[0] - to[0], c[1] - to[1]) * 0.35, q); }
    }
  }
  const path: Point[] = [];
  for (let k = goal; k >= 0; k = prior[k]) path.push(at(k));
  path.reverse();
  path[0] = from; path[path.length - 1] = to;
  // Feet cut the corners of a grid.
  let line = path;
  for (let n = 0; n < 3; n++) line = line.map((p, i): Point => (i && i < line.length - 1 ? [(line[i - 1][0] + 2 * p[0] + line[i + 1][0]) / 4, (line[i - 1][1] + 2 * p[1] + line[i + 1][1]) / 4] : p));
  return soften(line, 1);
}
/** Round the corners of a line and keep its ends. */
export function soften(path: Point[], times = 3): Point[] {
  let p = path;
  for (let n = 0; n < times; n++) p = p.length < 3 ? p : [p[0], ...p.slice(0, -1).flatMap((a, i): Point[] => { const b = p[i + 1]; return [[a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]]; }), p[p.length - 1]];
  return p;
}
export const lengthOf = (path: Point[]) => path.reduce((n, p, i) => (i ? n + Math.hypot(p[0] - path[i - 1][0], p[1] - path[i - 1][1]) : 0), 0);
/** A place so many metres along a line, `off` to its left, and the way ahead there. */
export function along(path: Point[], s: number, off = 0): { at: Point; way: Point } {
  let u = s;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (u <= l || i === path.length - 1) { const way: Point = [(b[0] - a[0]) / (l || 1), (b[1] - a[1]) / (l || 1)]; return { at: [a[0] + way[0] * u - way[1] * off, a[1] + way[1] * u + way[0] * off], way }; }
    u -= l;
  }
  return { at: path[0], way: [1, 0] };
}

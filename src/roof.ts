// What lies on the roof. Slates and tiles are laid one by one in courses and cut where they meet a hip or a valley.
// Straw and turf are a skin of their own, one sheet over all the ranges it joins, swept round valleys and ridges.
import * as THREE from "three";
import { type Batch, blend, times, type Tint, type V3, vec, white } from "./mesh.ts";
import { noise3, smooth } from "./noise.ts";
import { at, type HousePlan, type Patch, patches, type Plane, type Range } from "./plan.ts";
import { area, clip, cut, inside, insideShape, type Point, rings, type Shape, steps, tiled, toRing, triangles, union } from "./shape.ts";
import type { Cover } from "./styles.ts";

export type Edge = { kind: "ridge" | "hip" | "valley" | "eave" | "verge"; from: V3; to: V3; plane: Plane; range: Range };
/** Every line where the roof folds or ends. A fold is listed once, an end belongs to its own face. */
export function edges(p: HousePlan, list: Patch[] = patches(p)): Edge[] {
  const out: Edge[] = [], e = 0.02;
  for (const { plane, range, shape } of list) for (const ring of rings(shape)) for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l < 0.06) continue;
    const m: Point = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], n: Point = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l], y = at(plane, ...m), o: Point = [m[0] + n[0] * e, m[1] + n[1] * e];
    const beyond = p.roof(...o), level = Math.abs(at(plane, ...a) - at(plane, ...b)) < 1e-3 * l + 1e-4;
    const from: V3 = [a[0], at(plane, ...a), a[1]], to: V3 = [b[0], at(plane, ...b), b[1]];
    if (beyond < y - 0.35 || beyond === -Infinity) out.push({ kind: level ? "eave" : "verge", from, to, plane, range });
    else if (beyond > y + 0.35) continue;
    else {
      const other = list.find((q) => q.plane !== plane && Math.abs(at(q.plane, ...o) - beyond) < 1e-4 && insideShape(q.shape, ...o));
      if (!other || other.plane.range * 10 + other.range.planes.indexOf(other.plane) < plane.range * 10 + range.planes.indexOf(plane)) continue;
      const bend = beyond - at(plane, ...o);
      out.push({ kind: bend > 1e-6 ? "valley" : level ? "ridge" : "hip", from, to, plane, range });
    }
  }
  return out;
}

/** A plane as a drawing board: s along the courses, t up the slope, h away from it. */
export function board(plane: Plane) {
  const m = Math.hypot(plane.a, plane.b), c = 1 / Math.hypot(1, m), up: V3 = [plane.up[0] * c, m * c, plane.up[1] * c], normal: V3 = [-plane.a * c, c, -plane.b * c], along = vec.cross(up, normal);
  return {
    up, normal, along, slope: m,
    flat: ([x, z]: Point): Point => [x * along[0] + z * along[2], (x * plane.up[0] + z * plane.up[1]) / c],
    at(s: number, t: number, h: number): V3 { const x = along[0] * s + plane.up[0] * t * c, z = along[2] * s + plane.up[1] * t * c; return vec.add([x, at(plane, x, z), z], normal, h); },
  };
}

export type RoofOptions = { wear: number; seed: number | string; tint?: Tint };
export function roofing(b: Batch, p: HousePlan, cover: Cover, options: RoofOptions) {
  const list = patches(p), folds = edges(p, list);
  if (cover === "thatch" || cover === "turf") {
    skins(b, p, folds, cover, options);
    // A spire is too steep for straw and turf. It wears oak shingles.
    for (const patch of list) if (patch.range.kind === "tower") courses(b, patch, "slate", options, "board");
    for (const f of folds) if (f.kind === "hip" && f.range.kind === "tower") caps(b, f, "slate", "board");
  }
  else {
    for (const patch of list) courses(b, patch, patch.range.kind === "tower" ? "slate" : cover, options);
    for (const f of folds) if (f.kind === "ridge" || f.kind === "hip") caps(b, f, cover);
  }
  under(b, list, cover);
  return folds;
}

/** Boards below the covering, seen from below the eaves and from the loft. */
function under(b: Batch, list: Patch[], cover: Cover) {
  const role = "board" as const;
  for (const { plane, shape } of list) {
    const q = board(plane), flat = turned(shape, q.flat);
    const all = flat.flat(2) as Point[], s0 = Math.min(...all.map((c) => c[0])), s1 = Math.max(...all.map((c) => c[0])), t0 = Math.min(...all.map((c) => c[1])), t1 = Math.max(...all.map((c) => c[1]));
    for (const cell of tiled(flat, steps(s0, s1, 1.2), steps(t0, t1, 1.2))) {
      const loop = area(cell) > 0 ? cell : [...cell].reverse();
      if (cover === "slate" || cover === "tile") b.panel(role, loop.map(([s, t]) => q.at(s, t, 0.004)), q.along, q.up, [0.2, 0.18, 0.16]);
      b.panel(role, [...loop].reverse().map(([s, t]) => q.at(s, t, -0.02)), q.along, q.up, [0.5, 0.44, 0.38]);
    }
  }
}
const turned = (shape: Shape, map: (p: Point) => Point): Shape => shape.map((poly) => poly.map((r) => r.map((c) => map(c as Point))));

function courses(b: Batch, { plane, shape }: Patch, cover: Cover, { wear, tint = white }: RoofOptions, role: "cover" | "board" = "cover") {
  const q = board(plane), flat = turned(shape, q.flat), tri = triangles(flat).map((t) => (area(t) > 0 ? t : [...t].reverse())), r = b.random, coarse = b.detail > 1 ? 1 : b.detail ? 1.9 : 3.6;
  const sides = flat.flatMap((poly) => poly.flatMap((ring) => ring.map((c, i) => [c, ring[(i + 1) % ring.length]] as [Point, Point]))), all = flat.flat(2) as Point[], low = Math.min(...all.map((c) => c[1])), top = Math.max(...all.map((c) => c[1]));
  /** Where a line across the slope lies on the roof. */
  const line = (t: number) => { const s = sides.filter(([a, c]) => a[1] > t !== c[1] > t).map(([a, c]) => a[0] + ((c[0] - a[0]) * (t - a[1])) / (c[1] - a[1])).sort((x, y) => x - y); return Array.from({ length: s.length >> 1 }, (_, i) => [s[2 * i], s[2 * i + 1]] as Point); };
  const pan = cover === "tile";
  for (let t = low, row = 0; t < top - 0.02; row++) {
    // A slater sorts his stone and lays the largest at the eaves.
    const show = (pan ? 0.27 : 0.33 - 0.17 * ((t - low) / Math.max(1, top - low))) * coarse, t1 = Math.min(top, t + show * 1.12), rows = [line(t + 0.004), line((t + t1) / 2), line(t1 - 0.004)], bend = all.some((c) => c[1] > t + 1e-3 && c[1] < t1 - 1e-3);
    const spans = rows.flat();
    if (!spans.length) { t += show; continue; }
    const from = Math.min(...spans.map((s) => s[0]), ...(bend ? all.filter((c) => c[1] > t && c[1] < t1).map((c) => c[0]) : [])), to = Math.max(...spans.map((s) => s[1]), ...(bend ? all.filter((c) => c[1] > t && c[1] < t1).map((c) => c[0]) : []));
    const width = () => (pan ? 0.215 : 0.2 + 0.24 * r() * r() + 0.06) * coarse;
    for (let s = Math.floor(from / (0.215 * coarse)) * 0.215 * coarse - (pan ? 0 : r() * 0.2); s < to;) {
      const w = width(), s1 = s + w, tone = 0.5 + (r() - 0.5) * (b.detail > 1 ? 1 : b.detail ? 0.6 : 0.3); // One large tile stands for several, so its shade is nearer to their mean.
      const mine: Tint = pan ? times(tint, [0.62 + 0.38 * tone, 0.6 + 0.34 * tone + 0.1 * r(), 0.6 + 0.3 * tone]) : times(tint, [0.55 + 0.42 * tone, 0.55 + 0.4 * tone, 0.52 + 0.36 * tone + 0.1 * r()]);
      const lost = r() < Math.max(0, wear - 0.45) * 0.1, slip = r() < wear * 0.05 ? r() * 0.12 : 0, skew = (r() - 0.5) * (pan ? 0.012 : 0.02) * (1 + wear), thick = (pan ? 0.02 : 0.014 + 0.016 * r()) * Math.sqrt(coarse), gap = b.detail > 1 ? 0.004 : 0;
      if (!lost) {
        const n = pan ? (b.detail > 1 ? 4 : b.detail ? 2 : 1) : 1, roll = (x: number) => (pan ? 0.026 * Math.sin((x - 0.12) * Math.PI * 2) + 0.028 : 0) * Math.sqrt(coarse), bottom = t - slip;
        // The foot of each course lies on the head of the one below.
        const lift = (x: number, tt: number) => roll(x) + thick + 0.034 * Math.sqrt(coarse) * (1 - (tt - bottom) / (t1 - bottom)) + skew * (x - 0.5);
        const shift: Point = [r(), r()], sp = b.span[role];
        for (let k = 0; k < n; k++) {
          const a0 = s + gap + ((w - 2 * gap) * k) / n, a1 = s + gap + ((w - 2 * gap) * (k + 1)) / n, x = (v: number) => (v - s) / w;
          const whole = !bend && rows.every((l) => l.some((i) => i[0] <= a0 && i[1] >= a1)) && bottom >= low;
          const tile = whole ? [[[a0, bottom], [a1, bottom], [a1, t1], [a0, t1]] as Point[]] : tri.map((c) => cut(cut(cut(cut(c, 1, 0, a0), -1, 0, -a1), 0, 1, bottom), 0, -1, -t1)).filter((c) => c.length > 2);
          for (const c of tile) {
            b.face(role, c.map(([u, v]) => q.at(u, v, lift(x(u), v))), c.map(([u, v]) => [u / sp + shift[0], v / sp + shift[1]] as const), mine);
            c.forEach((p0, i) => {
              const p1 = c[(i + 1) % c.length], foot = Math.abs(p0[1] - bottom) < 1e-6 && Math.abs(p1[1] - bottom) < 1e-6, flank = Math.abs(p0[0] - p1[0]) < 1e-6 && (Math.abs(p0[0] - s - gap) < 1e-6 && !k || Math.abs(p0[0] - s1 + gap) < 1e-6 && k === n - 1);
              if (!foot && !(b.detail > 1 && flank && !pan) && !(!whole && onSide(sides, p0, p1))) return;
              const h0 = lift(x(p0[0]), p0[1]), h1 = lift(x(p1[0]), p1[1]), d = foot && pan ? 0.03 : thick + 0.012;
              b.face(role, [q.at(...p0, h0 - d), q.at(...p1, h1 - d), q.at(...p1, h1), q.at(...p0, h0)], [[p0[0] / sp, 0], [p1[0] / sp, 0], [p1[0] / sp, 0.03], [p0[0] / sp, 0.03]], times(mine, foot ? 0.62 : 0.7));
            });
          }
        }
      }
      s = s1;
    }
    t += show;
  }
}
const onSide = (sides: [Point, Point][], a: Point, c: Point) => { const m: Point = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2]; return sides.some(([p, q]) => Math.abs((q[0] - p[0]) * (m[1] - p[1]) - (q[1] - p[1]) * (m[0] - p[0])) < 1e-5 * Math.hypot(q[0] - p[0], q[1] - p[1])); };

/** Ridge and hip stones, or half-round tiles in mortar, each lapped over the last. */
function caps(b: Batch, e: Edge, cover: Cover, role: "cover" | "board" = "cover") {
  const way = vec.sub(e.to, e.from), length = vec.length(way), size = (cover === "tile" ? 0.36 : 0.52) * (b.detail > 1 ? 1 : 2), n = Math.max(1, Math.round(length / size)), up = e.kind === "ridge" ? 0.03 : 0.045;
  for (let i = 0; i < n; i++) {
    const a = vec.add(e.from, way, i / n), c = vec.add(e.from, way, Math.min(1, (i + 1.08) / n)), tone = 0.62 + 0.38 * b.random();
    a[1] += up + 0.012 * b.random(); c[1] += up + 0.02;
    if (cover === "tile") b.log("cover", a, c, 0.115, { tint: [tone, tone * 0.95, tone * 0.92], sides: b.detail > 1 ? 9 : 5, taper: 0.9, ends: false });
    else b.beam(role, a, c, 0.3, 0.13, { tint: [tone, tone, tone * 0.96], bevel: 0.05 });
  }
}

/** The smaller of two heights, with the corner between them rounded off over `k` metres. */
const low = (a: number, b: number, k: number) => { const h = Math.max(0, k - Math.abs(a - b)) / k; return Math.min(a, b) - (h * h * k) / 4; };
type Skin = { shape: Shape; top(x: number, z: number): number; ground(x: number, z: number): number; plane(x: number, z: number): Plane };

/** Ranges whose eaves run on into each other share one skin. The rest have their own. */
export function skinsOf(p: HousePlan, cover: "thatch" | "turf"): Skin[] {
  const thick = cover === "thatch" ? 0.42 : 0.24, k = cover === "thatch" ? 0.55 : 0.3, groups: Range[][] = [];
  for (const r of p.ranges) {
    if (r.kind === "tower") continue;
    const host = r.host !== undefined ? p.ranges[r.host] : undefined, beside = host && r.kind === "range" && Math.abs(r.along[0] * host.along[0] + r.along[1] * host.along[1]) < 0.5 && Math.abs(host.eave - r.eave) < 1e-6;
    const home = beside ? groups.find((g) => g.includes(host)) : undefined;
    if (home) home.push(r); else groups.push([r]);
  }
  return groups.map((g) => {
    const others = p.ranges.filter((r) => !g.includes(r) && r.walls.length && r.ridge > Math.max(...g.map((q) => q.eave)) && (r.kind === "tower" || g.some((q) => q.host === r.id && q.kind !== "dormer")));
    const joined = union(g.map((r) => r.cover)), shape = others.length ? clip.difference(joined, ...others.map((o) => [o.walls[o.walls.length - 1]] as [Point[]])) : joined, outer = rings(shape);
    const one = (r: Range, x: number, z: number, soft: number) => {
      let y = Infinity;
      for (const q of r.planes) y = soft ? low(y === Infinity ? 1e3 : y, at(q, x, z), soft) : Math.min(y, at(q, x, z));
      // Beyond the ridge it leans on, a joined range follows the far slope of its host.
      if (r.host !== undefined && g.length > 1 && g.some((h) => h.id === r.host)) for (const q of p.ranges[r.host].planes) if (q.up[0] * r.along[0] + q.up[1] * r.along[1] > 0.5) y = Math.min(y, at(q, x, z) + 0.001);
      return y;
    };
    const ground = (x: number, z: number) => g.reduce((y, r) => Math.max(y, one(r, x, z, 0)), -Infinity);
    const top = (x: number, z: number) => {
      let y = -Infinity;
      for (const r of g) { const h = one(r, x, z, k); y = y === -Infinity ? h : -low(-y, -h, k * 1.3); }
      const d = Math.min(...outer.map((o) => toRing(o, x, z))), edge = Math.min(1, d / 0.3), round = Math.sqrt(1 - (1 - edge) ** 2);
      const uneven = cover === "thatch" ? (noise3(x * 0.9, 1, z * 0.9, 41) - 0.5) * 0.07 + (noise3(x * 3.2, 2, z * 3.2, 42) - 0.5) * 0.035 : (noise3(x * 1.3, 1, z * 1.3, 43) - 0.5) * 0.12 + (noise3(x * 4, 2, z * 4, 44) - 0.5) * 0.05;
      // The skin lies on the hard planes: rounding a ridge down may never let the boards show.
      return Math.max(y + thick * (0.74 + 0.26 * round) + uneven, ground(x, z) + thick * 0.45);
    };
    const plane = (x: number, z: number) => { let best = g[0].planes[0], y = -Infinity; for (const r of g) { let q = r.planes[0], h = Infinity; for (const o of r.planes) { const v = at(o, x, z); if (v < h) { h = v; q = o; } } if (h > y) { y = h; best = q; } } return best; };
    return { shape, top, ground, plane };
  });
}

/** The part of a triangle where a number given at its corners has the sign of `k`. */
export function split(t: Point[], n: number[], k: number) { const o: Point[] = []; t.forEach((p, j) => { const q = t[(j + 1) % 3], x = n[j] * k, y = n[(j + 1) % 3] * k; if (x >= 0) o.push(p); if (x > 0 && y < 0 || x < 0 && y > 0) o.push([p[0] + ((q[0] - p[0]) * x) / (x - y), p[1] + ((q[1] - p[1]) * x) / (x - y)]); }); return o; }
function skins(b: Batch, p: HousePlan, folds: Edge[], cover: "thatch" | "turf", { wear, seed, tint = white }: RoofOptions) {
  const size = b.detail > 1 ? 0.22 : b.detail ? 0.42 : 0.9;
  const number = typeof seed === "number" ? seed : seed.length;
  for (const skin of skinsOf(p, cover)) {
    const outer = rings(skin.shape), all = outer.flat(), xs = steps(Math.min(...all.map((c) => c[0])), Math.max(...all.map((c) => c[0])), size), zs = steps(Math.min(...all.map((c) => c[1])), Math.max(...all.map((c) => c[1])), size), e = 0.12;
    const memo = new Map<string, [V3, V3]>(), corner = ([x, z]: Point): [V3, V3] => {
      const key = `${Math.round(x * 1e4)}/${Math.round(z * 1e4)}`;
      let hit = memo.get(key);
      if (!hit) memo.set(key, hit = [[x, skin.top(x, z), z], vec.unit([skin.top(x - e, z) - skin.top(x + e, z), 2 * e, skin.top(x, z - e) - skin.top(x, z + e)])]);
      return hit;
    };
    const boards = new Map<Plane, ReturnType<typeof board>>();
    for (const cell of tiled(skin.shape, xs, zs)) {
      const loop = area(cell) < 0 ? cell : [...cell].reverse(), cx = loop.reduce((n, c) => n + c[0], 0) / loop.length, cz = loop.reduce((n, c) => n + c[1], 0) / loop.length, plane = skin.plane(cx, cz);
      let q = boards.get(plane);
      if (!q) boards.set(plane, q = board(plane));
      const age = ([x, z]: Point) => wear * 0.9 + (noise3(x * 0.6, number, z * 0.6, 45) - 0.5) * 0.7 + (noise3(x * 2.4, number, z * 2.4, 47) - 0.5) * 0.12 - 0.5;
      const show = (role: "aged" | "cover", part: Point[]) => { if (part.length < 3) return; const s = b.span[role], pts = part.map(corner); b.face(role, pts.map((c) => c[0]), part.map((c) => { const [u, v] = q.flat(c); return [u / s, v / s] as const; }), part.map(([x, z]) => times(tint, (role === "aged" && cover === "thatch" ? 1.75 : 1) * (0.86 + 0.14 * noise3(x * 0.35, 3, z * 0.35, 46)))), pts.map((c) => c[1])); };
      const ages = loop.map(age);
      if (ages.every((a) => a >= 0) || ages.every((a) => a < 0)) show(ages[0] >= 0 ? "aged" : "cover", loop);
      else for (let i = 1; i + 1 < loop.length; i++) { const t = [loop[0], loop[i], loop[i + 1]], n = [ages[0], ages[i], ages[i + 1]]; show("aged", split(t, n, 1)); show("cover", split(t, n, -1)); }
    }
    // The edge: straw cut square, or sods held by a log.
    for (const ring of outer) for (let i = 0; i < ring.length; i++) {
      const a = ring[i], c = ring[(i + 1) % ring.length], l = Math.hypot(c[0] - a[0], c[1] - a[1]), dx = (c[0] - a[0]) / l, dz = (c[1] - a[1]) / l, n: V3 = [-dz, 0, dx];
      const walls = p.ranges.some((r) => r.walls.length && inside(r.walls[r.walls.length - 1], (a[0] + c[0]) / 2 - dz * 0.03, (a[1] + c[1]) / 2 + dx * 0.03) && r.ridge > skin.top((a[0] + c[0]) / 2, (a[1] + c[1]) / 2));
      if (walls) continue;
      const stops = [0, l, ...xs.map((x) => (x - a[0]) / dx), ...zs.map((z) => (z - a[1]) / dz)].filter((u) => u >= 0 && u <= l + 1e-9).sort((x, y) => x - y).filter((u, j, list) => !j || u - list[j - 1] > 1e-4);
      for (let j = 0; j + 1 < stops.length; j++) {
        const [u0, u1] = [stops[j], stops[j + 1]], p0: Point = [a[0] + dx * u0, a[1] + dz * u0], p1: Point = [a[0] + dx * u1, a[1] + dz * u1], t0 = corner(p0)[0], t1 = corner(p1)[0], y0 = skin.ground(...p0) - 0.015, y1 = skin.ground(...p1) - 0.015, s = b.span.aged;
        const dark = times(tint, cover === "thatch" ? 0.78 : 0.5), deep = times(tint, cover === "thatch" ? 0.42 : 0.3);
        b.face(cover === "thatch" ? "cover" : "aged", [[p0[0], y0, p0[1]], [p1[0], y1, p1[1]], t1, t0], [[y0 / s, u0 / s], [y1 / s, u1 / s], [t1[1] / s, u1 / s], [t0[1] / s, u0 / s]].map(([v, u]) => [u * 2, v * 0.6] as const), [deep, deep, dark, dark], n);
      }
    }
    if (cover === "turf") grow(b, skin, outer, number, wear);
  }
  for (const f of folds) if (cover === "thatch" && f.kind === "ridge" && f.range.kind !== "lean" && f.range.kind !== "tower") cap(b, p, f, wear, tint);
}

/** The ridge of a straw roof: a saddle of fresh straw with a cut edge, pinned down by hazel rods. */
function cap(b: Batch, p: HousePlan, f: Edge, wear: number, tint: Tint) {
  const skin = skinsOf(p, "thatch").filter((s) => insideShape(s.shape, (f.from[0] + f.to[0]) / 2, (f.from[2] + f.to[2]) / 2)).sort((x, y) => y.ground(f.from[0], f.from[2]) - x.ground(f.from[0], f.from[2]))[0];
  if (!skin) return;
  const way = vec.sub(f.to, f.from), length = vec.length(way), along = vec.unit(way), small = f.range.kind === "dormer", n = Math.max(2, Math.round(length / (b.detail > 1 ? 0.09 : 0.3))), reach = small ? 0.24 : 0.56, tone = times(blend(tint, white, 0.4), 1);
  const drop = (i: number, side: number, share: number, lift: number): V3 => {
    const u = length * (i / n), wave = small ? 0 : 0.11 * Math.abs(Math.sin((u / 0.62) * Math.PI)), w = (reach + wave) * share, x = f.from[0] + along[0] * u + along[2] * side * w, z = f.from[2] + along[2] * u - along[0] * side * w;
    return [x, skin.top(x, z) + lift, z];
  };
  const thick = 0.075, rows = [0, 0.3, 0.65, 1], s = b.span.cover;
  for (const side of [-1, 1]) for (let i = 0; i < n; i++) {
    for (let k = 0; k + 1 < rows.length; k++) {
      const quad = [drop(i, side, rows[k], thick), drop(i, side, rows[k + 1], thick), drop(i + 1, side, rows[k + 1], thick), drop(i + 1, side, rows[k], thick)], uv = [[i, rows[k]], [i, rows[k + 1]], [i + 1, rows[k + 1]], [i + 1, rows[k]]].map(([j, v]) => [(length * j) / n / s, (v * reach) / s] as const);
      const normal = vec.unit([along[2] * side * rows[k + 1] * 1.4, 1, -along[0] * side * rows[k + 1] * 1.4]);
      b.face("cover", side < 0 ? quad : quad.reverse(), side < 0 ? uv : [...uv].reverse(), tone, normal);
    }
    const lipA = drop(i, side, 1, thick), lipB = drop(i + 1, side, 1, thick), quad = [lipB, lipA, drop(i, side, 1, -0.02), drop(i + 1, side, 1, -0.02)];
    b.face("cover", side < 0 ? quad : quad.reverse(), [[0, 0.1], [0.1, 0.1], [0.1, 0], [0, 0]], times(tone, 0.5));
  }
  if (b.detail < 2 || small) return;
  const rod = (i: number, side: number, share: number) => drop(i, side, share, thick + 0.012);
  for (const side of [-1, 1]) for (let i = 0; i + 6 <= n; i += 6) {
    for (const share of [0.32, 0.78]) b.log("board", rod(i, side, share), rod(i + 6, side, share), 0.011, { sides: 4, ends: false, tint: [0.62, 0.5, 0.36] });
    b.log("board", rod(i, side, 0.32), rod(i + 3, side, 0.78), 0.009, { sides: 4, ends: false, tint: [0.62, 0.5, 0.36] });
    b.log("board", rod(i + 3, side, 0.78), rod(i + 6, side, 0.32), 0.009, { sides: 4, ends: false, tint: [0.62, 0.5, 0.36] });
  }
  void wear;
}

/** Grass on a turf roof: longer and drier at the ridge, thick where rain collects. */
function grow(b: Batch, skin: Skin, outer: Point[][], seed: number, wear: number) {
  const r = b.random, box = new THREE.Box2().setFromPoints(outer.flat().map(([x, z]) => new THREE.Vector2(x, z))), size = box.getSize(new THREE.Vector2()), n = Math.round(size.x * size.y * (b.detail > 1 ? 95 : b.detail ? 22 : 0));
  for (let i = 0; i < n; i++) {
    const x = box.min.x + size.x * r(), z = box.min.y + size.y * r(), patch = noise3(x * 0.8, seed, z * 0.8, 47);
    if (!insideShape(skin.shape, x, z) || r() > 0.35 + patch) continue;
    const y = skin.top(x, z) - 0.02, tall = (0.09 + 0.22 * patch * r() + 0.12 * r() ** 4) * (b.detail > 1 ? 1 : 1.5) * (0.8 + 0.5 * wear), dry = smooth(0.35, 0.9, noise3(x * 0.5, 5, z * 0.5, 48) + r() * 0.35);
    const fall: Point = [skin.top(x - 0.05, z) - skin.top(x + 0.05, z), skin.top(x, z - 0.05) - skin.top(x, z + 0.05)], steep = Math.hypot(...fall) || 1, out: Point = [fall[0] / steep, fall[1] / steep];
    const tint = times(blend([0.5, 0.72, 0.28], [0.95, 0.85, 0.5], dry), 0.55 + 0.4 * r());
    for (let k = 0; k < 2; k++) {
      const a = r() * 7, w = (b.detail > 1 ? 0.009 : 0.022), dx = Math.cos(a), dz = Math.sin(a), lean = (0.2 + r() * 0.6) * tall, ox = x + (r() - 0.5) * 0.07, oz = z + (r() - 0.5) * 0.07, k = dx * out[0] + dz * out[1] < 0 ? -w : w;
      // A blade is as thin as paper. Turn its lit side down the slope, where people see it from.
      b.face("leaf", [[ox - dz * k, y, oz + dx * k], [ox + dz * k, y, oz - dx * k], [ox + dx * lean, y + tall, oz + dz * lean]], [[0, 0], [1, 0], [0.5, 1]], [times(tint, 0.5), times(tint, 0.5), tint], vec.unit([out[0] * 0.65, 0.75, out[1] * 0.65]));
    }
  }
}

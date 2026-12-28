// Fences that fit: any line over any ground, with a whole number of posts and boards, and gaps where people walk.
import { type Batch, blend, type Tint, times, type V3, vec, white } from "./mesh.ts";
import type { Point } from "./shape.ts";
import type { FenceKind } from "./styles.ts";
import type { Ground } from "./walls.ts";

export type Post = { at: Point; foot: number; top: number; corner: boolean };
export type Bay = { a: Post; b: Post; /** Uprights between the two posts, each with the ground below it. */ boards: { at: Point; foot: number; top: number }[] };
export type Gate = { left: Post; right: Post; wide: number };
export type Fence = { kind: FenceKind; posts: Post[]; bays: Bay[]; gates: Gate[]; high: number };
/** A gap in the line: metres from its start to the middle, and its width. */
export type Gap = { at: number; wide: number };
const make: Record<FenceKind, { bay: number; high: number; board: number; deep: number }> = { wattle: { bay: 1.9, high: 1.05, board: 0.42, deep: 0.45 }, rail: { bay: 2.3, high: 1.1, board: 0, deep: 0.5 }, picket: { bay: 2, high: 1.05, board: 0.125, deep: 0.5 }, "dry-wall": { bay: 3, high: 1.05, board: 0, deep: 0.25 } };

export function fence(line: Point[], ground: Ground, kind: FenceKind, gaps: Gap[] = [], closed = false): Fence {
  const { bay, high, board, deep } = make[kind], posts: Post[] = [], bays: Bay[] = [], gates: Gate[] = [], path = closed ? [...line, line[0]] : line;
  const post = (at: Point, corner: boolean): Post => { const old = posts.find((p) => Math.hypot(p.at[0] - at[0], p.at[1] - at[1]) < 0.05); if (old) { old.corner ||= corner; return old; } const g = ground(...at), p = { at, foot: g - deep, top: g + high, corner }; posts.push(p); return p; };
  let done = 0;
  for (let i = 0; i + 1 < path.length; i++) {
    const [ax, az] = path[i], [bx, bz] = path[i + 1], l = Math.hypot(bx - ax, bz - az), at = (u: number): Point => [ax + ((bx - ax) * u) / l, az + ((bz - az) * u) / l];
    const mine = gaps.map((g) => [g.at - done - g.wide / 2, g.at - done + g.wide / 2] as Point).filter(([u0, u1]) => u1 > 0.05 && u0 < l - 0.05).map(([u0, u1]): Point => [Math.max(0, u0), Math.min(l, u1)]).sort((a, b) => a[0] - b[0]);
    let u = 0;
    for (const [g0, g1] of [...mine, [l, l] as Point]) {
      const run = g0 - u;
      if (run > 0.12) {
        const n = Math.max(1, Math.ceil(run / bay - 0.15));
        for (let k = 0; k < n; k++) {
          const u0 = u + (run * k) / n, u1 = u + (run * (k + 1)) / n, a = post(at(u0), u0 < 1e-6 || k === 0), b = post(at(u1), u1 > l - 1e-6 || k === n - 1), m = board ? Math.max(1, Math.round((u1 - u0) / board)) : 0;
          bays.push({ a, b, boards: Array.from({ length: m }, (_, j) => { const t = (j + 0.5) / m, p = at(u0 + (u1 - u0) * t), g = ground(...p); return { at: p, foot: kind === "wattle" ? g - 0.2 : g + 0.05, top: Math.max(g + high * 0.6, a.top + (b.top - a.top) * t) }; }) });
        }
      }
      if (g1 > g0) gates.push({ left: post(at(g0), true), right: post(at(g1), true), wide: g1 - g0 });
      u = g1;
    }
    done += l;
  }
  return { kind, posts, bays, gates, high };
}

export type FenceLook = { tint?: Tint; wear?: number; /** Only ever seen from far away: fewer rods and no worked edges. */ far?: boolean };
export function drawFence(b: Batch, f: Fence, ground: Ground, { tint = white, wear = 0.3, far = false }: FenceLook = {}) {
  const r = b.random, fine = b.detail > 1, p3 = (p: Point, y: number): V3 => [p[0], y, p[1]], grey = (k: number): Tint => blend([k, k * 0.95, k * 0.9], [k * 0.82, k * 0.82, k * 0.82], wear);
  const lean = (): V3 => [(r() - 0.5) * 0.1 * wear, 0, (r() - 0.5) * 0.1 * wear], tops = new Map<Post, V3>();
  if (f.kind !== "dry-wall") for (const p of f.posts) {
    const top = vec.add(p3(p.at, p.top + (f.kind === "picket" ? 0.04 : 0.06)), lean()), big = p.corner ? 1.25 : 1;
    tops.set(p, top);
    if (f.kind === "picket") { b.beam("paint", p3(p.at, p.foot), top, 0.1 * big, 0.1 * big, { tint }); b.block("paint", vec.add(top, [0, 0.02, 0]), [0.14 * big, 0.04, 0.14 * big], [1, 0, 0], [0, 1, 0], { tint }); }
    else b.log("board", p3(p.at, p.foot), top, (f.kind === "rail" ? 0.075 : 0.05) * big, { sides: fine ? 7 : 5, taper: 0.85, rough: 0.01, tint: grey(0.62 + 0.2 * r()) });
  }
  for (const { a, b: e, boards } of f.bays) {
    const way = vec.sub(p3(e.at, 0), p3(a.at, 0)), l = vec.length(way), along = vec.unit(way), side: V3 = [-along[2], 0, along[0]];
    if (f.kind === "picket") {
      const at = (p: Post, h: number) => vec.add(p3(p.at, p.top - f.high + h), side, -0.05);
      for (const h of [0.3, 0.8]) b.beam("paint", at(a, h), at(e, h), 0.045, 0.08, { tint: times(tint, 0.92) });
      for (const q of boards) { if (r() < Math.max(0, wear - 0.5) * 0.25) continue; const c = vec.add(p3(q.at, 0), side, 0.0), k = 0.93 + 0.1 * r(), top = q.top - 0.06, w = 0.082, x = (u: number, y: number, z: number) => vec.add(vec.add([c[0], y, c[2]], along, u), side, z), y = [0, 1, 0] as V3; b.block("paint", x(0, (q.foot + top) / 2, 0), [w, top - q.foot, 0.022], along, y, { tint: times(tint, k), bevel: 0.004 }); for (const s of [1, -1]) { const t = [x(-w / 2, top, 0.011 * s), x(w / 2, top, 0.011 * s), x(0, top + 0.07, 0.011 * s)]; b.face("paint", s > 0 ? t : t.reverse(), [[0, 0], [0.08, 0], [0.04, 0.06]], times(tint, k)); } }
    } else if (f.kind === "rail") {
      for (const h of [0.35, 0.68, 1.0]) { const j = () => (r() - 0.5) * 0.07, over = vec.add([0, 0, 0], along, 0.13), o = (r() < 0.5 ? 1 : -1) * 0.02; b.beam("board", vec.add(vec.sub(p3(a.at, a.top - f.high + h + j()), over), side, o), vec.add(vec.add(p3(e.at, e.top - f.high + h + j()), over), side, -o), 0.055, 0.1, { rough: far ? 0 : 0.018, tint: grey(0.66 + 0.24 * r()), bevel: far ? 0 : 0.015 }); }
    } else if (f.kind === "wattle") {
      for (const q of boards) b.log("board", p3(q.at, q.foot), p3(q.at, q.top + 0.06 + 0.06 * r()), far ? 0.026 : 0.02, { sides: far ? 3 : fine ? 5 : 4, tint: grey(0.5 + 0.2 * r()), taper: 0.8 });
      // Each withy goes in front of one stake and behind the next, and the one above it the other way round.
      const rows = fine ? 15 : far ? 5 : 7, stakes = [{ at: a.at, y: a.top - f.high }, ...boards.map((q) => ({ at: q.at, y: Math.max(q.top - f.high, ground(...q.at)) })), { at: e.at, y: e.top - f.high }];
      for (let k = 0; k < rows; k++) { const h = 0.07 + ((f.high - 0.12) * k) / (rows - 1), c = grey(0.55 + 0.35 * r()); for (let i = 0; i + 1 < stakes.length; i++) { const s = (i + k) % 2 ? 1 : -1, v = (q: (typeof stakes)[0], o: number) => vec.add(p3(q.at, q.y + h + (r() - 0.5) * 0.015), side, o * 0.03); b.log("board", v(stakes[i], s), v(stakes[i + 1], -s), fine ? 0.017 : far ? 0.055 : 0.036, { sides: far ? 3 : fine ? 5 : 4, tint: c, ends: false }); } }
    } else {
      // Dry stone: two faces that lean together, courses that follow the ground, and a row of stones on edge.
      const n = fine ? 5 : 3, batter = (h: number) => 0.6 - 0.2 * h, step = (f.high - 0.22) / n, y = (u: number) => ground(a.at[0] + along[0] * u, a.at[1] + along[2] * u);
      for (let c = -1; c < n; c++) for (let u = -(0.2 * r()); u < l;) {
        const w = Math.min(l + 0.05 - u, (0.24 + 0.34 * r()) * (fine ? 1 : 1.9)), h = (c + 0.5) * step, k = 0.62 + 0.4 * r(), m = u + w / 2;
        if (w > 0.06) b.block("base", [a.at[0] + along[0] * m, y(m) + h, a.at[1] + along[2] * m], [w * 1.0, step * (0.98 + 0.1 * r()), batter(h / f.high) + 0.06 * r()], vec.unit([along[0], (y(m + 0.3) - y(m - 0.3)) / 0.6, along[2]]), [0, 1, 0], { bevel: far ? 0 : 0.03, loose: 0.035, tint: [k, k * 0.98, k * 0.93] });
        u += w;
      }
      for (let u = 0.05; u < l;) { const w = (0.09 + 0.08 * r()) * (fine ? 1 : 2.4), k = 0.66 + 0.36 * r(), turn = 0.12 + (r() - 0.5) * 0.2, way0 = vec.unit([along[0], turn, along[2]]); b.block("base", [a.at[0] + along[0] * u, y(u) + f.high - 0.12, a.at[1] + along[2] * u], [w, 0.24 + 0.08 * r(), 0.4], way0, vec.cross(side, way0), { bevel: far ? 0 : 0.025, loose: 0.03, tint: [k, k * 0.98, k * 0.94] }); u += w * 1.05; }
    }
  }
}
/** The leaf of a garden gate, hung at the origin on its left post. */
export function gateLeaf(b: Batch, g: Gate, kind: FenceKind, { tint = white }: FenceLook = {}) {
  const way = vec.sub([g.right.at[0], 0, g.right.at[1]], [g.left.at[0], 0, g.left.at[1]]), a = vec.unit(way), w = g.wide - 0.16, up: V3 = [0, 1, 0], role = kind === "picket" ? "paint" as const : "board" as const, c = kind === "picket" ? tint : [0.75, 0.68, 0.6] as Tint, at = (u: number, y: number): V3 => vec.add([0, y, 0], a, u + 0.08), n = Math.max(4, Math.round(w / 0.14));
  for (const y of [0.25, 0.8]) b.beam(role, at(0, y), at(w, y), 0.04, 0.08, { tint: c });
  b.beam(role, at(0.03, 0.27), at(w - 0.03, 0.78), 0.035, 0.07, { tint: c });
  for (let i = 0; i < n; i++) b.block(role, vec.add(at((w * (i + 0.5)) / n, 0.5 + 0.05 * Math.sin((Math.PI * (i + 0.5)) / n)), vec.cross(a, up), 0.03), [Math.min(0.09, (w / n) * 0.75), 0.86 + 0.1 * Math.sin((Math.PI * (i + 0.5)) / n), 0.02], a, up, { tint: c, bevel: 0.004 });
}

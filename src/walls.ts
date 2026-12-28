// The skin of a house: what fills the frame, how the openings are made, and what stands in them. Each way of building
// has its own corners, heads and gables.
import { type Batch, blend, hex, type Tint, times, type V3, vec, white } from "./mesh.ts";
import { type Frame, type Member } from "./frame.ts";
import { noise3 } from "./noise.ts";
import { type Edge, split } from "./roof.ts";
import { type Layout, onWall, type Opening, topAt, type Wall } from "./rooms.ts";
import { type Range, rangeHeight } from "./plan.ts";
import { across, area, clip, cut, inside, outOf, place, type Point, type Shape, steps, tiled } from "./shape.ts";
import type { Role } from "./styles.ts";

export type Ground = (x: number, z: number) => number;
export type Hours = { on: number; off: number };
export type Dressing = {
  layout: Layout; frame: Frame; folds: Edge[]; ground: Ground;
  /** The batch for each storey, and the one for the roof. */
  storey(s: number): Batch; roof: Batch;
  /** The part that holds the floor over a storey. It comes off together with what stands on it. */
  over(s: number): Batch;
  /** 0 is new, 1 is run down. */
  wear: number; seed: number;
  /** Colour of the walls, of the doors and shutters, and of the window frames. */
  tint: Tint; paint: Tint; frames: Tint;
  hours: Map<string, Hours>;
  /** Leave out everything that nobody sees from the street. */
  shell: boolean;
};
const X: V3 = [1, 0, 0];
export const alongOf = (w: Wall): V3 => [(w.b[0] - w.a[0]) / w.length, 0, (w.b[1] - w.a[1]) / w.length];
export const outOfWall = (w: Wall): V3 => [w.out[0], 0, w.out[1]];

/** The outline of an opening, grown by `g`, with its arch. */
export function hole(o: Opening, g = 0, parts = 8): Point[] {
  const a = o.u - o.wide / 2 - g, b = o.u + o.wide / 2 + g, low = o.low - (o.kind === "door" ? 0 : g);
  if (!o.arch) return [[a, low], [b, low], [b, o.high + g], [a, o.high + g]];
  const r = (o.wide ** 2 / 4 + o.arch ** 2) / (2 * o.arch), cy = o.high - r, t = Math.asin(Math.min(1, o.wide / 2 / r));
  return [[a, low], [b, low], ...Array.from({ length: parts + 1 }, (_, i): Point => { const q = t - (2 * t * i) / parts; return [o.u + Math.sin(q) * (r + g), cy + Math.cos(q) * (r + g)]; })];
}
/** The height of an opening above a place on its sill. */
const headAt = (o: Opening, u: number) => { if (!o.arch) return o.high; const r = (o.wide ** 2 / 4 + o.arch ** 2) / (2 * o.arch); return o.high - r + Math.sqrt(Math.max(0, r * r - (u - o.u) ** 2)); };

type SheetOptions = { tint?: Tint; size?: number; back?: boolean; /** Where the second finish lies, as a number that is positive inside its patches. */ patch?: { role: Role; where(u: number, v: number): number; tint?: Tint } };
/** A flat skin on a wall, `out` metres in front of its outer face. */
export function sheet(b: Batch, w: Wall, role: Role, out: number, shape: Shape, { tint = white, size = 0.6, back = false, patch }: SheetOptions = {}) {
  const all = shape.flat(2) as Point[];
  if (!all.length) return;
  const range = (i: 0 | 1): [number, number] => [Math.min(...all.map((p) => p[i])), Math.max(...all.map((p) => p[i]))], step = size * (b.detail > 1 ? 1 : b.detail ? 1.8 : 4), shift = w.a[0] * 0.37 + w.a[1] * 0.61;
  const show = (r: Role, loop: Point[], c: Tint) => { const s = b.span[r], pts = back ? [...loop].reverse() : loop; b.face(r, pts.map(([u, v]) => onWall(w, u, v, out)), pts.map(([u, v]) => [(u + shift) / s, v / s] as const), c); };
  for (const cell of tiled(shape, steps(...range(0), step), steps(...range(1), step))) {
    const loop = area(cell) > 0 ? cell : [...cell].reverse();
    if (!patch || !b.detail) { show(role, loop, tint); continue; }
    for (let i = 1; i + 1 < loop.length; i++) {
      const t = [loop[0], loop[i], loop[i + 1]], n = t.map(([u, v]) => patch.where(u, v));
      const old = split(t, n, 1), fresh = split(t, n, -1);
      if (old.length > 2) show(patch.role, old, patch.tint ?? tint);
      if (fresh.length > 2) show(role, fresh, tint);
    }
  }
}
/** The sides of an opening, from one depth to another. */
function reveal(b: Batch, w: Wall, role: Role, ring: Point[], from: number, to: number, tint: Tint) {
  const s = b.span[role];
  ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length]; b.face(role, [onWall(w, ...p, from), onWall(w, ...q, from), onWall(w, ...q, to), onWall(w, ...p, to)], [[p[0] / s, p[1] / s], [q[0] / s, q[1] / s], [q[0] / s, (q[1] + from - to) / s], [p[0] / s, (p[1] + from - to) / s]], times(tint, 0.8)); });
}
export const wallShape = (w: Wall, low = w.y0, lift = 0): Shape => { const over = w.roof ? lift : 0; return [[[[0, low], [w.length, low], ...[...w.top].reverse().map(([u, y]): Point => [u, y + over])]]]; };
/** Whether the wall turns inwards at its start or end, where another wall comes towards you. */
function corner(l: Layout, w: Wall, end: 0 | 1): "out" | "in" | "on" {
  const p = end ? w.b : w.a, d = end ? 1 : -1, a = alongOf(w), test = (s: number, o: number) => l.plan.floor(w.storey).some((r) => inside(r, p[0] + a[0] * d * s + w.out[0] * o, p[1] + a[2] * d * s + w.out[1] * o));
  return test(0.05, 0.05) ? "in" : test(0.05, -0.05) ? "on" : "out";
}

/** Where the walls end and the gables begin. Gables belong to the roof, so that they go when it is lifted off. */
const eaves = (d: Dressing, w: Wall) => (w.roof && !d.shell ? (w.storey + 1) * d.layout.plan.storey : Infinity);
const batchOf = (d: Dressing, b: Batch, w: Wall, o: Opening) => (o.low > eaves(d, w) - 0.4 ? d.roof : b);
/** A sheet over the whole wall. What rises past the eaves goes with the roof. */
function face(d: Dressing, b: Batch, w: Wall, role: Role, z: number, shape: Shape, o: Parameters<typeof sheet>[5]) {
  const y = eaves(d, w), box = (v0: number, v1: number): [Point[]] => [[[-2, v0], [w.length + 2, v0], [w.length + 2, v1], [-2, v1]]];
  if (Math.max(...shape.flatMap((q) => q[0].map((c) => c[1]))) < y + 0.05) { sheet(b, w, role, z, shape, o); return; }
  // The two overlap a little, so that no light comes through between them.
  sheet(b, w, role, z, clip.intersection(shape, box(-20, y)), o);
  sheet(d.roof, w, role, z, clip.intersection(shape, box(y - 0.02, 60)), o);
}

export function skin(d: Dressing) {
  const { layout: l, tint } = d, { style, plan: p } = l, t = style.wall;
  for (const w of l.walls) {
    const b = d.storey(w.storey), holes = w.openings.map((o) => [hole(o)] as [Point[]]), pure = pureGable(l, w), coped = p.options.verge < 0 && w.roof && w.top.length > 1;
    const solid = holes.length ? clip.difference(wallShape(w, w.y0, coped ? 0 : -0.01), ...holes) : wallShape(w, w.y0, coped ? 0 : -0.01);
    if (style.build === "frame") {
      // The plaster ends inside its corner posts and its sill, whose edges are taken off.
      const n = d.seed % 97, box = (u0: number, u1: number, v0: number, v1: number): [Point[]] => [[[u0, v0], [u1, v0], [u1, v1], [u0, v1]]], e = 0.05;
      face(d, b, w, "wall", -0.035, clip.difference(solid, box(-1, e, w.y0 - 1, 40), box(w.length - e, w.length + 1, w.y0 - 1, 40), box(-1, w.length + 1, w.y0 - 1, w.y0 + e)), { tint, size: 0.4, patch: { role: "worn", tint: times(tint, 0.94), where: (u, v) => { const [x, , z] = onWall(w, u, 0), low = Math.max(0, 1 - (v - w.y0) / 1.1) * (w.storey ? 0.12 : 0.3); return noise3(x * 0.9 + n, v * 0.9, z * 0.9, 61) * 0.7 + noise3(x * 3.1, v * 3.1 + n, z * 3.1, 62) * 0.3 + low - (1.12 - 0.62 * d.wear); } } });
      for (const o of w.openings) reveal(batchOf(d, b, w, o), w, o.kind === "door" || !o.arch ? "timber" : "wall", hole(o), -0.035, -t, white);
    } else if (style.build === "log") logs(d, b, w);
    else {
      const niches = pure && style.build === "brick" ? niche(l, w) : [];
      let shape = niches.length ? clip.difference(solid, ...niches.map((o) => [hole(o)] as [Point[]])) : solid;
      if (pure && style.build === "brick") shape = clip.union(shape, clip.difference(crow(w), wallShape(w)));
      face(d, b, w, "wall", 0, shape, { tint, patch: style.build === "brick" ? { role: "worn", tint: times(tint, 0.95), where: (u, v) => { const [x, , z] = onWall(w, u, 0); return noise3(x * 0.6, v * 0.6 + d.seed % 31, z * 0.6, 63) * 0.75 + noise3(x * 2.6, v * 2.6, z * 2.6, 64) * 0.25 - (1.02 - 0.55 * d.wear); } } : undefined });
      for (const o of niches) { const g = batchOf(d, b, w, o); reveal(g, w, "wall", hole(o), 0, -0.1, tint); sheet(g, w, "inner", -0.1, [[hole(o)]], { tint: [0.94, 0.92, 0.86] }); }
      for (const o of w.openings) reveal(batchOf(d, b, w, o), w, style.build === "brick" ? "wall" : "block", hole(o), 0, -t, tint);
      if (style.build === "stone") stones(d, b, w); else bricks(d, b, w, pure);
      if (coped) coping(d, d.roof, w, pure);
    }
    if (!d.shell) {
      const grow = [corner(l, w, 0) === "in" ? -t : 0, w.length + (corner(l, w, 1) === "in" ? t : 0)], wide: Shape = [[[[grow[0], w.y0], [grow[1], w.y0], [grow[1], (w.storey + 1) * p.storey], [grow[0], (w.storey + 1) * p.storey]]]];
      if (style.build !== "log") sheet(b, w, "inner", -t, clip.difference(wide, ...holes), { back: true, tint: [0.96, 0.94, 0.9] });
      if (w.roof && w.top.length > 2 && style.build !== "log") sheet(d.roof, w, "inner", -t, clip.difference(wallShape(w, (w.storey + 1) * p.storey, -0.05), ...holes), { back: true, tint: [0.8, 0.76, 0.7] });
    }
    for (const o of w.openings) if (o.kind === "window") window(d, batchOf(d, b, w, o), w, o); else doorway(d, b, w, o);
  }
  for (const r of p.ranges) if (r.kind === "dormer") dormer(d, r);
  plinth(d);
  soffits(d);
  timbers(d);
  if (p.options.verge > 0) barges(d);
}
/** One range ends in this wall and nothing else touches its slopes. */
const pureGable = (l: Layout, w: Wall) => { if (!w.roof || w.top.length !== 3 || Math.abs(w.top[0][1] - w.top[2][1]) > 0.05) return false; const r = l.plan.ranges[w.range]; return r.kind === "range" && [0.1, 0.5, 0.9].every((k) => { const [x, , z] = onWall(w, w.length * k, 0, 0.3); return l.plan.roof(x, z) < topAt(w, w.length * k) - 0.4; }); };

/** The front and the cheeks of a dormer. They stand on the roof that it breaks through. */
function dormer(d: Dressing, r: Range) {
  const { layout: l, roof: b } = d, { style, plan: p } = l, host = (x: number, z: number) => rangeHeight(p.ranges[r.host!], x, z), half = r.span / 2, front = r.length / 2, frame = style.build === "frame", role: Role = frame ? "wall" : style.build === "brick" ? "wall" : "board", tint = role === "board" ? d.frames : d.tint;
  const make = (a: Point, c: Point, top: Point[]): Wall => { const length = Math.hypot(c[0] - a[0], c[1] - a[1]); return { id: `dormer${r.id}`, storey: 0, range: r.id, a, b: c, out: outOf(a, c), length, y0: 0, roof: true, top, openings: [] }; };
  const face = make(place(r, front, half), place(r, front, -half), [[0, r.eave], [half, r.ridge], [r.span, r.eave]]), turn = Math.sign(face.out[0] * r.along[0] + face.out[1] * r.along[1]);
  const wall = turn > 0 ? face : make(place(r, front, -half), place(r, front, half), face.top), low = host(...place(r, front, 0)) - 0.1, o: Opening = { id: `dormer${r.id}`, kind: "window", u: half, wide: r.span - 0.42, low: low + 0.36, high: r.eave - 0.02, arch: style.build === "brick" ? 0.12 : 0, room: "loft" };
  const board: Shape = clip.difference([[[[0, low], [r.span, low], [r.span, r.eave], [half, r.ridge - 0.02], [0, r.eave]]]], [hole(o)]);
  sheet(b, wall, role, frame ? -0.03 : 0, board, { tint });
  reveal(b, wall, frame ? "timber" : role, hole(o), 0, -0.2, tint);
  d.hours.set(o.id, d.hours.get(o.id) ?? { on: 0, off: 0 });
  window(d, b, wall, o);
  { const post = frame ? "timber" as const : "paint" as const, c: Tint = frame ? [0.9, 0.88, 0.86] : d.frames; for (const u of [0.07, r.span - 0.07]) b.beam(post, onWall(wall, u, low, -0.03), onWall(wall, u, r.eave + 0.02, -0.03), 0.13, 0.13, { up: outOfWall(wall), tint: c }); for (const v of [o.low - 0.06, o.high + 0.06]) b.beam(post, onWall(wall, 0, v, -0.02), onWall(wall, r.span, v, -0.02), 0.12, 0.12, { tint: c }); }
  for (const s of [-1, 1]) {
    // From the front back to where the slope swallows the cheek.
    const f = place(r, front, s * half), h0 = host(...f), rise = (host(...place(r, -front, s * half)) - h0) / r.length, back = Math.min(r.length, (r.eave - h0) / rise), e = place(r, front - back, s * half), way = outOf(f, e), side = across(r.along), out = (way[0] * side[0] + way[1] * side[1]) * s > 0, w = out ? make(f, e, [[0, r.eave], [back, r.eave]]) : make(e, f, [[0, r.eave], [back, r.eave]]);
    sheet(b, w, role, 0, [[out ? [[0, h0 - 0.1], [back, r.eave], [0, r.eave]] : [[back, h0 - 0.1], [back, r.eave], [0, r.eave]]]], { tint: times(tint, 0.95) });
  }
}

// ---- The frame

function timbers(d: Dressing) {
  const { layout: l, frame: f } = d, p = l.plan, frame = l.style.build === "frame", r = d.storey(0).random;
  const tone = (): Tint => { const k = 0.8 + 0.3 * r(); return blend([k, k, k], [k * 0.86, k * 0.88, k * 0.92], d.wear * 0.8); };
  const batch = (m: Member) => (m.storey > 8 || m.id.includes(".gable") ? d.roof : m.kind === "joist" || m.kind === "summer" && !m.wall ? d.over(m.storey) : d.storey(m.storey));
  for (const m of f.members.values()) {
    if (m.stone || m.kind === "footing" || m.kind === "pier" || m.kind === "lintel") continue;
    const b = batch(m), role: Role = m.wall && frame ? "timber" : "board", rough = frame && m.wall ? 0.012 : 0.008;
    if (m.wall && !frame) { if (m.kind === "summer" && !d.shell) b.beam("timber", m.from, m.to, m.wide, m.deep, { tint: tone() }); continue; }
    if (m.wall && m.kind !== "tie") { b.beam(role, m.from, m.to, m.wide, m.deep, { up: m.up, rough, tint: tone() }); continue; }
    if (m.kind === "joist") {
      // The ends of the joists show where a storey stands forward.
      const next = p.ranges[Number(m.id.split(".")[1])]?.walls[m.storey + 1], here = p.ranges[Number(m.id.split(".")[1])]?.walls[m.storey];
      if (!d.shell) b.beam("board", m.from, m.to, m.wide, m.deep, { tint: times(tone(), 0.85) });
      else if (next && here) for (const [e, o] of [[m.to, m.from], [m.from, m.to]] as const) if (!inside(here, e[0], e[2])) b.beam("timber", e, vec.add(e, vec.unit(vec.sub(o, e)), 0.75), m.wide, m.deep, { tint: tone() });
      continue;
    }
    if (m.kind === "rafter") {
      if (!d.shell) b.beam("board", m.from, m.to, m.wide, m.deep, { tint: times(tone(), 0.8), up: [0, 1, 0] });
      else if (d.roof.detail) { const foot = p.ranges.some((q) => q.walls.length && inside(q.walls[q.walls.length - 1], m.from[0], m.from[2])); if (!foot) b.beam("board", m.from, vec.mix(m.from, m.to, Math.min(1, 0.9 / vec.length(vec.sub(m.to, m.from)))), m.wide, m.deep, { tint: times(tone(), 0.75), bevel: 0 }); }
      continue;
    }
    // The posts in a plastered wall stand a little proud of the plaster.
    const proud = m.kind === "post" ? 0.05 : 0;
    if (!d.shell) b.beam(m.storey > 8 ? "board" : "timber", m.from, m.to, m.wide + proud, m.deep + proud, { up: m.up, rough, tint: tone() });
  }
}
/** Boards below a storey that stands forward. */
function soffits(d: Dressing) {
  const p = d.layout.plan;
  for (let s = 1; s < Math.max(...p.ranges.map((r) => r.walls.length)); s++) {
    const over = p.floor(s).map((r) => [r] as [Point[]]), under = p.floor(s - 1).map((r) => [r] as [Point[]]), b = d.storey(s - 1);
    if (!over.length) continue;
    for (const cell of tiled(clip.difference(over, ...under.map((u) => [u])), steps(-20, 20, 1.5), steps(-20, 20, 1.5))) { const y = s * p.storey - 0.02, loop = area(cell) > 0 ? cell : [...cell].reverse(); b.panel("board", loop.map(([x, z]) => [x, y, z]), X, [0, 0, 1], [0.5, 0.45, 0.4]); }
  }
}

// ---- Stone and brick

function plinth(d: Dressing) {
  const { layout: l, ground } = d, { style } = l, b = d.storey(0), high = style.build === "brick" ? 0.32 : style.build === "stone" ? 0.1 : 0, out = style.build === "frame" ? 0.05 : style.build === "log" ? -0.02 : 0.06;
  for (const w of l.walls) {
    if (w.storey) continue;
    const e0 = corner(l, w, 0) === "out" ? -out : corner(l, w, 0) === "in" ? out : 0, e1 = w.length + (corner(l, w, 1) === "out" ? out : corner(l, w, 1) === "in" ? -out : 0);
    const n = Math.max(1, Math.ceil(w.length / 1.2)), foot = Array.from({ length: n + 1 }, (_, i): Point => { const u = e0 + ((e1 - e0) * i) / n, [x, , z] = onWall(w, u, 0, 0.1); return [u, Math.min(ground(x, z), high) - 0.45]; });
    const doors = w.openings.filter((o) => o.low < high).map((o) => [hole(o)] as [Point[]]);
    const shape: Shape = [[[[e1, high], [e0, high], ...foot]]];
    sheet(b, w, "base", out, doors.length ? clip.difference(shape, ...doors) : shape, { size: 0.5 });
    // Its top edge slopes, so that the rain runs off.
    const from = style.build === "frame" ? -0.05 : 0, at = (u: number, v: number, o: number) => onWall(w, u, v, o), s = b.span.block, spans: Point[] = [];
    let u = e0;
    for (const o of w.openings.filter((q) => q.low < high).sort((x, y) => x.u - y.u)) { spans.push([u, o.u - o.wide / 2]); u = o.u + o.wide / 2; }
    spans.push([u, e1]);
    for (const [u0, u1] of spans) for (let i = 0, k = Math.max(1, Math.round((u1 - u0) / 0.8)); i < k; i++) { const a = u0 + ((u1 - u0) * i) / k, c = u0 + ((u1 - u0) * (i + 1)) / k, lift = 0.05; b.face(style.build === "brick" ? "block" : "base", [at(a, high, out), at(c, high, out), at(c, high + lift, from), at(a, high + lift, from)], [[a / s, 0], [c / s, 0], [c / s, 0.06], [a / s, 0.06]], [0.92, 0.9, 0.86]); }
    if (style.build === "log" && b.detail) boulders(d, b, w);
  }
}
/** Logs lie on large stones, with smaller ones packed between them. */
function boulders(d: Dressing, b: Batch, w: Wall) {
  const r = b.random, a = alongOf(w);
  for (let u = 0; u < w.length; ) {
    const big = r() < 0.4, wide = big ? 0.55 + 0.35 * r() : 0.28 + 0.25 * r(), [x, , z] = onWall(w, u + wide / 2, 0, 0), g = d.ground(x, z), high = Math.max(0.2, -g + 0.12);
    b.block("base", onWall(w, Math.min(w.length, u + wide / 2), -high / 2 + 0.01, -0.02 + r() * 0.06), [wide * 1.04, high, 0.32 + 0.14 * r()], a, [0, 1, 0], { bevel: Math.min(0.1, high * 0.3), loose: 0.08, tint: times(white, 0.7 + 0.3 * r()) });
    u += wide;
  }
}
/** Dressed stones at the corners and round the openings, long and short in turn. */
function stones(d: Dressing, b: Batch, w: Wall) {
  if (!b.detail) {
    for (const end of [0, 1] as const) { if (corner(d.layout, w, end) !== "out") continue; const u0 = end ? w.length - 0.4 : -0.02, u1 = end ? w.length + 0.02 : 0.4, top = topAt(w, end ? w.length - 0.2 : 0.2); b.panel("block", [[u0, w.y0 - 0.1], [u1, w.y0 - 0.1], [u1, top], [u0, top]].map(([u, v]) => onWall(w, u, v, 0.022)), alongOf(w), [0, 1, 0], [0.9, 0.88, 0.84]); }
    for (const o of w.openings) { const x0 = o.u - o.wide / 2, x1 = o.u + o.wide / 2, z = 0.022; for (const [a0, a1, v0, v1] of [[x0 - 0.18, x0, o.low, o.high], [x1, x1 + 0.18, o.low, o.high], [x0 - 0.18, x1 + 0.18, o.high, o.high + 0.2]]) if (o.arch < 0.3) b.panel("block", [[a0, v0], [a1, v0], [a1, v1], [a0, v1]].map(([u, v]) => onWall(w, u, v, z)), alongOf(w), [0, 1, 0], [0.9, 0.88, 0.84]); }
    return;
  }
  const l = d.layout, a = alongOf(w), r = b.random, up: V3 = [0, 1, 0], out = 0.022, light = (): Tint => { const k = 0.8 + 0.24 * r(); return [k, k * 0.98, k * 0.94]; };
  for (const end of [0, 1] as const) {
    if (corner(l, w, end) !== "out") continue;
    const e = end ? w.length : 0, top = topAt(w, end ? w.length - 0.05 : 0.05), k = end ? -1 : 1;
    for (let v = w.y0 - (w.storey ? 0 : 0.05), i = 0; v < top - 0.05; i++) {
      const h = Math.min(0.24 + 0.1 * r(), top - v), long = (i + w.id.length + (Math.abs(a[0]) > 0.5 ? 1 : 0)) % 2 ? 0.56 : 0.3;
      if (h > 0.08) b.block("block", onWall(w, e + k * (long / 2 - out), v + h / 2, -0.09 + out), [long, h - 0.012, 0.22], a, up, { tint: light(), bevel: 0.02 });
      v += h;
    }
  }
  for (const o of w.openings) {
    const g = batchOf(d, b, w, o);
    const high = o.arch ? o.high - o.arch : o.high;
    if (!o.arch) g.block("block", onWall(w, o.u, o.high + 0.13, -0.06 + out), [o.wide + 0.5, 0.26, 0.2], a, up, { tint: light(), bevel: 0.02 });
    else voussoirs(d, g, w, o, "block", 0.24);
    for (const side of [-1, 1]) for (let v = o.low, i = side > 0 ? 1 : 0; v < high - 0.02; i++) { const h = Math.min(0.26 + 0.08 * r(), high - v), long = i % 2 ? 0.34 : 0.2; if (h > 0.06) g.block("block", onWall(w, o.u + side * (o.wide / 2 + long / 2), v + h / 2, -0.07 + out), [long, h - 0.01, 0.2], a, up, { tint: light(), bevel: 0.016 }); v += h; }
    if (o.kind === "window") g.block("block", onWall(w, o.u, o.low - 0.06, -0.03), [o.wide + 0.3, 0.12, 0.3], a, up, { tint: light(), bevel: 0.02 });
  }
}
/** Wedge stones over an arch. An odd number, so that one of them closes it. */
function voussoirs(d: Dressing, b: Batch, w: Wall, o: Opening, role: Role, deep: number) {
  void d;
  const rad = (o.wide ** 2 / 4 + o.arch ** 2) / (2 * o.arch), cy = o.high - rad, th = Math.asin(Math.min(1, o.wide / 2 / rad)), n = Math.max(5, Math.round((2 * th * rad) / (role === "block" ? 0.2 : 0.085)) | 1), out = 0.014, s = b.span[role];
  for (let i = 0; i < n; i++) {
    const q0 = -th + (2 * th * i) / n + 0.004 / rad, q1 = -th + (2 * th * (i + 1)) / n - 0.004 / rad, k = 0.72 + 0.3 * b.random(), tint: Tint = [k, k * 0.97, k * 0.95], shift = b.random(), long = deep * (i === n >> 1 && role === "block" ? 1.25 : 1);
    const at = (q: number, r: number, z: number) => onWall(w, o.u + Math.sin(q) * r, cy + Math.cos(q) * r, z), uv = (x: number, y: number): [number, number] => [shift + x / s, shift + y / s], arc = (q1 - q0) * rad;
    b.face(role, [at(q0, rad, out), at(q1, rad, out), at(q1, rad + long, out), at(q0, rad + long, out)], [uv(0, 0), uv(0, arc), uv(long, arc), uv(long, 0)], tint);
    b.face(role, [at(q0, rad + long, out), at(q1, rad + long, out), at(q1, rad + long, 0), at(q0, rad + long, 0)], [uv(0, 0), uv(arc, 0), uv(arc, 0.03), uv(0, 0.03)], times(tint, 0.8));
  }
}
function bricks(d: Dressing, b: Batch, w: Wall, pure: boolean) {
  const l = d.layout, a = alongOf(w), up: V3 = [0, 1, 0];
  for (const o of w.openings) {
    const g = batchOf(d, b, w, o);
    if (o.arch && b.detail) voussoirs(d, g, w, o, "stack", 0.23);
    if (o.kind === "window") g.block("block", onWall(w, o.u, o.low - 0.045, -0.02), [o.wide + 0.16, 0.09, 0.24], a, up, { tint: [0.95, 0.92, 0.87], bevel: 0.015 });
  }
  const tie = w.roof ? d.roof : b, level = [w.y0 + l.plan.storey - 0.12];
  if (b.detail && !(w.roof && !pure)) for (const v of level) {
    const e0 = corner(l, w, 0) === "out" ? -0.05 : 0, e1 = w.length + (corner(l, w, 1) === "out" ? 0.05 : 0);
    for (const [k, h] of [[0, 0.05], [0.06, 0.03]] as const) b.block("stack", onWall(w, (e0 + e1) / 2, v + k, h / 2 - 0.02), [e1 - e0, 0.058, h + 0.04], a, up, { bevel: 0.006, tint: [0.9, 0.86, 0.84] });
    // Irons hold the ends of the beams in the wall.
    if (b.detail > 1) for (let u = 1.1; u < w.length - 0.9; u += 2.1) { if (w.openings.some((o) => Math.abs(o.u - u) < o.wide / 2 + 0.25 && o.high > v - 0.35 && o.low < v + 0.35)) continue; for (const e of [-1, 1]) { const at = (x: number, y: number): V3 => onWall(w, u + x, v - 0.02 + y, 0.075); tie.beam("iron", at(0, -0.02 * e), at(0.03 * e, 0.2 * e), 0.035, 0.03, { up: outOfWall(w) }); tie.beam("iron", at(0.03 * e, 0.19 * e), at(0.1 * e, 0.25 * e), 0.03, 0.03, { up: outOfWall(w) }); } }
  }
}
/** The outline of a stepped gable: each step covers the roof behind it. */
export function crow(w: Wall): Shape {
  const peak = w.top[1], eave = w.top[0][1], rise = peak[1] - eave, half = w.length / 2, n = Math.max(3, Math.round(rise / 0.62)), right: Point[] = [];
  for (let k = 0; k < n; k++) { const y = eave + (rise * (k + 1)) / n + (k === n - 1 ? 0.5 : 0.28), u0 = half * (1 - k / n), u1 = half * (1 - (k + 1) / n) + (k === n - 1 ? 0.3 : 0); right.push([u0, y], [k === n - 1 ? 0 : u1, y]); }
  const list = right.filter(([u], i) => u > 0 || i < right.length - 1), at = (s: number) => list.map(([u, y]): Point => [peak[0] + s * u, y]);
  // The top step is as wide as a man's shoulders.
  const last = list.at(-1)!;
  void last;
  return [[[[0, eave - 0.3], [w.length, eave - 0.3], ...at(1), ...at(-1).reverse()]]];
}
/** Blind niches in a gable, whitewashed inside. */
function niche(l: Layout, w: Wall): Opening[] {
  void l;
  const peak = w.top[1], eave = w.top[0][1], out: Opening[] = [], gap = 0.98, n = Math.floor((w.length / 2 - 0.5) / gap);
  for (let i = -n; i <= n; i++) {
    const u = peak[0] + i * gap, high = Math.min(topAt(w, u - 0.29), topAt(w, u + 0.29)) - 0.12, low = eave + 0.3;
    if (high - low < 0.7 || w.openings.some((o) => o.high > low && Math.abs(o.u - u) < (o.wide + 0.58) / 2 + 0.12)) continue;
    out.push({ id: `niche${i}`, kind: "window", u, wide: 0.56, low, high, arch: 0.2, room: "" });
  }
  return out;
}
/** What covers the top of a gable that rises past the roof. */
function coping(d: Dressing, b: Batch, w: Wall, pure: boolean) {
  const { layout: l } = d, { style } = l, t = style.wall, a = alongOf(w), up: V3 = [0, 1, 0], r = b.random;
  if (pure && style.build === "brick") {
    const ring = crow(w)[0][0] as Point[], behind = clip.difference(crow(w), wallShape(w, w.y0, -0.25)), s = b.span.wall;
    sheet(b, w, "wall", -t, behind, { back: true, tint: d.tint });
    for (let i = 2; i < ring.length; i++) {
      const p0 = ring[i - 1], p1 = ring[i], flat = Math.abs(p0[1] - p1[1]) < 0.01, long = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
      if (long < 0.02) continue;
      if (flat) b.block("block", onWall(w, (p0[0] + p1[0]) / 2, p0[1] + 0.035, -t / 2), [long + 0.08, 0.07, t + 0.1], a, up, { tint: [0.86, 0.8, 0.75], bevel: 0.018 });
      else b.face("wall", [onWall(w, ...p0, 0), onWall(w, ...p0, -t), onWall(w, ...p1, -t), onWall(w, ...p1, 0)], [[0, p0[1] / s], [t / s, p0[1] / s], [t / s, p1[1] / s], [0, p1[1] / s]], times(d.tint, 0.9));
    }
    return;
  }
  for (let i = 0; i + 1 < w.top.length; i++) {
    const [u0, y0] = w.top[i], [u1, y1] = w.top[i + 1], run = Math.hypot(u1 - u0, y1 - y0), slope = Math.abs(y1 - y0) / (u1 - u0 || 1);
    if (slope < 0.2 || run < 0.4) continue;
    const [x, , z] = onWall(w, (u0 + u1) / 2, 0, 0.3);
    if (l.plan.roof(x, z) > (y0 + y1) / 2 - 0.4) continue;
    const way: V3 = vec.unit([a[0] * (u1 - u0), y1 - y0, a[2] * (u1 - u0)]), over = vec.cross(outOfWall(w), way), n = Math.max(1, Math.round(run / (b.detail ? 0.75 : 3)));
    for (let k = 0; k < n; k++) { const m = (k + 0.5) / n, tone = 0.76 + 0.24 * r(); b.block("block", vec.add(onWall(w, u0 + (u1 - u0) * m, y0 + (y1 - y0) * m, -t / 2 + 0.02), over, 0.09), [run / n - 0.008, 0.26, t + 0.12], way, over, { tint: [tone, tone, tone * 0.96], bevel: 0.03 }); }
    // A kneeler at the foot keeps the coping from sliding off.
    const foot = y0 < y1 ? [u0, y0, 1] : [u1, y1, -1];
    b.block("block", onWall(w, foot[0] + foot[2] * 0.12, foot[1] + 0.02, -t / 2 + 0.03), [0.44, 0.34, t + 0.16], a, up, { bevel: 0.05, tint: [0.88, 0.87, 0.82] });
  }
  const peak = w.top.reduce((m, c) => (c[1] > m[1] ? c : m));
  if (pure) b.block("block", onWall(w, peak[0], peak[1] + 0.24, -t / 2 + 0.02), [0.4, 0.3, t + 0.14], a, up, { bevel: 0.07 });
}

// ---- Logs

function logs(d: Dressing, b: Batch, w: Wall) {
  const l = d.layout, r = b.random, storey = l.plan.storey, n = Math.round(storey / 0.235), step = storey / n, half = Math.abs(w.out[0]) > 0.5 ? step / 2 : 0, t = l.style.wall, a = alongOf(w), end = [corner(l, w, 0), corner(l, w, 1)], reach = (e: string) => (e === "out" ? 0.2 : e === "in" ? -t + 0.02 : 0.02);
  const top = Math.max(...w.top.map((c) => c[1])), radius = step * 0.545;
  for (let c = w.storey ? 0 : half ? -1 : 0; ; c++) {
    const v = w.y0 + half + step * (c + 0.5);
    if (v - radius * 0.6 > top) break;
    if (!w.roof && v > w.y0 + storey + 0.01) break;
    // Where the roof is higher than this log.
    const tight = l.plan.ranges[w.range].kind === "tower" && w.roof && v > top - 0.75, far = (e: string) => (tight && e === "out" ? 0 : reach(e)), spans: Point[] = [];
    let from: number | undefined;
    for (let i = 0; i <= 80; i++) { const u = (w.length * i) / 80, ok = topAt(w, u) > v + (w.top.length > 2 ? radius * 0.75 : -0.02); if (ok && from === undefined) from = u; if ((!ok || i === 80) && from !== undefined) { spans.push([from, u]); from = undefined; } }
    const holes = w.openings.filter((o) => o.low < v + radius * 0.4 && o.high > v - radius * 0.4).map((o): Point => [o.u - o.wide / 2 - 0.02, o.u + o.wide / 2 + 0.02]).sort((x, y) => x[0] - y[0]);
    for (const [s0, s1] of spans) {
      let u = s0 < 0.02 ? -far(end[0]) - (!tight && end[0] === "out" ? 0.05 * r() : 0) : s0;
      const last = s1 > w.length - 0.02 ? w.length + far(end[1]) + (!tight && end[1] === "out" ? 0.05 * r() : 0) : s1;
      for (const [h0, h1] of [...holes.filter((q) => q[1] > u && q[0] < last), [last, last] as Point]) {
        if (h0 - u > 0.05) { const g = v - radius > eaves(d, w) ? d.roof : b, k = 0.74 + 0.34 * r(), size = radius * (0.97 + 0.06 * r()), turn = r() < 0.5, p0 = vec.add(onWall(w, 0, v, -t / 2), a, u), p1 = vec.add(onWall(w, 0, v, -t / 2), a, Math.min(h0, last)); g.log("wall", turn ? p0 : p1, turn ? p1 : p0, size, { tint: times(d.tint, [k, k * 0.98, k * 0.95]), taper: 0.95, rough: 0.006, sides: b.detail > 1 ? 10 : 6 }); }
        u = Math.max(u, h1);
      }
    }
  }
}
/** Boards along the gable that hide the ends of the roof. On log houses they cross at the top. */
function barges(d: Dressing) {
  const { layout: l, roof: b } = d, log = l.style.build === "log";
  for (const e of d.folds) if (e.kind === "verge" && e.range.kind !== "tower") {
    const [low, high] = e.from[1] < e.to[1] ? [e.from, e.to] : [e.to, e.from], way = vec.sub(high, low), long = vec.length(way), q = e.range.along, side = Math.sign((low[0] + high[0]) / 2 * q[0] - e.range.centre[0] * q[0] + ((low[2] + high[2]) / 2) * q[1] - e.range.centre[1] * q[1]) || 1, out: V3 = [q[0] * side, 0, q[1] * side], small = e.range.kind === "dormer";
    if (long < 0.3) continue;
    const drop = log ? 0.02 : 0.13, beyond = log && !small ? 0.42 / long : 0, at = (t: number, o: number) => vec.add(vec.add(vec.add(low, way, t), out, o), [0, -1, 0], drop);
    b.beam(log ? "paint" : "timber", at(-0.02, -0.03), at(1 + beyond, -0.03), 0.055, small ? 0.14 : log ? 0.26 : 0.2, { tint: log ? d.paint : [0.85, 0.82, 0.8], bevel: 0.012, taper: log ? 0.8 : 1 });
  }
}

// ---- Windows and doors

function window(d: Dressing, b: Batch, w: Wall, o: Opening) {
  const { style } = d.layout, a = alongOf(w), out = outOfWall(w), wood: Role = style.build === "frame" ? "timber" : "paint", tint = style.build === "frame" ? [0.9, 0.88, 0.86] as Tint : d.frames, set = style.build === "stone" ? -0.17 : style.build === "brick" ? -0.13 : style.build === "log" ? -0.05 : -0.07;
  const hours = d.hours.get(o.id), lit: [number, number] = hours ? [hours.on, hours.off] : [0, 0], x0 = o.u - o.wide / 2, x1 = o.u + o.wide / 2, up: V3 = [0, 1, 0], fine = b.detail > 1, leaves = o.wide > 0.72 ? 2 : 1;
  const nx = b.detail ? Math.max(leaves, Math.round(o.wide / (style.build === "frame" ? 0.21 : 0.3))) : 1, ny = b.detail ? Math.max(2, Math.round((o.high - o.low) / (style.build === "frame" ? 0.25 : 0.34))) : 1, ring = hole(o), r = b.random, cols = fine ? nx : leaves, rows = fine ? ny : 1;
  // Old panes each lie a little differently, and each shows another piece of the sky.
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const u0 = x0 + (o.wide * i) / cols, u1 = x0 + (o.wide * (i + 1)) / cols, v0 = o.low + ((o.high - o.low) * j) / rows, v1 = o.low + ((o.high - o.low) * (j + 1)) / rows, pane = cut(cut(cut(cut(ring, 1, 0, u0), -1, 0, -u1), 0, 1, v0), 0, -1, -v1);
    if (pane.length < 3) continue;
    const n = vec.unit(vec.add(vec.add(out, a, (r() - 0.5) * 0.14), up, (r() - 0.5) * 0.14)), k = 0.75 + 0.5 * r();
    b.face("glass", pane.map(([u, v]) => onWall(w, u, v, set - 0.03)), pane.map(([u, v]) => [(u - x0) / o.wide, (v - o.low) / (o.high - o.low)] as const), [k, k, k], n, lit);
  }
  const outside = o.room !== "loft" && o.low - w.y0 <= 1.5;
  if (!b.detail) {
    // From afar a window is its glass, one bar each way and the colour of its shutters.
    const strip = (u0: number, u1: number, v0: number, v1: number, z: number, role: Role, c: Tint) => b.panel(role, [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u, v]) => onWall(w, u, v, z)), a, up, c);
    if (style.build !== "frame") { strip(o.u - 0.06, o.u + 0.06, o.low, o.high - 0.02, set, wood, tint); strip(x0, x1, o.low + (o.high - o.low) * 0.58, o.low + (o.high - o.low) * 0.58 + 0.08, set, wood, tint); if (style.build === "log") { strip(x0 - 0.12, x0 + 0.01, o.low - 0.09, o.high + 0.13, 0.07, "paint", d.paint); strip(x1 - 0.01, x1 + 0.12, o.low - 0.09, o.high + 0.13, 0.07, "paint", d.paint); strip(x0, x1, o.high, o.high + 0.13, 0.07, "paint", d.paint); strip(x0, x1, o.low - 0.09, o.low, 0.07, "paint", d.paint); } }
    if (outside) shutters(d, b, w, o);
    return;
  }
  const at = (u: number, v: number, z = set) => onWall(w, u, v, z), bar = (p: V3, q: V3, wide: number, deep: number, role: Role = wood, c: Tint = tint) => b.beam(role, p, q, deep, wide, { up: Math.abs(q[1] - p[1]) > 0.5 * vec.length(vec.sub(q, p)) ? a : up, tint: c, bevel: fine ? 0.008 : 0 });
  ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length], n: Point = [-(q[1] - p[1]), q[0] - p[0]], s = Math.hypot(...n), e = 0.03; bar(at(p[0] + (n[0] / s) * e, p[1] + (n[1] / s) * e), at(q[0] + (n[0] / s) * e, q[1] + (n[1] / s) * e), 0.065, 0.08); });
  for (let i = 1; i < leaves; i++) { const u = x0 + (o.wide * i) / leaves; bar(at(u, o.low), at(u, headAt(o, u) - 0.02), 0.075, 0.09); }
  if (o.high - o.low > 1.2) bar(at(x0, o.low + (o.high - o.low) * 0.64), at(x1, o.low + (o.high - o.low) * 0.64), 0.07, 0.085);
  if (fine) {
    const lead = style.build === "frame", c: Tint = lead ? [0.7, 0.72, 0.75] : tint, role: Role = lead ? "iron" : wood, thin = lead ? 0.013 : 0.022;
    for (let i = 1; i < nx; i++) { const u = x0 + (o.wide * i) / nx; if (leaves > 1 && Math.abs(u - o.u) < 0.02) continue; bar(at(u, o.low, set - 0.02), at(u, headAt(o, u) - 0.02, set - 0.02), thin, 0.02, role, c); }
    for (let j = 1; j < ny; j++) { const v = o.low + ((o.high - o.low) * j) / ny; if (v > o.high - o.arch - 0.03) continue; bar(at(x0, v, set - 0.02), at(x1, v, set - 0.02), thin, 0.02, role, c); }
  }
  if (style.build === "log") surround(d, b, w, o);
  if (!outside) return;
  shutters(d, b, w, o);
  // Boxes with flowers under some of the windows to the street.
  if (w.out[1] > 0.5 && d.wear < 0.75 && noise3(o.u * 3.7, w.y0, d.seed * 0.71, 71) > 0.56) flowers(b, w, o, d);
}
/** Flat boards round an opening in a log wall. They cover the ends of the logs and let them settle. */
function surround(d: Dressing, b: Batch, w: Wall, o: Opening) {
  const a = alongOf(w), up: V3 = [0, 1, 0], z = -0.03, k = 0.13, h = o.high - o.low, y = (o.low + o.high) / 2, block = (u: number, v: number, x: number, yy: number, zz = 0.2, tint = d.paint) => b.block("paint", onWall(w, u, v, z), [x, yy, zz], a, up, { tint, bevel: 0.01 });
  for (const s of [-1, 1]) block(o.u + s * (o.wide / 2 + k / 2 - 0.02), y, k, h + 0.02);
  block(o.u, o.high + k / 2, o.wide + 2 * k + 0.02, k);
  if (b.detail > 1) block(o.u, o.high + k + 0.025, o.wide + 2 * k + 0.12, 0.05, 0.27, times(d.frames, 0.95));
  if (o.kind === "window") block(o.u, o.low - 0.045, o.wide + 2 * k + 0.08, 0.09, 0.27);
}
function shutters(d: Dressing, b: Batch, w: Wall, o: Opening) {
  const { style } = d.layout, half = o.wide / 2;
  if (style.build === "log" || o.wide > 1.25 || o.arch > 0.3 || w.length > 40) return;
  const r = b.random, wide = Math.min(half, 0.5), z = style.build === "frame" ? 0.045 : 0.05, a = alongOf(w), up: V3 = [0, 1, 0], high = o.high - o.arch * 0.5, h = high - o.low;
  if (style.build === "frame" && noise3(w.a[0], w.y0, w.a[1] + d.seed, 72) < 0.42) return;
  // They need free wall on both sides.
  const clear = (s: number) => { const m = o.u + s * (half + wide / 2 + 0.02); return m - wide / 2 > 0.1 && m + wide / 2 < w.length - 0.1 && w.openings.every((q) => q === o || Math.abs(q.u - m) > (q.wide + wide) / 2 + 0.03 || q.low > o.high || q.high < o.low); };
  if (!clear(1) || !clear(-1)) return;
  for (const s of [-1, 1]) {
    if (d.wear > 0.7 && r() < (d.wear - 0.7) * 0.9) continue;
    const tilt = (r() - 0.5) * 0.02 + (r() < d.wear * 0.25 ? s * 0.09 * d.wear : 0), x = vec.unit(vec.add(a, up, tilt)), y = vec.cross(outOfWall(w), x), c = vec.add(onWall(w, o.u + s * (half + wide / 2 + 0.03), (o.low + high) / 2, z), outOfWall(w), 0.004), tone = times(d.paint, 0.92 + 0.12 * r()), n = b.detail > 1 ? 3 : 1;
    if (!b.detail) { const q = (i: number, j: number) => vec.add(vec.add(vec.add(c, x, (i * wide) / 2), y, (j * h) / 2), outOfWall(w), 0.015); b.panel("paint", [q(-1, -1), q(1, -1), q(1, 1), q(-1, 1)], a, up, tone); continue; }
    for (let i = 0; i < n; i++) b.block("paint", vec.add(c, x, ((i + 0.5) / n - 0.5) * wide), [wide / n - (n > 1 ? 0.006 : 0), h - 0.02, 0.03], x, y, { tint: times(tone, 0.94 + 0.1 * r()), bevel: 0.006 });
    if (b.detail > 1) for (const e of [-0.32, 0.32]) { b.block("paint", vec.add(vec.add(c, y, e * h), outOfWall(w), 0.024), [wide - 0.04, 0.08, 0.022], x, y, { tint: times(tone, 0.9), bevel: 0.006 }); b.block("iron", vec.add(vec.add(vec.add(c, y, e * h), outOfWall(w), 0.038), x, -s * wide * 0.2), [wide * 0.6, 0.028, 0.008], x, y, { bevel: 0 }); }
  }
}
const blooms = ["#c8433a", "#e07a9a", "#f2e6da", "#e9b13c", "#8d6bc0"].map(hex);
function flowers(b: Batch, w: Wall, o: Opening, d: Dressing) {
  if (b.detail < 1) return;
  const r = b.random, a = alongOf(w), up: V3 = [0, 1, 0], y = o.low - 0.12, z = 0.15, wide = o.wide + 0.04, log = d.layout.style.build === "log" ? 0.05 : 0;
  b.block("board", onWall(w, o.u, y, z + log), [wide, 0.15, 0.18], a, up, { tint: [0.75, 0.68, 0.6] });
  for (const s of [-1, 1]) b.beam("iron", onWall(w, o.u + s * wide * 0.36, y - 0.09, 0), onWall(w, o.u + s * wide * 0.36, y - 0.09, z + log + 0.09), 0.025, 0.02);
  // Spread evenly, so that a box with few blossoms has the same colour as one with many.
  const bloom = blooms[Math.floor(noise3(d.seed * 1.7, o.u, w.y0, 73) * 4.99)], n = b.detail > 1 ? 70 : 26;
  for (let i = 0; i < n; i++) {
    const u = o.u + ((i + r()) / n - 0.5) * wide, hang = r(), p = onWall(w, u, y + 0.08 + (hang < 0.35 ? -0.16 * r() : 0.17 * r()), z + log + (hang < 0.35 ? 0.1 + 0.05 * r() : (r() - 0.5) * 0.18)), size = (b.detail > 1 ? 0.03 : 0.055) * (0.7 + 0.7 * r()), flower = (i * 5) % 12 < 5;
    const n0 = vec.unit([(r() - 0.5) * 1.4 + w.out[0], 0.5 + r(), (r() - 0.5) * 1.4 + w.out[1]]), s = vec.unit(vec.cross(n0, [r() - 0.5, r() * 0.4, r() - 0.5])), v = vec.cross(n0, s), q = (x: number, yy: number) => vec.add(vec.add(p, s, x * size), v, yy * size), k = 0.7 + 0.4 * r();
    b.face("leaf", flower ? [q(-1, -0.6), q(0.2, -1), q(1, 0), q(0.3, 1), q(-0.8, 0.7)] : [q(-0.5, -1), q(0.5, -0.9), q(0.3, 1.2)], (flower ? [0, 1, 2, 3, 4] : [0, 1, 2]).map(() => [0.5, 0.5] as const), times(flower ? bloom : [0.3, 0.46, 0.16], k), n0);
  }
}

/** The posts, the threshold, the steps and the hood of a door. The leaf itself is a node of its own. */
function doorway(d: Dressing, b: Batch, w: Wall, o: Opening) {
  const { style } = d.layout, a = alongOf(w), up: V3 = [0, 1, 0], tint = style.build === "frame" ? [0.85, 0.82, 0.8] as Tint : d.frames, wood: Role = style.build === "frame" ? "timber" : "paint", ring = hole(o), set = -Math.min(0.12, style.wall / 2);
  if (style.build !== "frame") ring.forEach((p, i) => { if (!i) return; const q = ring[(i + 1) % ring.length], n: Point = [-(q[1] - p[1]), q[0] - p[0]], s = Math.hypot(...n), e = 0.035, at = (c: Point) => onWall(w, c[0] + (n[0] / s) * e, c[1] + (n[1] / s) * e, set - 0.02); b.beam(wood, at(p), at(q), 0.1, 0.08, { up: Math.abs(q[1] - p[1]) > 0.5 * s ? a : up, tint, bevel: 0.01 }); });
  if (style.build === "log") surround(d, b, w, o);
  // Steps down to the ground, each as deep as a foot.
  const [x, , z] = onWall(w, o.u, 0, 0.9), g = Math.min(-0.05, d.ground(x, z)), n = Math.max(1, Math.ceil((-g - 0.02) / 0.19)), rise = -g / n, r = b.random;
  b.block(style.build === "frame" ? "timber" : "block", onWall(w, o.u, -0.035, 0.0), [o.wide + 0.1, 0.09, style.wall + 0.16], a, up, { bevel: 0.015, tint: [0.9, 0.88, 0.85] });
  for (let i = 1; i < n + 0.5; i++) { const y = -i * rise, deep = 0.34 * (n - i + 1) + 0.12, wide = o.wide + 0.5 + 0.16 * i; if (i === n && n > 1) break; const m = b.detail > 1 ? 2 : 1; for (let k = 0; k < m; k++) b.block("block", onWall(w, o.u + ((k + 0.5) / m - 0.5) * wide, y - rise / 2 - 0.1, deep / 2 + 0.04), [wide / m - 0.008, rise + 0.2, deep], a, up, { bevel: 0.025, tint: times(white, 0.78 + 0.2 * r()) }); }
  if (o.wide > 1.3 || !b.detail) return;
  // A hood keeps the rain off the threshold.
  const jut = w.y0 + d.layout.plan.storey < o.high + 0.6 && d.layout.plan.storeys > 1 && style.jetty > 0;
  if (jut || style.build === "brick" || topAt(w, o.u) - o.high < 0.85) return;
  const wide = o.wide + 0.55, y = o.high + 0.34, deep = 0.75, fall = 0.3, slab = style.build === "stone";
  for (const s of [-1, 1]) { const u = o.u + s * (wide / 2 - 0.12); b.beam(slab ? "timber" : wood, onWall(w, u, y - 0.6, 0), onWall(w, u, y - 0.08 - fall * 0.7, deep * 0.78), 0.08, 0.09, { tint }); b.beam(slab ? "timber" : wood, onWall(w, u, y - 0.03, -0.02), onWall(w, u, y - 0.03 - fall, deep), 0.08, 0.1, { tint }); b.beam(slab ? "timber" : wood, onWall(w, u, y - 0.62, 0.03), onWall(w, u, y - 0.03, 0.03), 0.08, 0.06, { up: outOfWall(w), tint }); }
  const rows = b.detail > 1 ? 4 : 2, cols = b.detail > 1 ? 6 : 3;
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { const t = (i + 0.5) / rows, k = 0.7 + 0.35 * r(), way = vec.unit(vec.add(vec.add([0, 0, 0], outOfWall(w), deep), up, -fall)); b.block(style.cover === "slate" ? "cover" : "board", onWall(w, o.u + ((j + 0.5) / cols - 0.5) * wide + (i % 2 ? 0.02 : -0.02), y + 0.035 + 0.02 * (rows - i) * 0.5 - fall * t, deep * t + 0.02), [wide / cols - 0.008, 0.022, (deep / rows) * 1.25], a, vec.cross(way, a), { tint: [k, k * 0.95, k * 0.9], bevel: 0.004 }); }
}

export type Leaf = { name: string; at: V3; /** Radians to a full opening, inwards. */ swing: number };
/** The leaf of a door, hung at the origin, with its hinge on the left. */
export function leaf(b: Batch, d: Dressing, w: Wall, o: Opening): Leaf {
  const { style } = d.layout, a = alongOf(w), up: V3 = [0, 1, 0], out = outOfWall(w), set = -Math.min(0.12, style.wall / 2), e = style.build === "frame" ? 0.005 : 0.075, wide = o.wide - 2 * e, r = b.random, n = b.detail > 1 ? Math.max(4, Math.round(wide / 0.19)) : 1, at = (u: number, v: number, z: number) => vec.add(vec.add(vec.add([0, 0, 0], a, u), up, v), out, z);
  const top = (u: number) => headAt({ ...o, u: 0 }, u - o.wide / 2 + e) - o.low - (e + 0.005), low = 0.02;
  for (let i = 0; i < n; i++) {
    const u0 = (wide * i) / n + 0.003, u1 = (wide * (i + 1)) / n - 0.003, h = Math.min(top(u0), top(u1), top((u0 + u1) / 2) + 0.02), k = 0.9 + 0.14 * r();
    b.block("paint", at((u0 + u1) / 2, (h + low) / 2, 0), [u1 - u0, h - low, 0.045], a, up, { tint: times(d.paint, k), bevel: 0.007 });
  }
  if (b.detail) for (const v of [0.32, (o.high - o.low - o.arch) * 0.86]) {
    b.beam("iron", at(0, v, 0.03), at(wide * 0.72, v, 0.03), 0.012, 0.05, { up, taper: 0.6 });
    b.block("board", at(wide / 2, v, -0.036), [wide - 0.06, 0.12, 0.03], a, up, { tint: [0.7, 0.62, 0.55] });
  }
  if (b.detail > 1) { b.log("iron", at(wide - 0.12, 0.98, 0.03), at(wide - 0.12, 0.98, 0.075), 0.014, { sides: 6 }); b.log("iron", at(wide - 0.12, 1.05, 0.075), at(wide - 0.12, 0.88, 0.075), 0.011, { sides: 6 }); b.block("iron", at(wide - 0.12, 0.97, 0.027), [0.06, 0.2, 0.008], a, up, { bevel: 0 }); }
  return { name: "door", at: onWall(w, o.u - o.wide / 2 + e, o.low, set), swing: 1.75 };
}

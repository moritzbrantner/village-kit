// Inside a plan: rooms, the doors between them, a hearth with its flue, a stair that fits, and a window for every room.
import { random } from "@moritzbrantner/asset-kit-core";
import { type HousePlan, profile, type Range } from "./plan.ts";
import { type Point } from "./shape.ts";
import type { Style } from "./styles.ts";

export type Box = { x0: number; z0: number; x1: number; z1: number };
export type Use = "hall" | "kitchen" | "parlour" | "shop" | "chamber" | "store" | "nave" | "tower";
export type Room = Box & { id: string; storey: number; range: number; use: Use };
export type Opening = { id: string; kind: "door" | "window"; u: number; wide: number; low: number; high: number; arch: number; room: string };
/** One straight piece of outer wall. `u` runs from `a` to `b`, to the right for someone outside. */
export type Wall = { id: string; storey: number; range: number; a: Point; b: Point; out: Point; length: number; y0: number; /** The top edge, as corners [u, height]. */ top: Point[]; /** The wall ends below the roof. */ roof: boolean; openings: Opening[] };
export type Link = { from: string; to: string; kind: "door" | "stair"; at: [number, number, number]; along: Point; wide: number };
export type Partition = { storey: number; a: Point; b: Point; door?: { u: number; wide: number }; range: number };
export type Stair = { from: string; to: string; foot: [number, number, number]; way: Point; risers: number; rise: number; going: number; wide: number; /** The opening in the floor above. */ well: Box };
export type Hearth = { room: string; at: Point; way: Point; /** Size of the flue: along `way`, and across it. */ flue: [number, number]; wide: number; range: number; top: number; storeys: number };
export type Layout = { plan: HousePlan; style: Style; use: HouseUse; rooms: Room[]; walls: Wall[]; partitions: Partition[]; links: Link[]; stairs: Stair[]; hearths: Hearth[]; door: { wall: string; opening: string; at: [number, number, number]; out: Point; room: string } };
export type HouseUse = "house" | "shop" | "inn" | "smithy" | "church" | "barn";

const boxOf = (ring: readonly Point[]): Box => ({ x0: Math.min(...ring.map((p) => p[0])), x1: Math.max(...ring.map((p) => p[0])), z0: Math.min(...ring.map((p) => p[1])), z1: Math.max(...ring.map((p) => p[1])) });
const meet = (a: Box, b: Box, gap = 0) => a.x0 < b.x1 + gap && b.x0 < a.x1 + gap && a.z0 < b.z1 + gap && b.z0 < a.z1 + gap;
const holds = (a: Box, b: Box, e = 1e-6) => a.x0 <= b.x0 + e && a.z0 <= b.z0 + e && a.x1 >= b.x1 - e && a.z1 >= b.z1 - e;
export const boxes = { of: boxOf, meet, holds };

/** The ground a range has for itself on a storey: its walls without those of the range it runs into. */
function share(p: HousePlan, r: Range, s: number): Box {
  const b = boxOf(r.walls[s]), host = r.host !== undefined ? p.ranges[r.host] : r.kind === "tower" ? p.ranges[0] : undefined;
  if (!host?.walls[s]) return b;
  const h = boxOf(host.walls[s]);
  if (Math.abs(r.along[0]) > 0.5) return b.x0 + b.x1 > h.x0 + h.x1 ? { ...b, x0: Math.max(b.x0, h.x1) } : { ...b, x1: Math.min(b.x1, h.x0) };
  return b.z0 + b.z1 > h.z0 + h.z1 ? { ...b, z0: Math.max(b.z0, h.z1) } : { ...b, z1: Math.min(b.z1, h.z0) };
}

export function wallsOf(p: HousePlan): Wall[] {
  const walls: Wall[] = [], most = Math.max(...p.ranges.map((r) => r.walls.length)), dormer = (r: Range) => r.kind === "dormer";
  for (let s = 0; s < most; s++) for (const ring of p.floor(s)) for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length], length = Math.hypot(b[0] - a[0], b[1] - a[1]), d: Point = [(b[0] - a[0]) / length, (b[1] - a[1]) / length], out: Point = [-d[1], d[0]];
    const stops = new Set([0, length]);
    for (const r of p.ranges) if (r.walls[s]) for (const [x, z] of r.walls[s]) { const u = (x - a[0]) * d[0] + (z - a[1]) * d[1]; if (Math.abs((x - a[0]) * d[1] - (z - a[1]) * d[0]) < 1e-3 && u > 0.01 && u < length - 0.01) stops.add(u); }
    const us = [...stops].sort((x, y) => x - y), pieces: { from: number; to: number; range: Range; roof: boolean }[] = [];
    for (let k = 0; k + 1 < us.length; k++) {
      const m = (us[k] + us[k + 1]) / 2, x = a[0] + d[0] * m - out[0] * 0.02, z = a[1] + d[1] * m - out[1] * 0.02;
      const here = p.ranges.filter((r) => r.walls[s] && meet(boxOf(r.walls[s]), { x0: x, x1: x, z0: z, z1: z })).sort((q, r) => r.walls.length - q.walls.length || q.id - r.id), range = here[0], roof = range.walls.length === s + 1, last = pieces.at(-1);
      if (last && last.roof === roof && last.range.walls.length === range.walls.length) last.to = us[k + 1]; else pieces.push({ from: us[k], to: us[k + 1], range, roof });
    }
    for (const { from, to, range, roof } of pieces) {
      const q = (u: number): Point => [a[0] + d[0] * u, a[1] + d[1] * u], pa = q(from), pb = q(to), l = to - from;
      walls.push({ id: `w${s}.${walls.length}`, storey: s, range: range.id, a: pa, b: pb, out, length: l, y0: s * p.storey, roof, top: roof ? profile(p, pa, pb, (r) => dormer(r) || r.kind === "tower" && r.id !== range.id) : [[0, (s + 1) * p.storey], [l, (s + 1) * p.storey]], openings: [] });
    }
  }
  return walls;
}
export const topAt = (w: Wall, u: number) => { for (let i = 1; i < w.top.length; i++) if (u <= w.top[i][0] + 1e-9) { const [a, h] = w.top[i - 1], [b, k] = w.top[i]; return h + ((k - h) * (u - a)) / (b - a || 1); } return w.top.at(-1)![1]; };
export const onWall = (w: Wall, u: number, v: number, out = 0): [number, number, number] => [w.a[0] + ((w.b[0] - w.a[0]) * u) / w.length + w.out[0] * out, v, w.a[1] + ((w.b[1] - w.a[1]) * u) / w.length + w.out[1] * out];

export const HEADROOM = 1.9;
/** The height of what leans against a wall from outside at a place, or minus infinity in the open. */
export function against(p: HousePlan, w: Wall, u: number): number {
  const [ox, , oz] = onWall(w, u, 0, 0.25), [ix, , iz] = onWall(w, u, 0, -0.05), here = (r: Range) => r.kind === "dormer" || !!r.walls[w.storey] && meet(boxOf(r.walls[w.storey]), { x0: ix, x1: ix, z0: iz, z1: iz });
  return p.roof(ox, oz, here);
}

export function layout(p: HousePlan, style: Style, seed: number | string, use: HouseUse = "house"): Layout {
  const r = random(`${seed}/rooms`), t = style.wall, walls = wallsOf(p), rooms: Room[] = [], partitions: Partition[] = [], links: Link[] = [], stairs: Stair[] = [], hearths: Hearth[] = [], church = use === "church" || use === "barn";
  const inner = (b: Box): Box => ({ x0: b.x0 + t, z0: b.z0 + t, x1: b.x1 - t, z1: b.z1 - t }), door = 0.9;
  const main = p.ranges[0], alongX = Math.abs(main.along[0]) > 0.5;
  for (const range of p.ranges) for (let s = 0; s < range.walls.length; s++) {
    const own = share(p, range, s), joined = range.host !== undefined, x = Math.abs(range.along[0]) > 0.5, base = share(p, range, 0);
    const b = inner(own), long = x ? base.x1 - base.x0 : base.z1 - base.z0;
    // The wall towards the host stays one wall and belongs to the host.
    if (joined || range.kind === "tower" && s < main.walls.length) { const host = boxOf(p.ranges[range.host ?? 0].walls[Math.min(s, p.ranges[range.host ?? 0].walls.length - 1)]); if (x) { if (own.x0 >= host.x1 - 0.02) b.x0 = own.x0; else b.x1 = own.x1; } else if (own.z0 >= host.z1 - 0.02) b.z0 = own.z0; else b.z1 = own.z1; }
    const n = church || range.kind !== "range" ? 1 : Math.max(1, Math.min(4, Math.round(long / 3.9))), from = x ? base.x0 : base.z0, cuts = Array.from({ length: n - 1 }, (_, i) => from + (long * (i + 1)) / n);
    const uses: Use[] = range.kind === "tower" ? ["tower"] : church ? ["nave"] : s ? ["chamber"] : range.id ? [range.kind === "lean" ? "store" : "kitchen"] : use === "shop" || use === "smithy" ? ["shop", "kitchen", "store"] : ["parlour", "hall", "kitchen"];
    for (let i = 0; i < n; i++) {
      const lo = i ? cuts[i - 1] + 0.07 : x ? b.x0 : b.z0, hi = i < n - 1 ? cuts[i] - 0.07 : x ? b.x1 : b.z1;
      rooms.push({ id: `${s}.${range.id}.${i}`, storey: s, range: range.id, use: uses[Math.min(n === 1 && !range.id && !church ? (uses[0] === "shop" ? 0 : 1) : i, uses.length - 1)] ?? "chamber", ...(x ? { x0: lo, x1: hi, z0: b.z0, z1: b.z1 } : { x0: b.x0, x1: b.x1, z0: lo, z1: hi }) });
      if (!i) continue;
      const c = cuts[i - 1], u = (x ? b.z1 : b.x1) - 0.85, w = x ? b.z1 - b.z0 : b.x1 - b.x0;
      partitions.push({ storey: s, range: range.id, a: x ? [c, b.z0] : [b.x0, c], b: x ? [c, b.z1] : [b.x1, c], door: { u: w - 0.85, wide: door } });
      links.push({ from: `${s}.${range.id}.${i - 1}`, to: `${s}.${range.id}.${i}`, kind: "door", at: x ? [c, s * p.storey, u] : [u, s * p.storey, c], along: x ? [0, 1] : [1, 0], wide: door });
    }
  }
  const room = (id: string) => rooms.find((q) => q.id === id)!, on = (s: number) => rooms.filter((q) => q.storey === s);
  // A hearth stands against the wall between two rooms, or against a gable. It stays clear of the ridge beam.
  if (!church) {
    const first = on(0).filter((q) => !q.range), place = (at: Point, way: Point, id: string, range: number) => hearths.push({ room: id, at, way, flue: [0.62, 0.92], wide: 1.5, range, top: 0, storeys: p.ranges[range].walls.length });
    const side = (q: Room) => (alongX ? (q.z0 + q.z1) / 2 - 0.72 : (q.x0 + q.x1) / 2 - 0.72);
    if (style.hearth === "between" && first.length > 1) { const k = Math.min(first.length - 1, Math.floor(first.length / 2)), q = first[k]; place(alongX ? [q.x0 + 0.31, side(q)] : [side(q), q.z0 + 0.31], alongX ? [1, 0] : [0, 1], q.id, 0); }
    else for (const end of first.length > 2 || use === "inn" ? [0, 1] : [0]) { const q = end ? first.at(-1)! : first[0]; if (hearths.length && q.id === hearths[0].room) break; place(alongX ? [end ? q.x1 - 0.31 : q.x0 + 0.31, (q.z0 + q.z1) / 2] : [(q.x0 + q.x1) / 2, end ? q.z1 - 0.31 : q.z0 + 0.31], alongX ? [end ? -1 : 1, 0] : [0, end ? -1 : 1], q.id, 0); }
    for (const h of hearths) { h.top = main.ridge + 0.85 + 0.25 * r(); }
  }
  // Ranges are joined by a door through the wall they share.
  for (const range of p.ranges) {
    if (range.kind === "dormer" || !range.id) continue;
    for (let s = 0; s < range.walls.length; s++) {
      const mine = on(s).find((q) => q.range === range.id), host = range.host ?? 0, x = Math.abs(range.along[0]) > 0.5;
      if (!mine || !p.ranges[host].walls[s]) continue;
      let best: { q: Room; lo: number; hi: number } | undefined;
      for (const q of on(s)) if (q.range === host) { const lo = Math.max(x ? mine.z0 : mine.x0, x ? q.z0 : q.x0), hi = Math.min(x ? mine.z1 : mine.x1, x ? q.z1 : q.x1); if (hi - lo > (best ? best.hi - best.lo : 0.95)) best = { q, lo, hi }; }
      if (!best) continue;
      const beyond = x ? mine.x0 + mine.x1 > best.q.x0 + best.q.x1 : mine.z0 + mine.z1 > best.q.z0 + best.q.z1, half = door / 2 + 0.06, centre = (best.lo + best.hi) / 2, c = x ? (beyond ? mine.x0 - t / 2 : mine.x1 + t / 2) : beyond ? mine.z0 - t / 2 : mine.z1 + t / 2;
      // The beam of a deep wing ends on a post in the middle of this wall. The door goes beside it.
      const own = on(0).find((q) => q.range === range.id) ?? mine, post = range.kind !== "lean" && !church && range.span - 2 * t > 3.2 ? (x ? own.z0 + own.z1 : own.x0 + own.x1) / 2 : NaN, { lo, hi } = best;
      const u = Math.abs(centre - post) < half + 0.1 ? [post - half - 0.1, post + half + 0.1].filter((k) => k - half > lo && k + half < hi).sort((v, k) => Math.abs(v - centre) - Math.abs(k - centre))[0] ?? centre : centre;
      const a: Point = x ? [c, mine.z0] : [mine.x0, c], b: Point = x ? [c, mine.z1] : [mine.x1, c];
      partitions.push({ storey: s, range: range.id, a, b, door: { u: u - (x ? mine.z0 : mine.x0), wide: door } });
      links.push({ from: best.q.id, to: mine.id, kind: "door", at: x ? [c, s * p.storey, u] : [u, s * p.storey, c], along: x ? [0, 1] : [1, 0], wide: door });
    }
  }
  // The front door: in the longest wall that faces the street, clear of the hearth.
  const front = walls.filter((w) => !w.storey && w.out[1] > 0.5 && p.ranges[w.range].kind !== "lean").sort((v, w) => score(w) - score(v))[0];
  function score(w: Wall) { return (p.ranges[w.range].kind === "tower" ? 40 : 0) + Math.min(w.length, 9) + w.a[1] * 0.3 + (w.range ? 0 : 1); }
  const uOf = (w: Wall, x: number, z: number) => (x - w.a[0]) * (w.b[0] - w.a[0]) / w.length + (z - w.a[1]) * (w.b[1] - w.a[1]) / w.length;
  /** The stretch of a wall behind which a room lies. */
  const behind = (w: Wall, q: Room): [number, number] | undefined => {
    const n = w.out, face = n[0] > 0.5 ? q.x1 : n[0] < -0.5 ? q.x0 : n[1] > 0.5 ? q.z1 : q.z0, line = Math.abs(n[0]) > 0.5 ? w.a[0] : w.a[1];
    if (Math.abs(Math.abs(line - face) - t) > 0.12) return;
    const e = [uOf(w, q.x0, q.z0), uOf(w, q.x1, q.z1)].sort((a, b) => a - b), lo = Math.max(e[0], 0), hi = Math.min(e[1], w.length);
    return hi - lo > 0.8 ? [lo, hi] : undefined;
  };
  const wide = church ? 1.5 : use === "smithy" ? 1.5 : 1.02, high = church ? 2.5 : style.build === "log" ? 1.85 : 2;
  const fronts = on(0).map((q) => ({ q, span: behind(front, q) })).filter((f) => f.span) as { q: Room; span: [number, number] }[];
  const chosen = fronts.sort((a, b) => Number(b.q.use === "hall" || b.q.use === "shop") - Number(a.q.use === "hall" || a.q.use === "shop") || b.span[1] - b.span[0] - a.span[1] + a.span[0])[0];
  const [lo, hi] = chosen.span, middle = church || hi - lo < 2.6 || (style.gable && !church && hi - lo < 4) ? (lo + hi) / 2 : style.gable ? lo + (hi - lo) * 0.3 : lo + 0.35 + wide / 2;
  const du = Math.min(hi - wide / 2 - 0.2, Math.max(lo + wide / 2 + 0.2, middle));
  front.openings.push({ id: "door", kind: "door", u: du, wide, low: 0, high, arch: church || style.build === "brick" ? 0.22 : 0, room: chosen.q.id });
  const entrance = { wall: front.id, opening: "door", at: onWall(front, du, 0), out: front.out, room: chosen.q.id };

  // Stairs: try every wall of every room, in both directions, and keep the best place that is free above and below.
  const upper = Math.max(...p.ranges.filter((q) => q.kind === "range").map((q) => q.walls.length));
  const doorSpace = (s: number): Box[] => [...links.filter((l) => l.kind === "door" && l.at[1] === s * p.storey).map((l) => ({ x0: l.at[0] - 0.8, x1: l.at[0] + 0.8, z0: l.at[2] - 0.8, z1: l.at[2] + 0.8 })), ...(s ? [] : [{ x0: entrance.at[0] - 0.9, x1: entrance.at[0] + 0.9, z0: entrance.at[2] - 1.5, z1: entrance.at[2] + 0.2 }])];
  const flues = (s: number): Box[] => hearths.filter((h) => h.storeys > s).map((h) => { const w = s ? h.flue[1] / 2 + 0.08 : h.wide / 2 + 0.3, d = s ? h.flue[0] / 2 + 0.05 : h.flue[0] / 2 + 0.6; return Math.abs(h.way[0]) > 0.5 ? { x0: h.at[0] - d, x1: h.at[0] + d, z0: h.at[1] - w, z1: h.at[1] + w } : { x0: h.at[0] - w, x1: h.at[0] + w, z0: h.at[1] - d, z1: h.at[1] + d }; });
  if (!church) for (let s = 0; s + 1 < upper; s++) {
    let best: { stair: Stair; score: number } | undefined;
    for (const [steep, land] of [[0.22, 0.8], [0.2, 0.8], [0.18, 0.75], [0.16, 0.65], [0.15, 0.6]]) {
      const risers = Math.ceil(p.storey / 0.205), rise = p.storey / risers, going = steep, run = (risers - 1) * going, w = 0.84;
      for (const q of on(s)) for (const x of [true, false]) for (const dir of [1, -1]) for (const far of [true, false]) for (const slide of [0, 0.5, 1]) {
        const free = (x ? q.x1 - q.x0 : q.z1 - q.z0) - run - land;
        if (free < 0 || (x ? q.z1 - q.z0 : q.x1 - q.x0) < w + 0.8) continue;
        const start = (x ? q.x0 : q.z0) + land * (dir > 0 ? 1 : 0) + free * slide, a = start, b = start + run, line = far ? (x ? q.z0 : q.x0) + 0.03 : (x ? q.z1 : q.x1) - w - 0.03;
        const box: Box = x ? { x0: a, x1: b, z0: line, z1: line + w } : { x0: line, x1: line + w, z0: a, z1: b };
        // Over the first steps the floor above may stay. Where there is less than a head's height it has to go.
        const kept = Math.max(0, Math.floor((p.storey - 0.22 - HEADROOM) / rise) - 1) * going, well: Box = x ? (dir > 0 ? { ...box, x0: a + kept } : { ...box, x1: b - kept }) : dir > 0 ? { ...box, z0: a + kept } : { ...box, z1: b - kept };
        const landing: Box = x ? (dir > 0 ? { ...box, x0: b, x1: b + land - 0.05 } : { ...box, x0: a - land + 0.05, x1: a }) : dir > 0 ? { ...box, z0: b, z1: b + land - 0.05 } : { ...box, z0: a - land + 0.05, z1: a };
        const above = on(s + 1).find((o) => holds(o, landing, 0.03));
        if (!above || !holds(above, well, 0.03)) continue;
        if ([...doorSpace(s), ...flues(s)].some((o) => meet(o, box)) || [...doorSpace(s + 1), ...flues(s + 1)].some((o) => meet(o, well) || meet(o, landing))) continue;
        if (stairs.some((o) => o.to.startsWith(`${s}.`) && meet(o.well, box, 0.05))) continue;
        const score = (steep - 0.18) * 60 + (x && far ? 2 : 0) + (!x && slide !== 0.5 ? 1 : 0) + (q.use === "hall" ? 1 : 0) - (x && !far ? 3 : 0) + (q.range ? 0 : 1) + (s && stairs.length && stairs[s - 1]?.to === q.id ? 1.5 : 0);
        if (!best || score > best.score) best = { score, stair: { from: q.id, to: above.id, foot: x ? [dir > 0 ? a : b, s * p.storey, line + w / 2] : [line + w / 2, s * p.storey, dir > 0 ? a : b], way: x ? [dir, 0] : [0, dir], risers, rise, going, wide: w, well } };
      }
      if (best) break;
    }
    if (!best) throw new Error(`No stair of ${p.storey} m fits into this plan. Make a room longer than 3.4 m, or build one storey.`);
    stairs.push(best.stair);
    links.push({ from: best.stair.from, to: best.stair.to, kind: "stair", at: best.stair.foot, along: best.stair.way, wide: best.stair.wide });
  }

  windows();
  return { plan: p, style, use, rooms, walls, partitions, links, stairs, hearths, door: entrance };

  function windows() {
    let n = 0;
    const size: Record<Style["build"], [number, number, number]> = { frame: [1.0, 1.05, 0.95], stone: [0.95, 1.1, 0.9], log: [0.85, 0.95, 0.95], brick: [1.0, 1.55, 0.95] };
    const [w0, h0, sill0] = church ? [0.85, 2.0, 1.55] : size[style.build], arch = church ? 0.42 : style.build === "brick" ? 0.16 : 0;
    // The beam through the middle of a range ends on a post in its end walls. No window stands behind that post.
    const post = (w: Wall): number => {
      const r = p.ranges[w.range], x = Math.abs(r.along[0]) > 0.5, own = on(0).filter((q) => q.range === r.id);
      if (!own.length || church || r.kind === "lean" || r.span - 2 * t <= 3.2 || Math.abs(w.out[0]) > 0.5 !== x) return NaN;
      const mid = (Math.min(...own.map((q) => (x ? q.z0 : q.x0))) + Math.max(...own.map((q) => (x ? q.z1 : q.x1)))) / 2;
      return (mid - w.a[x ? 1 : 0]) * Math.sign(w.b[x ? 1 : 0] - w.a[x ? 1 : 0]);
    };
    for (const w of walls) {
      const range = p.ranges[w.range], stands = post(w);
      for (const q of on(w.storey)) {
        const span = behind(w, q);
        if (!span || (church && range.kind !== "tower" && w.storey)) continue;
        if (range.kind === "tower" && !w.storey) continue;
        let [a, b] = span;
        const belfry = range.kind === "tower" && w.storey === range.walls.length - 1, street = w.out[1] > 0.5 || w.out[0] !== 0, small = q.use === "store" || range.kind === "tower" && !belfry, ww = small ? 0.6 : w0, hh = small ? 0.6 : range.kind === "tower" ? 1.5 : h0, low = w.y0 + (small ? 1.15 : range.kind === "tower" ? 0.7 : sill0 - (style.build === "brick" && !w.storey ? 0.1 : 0));
        const fit = Math.max(1, Math.min(4, Math.floor((b - a) / (belfry ? 1.9 : church ? 2.6 : street ? 2 : 2.7)))), bays = fit % 2 && Math.abs((a + b) / 2 - stands) < 0.5 ? 2 : fit;
        const good = (u: number, room = 0.3) => {
          if (u - ww / 2 < a + room || u + ww / 2 > b - room || Math.abs(u - stands) < ww / 2 + 0.12) return false;
          const top = Math.min(topAt(w, u - ww / 2 - 0.1), topAt(w, u + ww / 2 + 0.1), topAt(w, u));
          if (low + hh + 0.3 > top || w.openings.some((o) => Math.abs(o.u - u) < (o.wide + ww) / 2 + 0.42)) return false;
          // Another roof may lean against this wall here, and the hearth or the stair may stand behind it.
          if (against(p, w, u) > low - 0.35) return false;
          const [ix, , iz] = onWall(w, u, 0, -t - 0.3), spot: Box = Math.abs(w.out[0]) > 0.5 ? { x0: ix, x1: ix, z0: iz - ww / 2, z1: iz + ww / 2 } : { x0: ix - ww / 2, x1: ix + ww / 2, z0: iz, z1: iz };
          if (hearths.some((h) => h.storeys > w.storey && meet({ x0: h.at[0] - 0.55, x1: h.at[0] + 0.55, z0: h.at[1] - 0.55, z1: h.at[1] + 0.55 }, spot))) return false;
          return !stairs.some((st) => (room > 0.2 && Number(st.from.split(".")[0]) === w.storey || Number(st.to.split(".")[0]) === w.storey) && meet(Number(st.to.split(".")[0]) === w.storey ? { ...st.well, x0: st.well.x0 - 0.1, x1: st.well.x1 + 0.1 } : stairBox(st), spot));
        };
        for (let i = 0; i < bays; i++) { const u = a + ((b - a) * (i + 0.5)) / bays; for (const d of [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9]) if (good(u + d)) { w.openings.push(win(w, q, u + d, ww, low, hh)); break; } }
      }
    }
    // No room stays dark: a room that got nothing takes the best place left, however small.
    for (const q of rooms) {
      if (q.use === "tower" || walls.some((w) => w.openings.some((o) => o.kind === "window" && o.room === q.id))) continue;
      search: for (const [ww, hh] of [[0.7, 0.8], [0.5, 0.55], [0.4, 0.45]]) for (const w of walls) {
        const span = w.storey === q.storey ? behind(w, q) : undefined;
        if (!span) continue;
        for (let u = span[0] + ww / 2 + 0.12; u < span[1] - ww / 2 - 0.1; u += 0.12) {
          const low = w.y0 + 1.25;
          if (low + hh + 0.12 > Math.min(topAt(w, u - ww / 2), topAt(w, u + ww / 2)) || w.openings.some((o) => Math.abs(o.u - u) < (o.wide + ww) / 2 + 0.3)) continue;
          if (against(p, w, u) > low - 0.2 || Math.abs(u - post(w)) < ww / 2 + 0.12) continue;
          w.openings.push(win(w, q, u, ww, low, hh));
          break search;
        }
      }
    }
    // The loft gets light from the gables.
    for (const w of walls) {
      if (!w.roof || w.top.length < 3 || church && w.range) continue;
      const peak = w.top.reduce((m, c) => (c[1] > m[1] ? c : m)), eave = Math.min(w.top[0][1], w.top.at(-1)![1]), ww = style.build === "brick" ? 0.8 : 0.62, hh = style.build === "brick" ? 1.15 : 0.7, low = eave + (style.build === "brick" ? 0.45 : 0.4);
      if (peak[1] - eave < 1.7 || against(p, w, peak[0]) > low - 0.2) continue;
      if (style.hearth === "gable" && hearths.some((h) => Math.hypot(h.at[0] - onWall(w, peak[0], 0)[0], h.at[1] - onWall(w, peak[0], 0)[2]) < 1.3)) continue;
      if (Math.min(topAt(w, peak[0] - ww / 2), topAt(w, peak[0] + ww / 2)) < low + hh + 0.15 || w.openings.some((o) => o.high > low - 0.25 && Math.abs(o.u - peak[0]) < 1)) continue;
      w.openings.push({ id: `win${n++}`, kind: "window", u: peak[0], wide: ww, low, high: low + hh, arch: style.build === "brick" || church ? 0.16 : 0, room: "loft" });
    }
    function win(w: Wall, q: Room, u: number, wide: number, low: number, h: number): Opening { void w; return { id: `win${n++}`, kind: "window", u, wide, low, high: low + h, arch: Math.min(arch, wide / 2), room: q.id }; }
  }
}
export function stairBox(s: Stair): Box {
  const run = (s.risers - 1) * s.going, [x, , z] = s.foot, w = s.wide / 2;
  return Math.abs(s.way[0]) > 0.5 ? { x0: Math.min(x, x + s.way[0] * run), x1: Math.max(x, x + s.way[0] * run), z0: z - w, z1: z + w } : { x0: x - w, x1: x + w, z0: Math.min(z, z + s.way[1] * run), z1: Math.max(z, z + s.way[1] * run) };
}

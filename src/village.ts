// A village: ways over the land, a square, plots along the ways, and a house on each plot that faces its street and
// stands on ground that was levelled for it. It returns a plan. Drawing it is another step.
import { random } from "@moritzbrantner/asset-kit-core";
import { type Bridge, bridge } from "./bridge.ts";
import { type Fence, fence, type Gap } from "./fence.ts";
import { type HouseOptions, layoutOf } from "./house.ts";
import { along, type Land, lengthOf, type River, route, soften, valley } from "./land.ts";
import { smooth } from "./noise.ts";
import type { Shapes } from "./plan.ts";
import type { HouseUse, Layout } from "./rooms.ts";
import { inside, overlap, type Point, toPath, toRing } from "./shape.ts";
import type { Style } from "./styles.ts";
import type { Ground } from "./walls.ts";

export type Way = { id: string; line: Point[]; half: number; kind: "street" | "lane" | "path" };
export type Lot = {
  id: string; use: HouseUse; options: HouseOptions; layout: Layout;
  /** Where its plan has its origin, the turn that brings its door to the street, and the height of its floor. */
  at: Point; turn: number; floor: number;
  /** The ground it covers, and the plot it belongs to. */
  foot: Point[]; plot?: Point[];
  /** In front of its door, and the way from there to the street. */
  door: Point; path: Point[];
};
export type Prop = { kind: string; at: Point; turn: number; lot?: string };
export type Village = {
  style: Style; land: Land; /** The land after people levelled it. */ ground: Ground; ways: Way[]; square: Point[]; lots: Lot[];
  fences: Fence[]; bridges: Bridge[]; props: Prop[]; river?: River;
};
export type VillageOptions = { seed?: number; houses?: number; wear?: number; relief?: number; river?: boolean };

const toWorld = (at: Point, turn: number, [x, z]: Point): Point => [at[0] + x * Math.cos(turn) + z * Math.sin(turn), at[1] - x * Math.sin(turn) + z * Math.cos(turn)];
export const toLocal = (at: Point, turn: number, x: number, z: number): Point => { const dx = x - at[0], dz = z - at[1]; return [dx * Math.cos(turn) - dz * Math.sin(turn), dx * Math.sin(turn) + dz * Math.cos(turn)]; };

export function village(style: Style, options: VillageOptions = {}): Village {
  const { seed = 1, houses = 20, wear = 0.35, relief = 1 } = options, r = random(`${seed}/village`), land = valley(seed, { relief, river: options.river === false ? false : 38 }), { natural, river } = land;
  const town = style.id === "hansa", street = town ? 2.9 : 2.5, wet = (x: number, z: number) => (river ? river.distance(x, z) < river.half + 3.4 : false);

  // ---- Ways. The street comes from the west, crosses the square and goes over the river. Lanes leave the square.
  const half: Point = town ? [13, 10] : [13.5, 10.5], ways: Way[] = [], bridges: Bridge[] = [], tilt = (r() - 0.5) * 0.24, onSquare = (x: number, z: number): Point => [x * Math.cos(tilt) - z * Math.sin(tilt), x * Math.sin(tilt) + z * Math.cos(tilt)];
  const square = soften([[-half[0], -half[1]], [half[0], -half[1] * 0.92], [half[0] * 0.94, half[1]], [-half[0] * 1.02, half[1] * 0.96]].flatMap((c, i, all): Point[] => { const n = all[(i + 1) % 4]; return [[c[0] * 0.8 + n[0] * 0.2, c[1] * 0.8 + n[1] * 0.2], [c[0] * 0.2 + n[0] * 0.8, c[1] * 0.2 + n[1] * 0.8]]; }).map(([x, z]) => onSquare(x, z)), 1);
  const add = (id: string, line: Point[], h: number, kind: Way["kind"]) => { ways.push({ id, line, half: h, kind }); return line; };
  const west = onSquare(-half[0] + 1, 2), east = onSquare(half[0] - 1, -1.5);
  add("west", route(natural, west, [-84, (r() - 0.5) * 34], { keepOff: wet }), street, "street");
  if (river) {
    const cross = -3 + (r() - 0.5) * 6, x = (() => { let best = 38; for (let q = 20; q < 60; q += 0.25) if (river.distance(q, cross) < river.distance(best, cross)) best = q; return best; })(), reach = river.half + 2.6, a: Point = [x - reach, cross], b: Point = [x + reach, cross];
    add("east", route(natural, east, a, { keepOff: (px, pz) => river.distance(px, pz) < river.half + 1.5 }), street, "street");
    bridges.push(bridge(style.bridge, a, b, (px, pz) => natural(px, pz), { wide: 3.6, water: river.level }));
    add("far", route(natural, b, [92, cross + 12 * (r() - 0.5)], { keepOff: (px, pz) => river.distance(px, pz) < river.half + 1.5 }), street, "street");
  } else add("east", route(natural, east, [84, (r() - 0.5) * 34]), street, "street");
  const trodden = ways.map((w) => w.line), hill = r() < 0.5 ? 1 : -1;
  add("lane", route(natural, onSquare(hill * 5, half[1] - 1), [-6 + 24 * (r() - 0.5), 74], { keepOff: wet, along: trodden }), 1.7, "lane");
  add("back", route(natural, onSquare(-hill * 8, -half[1] + 1), [-14 + 30 * (r() - 0.5), -72], { keepOff: wet, along: trodden }), 1.7, "lane");

  // ---- Houses. Each one is tried along the ways, nearest the square first.
  const lots: Lot[] = [], uses: HouseUse[] = ["inn", "shop", "house", "smithy", "shop"], onWay = (ring: Point[], room: number) => ways.some((w) => { const box = [Math.min(...ring.map((p) => p[0])) - 6, Math.max(...ring.map((p) => p[0])) + 6, Math.min(...ring.map((p) => p[1])) - 6, Math.max(...ring.map((p) => p[1])) + 6]; return w.line.some((a, i) => { const b = w.line[i + 1]; if (!b || Math.max(a[0], b[0]) < box[0] || Math.min(a[0], b[0]) > box[1] || Math.max(a[1], b[1]) < box[2] || Math.min(a[1], b[1]) > box[3]) return false; const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, n: Point = [(-(b[1] - a[1]) / l) * (w.half + room), ((b[0] - a[0]) / l) * (w.half + room)]; return overlap(ring, [[a[0] + n[0], a[1] + n[1]], [b[0] + n[0], b[1] + n[1]], [b[0] - n[0], b[1] - n[1]], [a[0] - n[0], a[1] - n[1]]]); }); });
  const footOf = (l: Layout): [Point, Point] => { const all = l.plan.ranges.flatMap((q) => (q.walls[0] ? [...q.walls[0], ...q.walls[q.walls.length - 1]] : [])); return [[Math.min(...all.map((p) => p[0])), Math.min(...all.map((p) => p[1]))], [Math.max(...all.map((p) => p[0])), Math.max(...all.map((p) => p[1]))]]; };
  const design = (use: HouseUse, n: number): { options: HouseOptions; layout: Layout } | undefined => {
    const base: HouseOptions = { use, seed: seed * 100 + n, wear: Math.min(1, Math.max(0, wear + (r() - 0.5) * 0.35)) };
    const shape: Shapes = use === "church" ? "I" : town ? "I" : r.pick(["I", "I", "L", "T", "I"]), big = use === "inn", w = use === "church" ? (town ? 8 : 13) : town ? 7 + r() * 2 : (big ? 12 : 8.5) + r() * 2.5, d = use === "church" ? 7 : town ? 9 + r() * 2.5 : shape === "I" ? 5.6 + r() * 1.3 : 9.5 + r();
    const two = use !== "church" && (big || town || r() < (style.id === "fjord" ? 0.3 : 0.55));
    for (const [storeys, shp, width, depth] of [[two ? 2 : 1, shape, w, d], [1, shape, w, d], [1, "I", 9, 6]] as [number, Shapes, number, number][]) {
      const o: HouseOptions = { ...base, shape: shp, width: Math.round(width * 4) / 4, depth: Math.round(depth * 4) / 4, storeys, dormers: storeys === 1 && use !== "church" && style.pitch > 0.9 && r() < 0.6 ? 2 : 0, ...(use === "church" && !town ? { gable: true, width: 7.5, depth: 13 } : {}) };
      try { return { options: o, layout: layoutOf(style, o) }; } catch { /* No stair fits. The next one is simpler. */ }
    }
    return undefined;
  };
  /** Stand a house with the middle of its front at a place, looking along `face`. */
  function settle(use: HouseUse, layout: Layout, o: HouseOptions, front: Point, face: Point, room: number): Lot | undefined {
    const [lo, hi] = footOf(layout), turn = Math.atan2(face[0], face[1]), mid: Point = [(lo[0] + hi[0]) / 2, hi[1]], c = toWorld([0, 0], turn, mid), at: Point = [front[0] - c[0], front[1] - c[1]];
    const foot = ([[lo[0], lo[1]], [hi[0], lo[1]], [hi[0], hi[1]], [lo[0], hi[1]]] as Point[]).map((p) => toWorld(at, turn, p));
    if (foot.some((p) => wet(...p) || inside(square, ...p)) || square.some((p) => inside(foot, ...p)) || lots.some((q) => overlap(foot, q.foot, room)) || onWay(foot, 0.5)) return;
    const levels = foot.map((p) => natural(...p));
    if (Math.max(...levels) - Math.min(...levels) > 2.4) return;
    const door = toWorld(at, turn, [layout.door.at[0] + layout.door.out[0] * 1.6, layout.door.at[2] + layout.door.out[1] * 1.6]), stand = (natural(...door) * 2 + levels.reduce((n, h) => n + h, 0) / 4) / 3;
    return { id: `lot${lots.length}`, use, options: o, layout, at, turn, floor: stand + style.plinth, foot, door, path: [] };
  }
  // The church looks onto the square from its north side.
  const church = design("church", 0);
  if (church) found: for (const side of [-1, 1]) for (const x of [2, -3, 5, -6, 8, -9, 0]) { const f = onSquare(0, -side), lot = settle("church", church.layout, church.options, onSquare(x, side * (half[1] + 1.4)), f, 2); if (lot) { lots.push(lot); break found; } }
  // The houses round the square stand closer together.
  type Front = { line: Point[]; side: 1 | -1; off: number; from: number; room: number; order: number };
  const fronts: Front[] = [], ringLine = [...square, square[0]];
  fronts.push({ line: ringLine, side: -1, off: 1.1, from: 0, room: town ? 0.5 : 1.8, order: 0 });
  for (const [i, w] of ways.entries()) for (const side of [1, -1] as const) fronts.push({ line: w.line, side, off: w.half + (town ? 0.7 : w.kind === "lane" ? 2 : 1.7), from: w.id === "far" ? 5 : 3, room: town ? 0.6 : 3.2, order: 1 + (w.id === "far" ? 2.4 : w.kind === "lane" ? 0.7 : 0) + i * 0.01 });
  const heads = fronts.map((f) => ({ f, s: f.from, long: Math.min(lengthOf(f.line), 74) })), rows = new Map<Front, { lot: Lot; s0: number; s1: number }[]>();
  let made = 0, use = 0;
  for (let guard = 0; made < houses && guard < 900; guard++) {
    // The next house goes where the walk to the square is shortest.
    const next = heads.filter((h) => h.s < h.long).sort((a, b) => a.s + a.f.order * 14 - (b.s + b.f.order * 14))[0];
    if (!next) break;
    const { f } = next, kind = f.order < 1 || made < 5 ? uses[use % uses.length] : r() < 0.12 ? "shop" : "house", d = design(kind, guard + 1);
    if (!d) { next.s += 2; continue; }
    const [lo, hi] = footOf(d.layout), wide = hi[0] - lo[0], s = next.s + wide / 2, spot = along(f.line, s, f.side * f.off), face: Point = [f.side * spot.way[1], -f.side * spot.way[0]], lot = settle(kind, d.layout, d.options, spot.at, face, f.room * 0.6);
    if (!lot || s + wide / 2 > next.long + 4) { next.s += 1.2; continue; }
    // From the door straight to the street.
    const street0 = along(f.line, s + toLocalS(lot, spot.at, spot.way), f.side * Math.max(0, f.off - 1.7));
    lot.path = [lot.door, street0.at];
    lots.push(lot); made++; if (kind !== "house") use++; else if (f.order < 1) use++;
    rows.set(f, [...(rows.get(f) ?? []), { lot, s0: next.s, s1: next.s + wide }]);
    next.s += wide + f.room + r() * (town ? 0.5 : 3.5);
  }
  function toLocalS(lot: Lot, at: Point, way: Point) { return (lot.door[0] - at[0]) * way[0] + (lot.door[1] - at[1]) * way[1]; }
  for (const lot of lots) if (!lot.path.length) lot.path = [lot.door, [lot.door[0] * 0.55, lot.door[1] * 0.55]];

  // ---- The land is levelled under each house, and each way is a little smoother than the field beside it.
  const pads = lots.map((l) => ({ ring: l.foot, level: l.floor - style.plinth, box: [Math.min(...l.foot.map((p) => p[0])) - 5, Math.max(...l.foot.map((p) => p[0])) + 5, Math.min(...l.foot.map((p) => p[1])) - 5, Math.max(...l.foot.map((p) => p[1])) + 5] }));
  const ground: Ground = (x, z) => {
    const h = natural(x, z);
    let sum = 0, most = 0, total = 0;
    for (const p of pads) { if (x < p.box[0] || x > p.box[1] || z < p.box[2] || z > p.box[3]) continue; const d = inside(p.ring, x, z) ? 0 : toRing(p.ring, x, z), w = smooth(4.6, 0.7, d); if (w <= 0) continue; const k = w * w / (d + 0.05); sum += p.level * k; total += k; most = Math.max(most, w); }
    return total ? h + (sum / total - h) * most : h;
  };

  // ---- Yards: a fence between neighbours, one along the back, and one beside the house with a gate in it.
  const fences: Fence[] = [];
  if (!town) for (const [f, row] of rows) {
    if (f.order < 1) continue;
    const base = f.off + 0.35, spot = (s: number, off: number) => along(f.line, Math.max(0, s), f.side * off).at;
    let prior: { s: number; deep: number } | undefined;
    row.forEach(({ lot, s0, s1 }, i) => {
      const before = row[i - 1], after = row[i + 1], a = before && s0 - before.s1 < 9 ? (before.s1 + s0) / 2 : s0 - 2.6, b = after && after.s0 - s1 < 9 ? (s1 + after.s0) / 2 : s1 + 2.6, own = Math.max(...lot.foot.map((p) => Math.abs(toPath(f.line, ...p)))) - f.off;
      // As deep as there is room for.
      const quad = (deep: number): Point[] => [spot(a, base), spot(b, base), spot(b, base + deep), spot(a, base + deep)];
      // Room to walk past the house on each side.
      const clear = (q: Point[]) => [[q[0], q[3]], [q[1], q[2]]].map((edge) => Math.min(...lot.foot.map((p) => toPath(edge, ...p))));
      let deep = own + 11;
      const bad = (q: Point[]) => q.some((p) => wet(...p)) || lots.some((o) => o !== lot && overlap(q, o.foot, 0.4)) || lots.some((o) => o !== lot && o.plot && overlap(shrink(q), shrink(o.plot))) || ways.some((w) => w.line.some((p) => inside(q, ...p))) || onWay(shrink(q, 0.94), 0.3) || square.some((p) => inside(q, ...p));
      while (deep > own + 1.5 && bad(quad(deep))) deep -= 1;
      if (deep <= own + 1.5 || area2(quad(deep)) < 60 || Math.max(s0 - a, b - s1) < 1.2 || lot.foot.slice(0, 2).some((p) => !inside(quad(deep), ...p)) || Math.max(...clear(quad(deep))) < 0.95) { prior = undefined; return; }
      lot.plot = quad(deep);
      const [p0, p1, p2, p3] = lot.plot, shared = prior && Math.abs(prior.s - a) < 0.01 ? prior.deep : 0;
      // One line: from the left corner of the house, round the back, to the right corner.
      const side = (u: number): Point => spot(u, base), left: Point[] = [], lineBack: Point[] = [p2, p3];
      const put = (line: Point[], gaps: Gap[] = []) => { if (lengthOf(line) > 0.5) fences.push(fence(line, ground, style.fence, gaps)); };
      if (shared < deep - 0.5) put(shared ? [spot(a, base + shared), p3] : [p0, p3]);
      put([p1, p2]);
      put(lineBack);
      const roomL = s0 - 0.12 - a, roomR = b - s1 - 0.12, [clearL, clearR] = clear(lot.plot), gateLeft = clearL > clearR, gate = (len: number, right: boolean): Gap[] => { const w = Math.min(1.1, len - 0.05), u = Math.min(len - w / 2, 0.15 + w / 2); return [{ at: right ? len - u : u, wide: w }]; };
      if (roomL > 0.3) { const line = [side(a), side(s0 - 0.12)]; put(line, gateLeft ? gate(lengthOf(line), false) : []); }
      if (roomR > 0.3) { const line = [side(s1 + 0.12), side(b)]; put(line, gateLeft ? [] : gate(lengthOf(line), true)); }
      void left;
      prior = { s: b, deep };
    });
  }
  const v: Village = { style, land, ground, ways, square, lots, fences, bridges, props: [], river };
  v.props = dress(v, seed);
  return v;
}
const area2 = (q: Point[]) => { let s = 0; q.forEach((p, i) => { const n = q[(i + 1) % q.length]; s += p[0] * n[1] - n[0] * p[1]; }); return Math.abs(s) / 2; };
const shrink = (q: Point[], k = 0.9): Point[] => { const c: Point = [q.reduce((n, p) => n + p[0], 0) / q.length, q.reduce((n, p) => n + p[1], 0) / q.length]; return q.map((p) => [c[0] + (p[0] - c[0]) * k, c[1] + (p[1] - c[1]) * k]); };

/** Metres to the nearest edge of a way: negative on it. */
export const toWay = (v: Pick<Village, "ways">, x: number, z: number) => v.ways.reduce((n, w) => Math.min(n, toPath(w.line, x, z) - w.half), Infinity);
/** Walls and fences near each place, sorted into squares of four metres, so that a question about one spot is quick. */
type Near = Map<number, { walls: Point[][]; bays: [Point, Point][] }>;
const sorted = new WeakMap<Village, Near>(), CELL = 4, cellOf = (x: number, z: number) => Math.floor(x / CELL) * 4096 + Math.floor(z / CELL);
function near(v: Village): Near {
  const old = sorted.get(v);
  if (old) return old;
  const cells: Near = new Map(), put = (ring: Point[], add: (c: { walls: Point[][]; bays: [Point, Point][] }) => void) => { const xs = ring.map((p) => p[0]), zs = ring.map((p) => p[1]); for (let x = Math.floor((Math.min(...xs) - 2.5) / CELL); x * CELL <= Math.max(...xs) + 2.5; x++) for (let z = Math.floor((Math.min(...zs) - 2.5) / CELL); z * CELL <= Math.max(...zs) + 2.5; z++) { const k = x * 4096 + z; let c = cells.get(k); if (!c) cells.set(k, c = { walls: [], bays: [] }); add(c); } };
  for (const l of v.lots) for (const q of l.layout.plan.ranges) if (q.walls[0]) { const ring = q.walls[0].map((p) => toWorld(l.at, l.turn, p)); put(ring, (c) => c.walls.push(ring)); }
  for (const f of v.fences) for (const b of f.bays) put([b.a.at, b.b.at], (c) => c.bays.push([b.a.at, b.b.at]));
  sorted.set(v, cells);
  return cells;
}
/** Whether a body of some radius, up to two metres, can stand at a place: outside of houses, fences and water. */
export function free(v: Village, x: number, z: number, room = 0.3): boolean {
  const here = near(v).get(cellOf(x, z));
  if (here?.walls.some((w) => inside(w, x, z) || toRing(w, x, z) < room) || here?.bays.some((b) => toPath(b, x, z) < room)) return false;
  if (v.river && v.river.distance(x, z) < v.river.half) return v.bridges.some((b) => { const l = b.length, t = ((x - b.a[0]) * (b.b[0] - b.a[0]) + (z - b.a[1]) * (b.b[1] - b.a[1])) / l; return t > -0.5 && t < l + 0.5 && toPath([b.a, b.b], x, z) < b.wide / 2 - 0.35 - room; });
  return true;
}

/** What people leave outside. Everything stands clear of doors, ways and walls. */
function dress(v: Village, seed: number): Prop[] {
  const r = random(`${seed}/props`), props: (Prop & { room: number })[] = [], { lots, square } = v;
  const put = (kind: string, at: Point, turn: number, room: number, lot?: string) => { if (!free(v, ...at, room) || props.some((p) => Math.hypot(p.at[0] - at[0], p.at[1] - at[1]) < room + p.room) || lots.some((l) => toPath(l.path, ...at) < room + 0.55)) return false; props.push({ kind, at, turn, room, lot }); return true; };
  const centre: Point = [square.reduce((n, p) => n + p[0], 0) / square.length, square.reduce((n, p) => n + p[1], 0) / square.length], off = (p: Point) => toWay(v, ...p);
  put("well", [centre[0] - 3, centre[1] + 3.6], r() * 6, 1.3);
  for (let i = 0, n = 0; i < 60 && n < 3; i++) { const a = r() * 7, p: Point = [centre[0] + Math.cos(a) * 8, centre[1] + Math.sin(a) * 5.6]; if (inside(square, ...p) && toRing(square, ...p) > 1.6 && off(p) > 1.6 && put("stall", p, Math.atan2(centre[0] - p[0], centre[1] - p[1]), 1.9)) n++; }
  for (let i = 0; i < square.length; i += 3) { const p = square[i], q: Point = [p[0] + (centre[0] - p[0]) * 0.05, p[1] + (centre[1] - p[1]) * 0.05]; if (off(q) > 0.4) put("lamp", q, 0, 0.35); }
  for (const w of v.ways) if (w.kind === "street") for (let s = 9, k = 0; s < Math.min(66, lengthOf(w.line)); s += 15, k++) { const { at, way } = along(w.line, s, (k % 2 ? 1 : -1) * (w.half + 0.4)); put("lamp", at, Math.atan2(way[0], way[1]), 0.35); }
  for (const l of lots) {
    const [lo, hi] = [l.foot[0], l.foot[2]], local = (x: number, z: number) => toWorld(l.at, l.turn, [x, z]), box = l.layout.plan.ranges.filter((q) => q.walls[0]).flatMap((q) => q.walls[0]), x0 = Math.min(...box.map((p) => p[0])), x1 = Math.max(...box.map((p) => p[0])), z1 = Math.max(...box.map((p) => p[1])), z0 = Math.min(...box.map((p) => p[1]));
    void lo; void hi;
    if (l.use !== "church") {
      // Against the front wall, beside the door.
      const door = l.layout.door.at[0], sides = r() < 0.5 ? [1, -1] : [-1, 1];
      const things = l.use === "inn" ? ["bench", "barrels", "bench"] : l.use === "shop" ? ["crates", "barrels"] : l.use === "smithy" ? ["cart", "barrels"] : r.pick([["bench"], ["butt"], ["bench", "butt"], ["pots"], ["barrels"]]);
      for (const [i, kind] of things.entries()) { const s = sides[i % 2], x = door + s * (1.9 + 1.5 * (i >> 1) + r() * 1.2); if (x > x0 + 0.6 && x < x1 - 0.6) put(kind, local(x, z1 + 0.6), l.turn, kind === "bench" ? 0.42 : 0.4, l.id); }
      if (l.use === "inn" || l.use === "shop" || l.use === "smithy") props.push({ kind: `sign-${l.use}`, at: local(door + (door > 0 ? -1 : 1) * 1.05, z1), turn: l.turn, room: 0, lot: l.id });
    }
    if (l.plot) {
      const deep = Math.hypot(l.plot[3][0] - l.plot[0][0], l.plot[3][1] - l.plot[0][1]), spot = (u: number, w: number): Point => { const a = [l.plot![0], l.plot![1], l.plot![2], l.plot![3]], m = (p: Point, q: Point, t: number): Point => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; return m(m(a[0], a[1], u), m(a[3], a[2], u), w); }, back = Math.min(0.9, (z1 - z0 + 1.5) / deep);
      const list: [string, number][] = [["tree", 1.6], ["beds", 1.9], ["wood", 1.1], ["washing", 2.2], ["tree", 1.6], ["haystack", 1.3], ["trough", 0.8], ["beds", 1.9], ["coop", 1], ["chopping", 0.6], ["bush", 0.7], ["bush", 0.7]];
      for (const [kind, room] of list) { if (r() < 0.25) continue; for (let i = 0; i < 14; i++) if (put(kind, spot(0.1 + 0.8 * r(), back + (0.94 - back) * r()), l.turn + (kind === "tree" || kind === "bush" ? r() * 6 : r() < 0.5 ? 0 : Math.PI / 2), room, l.id)) break; }
    }
  }
  return props.map(({ room, ...p }) => { void room; return p; });
}
export { toWorld };

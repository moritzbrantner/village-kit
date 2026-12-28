// What carries the house. Every timber, pier and lintel names what it rests on, and the weight of the roof, the floors
// and the walls runs down through them to the ground. The house is drawn from these members, so it cannot show a post
// that carries nothing or a beam that hangs in the air.
import { type V3, vec } from "./mesh.ts";
import { at, type HousePlan, type Patch, patches, type Range } from "./plan.ts";
import { type Edge, edges } from "./roof.ts";
import { type Layout, onWall, type Opening, topAt, type Wall } from "./rooms.ts";
import { corners, type Point, rings } from "./shape.ts";
import type { Cover } from "./styles.ts";

export type Kind = "footing" | "sill" | "post" | "stud" | "brace" | "rail" | "header" | "lintel" | "pier" | "plate" | "tie" | "summer" | "joist" | "rafter" | "collar" | "ridge" | "hip" | "valley";
/** Where a member rests. `bed` is the height of mortar or packing between the two. */
export type Seat = { on: string; at: V3; bed?: number };
export type Member = {
  id: string; kind: Kind; from: V3; to: V3;
  /** Size across, and in depth. */
  wide: number; deep: number;
  seats: Seat[];
  /** What it carries itself, in newtons for each metre, beside its own weight. */
  load: number; stone?: boolean; storey: number;
  wall?: string; up?: V3; lean?: boolean;
};
/** Newtons for each square metre: covering with its laths, a floor with people and goods, a filled panel. */
export const loads: Record<Cover, number> & { floor: number; panel: number } = { thatch: 420, slate: 900, turf: 1900, tile: 650, floor: 1900, panel: 1300 };
const OAK = 6800, STONE = 23_000, LOG = 5200;

export class Frame {
  readonly members = new Map<string, Member>();
  add(m: Omit<Member, "seats" | "load"> & { seats?: Seat[]; load?: number }) { const member = { seats: [], load: 0, ...m }; this.members.set(m.id, member); return member; }
  get(id: string) { return this.members.get(id)!; }
}
export const axis = (m: Member, p: V3) => { const way = vec.sub(m.to, m.from), l = vec.length(way) || 1; return vec.dot(vec.sub(p, m.from), way) / l; };
/** The nearest place on a member. */
export const closest = (m: Member, p: V3): V3 => { const l = vec.length(vec.sub(m.to, m.from)) || 1; return vec.mix(m.from, m.to, Math.min(1, Math.max(0, axis(m, p) / l))); };

export type Carried = { /** Newtons that pass through each member. */ force: Map<string, number>; /** Share of its strength that is used by bending. */ use: Map<string, number>; ground: number; weight: number };
/** Let every weight run down to the ground. A beam gives a load to the two seats beside it, by the law of the lever. */
export function carry(f: Frame, density = OAK): Carried {
  const force = new Map<string, number>(), use = new Map<string, number>(), points = new Map<string, { s: number; w: number }[]>(), waiting = new Map<string, number>();
  for (const m of f.members.values()) for (const s of m.seats) waiting.set(s.on, (waiting.get(s.on) ?? 0) + 1);
  const ready = [...f.members.values()].filter((m) => !waiting.get(m.id));
  let ground = 0, weight = 0, seen = 0;
  while (ready.length) {
    const m = ready.pop()!, length = vec.length(vec.sub(m.to, m.from)), own = length * (m.wide * m.deep * (m.stone ? STONE : density) + m.load), parts = 10;
    seen++;
    weight += own;
    const list = [...(points.get(m.id) ?? []), ...Array.from({ length: parts }, (_, i) => ({ s: ((i + 0.5) / parts) * length, w: own / parts }))], total = list.reduce((n, p) => n + p.w, 0);
    force.set(m.id, total);
    if (!m.seats.length) { ground += total; continue; }
    const seats = m.seats.map((s) => ({ ...s, s: axis(m, s.at), r: 0 })).sort((a, b) => a.s - b.s);
    const flat = Math.hypot(m.to[0] - m.from[0], m.to[2] - m.from[2]) / (length || 1);
    // What stands upright shares its weight between its feet.
    if (flat < 0.3) for (const s of seats) s.r = total / seats.length;
    else for (const p of list) {
      let i = seats.findIndex((s) => s.s > p.s);
      if (i < 0) i = seats.length - 1;
      let b = seats[Math.max(1, i)] ?? seats[0], a = seats[Math.max(0, seats.indexOf(b) - 1)];
      // An end that stands out is held down by the far end, not by the seat right beside it.
      if (p.s > seats.at(-1)!.s) { b = seats.at(-1)!; a = seats[0]; } else if (p.s < seats[0].s) { a = seats[0]; b = seats.at(-1)!; }
      const gap = b.s - a.s;
      if (gap < 0.3) { b.r += p.w; continue; }
      const t = (p.s - a.s) / gap;
      a.r += p.w * (1 - t); b.r += p.w * t;
    }
    // The bending moment at each load, from everything on one side of it.
    let worst = 0;
    for (const p of list) { let q = 0; for (const s of seats) if (s.s < p.s) q += s.r * (p.s - s.s); for (const o of list) if (o.s < p.s) q -= o.w * (p.s - o.s); worst = Math.max(worst, Math.abs(q)); }
    // The head of a common rafter leans on the one opposite.
    if (m.kind === "rafter" && m.seats.length < 2) worst = (total * length) / 8;
    // Oak bears about 11 MPa in bending. Short stone lintels bear far less.
    use.set(m.id, (worst * flat) / ((m.wide * m.deep ** 2) / 6) / (m.stone ? 1.6e6 : 11e6));
    for (const s of seats) {
      const to = f.get(s.on);
      if (!to) throw new Error(`${m.id} rests on ${s.on}, which is not there`);
      points.set(s.on, [...(points.get(s.on) ?? []), { s: axis(to, s.at), w: s.r }]);
      const left = waiting.get(s.on)! - 1;
      waiting.set(s.on, left);
      if (!left) ready.push(to);
    }
  }
  if (seen < f.members.size) throw new Error("Some members carry each other in a circle");
  return { force, use, ground, weight };
}
/** Choose the depth of each timber for what it carries, as a carpenter does. */
export function fit(f: Frame, density = OAK) {
  for (let i = 0; i < 5; i++) {
    const { use } = carry(f, density);
    let done = true;
    for (const m of f.members.values()) { const u = use.get(m.id) ?? 0; if (u > 0.85 && !m.stone) { m.deep = Math.min(m.kind === "summer" ? 0.9 : 0.46, m.deep * Math.sqrt(u / 0.78)); if (m.deep / m.wide > 2.2) m.wide = m.deep / 2.2; done = false; } }
    if (done) break;
  }
  return f;
}
/** Everything between a member and the ground. */
export function path(f: Frame, id: string) { const out = new Set<string>(), todo = [id]; while (todo.length) { const next = todo.pop()!; if (out.has(next)) continue; out.add(next); for (const s of f.get(next).seats) todo.push(s.on); } return out; }

const joistSize = [0.12, 0.2] as const, JOISTS = 0.62;
export const PLATE = { wide: 0.2, deep: 0.2 };

/** The whole frame of a house. */
export function frameOf(l: Layout, list: Patch[] = patches(l.plan), folds: Edge[] = edges(l.plan, list)): Frame {
  const f = new Frame(), { plan: p, style } = l, timber = style.build === "frame", log = style.build === "log", most = Math.max(...l.walls.map((w) => w.storey)) + 1, t = style.wall, inset = timber ? 0.09 : t / 2;
  /** The timber of a storey ends below the joists of the next. */
  const topOf = (w: Wall) => (w.roof ? Math.min(...w.top.map((c) => c[1])) : (w.storey + 1) * p.storey - joistSize[1]);
  const trims: { m: Member; a: number; c: number; s: number; r: Range; i: number; x: boolean; y: number }[] = [];
  const plates: Member[] = [], line = (w: Wall, u: number, v: number) => onWall(w, u, v, -inset);
  const seat = (m: Member, at: V3): Seat => ({ on: m.id, at });
  const onPlate = (x: number, z: number, y: number, reach = 0.3) => plates.filter((q) => Math.abs(q.from[1] + q.deep / 2 - y) < 0.12).map((q) => ({ q, d: (([cx, , cz]) => Math.hypot(cx - x, cz - z))(closest(q, [x, q.from[1], z])) })).sort((a, b) => a.d - b.d).find((c) => c.d < reach)?.q;

  for (let s = 0; s < most; s++) {
    const here = l.walls.filter((w) => w.storey === s);
    for (const w of here) {
      const top = topOf(w), y0 = w.y0;
      let foot: Member;
      if (!s) foot = f.add({ id: `${w.id}.footing`, kind: "footing", storey: 0, wall: w.id, from: line(w, 0, -0.2), to: line(w, w.length, -0.2), wide: Math.max(0.36, t), deep: 0.4, stone: true });
      else foot = undefined as unknown as Member;
      if (timber) {
        const sill = f.add({ id: `${w.id}.sill`, kind: "sill", storey: s, wall: w.id, from: line(w, 0, y0 + 0.09), to: line(w, w.length, y0 + 0.09), wide: 0.18, deep: 0.18 });
        if (foot) sill.seats = [0, 0.25, 0.5, 0.75, 1].map((k) => seat(foot, line(w, w.length * k, y0)));
        else rest(sill, w, y0);
        uprights(w, sill, top);
      } else masonry(w, foot, top);
    }
    floor(s);
  }
  roof();
  return fit(f, log ? LOG : OAK);

  /** An upper wall stands on the ends of the joists. Over open space it stands on a beam from wall to wall. */
  function rest(m: Member, w: Wall, y: number) {
    const n = Math.max(2, Math.ceil(w.length / (JOISTS / 2)) + 1), seen = new Set<string>(), off = (q: Member, at0: V3) => { const c = closest(q, [at0[0], q.from[1], at0[2]]); return { q, c, d: Math.hypot(c[0] - at0[0], c[2] - at0[2]) }; };
    const joists = [...f.members.values()].filter((q) => (q.kind === "joist" || q.kind === "tie") && Math.abs(q.from[1] + joistSize[1] / 2 - y) < 0.12), below = plates.filter((q) => q.storey < w.storey && Math.abs(q.from[1] + q.deep / 2 - (y - joistSize[1])) < 0.25);
    for (let i = 0; i < n; i++) {
      const at0 = line(w, (w.length * i) / (n - 1), y), joist = joists.map((q) => off(q, at0)).sort((a, b) => a.d - b.d)[0], plate = below.map((q) => off(q, at0)).sort((a, b) => a.d - b.d)[0];
      if (joist && joist.d < 0.2) { const key = `${joist.q.id}/${Math.round(axis(joist.q, joist.c) / 0.5)}`; if (!seen.has(key)) { seen.add(key); m.seats.push({ on: joist.q.id, at: [joist.c[0], y, joist.c[2]] }); } }
      else if (plate && plate.d < 0.2) m.seats.push({ on: plate.q.id, at: [plate.c[0], y - 0.1, plate.c[2]] });
    }
    if (!m.seats.length) bridge(m, w, y);
  }
  /** A beam below a wall that has none under it, as over the opening between a tower and its nave. */
  function bridge(m: Member, w: Wall, y: number) {
    const id = `${w.id}.bressummer`, old = f.members.get(id), a = line(w, inset, y - 0.2), b = line(w, w.length - inset, y - 0.2);
    const beam = old ?? f.add({ id, kind: "summer", storey: w.storey, wall: w.id, from: a, to: b, wide: 0.34, deep: 0.4 });
    if (!old) for (const e of [a, b]) {
      const plate = plates.filter((q) => q.storey < w.storey).map((q) => ({ q, c: closest(q, e) })).map((q) => ({ ...q, d: vec.length(vec.sub(q.c, e)) })).sort((x, z) => x.d - z.d)[0];
      if (plate && plate.d < 1.5) beam.seats.push({ on: plate.q.id, at: vec.mix(plate.c, closest(beam, e), 0.5), bed: plate.d / 2 });
    }
    if (!beam.seats.length) { f.members.delete(id); return; }
    for (const e of m.kind === "sill" ? [0.05, 0.35, 0.65, 0.95] : [0.5]) { const p0 = vec.mix(m.from, m.to, m.kind === "sill" ? e : 0); m.seats.push({ on: id, at: closest(beam, [p0[0], y - 0.05, p0[2]]).map((v, i) => (i === 1 ? y - 0.05 : v)) as V3 }); }
  }

  function uprights(w: Wall, sill: Member, top: number) {
    const holes = w.openings.filter((o) => o.low < top - 0.2), bottom = w.y0 + 0.18, head = top - PLATE.deep, plate = f.add({ id: `${w.id}.plate`, kind: "plate", storey: w.storey, wall: w.id, from: line(w, 0, top - 0.1), to: line(w, w.length, top - 0.1), wide: 0.2, deep: 0.2 });
    plates.push(plate);
    const at0 = new Map<number, { u: number; post: boolean }>(), key = (u: number) => Math.round(u * 100), add = (u: number, post: boolean) => { const near = [...at0.values()].find((q) => Math.abs(q.u - u) < 0.17); if (near) near.post ||= post; else at0.set(key(u), { u, post }); };
    add(0.1, true); add(w.length - 0.1, true);
    for (const o of holes) { add(o.u - o.wide / 2 - 0.08, true); add(o.u + o.wide / 2 + 0.08, true); }
    for (const q of l.partitions) if (q.storey === w.storey) for (const e of [q.a, q.b]) { const u = (e[0] - w.a[0]) * (w.b[0] - w.a[0]) / w.length + (e[1] - w.a[1]) * (w.b[1] - w.a[1]) / w.length, d = Math.hypot(...(([x, , z]) => [x - e[0], z - e[1]])(onWall(w, u, 0))); if (d < 0.3 && u > 0.3 && u < w.length - 0.3 && !holes.some((o) => Math.abs(o.u - u) < o.wide / 2 + 0.2)) add(u, true); }
    // Studs fill what is left, a stride apart at most.
    const fixed = [...at0.values()].map((q) => q.u).sort((a, b) => a - b);
    for (let i = 0; i + 1 < fixed.length; i++) { const gap = fixed[i + 1] - fixed[i], mid = (fixed[i] + fixed[i + 1]) / 2; if (holes.some((o) => Math.abs(o.u - mid) < o.wide / 2)) continue; const n = Math.ceil(gap / 0.86); for (let k = 1; k < n; k++) add(fixed[i] + (gap * k) / n, false); }
    const all = [...at0.values()].sort((a, b) => a.u - b.u), made = all.map(({ u, post }, i) => f.add({ id: `${w.id}.up${i}`, kind: post ? "post" : "stud", storey: w.storey, wall: w.id, from: line(w, u, bottom), to: line(w, u, head), wide: post ? 0.18 : 0.14, deep: 0.17, up: [w.out[0], 0, w.out[1]], load: 500, seats: [seat(sill, line(w, u, bottom))] }));
    plate.seats = made.map((m) => seat(m, m.to));
    for (const o of holes) {
      const left = made.filter((_, i) => all[i].u < o.u).at(-1)!, right = made.find((_, i) => all[i].u > o.u)!, ul = all[made.indexOf(left)].u, ur = all[made.indexOf(right)].u;
      const rail = (name: string, v: number, kind: Kind) => f.add({ id: `${o.id}.${name}`, kind, storey: w.storey, wall: w.id, from: line(w, ul, v), to: line(w, ur, v), wide: 0.16, deep: 0.15, seats: [seat(left, line(w, ul, v)), seat(right, line(w, ur, v))], load: 600 });
      const h = rail("head", o.high + 0.075, "header");
      if (head - o.high > 0.5) plate.seats.push(seat(f.add({ id: `${o.id}.cripple`, kind: "stud", storey: w.storey, wall: w.id, from: line(w, o.u, o.high + 0.15), to: line(w, o.u, head), wide: 0.13, deep: 0.16, up: [w.out[0], 0, w.out[1]], seats: [seat(h, line(w, o.u, o.high + 0.15))] }), line(w, o.u, head)));
      if (o.kind === "window") {
        const cill = rail("cill", o.low - 0.075, "rail");
        const under = f.add({ id: `${o.id}.under`, kind: "stud", storey: w.storey, wall: w.id, from: line(w, o.u, bottom), to: line(w, o.u, o.low - 0.15), wide: 0.13, deep: 0.16, up: [w.out[0], 0, w.out[1]], seats: [seat(sill, line(w, o.u, bottom))] });
        cill.seats.push(seat(under, under.to));
      }
    }
    // Rails and braces keep the frame square.
    let first = true;
    for (let i = 0; i + 1 < all.length; i++) {
      const a = all[i].u, b = all[i + 1].u, m = (a + b) / 2, opening = holes.some((o) => Math.abs(o.u - m) < o.wide / 2);
      if (opening || b - a < 0.3) continue;
      const corner = i === 0 || i === all.length - 2;
      if (corner && b - a > 0.5 || (i % 5 === 2 && w.storey && b - a > 0.6)) {
        const flip = i > all.length / 2, [u0, u1] = flip ? [b - 0.05, a + 0.05] : [a + 0.05, b - 0.05];
        f.add({ id: `${w.id}.brace${i}`, kind: "brace", storey: w.storey, wall: w.id, from: line(w, u1, bottom + 0.05), to: line(w, u0, head - 0.12), wide: 0.13, deep: 0.165, up: [w.out[0], 0, w.out[1]], seats: [seat(sill, line(w, u1, bottom))] });
        first = false;
      } else f.add({ id: `${w.id}.rail${i}`, kind: "rail", storey: w.storey, wall: w.id, from: line(w, a, (bottom + head) / 2), to: line(w, b, (bottom + head) / 2), wide: 0.165, deep: 0.13, seats: [seat(made[i], line(w, a, (bottom + head) / 2)), seat(made[i + 1], line(w, b, (bottom + head) / 2))] });
    }
    void first;
    if (w.roof) gable(w, plate, top);
  }
  /** Studs in a gable stand on the tie and end below the rafters. */
  function gable(w: Wall, plate: Member, eave: number) {
    const peak = w.top.reduce((m, c) => (c[1] > m[1] ? c : m));
    if (peak[1] - eave < 0.7) return;
    const hole = w.openings.find((o) => o.low > eave), us: number[] = [];
    if (hole) us.push(hole.u - hole.wide / 2 - 0.08, hole.u + hole.wide / 2 + 0.08);
    const from = hole ? 0 : peak[0];
    for (const side of [-1, 1]) for (let u = hole ? (side < 0 ? us[0] : us[1]) + side * 0.72 : from + (side > 0 ? 0 : -0.78); u > 0.4 && u < w.length - 0.4; u += side * 0.78) us.push(u);
    us.sort((a, b) => a - b).forEach((u, i) => {
      const high = topAt(w, u) - 0.16;
      if (high - eave > 0.35) f.add({ id: `${w.id}.gable${i}`, kind: "stud", storey: w.storey, wall: w.id, from: line(w, u, eave), to: line(w, u, high), wide: 0.14, deep: 0.17, up: [w.out[0], 0, w.out[1]], seats: [seat(plate, line(w, u, eave))], load: 500 });
    });
    if (hole) for (const [n, v] of [["head", hole.high + 0.07], ["cill", hole.low - 0.07]] as const) { const a = [...f.members.values()].filter((m) => m.id.startsWith(`${w.id}.gable`)), q = (u: number) => a.find((m) => Math.abs(axisU(w, m.from) - u) < 0.02); const s0 = q(us.find((u) => Math.abs(u - (hole.u - hole.wide / 2 - 0.08)) < 0.02)!), s1 = q(us.find((u) => Math.abs(u - (hole.u + hole.wide / 2 + 0.08)) < 0.02)!); if (s0 && s1) f.add({ id: `${hole.id}.${n}`, kind: n === "head" ? "header" : "rail", storey: w.storey, wall: w.id, from: line(w, hole.u - hole.wide / 2 - 0.08, v), to: line(w, hole.u + hole.wide / 2 + 0.08, v), wide: 0.15, deep: 0.14, seats: [seat(s0, line(w, hole.u - hole.wide / 2 - 0.08, v)), seat(s1, line(w, hole.u + hole.wide / 2 + 0.08, v))] }); }
  }
  function axisU(w: Wall, p: V3) { return ((p[0] - w.a[0]) * (w.b[0] - w.a[0]) + (p[2] - w.a[1]) * (w.b[1] - w.a[1])) / w.length; }

  /** Walls of stone, brick or logs: piers between the openings, with a lintel over each. */
  function masonry(w: Wall, foot: Member | undefined, top: number) {
    const holes = w.openings.filter((o) => o.low < top - 0.2).sort((a, b) => a.u - b.u), head = top - PLATE.deep, log = style.build === "log", stone = !log, piers: Member[] = [];
    let u = 0;
    const pier = (from: number, to: number) => {
      const m = f.add({ id: `${w.id}.pier${piers.length}`, kind: "pier", storey: w.storey, wall: w.id, from: line(w, (from + to) / 2, w.y0), to: line(w, (from + to) / 2, head), wide: Math.max(0.05, to - from), deep: t, stone, up: [w.out[0], 0, w.out[1]] });
      if (foot) m.seats = [seat(foot, line(w, (from + to) / 2, w.y0 - (0.0)))];
      else { const below = onPlate(...flat(line(w, (from + to) / 2, 0)), w.y0 - joistSize[1], 0.4); if (below) { const k = Math.max(1, Math.round((to - from) / 0.5)); m.seats = Array.from({ length: k }, (_, i) => seat(below, line(w, from + ((to - from) * (i + 0.5)) / k, w.y0 - 0.1))); } else bridge(m, w, w.y0); }
      piers.push(m);
      return m;
    };
    const spans: { o: Opening; left: Member }[] = [];
    for (const o of holes) { spans.push({ o, left: pier(u, o.u - o.wide / 2) }); u = o.u + o.wide / 2; }
    pier(u, w.length);
    const plate = f.add({ id: `${w.id}.plate`, kind: "plate", storey: w.storey, wall: w.id, from: line(w, 0, top - 0.1), to: line(w, w.length, top - 0.1), wide: 0.2, deep: 0.2 });
    plates.push(plate);
    // A pier takes the plate at both of its ends.
    for (const [i, m] of piers.entries()) { const half = Math.max(0, m.wide / 2 - 0.1), c = axisU(w, m.from), k = Math.ceil(half / 0.35); for (const d of half > 0.1 ? Array.from({ length: k + 1 }, (_, j) => -half + (2 * half * j) / k) : [0]) plate.seats.push({ on: m.id, at: line(w, c + d, head) }); void i; }
    spans.forEach(({ o, left }, i) => {
      const right = piers[i + 1], e = 0.12, a = o.u - o.wide / 2 - e, b = o.u + o.wide / 2 + e, y = o.high + 0.12;
      const m = f.add({ id: `${o.id}.lintel`, kind: "lintel", storey: w.storey, wall: w.id, from: line(w, a, y), to: line(w, b, y), wide: t, deep: 0.24, stone, load: Math.max(0, head - o.high - 0.24) * t * (stone ? STONE : LOG), seats: [seat(left, line(w, a, y)), seat(right, line(w, b, y))] });
      void m;
    });
    if (w.roof && w.top.some((c) => c[1] > top + 0.6)) { const peak = w.top.reduce((m, c) => (c[1] > m[1] ? c : m)); f.add({ id: `${w.id}.gable`, kind: "pier", storey: w.storey, wall: w.id, from: line(w, peak[0], top), to: line(w, peak[0], peak[1] - 0.15), wide: w.length / 2, deep: t, stone, up: [w.out[0], 0, w.out[1]], seats: piers.map((m) => ({ on: m.id, at: vec.add(m.to, [0, 0, 0]), bed: 0.2 })) }); }
  }

  /** Joists over a storey, with a summer beam below their middle, and the tie beams under the roof. */
  function floor(s: number) {
    for (const r of p.ranges) {
      const mine = l.rooms.filter((q) => q.range === r.id && q.storey === s);
      if (!mine.length || r.kind === "lean") continue;
      const x = Math.abs(r.along[0]) > 0.5, nave = l.use === "church" || l.use === "barn", loft = r.walls.length === s + 1, y = loft ? r.eave - 0.1 + joistSize[1] : (s + 1) * p.storey, lo = Math.min(...mine.map((q) => (x ? q.x0 : q.z0))), hi = Math.max(...mine.map((q) => (x ? q.x1 : q.z1))), c0 = Math.min(...mine.map((q) => (x ? q.z0 : q.x0))) - t + inset, c1 = Math.max(...mine.map((q) => (x ? q.z1 : q.x1))) + t - inset;
      const v3 = (a: number, h: number, c: number): V3 => (x ? [a, h, c] : [c, h, a]), ground = l.rooms.filter((q) => q.range === r.id && !q.storey), mid = (Math.min(...ground.map((q) => (x ? q.z0 : q.x0))) + Math.max(...ground.map((q) => (x ? q.z1 : q.x1)))) / 2, span = c1 - c0, under = y - joistSize[1];
      const summers: Member[] = [];
      if (r.span - 2 * t > 3.2 && !nave) {
        // The summer runs through the middle, over the partitions, and is held by a post in each of them.
        const stops = [lo - inset, ...l.partitions.filter((q) => q.storey === s && q.range === r.id && (x ? q.a[0] === q.b[0] : q.a[1] === q.b[1]) && (x ? q.a[0] : q.a[1]) > lo && (x ? q.a[0] : q.a[1]) < hi).map((q) => (x ? q.a[0] : q.a[1])), hi + inset].sort((a, b) => a - b);
        for (let i = 0; i + 1 < stops.length; i++) {
          const a = v3(stops[i], under - 0.13, mid), b = v3(stops[i + 1], under - 0.13, mid), m = f.add({ id: `${s}.${r.id}.summer${i}`, kind: "summer", storey: s, from: a, to: b, wide: 0.24, deep: 0.26 });
          for (const [e, c] of [[stops[i], a], [stops[i + 1], b]] as const) {
            const id = `${s}.${r.id}.prop${Math.round(e * 100)}`;
            if (!f.members.has(id)) {
              const post = f.add({ id, kind: "post", storey: s, from: v3(e, s * p.storey, mid), to: v3(e, under - 0.26, mid), wide: 0.18, deep: 0.18 });
              // It stands over the post of the storey below, or on a stone.
              const below = [...f.members.values()].find((q) => q.kind === "summer" && q.storey === s - 1 && q.id.startsWith(`${s - 1}.${r.id}.`) && (x ? q.to[0] : q.to[2]) >= e - 0.05 && (x ? q.from[0] : q.from[2]) <= e + 0.05);
              if (below) post.seats = [{ on: below.id, at: v3(e, s * p.storey - 0.1, mid) }];
              else post.seats = [{ on: f.add({ id: `${id}.pad`, kind: "footing", storey: 0, from: v3(e - 0.2, -0.15, mid), to: v3(e + 0.2, -0.15, mid), wide: 0.4, deep: 0.3, stone: true }).id, at: v3(e, 0, mid) }];
            }
            m.seats.push({ on: id, at: [c[0], under - 0.26, c[2]] });
          }
          summers.push(m);
        }
      }
      const n = Math.max(1, Math.round((hi - lo + 2 * inset) / (nave ? 2.4 : JOISTS))), stair = l.stairs.find((q) => q.from.startsWith(`${s}.${r.id}.`)), flue = l.hearths.filter((h) => h.range === r.id);
      const next = r.walls[s + 1];
      for (let i = 0; i <= n; i++) {
        // Under a hipped roof the last ones lie a little further in, below the slope.
        const a = lo - inset + ((hi - lo + 2 * inset) * i) / n + (r.kind === "tower" && loft ? (i ? (i === n ? -0.1 : 0) : 0.1) : 0);
        // Joists reach out under a storey that stands forward.
        let e0 = c0, e1 = c1;
        if (next) { const o = next.map((c) => (x ? c[1] : c[0])), w0 = Math.min(...o) + 0.02, w1 = Math.max(...o) - 0.02; if (w0 < c0 - 0.2) e0 = w0; if (w1 > c1 + 0.2) e1 = w1; }
        const cutBy = (box: { x0: number; z0: number; x1: number; z1: number }) => (x ? a > box.x0 - 0.02 && a < box.x1 + 0.02 : a > box.z0 - 0.02 && a < box.z1 + 0.02), holes: Point[] = [];
        if (stair && cutBy(stair.well)) holes.push(x ? [stair.well.z0, stair.well.z1] : [stair.well.x0, stair.well.x1]);
        for (const h of flue) { const w = h.flue[1] / 2 + 0.04, d = h.flue[0] / 2 + 0.03, bx = Math.abs(h.way[0]) > 0.5 ? { x0: h.at[0] - d, x1: h.at[0] + d, z0: h.at[1] - w, z1: h.at[1] + w } : { x0: h.at[0] - w, x1: h.at[0] + w, z0: h.at[1] - d, z1: h.at[1] + d }; if (cutBy(bx)) holes.push(x ? [bx.z0, bx.z1] : [bx.x0, bx.x1]); }
        let pieces: Point[] = [[e0, e1]];
        for (const [h0, h1] of holes) pieces = pieces.flatMap(([q0, q1]) => [[q0, Math.min(q1, h0)], [Math.max(q0, h1), q1]] as Point[]).filter(([q0, q1]) => q1 - q0 > 0.35);
        pieces.forEach(([q0, q1], k) => {
          const m = f.add({ id: `${s}.${r.id}.joist${i}.${k}`, kind: loft && nave ? "tie" : "joist", storey: s, from: v3(a, y - joistSize[1] / 2, q0), to: v3(a, y - joistSize[1] / 2, q1), wide: nave ? 0.2 : joistSize[0], deep: joistSize[1], load: loft ? (nave ? 0 : 320) : loads.floor * ((hi - lo) / n) });
          const put = (c: number) => { const q = v3(a, under, c), on = plates.map((o) => { const near = closest(o, [q[0], o.from[1], q[2]]); return { o, d: Math.hypot(near[0] - q[0], near[2] - q[2]), h: Math.abs(o.from[1] + o.deep / 2 - under) }; }).filter((o) => o.h < 0.25).sort((g, h) => g.d - h.d)[0]; if (on && on.d < 0.16) m.seats.push({ on: on.o.id, at: q }); };
          if (q0 <= c0 + 0.01) put(c0);
          if (q1 >= c1 - 0.01) put(c1);
          if (q0 < mid && q1 > mid) { const o = summers.find((g) => a >= (x ? g.from[0] : g.from[2]) - 1e-6 && a <= (x ? g.to[0] : g.to[2]) + 1e-6); if (o) m.seats.push({ on: o.id, at: v3(a, under, mid) }); }
          // The first and the last lie on the plate of the gable all along.
          if (!i || i === n) for (let c = q0 + 0.1; c < q1; c += 0.55) { const g = v3(a, under, c), o = plates.map((z) => { const near = closest(z, [g[0], z.from[1], g[2]]); return { z, d: Math.hypot(near[0] - g[0], near[2] - g[2]), h: Math.abs(z.from[1] + z.deep / 2 - under) }; }).filter((z) => z.h < 0.25 && z.d < 0.15)[0]; if (o && !m.seats.some((z) => vec.length(vec.sub(z.at, g)) < 0.4)) m.seats.push({ on: o.z.id, at: g }); }
          // A joist cut off by the stair or the flue is held by a trimmer between its neighbours.
          if (m.seats.length < 2) for (const [c, open] of [[q0, q0 > c0 + 0.01], [q1, q1 < c1 - 0.01]] as const) if (open) trims.push({ m, a, c, s, r, i, x, y });
          if (!m.seats.length) f.members.delete(m.id);
        });
      }
    }
    for (const q of trims.splice(0)) {
      if (!f.members.has(q.m.id)) continue;
      const whole = (d: number) => { for (let i = q.i + d; i >= 0 && i < 200; i += d) { const o = f.members.get(`${q.s}.${q.r.id}.joist${i}.0`); if (!o) { if (!f.members.has(`${q.s}.${q.r.id}.joist${i}.1`)) return; continue; } const lo = q.x ? o.from[2] : o.from[0], hi = q.x ? o.to[2] : o.to[0]; if (lo < q.c - 0.02 && hi > q.c + 0.02 && o.seats.length > 1) return o; } return undefined; };
      const left = whole(-1), right = whole(1);
      if (!left || !right) continue;
      const v3 = (a: number, c: number): V3 => (q.x ? [a, q.y - joistSize[1] / 2, c] : [c, q.y - joistSize[1] / 2, a]), a0 = q.x ? left.from[0] : left.from[2], a1 = q.x ? right.from[0] : right.from[2], id = `${q.s}.${q.r.id}.trim${Math.round(q.c * 100)}.${Math.round(a0 * 100)}`;
      if (!f.members.has(id)) f.add({ id, kind: "joist", storey: q.s, from: v3(a0, q.c), to: v3(a1, q.c), wide: joistSize[0], deep: joistSize[1], seats: [{ on: left.id, at: v3(a0, q.c) }, { on: right.id, at: v3(a1, q.c) }] });
      q.m.seats.push({ on: id, at: v3(q.a, q.c) });
    }
  }

  function roof() {
    const spacing = 0.62, area = loads[style.cover];
    const beams = new Map<string, Member>();
    const main = (r: Range) => r.kind === "range" || r.kind === "tower" || r.kind === "lean";
    const drop = (e: Edge) => 0.1 * Math.hypot(1, e.plane.a, e.plane.b);
    /** A valley runs on up the slope of the host, to its ridge. */
    const high = (e: Edge): V3 => { const top = Math.max(...p.ranges.filter((r) => !!r.walls.length && r.kind === "range" && (r.id === e.range.id || r.id === e.range.host || p.ranges[r.host ?? -1]?.id === e.range.id)).map((r) => r.ridge)), rise = e.to[1] - e.from[1]; return e.kind === "valley" && rise > 0.2 && top > e.to[1] + 0.25 ? vec.mix(e.from, e.to, 1 + (top - e.to[1]) / rise) : e.to; };
    folds.map((e): Edge => (e.from[1] > e.to[1] ? { ...e, from: e.to, to: e.from } : e)).forEach((e, i) => { if (e.kind !== "eave" && e.kind !== "verge" && main(e.range)) beams.set(`fold${i}`, f.add({ id: `fold${i}`, kind: e.kind === "ridge" ? "ridge" : e.kind, storey: 9, from: vec.add(e.from, [0, -drop(e) - 0.08, 0]), to: vec.add(high(e), [0, -drop(e) - 0.08, 0]), wide: e.kind === "ridge" ? 0.1 : 0.16, deep: e.kind === "ridge" ? 0.2 : 0.28 })); });
    let n = 0;
    const lower: { m: Member; foot: V3; plate: boolean }[] = [];
    for (const { plane, range, shape } of list) {
      if (!main(range)) continue;
      const side: Point = [-plane.up[1], plane.up[0]], pos = (q: Point) => q[0] * side[0] + q[1] * side[1], rise = (q: Point) => q[0] * plane.up[0] + q[1] * plane.up[1], ring = rings(shape), all = ring.flat();
      const box = corners(range.top).map(pos), from = Math.max(Math.min(...all.map(pos)), Math.min(...box)), to = Math.min(Math.max(...all.map(pos)), Math.max(...box)), slope = Math.hypot(plane.a, plane.b), sink = 0.1 * Math.hypot(1, slope), count = Math.max(1, Math.round((to - from - 0.12) / spacing));
      for (let i = 0; i <= count; i++) {
        const s = from + 0.06 + ((to - from - 0.12) * i) / count, hits: number[] = [];
        for (const q of ring) q.forEach((a, j) => { const b = q[(j + 1) % q.length], sa = pos(a), sb = pos(b); if (sa > s !== sb > s) hits.push(rise(a) + ((rise(b) - rise(a)) * (s - sa)) / (sb - sa)); });
        hits.sort((a, b) => a - b);
        for (let k = 0; k + 1 < hits.length; k += 2) {
          const [t0, t1] = [hits[k] + 0.03, hits[k + 1] - 0.03], q = (tt: number): Point => [side[0] * s + plane.up[0] * tt, side[1] * s + plane.up[1] * tt], y = (tt: number) => at(plane, ...q(tt)) - sink;
          if (t1 - t0 < 0.25) continue;
          // The flue goes up between two rafters.
          if (l.hearths.some((h) => { const m = Math.max(...h.flue) / 2 + 0.08; return Math.abs(pos(h.at) - s) < m && rise(h.at) > t0 - m && rise(h.at) < t1 + m; })) continue;
          const [p0, p1] = [q(t0), q(t1)], m = f.add({ id: `rafter${n++}`, kind: "rafter", storey: 9, from: [p0[0], y(t0), p0[1]], to: [p1[0], y(t1), p1[1]], wide: 0.11, deep: 0.16, load: (area * spacing) });
          // Where does its foot lie: on a plate at the eaves, or on a hip or a valley?
          const wall = t0 + (plane.foot - at(plane, ...q(t0))) / slope, atWall = q(wall), plate = wall >= t0 - 0.05 && wall <= t1 ? onPlate(...atWall, plane.foot, 0.32) : undefined;
          if (plate) lower.push({ m, foot: [atWall[0], y(wall), atWall[1]], plate: true });
          else lower.push({ m, foot: wall >= t0 - 0.05 && wall <= t1 ? [atWall[0], y(wall), atWall[1]] : m.from, plate: false });
          if (plate) { const near = closest(plate, [atWall[0], plate.from[1], atWall[1]]), tt = rise([near[0], near[2]]); m.seats.push({ on: plate.id, at: [q(tt)[0], y(tt), q(tt)[1]], bed: timber ? 0 : inset * slope }); }
        }
      }
    }
    // Hips and valleys stand on the plates at their foot and carry the short rafters.
    for (const b of beams.values()) if (b.kind !== "ridge") {
      const plate = plates.map((o) => { let best = { d: 9, at: b.from }; for (let k = 0; k <= 60; k++) { const q = vec.mix(b.from, b.to, k / 60), near = closest(o, q), d = vec.length(vec.sub(near, q)); if (d < best.d) best = { d, at: q }; } return { o, ...best }; }).sort((x, y) => x.d - y.d)[0];
      if (plate && plate.d < 0.45) b.seats.push({ on: plate.o.id, at: plate.at, bed: 0.2 });
    }
    const feet = (b: Member, q: V3) => vec.length(vec.sub(closest(b, q), q));
    for (const { m, plate, foot: start } of lower) {
      const fold = (e: V3, kinds: Kind[]) => [...beams.values()].filter((b) => kinds.includes(b.kind)).map((b) => ({ b, d: feet(b, e) })).sort((x, y) => x.d - y.d).find((x) => x.d < 0.3)?.b;
      if (plate) continue;
      const foot = fold(m.from, ["valley", "hip"]) ?? undefined;
      if (foot) m.seats.push({ on: foot.id, at: m.from });
      else {
        // A half hip starts on a collar between the rafters beside it.
        const near = [...f.members.values()].filter((o) => o.kind === "pier" || o.kind === "stud").filter((o) => o.id.includes("gable")).map((o) => ({ o, d: vec.length(vec.sub(closest(o, start), start)) })).sort((x, y) => x.d - y.d)[0];
        if (near && near.d < 1.6) collar(near.o, start, m);
        else f.members.delete(m.id);
      }
    }
    // The ridge lies between the heads of the rafters. Hips and valleys lean on it.
    for (const b of beams.values()) if (b.kind === "ridge") {
      for (const { m } of lower) if (f.members.has(m.id) && feet(b, m.to) < 0.25 && !m.seats.some((s) => beams.has(s.on))) b.seats.push({ on: m.id, at: closest(b, m.to) });
    }
    for (const b of beams.values()) if (b.kind !== "ridge") {
      const ridge = [...beams.values()].filter((o) => o.kind === "ridge" && o.seats.length).map((o) => ({ o, d: feet(o, b.to) })).sort((x, y) => x.d - y.d)[0];
      if (ridge && ridge.d < 0.3) b.seats.push({ on: ridge.o.id, at: b.to, bed: 0.1 });
      else if (b.kind === "valley" && b.seats.length < 2) { const r = lower.filter(({ m }) => f.members.has(m.id) && m.seats.every((s) => !beams.has(s.on))).map(({ m }) => ({ m, d: vec.length(vec.sub(closest(m, b.to), b.to)) })).sort((x, y) => x.d - y.d)[0]; if (r && r.d < 0.5) b.seats.push({ on: r.m.id, at: b.to, bed: 0.3 }); }
    }
    for (const b of beams.values()) if (!b.seats.length) { f.members.delete(b.id); for (const m of f.members.values()) m.seats = m.seats.filter((s) => s.on !== b.id); }
    for (const { m } of lower) if (f.members.has(m.id) && !m.seats.length) f.members.delete(m.id);
    // Collars tie the pairs together in steep roofs.
    if (style.pitch > 0.8) {
      const r = p.ranges[0], pairs = lower.filter(({ m, plate }) => plate && f.members.has(m.id)).map(({ m }) => m).filter((m) => m.to[1] > r.ridge - 0.5 && m.from[1] < r.eave + 0.2);
      const used = new Set<string>();
      for (const a of pairs) { const o = pairs.find((q) => q !== a && !used.has(q.id) && Math.hypot(q.to[0] - a.to[0], q.to[2] - a.to[2]) < 0.2 && Math.hypot(q.from[0] - a.from[0], q.from[2] - a.from[2]) > 1); if (!o || used.has(a.id)) continue; used.add(a.id); used.add(o.id); const k = 0.58, pa = vec.mix(a.from, a.to, k), pb = vec.mix(o.from, o.to, k), h = Math.min(pa[1], pb[1]); if (l.hearths.some((q) => Math.hypot(q.at[0] - (pa[0] + pb[0]) / 2, q.at[1] - (pa[2] + pb[2]) / 2) < 1)) continue; f.add({ id: `collar.${a.id}`, kind: "collar", storey: 9, from: [pa[0], h, pa[2]], to: [pb[0], h, pb[2]], wide: 0.09, deep: 0.14, seats: [{ on: a.id, at: [pa[0], h, pa[2]] }, { on: o.id, at: [pb[0], h, pb[2]] }] }); }
    }
    function collar(o: Member, start: V3, m: Member) {
      const id = `${o.id.split(".").slice(0, 2).join(".")}.collar`;
      let c = f.members.get(id);
      if (!c) { const y = start[1] - 0.14, wall = l.walls.find((w) => w.id === o.wall)!, peak = wall.top.reduce((x, q) => (q[1] > x[1] ? q : x)), level = wall.top.filter((q) => Math.abs(q[1] - peak[1]) < 0.02), a = line(wall, level[0][0], y), b = line(wall, level.at(-1)![0], y); c = f.add({ id, kind: "tie", storey: 9, wall: o.wall, from: a, to: b, wide: 0.14, deep: 0.16 }); for (const g of [...f.members.values()]) if (g.wall === o.wall && g.id.includes(".gable") && (g.kind === "stud" || g.kind === "pier")) { const top = g.to; if (vec.length(vec.sub(closest(c, top), top)) < 0.24) c.seats.push({ on: g.id, at: closest(c, top) }); } }
      if (!c.seats.length) f.members.delete(id);
      if (c.seats.length) m.seats.push({ on: c.id, at: closest(m, start) });
      else f.members.delete(m.id);
    }
  }
}
const flat = (p: V3): [number, number] => [p[0], p[2]];

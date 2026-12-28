// What the kit writes to files. Each piece comes from the same functions that a scene calls, at three levels of detail,
// with walls to walk against and the numbers a game needs: doors, rooms, hearths, lamp hours and how things swing.
import { type BuildContext, type Collision, type MadePiece } from "@moritzbrantner/asset-kit-core";
import * as THREE from "three";
import { type Bridge, bridge, drawBridge, stands, strain } from "./bridge.ts";
import { drawVillage } from "./draw.ts";
import { drawFence, fence, type Fence, gateLeaf } from "./fence.ts";
import { frameOf } from "./frame.ts";
import { collision, house, type HouseOptions, layoutOf } from "./house.ts";
import { fire, lampPost, ROUND, swing } from "./life.ts";
import { Batch, type Finish, type V3 } from "./mesh.ts";
import { raise } from "./raise.ts";
import type { Point } from "./shape.ts";
import { dress, readFinishes, type Style, style, styles } from "./styles.ts";
import { arm, hangings, signBoard, type SignKind, signOf, type Thing, things, washing } from "./things.ts";
import { toWorld, village } from "./village.ts";

type Rest = Omit<MadePiece, "key" | "title" | "family" | "tags">;
type Solid = { vertices: number[][]; triangles: number[][] };
type Detail = 0 | 1 | 2;
const round = (n: number, k = 1000) => Math.round(n * k) / k, flat = (p: readonly number[]) => p.map((n) => round(n));
/** Colours take four bytes and not twelve. */
function pack<T extends THREE.Object3D>(o: T): T {
  o.traverse((q) => { const c = (q as THREE.Mesh).geometry?.attributes.color; if (!c || c.itemSize !== 3) return; const out = new Uint8Array(c.count * 4).fill(255); for (let i = 0; i < c.count; i++) for (let k = 0; k < 3; k++) out[i * 4 + k] = Math.min(255, Math.max(0, Math.round(c.getComponent(i, k) * 255))); (q as THREE.Mesh).geometry.setAttribute("color", new THREE.BufferAttribute(out, 4, true)); });
  return o;
}
const boxOf = (o: THREE.Object3D): Collision => { const b = new THREE.Box3().setFromObject(o); return { boxes: [{ min: flat(b.min.toArray()), max: flat(b.max.toArray()) }] }; };
const lifted = (o: THREE.Object3D, y: number) => { const g = new THREE.Group(); o.position.y = y; g.add(o); return g; };
const about = (axis: V3, name: string, times: number[], angles: number[], from = new THREE.Quaternion()) => new THREE.QuaternionKeyframeTrack(`${name}.quaternion`, times, angles.flatMap((a) => from.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(...axis), a)).toArray()));

// ---- Houses

export const homes = (s: Style): Record<string, { title: string; options: HouseOptions; tags: string[] }> => {
  const town = s.id === "hansa", w = (a: number, b: number) => (town ? b : a);
  return {
    cottage: { title: "cottage", tags: ["house", "enterable"], options: { shape: "I", width: w(9.5, 7), depth: w(6.2, 9), storeys: 1, dormers: town ? 0 : 2, use: "house", wear: 0.3, seed: 11 } },
    "cottage-old": { title: "cottage, run down", tags: ["house", "enterable", "old"], options: { shape: "I", width: w(9.5, 7), depth: w(6.2, 9), storeys: 1, dormers: town ? 0 : 2, use: "house", wear: 0.95, seed: 12 } },
    house: { title: "house with a wing", tags: ["house", "enterable"], options: { shape: "L", width: 11.5, depth: 9.5, storeys: 2, use: "house", wear: 0.25, seed: 13 } },
    inn: { title: "inn", tags: ["inn", "enterable"], options: { shape: town ? "I" : "T", width: w(13.5, 10), depth: w(10, 11.5), storeys: 2, use: "inn", wear: 0.35, seed: 14 } },
    church: { title: "church", tags: ["church", "enterable"], options: town ? { use: "church", width: 8, depth: 13, wear: 0.3, seed: 15 } : { use: "church", gable: true, width: 7.5, depth: 13, wear: 0.3, seed: 15 } },
  };
};
/** One house, standing on level ground at the origin, with its door as a node that a clip opens. */
export function home(s: Style, finish: Finish, options: HouseOptions): Rest {
  const make = (detail: Detail, shell: boolean) => { const h = house(s, finish, { ...options, detail, shell }); return { h, object: pack(lifted(h.object, s.plinth)) }; };
  const { h, object } = make(2, false), up = (p: readonly number[]) => flat([p[0], p[1] + s.plinth, p[2]]), l = h.layout, leaf = h.doors[0], solid = collision(l, -s.plinth);
  const clip = new THREE.AnimationClip("open", 1.4, [about([0, 1, 0], leaf.name, [0, 0.15, 0.5, 0.95, 1.4], [0, 0.04, 0.45, 0.93, 1].map((k) => k * leaf.swing))]);
  return {
    model: object, clips: [clip], keep: [leaf.name], levels: [{ model: make(1, true).object, distance: 22 }, { model: make(0, true).object, distance: 60 }],
    collision: { boxes: solid.boxes.map((b) => ({ id: b.id, min: up(b.min), max: up(b.max) })) },
    data: {
      style: s.id, options, floor: s.plinth, door: { node: leaf.name, hinge: up(leaf.at), opensBy: round(leaf.swing), front: up([l.door.at[0] + l.door.out[0], 0, l.door.at[2] + l.door.out[1]]), out: flat(l.door.out) },
      rooms: l.rooms.map((r) => ({ id: r.id, use: r.use, storey: r.storey, min: [round(r.x0), round(r.z0)], max: [round(r.x1), round(r.z1)], floor: round(s.plinth + r.storey * l.plan.storey) })),
      ways: l.links.map((k) => ({ kind: k.kind, from: k.from, to: k.to, at: up(k.at), wide: round(k.wide) })), stairs: l.stairs.map((q) => ({ foot: up(q.foot), way: flat(q.way), steps: q.risers, rise: round(q.rise), going: round(q.going), wide: round(q.wide) })),
      chimneys: h.flues.map((f, i) => ({ at: up(f.at), fire: Array.from({ length: 24 }, (_, hour) => round(fire(hour, (options.seed ?? 1) * 50 + i), 100)) })),
      windows: { about: "The attribute _LIT of the glass holds the hour at which each window is lit and the hour at which it goes dark. Equal hours mean dark.", hours: Object.fromEntries([...h.hours].filter(([, q]) => q.on < q.off).map(([id, q]) => [id, [round(q.on, 100), round(q.off, 100)]])) },
      frame: { members: h.frame.members.size },
    },
  };
}
function bones(s: Style, finish: Finish): Rest {
  const l = layoutOf(s, homes(s).cottage.options), r = raise(frameOf(l), s, finish);
  return { model: pack(lifted(r.object, s.plinth)), collision: "none", data: { members: r.members.length, tonnes: round(r.carried.weight / 9810, 10), about: "The attribute _START of each corner is the number of its member in building order. Draw only what is below a rising number to raise the frame." } };
}

// ---- Fences and bridges

const level: () => number = () => 0;
function run(s: Style, finish: Finish, line: Point[], gate: boolean, one = false): Rest {
  const long = line[1][0] - line[0][0], f = fence(line, level, s.fence, gate ? [{ at: long / 2, wide: 1.15 }] : []), shown: Fence = one ? { ...f, posts: f.posts.slice(0, 1) } : f, tint = s.fence === "picket" ? ([0.93, 0.92, 0.88] as const) : undefined;
  const make = (detail: Detail) => { const b = new Batch(`fence/${s.id}/${long}`, s, detail), o = new THREE.Group(); drawFence(b, shown, level, { wear: 0.3, tint }); o.add(b.build(finish)); for (const g of f.gates) { const q = new Batch("gate", s, detail); gateLeaf(q, g, s.fence, { tint }); const leaf = q.build(finish); leaf.name = "gate"; leaf.position.set(g.left.at[0], 0, g.left.at[1]); o.add(leaf); } return pack(o); };
  const half = s.fence === "dry-wall" ? 0.32 : 0.09, spans = f.bays.map((b) => ({ min: [round(b.a.at[0]), 0, -half], max: [round(b.b.at[0]), f.high, half] }));
  return {
    model: make(2), levels: [{ model: make(1), distance: 14 }], ...(gate ? { keep: ["gate"], clips: [new THREE.AnimationClip("open", 1.2, [about([0, 1, 0], "gate", [0, 0.2, 0.6, 1.2], [0, 0.1, 0.8, 1.45])])] } : {}),
    collision: { boxes: [...spans, ...f.gates.map((g) => ({ id: "gate", min: [round(g.left.at[0]), 0, -0.05], max: [round(g.right.at[0]), 1, 0.05] }))] }, data: { kind: s.fence, length: round(long), high: f.high, ...(one ? { next: "Put the next bay at the end of this one. Close the line with the piece that ends in post." } : {}) },
  };
}
function post(s: Style, finish: Finish): Rest {
  const f = fence([[0, 0], [2, 0]], level, s.fence), only = { ...f, posts: f.posts.slice(0, 1), bays: [] }, make = (detail: Detail) => { const b = new Batch(`post/${s.id}`, s, detail); drawFence(b, only, level, { wear: 0.3, tint: s.fence === "picket" ? [0.93, 0.92, 0.88] : undefined }); return pack(b.build(finish)); }, model = make(2);
  return { model, levels: [{ model: make(1), distance: 14 }], collision: boxOf(model), data: { kind: s.fence } };
}
function crossing(s: Style, finish: Finish, length: number, deep = 2.6): Rest {
  const bed = (x: number) => (Math.abs(x) < length / 2 ? -deep * Math.min(1, 1.6 * Math.cos((Math.PI * x) / length)) : 0), g: Bridge = bridge(s.bridge, [-length / 2, 0], [length / 2, 0], bed, { wide: 3.4, water: -deep + 0.9 });
  const make = (detail: Detail) => { const b = new Batch(`bridge/${s.id}/${length}`, s, detail); drawBridge(b, g); return pack(b.build(finish)); }, boxes: { id?: string; min: number[]; max: number[] }[] = [];
  for (let u = 0; u < length; u += 0.5) { const v = Math.min(length, u + 0.5), y = Math.min(g.deck(u), g.deck(v)), x = [round(u - length / 2), round(v - length / 2)]; boxes.push({ id: "road", min: [x[0], round(y - 0.4), -g.wide / 2], max: [x[1], round(Math.max(g.deck(u), g.deck(v))), g.wide / 2] }); for (const k of [-1, 1]) boxes.push({ id: "rail", min: [x[0], round(y), k > 0 ? g.wide / 2 - 0.32 : -g.wide / 2], max: [x[1], round(y + 1), k > 0 ? g.wide / 2 : -g.wide / 2 + 0.32] }); }
  return { model: make(2), levels: [{ model: make(1), distance: 26 }], collision: { boxes }, data: { kind: g.kind, length, wide: g.wide, waterBelowBanks: round(deep - 0.9), bedBelowBanks: deep, road: Array.from({ length: 9 }, (_, i) => round(g.deck((length * i) / 8))), ...(g.arches.length ? { arches: g.arches.length, roomForThrust: round(Math.min(...g.arches.map((a) => stands(g, a)))) } : { trestles: g.piers.length, strengthUsed: round(strain(g)) }) } };
}

// ---- What stands and hangs in the street

function thing(s: Style, finish: Finish, name: Thing): Rest {
  const make = (detail: Detail) => { const b = new Batch(`thing/${name}`, s, detail); things[name](b, [0, 0, 0], 0); return pack(b.build(finish)); }, model = make(2);
  return { model, levels: [{ model: make(1), distance: 14 }], collision: name === "bush" ? "none" : boxOf(model) };
}
function lamp(s: Style, finish: Finish): Rest {
  let at: V3 = [0, 0, 0];
  const make = (detail: Detail) => { const b = new Batch("lamp", s, detail); at = lampPost(b, [0, 0, 0], 0).at; return pack(b.build(finish)); }, model = make(2);
  return { model, levels: [{ model: make(1), distance: 16 }], collision: { boxes: [{ min: [-0.08, 0, -0.08], max: [0.08, 3, 0.08] }] }, data: { light: { at: flat(at), colour: s.lamp, reach: 14 }, hours: { on: [16.7, 17.5], off: [23.2, 23.8], about: "Light each lamp at an hour of its own within these bounds." } } };
}
function sign(s: Style, finish: Finish, kind: SignKind): Rest {
  const fixed = new Batch(`arm/${kind}`, s), hook = arm(fixed, [0, 0, 0], 0), hung = new Batch(`sign/${kind}`, s), model = new THREE.Group(), pivot = new THREE.Group(), own = signOf(kind), n = ROUND * 8;
  signBoard(hung, kind, s.paints[kind === "inn" ? 2 : kind === "shop" ? 1 : 0]);
  pivot.name = "board"; pivot.position.set(...hook); pivot.add(hung.build(finish)); model.add(fixed.build(finish), pivot);
  const times = Array.from({ length: n + 1 }, (_, i) => (i * ROUND) / n);
  return { model: pack(model), keep: ["board"], clips: [new THREE.AnimationClip("swing", ROUND, [about([1, 0, 0], "board", times, times.map((t) => swing(own, t, 3)))])], collision: "none", data: { hook: flat(hook), pendulum: own, about: "The origin is on the wall. The clip is the steady swing in a wind of 3 metres per second and runs on without a jump." } };
}
function line(s: Style, finish: Finish, seed: number): Rest {
  const b = new Batch(`line/${seed}`, s), l = washing(b, [0, 0, 0], 0, seed, 4.4), c = hangings([l], finish("linen")), model = new THREE.Group();
  c.sample(3.2, 3); model.add(b.build(finish), c.object);
  return { model: pack(model), collision: { boxes: [-2.2, 2.2].map((x) => ({ min: [x - 0.06, 0, -0.06], max: [x + 0.06, 2.1, 0.06] })) }, data: { from: flat(l.from), to: flat(l.to), cloths: l.cloths.map((q) => ({ cut: q.cut, at: round(q.at), width: round(q.width), height: round(q.height), seed: round(q.seed) })), about: "The cloths hang as they do at one moment. Call cloth() from the source to move them." } };
}

// ---- A whole village

function whole(s: Style, finish: Finish, seed: number): Rest {
  const v = village(s, { seed }), d = drawVillage(v, finish, { near: [[9e3, 9e3]] }), solid: Solid = { vertices: [], triangles: [] };
  const block = (ring: Point[], y0: number, y1: number) => { const n = solid.vertices.length, k = ring.length; for (const y of [y0, y1]) for (const p of ring) solid.vertices.push(flat([p[0], y, p[1]])); ring.forEach((_, i) => { const j = (i + 1) % k; solid.triangles.push([n + i, n + j, n + k + j], [n + i, n + k + j, n + k + i]); }); for (let i = 1; i + 1 < k; i++) solid.triangles.push([n + k, n + k + i, n + k + i + 1]); };
  for (const l of v.lots) for (const q of l.layout.plan.ranges) if (q.walls[0]) block(q.walls[0].map((p) => toWorld(l.at, l.turn, p)), l.floor - s.plinth - 0.6, l.floor + q.eave);
  for (const f of v.fences) for (const b of f.bays) { const dx = b.b.at[0] - b.a.at[0], dz = b.b.at[1] - b.a.at[1], w = 0.1 / (Math.hypot(dx, dz) || 1), n: Point = [-dz * w, dx * w]; block([[b.a.at[0] + n[0], b.a.at[1] + n[1]], [b.b.at[0] + n[0], b.b.at[1] + n[1]], [b.b.at[0] - n[0], b.b.at[1] - n[1]], [b.a.at[0] - n[0], b.a.at[1] - n[1]]], Math.min(b.a.foot, b.b.foot), Math.max(b.a.top, b.b.top)); }
  const step = 4, size = 52, at = (p: Point) => [round(p[0], 100), round(v.ground(...p), 100), round(p[1], 100)];
  return {
    model: pack(d.object), collision: { mesh: solid },
    data: {
      style: s.id, seed, about: "Houses at their farthest level of detail. Put enterable houses in their place near the player: build them with the options of each lot. The ground is in rows along +X.",
      ground: { step, x0: -size * step / 2, z0: -size * step / 2, columns: size + 1, heights: Array.from({ length: (size + 1) ** 2 }, (_, i) => round(v.ground(-size * step / 2 + (i % (size + 1)) * step, -size * step / 2 + Math.floor(i / (size + 1)) * step), 100)) },
      lots: v.lots.map((l) => ({ id: l.id, use: l.use, at: at(l.at), floor: round(l.floor), turn: round(l.turn), options: l.options, door: at(l.door), plot: l.plot?.map(at) })),
      ways: v.ways.map((w) => ({ id: w.id, kind: w.kind, wide: round(w.half * 2), line: w.line.filter((_, i) => i % 4 === 0 || i === w.line.length - 1).map(at) })), square: v.square.map(at),
      bridges: v.bridges.map((g) => ({ kind: g.kind, from: at(g.a), to: at(g.b), wide: g.wide })), river: v.river && { level: v.river.level, half: v.river.half, line: v.river.line.filter((p) => Math.abs(p[1]) < 130).map((p) => flat(p)) },
      lamps: d.lights.map((q) => ({ at: flat(q.at), on: round(q.on, 100), off: round(q.off, 100) })), chimneys: d.flues.map((f) => ({ lot: f.lot, at: flat(f.at) })), props: v.props.map((p) => ({ kind: p.kind, at: at(p.at), turn: round(p.turn), lot: p.lot })),
    },
  };
}

/** Every piece the kit writes to a file. */
export async function* pieces(context: BuildContext, only?: RegExp): AsyncIterable<MadePiece> {
  const finishes = new Map<string, Finish>(), list: { key: string; title: string; family: string; tags?: string[]; make(): Rest }[] = [], last: typeof list = [];
  for (const s of styles) {
    const key = `finishes-${s.id}`, { scene } = await context.load("parts", key), about = context.describe("parts", key);
    finishes.set(s.id, dress(readFinishes(scene), s));
    last.push({ key, title: `${s.title} finishes`, family: "Finishes", tags: [s.id], make: () => ({ model: scene, separate: true, collision: "none", license: "CC0-1.0", credit: "Photographs by ambientCG and Poly Haven", data: about?.data as Record<string, unknown> }) });
  }
  const of = (id: string) => [style(id), finishes.get(id)!] as const;
  for (const s of styles) {
    const [, finish] = of(s.id);
    for (const [name, h] of Object.entries(homes(s))) list.push({ key: `${s.id}.${name}`, title: `${s.title} ${h.title}`, family: `${s.title} houses`, tags: [s.id, ...h.tags], make: () => home(s, finish, h.options) });
    list.push({ key: `${s.id}.frame`, title: `${s.title} frame`, family: "Bare frames", tags: [s.id, "frame"], make: () => bones(s, finish) });
    const name = { wattle: "Wattle fence", rail: "Rail fence", picket: "Picket fence", "dry-wall": "Dry stone wall" }[s.fence], bay = s.fence === "dry-wall" ? 3 : 2;
    list.push({ key: `fence.${s.fence}.bay`, title: `${name}, one bay`, family: "Fences", make: () => run(s, finish, [[0, 0], [bay, 0]], false, true) }, { key: `fence.${s.fence}.front`, title: `${name} with a gate`, family: "Fences", tags: ["gate"], make: () => run(s, finish, [[-3.6, 0], [3.6, 0]], true) });
    if (s.fence !== "dry-wall") list.push({ key: `fence.${s.fence}.post`, title: `${name}, post`, family: "Fences", make: () => post(s, finish) });
    for (const long of [8, 15]) list.push({ key: `bridge.${s.id}.${long}m`, title: `${s.title} bridge, ${long} m`, family: "Bridges", tags: [s.bridge], make: () => crossing(s, finish, long) });
    list.push({ key: `${s.id}.village`, title: `${s.title} village`, family: "Whole villages", tags: [s.id, "layout"], make: () => whole(s, finish, 3) });
  }
  const props: [Thing, string, string][] = [["well", "Well", "dale"], ["stall", "Market stall", "weald"], ["bench", "Bench", "weald"], ["barrels", "Barrels", "weald"], ["butt", "Water butt", "weald"], ["crates", "Crates of fruit", "weald"], ["pots", "Flower pots", "hansa"], ["wood", "Stack of firewood", "weald"], ["coop", "Hen coop", "weald"], ["ladder", "Ladder", "weald"], ["cart", "Handcart", "weald"], ["trough", "Water trough", "weald"], ["chopping", "Chopping block with an axe", "weald"], ["haystack", "Haystack", "weald"], ["bed-cabbage", "Bed of cabbages", "weald"], ["bed-leek", "Bed of leeks", "weald"], ["bed-beans", "Bed of climbing beans", "weald"]];
  for (const [t, title, id] of props) list.push({ key: `street.${t}`, title, family: "Street and yard", make: () => thing(...of(id), t) });
  for (const [id, name] of [["weald", "oak"], ["hansa", "iron"]]) list.push({ key: `street.lamp-${name}`, title: `Lamp post, ${name}`, family: "Street and yard", tags: ["light"], make: () => lamp(...of(id)) });
  for (const kind of ["inn", "shop", "smithy"] as const) list.push({ key: `sign.${kind}`, title: `${kind === "inn" ? "Inn" : kind === "shop" ? "Baker's" : "Smith's"} sign`, family: "Street and yard", tags: ["wind"], make: () => sign(...of("weald"), kind) });
  for (const k of [1, 2]) list.push({ key: `street.washing-${k}`, title: `Washing line ${k}`, family: "Street and yard", tags: ["wind"], make: () => line(...of("weald"), k * 3) });
  for (const { make, ...p } of [...list, ...last]) if (!only || only.test(p.key)) yield { ...p, ...make() };
}

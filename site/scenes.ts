import type { Control, ShowScene, Stage, Values, View } from "@moritzbrantner/asset-kit-core/stage";
import * as THREE from "three";
import { bridge, drawBridge, stands, strain } from "../src/bridge.ts";
import { join } from "../src/draw.ts";
import { drawFence, fence, gateLeaf } from "../src/fence.ts";
import { frameOf } from "../src/frame.ts";
import { type House, house, type HouseOptions, layoutOf } from "../src/house.ts";
import { burning } from "../src/lamps.ts";
import { fire, lampPost, type Light, swing } from "../src/life.ts";
import { Batch, blend } from "../src/mesh.ts";
import { noise3, smooth } from "../src/noise.ts";
import type { Shapes } from "../src/plan.ts";
import { raise } from "../src/raise.ts";
import type { HouseUse } from "../src/rooms.ts";
import { inside, type Point, toPath, toRing } from "../src/shape.ts";
import { smoke } from "../src/smoke.ts";
import { type FenceKind, type Style, style, styles } from "../src/styles.ts";
import { arm, hangings, signBoard, signOf, things, washing } from "../src/things.ts";
import type { Ground } from "../src/walls.ts";
import { evening, lampLights, lightAt } from "./air.ts";
import { field, hills } from "./field.ts";
import { viewOf } from "./look.ts";
import { settlement } from "./settlement.ts";
import { shopOf, styleChoice } from "./shop.ts";
import { water } from "./water.ts";

const range = (key: string, label: string, min: number, max: number, step: number, value: number, more: Partial<Control> = {}): Control => ({ key, label, type: "range", min, max, step, value, ...more } as Control);
const choice = (key: string, label: string, options: string[] | Record<string, string>, value: string, more: Partial<Control> = {}): Control => ({ key, label, type: "choice", options: Array.isArray(options) ? options.map((q) => ({ value: q, label: q })) : Object.entries(options).map(([v, l]) => ({ value: v, label: l })), value, ...more } as Control);
const seed = (value: number): Control => ({ key: "seed", label: "Seed", type: "seed", value }), wear = (value: number) => range("wear", "Wear", 0, 1, 0.05, value), hour = (value: number) => range("hour", "Hour", 15, 25, 0.1, value, { live: true });
const n = (v: Values, k: string) => Number(v[k]);
/** `cam=x,y,z,x,y,z,fov` in the address overrides the view, for pictures. */
const seen = (view: View): View => { const q = new URLSearchParams(location.hash.split("?")[1]).get("cam")?.split(",").map(Number); return q ? { position: [q[0], q[1], q[2]], target: [q[3], q[4], q[5]], fov: q[6] ?? view.fov } : view; };
const put = (h: House, x: number, y: number, z: number, turn = 0) => { h.object.position.set(x, y, z); h.object.rotation.y = turn; return h.object; };

const village: ShowScene = {
  id: "village", title: "An evening in the village", mood: "dusk", ground: "none", haze: 0.0022, bloom: 0.12,
  text: "Every way, plot and house here comes from one seed. Move the hour and the lamplighter goes round, hearths are lit and windows glow. Draw another seed, or choose another way of building, and a different village settles on its land.",
  controls: [styleChoice(), hour(18.4), range("wind", "Wind", 0.5, 7, 0.5, 3, { live: true, unit: "m/s" }), wear(0.35), range("houses", "Houses", 8, 26, 1, 20), range("relief", "Hills", 0, 2, 0.25, 1), seed(11)],
  async build(stage, v) {
    const s = style(String(v.style)), shop = await shopOf(stage, s.id);
    let view!: View;
    const town = await settlement(stage, s, shop, { seed: n(v, "seed"), houses: n(v, "houses"), wear: n(v, "wear"), relief: n(v, "relief"), view: (p) => (view = seen(viewOf(p))) }), set = (q: Values) => town.set(n(q, "hour"), n(q, "wind"));
    set(v);
    return { object: town.object, set, sample: town.sample, camera: view, facts: () => ({ Houses: town.plan.lots.length, Fences: town.plan.fences.length, Lamps: town.drawn.lights.length }) };
  },
};

/** One house on open land, with the grass kept away from its walls. */
async function onLand(stage: Stage, s: Style, h: House, from: Point, seedOf: number, cards = 42_000) {
  const rings = h.layout.plan.ranges.filter((q) => q.walls[0]).map((q) => q.walls[0]), base = hills(seedOf), door = h.layout.door, way: Point[] = [[door.at[0], door.at[2]], [door.at[0] + door.out[0] * 5, door.at[2] + door.out[1] * 5], [door.at[0] + door.out[0] * 5 + 9, door.at[2] + door.out[1] * 5 + 14], [door.at[0] + 30, door.at[2] + 60]];
  const d = (x: number, z: number) => Math.min(...rings.map((q) => (inside(q, x, z) ? 0 : toRing(q, x, z))));
  return field(stage, (x, z) => base(x, z) - s.plinth, { seed: seedOf, from, cards, keepOff: (x, z) => d(x, z) < 0.18, bare: (x, z) => Math.max(smooth(1.6, 0.3, d(x, z) + noise3(x * 0.8, 1, z * 0.8, 61) - 0.5) * 0.9, smooth(1.3, 0.6, toPath(way, x, z) + noise3(x * 0.6, 2, z * 0.6, 62) - 0.5)) });
}
const plot: ShowScene = {
  id: "plot", title: "A house from its plot", mood: "day", ground: "none", haze: 0.002,
  text: "Give the plot a shape and a size. The house plans its rooms, puts the chimney over the hearth, fits a stair, gives every room a window and closes its roof over any corner. Lift the roof and the upper floors to look inside.",
  controls: [styleChoice(), choice("shape", "Plan", ["I", "L", "T", "U", "H", "cross"], "L"), range("width", "Width", 9, 16, 0.5, 12, { unit: "m" }), range("depth", "Depth", 6, 12, 0.5, 9.5, { unit: "m" }), range("storeys", "Storeys", 1, 3, 1, 2),
    choice("use", "Use", ["house", "shop", "inn", "church"], "house"), range("lift", "Lift off", 0, 3, 1, 0), range("door", "Door", 0, 1.6, 0.1, 0, { live: true }), wear(0.3), hour(16), seed(3)],
  async build(stage, v) {
    const s = style(String(v.style)), shop = await shopOf(stage, s.id), church = v.use === "church", storeys = church ? 1 : n(v, "storeys");
    const o: HouseOptions = { shape: v.shape as Shapes, width: n(v, "width"), depth: n(v, "depth"), storeys, dormers: storeys > 1 || church ? 0 : 2, wear: n(v, "wear"), use: v.use as HouseUse, seed: n(v, "seed") };
    const h = house(s, shop.finish, o), view = seen(n(v, "lift") ? { position: [6.5, 11.5 + storeys * 1.4, 13.5], target: [0.2, 0.6 + Math.max(0, storeys - n(v, "lift")) * 1.6, -0.3], fov: 40 } : church ? { position: [15, 3.6, 24], target: [-0.6, 5.4, 0], fov: 42 } : { position: [10.5, 4.4, 16.5], target: [0.3, 2.6 + (storeys - 1) * 0.7, 0], fov: 40 }), object = new THREE.Group();
    object.add(h.object, await onLand(stage, s, h, [view.position[0], view.position[2]], 4, n(v, "lift") ? 0 : undefined));
    const set = (q: Values) => { shop.hour.value = n(q, "hour"); h.open(n(q, "door")); const parts = h.object.children.filter((c) => c.name === "roof" || c.name.startsWith("storey-")).reverse(); parts.forEach((c, i) => { c.visible = i >= n(q, "lift") || i === parts.length - 1; }); };
    set(v);
    return { object, set, camera: view, facts: () => ({ Rooms: h.layout.rooms.length, Windows: h.layout.walls.reduce((k, w) => k + w.openings.filter((q) => q.kind === "window").length, 0), Timbers: h.frame.members.size }) };
  },
};

const bones: ShowScene = {
  id: "frame", title: "What carries the roof", mood: "day", ground: "none", haze: 0.002, duration: 16, start: 9,
  text: "The frame goes up in the only order that works: nothing is placed before what it rests on. Switch to load to see how hard each member works, from green to red. Turf weighs more than four times as much as straw, so its rafters are thicker. Click a member to read what it carries.",
  controls: [styleChoice(), choice("shape", "Plan", ["I", "L", "T", "cross"], "L"), range("width", "Width", 9, 16, 0.5, 12, { unit: "m" }), range("storeys", "Storeys", 1, 3, 1, 2), choice("show", "Show", { finish: "Finish", load: "Load" }, "finish"), seed(3)],
  async build(stage, v) {
    const s = style(String(v.style)), shop = await shopOf(stage, s.id), l = layoutOf(s, { shape: v.shape as Shapes, width: n(v, "width"), depth: v.shape === "I" ? 7 : 10, storeys: n(v, "storeys"), seed: n(v, "seed") }), f = frameOf(l), up = raise(f, s, shop.finish, { load: v.show === "load" });
    const view = seen({ position: [11, 5.2, 16], target: [0, 3 + (n(v, "storeys") - 1) * 0.6, 0], fov: 40 }), object = new THREE.Group(), fake = { layout: l } as House;
    object.add(up.object, await onLand(stage, s, fake, [view.position[0], view.position[2]], 4, 30_000));
    let picked: ReturnType<typeof up.find>;
    return {
      object, camera: view, sample: (t) => up.raise((up.members.length + 9) * smooth(0, 1, Math.min(1, t / 12) * 0.5 + 0.0) * 2),
      pick: (hit) => { picked = hit.faceIndex === undefined || hit.faceIndex === null ? undefined : up.find(hit.object, hit.faceIndex); return !!picked; },
      facts: () => ({ Members: up.members.length, Weight: `${(up.carried.weight / 9810).toFixed(1)} t`, ...(picked ? { Picked: picked.kind, "It passes on": `${(up.carried.force.get(picked.id)! / 9.81).toFixed(0)} kg`, "Rests on": [...new Set(picked.seats.map((q) => f.get(q.on).kind))].join(", ") || "ground", "Bending used": `${Math.round(100 * (up.carried.use.get(picked.id) ?? 0))} %` } : {}) }),
    };
  },
};

const crossing: ShowScene = {
  id: "bridge", title: "A bridge for any water", mood: "day", ground: "none", haze: 0.002,
  text: "Widen the stream or raise one bank. A stone bridge takes as many arches as it needs, and a timber one takes more trestles. The facts say whether a line of thrust fits inside every arch while a loaded cart crosses.",
  controls: [styleChoice("dale"), choice("kind", "Bridge", { arch: "Stone arches", timber: "Timber trestles" }, "arch"), range("span", "Water", 4, 22, 0.5, 13, { unit: "m" }), range("deep", "Banks", 1.4, 4, 0.2, 2.6, { unit: "m" }), range("rise", "One bank higher", 0, 2, 0.1, 0.6, { unit: "m" }), range("wide", "Road", 2.4, 5, 0.2, 3.4, { unit: "m" }), seed(5)],
  async build(stage, v) {
    const s = style(String(v.style)), shop = await shopOf(stage, s.id), span = n(v, "span"), deep = n(v, "deep"), k = n(v, "seed"), base = hills(k), half = span / 2, bend = (z: number) => 5 * (noise3(z / 34, k, 1, 53) - noise3(0, k, 1, 53)) * smooth(3, 14, Math.abs(z)), level = -deep + Math.min(0.9, deep * 0.35);
    const ground: Ground = (x, z) => { const d = Math.abs(x - bend(z)), edge = half + 0.7 * (noise3(z * 0.35, x > 0 ? 3 : 8, k, 54) - 0.5) * smooth(2.5, 6, Math.abs(z)); return (base(x, z) + n(v, "rise") * smooth(-half, half + 1, x) + 0.3 * (noise3(x * 0.3, 1, z * 0.3, 55) - 0.5)) * smooth(edge - 1, edge + 5, d) + n(v, "rise") * smooth(-half, half, x) * smooth(edge + 5, edge, d) - deep * smooth(edge + 0.2, edge - Math.min(2.2, half * 0.8), d); };
    const reach = half + 1.1, a: Point = [-reach, 0], b: Point = [reach, 0], g = bridge(v.kind as "arch", a, b, ground, { wide: n(v, "wide"), water: level }), batch = new Batch(`bridge/${k}`, s), object = new THREE.Group(), view = seen({ position: [-half * 0.75 - 3.2, 2.1, half * 0.8 + 9.5], target: [half * 0.12, -0.2, 0], fov: 42 });
    drawBridge(batch, g);
    const road: Point[] = [[-70, 9], [-34, -4], [a[0] - 5, 0], a, b, [b[0] + 5, 0], [36, 5], [70, -6]], stream = water(Array.from({ length: 121 }, (_, i): [number, number] => { const z = -300 + i * 5; return [bend(z), z]; }), half + 1.2, level, {});
    object.add(batch.build(shop.finish), stream.object, await field(stage, ground, { seed: k, from: [view.position[0], view.position[2]], clear: 20, tall: 0.95, keepOff: (x, z) => Math.abs(x - bend(z)) < half - 0.2 || (Math.abs(z) < g.wide / 2 + 0.2 && Math.abs(x) < reach + 1.2), bare: (x, z) => Math.max(smooth(g.wide / 2 + 0.5, g.wide / 2 - 0.7, toPath(road, x, z) + noise3(x * 0.5, 4, z * 0.5, 63) - 0.5), smooth(half + 0.9, half - 0.4, Math.abs(x - bend(z)))) }));
    const free = g.arches.length ? Math.min(...g.arches.flatMap((q) => [0.25, 0.5, 0.75].map((c) => stands(g, q, c)))) : 0;
    return { object, camera: view, sample: stream.sample, facts: (): Record<string, string | number> => (g.kind === "arch" ? { Arches: g.arches.length, "Stones in each ring": g.arches[0].stones, "Thrust under a cart": free > 0 ? "stays inside every ring" : "leaves a ring", "Room to spare": `${Math.round(free * 100)} % of the ring` } : { Trestles: g.piers.length, Planks: g.planks, "Strength used under a cart": `${Math.round(strain(g) * 100)} %` }) };
  },
};

const boundary: ShowScene = {
  id: "fences", title: "Fences over uneven ground", mood: "day", ground: "none", haze: 0.002,
  text: "A fence follows its line over any ground. It always ends on a whole post, keeps its height above the slope and leaves gaps where people walk. Make the ground wilder or move the gate.",
  controls: [choice("kind", "Fence", { all: "All four", wattle: "Wattle", rail: "Rails", picket: "Pickets", "dry-wall": "Dry stone" }, "all"), range("bumps", "Uneven", 0, 2.5, 0.1, 1.2, { unit: "m" }), range("length", "Length", 5, 16, 0.1, 11.4, { unit: "m" }), range("gate", "Gate", 0.15, 0.85, 0.05, 0.4), range("open", "Open", 0, 1.5, 0.1, 0.6), wear(0.35), seed(2)],
  async build(stage, v) {
    const k = n(v, "seed"), base = hills(k), bumps = n(v, "bumps"), ground: Ground = (x, z) => base(x, z) + bumps * ((noise3(x / 6.5, k, z / 6.5, 56) - 0.5) * 2 + (noise3(x / 2.6, k, z / 2.6, 57) - 0.5) * 0.45) * smooth(46, 20, Math.hypot(x, z)), object = new THREE.Group(), long = n(v, "length"), view = seen({ position: [-6.5, 2.3 + bumps * 0.5, 12.5], target: [0.4, 0.45, -1.2], fov: 42 });
    const owner: [FenceKind, string][] = [["picket", "hansa"], ["wattle", "weald"], ["rail", "fjord"], ["dry-wall", "dale"]], rows = v.kind === "all" ? owner : owner.filter(([q]) => q === v.kind), lines: Point[][] = [], posts: number[] = [];
    for (const [i, [kind, id]] of rows.entries()) {
      const s = style(id), shop = await shopOf(stage, id), z = rows.length > 1 ? 5.4 - i * 4.4 : 1.5, line: Point[] = [[-long / 2, z], [long * 0.2, z + 0.6], [long / 2, z - 1.6]], b = new Batch(`fence/${i}/${k}`, s), look = { wear: n(v, "wear"), tint: kind === "picket" ? blend(s.paints[1], [1, 1, 1], 0.4) : undefined };
      const f = fence(line, ground, kind, [{ at: (long * 1.01) * n(v, "gate"), wide: 1.15 }]);
      drawFence(b, f, ground, look); object.add(b.build(shop.finish)); posts.push(f.posts.length); lines.push(line);
      for (const g of f.gates) { const q = new Batch(`gate/${i}`, s); gateLeaf(q, g, kind, look); const leaf = q.build(shop.finish); leaf.position.set(g.left.at[0], ground(...g.left.at), g.left.at[1]); leaf.rotation.y = n(v, "open"); object.add(leaf); }
    }
    object.add(await field(stage, ground, { seed: k, from: [view.position[0], view.position[2]], clear: 22, tall: 0.6, keepOff: (x, z) => lines.some((q) => toPath(q, x, z) < 0.12), bare: (x, z) => { const u = (0.5 - n(v, "gate")) * -long; return smooth(1.1, 0.4, Math.abs(x - u) + noise3(x * 0.6, 2, z * 0.6, 62) - 0.5) * 0.9; } }));
    return { object, camera: view, facts: () => ({ Posts: posts.reduce((q, w) => q + w, 0) }) };
  },
};

const yard: ShowScene = {
  id: "yard", title: "A windy yard", mood: "dusk", ground: "none", haze: 0.002, bloom: 0.14,
  text: "Turn up the wind. Each thread of the washing keeps its length and bends, the sign swings as a damped pendulum, and smoke leans over. Everything is a function of the second and the hour, so any moment can be drawn directly and nothing drifts out of step.",
  controls: [styleChoice("fjord"), range("wind", "Wind", 0.5, 8, 0.5, 4, { live: true, unit: "m/s" }), hour(18.6), wear(0.4), seed(4)],
  async build(stage, v) {
    const s = style(String(v.style)), shop = await shopOf(stage, s.id), k = n(v, "seed"), object = new THREE.Group(), town = s.id === "hansa", base = hills(k), ground: Ground = (x, z) => base(x, z), h = house(s, shop.finish, { shape: town ? "I" : "L", width: town ? 8 : 11, depth: town ? 9.5 : 9.5, storeys: 2, wear: n(v, "wear"), use: "inn", seed: k + 3, shell: true, detail: 2, ground: () => -s.plinth });
    put(h, -4, s.plinth, -7);
    h.object.updateMatrixWorld(true);
    const b = new Batch(`yard/${k}`, s), door = h.layout.door.at, wall = door[2] - 7, line = washing(b, [2.6, 0, 1.4], 0.25, k, 4.6), lights: Light[] = [lampPost(b, [-6.4, 0, 1.6], 0.3)], hook = arm(b, [door[0] - 4 + 1.1, s.plinth + (s.jetty ? s.storey + 0.75 : 2.35), wall + s.jetty], 0);
    things.bench(b, [door[0] - 4 - 2.3, 0, wall + 0.55], 0); things.barrels(b, [door[0] - 4 + 2.5, 0, wall + 0.55], 0); things.wood(b, [5.6, 0, -3.4], -0.9); things.butt(b, [1.9, 0, wall + 0.5], 0); things.crates(b, [-1.1, 0, wall + 0.6], 0.1); things.coop(b, [7.2, 0, 1.2], -0.6); things.pots(b, [door[0] - 4 + 1.0, 0, wall + 0.42], 0);
    const line2 = washing(b, [3.6, 0, 3.4], 0.32, k + 1, 4.2), clothes = hangings([line, line2], shop.finish("linen")), paint = new Batch("sign", s), sign = new THREE.Group();
    signBoard(paint, "inn", s.paints[2]); sign.add(paint.build(shop.finish)); sign.position.set(...hook);
    const rail: Point[] = [[9.6, 4.4], [9.4, -3], [8.2, -10], [-12, -13]], f = fence(rail, ground, s.fence);
    drawFence(b, f, ground, { wear: n(v, "wear") });
    const plumes = smoke(h.flues.map((q, i) => ({ at: new THREE.Vector3(...q.at).applyMatrix4(h.object.matrixWorld).toArray(), fire: 1, seed: i }))), lamps = lampLights(lights, [0, 0, 0], s.lamp), view = seen({ position: [5.6, 1.9, 9.6], target: [-0.6, 2.0, -2.2], fov: 46 }), ring = h.layout.plan.ranges.filter((q) => q.walls[0]).map((q) => q.walls[0].map(([x, z]): Point => [x - 4, z - 7]));
    object.add(join([b.build(shop.finish), h.object], "yard"), clothes.object, sign, plumes.object, lamps.object, evening(shop.hour), await field(stage, ground, { seed: k, from: [view.position[0], view.position[2]], clear: 21, tall: 0.55, keepOff: (x, z) => ring.some((q) => inside(q, x, z) || toRing(q, x, z) < 0.2), bare: (x, z) => Math.max(smooth(0.42, 0.62, noise3(x * 0.4, 7, z * 0.4, 64)) * smooth(9, 5, Math.hypot(x, z)), ...ring.map((q) => smooth(2.4, 0.4, toRing(q, x, z) + noise3(x * 0.7, 1, z * 0.7, 61) - 0.5))) }));
    let blow = 3;
    const set = (q: Values) => { const at = n(q, "hour"), l = lightAt(at); blow = n(q, "wind"); shop.hour.value = at; lamps.set((on, off) => burning(at, on, off), l.night); plumes.set([0.3 * blow, 0, 0.12 * blow], 0.1 + 0.85 * l.sky, (i) => Math.max(0.5, fire(at, i))); }, sample = (t: number) => { clothes.sample(t, blow); sign.rotation.x = swing(signOf("inn"), t, blow); plumes.sample(t); };
    set(v); sample(0);
    return { object, set, sample, camera: view, facts: () => ({ Cloths: line.cloths.length + line2.cloths.length }) };
  },
};

const ages: ShowScene = {
  id: "ages", title: "Four ways to build, new and old", mood: "day", ground: "none", haze: 0.002,
  text: "The same plot in four ways of building. What carries the roof, how corners are made and what sheds the rain differ, not only the colour. Move the wear to let plaster fall, thatch thin, ridges sag and walls lean.",
  controls: [choice("shape", "Plan", ["I", "L", "T"], "I"), range("storeys", "Storeys", 1, 2, 1, 1), range("wear", "Wear", 0, 1, 0.05, 0.3), { key: "spread", label: "From new to old", type: "toggle", value: false }, styleChoice("weald"), seed(6)],
  async build(stage, v) {
    const object = new THREE.Group(), k = n(v, "seed"), list = v.spread ? Array.from({ length: 4 }, () => style(String(v.style))) : styles, view = seen({ position: [-34, 5.4, 17], target: [-7.4, 1.4, -3.5], fov: 42 }), rings: Point[][] = [], base = hills(k);
    for (const [i, s] of list.entries()) {
      const shop = await shopOf(stage, s.id), town = s.id === "hansa" && v.shape === "I", h = house(s, shop.finish, { shape: v.shape as Shapes, width: town ? 7.5 : 9.5, depth: v.shape === "I" ? (town ? 8.5 : 6.4) : 9, storeys: n(v, "storeys"), dormers: n(v, "storeys") > 1 || town ? 0 : 1, wear: v.spread ? i / 3 : n(v, "wear"), seed: v.spread ? k : k + i, shell: true, detail: 2 }), at: Point = [(i - 1.5) * 12.4 + 1, Math.abs(i - 1.5) < 1 ? -5.5 : -2.5], turn = (1.5 - i) * 0.16;
      shop.hour.value = 14;
      object.add(join([put(h, at[0], s.plinth, at[1], turn)], s.id));
      for (const q of h.layout.plan.ranges) if (q.walls[0]) rings.push(q.walls[0].map(([x, z]): Point => [at[0] + x * Math.cos(turn) + z * Math.sin(turn), at[1] - x * Math.sin(turn) + z * Math.cos(turn)]));
    }
    const near = (x: number, z: number) => Math.min(...rings.map((q) => (inside(q, x, z) ? 0 : toRing(q, x, z)))), way: Point[] = [[-60, 13], [-26, 5.5], [-6, 2.4], [8, 2.6], [26, 5.5], [60, 12]];
    object.add(await field(stage, (x, z) => base(x, z), { seed: k, from: [view.position[0], view.position[2]], clear: 30, tall: 0.6, keepOff: (x, z) => near(x, z) < 0.18, bare: (x, z) => Math.max(smooth(1.6, 0.3, near(x, z) + noise3(x * 0.8, 1, z * 0.8, 61) - 0.5) * 0.9, smooth(2, 1, toPath(way, x, z) + noise3(x * 0.5, 4, z * 0.5, 63) - 0.5)) }));
    return { object, camera: view };
  },
};
export const scenes: ShowScene[] = [village, plot, bones, crossing, boundary, yard, ages];

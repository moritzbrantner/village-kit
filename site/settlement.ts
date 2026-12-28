// A planned village with everything around it: land, grass, woods, the river, gardens, smoke, lamps and washing.
import { random } from "@moritzbrantner/asset-kit-core";
import type { Stage, View } from "@moritzbrantner/asset-kit-core/stage";
import * as THREE from "three";
import { type Drawn, drawVillage } from "../src/draw.ts";
import { fire, swing } from "../src/life.ts";
import { burning } from "../src/lamps.ts";
import { Batch } from "../src/mesh.ts";
import { along, lengthOf } from "../src/land.ts";
import { noise3, smooth } from "../src/noise.ts";
import { inside, type Point, toPath, toRing } from "../src/shape.ts";
import { smoke } from "../src/smoke.ts";
import type { Style } from "../src/styles.ts";
import { hangings, signBoard, signOf } from "../src/things.ts";
import { free, toWay, village, type Village, type VillageOptions } from "../src/village.ts";
import { evening, lampLights, lightAt } from "./air.ts";
import type { Shop } from "./shop.ts";
import { type Cover, grass, terrain, type Tree, woods } from "./terrain.ts";
import { water } from "./water.ts";

const garden = "village-garden.kit.", trees = ["tree.apple", "tree.pear", "tree.plum"], tall = ["tree.oak", "tree.birch", "tree.oak-young", ...trees], hedge = ["bush.hawthorn-1", "bush.hawthorn-2", "bush.hazel-1", "bush.elder-1"];
type Put = { key: string; at: Point; turn: number; size: number };
/** The level of a piece to use at a distance, as its file says. */
export const levelAt = (stage: Stage, key: string, d: number) => { const { files } = stage.piece(key); return files.findLast((f, i) => (f.distance ?? (f.level === "impostor" ? Infinity : i * 32)) <= d)?.level ?? "lod0"; };
/** Many copies of one level of a piece in a few draw calls. */
export async function copies(stage: Stage, key: string, level: string, places: THREE.Matrix4[]) {
  const group = new THREE.Group(), { scene } = await stage.load(key, level);
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    const from = o as THREE.Mesh;
    if (!from.isMesh) return;
    const mesh = new THREE.InstancedMesh(from.geometry, from.material, places.length), m = new THREE.Matrix4();
    places.forEach((p, i) => mesh.setMatrixAt(i, m.multiplyMatrices(p, from.matrixWorld)));
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  });
  group.name = key;
  return group;
}

export type Settled = { object: THREE.Group; plan: Village; drawn: Drawn; sample(time: number): void; set(hour: number, wind: number): void };
export type SettleOptions = VillageOptions & { view(v: Village): View; blades?: number; cards?: number };
export async function settlement(stage: Stage, style: Style, shop: Shop, options: SettleOptions): Promise<Settled> {
  const v = village(style, options), seed = options.seed ?? 1, r = random(`${seed}/around`), object = new THREE.Group(), town = style.id === "hansa", { river, square } = v;
  const view = options.view(v), eye: Point = [view.position[0], view.position[2]], look: Point = [view.target[0], view.target[2]], ll = Math.hypot(look[0] - eye[0], look[1] - eye[1]) || 1, ahead: Point = [(look[0] - eye[0]) / ll, (look[1] - eye[1]) / ll], onto = (k: number): Point => [eye[0] + ahead[0] * k, eye[1] + ahead[1] * k];
  const drawn = drawVillage(v, shop.finish, { near: [onto(8), onto(26)], fine: 24, far: 62 });
  object.add(drawn.object);

  // ---- The ground. Feet and wheels wear the grass away, and stones lie where most people walk.
  const inYard = (x: number, z: number) => v.lots.some((l) => l.plot && Math.abs(x - l.at[0]) < 26 && Math.abs(z - l.at[1]) < 26 && inside(l.plot, x, z));
  const cover: Cover = (x, z, steep) => {
    const wide = noise3(x * 0.11, 3, z * 0.11, 21), fine = noise3(x * 0.7, 5, z * 0.7, 22), far = Math.hypot(x, z);
    let dirt = 0, cobbles = 0, forest = smooth(0.56, 0.75, noise3(x * 0.017, seed, z * 0.017, 31) * 0.72 + wide * 0.28) * smooth(84, 120, far), rock = smooth(0.85, 1.4, steep + (fine - 0.5) * 0.3);
    if (far < 110) {
      const edge = 0.9 * (wide - 0.5) + 0.7 * (fine - 0.5);
      for (const w of v.ways) {
        const d = toPath(w.line, x, z), paved = town ? 1 : smooth(34, 17, Math.hypot(x, z) + 14 * (wide - 0.5));
        if (d > w.half + 3) continue;
        const on = smooth(w.half + 0.5 + edge, w.half - 0.35 + edge, d);
        cobbles = Math.max(cobbles, w.kind === "street" ? on * paved : 0);
        // Grass grows between the ruts of a lane.
        dirt = Math.max(dirt, on * (w.kind === "lane" ? 1 - 0.5 * smooth(0.45, 0.1, d) * smooth(0.35, 0.6, fine) : 1), smooth(w.half + 1.5 + 2 * edge, w.half, d) * 0.62);
      }
      const s = toRing(square, x, z), inner = inside(square, x, z);
      cobbles = Math.max(cobbles, inner ? smooth(town ? -0.6 : 0.1, town ? 0.1 : 1.6, s + edge) : smooth(town ? 0.8 : 0.2, 0, s - edge * 0.5));
      if (!inner) dirt = Math.max(dirt, smooth(2.6 + 2 * edge, 0.4, s) * 0.9);
      for (const l of v.lots) {
        if (Math.abs(x - l.at[0]) > 22 || Math.abs(z - l.at[1]) > 22) continue;
        const d = toRing(l.foot, x, z), path = toPath(l.path, x, z);
        // Water from the eaves and feet along the wall keep the soil bare.
        dirt = Math.max(dirt, smooth(1.5 + 2.4 * wide * fine, 0.35, d) * 0.9, smooth(1.15 + edge * 0.6, 0.5, path), inside(l.foot, x, z) ? 1 : 0);
        if (town) cobbles = Math.max(cobbles, smooth(2.6 + edge, 1.6, d) * smooth(6, 4.5, toWay(v, x, z)));
      }
      dirt = Math.max(dirt, smooth(0.6, 0.72, wide * 0.5 + fine * 0.5) * 0.7 * smooth(62, 30, far), inYard(x, z) ? 0.5 * smooth(0.42, 0.62, fine * 0.55 + wide * 0.45) : 0);
    }
    if (river) { const d = river.distance(x, z); dirt = Math.max(dirt, smooth(river.half + 1.7 + 1.4 * (wide - 0.5), river.half + 0.2, d) * 0.95); rock = Math.max(rock, smooth(river.half + 0.6, river.half - 0.6, d + fine) * 0.5); }
    dirt *= 1 - cobbles; forest *= 1 - Math.min(1, dirt + cobbles);
    const left = 1 - rock;
    return [forest * left, dirt * left, rock, cobbles * left];
  };
  object.add(await terrain(v.ground, { cover, centre: [onto(16)[0] * 0.6, onto(16)[1] * 0.6], near: 66 }));
  const stream = river && water(river.line.filter(([, z]) => Math.abs(z) < 330), river.half + 2.6, river.level);
  if (stream) object.add(stream.object);

  // ---- What grows, and what stands in the yards.
  const puts: Put[] = [];
  const put = (key: string, at: Point, turn: number, size = 1) => puts.push({ key, at, turn, size });
  for (const p of drawn.rest) {
    if (p.kind === "tree") put(r.pick(trees), p.at, p.turn, r.range(0.85, 1.15));
    else if (p.kind === "beds") { const crops = ["beans", "cabbage", "herbs", "leek"], c = Math.cos(p.turn), s = Math.sin(p.turn); for (const k of [-0.75, 0.75]) { const at: Point = [p.at[0] + s * k, p.at[1] + c * k], crop = r.pick(crops); put(`${garden}${r() < 0.5 ? "bed.raised" : "bed.dug"}`, at, p.turn); put(`${garden}crop.${crop}`, at, p.turn); } }
    else { const key = ({ haystack: "yard.haystack", trough: "yard.trough", chopping: "yard.chopping-block", cart: "yard.handcart" } as Record<string, string>)[p.kind]; if (key) put(garden + key, p.at, p.turn, p.kind === "cart" ? 1.05 : 1); }
  }
  // Orchards and hedgerow trees outside the fences. None may stand between the viewer and the square.
  const blocks = (x: number, z: number, room: number) => { const dx = x - eye[0], dz = z - eye[1], t = dx * ahead[0] + dz * ahead[1], s = Math.abs(dx * ahead[1] - dz * ahead[0]); return t > -6 && t < 46 && s < room + Math.max(0, t) * 0.5; }, stand: Point[] = [];
  const wood = (x: number, z: number) => noise3(x * 0.017, seed, z * 0.017, 31) * 0.72 + noise3(x * 0.055, 2, z * 0.055, 32) * 0.28;
  for (let i = 0; i < 4000 && stand.length < 74; i++) {
    const a = r() * 7, d = 26 + 74 * Math.sqrt(r()), x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (blocks(x, z, 7) || toWay(v, x, z) < 2.4 || inYard(x, z) || !free(v, x, z, 1.9) || v.lots.some((l) => toRing(l.foot, x, z) < 4.4) || (river && river.distance(x, z) < river.half + 1.6) || noise3(x * 0.05, 1, z * 0.05, 41) < 0.42 || stand.some((p) => Math.hypot(p[0] - x, p[1] - z) < 4.6)) continue;
    stand.push([x, z]);
    const big = !inYard(x, z) && !v.lots.some((l) => toRing(l.foot, x, z) < 9);
    put(r.pick(big ? tall : trees), [x, z], r() * 7, r.range(0.85, 1.2));
  }
  // Hedges grow along the lanes outside the village, with gaps.
  for (const w of v.ways) for (const side of [1, -1]) for (let s = 30, long = Math.min(96, lengthOf(w.line)); s < long; s += 1.7 + 1.1 * r()) {
    const { at: [x, z] } = along(w.line, s, side * (w.half + 1.9 + 0.5 * r()));
    if (noise3(s * 0.06, side * 5, w.half + w.line[0][1], 43) < 0.5 || blocks(x, z, 3) || toWay(v, x, z) < 1.2 || !free(v, x, z, 1) || v.lots.some((l) => toRing(l.foot, x, z) < 3 || inside(l.foot, x, z)) || inYard(x, z) || (river && river.distance(x, z) < river.half + 2)) continue;
    put(r.pick(hedge), [x, z], r() * 7, r.range(0.8, 1.35));
  }
  const sets = new Map<string, THREE.Matrix4[]>(), up = new THREE.Vector3(0, 1, 0);
  for (const p of puts) { const d = Math.hypot(p.at[0] - eye[0], p.at[1] - eye[1]), level = levelAt(stage, p.key, d / (trees.includes(p.key) || tall.includes(p.key) ? 1.3 : 1.6)), k = `${p.key}|${level}`; sets.set(k, [...(sets.get(k) ?? []), new THREE.Matrix4().compose(new THREE.Vector3(p.at[0], v.ground(...p.at) - 0.03, p.at[1]), new THREE.Quaternion().setFromAxisAngle(up, p.turn), new THREE.Vector3().setScalar(p.size))]); }
  for (const group of await Promise.all([...sets].map(([k, places]) => copies(stage, ...(k.split("|") as [string, string]), places)))) object.add(group);
  const far: Tree[] = [];
  for (let i = 0; i < 40_000 && far.length < 3600; i++) {
    const a = r() * 7, d = 104 + 390 * Math.sqrt(r()), x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (r() > 0.012 + smooth(0.47, 0.57, wood(x, z)) * smooth(100, 130, d) || toWay(v, x, z) < 6 || (river && river.distance(x, z) < river.half + 4)) continue;
    const conifer = noise3(x * 0.02, 8, z * 0.02, 33) * 0.7 + r() * 0.3 < (style.id === "fjord" ? 0.62 : 0.3);
    far.push({ x, z, size: conifer ? r.range(12, 21) : r.range(9, 15), conifer });
  }
  object.add(woods(v.ground, far, seed));
  const rank = (x: number, z: number) => Math.max(0, ...v.lots.filter((l) => Math.abs(x - l.at[0]) < 24 && Math.abs(z - l.at[1]) < 24).map((l) => { const d = toRing(l.foot, x, z); return d < 1 ? smooth(1, 0.4, d) * smooth(0.45, 0.62, noise3(x * 0.4, 2, z * 0.4, 25)) * smooth(0.9, 1.6, toPath(l.path, x, z)) : 0; }));
  const wet = (x: number, z: number) => !!river && river.distance(x, z) < river.half + 0.6;
  object.add(grass(v.ground, cover, onto(8), { eye, ahead, count: options.blades ?? 7500, cards: options.cards ?? 60_000, reach: 13, far: 88, seed, keepOff: (x, z) => wet(x, z) || !free(v, x, z, 0.12), rank, tall: (x, z) => (inYard(x, z) ? 0.6 : 0.62 + 0.5 * smooth(0, 9, toWay(v, x, z))) }));

  // ---- What moves.
  const clothes = hangings(drawn.lines, shop.finish("linen"));
  object.add(clothes.object);
  const signs = drawn.signs.map((s) => {
    const b = new Batch(`sign/${s.seed}`, style), pivot = new THREE.Group();
    signBoard(b, s.kind, style.paints[s.seed % 3]);
    pivot.add(b.build(shop.finish)); pivot.position.set(...s.at); pivot.rotation.order = "YXZ"; pivot.rotation.y = s.turn;
    object.add(pivot);
    return { pivot, sign: signOf(s.kind), late: s.seed * 0.7 };
  });
  const plumes = smoke(drawn.flues.map((f, i) => ({ at: f.at, fire: 0, seed: i }))), hearths = drawn.flues.map((_, i) => seed * 50 + i);
  object.add(plumes.object);
  const lamps = lampLights(drawn.lights, [onto(14)[0], 0, onto(14)[1]], style.lamp);
  object.add(lamps.object, evening(shop.hour));
  let blow = 3;
  return {
    object, plan: v, drawn,
    set(hour, w) {
      shop.hour.value = hour; blow = w;
      const l = lightAt(hour), glow = 0.1 + 0.85 * l.sky;
      lamps.set((on, off) => burning(hour, on, off), l.night);
      plumes.set([0.3 * w, 0, 0.12 * w], glow, (i) => fire(hour, hearths[i]));
    },
    sample(time) {
      stream?.sample(time); plumes.sample(time);
      clothes.sample(time, blow);
      for (const s of signs) s.pivot.rotation.x = swing(s.sign, time - s.late, blow);
    },
  };
}

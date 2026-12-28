// A finished house: its frame, its skin, its roof and what is inside, in one object that a scene or a file can use.
import { random } from "@moritzbrantner/asset-kit-core";
import * as THREE from "three";
import { type Frame, frameOf } from "./frame.ts";
import { type Flue, rooms, stacks } from "./inside.ts";
import { Batch, blend, type Finish, type Tint, times, type V3, type Weather } from "./mesh.ts";
import { noise3, smooth } from "./noise.ts";
import { type HousePlan, patches, plan, type PlanOptions } from "./plan.ts";
import { edges, roofing } from "./roof.ts";
import { type HouseUse, type Layout, layout, onWall } from "./rooms.ts";
import { corners, type Point } from "./shape.ts";
import type { Style } from "./styles.ts";
import { type Dressing, type Ground, type Hours, leaf, type Leaf, outOfWall, skin } from "./walls.ts";

export type HouseOptions = PlanOptions & {
  use?: HouseUse; seed?: number;
  /** 0 is new and 1 is run down. */
  wear?: number;
  /** Height of the ground round the house, measured from its floor. */
  ground?: Ground;
  /** Without the rooms, for houses that nobody enters. */
  shell?: boolean;
  /** 2 is for near, 1 for across the street, 0 for the far side of the valley. */
  detail?: 0 | 1 | 2;
};
export type House = {
  object: THREE.Group; layout: Layout; frame: Frame; doors: Leaf[]; flues: Flue[]; hours: Map<string, Hours>;
  /** Turn the door: 0 is shut, 1 is open. */
  open(amount: number): void;
  triangles: number;
};
/** The plan and the rooms, with everything the style decides filled in. */
export function layoutOf(style: Style, o: HouseOptions = {}): Layout {
  const church = o.use === "church", shape = o.shape ?? "I";
  const p = plan({ storey: church ? 4.2 : style.storey, pitch: style.pitch, end: style.end, jetty: style.jetty, eaves: style.eaves, verge: style.verge, gable: style.gable && shape === "I" && !o.outline ? true : undefined, ...(church ? { tower: true } : {}), ...o });
  return layout(p, style, o.seed ?? 1, o.use);
}
/** When somebody sits by the light behind each window. Kitchens wake first and lofts stay dark. */
export function hoursOf(l: Layout, seed: number): Map<string, Hours> {
  const r = random(`${seed}/hours`), out = new Map<string, Hours>(), home = new Map<string, Hours>();
  for (const room of l.rooms) { const on = room.use === "nave" ? 17 : (l.use === "inn" ? 16.4 : 16.9) + 2.2 * r(), off = room.use === "nave" ? 19.5 : room.use === "chamber" ? 21.5 + 1.8 * r() : l.use === "inn" ? 23.8 : 20.6 + 2 * r(); home.set(room.id, r() < (room.use === "store" ? 0.7 : room.use === "chamber" ? 0.4 : 0.12) ? { on: 0, off: 0 } : { on, off }); }
  for (const w of l.walls) for (const o of w.openings) if (o.kind === "window") out.set(o.id, home.get(o.room) ?? { on: 0, off: 0 });
  return out;
}

export function house(style: Style, finish: Finish, o: HouseOptions = {}): House {
  const seed = o.seed ?? 1, wear = o.wear ?? 0.3, detail = o.detail ?? 2, shell = o.shell ?? detail < 2, l = layoutOf(style, o), p = l.plan, list = patches(p), folds = edges(p, list), frame = frameOf(l, list, folds), r = random(`${seed}/house`);
  const most = Math.max(...p.ranges.map((q) => q.walls.length)), storeys = Array.from({ length: shell ? 1 : most }, (_, i) => new Batch(`${seed}/${i}`, style, detail)), roof = shell ? storeys[0] : new Batch(`${seed}/roof`, style, detail);
  const pick = (t: Tint[]) => t[Math.floor(r() * t.length) % t.length], tint = blend(pick(style.tints), [0.86, 0.8, 0.7], wear * 0.6), paint = blend(times(pick(style.paints), 1), [0.42, 0.4, 0.37], wear * 0.45), ground: Ground = o.ground ?? (() => -style.plinth);
  const frames: Tint = blend(style.id === "fjord" ? [0.86, 0.82, 0.72] : [0.92, 0.9, 0.84], [0.5, 0.47, 0.42], wear * 0.6);
  const d: Dressing = { layout: l, frame, folds, ground, storey: (s) => storeys[Math.min(s, storeys.length - 1)], over: (s) => storeys[s + 1] ?? roof, roof, wear, seed, tint, paint, frames, hours: hoursOf(l, seed), shell };
  skin(d);
  const cover = 0.9 + 0.2 * r();
  roofing(roof, p, style.cover, { wear, seed, tint: [cover, cover, cover] });
  const flues = stacks(d);
  if (!shell) rooms(d);
  if (l.use === "church") vane(roof, p);
  const weather = weatherOf(p, d), object = new THREE.Group(), doors: Leaf[] = [], leaves: THREE.Object3D[] = [];
  let triangles = 0;
  object.name = `${style.id}-house`;
  for (const [i, b] of [...storeys, ...(shell ? [] : [roof])].entries()) { const g = b.build(finish, weather); g.name = shell ? "shell" : i < storeys.length ? `storey-${i}` : "roof"; triangles += b.triangles; object.add(g); }
  const wall = l.walls.find((w) => w.id === l.door.wall)!, open = wall.openings.find((q) => q.id === l.door.opening)!, b = new Batch(`${seed}/door`, style, detail), hung = leaf(b, d, wall, open), g = b.build(finish), at = weather.warp!(hung.at);
  g.name = hung.name; g.position.set(...at); object.add(g); doors.push({ ...hung, at }); leaves.push(g); triangles += b.triangles;
  return { object, layout: l, frame, doors, flues: flues.map((f) => ({ ...f, at: weather.warp!(f.at) })), hours: d.hours, triangles, open(amount) { for (const [i, q] of leaves.entries()) q.rotation.y = doors[i].swing * amount; } };
}

/** Age: dirt that splashes up from the ground, water below the sills, ridges that sag and walls that lean. */
function weatherOf(p: HousePlan, d: Dressing): Weather {
  const { wear, seed, ground } = d, main = p.ranges[0], top = main.ridge, a = noise3(seed * 0.37, 1, 2, 81) - 0.5, c = noise3(seed * 0.73, 3, 4, 82) - 0.5, k = wear * wear;
  const lean: Point = [a * 0.12 * k, c * 0.16 * k], sills = d.layout.walls.flatMap((w) => w.openings.filter((o) => o.kind === "window").map((o) => ({ at: onWall(w, o.u, o.low), half: o.wide / 2, out: outOfWall(w) })));
  return {
    warp([x, y, z]) {
      const h = Math.max(0, y) / top, dx = x - main.centre[0], dz = z - main.centre[1], s = (dx * main.along[0] + dz * main.along[1]) / (main.length / 2), wave = noise3(x * 0.45, y * 0.45 + seed, z * 0.45, 83) - 0.5, wave2 = noise3(x * 0.45 + 40, y * 0.45, z * 0.45 + seed, 84) - 0.5, soft = Math.min(1, Math.max(0, y) / 1.2);
      const sag = Math.max(0, 1 - s * s) * smooth(0.35, 1, h) * 0.22 * k;
      return [x + lean[0] * y + wave * 0.12 * k * soft, y - sag, z + lean[1] * y + wave2 * 0.12 * k * soft];
    },
    shade([x, y, z], n, role) {
      if (role === "glass" || role === "leaf") return 1;
      const tone = 0.93 + 0.12 * noise3(x * 0.8, y * 0.8, z * 0.8, 85), wall = role === "wall" || role === "worn" || role === "base" || role === "timber" || role === "block" || role === "stack", up = Math.abs(n[1]) < 0.4;
      if (role === "cover" || role === "aged") { const moss = smooth(0.52, 0.85, noise3(x * 0.7, y * 0.7 + 9, z * 0.7, 86) * 0.8 + 0.4 * noise3(x * 3, y * 3, z * 3, 87) + 0.12 * wear) * wear * (d.layout.style.cover === "turf" ? 0 : 0.75); return blend([tone, tone, tone], [0.42 * tone, 0.5 * tone, 0.24 * tone], moss); }
      if (!wall || !up) return tone;
      const h = y - ground(x + n[0] * 0.2, z + n[2] * 0.2), splash = smooth(1.1, 0, h + 0.5 * (noise3(x * 2, y * 2, z * 2, 88) - 0.5)) * (0.2 + 0.55 * wear), damp = smooth(0.35, 0, h) * 0.3;
      let k0 = blend([tone, tone, tone], [0.52 * tone, 0.45 * tone, 0.35 * tone], Math.min(0.85, splash + damp));
      if (role === "wall" || role === "worn") {
        // Rain carries dirt down from both ends of every sill.
        for (const s of sills) { const f = s.at[1] - y; if (f < 0 || f > 1.3 || n[0] * s.out[0] + n[2] * s.out[2] < 0.7) continue; const u = Math.abs((x - s.at[0]) * -s.out[2] + (z - s.at[2]) * s.out[0]), out = Math.abs((x - s.at[0]) * s.out[0] + (z - s.at[2]) * s.out[2]); if (out > 0.3 || u > s.half + 0.25) continue; k0 = times(k0, 1 - (0.08 + 0.32 * wear) * (1 - f / 1.3) * smooth(0.25, 0, Math.abs(u - s.half))); }
        // Less light reaches the wall below the eaves.
        const e = p.roof(x + n[0] * 0.05, z + n[2] * 0.05) - y;
        if (e > -0.2 && e < 0.8) k0 = times(k0, 1 - 0.3 * smooth(0.8, 0, e));
      }
      return k0;
    },
  };
}
/** An iron cock on the spire of a church. */
function vane(b: Batch, p: HousePlan) {
  const t = p.ranges.find((r) => r.kind === "tower");
  if (!t) return;
  const [x, z] = t.centre, y = t.ridge - 0.1, at = (u: number, v: number): V3 => [x + u, y + v, z];
  b.log("iron", at(0, 0), at(0, 1.5), 0.03, { sides: 6 });
  for (const e of [-1, 1]) { b.beam("iron", at(0, 0.7), at(e * 0.34, 0.7), 0.03, 0.03); b.beam("iron", at(e * 0.34, 0.64), at(e * 0.34, 0.76), 0.03, 0.03); }
  b.log("iron", at(0, 0.18), at(0, 0.34), 0.11, { sides: 8 });
  const cock: Point[] = [[-0.34, 1.62], [-0.3, 1.86], [-0.14, 1.66], [0.08, 1.62], [0.17, 1.84], [0.28, 1.76], [0.2, 1.6], [0.1, 1.46], [-0.12, 1.45]];
  for (const e of [-1, 1]) for (let i = 1; i + 1 < cock.length; i++) { const f = [cock[0], cock[i], cock[i + 1]].map(([u, v]): V3 => [x + u, y + v, z + e * 0.012]); b.face("iron", e < 0 ? f : f.reverse(), [[0, 0], [0.1, 0], [0.1, 0.1]]); }
}

/** Boxes that a game can walk against: the walls beside the doors, and the stairs and floors when there are rooms. */
export function collision(l: Layout, ground = -0.6): { boxes: { min: number[]; max: number[]; id: string }[] } {
  const t = l.style.wall, boxes: { min: number[]; max: number[]; id: string }[] = [];
  for (const w of l.walls) {
    const doors = w.openings.filter((o) => o.kind === "door").sort((a, b) => a.u - b.u), y0 = w.storey ? w.y0 : ground, y1 = Math.max(...w.top.map((c) => c[1])), put = (u0: number, u1: number, v0: number, v1: number, id: string) => { if (u1 - u0 < 0.02) return; const a = onWall(w, u0, v0, 0), b = onWall(w, u1, v1, -t); boxes.push({ id, min: a.map((n, i) => Math.min(n, b[i])), max: a.map((n, i) => Math.max(n, b[i])) }); };
    let u = 0;
    for (const o of doors) { put(u, o.u - o.wide / 2, y0, y1, w.id); put(o.u - o.wide / 2, o.u + o.wide / 2, o.high, y1, `${w.id}-head`); u = o.u + o.wide / 2; }
    put(u, w.length, y0, y1, w.id);
  }
  return { boxes };
}
export { corners };

// A small piece of land for the scenes that show one thing: grass, trodden earth, a few trees and hills behind.
import { random } from "@moritzbrantner/asset-kit-core";
import type { Stage } from "@moritzbrantner/asset-kit-core/stage";
import * as THREE from "three";
import { noise3, smooth } from "../src/noise.ts";
import type { Point } from "../src/shape.ts";
import type { Ground } from "../src/walls.ts";
import { copies, levelAt } from "./settlement.ts";
import { type Cover, grass, terrain, type Tree, woods } from "./terrain.ts";

export type FieldOptions = {
  /** 0 to 1: earth that feet have laid bare. */ bare?(x: number, z: number): number;
  /** Where nothing may grow. */ keepOff?(x: number, z: number): boolean;
  /** Metres round the middle that stay free of trees. */ clear?: number; seed?: number; from: Point; cards?: number; blades?: number; tall?: number; trees?: number;
};
/** A gentle slope behind any ground: level in the middle, hills on the horizon. */
export const hills = (seed: number): Ground => (x, z) => { const d = Math.hypot(x, z); return (noise3(x / 40, seed, z / 40, 51) - 0.5) * 5 * smooth(18, 70, d) + smooth(90, 420, d) * (18 + noise3(x / 130, seed, z / 130, 52) * 60); };
export async function field(stage: Stage, ground: Ground, o: FieldOptions) {
  const object = new THREE.Group(), seed = o.seed ?? 1, r = random(`field/${seed}`), clear = o.clear ?? 24;
  const cover: Cover = (x, z, steep) => {
    const wide = noise3(x * 0.11, 3, z * 0.11, 21), fine = noise3(x * 0.7, 5, z * 0.7, 22), rock = smooth(0.95, 1.5, steep + (fine - 0.5) * 0.3), dirt = Math.max(o.bare?.(x, z) ?? 0, smooth(0.6, 0.74, wide * 0.5 + fine * 0.5) * 0.6), forest = smooth(0.55, 0.7, wide * 0.4 + 0.6 * noise3(x * 0.017, seed, z * 0.017, 31)) * smooth(70, 120, Math.hypot(x, z)) * (1 - dirt);
    return [forest * (1 - rock), dirt * (1 - rock), rock, 0];
  };
  object.add(await terrain(ground, { cover, near: 40 }));
  object.add(grass(ground, cover, [o.from[0] - (o.from[0] / Math.hypot(...o.from)) * 6, o.from[1] - (o.from[1] / Math.hypot(...o.from)) * 6], { count: o.blades ?? 9000, cards: o.cards ?? 42_000, reach: 13, eye: o.from, ahead: [-o.from[0], -o.from[1]], far: 72, seed, keepOff: o.keepOff, tall: () => o.tall ?? 0.7 }));
  const sets = new Map<string, THREE.Matrix4[]>(), up = new THREE.Vector3(0, 1, 0), l = Math.hypot(...o.from) || 1, ahead: Point = [-o.from[0] / l, -o.from[1] / l], stand: Point[] = [];
  for (let i = 0; i < 900 && stand.length < (o.trees ?? 16); i++) {
    const a = r() * 7, d = clear + 46 * r(), x = Math.cos(a) * d, z = Math.sin(a) * d, s = Math.abs((x - o.from[0]) * ahead[1] - (z - o.from[1]) * ahead[0]), t = (x - o.from[0]) * ahead[0] + (z - o.from[1]) * ahead[1];
    if ((t > -4 && t < l + clear * 0.6 && s < 5 + t * 0.6) || o.keepOff?.(x, z) || (o.bare?.(x, z) ?? 0) > 0.3 || stand.some((p) => Math.hypot(p[0] - x, p[1] - z) < 6)) continue;
    stand.push([x, z]);
    const k = ((key) => `${key}|${levelAt(stage, key, Math.hypot(x - o.from[0], z - o.from[1]) / 1.4)}`)(r.pick(["tree.oak", "tree.birch", "tree.apple", "tree.pear", "tree.oak-young", "bush.hawthorn-1", "bush.elder-1"]));
    sets.set(k, [...(sets.get(k) ?? []), new THREE.Matrix4().compose(new THREE.Vector3(x, ground(x, z) - 0.04, z), new THREE.Quaternion().setFromAxisAngle(up, r() * 7), new THREE.Vector3().setScalar(r.range(0.85, 1.2)))]);
  }
  for (const g of await Promise.all([...sets].map(([k, places]) => copies(stage, ...(k.split("|") as [string, string]), places)))) object.add(g);
  const far: Tree[] = [];
  for (let i = 0; i < 12_000 && far.length < 1600; i++) { const a = r() * 7, d = 92 + 330 * Math.sqrt(r()), x = Math.cos(a) * d, z = Math.sin(a) * d; if (r() > 0.02 + smooth(0.46, 0.56, noise3(x * 0.017, seed, z * 0.017, 31)) || o.keepOff?.(x, z)) continue; const conifer = r() < 0.35; far.push({ x, z, size: conifer ? r.range(12, 20) : r.range(9, 15), conifer }); }
  object.add(woods(ground, far, seed));
  object.traverse((q) => { q.userData.guide = true; });
  return object;
}

import { expect, test } from "bun:test";
import * as THREE from "three";
import { home, homes } from "../src/pieces.ts";
import { plain, style, styles } from "../src/styles.ts";

const built = new Map<string, ReturnType<typeof home>>(), of = (id: string, name: string) => { const key = `${id}.${name}`; let h = built.get(key); if (!h) built.set(key, h = home(style(id), plain(), homes(style(id))[name].options)); return h; };

for (const s of styles) test(`${s.id}: a player can walk in: the way from the street through the door is free, and the walls beside it are not", () => {
  for (const name of Object.keys(homes(s))) {
    const made = of(s.id, name), { boxes } = made.collision as { boxes: { min: number[]; max: number[] }[] }, door = (made.data as { door: { front: number[]; out: number[] } }).door, hits = (x: number, y: number, z: number, r: number) => boxes.some((b) => x > b.min[0] - r && x < b.max[0] + r && y > b.min[1] && y < b.max[1] && z > b.min[2] - r && z < b.max[2] + r);
    for (let t = 0; t < 2.4; t += 0.1) for (const y of [0.3, 1, 1.7]) expect(hits(door.front[0] - door.out[0] * t, s.plinth + y, door.front[2] - door.out[1] * t, 0.28)).toBe(false);
    let stopped = 0;
    for (const side of [-1, 1]) for (let t = 0; t < 2.4; t += 0.1) if (hits(door.front[0] - door.out[0] * t + side * door.out[1] * 1.1, s.plinth + 1, door.front[2] - door.out[1] * t - side * door.out[0] * 1.1, 0.1)) { stopped++; break; }
    expect(stopped).toBe(2);
  }
}, 30_000);
test("the clip swings the door inwards about its hinge and nothing else", () => {
  for (const s of styles) {
    const made = of(s.id, "cottage"), mixer = new THREE.AnimationMixer(made.model), clip = made.clips![0], name = made.keep![0], leaf = made.model.getObjectByName(name)!, { door } = made.data as { door: { out: number[]; hinge: number[] } }, middle = () => { made.model.updateMatrixWorld(true); return new THREE.Box3().setFromObject(leaf).getCenter(new THREE.Vector3()); }, before = middle();
    mixer.clipAction(clip).play(); mixer.setTime(clip.duration * 0.999);
    const after = middle(), hinge = leaf.getWorldPosition(new THREE.Vector3()).toArray();
    expect((after.x - before.x) * door.out[0] + (after.z - before.z) * door.out[1]).toBeLessThan(-0.25);
    hinge.forEach((n, i) => expect(n).toBeCloseTo(door.hinge[i], 2));
  }
});
test("every house of the kit has a hearth with a mouth above its roof, and lit windows", () => {
  for (const s of styles) for (const name of Object.keys(homes(s))) {
    if (name === "church") continue;
    const made = of(s.id, name), data = made.data as { chimneys: { at: number[]; fire: number[] }[]; windows: { hours: object } }, top = new THREE.Box3().setFromObject(made.model).max.y;
    expect(data.chimneys.length).toBeGreaterThan(0);
    for (const c of data.chimneys) { expect(c.at[1]).toBeGreaterThan(top - 2.2); expect(c.fire).toHaveLength(24); }
    expect(Object.keys(data.windows.hours).length).toBeGreaterThan(2);
  }
});

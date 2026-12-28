import { expect, test } from "bun:test";
import * as THREE from "three";
import { house } from "../src/house.ts";
import { Batch } from "../src/mesh.ts";
import { homes } from "../src/pieces.ts";
import { plain, style, styles } from "../src/styles.ts";
import { type Thing, things } from "../src/things.ts";

/** The share of faces that turn their lit side to where their normals point. The rest would be drawn dark, or not at all. */
function turned(object: THREE.Object3D, but = "") {
  let right = 0, all = 0;
  object.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || (mesh.material as THREE.Material).name === but) return;
    const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry, p = g.attributes.position, n = g.attributes.normal, at = (a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, i: number) => new THREE.Vector3().fromBufferAttribute(a, i);
    for (let i = 0; i < p.count; i += 3) {
      const a = at(p, i), face = at(p, i + 1).sub(a).cross(at(p, i + 2).sub(a));
      if (face.length() < 1e-7) continue;
      all++;
      if (face.dot(at(n, i).add(at(n, i + 1)).add(at(n, i + 2))) > 0) right++;
    }
  });
  return right / all;
}
test("what stands in the street shows its lit side", () => {
  for (const name of Object.keys(things) as Thing[]) for (const detail of [2, 1]) { const b = new Batch(`faces/${name}`, style("weald"), detail); things[name](b, [0, 0, 0], 0.4); expect(turned(b.build(plain()))).toBeGreaterThan(0.999); }
});
for (const s of styles) test(`${s.id}: houses show their lit side`, () => {
  // Blades of grass that stand edgewise to the slope have no lit side.
  for (const { options } of Object.values(homes(s))) for (const detail of [2, 0] as const) expect(turned(house(s, plain(), { ...options, detail, shell: detail < 2 }).object, "leaf")).toBeGreaterThan(0.995);
}, 30_000);

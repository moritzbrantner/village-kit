// Shared by the tests of levels, one file for each style, so that they can run side by side. Each level is drawn small from
// three sides and from above with plain colours, and the pictures are compared.
import { expect, test } from "bun:test";
import * as THREE from "three";
import { home, homes } from "../src/pieces.ts";
import { plain, style } from "../src/styles.ts";

// Fine enough that a glazing bar does not count for much more than its width.
const SIZE = 216, PATCH = 24;
type Picture = { colour: Float32Array; depth: Float32Array };
const views: [string, THREE.Matrix4][] = [["front", new THREE.Matrix4()], ["right", new THREE.Matrix4().makeRotationY(-Math.PI / 2)], ["back", new THREE.Matrix4().makeRotationY(Math.PI)], ["above", new THREE.Matrix4().makeRotationX(Math.PI / 2)]];
function draw(model: THREE.Object3D, turn: THREE.Matrix4, box: THREE.Box3): Picture {
  const colour = new Float32Array(SIZE * SIZE * 3), depth = new Float32Array(SIZE * SIZE).fill(-Infinity), { min, max } = box.clone().applyMatrix4(turn), scale = (SIZE - 2) / Math.max(max.x - min.x, max.y - min.y), m = new THREE.Matrix4(), p = [0, 1, 2].map(() => new THREE.Vector3());
  model.updateMatrixWorld(true);
  model.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const { position, color } = mesh.geometry.attributes, index = mesh.geometry.index, count = index?.count ?? position.count, base = (mesh.material as THREE.MeshStandardMaterial).color;
    m.multiplyMatrices(turn, mesh.matrixWorld);
    for (let i = 0; i < count; i += 3) {
      const k = [0, 1, 2].map((q) => (index ? index.getX(i + q) : i + q));
      k.forEach((q, j) => { p[j].fromBufferAttribute(position, q).applyMatrix4(m); p[j].x = (p[j].x - min.x) * scale + 1; p[j].y = (p[j].y - min.y) * scale + 1; });
      const [a, b, c] = p, area = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
      if (area < 1e-9) continue;
      for (let y = Math.max(0, Math.ceil(Math.min(a.y, b.y, c.y) - 0.5)); y < Math.min(SIZE, Math.max(a.y, b.y, c.y)); y++) for (let x = Math.max(0, Math.ceil(Math.min(a.x, b.x, c.x) - 0.5)); x < Math.min(SIZE, Math.max(a.x, b.x, c.x)); x++) {
        const w0 = ((b.x - x - 0.5) * (c.y - y - 0.5) - (b.y - y - 0.5) * (c.x - x - 0.5)) / area, w1 = ((c.x - x - 0.5) * (a.y - y - 0.5) - (c.y - y - 0.5) * (a.x - x - 0.5)) / area, w2 = 1 - w0 - w1;
        if (w0 < 0 || w1 < 0 || w2 < 0) continue;
        const z = a.z * w0 + b.z * w1 + c.z * w2, at = y * SIZE + x;
        if (z <= depth[at]) continue;
        depth[at] = z;
        for (const [n, channel] of [base.r, base.g, base.b].entries()) colour[at * 3 + n] = channel * (color.getComponent(k[0], n) * w0 + color.getComponent(k[1], n) * w1 + color.getComponent(k[2], n) * w2);
      }
    }
  });
  return { colour, depth };
}
const eye = (n: number) => Math.max(0, n) ** (1 / 2.2);
/** How much of the outline differs, and how far the colours lie apart in patches of a ninth of the picture. */
export function compare(a: Picture, b: Picture) {
  let out = 0, all = 0, worst = 0, sum = 0, patches = 0;
  for (let i = 0; i < a.depth.length; i++) { const p = a.depth[i] > -Infinity, q = b.depth[i] > -Infinity; if (p || q) all++; if (p !== q) out++; }
  for (let y = 0; y < SIZE; y += PATCH) for (let x = 0; x < SIZE; x += PATCH) {
    const m = [0, 0, 0, 0, 0, 0]; let n = 0;
    for (let j = y; j < y + PATCH; j++) for (let i = x; i < x + PATCH; i++) { const k = j * SIZE + i; if (a.depth[k] === -Infinity || b.depth[k] === -Infinity) continue; n++; for (let c = 0; c < 3; c++) { m[c] += a.colour[k * 3 + c]; m[c + 3] += b.colour[k * 3 + c]; } }
    if (n < (PATCH * PATCH) * 0.62) continue;
    const d = Math.max(...[0, 1, 2].map((c) => Math.abs(eye(m[c] / n) - eye(m[c + 3] / n)))); worst = Math.max(worst, d); sum += d; patches++;
  }
  return { outline: out / all, worst, mean: sum / patches };
}
export function levelsLookAlike(id: string) {
  const s = style(id);
  for (const [name, h] of Object.entries(homes(s))) test(`${id}.${name} looks the same at every distance`, () => {
    const made = home(s, plain(), h.options), box = new THREE.Box3().setFromObject(made.model);
    let last = Infinity;
    for (const [i, { model }] of made.levels!.entries()) {
      let triangles = 0; model.traverse((o) => { const g = (o as THREE.Mesh).geometry; if (g) triangles += g.attributes.position.count / 3; });
      expect(triangles).toBeLessThan(last * 0.7); last = triangles;
      for (const [view, turn] of views) {
        const c = compare(draw(made.model, turn, box), draw(model, turn, box));
        if (process.env.SHOW) console.log(id, name, i + 1, view, Object.values(c).map((n) => n.toFixed(3)).join(" "));
        // The outline counts single blades of grass on a turf roof, which the farthest level leaves out.
        else { expect(c.outline).toBeLessThan(0.09); expect(c.mean).toBeLessThan(i ? 0.08 : 0.03); expect(c.worst).toBeLessThan(i ? 0.2 : 0.15); }
      }
    }
  }, 60_000);
}

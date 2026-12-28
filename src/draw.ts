// Draws a planned village: every house on its plot, fences, bridges and lamps, joined into one mesh for each finish.
import * as THREE from "three";
import { drawBridge } from "./bridge.ts";
import { drawFence, gateLeaf } from "./fence.ts";
import { type House, house } from "./house.ts";
import { lampPost, type Light } from "./life.ts";
import { arm, type Line, type SignKind, type Thing, things, washing } from "./things.ts";
import { Batch, blend, type Finish, type Tint, type V3 } from "./mesh.ts";
import type { Point } from "./shape.ts";
import { type Prop, toWorld, type Village } from "./village.ts";

/** Join meshes that share a finish. Their places in the world are baked in. */
export function join(parts: THREE.Object3D[], name = "village"): THREE.Group {
  const bags = new Map<THREE.Material, { geometry: THREE.BufferGeometry; matrix: THREE.Matrix4 }[]>(), out = new THREE.Group();
  for (const part of parts) { part.updateMatrixWorld(true); part.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; const list = bags.get(m.material as THREE.Material) ?? []; list.push({ geometry: m.geometry, matrix: m.matrixWorld }); bags.set(m.material as THREE.Material, list); }); }
  for (const [material, list] of bags) {
    const geometry = new THREE.BufferGeometry();
    for (const key of Object.keys(list[0].geometry.attributes)) {
      const size = list[0].geometry.attributes[key].itemSize, whole = new Float32Array(list.reduce((n, q) => n + q.geometry.attributes[key].count, 0) * size), v = new THREE.Vector3(), turn = new THREE.Matrix3();
      let i = 0;
      for (const { geometry: g, matrix } of list) {
        const from = g.attributes[key].array;
        if (key === "position") for (let k = 0; k < from.length; k += 3) v.fromArray(from, k).applyMatrix4(matrix).toArray(whole, i + k);
        else if (key === "normal") { turn.getNormalMatrix(matrix); for (let k = 0; k < from.length; k += 3) v.fromArray(from, k).applyMatrix3(turn).normalize().toArray(whole, i + k); } else whole.set(from, i);
        i += from.length;
      }
      geometry.setAttribute(key, new THREE.BufferAttribute(whole, size));
    }
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = material.name;
    mesh.castShadow = material.name !== "Glass"; mesh.receiveShadow = true;
    out.add(mesh);
  }
  out.name = name;
  return out;
}

export type Drawn = { object: THREE.Group; houses: House[]; /** The mouths of the chimneys, and the lamps, in the world. */ flues: { lot: string; at: V3 }[]; lights: Light[]; /** What moves, for the caller to draw each second: washing lines, and signs on their hooks. */ lines: Line[]; signs: { kind: SignKind; at: V3; turn: number; seed: number }[]; /** Trees, which come from other files. */ rest: Prop[]; triangles: number };
export type DrawOptions = { /** Places seen from near, where every nail counts. */ near?: Point[]; fine?: number; far?: number };
export function drawVillage(v: Village, finish: Finish, { near = [], fine = 26, far = 70 }: DrawOptions = {}): Drawn {
  const parts: THREE.Object3D[] = [], houses: House[] = [], flues: Drawn["flues"] = [], lights: Light[] = [], lines: Drawn["lines"] = [], signs: Drawn["signs"] = [], rest: Prop[] = [];
  let triangles = 0;
  const detailAt = ([x, z]: Point): 0 | 1 | 2 => { const d = near.length ? Math.min(...near.map((n) => Math.hypot(n[0] - x, n[1] - z))) : 40; return d < fine ? 2 : d < far ? 1 : 0; };
  for (const l of v.lots) {
    const h = house(v.style, finish, { ...l.options, shell: true, detail: detailAt(l.at), ground: (x, z) => v.ground(...toWorld(l.at, l.turn, [x, z])) - l.floor });
    h.object.position.set(l.at[0], l.floor, l.at[1]);
    h.object.rotation.y = l.turn;
    h.object.updateMatrixWorld(true);
    parts.push(h.object); houses.push(h); triangles += h.triangles;
    if (l.use !== "church") for (const f of h.flues) flues.push({ lot: l.id, at: new THREE.Vector3(...f.at).applyMatrix4(h.object.matrixWorld).toArray() });
  }
  const paint = v.style.paints, wear = 0.35, batch = new Map<number, Batch>(), of = (p: Point) => { const d = detailAt(p); let b = batch.get(d); if (!b) batch.set(d, b = new Batch(`fences/${d}`, v.style, Math.max(1, d))); return b; };
  for (const [i, f] of v.fences.entries()) {
    const look = { tint: blend(paint[i % 5 === 0 ? 1 : 4] ?? [1, 1, 1], [0.9, 0.88, 0.82], 0.75) as Tint, wear, far: detailAt(f.posts[0].at) === 0 }, b = of(f.posts[0].at);
    drawFence(b, f, v.ground, look);
    for (const g of f.gates) { const leaf = new Batch(`gate/${i}`, v.style, 1), open = 0.9; gateLeaf(leaf, g, f.kind, look); const o = leaf.build(finish); o.position.set(g.left.at[0], v.ground(...g.left.at), g.left.at[1]); o.rotation.y = i % 3 ? 0 : open; parts.push(o); }
  }
  for (const g of v.bridges) drawBridge(of([(g.a[0] + g.b[0]) / 2, (g.a[1] + g.b[1]) / 2]), g, { wear });
  for (const [i, p] of v.props.entries()) {
    const b = of(p.at), at: V3 = [p.at[0], v.ground(...p.at), p.at[1]];
    if (p.kind === "lamp") lights.push(lampPost(b, at, p.turn));
    else if (p.kind === "washing") lines.push(washing(b, at, p.turn, i));
    else if (p.kind === "beds") for (const k of [-0.75, 0.75]) { const z: Point = [p.at[0] + Math.sin(p.turn) * k, p.at[1] + Math.cos(p.turn) * k]; things[(["bed-cabbage", "bed-leek", "bed-beans"] as const)[(i * 5 + (k > 0 ? 1 : 0)) % 3]](b, [z[0], v.ground(...z), z[1]], p.turn); }
    else if (p.kind.startsWith("sign-")) {
      // Above the heads of people, on the wall that is outermost there.
      const l = v.lots.find((q) => q.id === p.lot)!, out = v.style.jetty && (l.options.storeys ?? 1) > 1 ? v.style.jetty : 0, high = out ? v.style.storey + 0.75 : 2.35, w = toWorld(p.at, p.turn, [0, out]), kind = p.kind.slice(5) as SignKind;
      signs.push({ kind, at: arm(b, [w[0], l.floor + high, w[1]], p.turn), turn: p.turn, seed: i });
    } else if (p.kind in things) things[p.kind as Thing](b, at, p.turn);
    else rest.push(p);
  }
  for (const b of batch.values()) { parts.push(b.build(finish)); triangles += b.triangles; }
  return { object: join(parts), houses, flues, lights, lines, signs, rest, triangles };
}

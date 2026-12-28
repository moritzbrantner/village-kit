// The bare frame of a house, in the order in which carpenters and masons raise it: nothing goes up before what it rests on.
import * as THREE from "three";
import { carry, type Carried, type Frame, type Member } from "./frame.ts";
import { Batch, blend, type Finish, hex, type Tint, type V3, vec, white } from "./mesh.ts";
import type { Style } from "./styles.ts";

/** Every member after all of its seats. Among those that could go next, the lowest comes first. */
export function order(f: Frame): Member[] {
  const left = new Map<string, number>(), above = new Map<string, Member[]>(), out: Member[] = [], low = (m: Member) => m.storey * 100 + Math.min(m.from[1], m.to[1]) + 0.004 * (m.from[0] + m.from[2] * 0.6);
  for (const m of f.members.values()) { const on = new Set(m.seats.map((s) => s.on)); left.set(m.id, on.size); for (const id of on) above.set(id, [...(above.get(id) ?? []), m]); }
  const ready = [...f.members.values()].filter((m) => !left.get(m.id));
  while (ready.length) {
    let k = 0;
    for (let i = 1; i < ready.length; i++) if (low(ready[i]) < low(ready[k])) k = i;
    const [m] = ready.splice(k, 1);
    out.push(m);
    for (const a of above.get(m.id) ?? []) { const n = left.get(a.id)! - 1; left.set(a.id, n); if (!n) ready.push(a); }
  }
  return out;
}
const cold = hex("#5f8f6a"), warm = hex("#e0a83c"), hot = hex("#c2402a");
export const heat = (t: number): Tint => (t < 0.5 ? blend(cold, warm, t * 2) : blend(warm, hot, Math.min(1, t * 2 - 1)));
export type Raised = { object: THREE.Group; members: Member[]; carried: Carried; /** Show the first so many members, with the last ones still on their way down. */ raise(count: number): void; /** The member that a face of a mesh belongs to. */ find(mesh: THREE.Object3D, face: number): Member | undefined };
/** Draw the frame alone. With `load`, each member shows how hard it works instead of its finish: timber by the share of its
 *  strength that bending uses, masonry by the share of 0.8 MPa that presses on it. */
export function raise(f: Frame, style: Style, finish: Finish, { load = false, seed = 1 } = {}): Raised {
  const members = order(f), carried = carry(f, style.build === "log" ? 5200 : undefined), work = (m: Member) => (m.stone && !(carried.use.get(m.id)! > 0.02) ? carried.force.get(m.id)! / (m.wide * m.deep) / 8e5 : carried.use.get(m.id) ?? 0);
  const object = new THREE.Group(), b = new Batch(`${seed}/frame`, style, 2), ends = new Map<string, number[]>();
  for (const m of members) {
    const role = load ? "paint" : m.stone ? "block" : "timber", tint = load ? heat(work(m)) : white, flat = Math.hypot(m.to[0] - m.from[0], m.to[2] - m.from[2]) / (vec.length(vec.sub(m.to, m.from)) || 1), up: V3 | undefined = m.up ?? (flat < 0.1 ? undefined : [0, 1, 0]);
    b.beam(role, m.from, m.to, m.wide, m.deep, { tint, up, rough: load || m.stone ? 0 : 0.008 });
    for (const [r, p] of b.parts) { const e = ends.get(r) ?? []; e.push(p.position.length / 3); ends.set(r, e); }
  }
  const total = members.length, moment = { value: total }, meshes: { mesh: THREE.Mesh; ends: number[] }[] = [];
  // Roles that joined late have no ends for the first members.
  for (const [r, e] of ends) { while (e.length < total) e.unshift(0); ends.set(r, e); }
  const g = b.build(finish);
  g.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const found = [...b.parts.keys()].find((r) => finish(r) === mesh.material), e = ends.get(found!)!, start = new Float32Array(mesh.geometry.attributes.position.count);
    e.forEach((end, i) => start.fill(i, i ? e[i - 1] : 0, end));
    mesh.geometry.setAttribute("_start", new THREE.BufferAttribute(start, 1));
    // A copy of the finish that lets the last members come down from above.
    const settle = (shader: { uniforms: Record<string, unknown>; vertexShader: string }) => { shader.uniforms.moment = moment; shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nattribute float _start; uniform float moment;").replace("#include <begin_vertex>", "#include <begin_vertex>\nfloat part = clamp((moment - _start) / 9.0, 0.0, 1.0); transformed.y += 2.2 * pow(1.0 - part, 2.5);"); };
    const material = (mesh.material as THREE.Material).clone(), depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    material.onBeforeCompile = settle; depth.onBeforeCompile = settle;
    material.customProgramCacheKey = depth.customProgramCacheKey = () => "raise";
    mesh.material = material; mesh.customDepthMaterial = depth;
    meshes.push({ mesh, ends: e }); object.add(mesh.clone());
    meshes.at(-1)!.mesh = object.children.at(-1) as THREE.Mesh;
    meshes.at(-1)!.mesh.customDepthMaterial = depth;
  });
  object.name = "frame";
  return {
    object, members, carried,
    raise(count) { moment.value = count >= total ? total + 9 : count; const k = Math.min(total, Math.ceil(count)) - 1; for (const { mesh, ends: e } of meshes) mesh.geometry.setDrawRange(0, k < 0 ? 0 : e[k]); },
    find(mesh, face) { const e = meshes.find((m) => m.mesh === mesh)?.ends, k = e?.findIndex((n) => n > face * 3) ?? -1; return members[k]; },
  };
}

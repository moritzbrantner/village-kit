// What houses are cut from: beams, blocks, boards and sheets. Everything is collected by role into one mesh each.
// Texture coordinates are in metres with the grain along U, and every corner carries a colour that multiplies the finish.
import { random, type Random } from "@moritzbrantner/asset-kit-core";
import * as THREE from "three";
import type { Role, Style } from "./styles.ts";

export type Tint = readonly [number, number, number];
export type V3 = [number, number, number];
export const white: Tint = [1, 1, 1];
export const times = (a: Tint, b: Tint | number): Tint => (typeof b === "number" ? [a[0] * b, a[1] * b, a[2] * b] : [a[0] * b[0], a[1] * b[1], a[2] * b[2]]);
export const blend = (a: Tint, b: Tint, t: number): Tint => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const hex = (text: string): Tint => { const c = new THREE.Color(text); return [c.r, c.g, c.b]; };
export type Finish = (role: Role) => THREE.Material;
/** Changes a corner when the mesh is built: `shade` its colour, `warp` its place. */
export type Weather = { shade?(p: V3, n: V3, role: Role): Tint | number; warp?(p: V3): V3 };

type Part = { position: number[]; normal: number[]; uv: number[]; color: number[]; lit: number[] };
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const vec = { sub, cross, unit, add: (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], mix: (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], dot: (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], length: (a: V3) => Math.hypot(...a) };

export type BeamOptions = { tint?: Tint; up?: V3; /** Unevenness of hewn timber, in metres. */ rough?: number; bevel?: number; /** Size at the far end as a share of the near end. */ taper?: number; caps?: Role };

export class Batch {
  readonly parts = new Map<Role, Part>();
  readonly random: Random;
  /** 2 draws every bevel, 1 leaves out what is small, 0 is for the distance. */
  constructor(seed: number | string, readonly style: Style, readonly detail = 2) { this.random = random(`${seed}/batch`); this.span = style.span; }
  /** Metres that one repeat of a finish covers. */
  readonly span: Record<Role, number>;
  part(role: Role) {
    let p = this.parts.get(role);
    if (!p) this.parts.set(role, p = { position: [], normal: [], uv: [], color: [], lit: [] });
    return p;
  }
  /** One flat convex face. Corners run counterclockwise seen from outside. */
  face(role: Role, points: readonly V3[], uv: readonly (readonly [number, number])[], tint: Tint | readonly Tint[] = white, normal?: V3 | readonly V3[], lit?: readonly [number, number]) {
    if (points.length < 3) return;
    const p = this.part(role), flat = !normal ? unit(points.length === 4 ? cross(sub(points[2], points[0]), sub(points[3], points[1])) : cross(sub(points[1], points[0]), sub(points[2], points[0]))) : undefined;
    const each = Array.isArray(normal?.[0]), many = Array.isArray(tint[0]);
    for (let i = 1; i + 1 < points.length; i++) for (const k of [0, i, i + 1]) {
      p.position.push(...points[k]);
      p.normal.push(...(flat ?? (each ? (normal as V3[])[k] : (normal as V3))));
      p.uv.push(uv[k][0], uv[k][1]);
      p.color.push(...((many ? (tint as Tint[])[k] : tint) as V3));
      if (lit) p.lit.push(...lit);
    }
  }
  /** A flat face with coordinates in metres along two directions. */
  panel(role: Role, points: readonly V3[], along: V3, up: V3, tint: Tint | readonly Tint[] = white, shift: readonly [number, number] = [0, 0], normal?: V3) {
    const s = this.span[role];
    this.face(role, points, points.map((p) => [vec.dot(p, along) / s + shift[0], vec.dot(p, up) / s + shift[1]] as const), tint, normal);
  }

  /** A timber between two points, `wide` across and `deep` along `up`. It is octagonal in section, for its worn edges. */
  beam(role: Role, from: V3, to: V3, wide: number, deep: number, options: BeamOptions = {}) {
    const way = sub(to, from), length = vec.length(way);
    if (length < 1e-3) return;
    const { rough = 0, taper = 1, tint = white, caps = role } = options, r = this.random, along = unit(way);
    let up = options.up ?? (Math.abs(along[1]) > 0.92 ? [1, 0, 0] as V3 : [0, 1, 0] as V3);
    const right = unit(cross(along, up));
    up = unit(cross(right, along));
    const bevel = this.detail > 1 ? Math.min(options.bevel ?? Infinity, Math.min(wide, deep) * (options.bevel === undefined ? 0.1 : 0.3)) : 0, shift = [r(), r()], s = this.span[role];
    const n = rough && this.detail > 1 ? Math.max(1, Math.min(5, Math.ceil(length / 0.9))) : 1, w = wide / 2, d = deep / 2;
    const section: Point2[] = bevel ? [[w, -d + bevel], [w, d - bevel], [w - bevel, d], [-w + bevel, d], [-w, d - bevel], [-w, -d + bevel], [-w + bevel, -d], [w - bevel, -d]] : [[w, -d], [w, d], [-w, d], [-w, -d]];
    const ring = Array.from({ length: n + 1 }, (_, j) => {
      const t = j / n, k = 1 + (taper - 1) * t, free = j && j < n ? rough : rough * 0.3, ox = (r() - 0.5) * 2 * free, oy = (r() - 0.5) * 2 * free, size = k * (1 + (r() - 0.5) * (rough ? 0.09 : 0));
      const c = vec.add(from, way, t);
      return section.map(([x, y]): V3 => vec.add(vec.add(c, right, x * size + ox), up, y * size + oy));
    });
    let round = shift[1];
    for (let i = 0; i < section.length; i++) {
      const k = (i + 1) % section.length, side = Math.hypot(section[k][0] - section[i][0], section[k][1] - section[i][1]) / s;
      for (let j = 0; j < n; j++) {
        const u0 = shift[0] + (length * j) / n / s, u1 = shift[0] + (length * (j + 1)) / n / s;
        this.face(role, [ring[j][i], ring[j][k], ring[j + 1][k], ring[j + 1][i]].reverse(), ([[u0, round], [u0, round + side], [u1, round + side], [u1, round]] as [number, number][]).reverse(), side * s < bevel * 1.6 ? times(tint, 1.12) : tint);
      }
      round += side;
    }
    const face = (points: V3[]) => this.face(caps, points, points.map((p) => { const q = sub(p, from); return [vec.dot(q, right) / this.span[caps] + shift[1], vec.dot(q, up) / this.span[caps] + shift[0]] as const; }), times(tint, 0.8));
    face(ring[0]);
    face([...ring[n]].reverse());
  }

  /** A round log or pole. Its ends show the cut wood. */
  log(role: Role, from: V3, to: V3, radius: number, options: { tint?: Tint; sides?: number; taper?: number; rough?: number; ends?: boolean } = {}) {
    const way = sub(to, from), length = vec.length(way);
    if (length < 1e-3) return;
    const { tint = white, taper = 1, rough = 0, ends = true } = options, r = this.random, along = unit(way), right = unit(cross(along, Math.abs(along[1]) > 0.92 ? [1, 0, 0] : [0, 1, 0])), up = cross(right, along);
    const sides = options.sides ?? (this.detail > 1 ? 10 : 6), n = rough && this.detail > 1 ? Math.max(1, Math.min(4, Math.ceil(length / 1.5))) : 1, s = this.span[role], shift = [r(), r()], turns = (Math.PI * 2 * radius) / s;
    const ring = Array.from({ length: n + 1 }, (_, j) => {
      const t = j / n, c = vec.add(vec.add(vec.add(from, way, t), right, j && j < n ? (r() - 0.5) * 2 * rough : 0), up, j && j < n ? (r() - 0.5) * rough : 0), q = radius * (1 + (taper - 1) * t) * (1 + (r() - 0.5) * (rough ? 0.08 : 0));
      return Array.from({ length: sides + 1 }, (_, i): V3 => { const a = (i / sides) * Math.PI * 2; return vec.add(vec.add(c, right, Math.cos(a) * q), up, Math.sin(a) * q); });
    });
    const normals = Array.from({ length: sides + 1 }, (_, i): V3 => { const a = (i / sides) * Math.PI * 2; return vec.add(vec.add([0, 0, 0], right, Math.cos(a)), up, Math.sin(a)); });
    for (let i = 0; i < sides; i++) for (let j = 0; j < n; j++) {
      const u0 = shift[0] + (length * j) / n / s, u1 = shift[0] + (length * (j + 1)) / n / s, v0 = shift[1] + (turns * i) / sides, v1 = shift[1] + (turns * (i + 1)) / sides;
      this.face(role, [ring[j][i + 1], ring[j][i], ring[j + 1][i], ring[j + 1][i + 1]], [[u0, v1], [u0, v0], [u1, v0], [u1, v1]], tint, [normals[i + 1], normals[i], normals[i], normals[i + 1]]);
    }
    if (ends) for (const [j, turn] of [[0, 1], [n, -1]]) {
      const loop = ring[j].slice(0, -1), q = 0.32 * radius / this.span.board;
      this.face("board", turn > 0 ? loop : loop.reverse(), loop.map((_, i) => { const a = (i / sides) * Math.PI * 2; return [0.4 + Math.cos(a) * q, 0.5 + Math.sin(a) * q] as const; }), times(tint, 1.15));
    }
  }

  /** A block with its edges taken off. `along`, `up` and the third direction are its axes, `size` its lengths on them. */
  block(role: Role, centre: V3, size: V3, along: V3 = [1, 0, 0], up: V3 = [0, 1, 0], options: { tint?: Tint; bevel?: number; loose?: number } = {}) {
    const out = cross(along, up), { tint = white, loose = 0 } = options, r = this.random, bevel = this.detail > 1 ? options.bevel ?? Math.min(...size) * 0.09 : 0, s = this.span[role], shift = [r(), r(), r()];
    const jig = Array.from({ length: 8 }, () => [(r() - 0.5) * loose, (r() - 0.5) * loose, (r() - 0.5) * loose] as V3), axes = [along, up, out], half = size.map((n) => n / 2);
    const point = (axis: number, sign: V3): V3 => { const j = jig[(sign[0] > 0 ? 1 : 0) + (sign[1] > 0 ? 2 : 0) + (sign[2] > 0 ? 4 : 0)]; let p = centre; for (let i = 0; i < 3; i++) p = vec.add(p, axes[i], sign[i] * (i === axis ? half[i] : half[i] - bevel) + j[i]); return p; };
    const show = (points: V3[], way: V3, lift = 1) => {
      const [a, b, c] = points, turn = vec.dot(cross(sub(b, a), sub(c, a)), way), loop = turn > 0 ? points : [...points].reverse(), axis = [0, 1, 2].reduce((m, i) => (Math.abs(vec.dot(way, axes[i])) > Math.abs(vec.dot(way, axes[m])) ? i : m), 0), [ua, va] = axis === 0 ? [2, 1] : axis === 1 ? [0, 2] : [0, 1];
      this.face(role, loop, loop.map((p) => { const q = sub(p, centre); return [vec.dot(q, axes[ua]) / s + shift[ua], vec.dot(q, axes[va]) / s + shift[va]] as const; }), lift === 1 ? tint : times(tint, lift));
    };
    for (let axis = 0; axis < 3; axis++) for (const e of [-1, 1]) {
      const b = (axis + 1) % 3, c = (axis + 2) % 3, sign = (x: number, y: number) => { const q: V3 = [0, 0, 0]; q[axis] = e; q[b] = x; q[c] = y; return q; };
      const way = vec.add([0, 0, 0], axes[axis], e);
      show([sign(-1, -1), sign(1, -1), sign(1, 1), sign(-1, 1)].map((q) => point(axis, q)), way);
      if (bevel) for (const t of [-1, 1]) show([point(axis, sign(t, -1)), point(axis, sign(t, 1)), point(b, sign(t, 1)), point(b, sign(t, -1))], vec.add(way, axes[b], t), 1.1);
    }
    if (bevel) for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) show([0, 1, 2].map((axis) => point(axis, [x, y, z])), vec.add(vec.add(vec.add([0, 0, 0], along, x), up, y), out, z), 1.1);
  }

  build(finish: Finish, weather: Weather = {}): THREE.Group {
    const group = new THREE.Group();
    for (const [role, p] of this.parts) {
      const position = new Float32Array(p.position), normal = new Float32Array(p.normal), color = new Float32Array(p.color);
      for (let i = 0; i < position.length; i += 3) {
        const at: V3 = [position[i], position[i + 1], position[i + 2]], n: V3 = [normal[i], normal[i + 1], normal[i + 2]];
        const k = weather.shade?.(at, n, role);
        if (k !== undefined) for (let c = 0; c < 3; c++) color[i + c] *= typeof k === "number" ? k : k[c];
        // The format wants colours between 0 and 1.
        for (let c = 0; c < 3; c++) color[i + c] = Math.min(1, Math.max(0, color[i + c]));
        if (weather.warp) position.set(weather.warp(at), i);
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
      geometry.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
      geometry.setAttribute("uv", new THREE.Float32BufferAttribute(p.uv, 2));
      geometry.setAttribute("color", new THREE.BufferAttribute(color, 3));
      if (p.lit.length) geometry.setAttribute("_lit", new THREE.Float32BufferAttribute(p.lit, 2));
      const mesh = new THREE.Mesh(geometry, finish(role));
      mesh.name = role;
      group.add(mesh);
    }
    return group;
  }
  get triangles() { let n = 0; for (const p of this.parts.values()) n += p.position.length / 9; return n; }
}
type Point2 = [number, number];

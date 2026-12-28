// What stands in streets and yards, cut from the same finishes as the houses.
import * as THREE from "three";
import { cloth, sag, type Cloth, type Sign } from "./life.ts";
import { type Batch, blend, hex, type Tint, times, type V3, vec, white } from "./mesh.ts";

const UP: V3 = [0, 1, 0];
type Place = { at(x: number, y: number, z: number): V3; x: V3; z: V3 };
const place = (o: V3, turn: number): Place => { const c = Math.cos(turn), s = Math.sin(turn); return { at: (x, y, z) => [o[0] + x * c + z * s, o[1] + y, o[2] - x * s + z * c], x: [c, 0, -s], z: [s, 0, c] }; };
const wood = (b: Batch, lo = 0.62, hi = 1): Tint => { const k = lo + (hi - lo) * b.random(); return [k, k * 0.95, k * 0.88]; };

export const things = {
  well(b: Batch, o: V3, turn: number) {
    const p = place(o, turn), n = b.detail > 1 ? 14 : 9, r = 0.78;
    for (let c = -1; c < 4; c++) for (let i = 0; i < n; i++) { const a = ((i + (c % 2 ? 0.5 : 0)) / n) * Math.PI * 2, k = 0.68 + 0.34 * b.random(), out: V3 = [Math.cos(a), 0, Math.sin(a)]; b.block("block", vec.add([o[0], o[1] + 0.11 + c * 0.2, o[2]], out, r), [0.26, 0.195, (2 * Math.PI * r) / n + 0.02], out, UP, { tint: [k, k * 0.98, k * 0.94], bevel: 0.025, loose: 0.015 }); }
    for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * Math.PI * 2, out: V3 = [Math.cos(a), 0, Math.sin(a)]; b.block("block", vec.add([o[0], o[1] + 0.86, o[2]], out, r), [0.38, 0.1, 0.68], out, UP, { bevel: 0.03, tint: [0.95, 0.93, 0.88] }); }
    b.face("iron", Array.from({ length: 12 }, (_, i): V3 => { const a = (-i / 12) * Math.PI * 2; return [o[0] + Math.cos(a) * 0.68, o[1] + 0.32, o[2] + Math.sin(a) * 0.68]; }), Array.from({ length: 12 }, () => [0, 0] as const), [0.12, 0.14, 0.15]);
    for (const s of [-1, 1]) { b.beam("timber", p.at(s * 0.98, 0, 0), p.at(s * 0.98, 2.15, 0), 0.13, 0.13, { rough: 0.008 }); b.beam("timber", p.at(s * 0.98, 1.65, 0), p.at(s * 0.98, 2.1, 0.42), 0.07, 0.07); b.beam("timber", p.at(s * 0.98, 1.65, 0), p.at(s * 0.98, 2.1, -0.42), 0.07, 0.07); }
    b.log("board", p.at(-1.12, 1.42, 0), p.at(1.12, 1.42, 0), 0.075, { tint: wood(b) }); b.log("board", p.at(-0.3, 1.42, 0), p.at(0.3, 1.42, 0), 0.1, { tint: [1, 0.9, 0.7], ends: false });
    b.beam("iron", p.at(1.12, 1.42, 0), p.at(1.12, 1.16, 0.1), 0.03, 0.03); b.beam("iron", p.at(1.12, 1.16, 0.1), p.at(1.32, 1.16, 0.1), 0.03, 0.03);
    b.log("linen", p.at(0, 1.35, 0.09), p.at(0, 1.12, 0.09), 0.014, { sides: 5, tint: [0.8, 0.7, 0.5], ends: false }); bucket(b, p.at(0, 0.82, 0.09));
    // A small roof keeps leaves out of the water.
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) for (let j = 0; j < 7; j++) { const t = (i + 0.5) / 5, way = vec.unit(vec.add(vec.add([0, 0, 0], p.z, s), UP, -0.8)); b.block("board", p.at((j + 0.5) * 0.36 - 1.26, 2.78 - 0.72 * t + 0.02 * (5 - i) * 0.4, s * 0.9 * t), [0.35, 0.025, 0.31], p.x, vec.cross(way, p.x), { tint: wood(b, 0.55, 0.9), bevel: 0.004 }); }
    b.beam("timber", p.at(-1.3, 2.82, 0), p.at(1.3, 2.82, 0), 0.12, 0.08); for (const s of [-1, 1]) for (const z of [-1, 1]) b.beam("timber", p.at(s * 0.98, 2.76, 0), p.at(s * 0.98, 2.02, z * 0.93), 0.07, 0.08);
  },
  bench(b: Batch, o: V3, turn: number) {
    const p = place(o, turn);
    for (const s of [-1, 1]) { b.block("board", p.at(s * 0.62, 0.21, 0), [0.07, 0.44, 0.34], p.x, UP, { tint: wood(b) }); b.beam("board", p.at(s * 0.62, 0.4, -0.18), p.at(s * 0.62, 0.92, -0.27), 0.07, 0.06, { tint: wood(b) }); }
    for (const z of [-0.09, 0.09]) b.block("board", p.at(0, 0.45, z), [1.62, 0.05, 0.17], p.x, UP, { tint: wood(b, 0.8), loose: 0.006 });
    b.block("board", p.at(0, 0.8, -0.23), [1.6, 0.16, 0.035], p.x, UP, { tint: wood(b, 0.8) });
  },
  barrel(b: Batch, o: V3, turn: number, size = 1) { cask(b, o, size, turn, true); },
  barrels(b: Batch, o: V3, turn: number) { const p = place(o, turn); cask(b, p.at(-0.3, 0, 0), 1, 0, true); cask(b, p.at(0.36, 0, 0.08), 0.92, 1, true); },
  butt(b: Batch, o: V3, turn: number) { cask(b, o, 1.15, turn, false); },
  crates(b: Batch, o: V3, turn: number) { const p = place(o, turn); crate(b, p.at(-0.32, 0, 0), turn + 0.1, ["#b9462f", "#c9732f"]); crate(b, p.at(0.36, 0, 0.05), turn - 0.15, ["#7c9440", "#92a850"]); crate(b, p.at(-0.28, 0.36, 0.02), turn - 0.2, ["#c79a3c", "#a9762e"]); },
  pots(b: Batch, o: V3, turn: number) { const p = place(o, turn); for (const [x, z, s, c] of [[-0.3, 0, 1, "#cf4f3f"], [0.08, 0.1, 0.75, "#f0e6da"], [0.38, -0.03, 0.9, "#d983a0"]] as const) { const at = p.at(x, 0, z); b.log("cover", at, vec.add(at, UP, 0.3 * s), 0.12 * s, { taper: 1.35, sides: 9, tint: [0.95, 0.72, 0.58] }); leaves(b, vec.add(at, UP, 0.4 * s), 0.2 * s, 46, hex(c)); } },
  bush(b: Batch, o: V3) { const s = 0.7 + 0.5 * b.random(), c = ["#d8c4d8", "#e9e2c9", "#d07a8c", "#8f6fb0"][Math.floor(b.random() * 4)]; for (let i = 0; i < 5; i++) leaves(b, vec.add(o, [(b.random() - 0.5) * 0.6 * s, (0.3 + 0.35 * b.random()) * s, (b.random() - 0.5) * 0.6 * s]), 0.34 * s, b.detail > 1 ? 130 : 50, hex(c), 0.16); },
  wood(b: Batch, o: V3, turn: number) {
    const p = place(o, turn), rows = 7, n = b.detail > 1 ? 13 : 8, w = 1.9 / n;
    for (const s of [-1, 1]) for (const z of [-0.16, 0.16]) b.log("board", p.at(s * 1.02, -0.2, z), p.at(s * 1.02, 1.12, z), 0.035, { tint: wood(b, 0.5, 0.7) });
    for (let i = 0; i < rows * (13 / n > 1 ? 0.62 : 1); i++) for (let j = 0; j < n; j++) { const y = w * 0.5 + i * w * 0.88, x = (j + (i % 2 ? 0.5 : 0) + 0.5) * w - 0.98, l = 0.22 + 0.05 * b.random(); if (x > 0.98) continue; b.log("board", p.at(x, y, -l), p.at(x + 0.02 * b.random(), y, l), w * 0.5 * (0.86 + 0.2 * b.random()), { tint: wood(b, 0.5, 0.95), sides: b.detail > 1 ? 6 : 5 }); }
  },
  stall(b: Batch, o: V3, turn: number) {
    const p = place(o, turn), c = ["#b5493a", "#3f6b78", "#c08a34", "#5f7a45"].map(hex)[Math.floor(b.random() * 4)];
    for (const x of [-1, 1]) for (const z of [-1, 1]) b.beam("timber", p.at(x * 1.15, 0, z * 0.7), p.at(x * 1.15, z > 0 ? 2.0 : 2.45, z * 0.7), 0.08, 0.08);
    for (const y of [0.42, 0.84]) for (let i = 0; i < 5; i++) b.block("board", p.at(0, y, -0.34 + i * 0.2 + (y > 0.5 ? 0.2 : 0)), [2.42, 0.03, 0.19], p.x, UP, { tint: wood(b, 0.75) });
    for (let i = 0; i < 12; i++) b.block("board", p.at(-1.1 + i * 0.2, 0.6, 0.68), [0.185, 0.46, 0.022], p.x, UP, { tint: wood(b) });
    // The awning is striped and hangs through a little between its poles.
    const n = 12, m = 6, at = (i: number, j: number): V3 => { const u = i / n, v = j / m; return p.at(-1.35 + 2.7 * u, 2.5 - 0.52 * v - 0.09 * Math.sin(Math.PI * v) * (0.6 + 0.4 * Math.sin(Math.PI * u)), -0.8 + 1.85 * v); };
    for (let i = 0; i < n; i++) { const t = Math.floor(i / 2) % 2 ? white : c; for (let j = 0; j < m; j++) { const q = [at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)]; b.panel("linen", q, p.x, p.z, t); } const e0 = at(i, m), e1 = at(i + 1, m), d = i % 2 ? 0.2 : 0.17; b.panel("linen", [vec.add(e0, UP, -d), vec.add(e1, UP, -d), e1, e0], p.x, UP, times(t, 0.92)); }
    for (const [i, colors] of [["#b9462f", "#c9732f"], ["#7c9440", "#92a850"], ["#d9b04a", "#c79a3c"]].entries()) crate(b, p.at(-0.76 + i * 0.76, 0.86, 0.12), turn, colors as [string, string]);
  },
  coop(b: Batch, o: V3, turn: number) {
    const p = place(o, turn), w = 1.3, d = 0.8;
    for (const x of [-1, 1]) for (const z of [-1, 1]) b.beam("board", p.at(x * w * 0.46, -0.1, z * d * 0.44), p.at(x * w * 0.46, 0.95, z * d * 0.44), 0.06, 0.06, { tint: wood(b) });
    for (let i = 0; i < 6; i++) for (const z of [-1, 1]) if (z < 0 || i !== 1 && i !== 2) b.block("board", p.at((x6(i) - 0.5) * w, 0.66, z * d * 0.5), [w / 6 - 0.01, 0.62, 0.025], p.x, UP, { tint: wood(b, 0.5) });
    for (let i = 0; i < 4; i++) for (const x of [-1, 1]) b.block("board", p.at(x * w * 0.5, 0.68, ((i + 0.5) / 4 - 0.5) * d), [0.025, 0.66, d / 4 - 0.01], p.x, UP, { tint: wood(b, 0.5) });
    b.block("board", p.at(0, 0.36, 0), [w, 0.03, d], p.x, UP, { tint: wood(b) });
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const t = (i + 0.5) / 3, way = vec.unit(vec.add(vec.add([0, 0, 0], p.z, s), UP, -0.55)); b.block("board", p.at(0, 1.24 - 0.3 * t + 0.012 * (2 - i), s * 0.56 * t), [w + 0.24, 0.024, 0.24], p.x, vec.cross(way, p.x), { tint: wood(b, 0.5), bevel: 0.004 }); }
    // A plank with cleats, for the hens.
    b.beam("board", p.at(-w * 0.25, 0.38, d * 0.5), p.at(-w * 0.25, 0.02, d * 0.5 + 0.8), 0.2, 0.022, { tint: wood(b), bevel: 0 });
    for (let i = 1; i < 6; i++) b.block("board", p.at(-w * 0.25, 0.41 - 0.36 * (i / 6), d * 0.5 + 0.8 * (i / 6)), [0.2, 0.02, 0.025], p.x, UP, { tint: wood(b), bevel: 0 });
  },
  ladder(b: Batch, o: V3, turn: number) { const p = place(o, turn), at = (x: number, t: number) => p.at(x, 3 * t, 0.75 - 0.72 * t); for (const s of [-1, 1]) b.beam("board", at(s * 0.2, 0), at(s * 0.17, 1), 0.05, 0.06, { tint: wood(b) }); for (let i = 1; i < 10; i++) b.log("board", at(-0.2, i / 10), at(0.2, i / 10), 0.018, { tint: wood(b), sides: 6 }); },
};
const x6 = (i: number) => (i + 0.5) / 6;
export type Thing = keyof typeof things;

function bucket(b: Batch, o: V3) { b.log("board", o, vec.add(o, UP, 0.24), 0.11, { taper: 1.25, sides: 10, tint: [0.8, 0.7, 0.6] }); for (const y of [0.05, 0.18]) b.log("iron", vec.add(o, UP, y), vec.add(o, UP, y + 0.02), 0.122 + y * 0.12, { sides: 10, ends: false }); }
/** Staves with a belly, held by hoops. */
function cask(b: Batch, o: V3, size: number, turn: number, lid: boolean) {
  const n = b.detail > 1 ? 16 : 9, h = 0.86 * size, rows = b.detail > 1 ? 6 : 3, r = (t: number) => size * (0.27 + 0.065 * Math.sin(Math.PI * t)), s = b.span.board, at = (i: number, t: number): V3 => { const a = turn + (i / n) * Math.PI * 2; return [o[0] + Math.cos(a) * r(t), o[1] + h * t, o[2] - Math.sin(a) * r(t)]; };
  for (let i = 0; i < n; i++) { const c = wood(b, 0.7, 1), k = b.random(); for (let j = 0; j < rows; j++) { const t0 = j / rows, t1 = (j + 1) / rows; b.face("board", [at(i, t0), at(i + 1, t0), at(i + 1, t1), at(i, t1)], [[t0 * h / s, k], [t0 * h / s, k + 0.12], [t1 * h / s, k + 0.12], [t1 * h / s, k]], times(c, i % 2 ? 0.94 : 1)); } }
  const top = Array.from({ length: n }, (_, i) => at(i, 1)).map((p): V3 => [o[0] + (p[0] - o[0]) * 0.93, p[1] - (lid ? 0.03 : 0.12), o[2] + (p[2] - o[2]) * 0.93]);
  b.panel(lid ? "board" : "iron", top, [1, 0, 0], [0, 0, 1], lid ? [0.8, 0.72, 0.62] : [0.3, 0.38, 0.42]);
  for (const t of [0.1, 0.3, 0.7, 0.9]) for (let i = 0; i < n; i++) { const g = (k: number, y: number, e: number): V3 => { const q = at(k, y); return [o[0] + (q[0] - o[0]) * e, q[1], o[2] + (q[2] - o[2]) * e]; }; b.face("iron", [g(i, t - 0.022, 1.02), g(i + 1, t - 0.022, 1.02), g(i + 1, t + 0.022, 1.02), g(i, t + 0.022, 1.02)], [[0, 0], [0.1, 0], [0.1, 0.05], [0, 0.05]]); }
}
function crate(b: Batch, o: V3, turn: number, colors: readonly [string, string] | string[]) {
  const p = place(o, turn), w = 0.56, d = 0.4, h = 0.3;
  for (const x of [-1, 1]) for (const z of [-1, 1]) b.block("board", p.at((x * (w - 0.05)) / 2, h / 2, (z * (d - 0.05)) / 2), [0.04, h, 0.04], p.x, UP, { tint: wood(b) });
  for (let i = 0; i < 3; i++) { const y = 0.06 + i * 0.1; for (const z of [-1, 1]) b.block("board", p.at(0, y, (z * d) / 2), [w, 0.08, 0.015], p.x, UP, { tint: wood(b, 0.72), bevel: 0.003 }); for (const x of [-1, 1]) b.block("board", p.at((x * w) / 2, y, 0), [0.015, 0.08, d], p.x, UP, { tint: wood(b, 0.72), bevel: 0.003 }); }
  b.block("board", p.at(0, 0.02, 0), [w, 0.02, d], p.x, UP, { tint: wood(b) });
  const pair = colors.map(hex), nx = b.detail > 1 ? 6 : 4, nz = b.detail > 1 ? 4 : 3;
  for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) { const c = p.at(((i + 0.5) / nx - 0.5) * w * 0.94, h - 0.03 + 0.04 * b.random(), ((k + 0.5) / nz - 0.5) * d * 0.92); ball(b, c, (w / nx) * 0.56, times(blend(pair[0], pair[1], b.random()), 0.8 + 0.4 * b.random())); }
}
function ball(b: Batch, c: V3, r: number, tint: Tint) {
  const n = 6, rows = [[-0.2, 0.98], [0.45, 0.89], [0.9, 0.44]], at = (i: number, [y, w]: number[]): V3 => { const a = (i / n) * Math.PI * 2; return [Math.cos(a) * w, y, -Math.sin(a) * w]; };
  for (let i = 0; i < n; i++) { for (let j = 0; j < 2; j++) { const q = [at(i, rows[j]), at(i + 1, rows[j]), at(i + 1, rows[j + 1]), at(i, rows[j + 1])]; b.face("leaf", q.map((v) => vec.add(c, v, r)), q.map(() => [0.5, 0.5] as const), tint, q); } const q: V3[] = [at(i, rows[2]), at(i + 1, rows[2]), [0, 1, 0]]; b.face("leaf", q.map((v) => vec.add(c, v, r)), q.map(() => [0.5, 0.5] as const), tint, q); }
}
function leaves(b: Batch, c: V3, r: number, n: number, bloom: Tint, share = 0.35) {
  for (let i = 0; i < (b.detail > 1 ? n : n / 2.4); i++) {
    const q = b.random, d = vec.unit([q() - 0.5, q() - 0.25, q() - 0.5]), p = vec.add(c, d, r * (0.5 + 0.5 * q())), size = r * (0.16 + 0.12 * q()) * (b.detail > 1 ? 1 : 1.5), side = vec.unit(vec.cross(d, [q() - 0.5, q(), q() - 0.5])), v = vec.cross(d, side), flower = q() < share && d[1] > -0.1, at = (x: number, y: number) => vec.add(vec.add(p, side, x * size), v, y * size), k = 0.6 + 0.5 * q();
    b.face("leaf", flower ? [at(-0.6, -0.4), at(0.1, -0.7), at(0.7, 0), at(0.2, 0.7), at(-0.5, 0.5)] : [at(-0.55, -0.7), at(0.55, -0.6), at(0.25, 1.2)], (flower ? [0, 1, 2, 3, 4] : [0, 1, 2]).map(() => [0.5, 0.5] as const), flower ? times(bloom, k) : times([0.26, 0.4, 0.13], k * (0.7 + 0.5 * Math.max(0, d[1]))), vec.unit(vec.add(d, UP, 0.5)));
  }
}

// ---- What moves

export type SignKind = "inn" | "shop" | "smithy";
export const signOf = (kind: SignKind): Sign => ({ length: kind === "inn" ? 0.46 : 0.4, damping: 0.42, push: kind === "inn" ? 0.62 : 0.8 });
/** The iron arm of a sign, on a wall that looks along +z of its turn. Returns the hook. */
export function arm(b: Batch, o: V3, turn: number): V3 {
  const p = place(o, turn);
  b.beam("iron", p.at(0, -0.12, 0.02), p.at(0, 0.42, 0.02), 0.05, 0.02); b.beam("iron", p.at(0, 0.3, 0), p.at(0, 0.3, 1.02), 0.03, 0.035); b.beam("iron", p.at(0, -0.06, 0.02), p.at(0, 0.28, 0.55), 0.022, 0.025);
  for (let i = 0; i < 9; i++) { const a = (z: number): V3 => { const t = z * Math.PI * 1.7; return p.at(0, 0.41 + 0.07 * Math.sin(t) * (1 - z * 0.5), 0.25 + 0.16 * z * Math.cos(t) + 0.32 * z); }; b.beam("iron", a(i / 9), a((i + 1) / 9), 0.016, 0.016, { bevel: 0 }); }
  return p.at(0, 0.27, 0.66);
}
/** The board of a sign, hung at the origin. It swings about its own x axis. */
export function signBoard(b: Batch, kind: SignKind, tint: Tint) {
  const h = kind === "inn" ? 0.62 : 0.52, w = kind === "inn" ? 0.5 : 0.52, cream: Tint = [0.9, 0.84, 0.68], y = -0.12 - h / 2;
  // The board stands across the arm: people who walk along the street read it.
  for (const s of [-1, 1]) b.beam("iron", [0, 0, s * w * 0.36], [0, -0.13, s * w * 0.36], 0.012, 0.012, { bevel: 0 });
  b.block("paint", [0, y, 0], [0.035, h, w], [1, 0, 0], UP, { tint });
  for (const s of [-1, 1]) { b.block("timber", [0, y + (s * h) / 2, 0], [0.06, 0.045, w + 0.06], [1, 0, 0], UP); b.block("timber", [0, y, (s * w) / 2], [0.06, h, 0.045], [1, 0, 0], UP); }
  for (const s of [-1, 1]) {
    const x = s * 0.026, put = (z: number, yy: number, sz: number, sy: number, t = cream) => b.block("paint", [x, y + yy, z], [0.018, sy, sz], [1, 0, 0], UP, { tint: t, bevel: 0.004 });
    if (kind === "inn") { put(0, -0.03, 0.17, 0.24); for (const [z, yy, sz, sy] of [[0.12, 0.03, 0.05, 0.025], [0.14, -0.03, 0.022, 0.13], [0.12, -0.09, 0.05, 0.025]]) put(z, yy, sz, sy); put(0, 0.115, 0.2, 0.06, [1, 0.98, 0.94]); }
    else if (kind === "shop") { for (let i = 0; i < 5; i++) put((i - 2) * 0.068, 0.02 - 0.012 * (i - 2) ** 2, 0.066, 0.15 - 0.012 * (i - 2) ** 2, [0.86, 0.6, 0.3]); put(0, -0.1, 0.38, 0.02); }
    else for (let i = 0; i < 9; i++) { const a = -0.5 + (i / 8) * (Math.PI + 1); b.block("iron", [x, y + 0.01 + Math.sin(a) * 0.13, Math.cos(a) * 0.12], [0.02, 0.055, 0.055], [1, 0, 0], UP, { tint: [1.6, 1.6, 1.6] }); }
  }
}
/** What a piece of washing is cut like: parts of its cloth, as [left, right] at the top, [left, right] below, top and bottom, in shares of its size. */
export const cuts = {
  sheet: [[0, 1, 0, 1, 0, 1]], towel: [[0, 1, 0, 1, 0, 1]],
  shirt: [[0, 1, 0.05, 0.95, 0, 0.24], [0.05, 0.24, 0.09, 0.25, 0.24, 0.4], [0.76, 0.95, 0.75, 0.91, 0.24, 0.4], [0.24, 0.76, 0.2, 0.8, 0.24, 1]],
  trousers: [[0.04, 0.96, 0, 1, 0, 0.34], [0, 0.49, 0.04, 0.42, 0.34, 1], [0.51, 1, 0.58, 0.96, 0.34, 1]],
  smock: [[0.3, 0.7, 0.18, 0.82, 0, 0.42], [0.18, 0.82, 0, 1, 0.42, 1]],
} as const;
export type Cut = keyof typeof cuts;
export type Line = { from: V3; to: V3; cloths: (Cloth & { at: number; tint: Tint; cut: Cut })[] };
/** Two poles, a line between them that sags, and what hangs on it. */
export function washing(b: Batch, o: V3, turn: number, seed: number, length = 3.6): Line {
  const p = place(o, turn), high = 1.95, from = p.at(-length / 2, high, 0), to = p.at(length / 2, high, 0), n = 14, at = (u: number) => vec.add(vec.mix(from, to, u), UP, -sag(u, length)), r = b.random, cloths: Line["cloths"] = [], linen: Tint[] = [[0.84, 0.83, 0.8], [0.82, 0.77, 0.66], [0.8, 0.8, 0.82]], dyed = ["#7f98a8", "#a8614f", "#a58a45", "#6d7f5c", "#8a5f68"].map(hex);
  for (const e of [-1, 1]) { b.log("board", p.at((e * length) / 2, -0.4, 0), p.at((e * length) / 2, high + 0.1, 0), 0.045, { tint: wood(b, 0.55, 0.75), taper: 0.85, rough: 0.008 }); b.beam("board", p.at((e * length) / 2, high, -0.28), p.at((e * length) / 2, high, 0.28), 0.05, 0.05, { tint: wood(b) }); }
  for (let i = 0; i < n; i++) b.log("linen", at(i / n), at((i + 1) / n), 0.006, { sides: 4, ends: false, tint: [0.8, 0.76, 0.65] });
  const wide: Record<Cut, [number, number]> = { sheet: [1.0, 1.15], towel: [0.42, 0.7], shirt: [0.98, 0.86], trousers: [0.5, 0.98], smock: [0.8, 1.05] };
  for (let u = 0.25, k = 0; k < 24; k++) {
    const cut = (["shirt", "sheet", "trousers", "towel", "smock", "shirt", "towel"] as const)[Math.floor(r() * 7)], size = 0.86 + 0.26 * r(), width = wide[cut][0] * size;
    if (u + width > length - 0.2) continue;
    cloths.push({ width, height: wide[cut][1] * size, seed: seed * 3.1 + u * 7, at: u, tint: cut === "sheet" || r() < 0.4 ? linen[Math.floor(r() * 3)] : dyed[Math.floor(r() * 5)], cut });
    // Two pegs hold each piece.
    for (const q of [0.12, 0.88]) { const t = (u + width * (cut === "smock" ? 0.5 + (q - 0.5) * 0.45 : q)) / length; b.block("board", vec.add(at(t), UP, -0.012), [0.014, 0.075, 0.018], p.x, UP, { bevel: 0, tint: [0.95, 0.85, 0.7] }); }
    u += width + 0.07 + 0.12 * r();
  }
  return { from, to, cloths };
}
/** The moving part of a washing line: one mesh with all its cloths, bent for a moment by `sample`. */
export function hangings(lines: Line[], material: THREE.Material) {
  const spots: { l: Line; c: Line["cloths"][0]; u: number; v: number }[] = [], uv: number[] = [], color: number[] = [], index: number[] = [];
  lines.forEach((l) => l.cloths.forEach((c, k) => {
    for (const [l0, r0, l1, r1, v0, v1] of cuts[c.cut]) {
      const nu = Math.max(1, Math.round((r1 - l1) * 8)), nv = Math.max(1, Math.round((v1 - v0) * 9)), base = spots.length;
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        const e = j / nv, left = l0 + (l1 - l0) * e, u = left + ((r0 + (r1 - r0) * e - left) * i) / nu, v = v0 + (v1 - v0) * e, band = c.cut === "towel" && (j === 1 || j === nv - 1) ? 0.72 : 1;
        spots.push({ l, c, u, v }); uv.push((c.width * u) / 0.6 + k * 0.37, (c.height * v) / 0.6); color.push(...times(c.tint, band * (0.93 + 0.07 * Math.sin(u * 9 + v * 4 + k))));
        if (i < nu && j < nv) { const a = base + j * (nu + 1) + i; index.push(a, a + nu + 1, a + 1, a + 1, a + nu + 1, a + nu + 2); }
      }
    }
  }));
  const geometry = new THREE.BufferGeometry(), position = new Float32Array(spots.length * 3);
  geometry.setAttribute("position", new THREE.BufferAttribute(position, 3)); geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); geometry.setAttribute("color", new THREE.Float32BufferAttribute(color, 3)); geometry.setIndex(index);
  const object = new THREE.Mesh(geometry, material), ways = new Map(lines.map((l) => { const long = Math.hypot(l.to[0] - l.from[0], l.to[2] - l.from[2]); return [l, { long, x: (l.to[0] - l.from[0]) / long, z: (l.to[2] - l.from[2]) / long }]; }));
  object.name = "washing"; object.castShadow = object.receiveShadow = true; object.frustumCulled = false;
  const sample = (time: number, strength = 3) => {
    spots.forEach(({ l, c, u, v }, i) => {
      const { long, x, z } = ways.get(l)!, [across, down, out] = cloth(c, u, v, time, strength), t = (c.at + across) / long;
      position[i * 3] = l.from[0] + x * (c.at + across) - z * out; position[i * 3 + 1] = l.from[1] + (l.to[1] - l.from[1]) * t - sag(t, long) - down; position[i * 3 + 2] = l.from[2] + z * (c.at + across) + x * out;
    });
    geometry.attributes.position.needsUpdate = true;
    geometry.computeVertexNormals();
  };
  sample(0);
  return { object, sample };
}

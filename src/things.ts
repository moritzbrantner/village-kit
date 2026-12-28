// What stands in streets and yards, cut from the same finishes as the houses.
import * as THREE from "three";
import { cloth, sag, type Cloth, type Sign } from "./life.ts";
import { noise3 } from "./noise.ts";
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
  pots(b: Batch, o: V3, turn: number) {
    const p = place(o, turn);
    for (const [x, z, s, c] of [[-0.3, 0, 1, "#cf4f3f"], [0.08, 0.1, 0.75, "#f0e6da"], [0.38, -0.03, 0.9, "#d983a0"]] as const) {
      const at = p.at(x, 0, z), sides = b.detail > 1 ? 14 : 8, k = 0.9 + 0.2 * b.random(), clay: Tint = [0.5 * k, 0.21 * k, 0.11 * k], up = (y: number) => vec.add(at, UP, y * s);
      b.log("leaf", at, up(0.25), 0.095 * s, { taper: 1.36, sides, tint: clay, ends: false }); b.log("leaf", up(0.24), up(0.3), 0.143 * s, { taper: 1.04, sides, tint: times(clay, 1.08), ends: false });
      b.face("leaf", Array.from({ length: sides }, (_, i): V3 => { const a = (-i / sides) * Math.PI * 2; return vec.add(up(0.28), [Math.cos(a), 0, Math.sin(a)], 0.142 * s); }), Array.from({ length: sides }, () => [0.5, 0.5] as const), [0.07, 0.045, 0.03]);
      leaves(b, up(0.43), 0.19 * s, 110, hex(c), 0.16, 0.8);
    }
  },
  bush(b: Batch, o: V3) { const s = 0.7 + 0.5 * b.random(), c = ["#d8c4d8", "#e9e2c9", "#d07a8c", "#8f6fb0"][Math.floor(b.random() * 4)]; for (let i = 0; i < 5; i++) leaves(b, vec.add(o, [(b.random() - 0.5) * 0.6 * s, (0.3 + 0.35 * b.random()) * s, (b.random() - 0.5) * 0.6 * s]), 0.34 * s, 120, hex(c), 0.12); },
  wood(b: Batch, o: V3, turn: number) {
    const p = place(o, turn), rows = 7, n = b.detail ? 13 : 8, w = 1.9 / n;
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
  /** Hay round a pole, combed down so that rain runs off. */
  haystack(b: Batch, o: V3, turn: number) {
    const n = b.detail > 1 ? 22 : 10, rows = b.detail > 1 ? 11 : 6, high = 2.15, seed = b.random() * 90, r = (t: number) => 1.02 * Math.sqrt(Math.max(0, 1 - t ** 1.75)) * (0.86 + 0.2 * Math.sin(Math.min(1, t * 2.4) * Math.PI * 0.62));
    const at = (i: number, t: number): V3 => { const a = turn + (i / n) * Math.PI * 2, k = r(t) * (1 + 0.09 * (noise3(Math.cos(a) * 1.6 + seed, t * 3, Math.sin(a) * 1.6, 81) - 0.5)); return [o[0] + Math.cos(a) * k, o[1] + high * t - 0.05, o[2] - Math.sin(a) * k]; }, tone = (i: number, t: number): Tint => times([0.44, 0.33, 0.145], 0.62 + 0.5 * noise3((i % n) * 1.9, t * 2.2, seed, 82) + 0.2 * t);
    b.log("board", [o[0], o[1] + high - 0.3, o[2]], [o[0], o[1] + high + 0.32, o[2]], 0.035, { tint: wood(b, 0.5, 0.7) });
    for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) { const t0 = j / rows, t1 = (j + 1) / rows, q = [at(i, t0), at(i + 1, t0), at(i + 1, t1), at(i, t1)], out = (k: V3, t: number): V3 => vec.unit([k[0] - o[0], 0.25 + t * 1.3, k[2] - o[2]]); b.face("leaf", t1 >= 1 ? q.slice(0, 3) : q, (t1 >= 1 ? [0, 1, 2] : [0, 1, 2, 3]).map(() => [0.5, 0.5] as const), t1 >= 1 ? [tone(i, t0), tone(i + 1, t0), tone(i, t1)] : [tone(i, t0), tone(i + 1, t0), tone(i + 1, t1), tone(i, t1)], q.map((k, e) => out(k, e < 2 ? t0 : t1)).slice(0, t1 >= 1 ? 3 : 4)); }
    for (let i = 0; i < (b.detail > 1 ? 760 : b.detail ? 150 : 0); i++) {
      const q = b.random, t = q() ** 1.2 * 0.95, u = q() * n, p0 = at(u, t), p1 = at(u + (q() - 0.5) * 0.5, Math.max(0.005, t - 0.11 - 0.09 * q())), way = vec.unit([p0[0] - o[0], 0.3, p0[2] - o[2]]), side = vec.unit(vec.cross(vec.sub(p1, p0), way)), w = (b.detail > 1 ? 0.009 : 0.022) * (0.6 + 0.8 * q()), k = 0.55 + 0.75 * q(), a = vec.add(p0, way, 0.004), e = vec.add(p1, way, 0.03 + 0.05 * q() ** 2);
      b.face("leaf", [vec.add(a, side, -w), vec.add(a, side, w), vec.add(e, side, w * 0.4), vec.add(e, side, -w * 0.4)], [0, 1, 2, 3].map(() => [0.5, 0.5] as const), [0.56 * k, 0.42 * k, 0.18 * k], way);
    }
  },
  trough(b: Batch, o: V3, turn: number) {
    const p = place(o, turn), long = 1.7;
    for (const x of [-0.6, 0.6]) b.beam("board", p.at(x, 0.05, -0.3), p.at(x, 0.05, 0.3), 0.12, 0.12, { tint: wood(b, 0.5, 0.7) });
    for (const z of [-1, 1]) for (const y of [0, 1]) b.block("board", p.at(0, 0.21 + y * 0.19, z * (0.2 + y * 0.035)), [long, 0.185, 0.04], p.x, vec.unit(vec.add(UP, p.z, z * 0.19)), { tint: wood(b, 0.55, 0.85), loose: 0.006 });
    for (const x of [-1, 1]) b.block("board", p.at(x * (long / 2 - 0.09), 0.3, 0), [0.04, 0.36, 0.42], p.x, UP, { tint: wood(b, 0.6, 0.85) });
    b.block("board", p.at(0, 0.13, 0), [long - 0.1, 0.03, 0.38], p.x, UP, { tint: wood(b, 0.4, 0.6) });
    for (const x of [-0.42, 0.42]) for (const z of [-1, 1]) b.beam("iron", p.at(x, 0.12, z * 0.21), p.at(x, 0.5, z * 0.265), 0.045, 0.012, { up: vec.add([0, 0, 0], p.z, z), bevel: 0 });
    const w = long / 2 - 0.11; b.face("glass", [p.at(-w, 0.42, 0.2), p.at(w, 0.42, 0.2), p.at(w, 0.42, -0.2), p.at(-w, 0.42, -0.2)], [[0, 0], [1, 0], [1, 0.3], [0, 0.3]], [1, 1, 1], UP, [0, 0]);
  },
  /** A block with an axe in it, and what was split last. */
  chopping(b: Batch, o: V3, turn: number) {
    const p = place(o, turn), top = 0.52;
    b.log("board", p.at(0, -0.05, 0), p.at(0, top, 0), 0.25, { sides: b.detail > 1 ? 16 : 9, taper: 0.95, rough: 0.01, tint: [0.62, 0.52, 0.42] });
    const edge = p.at(0.02, top - 0.035, 0), helve = vec.unit(vec.add(vec.add([0, 0, 0], p.x, 0.78), UP, 0.62)), down = vec.unit(vec.cross(p.z, helve)), low = vec.dot(down, UP) > 0 ? vec.add([0, 0, 0], down, -1) : down, eye = vec.add(edge, low, -0.15);
    b.beam("board", vec.add(eye, helve, -0.05), vec.add(eye, helve, 0.66), 0.03, 0.04, { tint: [0.95, 0.8, 0.6], up: low });
    b.block("iron", vec.add(eye, low, 0.0), [0.085, 0.09, 0.05], helve, low, { tint: [1.2, 1.2, 1.25] });
    // The bit is a wedge that grows wider towards its edge.
    for (const z of [-1, 1]) { const q = (h: number, l: number, t: number): V3 => vec.add(vec.add(vec.add(eye, helve, h), low, l), p.z, z * t), f = [q(-0.04, 0.04, 0.024), q(0.04, 0.04, 0.024), q(0.085, 0.16, 0.001), q(-0.075, 0.16, 0.001)]; b.face("iron", z * vec.dot(vec.cross(helve, low), p.z) > 0 ? f : [...f].reverse(), [[0, 0], [0.1, 0], [0.1, 0.1], [0, 0.1]], [1.7, 1.7, 1.75], vec.add([0, 0, 0], p.z, z)); }
    for (let i = 0; i < 7; i++) { const a = 2.2 + i * 0.62 + b.random() * 0.4, d = 0.42 + 0.2 * b.random(), t = b.random() * 3, c = p.at(Math.cos(a) * d, 0.055, Math.sin(a) * d), way: V3 = [Math.cos(t) * 0.17, 0, Math.sin(t) * 0.17]; b.log("board", vec.add(c, way, -1), vec.add(c, way), 0.065 + 0.02 * b.random(), { sides: 4, tint: wood(b, 0.85, 1.05) }); }
  },
  /** Two wheels with spokes, a tray and two shafts that rest on the ground. */
  cart(b: Batch, o: V3, turn: number) {
    const p = place(o, turn), R = 0.46, tip = (x: number, y: number): [number, number] => [x, R + 0.1 + y - (x) * 0.16], at = (x: number, y: number, z: number): V3 => { const [u, v] = tip(x, y); return p.at(u, v, z); }, way = vec.unit(vec.sub(at(1, 0, 0), at(0, 0, 0))), over = vec.unit(vec.cross(p.z, way));
    for (const z of [-1, 1]) b.beam("board", at(-0.62, 0, z * 0.31), at(1.62, 0, z * 0.31), 0.06, 0.075, { tint: wood(b, 0.55, 0.75), rough: 0.004 });
    for (let i = 0; i < 5; i++) b.block("board", at(0.02, 0.055, -0.3 + i * 0.15), [1.22, 0.028, 0.143], way, over, { tint: wood(b, 0.55, 0.85), bevel: 0.004 });
    for (const z of [-1, 1]) for (const y of [0, 1]) b.block("board", at(0.02, 0.135 + y * 0.138, z * 0.37), [1.24, 0.135, 0.026], way, over, { tint: wood(b, 0.55, 0.85), bevel: 0.004 });
    for (const x of [-1, 1]) for (const y of [0, 1]) b.block("board", at(0.02 + x * 0.61, 0.135 + y * 0.138, 0), [0.026, 0.135, 0.72], way, over, { tint: wood(b, 0.55, 0.85), bevel: 0.004 });
    for (const x of [-0.42, 0.46]) for (const z of [-1, 1]) b.beam("board", at(x, 0.02, z * 0.395), at(x, 0.38, z * 0.395), 0.05, 0.03, { tint: wood(b, 0.5, 0.7) });
    b.beam("board", p.at(0, R, -0.52), p.at(0, R, 0.52), 0.07, 0.07, { tint: wood(b, 0.45, 0.6) });
    for (const z of [-1, 1]) {
      const c = p.at(0, R, z * 0.5), n = b.detail > 1 ? 20 : 12, on = (a: number, r: number, e = 0): V3 => vec.add(vec.add(vec.add(c, p.x, Math.cos(a) * r), UP, Math.sin(a) * r), p.z, e), start = b.random();
      b.log("board", vec.add(c, p.z, -0.075), vec.add(c, p.z, 0.075), 0.07, { sides: b.detail > 1 ? 12 : 6, tint: wood(b, 0.5, 0.7) });
      for (let i = 0; i < 10; i++) { const a = start + (i / 10) * Math.PI * 2; b.beam("board", on(a, 0.05), on(a, R - 0.05), 0.036, 0.026, { tint: wood(b, 0.6, 0.85), up: p.z }); }
      for (let i = 0; i < n; i++) {
        const a0 = start + (i / n) * Math.PI * 2, a1 = start + ((i + 1) / n) * Math.PI * 2, t = times([0.72, 0.66, 0.58], i % 4 < 2 ? 1 : 0.9), q = (r: number, e: number) => [on(a0, r, e), on(a1, r, e)] as const, u = [[i * 0.14, 0], [i * 0.14 + 0.14, 0], [i * 0.14 + 0.14, 0.07], [i * 0.14, 0.07]] as const, m = (a0 + a1) / 2, out = vec.sub(on(m, 1), on(m, 0));
        const [i0, i1] = q(R - 0.075, 0.028), [o0, o1] = q(R - 0.012, 0.028), [j0, j1] = q(R - 0.075, -0.028), [e0, e1] = q(R - 0.012, -0.028);
        b.face("board", [o0, o1, i1, i0], u, t, p.z); b.face("board", [e1, e0, j0, j1], u, t, vec.add([0, 0, 0], p.z, -1)); b.face("board", [i0, i1, j1, j0], u, times(t, 0.7), vec.add([0, 0, 0], out, -1));
        const [t0, t1] = q(R, 0.03), [k0, k1] = q(R, -0.03); b.face("iron", [k0, k1, t1, t0], u, [1.3, 1.25, 1.2], out); b.face("iron", [t0, t1, o1, o0], u, [1.2, 1.15, 1.1], p.z); b.face("iron", [k1, k0, e0, e1], u, [1.2, 1.15, 1.1], vec.add([0, 0, 0], p.z, -1));
      }
      b.log("iron", vec.add(c, p.z, z * 0.075), vec.add(c, p.z, z * 0.1), 0.03, { sides: 8, tint: [1.3, 1.3, 1.3] });
    }
  },
  /** Boards round dug earth, and a crop in rows. */
  "bed-cabbage"(b: Batch, o: V3, turn: number) { const p = bed(b, o, turn); for (let i = 0; i < 5; i++) for (const z of [-1, 1]) cabbage(b, p.at(-0.84 + i * 0.42 + 0.05 * b.random(), 0.2, z * 0.2 + 0.03 * b.random()), 0.85 + 0.3 * b.random()); },
  "bed-leek"(b: Batch, o: V3, turn: number) { const p = bed(b, o, turn); for (let i = 0; i < 12; i++) for (const z of [-1, 0, 1]) leek(b, p.at(-0.95 + i * 0.172 + 0.03 * b.random(), 0.19, z * 0.24 + 0.03 * b.random()), 0.8 + 0.4 * b.random()); },
  "bed-beans"(b: Batch, o: V3, turn: number) { const p = bed(b, o, turn); for (let i = 0; i < 5; i++) { const x = -0.84 + i * 0.42, tops = p.at(x, 1.78, 0); for (const z of [-1, 1]) beans(b, p.at(x, 0.14, z * 0.27), vec.add(tops, p.z, z * -0.05), 0.75 + 0.25 * b.random()); } b.log("board", p.at(-1.0, 1.7, 0), p.at(1.0, 1.72, 0), 0.014, { sides: 5, tint: wood(b, 0.6, 0.8) }); },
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
const flat4 = [0, 1, 2, 3].map(() => [0.5, 0.5] as const);
/** One leaf: folded along its rib, pointed, and bent down by its own weight. */
function leaf(b: Batch, from: V3, way: V3, up: V3, long: number, wide: number, tint: Tint, droop = 0.35, fold = 0.3) {
  const side = vec.unit(vec.cross(way, up)), lift = vec.unit(vec.cross(side, way)), rib = (t: number) => vec.add(vec.add(from, way, long * t), lift, -droop * long * t * t), edge = (t: number, w: number, s: number) => vec.add(vec.add(rib(t), side, s * w * wide), lift, fold * w * wide), pale = times(tint, 1.25), dark = times(tint, 0.72), fine = b.detail > 1 && long > 0.09;
  for (const s of [1, -1]) {
    const n = vec.unit(vec.add(lift, side, -s * fold)), put = (points: V3[], tints: Tint[]) => b.face("leaf", s > 0 ? points : [...points].reverse(), flat4.slice(0, points.length), s > 0 ? tints : [...tints].reverse(), n);
    if (fine) { put([rib(0), edge(0.3, 0.5, s), rib(0.45)], [dark, tint, dark]); put([rib(0.45), edge(0.3, 0.5, s), edge(0.68, 0.42, s), rib(0.8)], [dark, tint, pale, tint]); put([rib(0.8), edge(0.68, 0.42, s), rib(1)], [tint, pale, pale]); } else put([rib(0), edge(0.42, 0.5, s), rib(1)], [dark, tint, pale]);
  }
}
/** Five petals round a yellow eye. */
function blossom(b: Batch, c: V3, out: V3, size: number, tint: Tint) {
  const x = vec.unit(vec.cross(Math.abs(out[1]) > 0.9 ? [1, 0, 0] : UP, out)), y = vec.cross(out, x), at = (a: number, r: number, h: number) => vec.add(vec.add(vec.add(c, x, Math.cos(a) * r * size), y, Math.sin(a) * r * size), out, h * size), turn = b.random() * 6, n = b.detail > 1 ? 5 : 1;
  if (n === 1) { b.face("leaf", [0, 1, 2, 3].map((i) => at(turn + i * 1.571, 0.85, 0.1)), flat4, tint, out); return; }
  for (let i = 0; i < n; i++) { const a = turn + (i / n) * Math.PI * 2; b.face("leaf", [at(a, 0.1, 0), at(a - 0.52, 0.72, 0.2), at(a, 1, 0.12), at(a + 0.52, 0.72, 0.2)], flat4, [times(tint, 0.7), tint, times(tint, 1.1), tint], out); }
  b.face("leaf", [0, 1, 2, 3].map((i) => at(i * 1.571, 0.2, 0.16)), flat4, [0.62, 0.42, 0.08], out);
}
/** A round plant: leaves on every side, the lower ones in shade, and flowers where light falls. */
function leaves(b: Batch, c: V3, r: number, n: number, bloom: Tint, share = 0.2, flat = 1) {
  const count = b.detail > 1 ? n : Math.round(n / 2.2), big = b.detail > 1 ? 1 : 1.45;
  for (let i = 0; i < count; i++) {
    const q = b.random, d = vec.unit([q() - 0.5, (q() - 0.3) * 0.9, q() - 0.5]), k = q() ** 0.6, p = vec.add(c, [d[0], d[1] * flat, d[2]], r * (0.35 + 0.5 * k)), light = (0.45 + 0.55 * k) * (0.7 + 0.45 * Math.max(0, d[1])) * (0.8 + 0.4 * q());
    if (q() < share && d[1] > 0) { blossom(b, vec.add(c, [d[0], d[1] * flat, d[2]], r * 1.03), vec.unit(vec.add(d, UP, 0.4)), r * 0.16 * big, times(bloom, 0.75 + 0.35 * q())); continue; }
    const way = vec.unit([d[0] + (q() - 0.5) * 0.9, d[1] * 0.6 + (q() - 0.4) * 0.5, d[2] + (q() - 0.5) * 0.9]), up = vec.unit(vec.add(d, UP, 0.9));
    if (Math.abs(vec.dot(way, up)) > 0.96) continue;
    leaf(b, p, way, up, r * (0.36 + 0.2 * q()) * big, r * (0.24 + 0.1 * q()) * big, times([0.15 + 0.05 * q(), 0.26, 0.07], light * 1.15));
  }
}
function bed(b: Batch, o: V3, turn: number): Place {
  const p = place(o, turn), w = 2.3, d = 0.86, nx = b.detail > 1 ? 26 : 8, nz = b.detail > 1 ? 10 : 4, seed = b.random() * 50;
  for (const z of [-1, 1]) for (const y of [-1, 0, 1]) b.block("board", p.at(0, 0.03 + y * 0.135, (z * d) / 2), [w, 0.13, 0.035], p.x, UP, { tint: wood(b, 0.5, 0.8), loose: 0.006 });
  for (const x of [-1, 1]) { for (const y of [-1, 0, 1]) b.block("board", p.at((x * w) / 2, 0.03 + y * 0.135, 0), [0.035, 0.13, d], p.x, UP, { tint: wood(b, 0.5, 0.8) }); for (const z of [-1, 1]) b.beam("board", p.at(x * (w / 2 - 0.05), -0.16, z * (d / 2 - 0.05)), p.at(x * (w / 2 - 0.05), 0.29, z * (d / 2 - 0.05)), 0.06, 0.06, { tint: wood(b, 0.45, 0.65) }); }
  const at = (i: number, j: number): V3 => { const x = (i / nx - 0.5) * (w - 0.03), z = (j / nz - 0.5) * (d - 0.03); return p.at(x, 0.165 + 0.035 * Math.cos(z * 24) * (b.detail > 1 ? 1 : 0.2) + (b.detail > 1 ? 0.05 : 0.02) * (noise3(x * 9 + seed, 1, z * 9, 83) - 0.5), z); }, tone = (i: number, j: number): Tint => times([0.095, 0.062, 0.04], 0.65 + 0.75 * noise3(i * 1.7 + seed, 2, j * 1.7, 84));
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) b.face("leaf", [at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)], flat4, [tone(i, j), tone(i, j + 1), tone(i + 1, j + 1), tone(i + 1, j)]);
  return p;
}
/** Loose outer leaves that lie open, and tighter ones round the head. */
function cabbage(b: Batch, o: V3, s: number) {
  const q = b.random, start = q() * 6;
  ball(b, vec.add(o, UP, 0.075 * s), 0.085 * s, [0.3, 0.42, 0.17]);
  for (const [n, rise, long, wide, tint] of [[7, 0.32, 0.23, 0.21, [0.13, 0.25, 0.15]], [5, 0.85, 0.17, 0.17, [0.2, 0.34, 0.17]], [4, 1.7, 0.135, 0.14, [0.28, 0.42, 0.19]]] as const) for (let i = 0; i < n; i++) { const a = start + rise * 3 + (i / n) * Math.PI * 2 + 0.3 * q(), out: V3 = [Math.cos(a), 0, Math.sin(a)], way = vec.unit(vec.add(out, UP, rise)); leaf(b, vec.add(o, out, 0.025), way, vec.unit(vec.add(UP, out, -rise)), long * s * (0.9 + 0.2 * q()), wide * s, times(tint, 0.85 + 0.35 * q()), rise > 1 ? -0.45 : 0.25, 0.45); }
}
/** A white shaft and a fan of long leaves that fold over. */
function leek(b: Batch, o: V3, s: number) {
  const q = b.random, a = q() * 3, n = b.detail > 1 ? 6 : 4;
  b.log("leaf", vec.add(o, UP, -0.02), vec.add(o, UP, 0.09 * s), 0.014 * s, { sides: b.detail > 1 ? 7 : 4, ends: false, tint: [0.55, 0.6, 0.42] });
  for (let i = 0; i < n; i++) { const e = i % 2 ? 1 : -1, t = 0.25 + 0.75 * (i / n), out: V3 = [Math.cos(a + 0.3 * q()) * e, 0, Math.sin(a + 0.3 * q()) * e], way = vec.unit(vec.add(vec.add([0, 0, 0], out, 0.75 * (1.15 - t)), UP, 1)); leaf(b, vec.add(o, UP, 0.07 * s), way, vec.unit(vec.add(UP, out, -1.2)), (0.24 + 0.12 * q()) * s, 0.034 * s, times([0.12, 0.23, 0.12], 0.8 + 0.4 * q()), 0.5 + 0.4 * q(), 0.5); }
}
/** A pole with beans that climb round it. */
function beans(b: Batch, foot: V3, tip: V3, high: number) {
  const q = b.random, way = vec.unit(vec.sub(tip, foot)), long = vec.length(vec.sub(tip, foot)), x = vec.unit(vec.cross(way, [1, 0, 0.3])), y = vec.cross(way, x), n = b.detail > 1 ? 54 : 22;
  b.log("board", vec.add(foot, way, -0.15), vec.add(foot, way, long + 0.12), 0.014, { sides: 5, tint: wood(b, 0.6, 0.85) });
  for (let i = 0; i < n; i++) { const t = (i + q()) / n, a = t * 22 + q() * 2.4, out = vec.add(vec.add([0, 0, 0], x, Math.cos(a)), y, Math.sin(a)), at = vec.add(vec.add(foot, way, long * high * t), out, 0.03 + 0.03 * q()), size = (0.13 - 0.05 * t) * (0.75 + 0.5 * q()) * (b.detail > 1 ? 1 : 1.4); if (q() < 0.12) blossom(b, vec.add(at, out, 0.04), vec.unit(out), 0.022, [0.62, 0.12, 0.08]); else leaf(b, at, vec.unit(vec.add(out, UP, 0.15 - 0.6 * q())), vec.unit(vec.add(UP, out, 0.5)), size, size * 0.85, times([0.12 + 0.05 * q(), 0.25, 0.06], 0.7 + 0.5 * q()), 0.4); }
}

// ---- What moves

export type SignKind = "inn" | "shop" | "smithy";
export const signOf = (kind: SignKind): Sign => ({ length: kind === "inn" ? 0.46 : 0.4, damping: 0.42, push: kind === "inn" ? 0.62 : 0.8 });
/** The scroll over the arm of a sign, as distance from the wall and height. It leaves the strap on the wall, lies down on the arm and rolls up. */
export const scroll: [number, number][] = [
  ...Array.from({ length: 8 }, (_, i): [number, number] => { const t = i / 8, a = (1 - t) ** 2, b = 2 * t * (1 - t), c = t * t; return [0.02 * a + 0.06 * b + 0.56 * c, 0.52 * a + 0.325 * b + 0.325 * c]; }),
  ...Array.from({ length: 19 }, (_, i): [number, number] => { const t = i / 18, r = 0.082 * (1 - 0.72 * t), a = -Math.PI / 2 + t * Math.PI * 2.7; return [0.56 + Math.cos(a) * r, 0.407 + Math.sin(a) * r]; }),
];
/** The iron arm of a sign, on a wall that looks along +z of its turn. Returns the hook. */
export function arm(b: Batch, o: V3, turn: number): V3 {
  const p = place(o, turn);
  b.beam("iron", p.at(0, -0.12, 0.02), p.at(0, 0.54, 0.02), 0.05, 0.02); b.beam("iron", p.at(0, 0.3, 0), p.at(0, 0.3, 1.02), 0.03, 0.035); b.beam("iron", p.at(0, -0.06, 0.02), p.at(0, 0.28, 0.55), 0.022, 0.025);
  for (let i = 0; i + 1 < scroll.length; i++) { const [[z, y], [z1, y1]] = [scroll[i], scroll[i + 1]]; b.beam("iron", p.at(0, y, z), p.at(0, y1, z1), 0.018, 0.016, { bevel: 0 }); }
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

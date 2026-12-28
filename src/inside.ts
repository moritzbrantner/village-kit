// What is inside: floors, partitions, stairs and hearths, and the chimneys that rise from them.
import { type Batch, type Tint, times, type V3, vec, white } from "./mesh.ts";
import type { Layout, Partition } from "./rooms.ts";
import { area, clip, type Point, type Shape, steps, tiled } from "./shape.ts";
import type { Role } from "./styles.ts";
import type { Dressing } from "./walls.ts";

const UP: V3 = [0, 1, 0];
/** Four upright faces and a top, for a flue or a breast. */
function shaft(b: Batch, role: Role, x: number, z: number, wx: number, wz: number, y0: number, y1: number, tint: Tint = white, lid = true) {
  const s = b.span[role], p: Point[] = [[x - wx / 2, z + wz / 2], [x + wx / 2, z + wz / 2], [x + wx / 2, z - wz / 2], [x - wx / 2, z - wz / 2]], n = Math.max(1, Math.round((y1 - y0) / (b.detail ? 0.6 : 4)));
  p.forEach((a, i) => { const c = p[(i + 1) % 4], l = Math.hypot(c[0] - a[0], c[1] - a[1]); for (let k = 0; k < n; k++) { const v0 = y0 + ((y1 - y0) * k) / n, v1 = y0 + ((y1 - y0) * (k + 1)) / n; b.face(role, [[a[0], v0, a[1]], [c[0], v0, c[1]], [c[0], v1, c[1]], [a[0], v1, a[1]]], [[i * 0.7, v0 / s], [i * 0.7 + l / s, v0 / s], [i * 0.7 + l / s, v1 / s], [i * 0.7, v1 / s]], tint); } });
  if (lid) b.face(role, p.map(([a, c]): V3 => [a, y1, c]), p.map(([a, c]) => [a / s, c / s] as const), times(tint, 0.8));
}
export type Flue = { id: string; /** The mouth of the chimney, where the smoke leaves. */ at: V3 };
/** The part of each chimney that stands above the roof. */
export function stacks(d: Dressing): Flue[] {
  const { layout: l, roof: b } = d, { style, plan: p } = l;
  return l.hearths.map((h, i) => {
    const wx = Math.abs(h.way[0]) > 0.5 ? h.flue[0] : h.flue[1], wz = Math.abs(h.way[0]) > 0.5 ? h.flue[1] : h.flue[0], [x, z] = h.at, tint: Tint = style.build === "stone" ? d.tint : white;
    const low = Math.min(...[-1, 1].flatMap((a) => [-1, 1].map((c) => { const y = p.roof(x + (a * wx) / 2, z + (c * wz) / 2); return Number.isFinite(y) ? y : p.ranges[0].eave; }))), top = h.top;
    shaft(b, "stack", x, z, wx, wz, d.shell ? low - 0.4 : p.storeys * p.storey, top - 0.3, tint, false);
    // Courses step out below the crown and throw the rain clear.
    shaft(b, "stack", x, z, wx + 0.1, wz + 0.1, top - 0.34, top - 0.22, tint);
    under(b, x, z, wx + 0.1, wz + 0.1, top - 0.34);
    shaft(b, "stack", x, z, wx + 0.2, wz + 0.2, top - 0.22, top - 0.08, tint);
    under(b, x, z, wx + 0.2, wz + 0.2, top - 0.22);
    shaft(b, "stack", x, z, wx + 0.06, wz + 0.06, top - 0.08, top, times(tint, 0.9));
    // A skirt of stones where the roof meets the stack.
    if (b.detail) { const sx = wx / 2 + 0.05, sz = wz / 2 + 0.05, thick = style.cover === "thatch" ? 0.45 : style.cover === "turf" ? 0.24 : 0.07, y = (a: number, c: number) => p.roof(x + a, z + c) + thick; for (const [a0, c0, a1, c1] of [[-sx, -sz, sx, -sz], [sx, -sz, sx, sz], [sx, sz, -sx, sz], [-sx, sz, -sx, -sz]]) { const m = p.roof(x + (a0 + a1) / 2, z + (c0 + c1) / 2) + thick, q = [y(a0, c0), y(a1, c1)]; if (![m, ...q].every(Number.isFinite)) continue; const mid: V3 = [x + (a0 + a1) / 2, Math.max(m, Math.min(...q)), z + (c0 + c1) / 2]; for (const [e, s] of [[[x + a0, q[0], z + c0], mid], [mid, [x + a1, q[1], z + c1]]] as [V3, V3][]) b.beam("base", e, s, 0.12, 0.1, { bevel: 0.02, tint: [0.8, 0.79, 0.76] }); } }
    let mouth = top;
    if (style.id === "hansa" || style.id === "dale") {
      const n = b.detail ? 2 : 0, alongX = wx > wz;
      for (let k = 0; k < n; k++) { const o = (k - (n - 1) / 2) * 0.36, px = x + (alongX ? o : 0), pz = z + (alongX ? 0 : o); b.log(style.id === "hansa" ? "cover" : "stack", [px, top - 0.02, pz], [px, top + 0.38, pz], 0.125, { taper: 0.84, sides: b.detail > 1 ? 12 : 7, tint: [0.95, 0.9, 0.85] }); b.log("iron", [px, top + 0.36, pz], [px, top + 0.385, pz], 0.09, { sides: 8 }); }
      mouth += 0.38;
    } else if (style.id === "fjord" && b.detail) for (const [a, c] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) b.block("stack", [x + a * (wx / 2 - 0.06), top + 0.1, z + c * (wz / 2 - 0.06)], [0.14, 0.22, 0.14], [1, 0, 0], UP);
    if (style.id === "fjord" && b.detail) { b.block("block", [x, top + 0.24, z], [wx + 0.24, 0.07, wz + 0.24], [1, 0, 0], UP, { loose: 0.03 }); mouth += 0.12; }
    if (style.id === "weald" || style.id === "fjord") b.block("iron", [x, top + 0.002, z], [wx - 0.24, 0.012, wz - 0.24], [1, 0, 0], UP, { bevel: 0, tint: [0.2, 0.2, 0.2] });
    return { id: `flue${i}`, at: [x, mouth, z] };
  });
}
const under = (b: Batch, x: number, z: number, wx: number, wz: number, y: number) => b.face("stack", ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([a, c]): V3 => [x + (a * wx) / 2, y, z + (c * wz) / 2]), [[0, 0], [0.3, 0], [0.3, 0.3], [0, 0.3]], [0.5, 0.5, 0.5]);

const boxRing = (b: { x0: number; z0: number; x1: number; z1: number }): Point[] => [[b.x0, b.z0], [b.x1, b.z0], [b.x1, b.z1], [b.x0, b.z1]];
export function rooms(d: Dressing) {
  const { layout: l } = d, { plan: p, style } = l, most = Math.max(...p.ranges.map((r) => r.walls.length));
  for (let s = 0; s <= most; s++) {
    const plan = p.floor(Math.min(s, most - 1)), b = s ? d.storey(s - 1) : d.storey(0), y = s * p.storey, wells = [...l.stairs.filter((q) => Number(q.to.split(".")[0]) === s).map((q) => boxRing(q.well)), ...l.hearths.filter((h) => h.storeys >= s && s).map((h) => { const wx = Math.abs(h.way[0]) > 0.5 ? h.flue[0] : h.flue[1], wz = Math.abs(h.way[0]) > 0.5 ? h.flue[1] : h.flue[0]; return boxRing({ x0: h.at[0] - wx / 2, x1: h.at[0] + wx / 2, z0: h.at[1] - wz / 2, z1: h.at[1] + wz / 2 }); })];
    if ((l.use === "church" || l.use === "barn") && s) continue;
    const whole: Shape = plan.map((r) => [r]), shape = wells.length ? clip.difference(whole, ...wells.map((r) => [r] as [Point[]])) : whole, role: Role = s ? "board" : style.build === "frame" || style.build === "log" ? "board" : "block";
    // Boards, a hand and a half wide.
    const us = steps(-20, 20, role === "board" ? 40 : 0.8), vs = steps(-20, 20, role === "board" ? 0.24 : 0.8);
    for (const cell of tiled(shape, us, vs)) {
      const loop = area(cell) < 0 ? cell : [...cell].reverse(), row = Math.floor((loop.reduce((n, c) => n + c[1], 0) / loop.length) / 0.24), k = 0.8 + 0.28 * (((row * 0.618) % 1 + 1) % 1), t = b.span[role];
      const uv = (c: Point) => [c[0] / t + (((row * 0.37) % 1) + 1), c[1] / t] as const;
      b.face(role, loop.map(([x, z]): V3 => [x, y + 0.004, z]), loop.map(uv), role === "board" ? [k, k * 0.96, k * 0.9] : [0.8, 0.78, 0.74]);
      if (s) { const down = [...loop].reverse(); b.face("board", down.map(([x, z]): V3 => [x, y - 0.03, z]), down.map(uv), [k * 0.8, k * 0.74, k * 0.68]); }
    }
    for (const q of l.stairs.filter((v) => Number(v.to.split(".")[0]) === s)) { const w = q.well, tint: Tint = [0.7, 0.62, 0.54]; for (const [a, c] of [[[w.x0, w.z0], [w.x1, w.z0]], [[w.x1, w.z0], [w.x1, w.z1]], [[w.x1, w.z1], [w.x0, w.z1]], [[w.x0, w.z1], [w.x0, w.z0]]] as [Point, Point][]) b.beam("board", [a[0], y - 0.1, a[1]], [c[0], y - 0.1, c[1]], 0.04, 0.22, { tint }); }
  }
  for (const q of l.partitions) partition(d, d.storey(q.storey), q);
  for (const s of l.stairs) stair(d, s);
  for (const h of l.hearths) hearth(d, h);
}
function partition(d: Dressing, b: Batch, q: Partition) {
  const { plan: p, style } = d.layout, l = Math.hypot(q.b[0] - q.a[0], q.b[1] - q.a[1]), a: V3 = [(q.b[0] - q.a[0]) / l, 0, (q.b[1] - q.a[1]) / l], n: V3 = [-a[2], 0, a[0]], y0 = q.storey * p.storey, y1 = y0 + p.storey - 0.03, at = (u: number, v: number, o: number): V3 => vec.add(vec.add([q.a[0], v, q.a[1]], a, u), n, o), role: Role = style.build === "log" ? "board" : "inner", through = d.layout.links.some((k) => k.kind === "door" && k.wide === 0.9 && Math.abs(k.at[1] - y0) < 0.01 && d.layout.plan.ranges[q.range].id > 0 && Math.hypot(k.at[0] - at(q.door?.u ?? 0, 0, 0)[0], k.at[2] - at(q.door?.u ?? 0, 0, 0)[2]) < 0.05), t = through ? style.wall / 2 : 0.05, s = b.span[role];
  const doors: Point[][] = q.door ? [[[q.door.u - q.door.wide / 2, y0 - 1], [q.door.u + q.door.wide / 2, y0 - 1], [q.door.u + q.door.wide / 2, y0 + 1.95], [q.door.u - q.door.wide / 2, y0 + 1.95]]] : [], face: Shape = clip.difference([[[0, y0], [l, y0], [l, y1], [0, y1]]], ...doors.map((r) => [r] as [Point[]]));
  for (const side of [1, -1]) for (const cell of tiled(face, steps(0, l, 0.9), steps(y0, y1, 0.9))) { const loop = (area(cell) > 0) === side > 0 ? cell : [...cell].reverse(); b.face(role, loop.map(([u, v]) => at(u, v, side * t)), loop.map(([u, v]) => (role === "board" ? [v / s, u / s] : [u / s, v / s]) as [number, number]), [0.93, 0.9, 0.85]); }
  if (!q.door) return;
  const { u, wide } = q.door, tint: Tint = [0.85, 0.78, 0.7];
  for (const e of [-1, 1]) b.beam("timber", at(u + e * (wide / 2 + 0.05), y0, 0), at(u + e * (wide / 2 + 0.05), y0 + 2.05, 0), 0.12, 2 * t + 0.04, { up: n, tint });
  b.beam("timber", at(u - wide / 2 - 0.11, y0 + 2.01, 0), at(u + wide / 2 + 0.11, y0 + 2.01, 0), 2 * t + 0.04, 0.13, { tint });
}
function stair(d: Dressing, s: Layout["stairs"][number]) {
  const b = d.storey(Number(s.from.split(".")[0])), [x, y, z] = s.foot, w: V3 = [s.way[0], 0, s.way[1]], q: V3 = [-w[2], 0, w[0]], tint: Tint = [0.86, 0.78, 0.68], run = (s.risers - 1) * s.going, at = (r: number, h: number, o: number): V3 => vec.add(vec.add([x, y + h, z], w, r), q, o);
  for (let i = 1; i < s.risers; i++) { const k = 0.9 + 0.16 * b.random(); b.block("board", at(s.going * (i - 0.5) - 0.012, s.rise * i - 0.02, 0), [s.going + 0.03, 0.04, s.wide - 0.06], w, UP, { tint: times(tint, k), bevel: 0.008 }); b.block("board", at(s.going * (i - 1) + 0.012, s.rise * (i - 0.5) - 0.02, 0), [0.022, s.rise - 0.04, s.wide - 0.08], w, UP, { tint: times(tint, 0.7), bevel: 0 }); }
  for (const e of [-1, 1]) b.beam("board", at(-0.02, 0.04, e * (s.wide / 2 - 0.02)), at(run + s.going, s.rise * s.risers - 0.02, e * (s.wide / 2 - 0.02)), 0.045, 0.24, { tint: times(tint, 0.8) });
  // A rail on the open side.
  const room = d.layout.rooms.find((r) => r.id === s.from)!, open = Math.abs(w[0]) > 0.5 ? (z > (room.z0 + room.z1) / 2 ? -1 : 1) * Math.sign(q[2]) : (x > (room.x0 + room.x1) / 2 ? -1 : 1) * Math.sign(q[0]), o = open * (s.wide / 2 - 0.03);
  for (const [r, h] of [[0.05, 1.0], [run * 0.98, 0.95]]) b.beam("board", at(r, (r / s.going) * s.rise, o), at(r, (r / s.going) * s.rise + h, o), 0.07, 0.07, { tint });
  b.beam("board", at(0.05, 0.95, o), at(run * 0.98, (run * 0.98 / s.going) * s.rise + 0.9, o), 0.055, 0.075, { tint });
}
function hearth(d: Dressing, h: Layout["hearths"][number]) {
  const { style, plan: p } = d.layout, b = d.storey(0), w: V3 = [h.way[0], 0, h.way[1]], q: V3 = [-w[2], 0, w[0]], [x, z] = h.at, at = (r: number, y: number, o: number): V3 => vec.add(vec.add([x, y, z], w, r), q, o), half = h.wide / 2, f = h.flue[0] / 2, head = 1.25, tint: Tint = style.build === "stone" ? d.tint : white;
  for (const e of [-1, 1]) b.block("stack", at(0.05, head / 2, e * (half - 0.14)), [h.flue[0] + 0.1, head, 0.28], w, UP, { tint });
  b.block("stack", at(-f + 0.05, head / 2, 0), [0.1, head, h.wide], w, UP, { tint: [0.24, 0.2, 0.18] });
  b.beam("timber", at(f + 0.02, head + 0.1, -half - 0.08), at(f + 0.02, head + 0.1, half + 0.08), 0.22, 0.22);
  b.block("block", at(f * 0.6 + 0.12, 0.03, 0), [h.flue[0] + 0.5, 0.06, h.wide + 0.1], w, UP);
  // The hood narrows to the flue.
  const y0 = head + 0.2, y1 = p.storey - 0.03, ring = (y: number, ww: number, rr: number) => [at(-f, y, ww), at(rr, y, ww), at(rr, y, -ww), at(-f, y, -ww)], lo = ring(y0, half - 0.02, f + 0.06), hi = ring(y1, h.flue[1] / 2, f), role: Role = style.build === "log" ? "stack" : "inner", s = b.span[role];
  for (let i = 0; i < 3; i++) { const g = [lo[i], lo[i + 1], hi[i + 1], hi[i]]; b.face(role, g, [[0, y0 / s], [1 / s, y0 / s], [1 / s, y1 / s], [0, y1 / s]], [0.92, 0.88, 0.82]); }
  for (let k = 1; k < h.storeys; k++) shaft(d.storey(k), "stack", x, z, Math.abs(w[0]) > 0.5 ? h.flue[0] : h.flue[1], Math.abs(w[0]) > 0.5 ? h.flue[1] : h.flue[0], k * p.storey, (k + 1) * p.storey, tint, false);
  for (const [o, y, turn] of [[-0.16, 0.12, 0.3], [0.14, 0.12, -0.2], [0, 0.22, 0.1]]) b.log("board", at(0.05 + turn * 0.2, y, o - 0.2), at(0.05 - turn * 0.2, y, o + 0.22), 0.055, { tint: [0.35, 0.28, 0.22], sides: 7 });
}

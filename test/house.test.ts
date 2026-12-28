import { expect, test } from "bun:test";
import { house } from "../src/house.ts";
import { patches, plan } from "../src/plan.ts";
import { boxes, HEADROOM, onWall, stairBox, topAt } from "../src/rooms.ts";
import { areaOf, insideShape, union } from "../src/shape.ts";
import { plain, style } from "../src/styles.ts";
import { all, churches, shapes } from "./plans.ts";

test("the roof closes: its faces cover the whole plan once, and meet at one height", () => {
  for (const shape of shapes) for (const storeys of [1, 2]) for (const end of ["gable", "hip", "half"] as const) {
    const p = plan({ shape, width: 14, depth: 11, storeys, end, dormers: storeys - 1 }), list = patches(p), ground = union(p.ranges.map((r) => r.cover));
    if (storeys === 1) expect(Math.abs(list.reduce((n, q) => n + areaOf(q.shape), 0) - areaOf(ground))).toBeLessThan(0.02);
    for (let i = 0; i < 900; i++) {
      const x = -8 + ((i * 0.754877) % 1) * 16, z = -7 + ((i * 0.56984) % 1) * 14;
      if (!insideShape(ground, x, z)) continue;
      const here = list.filter((q) => insideShape(q.shape, x, z));
      expect(here.length).toBeGreaterThan(0);
      // Only the eaves of a dormer hang over another face.
      for (const q of here) if (here.length === 1 || q.range.kind === "dormer") expect(Math.abs(q.plane.a * x + q.plane.b * z + q.plane.c - p.roof(x, z))).toBeLessThan(1e-3);
    }
  }
});
test("every wall ends at the roof above it", () => {
  for (const { layout: l } of all) for (const w of l.walls) if (w.roof) for (let u = 0.1; u < w.length; u += 0.37) { const [x, , z] = onWall(w, u, 0, -0.001); expect(Math.abs(topAt(w, u) - l.plan.roof(x, z, (r) => r.kind === "dormer"))).toBeLessThan(0.02); }
});
test("the front door opens to the street", () => {
  for (const { layout: l } of [...all, ...churches]) { expect(l.door.out[1]).toBeGreaterThan(0.9); expect(l.door.at[1]).toBe(0); }
});
test("doors and stairs lead from the street to every room", () => {
  for (const { name, layout: l } of [...all, ...churches]) {
    const seen = new Set([l.door.room]);
    for (let i = 0; i < l.rooms.length; i++) for (const k of l.links) { if (seen.has(k.from)) seen.add(k.to); if (seen.has(k.to)) seen.add(k.from); }
    const lost = l.rooms.filter((r) => !seen.has(r.id) && r.use !== "tower");
    if (lost.length) expect(`${name}: no way to ${lost.map((r) => r.id)}`).toBe("");
  }
});
test("rooms with an outer wall have a window", () => {
  let rooms = 0, dark = 0;
  for (const { layout: l } of all) for (const r of l.rooms) { rooms++; if (!l.walls.some((w) => w.openings.some((o) => o.kind === "window" && o.room === r.id))) dark++; }
  // Only the middle of a deep plan may be without one.
  expect(dark / rooms).toBeLessThan(0.02);
});
test("openings stay inside their wall, below the roof and clear of each other", () => {
  for (const { name, layout: l } of [...all, ...churches]) for (const w of l.walls) for (const o of w.openings) {
    const ok = o.u - o.wide / 2 > 0.05 && o.u + o.wide / 2 < w.length - 0.05 && Math.min(topAt(w, o.u - o.wide / 2), topAt(w, o.u + o.wide / 2)) > o.high + 0.05 && w.openings.every((q) => q === o || Math.abs(q.u - o.u) > (q.wide + o.wide) / 2 || q.low > o.high || o.low > q.high);
    if (!ok) expect(`${name}: ${w.id} ${o.id}`).toBe("");
  }
});
test("stairs fit: a step a person can climb, headroom, and a floor to arrive on", () => {
  for (const { layout: l } of all) for (const s of l.stairs) {
    expect(s.rise).toBeLessThanOrEqual(0.21);
    expect(s.rise * s.risers).toBeCloseTo(l.plan.storey, 6);
    const box = stairBox(s), from = l.rooms.find((r) => r.id === s.from)!, to = l.rooms.find((r) => r.id === s.to)!;
    expect(boxes.holds(from, box, 0.05)).toBe(true);
    // Any step under the floor that stays must leave a head's height.
    for (let i = 0; i < s.risers - 1; i++) { const x = s.foot[0] + s.way[0] * s.going * (i + 0.5), z = s.foot[2] + s.way[1] * s.going * (i + 0.5), open = boxes.meet(s.well, { x0: x, x1: x, z0: z, z1: z }); if (!open) expect(l.plan.storey - 0.22 - (i + 1) * s.rise).toBeGreaterThan(HEADROOM - 0.02); }
    const run = (s.risers - 1) * s.going + 0.3, x = s.foot[0] + s.way[0] * run, z = s.foot[2] + s.way[1] * run;
    expect(boxes.meet(to, { x0: x, x1: x, z0: z, z1: z })).toBe(true);
  }
});
test("each chimney rises from its hearth past the ridge", () => {
  for (const { layout: l } of all) { expect(l.hearths.length).toBeGreaterThan(0); for (const h of l.hearths) { const r = l.rooms.find((q) => q.id === h.room)!; expect(boxes.meet(r, { x0: h.at[0], x1: h.at[0], z0: h.at[1], z1: h.at[1] }, 0.05)).toBe(true); expect(h.top).toBeGreaterThan(l.plan.ranges[0].ridge + 0.5); } }
});
test("roofs close where edges almost meet", () => {
  // Two houses on which the clipping library used to give up.
  for (const [id, o] of [["weald", { use: "shop", seed: 425, shape: "T", width: 8.5, depth: 10.25, storeys: 2 }], ["dale", { use: "house", seed: 432, shape: "T", width: 8.5, depth: 10, storeys: 1 }]] as const) {
    const h = house(style(id), plain(), { ...o, shell: true, detail: 0 }), p = h.layout.plan;
    expect(Math.abs(patches(p).filter((q) => q.range.kind !== "dormer").reduce((n, q) => n + areaOf(q.shape), 0) - areaOf(union(p.ranges.map((r) => r.cover))))).toBeLessThan(0.05);
  }
});

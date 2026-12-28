import { expect, test } from "bun:test";
import { lengthOf } from "../src/land.ts";
import { inside, overlap, toRing } from "../src/shape.ts";
import { styles } from "../src/styles.ts";
import { free, toWay, toWorld, village } from "../src/village.ts";

const all = styles.flatMap((s) => [1, 2, 3].map((seed) => ({ name: `${s.id} ${seed}`, v: village(s, { seed, relief: seed === 3 ? 1.8 : 1 }) })));

test("a village has its houses, a church and a bridge", () => {
  for (const { name, v } of all) { if (v.lots.length < 17) expect(`${name}: ${v.lots.length} houses`).toBe(""); expect(v.lots.filter((l) => l.use === "church").length).toBe(1); expect(v.bridges.length).toBe(1); }
});
test("the same seed gives the same village", () => {
  const a = village(styles[0], { seed: 5 }), b = village(styles[0], { seed: 5 });
  expect(a.lots.map((l) => [l.at, l.turn, l.floor])).toEqual(b.lots.map((l) => [l.at, l.turn, l.floor]));
  expect(a.props).toEqual(b.props);
});
test("nothing overlaps: houses, plots, ways and the river keep apart", () => {
  for (const { name, v } of all) for (const [i, a] of v.lots.entries()) {
    for (const b of v.lots.slice(i + 1)) { if (overlap(a.foot, b.foot, 0.25)) expect(`${name}: ${a.id} touches ${b.id}`).toBe(""); if (a.plot && overlap(a.plot, b.foot, -0.05)) expect(`${name}: the plot of ${a.id} runs into ${b.id}`).toBe(""); }
    for (const p of a.foot) { expect(toWay(v, ...p)).toBeGreaterThan(0.3); if (v.river) expect(v.river.distance(...p)).toBeGreaterThan(v.river.half + 1); }
    expect(toRing(v.square, ...a.at)).toBeGreaterThan(0); expect(inside(v.square, ...a.at)).toBe(false);
  }
});
test("houses look at their street: the way from the door is short and leads forward", () => {
  for (const { v } of all) for (const l of v.lots) { const out = [l.path[1][0] - l.path[0][0], l.path[1][1] - l.path[0][1]], face = [Math.sin(l.turn), Math.cos(l.turn)]; expect(lengthOf(l.path)).toBeLessThan(l.use === "church" ? 16 : 8); if (lengthOf(l.path) > 0.3) expect(out[0] * face[0] + out[1] * face[1]).toBeGreaterThan(-0.8); }
});
test("foundations meet the ground all round, and doors are a few steps up", () => {
  for (const { name, v } of all) for (const l of v.lots) for (const ring of l.layout.plan.floor(0)) for (let i = 0; i < ring.length; i++) for (let k = 0; k < 6; k++) {
    const a = ring[i], b = ring[(i + 1) % ring.length], p = toWorld(l.at, l.turn, [a[0] + ((b[0] - a[0]) * k) / 6, a[1] + ((b[1] - a[1]) * k) / 6]), under = l.floor - v.ground(...p);
    if (under < 0.05 || under > 1.7) expect(`${name}: ${l.id} stands ${under.toFixed(2)} m over the ground`).toBe("");
  }
  for (const { v } of all) for (const l of v.lots) expect(l.floor - v.ground(...l.door)).toBeLessThan(1.3);
});
test("from the far end of the street a person can walk to every door", () => {
  for (const { name, v } of all) {
    const step = 0.4, n = 460, at = (i: number) => (i - n / 2) * step, seen = new Uint8Array(n * n), key = (x: number, z: number) => Math.round(z / step + n / 2) * n + Math.round(x / step + n / 2), start = v.ways.find((w) => w.id === "far")!.line.at(-1)!, todo = [key(...start)];
    seen[todo[0]] = 1;
    while (todo.length) { const k = todo.pop()!, i = k % n, j = Math.floor(k / n); for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) { const q = b * n + a; if (a < 1 || b < 1 || a >= n - 1 || b >= n - 1 || seen[q]) continue; seen[q] = 1; if (free(v, at(a), at(b), 0.25)) todo.push(q); else seen[q] = 2; } }
    for (const l of v.lots) if (seen[key(...l.door)] !== 1) expect(`${name}: no way to the door of ${l.id}`).toBe("");
    // Yards are fenced, and their gates let people in.
    for (const l of v.lots) if (l.plot) { const c = [(l.plot[2][0] + l.plot[3][0]) / 2 * 0.85 + l.at[0] * 0.15, (l.plot[2][1] + l.plot[3][1]) / 2 * 0.85 + l.at[1] * 0.15] as [number, number]; if (free(v, ...c, 0.25) && seen[key(...c)] !== 1) expect(`${name}: no gate into the yard of ${l.id}`).toBe(""); }
  }
});
test("streets are never too steep for a cart", () => {
  for (const { v } of all) for (const w of v.ways) { const l = w.line; let from = 0; for (let i = 1; i < l.length; i++) { while (Math.hypot(l[i][0] - l[from][0], l[i][1] - l[from][1]) > 8) from++; const run = Math.hypot(l[i][0] - l[from][0], l[i][1] - l[from][1]); if (run > 5) expect(Math.abs(v.land.natural(...l[i]) - v.land.natural(...l[from])) / run).toBeLessThan(0.17); } }
});

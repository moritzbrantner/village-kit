import { expect, test } from "bun:test";
import { type Bridge, bridge, stands, strain } from "../src/bridge.ts";
import { fence } from "../src/fence.ts";
import { noise3 } from "../src/noise.ts";
import type { Point } from "../src/shape.ts";
import type { FenceKind } from "../src/styles.ts";

const hill = (x: number, z: number) => 0.12 * x + 1.6 * noise3(x * 0.12, 0, z * 0.12, 5) + 0.25 * noise3(x * 0.7, 0, z * 0.7, 6);
const line: Point[] = [[0, 0], [11.3, 2], [14, 9.7], [3.1, 12.2]], kinds: FenceKind[] = ["wattle", "rail", "picket", "dry-wall"];

test("a fence of any length has whole bays, a post at each corner, and none too wide", () => {
  for (const kind of kinds) for (const closed of [false, true]) {
    const f = fence(line, hill, kind, [], closed);
    for (const c of line) expect(f.posts.some((p) => Math.hypot(p.at[0] - c[0], p.at[1] - c[1]) < 1e-6)).toBe(true);
    for (const b of f.bays) { const l = Math.hypot(b.a.at[0] - b.b.at[0], b.a.at[1] - b.b.at[1]); expect(l).toBeGreaterThan(0.4); expect(l).toBeLessThan(3.5); }
    // The bays, end to end, are as long as the line.
    const whole = line.reduce((n, p, i) => { const q = line[(i + 1) % line.length]; return n + (i < line.length - 1 || closed ? Math.hypot(p[0] - q[0], p[1] - q[1]) : 0); }, 0);
    expect(f.bays.reduce((n, b) => n + Math.hypot(b.a.at[0] - b.b.at[0], b.a.at[1] - b.b.at[1]), 0)).toBeCloseTo(whole, 6);
  }
});
test("posts stand in the ground and boards stop just above it", () => {
  for (const kind of kinds) { const f = fence(line, hill, kind); for (const p of f.posts) { expect(hill(...p.at) - p.foot).toBeGreaterThan(0.2); expect(p.top - hill(...p.at)).toBeGreaterThan(0.9); } if (kind === "picket") for (const b of f.bays) for (const q of b.boards) { expect(q.foot - hill(...q.at)).toBeCloseTo(0.05, 6); expect(q.top - q.foot).toBeGreaterThan(0.5); } }
});
test("a gap stays free from post to post", () => {
  for (const kind of kinds) {
    const f = fence(line, hill, kind, [{ at: 5, wide: 1.1 }, { at: 16, wide: 2.4 }]);
    expect(f.gates.map((g) => g.wide.toFixed(3))).toEqual(["1.100", "2.400"]);
    for (const g of f.gates) { const m: Point = [(g.left.at[0] + g.right.at[0]) / 2, (g.left.at[1] + g.right.at[1]) / 2]; for (const p of f.posts) expect(Math.hypot(p.at[0] - m[0], p.at[1] - m[1])).toBeGreaterThan(g.wide / 2 - 1e-6); for (const b of f.bays) for (const q of b.boards) expect(Math.hypot(q.at[0] - m[0], q.at[1] - m[1])).toBeGreaterThan(g.wide / 2); }
  }
});

const bed = (deep: number, wide: number) => (x: number, z: number) => (Math.abs(x) < wide / 2 ? -deep * Math.cos((Math.PI * x) / wide) : 0) + 0.02 * z;
const spans = [5, 8, 12, 17, 23, 31], make = (kind: Bridge["kind"], l: number) => bridge(kind, [-l / 2, 0], [l / 2, 0], bed(2.4, l), { water: -1.5 });
test("arches and piers fill the span from bank to bank", () => {
  for (const l of spans) {
    const b = make("arch", l);
    let u = 0.6;
    for (const [i, a] of b.arches.entries()) { expect(a.from).toBeCloseTo(u, 6); expect(a.stones % 2).toBe(1); u = a.to; if (b.piers[i]) { expect(b.piers[i].at - b.piers[i].wide / 2).toBeCloseTo(u, 6); u += b.piers[i].wide; } }
    expect(u + 0.6).toBeCloseTo(l, 6);
  }
});
test("every arch stands: a line of thrust runs inside its ring, also under a cart", () => {
  for (const l of spans) { const b = make("arch", l); for (const a of b.arches) for (const cart of [0.25, 0.5, 0.75]) if (stands(b, a, cart) < 0.05) expect(`${l} m, arch of ${(a.to - a.from).toFixed(1)} m, cart at ${cart}: ${stands(b, a, cart).toFixed(3)}`).toBe(""); }
});
test("a ring that is too thin for its shape does not stand", () => {
  const b = make("arch", 8), a = b.arches[0];
  expect(stands(b, { ...a, ring: 0.04 }, 0.25, 60_000)).toBeLessThan(0);
});
test("the road runs over the crown of each arch, and piers stand in the bed", () => {
  for (const kind of ["arch", "timber"] as const) for (const l of spans) {
    const b = make(kind, l), f = bed(2.4, l);
    expect(b.deck(0)).toBeCloseTo(f(-l / 2, 0), 6); expect(b.deck(l)).toBeCloseTo(f(l / 2, 0), 6);
    for (const a of b.arches) { expect(b.deck((a.from + a.to) / 2) - a.crown).toBeGreaterThan(a.ring); expect(a.crown).toBeGreaterThan(-1.3); }
    for (const p of b.piers) expect(p.foot).toBeLessThan(f(p.at - l / 2, 0));
  }
});
test("a timber bridge has whole planks, and beams that bear a cart", () => {
  for (const l of spans) { const b = make("timber", l); expect(Number.isInteger(b.planks)).toBe(true); expect(l / b.planks).toBeGreaterThan(0.17); expect(l / b.planks).toBeLessThan(0.25); expect(strain(b)).toBeLessThan(1); }
});

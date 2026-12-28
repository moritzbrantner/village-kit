import { expect, test } from "bun:test";
import { frameOf } from "../src/frame.ts";
import { layoutOf } from "../src/house.ts";
import { burning } from "../src/lamps.ts";
import { cloth, fire, sag, swing, wind } from "../src/life.ts";
import { order } from "../src/raise.ts";
import { drift } from "../src/smoke.ts";
import { style, styles } from "../src/styles.ts";
import { scroll, signOf } from "../src/things.ts";
import { village } from "../src/village.ts";

test("a sign swings as a damped pendulum in the wind does", () => {
  for (const kind of ["inn", "shop"] as const) for (const strength of [1, 4, 7]) for (let t = 0; t < 40; t += 1.7) {
    const s = signOf(kind), h = 1e-3, a = (x: number) => swing(s, x, strength), speed = (a(t + h) - a(t - h)) / (2 * h), rush = (a(t + h) - 2 * a(t) + a(t - h)) / h ** 2;
    expect(rush + 2 * s.damping * speed + (9.81 / s.length) * a(t)).toBeCloseTo(s.push * wind(t, strength), 3);
    expect(Math.abs(a(t))).toBeLessThan(0.6);
  }
});
test("cloth bends and does not stretch, and hangs from its line", () => {
  const c = { width: 0.8, height: 1.1, seed: 3 };
  for (const strength of [0.5, 3, 7]) for (let t = 0; t < 9; t += 0.8) for (const u of [0, 0.5, 1]) {
    expect(cloth(c, u, 0, t, strength).slice(1)).toEqual([0, 0]);
    let length = 0, last = cloth(c, u, 0, t, strength);
    for (let i = 1; i <= 24; i++) { const next = cloth(c, u, i / 24, t, strength); length += Math.hypot(next[1] - last[1], next[2] - last[2]); last = next; }
    expect(Math.abs(length - c.height)).toBeLessThan(0.02);
  }
  // More wind lifts it further.
  const out = (w: number) => { let n = 0; for (let t = 0; t < 20; t += 0.25) n += cloth(c, 0.5, 1, t, w)[2]; return n; };
  expect(out(6)).toBeGreaterThan(out(3)); expect(out(3)).toBeGreaterThan(out(1));
});
test("a line sags in the middle and not at its poles", () => { expect(sag(0, 4)).toBe(0); expect(sag(1, 4)).toBe(0); expect(sag(0.5, 4)).toBeGreaterThan(sag(0.2, 4)); expect(sag(0.5, 4)).toBeLessThan(0.6); });
test("lamps burn from dusk to their hour, also past midnight, and never when they have no hours", () => {
  expect(burning(12, 17, 23)).toBe(0); expect(burning(20, 17, 23)).toBe(1); expect(burning(23.5, 17, 23)).toBe(0); expect(burning(0.5, 17, 25)).toBe(1); expect(burning(20, 0, 0)).toBe(0);
});
test("hearths burn high in the evening and are banked at night", () => {
  for (let seed = 0; seed < 40; seed++) { expect(fire(19.5, seed)).toBeGreaterThan(0.95); expect(fire(3, seed)).toBeLessThan(0.2); expect(fire(14.5, seed)).toBeLessThan(0.6); for (let h = 0; h < 24; h += 0.1) expect(Math.abs(fire(h + 0.1, seed) - fire(h, seed))).toBeLessThan(0.4); }
});
test("smoke starts at the mouth, climbs, and goes with the wind", () => {
  expect(drift(0, [1, 0, 0])).toEqual([0, 0, 0]);
  for (let a = 0; a < 9; a += 0.3) { const p = drift(a, [1.2, 0, 0.4]), q = drift(a + 0.3, [1.2, 0, 0.4]); expect(q[1]).toBeGreaterThan(p[1]); expect(q[0]).toBeGreaterThan(p[0]); expect(q[0]).toBeLessThan(1.2 * (a + 0.3)); }
});
test("a frame is raised from the ground: nothing before what it rests on", () => {
  for (const s of styles) for (const shape of ["I", "L"] as const) {
    const f = frameOf(layoutOf(s, { shape, storeys: 2, width: 12, depth: shape === "I" ? 7 : 10 })), up = new Set<string>(), list = order(f);
    expect(list.length).toBe(f.members.size);
    for (const m of list) { for (const q of m.seats) expect(up.has(q.on)).toBe(true); up.add(m.id); }
  }
});
test("a village is the same each time for one seed, and another for the next", () => {
  const plan = (seed: number) => JSON.stringify(village(style("dale"), { seed, houses: 8 }).lots.map((l) => [l.at, l.turn, l.floor]));
  expect(plan(5)).toBe(plan(5)); expect(plan(5)).not.toBe(plan(6));
}, 60_000);
test("the scroll of a sign is held by the strap and lies on the arm", () => {
  expect(scroll[0][0]).toBeLessThan(0.03);
  // The arm is 3.5 cm high and its middle runs 30 cm over the origin.
  expect(Math.min(...scroll.map((p) => p[1]))).toBeCloseTo(0.325, 2);
  for (let i = 0; i + 1 < scroll.length; i++) expect(Math.hypot(scroll[i + 1][0] - scroll[i][0], scroll[i + 1][1] - scroll[i][1])).toBeLessThan(0.13);
});

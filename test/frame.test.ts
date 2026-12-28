import { expect, test } from "bun:test";
import { carry, closest, path } from "../src/frame.ts";
import { vec } from "../src/mesh.ts";
import { all, churches, frameOf } from "./plans.ts";

const frames = [...all, ...churches].map(({ name, layout }) => { const frame = frameOf(layout); return { name, layout, frame, carried: carry(frame, layout.style.build === "log" ? 5200 : undefined) }; });

test("every member rests on something, and only stones in the ground rest on nothing", () => {
  for (const { name, frame } of frames) for (const m of frame.members.values()) if (!m.seats.length) expect(`${name} ${m.id} ${m.kind}`).toEndWith("footing");
});
test("from every rafter a way leads down to the ground", () => {
  for (const { frame } of frames.filter((_, i) => i % 5 === 0)) for (const m of frame.members.values()) if (m.kind === "rafter") expect([...path(frame, m.id)].some((id) => frame.get(id).kind === "footing")).toBe(true);
});
test("the ground carries the whole weight of the house", () => {
  for (const { carried } of frames) { expect(carried.weight).toBeGreaterThan(50_000); expect(Math.abs(carried.ground - carried.weight)).toBeLessThan(carried.weight * 1e-6); }
});
test("members touch what they rest on", () => {
  for (const { name, frame } of frames) for (const m of frame.members.values()) for (const s of m.seats) {
    const o = frame.get(s.on), gap = vec.length(vec.sub(closest(o, s.at), s.at)) - Math.hypot(o.wide, o.deep) / 2 - (s.bed ?? 0);
    if (gap > 0.15) expect(`${name}: ${m.id} is ${gap.toFixed(2)} m away from ${o.id}`).toBe("");
  }
});
test("no timber bends past its strength, and none is lifted harder than a peg holds", () => {
  for (const { name, frame, carried } of frames) for (const m of frame.members.values()) {
    const use = carried.use.get(m.id) ?? 0, force = carried.force.get(m.id) ?? 0;
    if (use > 1 || force < -10_000) expect(`${name}: ${m.id} at ${use.toFixed(2)} with ${force.toFixed(0)} N`).toBe("");
  }
});

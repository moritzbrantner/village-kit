// A day in a village, as functions of the hour and of the second. Any moment can be drawn directly: nothing is stepped
// from frame to frame, so a scene can be scrubbed, paused or run backwards.
import { random } from "@moritzbrantner/asset-kit-core";
import { type Batch, type V3, vec } from "./mesh.ts";
import { noise3, smooth } from "./noise.ts";

// ---- Lamps

export type Light = { at: V3; /** Hours. A lamplighter goes round, so they do not all start at once. */ on: number; off: number };
/** A post with a lantern. It is lit when the lamplighter has come by. */
export function lampPost(b: Batch, at: V3, turn: number): Light {
  const r = b.random, c = Math.cos(turn), s = Math.sin(turn), p = (x: number, y: number, z = 0): V3 => [at[0] + x * c + z * s, at[1] + y, at[2] - x * s + z * c], iron = b.style.build === "brick", tall = 2.75, arm = 0.42, on = 16.7 + 0.8 * r(), off = 23.2 + 0.6 * r();
  if (iron) { b.log("iron", p(0, -0.3), p(0, 0.5), 0.09, { sides: 8, taper: 0.7 }); b.log("iron", p(0, 0.45), p(0, tall + 0.3), 0.045, { sides: 8, taper: 0.8 }); b.beam("iron", p(0, tall + 0.12), p(arm + 0.05, tall + 0.12), 0.035, 0.05); b.beam("iron", p(0, tall - 0.3), p(arm * 0.7, tall + 0.1), 0.025, 0.03); }
  else { b.beam("timber", p(0, -0.4), p(0, tall + 0.35), 0.13, 0.13, { rough: 0.01 }); b.beam("timber", p(-0.12, tall + 0.18), p(arm + 0.14, tall + 0.18), 0.09, 0.1); b.beam("timber", p(0.02, tall - 0.3), p(arm * 0.75, tall + 0.15), 0.07, 0.07); }
  const head = p(arm, tall - 0.22);
  lantern(b, head, [on, off]);
  return { at: head, on, off };
}
/** A lantern that hangs from a hook. Its middle is at `at`. */
export function lantern(b: Batch, at: V3, lit: [number, number], size = 0.24) {
  const h = size * 1.25, w = size / 2, y = (k: number): number => at[1] + k;
  b.beam("iron", [at[0], y(h / 2 + 0.06), at[2]], [at[0], y(h / 2 + 0.24), at[2]], 0.02, 0.02, { bevel: 0 });
  b.block("iron", [at[0], y(-h / 2 - 0.012), at[2]], [size + 0.05, 0.025, size + 0.05], [1, 0, 0], [0, 1, 0], { bevel: 0 });
  const eave = [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([x, z]): V3 => [at[0] + x * (w + 0.05), y(h / 2), at[2] + z * (w + 0.05)]), tip: V3 = [at[0], y(h / 2 + 0.14), at[2]];
  eave.forEach((e, i) => { b.face("iron", [e, eave[(i + 1) % 4], tip], [[0, 0], [0.2, 0], [0.1, 0.2]]); });
  b.face("iron", [...eave].reverse(), [[0, 0], [0.2, 0], [0.2, 0.2], [0, 0.2]]);
  for (const [x, z] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) b.beam("iron", [at[0] + x * w, y(-h / 2), at[2] + z * w], [at[0] + x * w, y(h / 2), at[2] + z * w], 0.02, 0.02, { bevel: 0 });
  const g = w - 0.01, ring: [number, number][] = [[-g, g], [g, g], [g, -g], [-g, -g]];
  ring.forEach(([x, z], i) => { const [u, v] = ring[(i + 1) % 4]; b.face("glass", [[at[0] + x, y(-h / 2), at[2] + z], [at[0] + u, y(-h / 2), at[2] + v], [at[0] + u, y(h / 2), at[2] + v], [at[0] + x, y(h / 2), at[2] + z]], [[0.2, 0], [0.8, 0], [0.8, 0.75], [0.2, 0.75]], [2, 2, 2], vec.unit([x + u, 0, z + v]), lit); });
}
/** When a hearth burns: early for bread, at noon a little, and long in the evening. 0 is cold, 1 is a full fire. */
export function fire(hour: number, seed: number) {
  const r = random(`${seed}/fire`), wake = 5.2 + 1.6 * r(), noon = 11 + 0.8 * r(), home = 16.2 + 1.4 * r(), bed = 20.8 + 1.8 * r(), h = hour < 4 ? hour + 24 : hour, on = (a: number, b: number) => smooth(a - 0.2, a + 0.25, h) * (1 - smooth(b - 0.5, b + 0.7, h));
  return Math.max(on(wake, wake + 2.4), 0.55 * on(noon, noon + 1.5), on(home, bed), 0.12);
}

// ---- Wind

/** After so many seconds the wind begins again, so that a clip of that length runs on without a jump. */
export const ROUND = 34;
/** Gusts: how strong, how often in one round, and when. */
export const gusts = [[0.32, 2, 1], [0.18, 5, 0], [0.1, 12, 0.6]] as const, STEADY = 0.72;
const turn = (times: number) => (times * Math.PI * 2) / ROUND;
/** The wind at a second: a steady part and gusts. Its strength is in metres per second. */
export const wind = (time: number, strength = 3) => strength * gusts.reduce((n, [a, times, phase]) => n + a * Math.sin(turn(times) * time + phase), STEADY);
export type Sign = { /** Metres from the hook to its middle. */ length: number; /** Share of the swing that is lost in a second. */ damping: number; /** How far a gust pushes it. */ push: number };
const G = 9.81;
/** The angle of a hanging sign. Each part of the wind drives a damped pendulum, and the answers add up, so this is the
 *  exact steady motion and not a guess: it satisfies θ'' + 2cθ' + (g/l)θ = push · wind(t). */
export function swing(sign: Sign, time: number, strength = 3) {
  const w0 = G / sign.length, c = sign.damping, drive = (amplitude: number, w: number, phase: number) => { const a = w0 - w * w, b = 2 * c * w, k = amplitude / Math.hypot(a, b); return k * Math.sin(w * time + phase - Math.atan2(b, a)); };
  return sign.push * strength * gusts.reduce((n, [a, times, phase]) => n + drive(a, turn(times), phase), STEADY / w0);
}
export type Cloth = { width: number; height: number; seed: number };
/** A cloth pegged to a line by its top edge. `u` runs across and `v` down, both from 0 to 1. Every thread down keeps its
 *  length: the cloth bends, and does not stretch. Returns [across, down, out] in metres. */
export function cloth(c: Cloth, u: number, v: number, time: number, strength = 3): V3 {
  const n = 12, step = (c.height * v) / n;
  let out = 0, down = 0;
  for (let i = 0; i < n; i++) {
    const q = (v * (i + 0.5)) / n, lift = Math.atan(0.03 * wind(time - q * 0.25 + c.seed, strength) ** 1.6) * (0.55 + 0.6 * q), wave = (0.1 + 0.05 * strength) * q * Math.sin(time * turn(28) - q * 5 + u * 3.2 + c.seed * 1.7) + 0.12 * q * Math.sin(time * turn(12) + u * 5.4 + c.seed);
    out += Math.sin(lift + wave) * step; down += Math.cos(lift + wave) * step;
  }
  return [c.width * u, down, out];
}
/** A washing line sags as a chain does. The height below its ends, `u` from 0 to 1. */
export const sag = (u: number, length: number, slack = 0.035) => 4 * Math.sqrt((3 * slack) / 8) * length * u * (1 - u);
export { noise3 };

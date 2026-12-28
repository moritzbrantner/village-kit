// Where to stand to see a village: on a way or the square, with room in front, houses on both sides, and the sun low from the side.
import type { View } from "@moritzbrantner/asset-kit-core/stage";
import { along, lengthOf } from "../src/land.ts";
import { smooth } from "../src/noise.ts";
import type { Point } from "../src/shape.ts";
import { free, type Village } from "../src/village.ts";

const SUN: Point = [0.8, 0.6];
/** Metres to the first house in a direction, and which house that is. */
export function ray(v: Village, [x, z]: Point, [dx, dz]: Point): { far: number; lot: number } {
  let far = Infinity, lot = -1;
  v.lots.forEach((l, k) => l.foot.forEach((a, i) => { const b = l.foot[(i + 1) % l.foot.length], ex = b[0] - a[0], ez = b[1] - a[1], det = dx * ez - dz * ex; if (Math.abs(det) < 1e-9) return; const t = ((a[0] - x) * ez - (a[1] - z) * ex) / det, u = ((a[0] - x) * dz - (a[1] - z) * dx) / det; if (t > 0 && u >= 0 && u <= 1 && t < far) { far = t; lot = k; } }));
  return { far, lot };
}
export function viewOf(v: Village): View {
  const spots: Point[] = [];
  for (const w of v.ways) if (w.kind !== "path") for (let s = 1; s < Math.min(42, lengthOf(w.line)); s += 2.5) for (const o of [-1.2, 1.2]) spots.push(along(w.line, s, o).at);
  for (const p of v.square) for (const k of [0.55, 0.8, 0.94]) spots.push([p[0] * k, p[1] * k]);
  const FOV = 46, half = 0.52;
  let best = -Infinity, found: View = { position: [-9, 2.4, 15], target: [2, 3, -6], fov: FOV };
  for (const p of spots) {
    if (!free(v, ...p, 0.6) || v.props.some((q) => q.kind !== "bush" && Math.hypot(q.at[0] - p[0], q.at[1] - p[1]) < (q.kind === "stall" || q.kind === "tree" || q.kind === "well" ? 4.6 : 2.4))) continue;
    for (let k = 0; k < 32; k++) {
      const a = (k / 32) * Math.PI * 2, d: Point = [Math.cos(a), Math.sin(a)], side = d[0] * SUN[0] + d[1] * SUN[1];
      if (side > 0.05 || side < -0.72) continue;
      const rays = Array.from({ length: 17 }, (_, i) => { const t = (i / 8 - 1) * half, c = Math.cos(t), s = Math.sin(t), way: Point = [d[0] * c - d[1] * s, d[0] * s + d[1] * c]; return { t, ...ray(v, p, way) }; }), mid = rays.slice(5, 12), edge = [...rays.slice(0, 4), ...rays.slice(13)];
      if (rays.some((r) => r.far < 6) || mid.some((r) => r.far < 14)) continue;
      // Nothing large may stand right in front of the viewer.
      if (v.props.some((q) => { const x = q.at[0] - p[0], z = q.at[1] - p[1], far = x * d[0] + z * d[1]; return q.kind !== "bush" && !q.kind.startsWith("sign") && far > 0 && far < 6 && Math.abs(x * d[1] - z * d[0]) < far * 0.62 + 0.8; })) continue;
      const lots = new Set(rays.filter((r) => r.far < 70).map((r) => r.lot)), church = [...lots].some((i) => v.lots[i].use === "church"), closed = rays.filter((r) => r.far < 60).length / rays.length;
      // Fronts that show their doors are better than backs.
      const fronts = [...lots].reduce((n, i) => { const l = v.lots[i], f: Point = [Math.sin(l.turn), Math.cos(l.turn)]; return n + Math.max(0, -(f[0] * d[0] + f[1] * d[1])); }, 0), props = v.props.filter((q) => { const x = q.at[0] - p[0], z = q.at[1] - p[1], far = x * d[0] + z * d[1]; return far > 5 && far < 26 && Math.abs(x * d[1] - z * d[0]) < far * 0.5; }).length;
      const score = lots.size * 0.5 + fronts * 1.1 + (church ? 2.4 : 0) + closed * 3 + edge.filter((r) => r.far < 20).length * 0.28 + Math.min(props, 12) * 0.12 - Math.abs(side + 0.4) * 2.4 + smooth(12, 26, mid.reduce((n, r) => n + Math.min(r.far, 40), 0) / mid.length) * 1.4;
      if (score > best) { best = score; const y = v.ground(...p) + 1.95, t: Point = [p[0] + d[0] * 18, p[1] + d[1] * 18]; found = { position: [p[0], y, p[1]], target: [t[0], v.ground(...t) + 3.5, t[1]], fov: FOV }; }
    }
  }
  return found;
}

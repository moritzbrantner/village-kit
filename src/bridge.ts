// Bridges that fit any width of water. A stone bridge gets as many arches as it needs, each closed by one keystone.
// A timber bridge gets as many trestles as its beams need, and whole planks from bank to bank.
import { type Batch, blend, type Tint, times, type V3, vec, white } from "./mesh.ts";
import { type Point, steps } from "./shape.ts";
import type { Ground } from "./walls.ts";

export type Arch = { from: number; to: number; /** Height where it springs, and at its crown. */ spring: number; crown: number; radius: number; centre: number; ring: number; stones: number };
export type Bridge = {
  kind: "arch" | "timber"; a: Point; b: Point; length: number; wide: number;
  /** Height of the road, a number of metres from the start. */
  deck(u: number): number;
  arches: Arch[]; /** Middle, width and foot of what stands in the water. */ piers: { at: number; wide: number; foot: number; top: number }[]; planks: number;
};
export type BridgeOptions = { wide?: number; water: number; /** How far the middle rises over the banks. */ hump?: number };

export function bridge(kind: Bridge["kind"], a: Point, b: Point, ground: Ground, { wide = 3.2, water, hump }: BridgeOptions): Bridge {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]), ya = ground(...a), yb = ground(...b), at = (u: number): Point => [a[0] + ((b[0] - a[0]) * u) / length, a[1] + ((b[1] - a[1]) * u) / length], foot = (u: number) => Math.min(ground(...at(u)), ground(...at(Math.max(0, u - 0.5))), ground(...at(Math.min(length, u + 0.5)))) - 0.7;
  const most = kind === "arch" ? 6.5 : 3.6, n = kind === "arch" ? Math.max(1, Math.ceil((length - 1.2) / most)) : Math.max(1, Math.ceil(length / most)), rise = hump ?? (kind === "arch" ? Math.min(1.5, length * 0.085) : Math.min(0.3, length * 0.02));
  const deck = (u: number) => { const t = Math.min(1, Math.max(0, u / length)); return ya + (yb - ya) * t + rise * Math.sin(Math.PI * t) ** 1.2; };
  if (kind === "timber") return { kind, a, b, length, wide, deck, arches: [], piers: Array.from({ length: n - 1 }, (_, i) => { const u = (length * (i + 1)) / n; return { at: u, wide: 0.24, foot: foot(u), top: deck(u) - 0.42 }; }), planks: Math.round(length / 0.21) };
  // Piers take their share, the rest is divided into arches. The middle one may be wider when their number is odd.
  const pier = 1.05, end = 0.6, open = (length - 2 * end - (n - 1) * pier) / n, ring = Math.max(0.32, 0.18 + open * 0.035), arches: Arch[] = [], piers: Bridge["piers"] = [];
  for (let i = 0; i < n; i++) {
    const from = end + i * (open + pier), to = from + open, crown = Math.min(deck(from + open * 0.35), deck(from + open * 0.65), deck((from + to) / 2)) - ring - 0.22, spring = Math.max(water + 0.15, crown - open / 2), h = Math.max(0.35, crown - spring), radius = (open ** 2 / 4 + h * h) / (2 * h);
    arches.push({ from, to, spring: crown - h, crown, radius, centre: crown - radius, ring, stones: Math.max(9, Math.round((2 * radius * Math.asin(Math.min(1, open / 2 / radius))) / 0.3) | 1) });
    if (i) piers.push({ at: from - pier / 2, wide: pier, foot: foot(from - pier / 2), top: crown });
  }
  return { kind, a, b, length, wide, deck, arches, piers, planks: 0 };
}

/** Whether an arch stands: some line of thrust must run inside its ring under its own fill and a cart at `cart` of its width.
 *  Returns the largest share of the ring that can stay free on both sides of the best line, or a negative number. */
export function stands(b: Bridge, a: Arch, cart = 0.25, load = 20_000) {
  const n = 40, w = a.to - a.from, xs = Array.from({ length: n + 1 }, (_, i) => (w * i) / n), low = (x: number) => a.centre + Math.sqrt(Math.max(0, a.radius ** 2 - (x - w / 2) ** 2)), high = (x: number) => a.centre + Math.sqrt(Math.max(0, (a.radius + a.ring) ** 2 - (x - w / 2) ** 2));
  const loads = xs.slice(1).map((x) => { const m = x - w / n / 2; return { x: m, w: ((b.deck(a.from + m) - low(m)) * 19_000 * w) / n }; });
  loads.push({ x: w * cart, w: load / b.wide });
  const right = loads.reduce((s, q) => s + (q.w * q.x) / w, 0), left = loads.reduce((s, q) => s + q.w, 0) - right, moment = (x: number) => left * x - loads.reduce((s, q) => s + (q.x < x ? q.w * (x - q.x) : 0), 0);
  // The line is y = start + slope·x + M(x)/H. Search the thrust H, and the best line for each.
  let best = -Infinity;
  const inner = xs.slice(1, -1), m = inner.map(moment), lo = inner.map(low), hi = inner.map(high);
  for (let k = 1; k < 260; k++) {
    const h = (Math.max(...m) / (a.crown - a.spring + a.ring)) * (0.35 + k * 0.012);
    for (let s = -8; s <= 8; s++) { const slope = (s / 8) * (a.ring / w) * 1.6; let top = Infinity, bottom = -Infinity; for (let i = 0; i < inner.length; i++) { const y = slope * inner[i] + m[i] / h; bottom = Math.max(bottom, lo[i] - y); top = Math.min(top, hi[i] - y); } best = Math.max(best, (top - bottom) / 2 / a.ring); }
  }
  return best;
}
/** Share of their strength that the beams of a timber bridge use under a loaded cart. */
export const strain = (b: Bridge) => { const span = b.length / (b.piers.length + 1), beams = 4, own = 2600 * b.wide / beams, cart = 24_000 / beams; return (own * span ** 2 / 8 + (cart * span) / 4) / ((0.24 * 0.3 ** 2) / 6) / 11e6; };

export function drawBridge(b: Batch, g: Bridge, { tint = white, wear = 0.3 }: { tint?: Tint; wear?: number } = {}) {
  const along: V3 = [(g.b[0] - g.a[0]) / g.length, 0, (g.b[1] - g.a[1]) / g.length], side: V3 = [-along[2], 0, along[0]], up: V3 = [0, 1, 0], r = b.random, half = g.wide / 2, fine = b.detail > 1, at = (u: number, y: number, o: number): V3 => [g.a[0] + along[0] * u + side[0] * o, y, g.a[1] + along[2] * u + side[2] * o];
  const tone = (lo = 0.7, k = lo + (1.02 - lo) * r()): Tint => blend([k, k * 0.98, k * 0.94], [k * 0.75, k * 0.78, k * 0.66], wear * 0.5);
  if (g.kind === "timber") {
    const y = g.deck, n = g.piers.length + 1, stops = [0, ...g.piers.map((p) => p.at), g.length];
    for (const p of g.piers) {
      const posts = g.wide > 3.4 ? [-1, 0, 1] : [-1, 1];
      for (const s of posts) b.log("timber", at(p.at, p.foot, s * (half + 0.22)), at(p.at, p.top, s * (half - 0.12)), 0.13, { taper: 0.92, rough: 0.012, tint: tone(0.6) });
      b.beam("timber", at(p.at, p.top + 0.1, -half - 0.18), at(p.at, p.top + 0.1, half + 0.18), 0.26, 0.24, { tint: tone(0.75), rough: 0.01 });
      const low = Math.max(p.foot + 0.9, p.top - 2.2), across = (yy: number) => half - 0.12 + (0.34 * (p.top - yy)) / Math.max(0.5, p.top - p.foot);
      if (p.top - low > 0.7) for (const s of [-1, 1]) b.beam("timber", at(p.at + s * 0.15, low, -s * across(low)), at(p.at + s * 0.15, p.top - 0.1, s * across(p.top)), 0.07, 0.16, { tint: tone(0.7) });
    }
    for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) { const o = (k / 3 - 0.5) * (g.wide - 0.4), m = fine ? 2 : 1; for (let j = 0; j < m; j++) { const u0 = stops[i] + ((stops[i + 1] - stops[i]) * j) / m, u1 = stops[i] + ((stops[i + 1] - stops[i]) * (j + 1)) / m; b.beam("timber", at(u0 - 0.05, y(u0) - 0.2, o), at(u1 + 0.05, y(u1) - 0.2, o), 0.24, 0.3, { tint: tone(0.7) }); } }
    for (const u of [0, g.length]) b.block("base", at(u, y(u) - 0.55, 0), [0.6, 1.1, g.wide + 0.6], along, up, { tint: tone() });
    const m = fine ? g.planks : Math.round(g.planks / 2.5), w = g.length / m;
    for (let i = 0; i < m; i++) { const u = (i + 0.5) * w, slope = (y(u + 0.1) - y(u - 0.1)) / 0.2; b.block("board", at(u, y(u) - 0.03 + (r() - 0.5) * 0.012, (r() - 0.5) * 0.05), [w - 0.012, 0.06, g.wide + 0.1 * r()], vec.unit(vec.add(along, up, slope)), up, { tint: tone(0.62), bevel: 0.008 }); }
    for (const s of [-1, 1]) {
      const posts = steps(0.12, g.length - 0.12, 1.75), o = s * (half - 0.06);
      posts.forEach((u, i) => { b.beam("timber", at(u, y(u) - 0.35, o + s * 0.07), at(u, y(u) + 1.05, o + s * 0.07), 0.12, 0.12, { tint: tone(0.75) }); const e = posts[i + 1]; if (e === undefined) return; b.beam("timber", at(u - 0.06, y(u) + 1.02, o + s * 0.05), at(e + 0.06, y(e) + 1.02, o + s * 0.05), 0.13, 0.08, { tint: tone(0.8) }); b.beam("timber", at(u, y(u) + 0.55, o), at(e, y(e) + 0.55, o), 0.05, 0.1, { tint: tone(0.7) }); if (fine) b.beam("timber", at(u, y(u) + 0.1, o), at(e, y(e) + 0.98, o), 0.045, 0.08, { tint: tone(0.65) }); });
    }
    return;
  }
  // Stone. The ring of each arch, the walls above it, the vault below, the piers and the parapets.
  const head = (u: number) => { for (const a of g.arches) if (u > a.from && u < a.to) return a.centre + Math.sqrt(Math.max(0, a.radius ** 2 - (u - (a.from + a.to) / 2) ** 2)); return undefined; }, s0 = b.span.wall;
  for (const a of g.arches) {
    const m = (a.from + a.to) / 2, th = Math.asin(Math.min(1, (a.to - a.from) / 2 / a.radius)), n = a.stones;
    for (let i = 0; i < n; i++) {
      const q0 = -th + (2 * th * i) / n, q1 = -th + (2 * th * (i + 1)) / n, mid = (q0 + q1) / 2, key = i === n >> 1, long = a.ring * (key ? 1.22 : i % 2 ? 1.05 : 0.96), out: V3 = vec.unit(vec.add([along[0] * Math.sin(mid), 0, along[2] * Math.sin(mid)], up, Math.cos(mid))), way = vec.cross(out, side), t = tone(0.74);
      for (const s of [-1, 1]) b.block("block", vec.add(at(m + Math.sin(mid) * (a.radius + long / 2), a.centre + Math.cos(mid) * (a.radius + long / 2), s * (half - 0.13)), side, s * (key ? 0.06 : 0.03)), [2 * (a.radius + long / 2) * Math.sin((q1 - q0) / 2) - 0.01, long, 0.34], way, out, { tint: t, bevel: 0.02 });
      const v = (q: number, o: number) => at(m + Math.sin(q) * a.radius, a.centre + Math.cos(q) * a.radius, o), arc = (q: number) => (q * a.radius) / s0;
      b.face("wall", [v(q0, -half + 0.02), v(q0, half - 0.02), v(q1, half - 0.02), v(q1, -half + 0.02)].reverse(), [[0, arc(q0)], [g.wide / s0, arc(q0)], [g.wide / s0, arc(q1)], [0, arc(q1)]].reverse() as [number, number][], times(tint, 0.62));
    }
  }
  const stops = [...new Set([...steps(-1.2, g.length + 1.2, fine ? 0.35 : 0.9), ...g.arches.flatMap((a) => [a.from, a.to])])].sort((x, y) => x - y), base = (u: number) => { const p = g.piers.find((q) => Math.abs(q.at - u) <= q.wide / 2 + 1e-6); return p ? p.foot : Math.min(g.deck(0), g.deck(g.length)) - 2.6; }, wallTop = (u: number) => g.deck(u) + 0.78;
  for (let i = 0; i + 1 < stops.length; i++) {
    const u0 = stops[i], u1 = stops[i + 1], m = (u0 + u1) / 2, low = head(m) !== undefined, y0 = low ? (head(u0 + 1e-6) ?? g.arches.find((a) => a.from <= m && a.to >= m)!.spring) : base(m), y1 = low ? (head(u1 - 1e-6) ?? y0) : y0;
    for (const s of [-1, 1]) for (const [o, back] of [[half, false], [half - 0.32, true]] as const) {
      const lo0 = back ? g.deck(u0) - 0.05 : y0, lo1 = back ? g.deck(u1) - 0.05 : y1, rows = back ? 1 : Math.max(1, Math.round((wallTop(m) - Math.min(lo0, lo1)) / (fine ? 0.5 : 1.4)));
      for (let k = 0; k < rows; k++) { const p = (u: number, lo: number, t: number): [V3, [number, number]] => { const yy = lo + (wallTop(u) - lo) * t; return [at(u, yy, s * o), [u / s0, yy / s0]]; }, q = [p(u0, lo0, k / rows), p(u1, lo1, k / rows), p(u1, lo1, (k + 1) / rows), p(u0, lo0, (k + 1) / rows)], damp = (yy: number): Tint => times(tint, 0.62 + 0.38 * Math.min(1, Math.max(0, (yy - (g.piers[0]?.foot ?? y0) - 0.8) / 2))), front = s > 0 !== back, list = front ? q : q.reverse(); b.face("wall", list.map((c) => c[0]), list.map((c) => c[1]), list.map((c) => damp(c[0][1]))); }
    }
    // The road is laid with cobbles between the parapets.
    const o = half - 0.32, sp = b.span.base, road = [at(u0, g.deck(u0), -o), at(u0, g.deck(u0), o), at(u1, g.deck(u1), o), at(u1, g.deck(u1), -o)];
    b.face("base", road, [[0, u0 / sp], [(2 * o) / sp, u0 / sp], [(2 * o) / sp, u1 / sp], [0, u1 / sp]], [0.72, 0.7, 0.66]);
  }
  for (const s of [-1, 1]) for (let u = -1.2, k = 0; u < g.length + 1.19; k++) { const w = Math.min(g.length + 1.2 - u, fine ? 0.55 + 0.25 * r() : 1.6), m = u + w / 2, slope = (wallTop(m + 0.1) - wallTop(m - 0.1)) / 0.2; b.block("block", at(m, wallTop(m) + 0.06, s * (half - 0.16)), [w - 0.01, 0.15, 0.42], vec.unit(vec.add(along, up, slope)), vec.unit(vec.sub(up, [along[0] * slope, 0, along[2] * slope])), { tint: tone(0.76), bevel: 0.04 }); u += w; }
  // Piers part the water with a sharp edge upstream and down.
  for (const p of g.piers) {
    const top = p.top - 0.55, w = p.wide / 2;
    for (const s of [-1, 1]) { const nose = 0.75, tri: Point[] = [[p.at - w, half], [p.at, half + nose], [p.at + w, half]]; for (const [c, e] of [[tri[0], tri[1]], [tri[1], tri[2]]]) { const n = Math.max(1, Math.round((top - p.foot) / 0.6)); for (let k = 0; k < n; k++) { const y0 = p.foot + ((top - p.foot) * k) / n, y1 = p.foot + ((top - p.foot) * (k + 1)) / n, q = [at(c[0], y0, s * c[1]), at(e[0], y0, s * e[1]), at(e[0], y1, s * e[1]), at(c[0], y1, s * c[1])], uv = [[0, y0], [0.9, y0], [0.9, y1], [0, y1]].map(([x, y]): [number, number] => [x / s0, y / s0]); b.face("wall", s > 0 ? q.reverse() : q, s > 0 ? uv.reverse() : uv, times(tint, 0.6 + 0.4 * Math.min(1, Math.max(0, (y0 - p.foot - 0.8) / 1.5)))); } } const cap = [at(tri[0][0], top, s * half), at(tri[1][0], top, s * (half + nose)), at(p.at, top + 0.6, s * half)], cap2 = [at(tri[1][0], top, s * (half + nose)), at(tri[2][0], top, s * half), at(p.at, top + 0.6, s * half)]; for (const f of [cap, cap2]) b.face("block", s > 0 ? [...f].reverse() : f, [[0, 0], [0.5, 0], [0.25, 0.5]], [0.85, 0.84, 0.8]); }
    for (const [u, s] of [[p.at - w, -1], [p.at + w, 1]]) { const spring = Math.min(...g.arches.map((a) => a.spring)) + 0.3, q = [at(u, p.foot, -half), at(u, p.foot, half), at(u, spring, half), at(u, spring, -half)], uv: [number, number][] = [[0, p.foot / s0], [g.wide / s0, p.foot / s0], [g.wide / s0, spring / s0], [0, spring / s0]]; b.face("wall", s > 0 ? q.reverse() : q, s > 0 ? uv.reverse() : uv, times(tint, 0.6)); }
  }
  for (const [u, s] of [[g.arches[0].from, 1], [g.arches.at(-1)!.to, -1]]) { const lo = base(u), hi = g.arches[0].spring + 0.3, q = [at(u, lo, -half), at(u, lo, half), at(u, hi, half), at(u, hi, -half)], uv: [number, number][] = [[0, lo / s0], [g.wide / s0, lo / s0], [g.wide / s0, hi / s0], [0, hi / s0]]; b.face("wall", s > 0 ? q.reverse() : q, s > 0 ? uv.reverse() : uv, times(tint, 0.6)); }
}

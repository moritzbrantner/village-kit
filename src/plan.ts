// From an outline to a building: ranges with roofs of their own, storeys, and the height of the roof at every place.
// A roof is the highest of its ranges, and a range is the lowest of its planes. That is one function of the ground,
// so roofs over any joined plan close by construction and never have to be fitted.
import { across, area, clip, corners, cut, inside, type Point, place, type Rect, rings, type Shape, tidy, union, within } from "./shape.ts";

export type End = "gable" | "hip" | "half" | "joined";
/** Height over the plan: a·x + b·z + c. `up` is the way uphill and `side` tells which face of the range it is. */
export type Plane = { a: number; b: number; c: number; up: Point; side: "left" | "right" | "start" | "end"; range: number; /** Its height over the wall it starts from. */ foot: number };
export type Range = Rect & {
  id: number; storeys: number; pitch: number;
  /** What stands at the start and at the end of its length. */
  ends: [End, End];
  host?: number;
  kind: "range" | "lean" | "dormer" | "tower";
  /** Height of the wall top, and of the ridge. */
  eave: number; ridge: number;
  planes: Plane[];
  /** The walls below the roof. */
  top: Rect;
  /** The wall plan of each storey. Upper storeys may stand forward. */
  walls: Point[][];
  /** The ground its roof covers, with the overhang. */
  cover: Point[];
};
export type Shapes = "I" | "L" | "T" | "U" | "H" | "cross";
export type PlanOptions = {
  /** Corners of the plan in metres, with right angles between them. The street lies towards +z. */
  outline?: Point[];
  /** Or a letter, with the size of its box. */
  shape?: Shapes; width?: number; depth?: number;
  storeys?: number; storey?: number; pitch?: number; end?: Exclude<End, "joined">;
  /** How far each upper storey stands forward. */
  jetty?: number; eaves?: number; verge?: number; dormers?: number;
  /** Ranges that lean on a higher one may have fewer storeys. */
  wings?: "equal" | "lower";
  /** Let the main ridge run towards the street. */
  gable?: boolean;
  tower?: boolean;
};
export type HousePlan = { outline: Point[]; ranges: Range[]; storeys: number; storey: number; options: Required<Pick<PlanOptions, "eaves" | "verge" | "jetty" | "pitch">>; roof(x: number, z: number, skip?: (r: Range) => boolean): number; floor(storey: number): Point[][] };

/** Outlines of the usual plans, `width` along the street and `depth` away from it. */
export function outline(shape: Shapes, width: number, depth: number): Point[] {
  const w = width / 2, d = depth / 2, a = Math.min(width, depth) * (shape === "I" ? 1 : 0.5), b = Math.max(3.4, Math.min(5.6, a));
  const k = Math.max(3.2, b * 0.85);
  switch (shape) {
    case "I": return tidy([[-w, -d], [w, -d], [w, d], [-w, d]]);
    case "L": return tidy([[-w, -d + (depth - b)], [-w, d], [w, d], [w, -d], [w - k, -d], [w - k, d - b], [-w, d - b]]);
    case "T": return tidy([[-w, d - b], [-w, d], [w, d], [w, d - b], [k / 2, d - b], [k / 2, -d], [-k / 2, -d], [-k / 2, d - b]]);
    case "U": return tidy([[-w, -d], [-w, d], [w, d], [w, -d], [w - k, -d], [w - k, d - b], [-w + k, d - b], [-w + k, -d]]);
    case "H": return tidy([[-w, -d], [-w, d], [-w + k, d], [-w + k, b / 2], [w - k, b / 2], [w - k, d], [w, d], [w, -d], [w - k, -d], [w - k, -b / 2], [-w + k, -b / 2], [-w + k, -d]]);
    case "cross": return tidy([[-k / 2, -d], [-k / 2, -b / 2], [-w, -b / 2], [-w, b / 2], [-k / 2, b / 2], [-k / 2, d], [k / 2, d], [k / 2, b / 2], [w, b / 2], [w, -b / 2], [k / 2, -b / 2], [k / 2, -d]]);
  }
}

type Box = { x0: number; z0: number; x1: number; z1: number };
const boxRing = ({ x0, z0, x1, z1 }: Box): Point[] => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
/** The outline as boxes, widest first. Each box after the first touches one before it. */
export function divide(ring: Point[]): Box[] {
  let rest: Shape = [[ring]];
  const found: Box[] = [];
  for (let guard = 0; rest.length && guard < 24; guard++) {
    let best: Box | undefined, score = 0;
    for (const polygon of rest) {
      const outer = polygon[0] as Point[], xs = [...new Set(outer.map((p) => Math.round(p[0] * 1e4) / 1e4))].sort((a, b) => a - b), zs = [...new Set(outer.map((p) => Math.round(p[1] * 1e4) / 1e4))].sort((a, b) => a - b);
      const filled = (i: number, j: number) => inside(outer, (xs[i] + xs[i + 1]) / 2, (zs[j] + zs[j + 1]) / 2);
      for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < zs.length; j++) {
        let top = zs.length - 1;
        for (let k = i; k + 1 < xs.length && filled(k, j); k++) {
          let m = j;
          while (m < top && filled(k, m)) m++;
          top = m;
          const box = { x0: xs[i], z0: zs[j], x1: xs[k + 1], z1: zs[top] }, w = box.x1 - box.x0, d = box.z1 - box.z0;
          if (found.length && !found.some((f) => touch(f, box) > 0.5)) continue;
          const value = Math.min(w, d) * 1000 + w * d;
          if (value > score) { score = value; best = box; }
        }
      }
    }
    if (!best) break;
    found.push(best);
    rest = clip.difference(rest, [boxRing(best)]).filter((p) => Math.abs(area(p[0])) > 0.01);
  }
  return found;
}
/** Length of the edge two boxes share. */
function touch(a: Box, b: Box) {
  const x = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), z = Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0);
  return Math.abs(x) < 1e-3 ? Math.max(0, z) : Math.abs(z) < 1e-3 ? Math.max(0, x) : 0;
}

export const at = (p: Plane, x: number, z: number) => p.a * x + p.b * z + p.c;
/** A plane that has a height at a point and rises by `slope` in a direction. */
const rising = (from: Point, height: number, up: Point, slope: number, side: Plane["side"], range: number): Plane => ({ a: up[0] * slope, b: up[1] * slope, c: height - (from[0] * up[0] + from[1] * up[1]) * slope, up, side, range, foot: height });
export const rangeHeight = (r: Range, x: number, z: number) => Math.min(...r.planes.map((p) => at(p, x, z)));

function finish(r: Omit<Range, "planes" | "cover" | "walls" | "top"> & { walls?: Point[][] }, eaves: number, verge: number, top: Rect): Range {
  // Roof planes start from the walls of the top storey.
  const l = top.length / 2, w = top.span / 2, { along, pitch, eave, id } = r, q: Point = [-along[1], along[0]], flip = ([x, z]: Point): Point => [-x, -z];
  const planes: Plane[] = r.kind === "lean" ? [rising(place(top, l, 0), eave, flip(along), pitch, "end", id)]
    : [rising(place(top, 0, w), eave, flip(q), pitch, "right", id), rising(place(top, 0, -w), eave, q, pitch, "left", id)];
  if (r.kind !== "lean") for (const [i, end] of r.ends.entries()) {
    if (end !== "hip" && end !== "half") continue;
    const up = i ? flip(along) : along, foot = place(top, i ? l : -l, 0), steep = r.kind === "tower" ? pitch : Math.max(pitch, 1.15);
    planes.push(rising(foot, eave + (end === "half" ? (r.ridge - eave) * 0.52 : 0), up, steep, i ? "end" : "start", id));
  }
  const over = (end: End) => (end === "joined" ? 0 : end === "gable" ? verge : r.kind === "dormer" ? verge : end === "half" ? verge : eaves);
  const cover = r.kind === "lean" ? corners(top, [eaves, verge, 0, verge]) : corners(top, [over(r.ends[1]), eaves, over(r.ends[0]), eaves]);
  return { ...r, planes, cover, top, walls: r.walls ?? [] };
}
/** A range that is flush with the end of its host must not hang its eaves out in front of the host's gable. */
function flush(r: Range, top: Rect, verge: number): Range {
  // Behind a coped gable the tiles stop short of the wall's face, on both roofs alike.
  const l = top.length / 2 + Math.min(0, verge), w = top.span / 2, beyond = [1, -1].map((e) => [place(top, e * l, -w), place(top, e * l, w), place(top, e * (l + 9), w), place(top, e * (l + 9), -w)]);
  const left = clip.difference([r.cover], ...beyond.map((b) => [b] as [Point[]]));
  if (left.length === 1) r.cover = rings(left)[0];
  else if (left.length) r.cover = rings(left).sort((a, b) => Math.abs(area(b)) - Math.abs(area(a)))[0];
  return r;
}

/** Lay out a house. Every length is in metres, and the ground floor is at height 0. */
export function plan(options: PlanOptions): HousePlan {
  const { width = 11, depth = 7, storeys = 1, storey = 2.55, pitch = 1, end = "gable", jetty = 0, eaves = 0.45, verge = 0.3, dormers = 0, wings = "equal" } = options;
  const line = tidy(options.outline ?? outline(options.shape ?? "I", width, depth));
  if (line.length < 4 || line.some((p, i) => { const q = line[(i + 1) % line.length]; return Math.min(Math.abs(p[0] - q[0]), Math.abs(p[1] - q[1])) > 0.02; })) throw new Error("A plan needs right angles, with its sides along x and z. Turn the finished house instead of its plan.");
  const boxes = divide(line), ranges: Range[] = [];
  const eave = storeys * storey;
  /** A storey stands forward over the street, on the ends of its joists. These run across the main range. */
  const grown = (r: Rect, s: number): Rect => {
    const side = across(r.along)[1];
    return !jetty || !s || Math.abs(side) < 0.5 ? r : { ...r, centre: place(r, 0, (side * jetty * s) / 2), span: r.span + jetty * s };
  };
  boxes.forEach((box, id) => {
    const w = box.x1 - box.x0, d = box.z1 - box.z0, centre: Point = [(box.x0 + box.x1) / 2, (box.z0 + box.z1) / 2];
    if (!id) {
      const alongX = options.gable === undefined ? w >= d : !options.gable, r: Rect = { centre, along: alongX ? [1, 0] : [0, 1], length: alongX ? w : d, span: alongX ? d : w };
      const top = grown(r, storeys - 1), rise = (top.span / 2) * pitch;
      ranges.push(finish({ ...r, id, storeys, pitch, ends: [end, end], kind: "range", eave, ridge: eave + rise, walls: Array.from({ length: storeys }, (_, s) => corners(grown(r, s))) }, eaves, verge, top));
      return;
    }
    // It leans on the range with which it shares the longest edge.
    let host = 0, most = 0;
    for (let i = 0; i < id; i++) { const t = touch(boxes[i], box); if (t > most + 1e-6) { most = t; host = i; } }
    const h = ranges[host], hb = boxes[host], beside = Math.min(Math.abs(hb.x1 - box.x0), Math.abs(hb.x0 - box.x1)) < 1e-3;
    const away: Point = beside ? [box.x0 >= hb.x1 - 1e-3 ? 1 : -1, 0] : [0, box.z0 >= hb.z1 - 1e-3 ? 1 : -1];
    const reach = beside ? w : d, wide = beside ? d : w, levels = Math.max(1, Math.min(h.storeys, wings === "lower" ? storeys - 1 : storeys));
    const onSide = Math.abs(away[0] * h.along[0] + away[1] * h.along[1]) < 0.5;
    if (reach < 2.3 || reach < wide * 0.32) {
      // Too shallow for a ridge: the roof runs down from the wall of its host.
      const under = Math.max(1, levels - 1), head = under * storey + (under < h.storeys ? 0.45 : 0), slope = Math.min(0.62, Math.max(0.16, (head - (under - 1) * storey - 1.95) / reach)), low = head - slope * reach;
      const r: Rect = { centre, along: away, length: reach, span: wide };
      ranges.push(finish({ ...r, id, storeys: under, pitch: slope, ends: ["joined", "gable"], host, kind: "lean", eave: low, ridge: head, walls: Array.from({ length: under }, () => corners(r)) }, eaves * 0.7, verge * 0.7, r));
      return;
    }
    // Its ridge runs on into the host, up to the host's own ridge.
    const into = !onSide ? 0.06 : (h.top.span - (h.top.span - h.span) * (away[1] > 0 ? 2 : 0)) / 2, r: Rect = { centre: [centre[0] - (away[0] * into) / 2, centre[1] - (away[1] * into) / 2], along: away, length: reach + into, span: wide };
    const own = levels * storey, room = h.ridge - own - 0.02, slope = Math.min(pitch, room / (wide / 2));
    const top = r;
    const made = (finish({ ...r, id, storeys: levels, pitch: slope, ends: ["joined", end], host, kind: "range", eave: own, ridge: own + (wide / 2) * slope, walls: Array.from({ length: levels }, (_, s) => corners(r)) }, eaves, verge, top));
    ranges.push(onSide ? flush(made, h.top, verge) : made);
  });
  if (options.tower) addTower();
  addDormers();
  // A coped gable rises past its slates, so the roof over a wall goes as far as the wall.
  const roof = (x: number, z: number, skip?: (r: Range) => boolean) => { let y = -Infinity; for (const r of ranges) if (!skip?.(r) && (inside(r.cover, x, z) || verge < 0 && over(r, x, z))) y = Math.max(y, rangeHeight(r, x, z)); return y; };
  return { outline: line, ranges, storeys, storey, options: { eaves, verge, jetty, pitch }, roof, floor: (s) => rings(union(ranges.filter((r) => r.walls.length > s).map((r) => r.walls[s]))) };

  function over(r: Range, x: number, z: number) { const [s, t] = within(r.top, x, z); return Math.abs(s) < r.top.length / 2 + 0.01 && Math.abs(t) < r.top.span / 2 + 0.01; }
  /** A tower over the street end of a church. */
  function addTower() {
    const h = ranges[0], side = Math.min(h.span * 0.74, 5), towards = h.along[1] !== 0 ? h.along[1] : 1, high = eave + (h.ridge - eave) + 1.6;
    const r: Rect = { centre: place(h, towards * (h.length / 2 + side / 2 - 0.4), 0), along: h.along, length: side, span: side }, n = Math.round(high / storey), id = ranges.length;
    ranges.push(finish({ ...r, id, storeys: n, pitch: 3.1, ends: ["hip", "hip"], kind: "tower", eave: n * storey, ridge: n * storey + (side / 2) * 3.1, walls: Array.from({ length: n }, () => corners(r)) }, 0.3, 0.3, r));
  }
  /** Dormers are small ranges that sit in a slope and look out over the eaves. */
  function addDormers() {
    if (!dormers) return;
    const h = ranges[0], q: Point = [-h.along[1], h.along[0]], street = q[1] > 0.5 ? 1 : q[1] < -0.5 ? -1 : 1, half = h.top.span / 2, rise = h.ridge - h.eave;
    if (rise < 1.9) return;
    const wide = 1.35, face = rise * 0.24 / h.pitch, sill = h.eave + face * h.pitch, head = Math.min(sill + 1.15, h.ridge - 0.45), slope = Math.min(h.pitch, (h.ridge - 0.2 - head) / (wide / 2)), back = (head + (wide / 2) * slope - h.eave) / h.pitch;
    const taken = ranges.filter((r) => r.id && r.kind === "range").map((r) => within(h, ...r.centre)).filter(([, t]) => t * street > 0).map(([s], i) => [s, ranges.filter((r) => r.id && r.kind === "range")[i].span / 2 + 1.3]);
    const room = h.length - (h.ends[0] === "gable" ? 1.8 : 4.2);
    for (let i = 0; i < dormers; i++) {
      const s = dormers === 1 ? 0 : -room / 2 + (room * (i + 0.5)) / dormers;
      if (taken.some(([c, w]) => Math.abs(s - c) < w) || room / dormers < wide + 0.7) continue;
      const length = back - face, r: Rect = { centre: place(h.top, s, street * (half - face - length / 2)), along: [q[0] * street, q[1] * street], length, span: wide }, id = ranges.length;
      ranges.push(finish({ ...r, id, storeys: 0, pitch: slope, ends: ["joined", "gable"], host: 0, kind: "dormer", eave: head, ridge: head + (wide / 2) * slope }, 0.16, 0.2, r));
    }
  }
}

/** One face of the roof: the plane, and the ground below it where nothing else lies higher. */
export type Patch = { plane: Plane; range: Range; shape: Shape };
export function patches(p: HousePlan): Patch[] {
  const out: Patch[] = [];
  for (const r of p.ranges) for (const plane of r.planes) {
    let own = r.cover;
    for (const o of r.planes) if (o !== plane) own = cut(own, o.a - plane.a, o.b - plane.b, plane.c - o.c);
    if (own.length < 3 || Math.abs(area(own)) < 1e-4) continue;
    // Under the walls of a higher range this face would lie indoors. A plane that ties goes to the first.
    const hidden: Point[][] = [];
    for (const o of p.ranges) {
      if (o === r) continue;
      // Eaves of one height meet in a valley too. Eaves far above only hang over it.
      let higher = !o.walls.length ? corners(o) : Math.abs(o.eave - r.eave) < 0.1 ? o.cover : o.walls[o.walls.length - 1];
      for (const m of o.planes) higher = higher.length ? cut(higher, m.a - plane.a, m.b - plane.b, plane.c - m.c + (o.id < r.id ? 0 : 1e-6)) : higher;
      if (higher.length > 2 && Math.abs(area(higher)) > 1e-5) hidden.push(higher);
    }
    const shape = hidden.length ? clip.difference([own], ...hidden.map((h) => [h] as [Point[]])) : ([[own]] as Shape);
    if (shape.length) out.push({ plane, range: r, shape });
  }
  return out;
}

/** The height of the roof along a line, as corners [distance, height]. Walls end below it. */
export function profile(p: HousePlan, a: Point, b: Point, skip?: (r: Range) => boolean): Point[] {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l;
  const lines = p.ranges.filter((r) => !skip?.(r)).flatMap((r) => r.planes.map((q) => ({ m: q.a * dx + q.b * dz, n: at(q, a[0], a[1]) }))), us = new Set([0, l]);
  for (let i = 0; i < lines.length; i++) for (let j = i + 1; j < lines.length; j++) { const u = (lines[j].n - lines[i].n) / (lines[i].m - lines[j].m); if (u > 1e-4 && u < l - 1e-4) us.add(u); }
  const inward = 1e-4, nx = dz * inward, nz = -dx * inward;
  const points = [...us].sort((x, y) => x - y).map((u) => [u, p.roof(a[0] + dx * Math.min(l - 1e-5, Math.max(1e-5, u)) + nx, a[1] + dz * Math.min(l - 1e-5, Math.max(1e-5, u)) + nz, skip)] as Point);
  return points.filter(([u, y], i) => { const o = points[i - 1], q = points[i + 1]; return !o || !q || Math.abs(o[1] + ((q[1] - o[1]) * (u - o[0])) / (q[0] - o[0]) - y) > 2e-3; });
}

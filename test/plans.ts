// The houses that the tests look at: every style on every plan, in a small and a large size.
import { frameOf } from "../src/frame.ts";
import { plan, type Shapes } from "../src/plan.ts";
import { type HouseUse, type Layout, layout } from "../src/rooms.ts";
import { type Style, styles } from "../src/styles.ts";

export const shapes: Shapes[] = ["I", "L", "T", "U", "H", "cross"];
export function house(style: Style, shape: Shapes, width: number, depth: number, storeys: number, use: HouseUse = "house", dormers = 0): Layout {
  const church = use === "church";
  const p = plan({ shape, width, depth, storeys, storey: church ? 4.2 : style.storey, pitch: style.pitch, end: style.end, jetty: style.jetty, eaves: style.eaves, verge: style.verge, gable: style.gable && shape === "I" ? true : undefined, tower: church, dormers });
  return layout(p, style, 1, use);
}
export const all: { name: string; layout: Layout }[] = styles.flatMap((s) => shapes.flatMap((shape) => [[10, 6.5], [13, 10], [15, 11]].filter(([w]) => shape === "I" || w > 11).flatMap(([w, d]) => [1, 2].map((n) => ({ name: `${s.id} ${shape} ${w}x${d} with ${n} storeys`, layout: house(s, shape, w, d, n) })))));
export const churches = styles.map((s) => ({ name: `${s.id} church`, layout: house(s, "I", 13, 7, 1, "church") }));
export { frameOf };

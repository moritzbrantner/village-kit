import type { ShowScene } from "@moritzbrantner/asset-kit-core/stage";
import { house } from "../src/house.ts";
import type { Shapes } from "../src/plan.ts";
import type { HouseUse } from "../src/rooms.ts";
import { style } from "../src/styles.ts";
import { shopOf, styleChoice } from "./shop.ts";

const plot: ShowScene = {
  id: "plot", title: "A house from its plot", text: "…", mood: "day", ground: "grass", camera: { position: [9, 4.5, 15], target: [0, 3, 0], fov: 38 },
  controls: [styleChoice(),
    { key: "shape", label: "Plan", type: "choice", options: ["I", "L", "T", "U", "H", "cross"].map((value) => ({ value, label: value })), value: "L" },
    { key: "width", label: "Width", type: "range", min: 9, max: 16, step: 0.5, value: 12 }, { key: "depth", label: "Depth", type: "range", min: 6, max: 12, step: 0.5, value: 9.5 },
    { key: "storeys", label: "Storeys", type: "range", min: 1, max: 3, step: 1, value: 2 }, { key: "wear", label: "Wear", type: "range", min: 0, max: 1, step: 0.05, value: 0.3 },
    { key: "use", label: "Use", type: "choice", options: ["house", "shop", "inn", "church"].map((value) => ({ value, label: value })), value: "house" },
    { key: "hour", label: "Hour", type: "range", min: 0, max: 24, step: 0.25, value: 14, live: true }, { key: "detail", label: "Detail", type: "range", min: 0, max: 2, step: 1, value: 2 }, { key: "seed", label: "Seed", type: "seed", value: 3 }],
  async build(stage, v) {
    const s = style(String(v.style)), shop = await shopOf(stage, s.id), church = v.use === "church";
    const h = house(s, shop.finish, { shape: v.shape as Shapes, width: Number(v.width), depth: Number(v.depth), storeys: church ? 1 : Number(v.storeys), dormers: Number(v.storeys) > 1 ? 0 : 2, wear: Number(v.wear), use: v.use as HouseUse, detail: Number(v.detail) as 2, seed: Number(v.seed) });
    h.object.position.y = s.plinth;
    const set = (q: typeof v) => { shop.hour.value = Number(q.hour); };
    set(v);
    return { object: h.object, set, facts: () => ({ Rooms: h.layout.rooms.length, Timbers: h.frame.members.size, Triangles: h.triangles }) };
  },
};
export const scenes: ShowScene[] = [plot];

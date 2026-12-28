import type { Control, Stage } from "@moritzbrantner/asset-kit-core/stage";
import type * as THREE from "three";
import { type Clock, follow } from "../src/lamps.ts";
import type { Finish } from "../src/mesh.ts";
import { dress, readFinishes, style, styles } from "../src/styles.ts";

export type Shop = { finish: Finish; hour: Clock };
const open = new Map<string, Promise<Shop>>();
/** The finishes of one style from the kit, with windows that follow a clock. */
export function shopOf(stage: Stage, id: string) {
  let shop = open.get(id);
  if (!shop) open.set(id, shop = stage.load(`finishes-${id}`).then(({ scene }) => {
    const finish = dress(readFinishes(scene), style(id)), hour = { value: 12 };
    follow(finish("glass") as THREE.MeshStandardMaterial, hour);
    return { finish, hour };
  }));
  return shop;
}
export const styleChoice = (value = "weald"): Control => ({ key: "style", label: "Way of building", type: "choice", options: styles.map((s) => ({ value: s.id, label: s.title })), value });

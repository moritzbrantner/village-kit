// A style is a way of building. It decides what carries the house, how the corners are made, what lies on the roof and
// how steep that has to be, and only then which finish each part wears.
import * as THREE from "three";
import { type Finish, hex, type Tint } from "./mesh.ts";
import type { End } from "./plan.ts";

/** What a part is for, with the plain colour a caller without textures sees. */
export const roles = {
  wall: "#cdbfa2", worn: "#a08f74", inner: "#cfc5b0", timber: "#4a3a2e", board: "#7d6343", base: "#7c776c", stack: "#8a5a46", block: "#a39a87",
  cover: "#8a7550", aged: "#5f5646", iron: "#2c2c2e", paint: "#d8d8d4", linen: "#dedcd4", glass: "#1d262b", leaf: "#6f7d3c",
} as const;
export type Role = keyof typeof roles;
export type Cover = "thatch" | "slate" | "turf" | "tile";
export type FenceKind = "wattle" | "rail" | "picket" | "dry-wall";
export type Style = {
  id: string; title: string; about: string;
  /** What carries the roof: a braced frame, walls of stone or brick, or stacked logs. */
  build: "frame" | "stone" | "log" | "brick";
  cover: Cover;
  /** Rise of the roof for each metre it runs. Straw has to shed water fast, turf has to stay up there. */
  pitch: number; end: Exclude<End, "joined">; eaves: number; verge: number;
  storey: number; jetty: number; wall: number; plinth: number;
  /** Where the chimney stands: between two rooms, or in the gable wall. */
  hearth: "between" | "gable";
  /** Whether the ridge runs along the street or towards it. */
  gable: boolean;
  fence: FenceKind; bridge: "arch" | "timber";
  use: Record<Role, string>; span: Record<Role, number>;
  /** Colours of doors and shutters, and of the wall itself from house to house. */
  paints: Tint[]; tints: Tint[];
  lamp: string; ground: string;
};
/** Metres that the photograph of each finish covers. */
const metres: Record<string, number> = {
  "Lime plaster": 2.6, "Lime plaster worn": 2.2, Oak: 1.1, "Sawn oak": 0.9, "Tarred pine": 1.2, Rubble: 2.5, Fieldstone: 2.3, "Dressed stone": 1.6, Brick: 1.12, "Brick worn": 1.25,
  Thatch: 1.7, "Thatch worn": 1.7, Clay: 1.3, Slate: 1.5, "Stone slate": 1.5, Turf: 1.8, Iron: 0.8, Paint: 0.9, Linen: 0.6, Glass: 1, Leaf: 1,
};
const common = { iron: "Iron", paint: "Paint", linen: "Linen", glass: "Glass", leaf: "Leaf", block: "Dressed stone", board: "Sawn oak", inner: "Lime plaster" };
const make = (s: Omit<Style, "span" | "use" | "paints" | "tints"> & { use: Record<Exclude<Role, keyof typeof common>, string>; paints: string[]; tints: string[] }): Style => {
  const use = { ...common, ...s.use } as Record<Role, string>;
  return { ...s, use, paints: s.paints.map(hex), tints: s.tints.map(hex), span: Object.fromEntries(Object.entries(use).map(([r, f]) => [r, metres[f] ?? 1])) as Record<Role, number> };
};

export const styles: Style[] = [
  make({ id: "weald", title: "Weald", about: "Oak frames filled with plaster. Upper storeys stand out over the street under thick straw.", build: "frame", cover: "thatch", pitch: 1.12, end: "half", eaves: 0.55, verge: 0.35, storey: 2.5, jetty: 0.38, wall: 0.2, plinth: 0.45, hearth: "between", gable: false, fence: "wattle", bridge: "timber",
    use: { wall: "Lime plaster", worn: "Lime plaster worn", timber: "Oak", base: "Fieldstone", stack: "Brick worn", cover: "Thatch", aged: "Thatch worn" },
    paints: ["#5d6b4a", "#7a4a34", "#4a5a66", "#8a7a55", "#6b3f38"], tints: ["#fffaf0", "#fbe9c8", "#f6dcc0", "#fff4dd", "#f0dfb8"], lamp: "#ffb765", ground: "#d8cdb8" }),
  make({ id: "dale", title: "Dale", about: "Rubble walls with dressed corners, stone slates, coped gables and a stack on each end.", build: "stone", cover: "slate", pitch: 0.92, end: "gable", eaves: 0.22, verge: -0.06, storey: 2.45, jetty: 0, wall: 0.5, plinth: 0.25, hearth: "gable", gable: false, fence: "dry-wall", bridge: "arch",
    use: { wall: "Rubble", worn: "Rubble", timber: "Oak", base: "Rubble", stack: "Rubble", cover: "Stone slate", aged: "Stone slate" },
    paints: ["#e8e4d8", "#4e6157", "#3f566b", "#6d7f86", "#e2dcc8"], tints: ["#ffffff", "#f4ead8", "#fff6e6", "#ece8e0"], lamp: "#ffc27a", ground: "#d6d0c2" }),
  make({ id: "fjord", title: "Fjord", about: "Tarred logs notched at the corners, on boulders, under birch bark and living turf.", build: "log", cover: "turf", pitch: 0.56, end: "gable", eaves: 0.6, verge: 0.55, storey: 2.4, jetty: 0, wall: 0.24, plinth: 0.5, hearth: "between", gable: false, fence: "rail", bridge: "timber",
    use: { wall: "Tarred pine", worn: "Tarred pine", timber: "Tarred pine", base: "Fieldstone", stack: "Fieldstone", cover: "Turf", aged: "Turf" },
    paints: ["#8c2f22", "#c9962f", "#2f5a63", "#e6e0d0", "#40583a"], tints: ["#ffffff", "#f0e2cf", "#e4d4c4", "#fff0dc"], lamp: "#ffb060", ground: "#c9c6b8" }),
  make({ id: "hansa", title: "Hansa", about: "A brick town with stepped gables to the street, arched windows and red tiles.", build: "brick", cover: "tile", pitch: 1.28, end: "gable", eaves: 0.24, verge: -0.06, storey: 2.9, jetty: 0, wall: 0.36, plinth: 0.35, hearth: "between", gable: true, fence: "picket", bridge: "arch",
    use: { wall: "Brick", worn: "Brick worn", timber: "Oak", base: "Brick worn", stack: "Brick", cover: "Clay", aged: "Clay" },
    paints: ["#2f5140", "#ece7da", "#7c2a22", "#2d4560", "#ece7da"], tints: ["#d9e4e6", "#d2cec8", "#e2dace", "#c8c4c2"], lamp: "#ffc070", ground: "#cfc8c0" }),
];
export const style = (id: string) => styles.find((s) => s.id === id) ?? styles[0];

export type Book = Map<string, THREE.MeshStandardMaterial>;
/** Read a `finishes` piece: one mesh for each finish, named by its material. */
export function readFinishes(scene: THREE.Object3D): Book {
  const book: Book = new Map();
  scene.traverse((o) => { const mesh = o as THREE.Mesh; if (mesh.isMesh) for (const m of [mesh.material].flat()) book.set(m.name, m as THREE.MeshStandardMaterial); });
  return book;
}
/** The materials of a style. They multiply their photograph with the colour of each corner. */
export function dress(book: Book, s: Style): Finish {
  const made = new Map<string, THREE.MeshStandardMaterial>();
  return (role) => {
    const name = s.use[role];
    let material = made.get(name);
    if (!material) {
      const source = book.get(name);
      if (!source) throw new Error(`The finishes piece has no ${name}`);
      made.set(name, material = source.clone());
      material.name = name;
      material.vertexColors = true;
      if (role === "linen" || role === "leaf") material.side = THREE.DoubleSide;
      if (role === "glass") { material.emissive = new THREE.Color(s.lamp); material.emissiveIntensity = 0; }
    }
    return material;
  };
}
/** Plain colours, for tests and for any caller without the finishes. */
export function plain(): Finish {
  const made = new Map<Role, THREE.MeshStandardMaterial>();
  return (role) => { let m = made.get(role); if (!m) made.set(role, m = new THREE.MeshStandardMaterial({ name: role, color: roles[role], vertexColors: true, roughness: 0.8 })); return m; };
}

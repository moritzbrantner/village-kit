import type { Source } from "@moritzbrantner/asset-kit-core";

// `KIT_SOURCES=<folder>` reads the archives from a folder while they are being changed.
const local = process.env.KIT_SOURCES, from = (file: string) => (local ? new URL(file, `file://${local.replace(/\/?$/, "/")}`).href : `https://github.com/moritzbrantner/village-kit/releases/download/sources-v1/${file}`);
export const sources: Source[] = [
  { name: "parts", url: from("village-finishes.tar"), sha256: "5f1141b86d0155dcf010fc8cab1841013d7771bb6f08672b3a59fe19a49f8bce", license: "CC0-1.0", credit: "Photographs by ambientCG and Poly Haven" },
  // Plants to dress the scenes, cut from a build of vegetation-kit by scripts/trees.ts, because that kit's whole release is large.
  { name: "village-trees", url: from("village-trees.tar"), sha256: "fa807e2dc44190cb4298d0f64c8c2f2f81125db9770d7ef00efa6cddab5328d2", license: "MIT AND CC0-1.0", credit: "Moritz Brantner, vegetation-kit at 0190ddd, with leaf and bark scans by ambientCG and bark by Quaternius (CC0)", publish: ["tree.apple", "tree.pear", "tree.oak", "tree.birch", "bush.hawthorn-1", "bush.elder-1"], family: "Trees and bushes" },
];

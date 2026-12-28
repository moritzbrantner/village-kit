import type { Source } from "@moritzbrantner/asset-kit-core";

// `KIT_SOURCES=<folder>` reads the archives from a folder while they are being changed.
const local = process.env.KIT_SOURCES, from = (file: string) => (local ? new URL(file, `file://${local.replace(/\/?$/, "/")}`).href : `https://github.com/moritzbrantner/village-kit/releases/download/sources-v1/${file}`);
export const sources: Source[] = [
  { name: "parts", url: from("village-parts.tar"), sha256: "d6febc72fffb03f80dfbf09e777012ccc492f32022118f96b3bb2dc883a9b900", license: "CC0-1.0", credit: "Photographs by ambientCG and Poly Haven", publish: "*", family: "Finishes" },
  // asset-tooling replaces this bundle in place, so the exact archive is kept beside this kit.
  { name: "village-garden", url: from("village-garden.kit.tar"), sha256: "e0389cdf1408c5f4b51a703d527b068999a8bdb8eadd83076541709a5589d1d4", license: "MIT AND CC0-1.0", credit: "Moritz Brantner, asset-tooling release village-garden of 2026, with bark by Quaternius and scans by Poly Haven (CC0)", family: "Garden",
    publish: ["apple", "apple-2", "pear", "pear-2", "plum", "bed.dug", "bed.raised", "crop.beans", "crop.cabbage", "crop.herbs", "crop.leek", "yard.haystack", "yard.handcart", "yard.trough", "yard.chopping-block"].map((n) => `village-garden.kit.${n}`) },
];

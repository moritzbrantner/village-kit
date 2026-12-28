import type { Source } from "@moritzbrantner/asset-kit-core";

// `KIT_SOURCES=<folder>` reads the archives from a folder while they are being changed.
const local = process.env.KIT_SOURCES, from = (file: string) => (local ? new URL(file, `file://${local.replace(/\/?$/, "/")}`).href : `https://github.com/moritzbrantner/village-kit/releases/download/sources-v1/${file}`);
export const sources: Source[] = [
  { name: "parts", url: from("village-parts.tar"), sha256: "d6febc72fffb03f80dfbf09e777012ccc492f32022118f96b3bb2dc883a9b900", license: "CC0-1.0", credit: "Photographs by ambientCG and Poly Haven", publish: "*", family: "Finishes" },
];

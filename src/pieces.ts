import type { BuildContext, MadePiece } from "@moritzbrantner/asset-kit-core";
import { dress, readFinishes, style, styles } from "./styles.ts";

/** Every piece the kit writes to a file. */
export async function* pieces(context: BuildContext, only?: RegExp): AsyncIterable<MadePiece> {
  for (const s of styles) { void dress(readFinishes((await context.load("parts", `finishes-${s.id}`)).scene), style(s.id)); void only; }
}

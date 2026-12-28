import { defineKit } from "@moritzbrantner/asset-kit-core";
import { sources } from "./kit.sources.ts";
import { pieces } from "./src/pieces.ts";

export default defineKit({
  name: "village-kit",
  title: "Village",
  sources,
  grounds: ["grass", "forest", "dirt", "rock", "cobbles"],
  budget: { triangles: 260_000, materials: 16, megabytes: 300 },
  pieces: (context) => pieces(context, process.env.KIT_ONLY ? new RegExp(process.env.KIT_ONLY) : undefined),
});

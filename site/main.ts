import { showcase } from "@moritzbrantner/asset-kit-core/stage";
import { scenes } from "./scenes.ts";

await showcase({
  title: "Village",
  tagline: "Houses, streets and bridges that fit their ground and carry their load.",
  repository: "https://github.com/moritzbrantner/village-kit",
  theme: { accent: "#d9a25f", paper: "#1d1b19", ink: "#efe8db" },
  scenes,
});

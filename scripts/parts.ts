// Packs the finishes that scripts/finishes.py made into one archive, a piece for each style. `kit.sources.ts` pins it.
//   bun scripts/parts.ts <out.tar>
import { mkdir, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { defineKit, type MadePiece } from "@moritzbrantner/asset-kit-core";
import { buildKit } from "@moritzbrantner/asset-kit-core/build";
import * as THREE from "three";
import { styles } from "../src/styles.ts";

const [out] = process.argv.slice(2);
if (!out) throw new Error("Usage: bun scripts/parts.ts <out.tar>");
const finishes = resolve(".kit/finishes"), index = await Bun.file(join(finishes, "finishes.json")).json() as { name: string; slug: string; photograph: string; by: string }[];
async function texture(slug: string, kind: string) {
  const map = new THREE.Texture();
  map.name = `${slug}-${kind}`;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  if (kind === "color") map.colorSpace = THREE.SRGBColorSpace;
  map.userData.image = { bytes: new Uint8Array(await Bun.file(join(finishes, `${slug}-${kind}.jpg`)).arrayBuffer()), mimeType: "image/jpeg" };
  return map;
}
const plain: Record<string, THREE.MeshStandardMaterialParameters> = { Glass: { color: "#141a1c", roughness: 0.12, metalness: 0.0 }, Leaf: { color: "#ffffff", roughness: 0.75, metalness: 0 } };
const pieces: MadePiece[] = [];
for (const style of styles) {
  const book = new THREE.Group(), names = [...new Set(Object.values(style.use))];
  book.name = `finishes-${style.id}`;
  for (const [i, name] of names.entries()) {
    let material: THREE.MeshStandardMaterial;
    if (plain[name]) material = new THREE.MeshStandardMaterial({ name, ...plain[name] });
    else {
      const found = index.find((f) => f.name === name);
      if (!found) throw new Error(`No finish ${name}`);
      const [map, normalMap, orm] = await Promise.all(["color", "normal", "orm"].map((k) => texture(found.slug, k)));
      material = new THREE.MeshStandardMaterial({ name, map, normalMap, roughnessMap: orm, metalnessMap: orm, aoMap: orm, metalness: 1, roughness: 1 });
    }
    const swatch = new THREE.Mesh(new THREE.SphereGeometry(0.4, 40, 24), material);
    swatch.name = name;
    swatch.position.set((i % 4) - 1.5, 0.45 + Math.floor(i / 4), 0);
    book.add(swatch);
  }
  const used = index.filter((f) => names.includes(f.name));
  pieces.push({ key: book.name, title: `${style.title} finishes`, family: "Finishes", model: book, collision: "none", license: "CC0-1.0", credit: `Photographs by ${[...new Set(used.map((f) => f.by))].sort().join(" and ")}`, data: { use: style.use, photographs: Object.fromEntries(used.map((f) => [f.name, `${f.photograph}, ${f.by}`])) } });
}
const root = resolve(".kit/parts");
await rm(root, { recursive: true, force: true });
await mkdir(root, { recursive: true });
await buildKit(defineKit({ name: "village-parts", title: "Village parts", budget: { triangles: 60_000, materials: 20, megabytes: 40 }, pieces: async () => pieces }), root);
await writeFile(resolve(out), Bun.spawnSync(["tar", "--sort=name", "--mtime=2026-01-01", "--owner=0", "--group=0", "-cf", "-", "-C", join(root, "dist/kit"), "."]).stdout);
console.log(`${pieces.length} pieces`, new Bun.CryptoHasher("sha256").update(await Bun.file(resolve(out)).arrayBuffer()).digest("hex"));

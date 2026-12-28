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
// Relief shows in raking light, so surfaces of single stones, straws and bricks keep theirs at full size.
const deep = ["brick", "brick-worn", "rubble", "fieldstone", "thatch", "stone-slate", "tarred-pine"], work = resolve(".kit/ktx");
await mkdir(work, { recursive: true });
/** Textures are KTX2, which a graphics card reads as it is. Colour and roughness are small, relief is exact. */
async function encode(slug: string, kind: string) {
  const from = join(finishes, `${slug}-${kind}.jpg`), size = kind === "color" || (kind === "normal" && deep.includes(slug)) ? 1024 : 512, bytes = await Bun.file(from).arrayBuffer(), name = `${slug}-${kind}-${size}-${new Bun.CryptoHasher("sha256").update(bytes).digest("hex").slice(0, 10)}`, out = join(work, `${name}.ktx2`);
  if (await Bun.file(out).exists()) return out;
  const png = join(work, `${name}.png`), color = kind === "color";
  const made = Bun.spawnSync(["../venv/bin/python", "-I", "-c", "import sys; from PIL import Image; Image.open(sys.argv[1]).convert('RGB').resize((int(sys.argv[3]),) * 2, Image.LANCZOS).save(sys.argv[2])", from, png, String(size)]);
  if (made.exitCode) throw new Error(String(made.stderr));
  const run = Bun.spawn(["ktx", "create", "--format", color ? "R8G8B8_SRGB" : "R8G8B8_UNORM", "--assign-tf", color ? "srgb" : "linear", "--assign-primaries", "bt709", "--generate-mipmap", "--threads", "2", ...(kind === "normal" ? ["--encode", "uastc", "--uastc-quality", "1", "--uastc-rdo", "--uastc-rdo-l", "3", "--zstd", "20"] : ["--encode", "basis-lz", "--clevel", "2", "--qlevel", color ? "190" : "150"]), png, out], { stderr: "pipe" });
  if (await run.exited) throw new Error(await new Response(run.stderr).text());
  await rm(png);
  return out;
}
const todo = index.flatMap((f) => ["color", "normal", "orm"].map((kind) => [f.slug, kind] as const)), files = new Map<string, string>();
await Promise.all(Array.from({ length: 3 }, async () => { for (let next = todo.pop(); next; next = todo.pop()) files.set(next.join(), await encode(...next)); }));
async function texture(slug: string, kind: string) {
  const map = new THREE.Texture();
  map.name = `${slug}-${kind}`;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  if (kind === "color") map.colorSpace = THREE.SRGBColorSpace;
  map.userData.image = { bytes: new Uint8Array(await Bun.file(files.get(`${slug},${kind}`)!).arrayBuffer()), mimeType: "image/ktx2" };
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

// Cuts a few trees and bushes out of a build of vegetation-kit and packs them, file for file, into a small archive.
//   bun scripts/trees.ts <vegetation-kit>/dist/kit <out.tar>
import { cp, mkdir, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import type { KitManifest } from "@moritzbrantner/asset-kit-core";
import { dependencies } from "../node_modules/@moritzbrantner/asset-kit-core/src/sources.ts";

const [from, out] = process.argv.slice(2);
if (!from || !out) throw new Error("Usage: bun scripts/trees.ts <vegetation-kit>/dist/kit <out.tar>");
const keys = ["tree.apple", "tree.pear", "tree.plum", "tree.oak", "tree.oak-young", "tree.birch", "bush.hawthorn-1", "bush.hawthorn-2", "bush.hazel-1", "bush.elder-1"];
const kit = await Bun.file(join(from, "kit.json")).json() as KitManifest, root = resolve(".kit/trees"), files = new Set<string>();
const pieces = keys.map((k) => { const p = kit.pieces.find((q) => q.key === k); if (!p) throw new Error(`No ${k}`); return p; });
for (const p of pieces) for (const f of p.files) { files.add(f.path); for (const d of await dependencies(from, f.path)) files.add(d); }
await rm(root, { recursive: true, force: true });
for (const f of files) { await mkdir(dirname(join(root, f)), { recursive: true }); await cp(join(from, f), join(root, f)); }
await writeFile(join(root, "kit.json"), JSON.stringify({ ...kit, pieces, shared: kit.shared.filter((s) => files.has(s.path)) }, null, 1));
await writeFile(resolve(out), Bun.spawnSync(["tar", "--sort=name", "--mtime=2026-01-01", "--owner=0", "--group=0", "-cf", "-", "-C", root, "."], { maxBuffer: 1e9 }).stdout);
console.log(`${pieces.length} pieces of vegetation-kit ${kit.revision}`, new Bun.CryptoHasher("sha256").update(await Bun.file(resolve(out)).arrayBuffer()).digest("hex"));
for (const p of pieces) console.log(p.key, p.origin.license, p.origin.credit, p.files.map((f) => `${f.level}@${f.distance ?? 0}`).join(" "));

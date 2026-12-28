# Village kit

- `src/` holds the systems. `plan` turns a plot into ranges and roof planes, `rooms` places rooms, doors, stairs and hearths, `frame` builds what carries it, `walls`, `roof` and `inside` draw it, and `house` joins them. `land` and `village` lay out a place, and `draw` builds it. No system may import from `site/`.
- Plans use x to the right, z towards the street and y up, with the floor at 0 and the street at `-style.plinth`. Pieces are lifted by the plinth, so that their origin is on the ground.
- Everything follows from the seed and the options. Motion is a closed function of time. Do not keep state from frame to frame: scenes are scrubbed, reversed and photographed.
- The wind repeats after `ROUND` seconds, so that baked clips repeat without a jump. Every frequency in `gusts` is a whole number of turns in that time.
- `Batch.detail` runs from 2 for near over 1 to 0 for far. A new part has to work at all of them. `test/levels.ts` draws each house small from four sides at each level and compares outline and colour. `SHOW=1` prints the numbers.
- Cut shapes only through `src/shape.ts`. The clipping library fails on some inputs with edges that almost meet, and the wrapper tries again on a slightly coarser grid.
- A new member of the frame needs `seats` on what carries it. `test/frame.test.ts` follows every load to the ground.
- Weathering is painted in vertex colours. Colours above 1 are cut off in the files.
- All four styles have to look right. `cam=x,y,z,x,y,z,fov` in the address of a scene sets a free view, for example `bunx asset-kit shots village --query "style=hansa&hour=20"`.
- `site/look.ts` finds where to stand in any village. The first picture of the page depends on it.
- `scripts/finishes.py` makes the finishes from photographs, and `scripts/parts.ts` packs them with KTX2 textures. `scripts/trees.ts` cuts the plants out of a build of vegetation-kit. `KIT_SOURCES=<folder>` reads the archives from a folder.
- The release `sources-v1` holds the archives that builds read, also builds of old commits. Never replace or delete one. Add a new file and change `kit.sources.ts`.
- `bun run check`, then `bunx asset-kit all`. `KIT_ONLY="^weald.(inn|church)"` builds a few pieces only. The scenes need `finishes-<style>`.
- The page has to stay below 120 MB and the release below 300 MB.
- The kit publishes buildings and what people put round them. People, animals, castles, rocks and wild plants belong to other kits.

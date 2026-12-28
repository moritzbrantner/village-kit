# Village kit

Houses, streets, bridges and fences for villages and small towns. Give a house its plot and it plans its rooms, builds a frame that carries its roof and turns its door to the street.

![A Weald village in the evening](docs/village.jpg)

**[Open the showcase](https://moritzbrantner.github.io/village-kit/)**: change a plot, lift a roof, load a bridge, turn the clock, and download any piece as GLB.

## What it does

| System | What you can rely on |
| --- | --- |
| **Houses from a plot** (`plan`, `rooms`, `house`, `roof`) | Give it a letter (I, L, T, U, H or a cross) with a size, or your own corners with right angles. You get rooms that a person can reach from the street, a window in every room with an outer wall, stairs with headroom, a chimney that stands over its hearth, and a roof that closes over every corner. |
| **The frame** (`frame`, `raise`) | Every post, beam and rafter rests on another member or on the ground. The kit follows the weight of roof, floors and walls down to the footing and makes a timber thicker when it would bend too far. The same list gives the order in which the frame can be raised. |
| **Villages** (`village`, `land`, `draw`) | One seed gives a street, lanes, a square, plots, yards, fences, a church and a river with its bridge. A person can walk from the end of the street to every door. Nothing overlaps, foundations meet the ground all round, and no street is too steep for a cart. |
| **Bridges** (`bridge`) | A stone bridge takes as many arches as the water needs. A line of thrust has to fit inside each ring, also with a loaded cart on it. A timber bridge gets trestles and beams that bear the same cart. |
| **Fences** (`fence`) | Wattle, rails, pickets or dry stone, over any ground and round any corner. Bays are whole, posts stand in the earth, and gaps for gates stay free. |
| **The hours of the day** (`life`, `lamps`, `smoke`) | Lamps, windows and hearths follow the clock. Smoke leans with the wind, signs swing as damped pendulums, and washing bends without stretching. Every movement is a function of time, so you can jump to any moment. |

`bun test` checks each of these claims, for all four styles and for many seeds.

## Four ways to build

![The same plot in four styles](docs/styles.jpg)

- **Weald**: braced oak frames with plaster between the timbers. Upper floors stand out over the street, under straw.
- **Dale**: rubble walls with dressed corners, stone slates and a chimney on the gable.
- **Fjord**: stacked logs, notched at the corners, under turf.
- **Hansa**: a brick town. Stepped gables face the street, windows are arched and roofs are tiled.

The styles differ in what carries the roof, how steep it is and where the chimney stands. `wear` runs from 0 for new to 1 for run down. Plaster falls, straw thins, ridges sag and walls lean.

## Use the pieces

Download the archive of the [latest release](https://github.com/moritzbrantner/village-kit/releases/latest). `kit.json` lists every piece with its levels of detail, cost, bounds, collision, clips, licence and origin. Files are glTF 2.0 in metres, Y up, without mesh compression. Textures are KTX2 and shared by all pieces.

- **Houses** (`<style>.cottage`, `cottage-old`, `house`, `inn`, `church`) stand on the ground at the origin, with the street towards +Z. You can walk into the nearest level of detail. The clip `open` turns the door. `data` lists rooms, doors, stairs, chimneys and the hours of each window. The levels for a distance have no rooms, so change them only when the player is outside.
- **Windows** keep their hours in the vertex attribute `_LIT` of the glass: the hour when the light goes on and the hour when it goes out. Compare both with your clock in the shader. `kit.json` holds the same numbers for each window.
- **Frames** (`<style>.frame`) carry the attribute `_START`, the place of each member in the building order. Draw what lies below a rising number, and the house goes up.
- **Fences** come as `bay`, `front` with a gate, and `post`. Put bays end to end and close the line with a post. A dry stone wall needs no post.
- **Villages** (`<style>.village`) are whole places seen from afar, with a collision mesh. `data` gives the heights of the land, the ways, the plots, the lamps and the chimneys. Each plot names the options of its house. Build those houses with `house()` ahead of time and put them near the player.
- **Signs** have the clip `swing`. It lasts 34 seconds and repeats without a jump.
- **Lamps** give the place, colour and reach of their light in `data.light`.

## Use the code

```sh
bun add "git+https://github.com/moritzbrantner/village-kit.git#<commit>" three
```

```ts
import { carry, drawVillage, dress, house, readFinishes, style, village } from "@moritzbrantner/village-kit";

const fjord = style("fjord");
const finish = dress(readFinishes(await loadGlb("finishes-fjord")), fjord);

const inn = house(fjord, finish, { shape: "T", width: 13, depth: 10, storeys: 2, use: "inn", seed: 4, wear: 0.4 });
scene.add(inn.object);
inn.open(1);                              // the door, from 0 to 1
const load = carry(inn.frame);            // newtons in every member

const plan = village(fjord, { seed: 11, houses: 18 });
scene.add(drawVillage(plan, finish, { near: [[0, 0]] }).object);
const y = plan.ground(12, -4);            // the land, with its terraces and river bed
```

`plain()` gives colours without textures, for tests and quick looks. A house keeps its floor at height 0, with the ground `style.plinth` below it.

To add a style, add an entry to `src/styles.ts` and its photographs to `scripts/finishes.py`. To add a piece, add an entry to `src/pieces.ts`.

## Limits

- Walls meet at right angles. Plans with slanted or round walls are not possible.
- A house needs a main range of about 4 metres depth for a stair. Churches have one tall room and are at most about 9 metres wide.
- The frame is checked for weight, bending and the pull on pegs. It knows no wind, no snow and no earthquake.
- Rooms have floors, walls, doors, stairs and a hearth. They have no furniture.
- A village needs gentle land. The kit shapes its own hills, and `village()` does not take the ground of your game yet.
- A whole village takes a few seconds to build. Do it ahead of time in a game.
- The washing in the files hangs still. Call `cloth()` to move it.
- The kit has no people and no animals. Beds, crops and trees come from other kits and are here as dressing. The land, the grass and the far woods belong to the page and not to the files.

## Build it

```sh
bun install
bun run check          # types, plans, loads, routes, levels of detail
bunx asset-kit all     # kit, page, pictures and archive in dist/
bunx asset-kit serve
```

## Credits

Code and models are MIT. Finishes are made from photographs by [ambientCG](https://ambientcg.com) and [Poly Haven](https://polyhaven.com) (CC0). Beds, crops and yard pieces come from asset-tooling's village garden (MIT, with bark by Quaternius and scans by Poly Haven, CC0). Trees and bushes come from [vegetation-kit](https://github.com/moritzbrantner/vegetation-kit) (MIT, with scans by ambientCG and bark by Quaternius, CC0). The painted land of the showcase started in [castle-kit](https://github.com/moritzbrantner/castle-kit). Skies and ground come with [asset-kit-core](https://github.com/moritzbrantner/asset-kit-core), which also makes the page, the export and the checks.

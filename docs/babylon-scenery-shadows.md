# Short-range sunlight at Bjorli

The [scenery shadow pass](../src/rendering/babylon/scenery-shadows.js) creates two Babylon render targets with WebGPU comparison depth attachments. Their world-space light direction follows the environment sun. Both the parked aircraft and their receivers stay in airport coordinates when the cockpit switches to its aircraft-relative camera. A separate pair of maps keeps the existing airframe and cockpit lighting independent of the outdoor shadow budget.

| Map | Resolution | Ground coverage | Sampling |
|---|---|---|---|
| Near | 1024 × 1024 | Full strength to 115 m, blended to 150 m | Four bilinear PCF taps |
| Far | 1024 × 1024 | Blended in from 115 m, fades between 480 and 600 m | One bilinear PCF tap |

Distances are measured from the flight camera in three dimensions. Each map covers a sphere with room for camera movement. Its orthographic centre snaps to the sun's texel grid. The near map follows an 18 m movement threshold and the far map uses 80 m. Changes to light direction or grounded scenery also refresh the maps. The [ground lighting plugin](../src/rendering/babylon/sky.js) combines this visibility with the existing cloud transmission on direct sunlight. The sky fill and baked contact layers remain separate.

The renderer combines opaque positions and indices from nearby mapped structures, hangars, club equipment and parked aircraft into one static draw per refreshed map. Offscreen objects participate. The near pass adds one draw for simplified tree crowns using the forest shadow pages, preserving the existing contact at their bases. The projected tree shadows fade back in at the near split. Glass, cutouts, small fittings under a 16 cm bounding radius, moving traffic and the player's own airframe are excluded from these scenery caster batches. The pilot still receives the existing aircraft self-shadows. Vegetation shadow coverage depends on the forest streamer's visible pages. Clearances, biases and canopy proxies are visual approximations.

## Local terrain changes at Bjorli

The [ground change tracker](../src/scenery/bjorli/bjorli-ground-changes.js) snapshots the visible rings when the simulator publishes a terrain revision. Position attribute versions detect a moved or restitched mesh even when it retains the same identity. Both its old and new footprints can affect ground contact. Areas missing reliable ring coverage keep the full terrain check.

The apron, contact geometry and equipment use a conservative square extending 100 m each way from the club origin. A change inside the square still checks actual heights. Unchanged pavement keeps its original buffers, normals and bounds. Only model placement and changes to the grounded objects invalidate the club shadow batch. Late models still sample the ground at their own locations. The game canvas field `bjorliGroundRefreshes` now counts actual updates, including initial placement.

The forest keeps previously validated habitat outside the changed footprints, including a 6 m margin for slope sampling. Trees and their shadow instances within the contact range still receive an immediate height check. Older revisions and unfinished tiles follow the regular refresh path. The counter `vegetationStats.reusedGroundTiles` accumulates cache entries carried forward across revisions, including repeated uses of a tile.

## Verification

Run `node --test tests/bjorli-ground-changes.test.mjs tests/scenery-refresh.test.mjs tests/vegetation-lod.test.mjs tests/terrain-morph.test.mjs` to check local and distant revisions, late model placement, apron normals and immediate forest contact.

Run `node --test tests/babylon-scenery-shadows.test.mjs tests/babylon-materials.test.mjs tests/babylon-sky.test.mjs tests/bjorli-airfield.test.mjs tests/bjorli-building-contact.test.mjs tests/bjorli-pavement.test.mjs tests/bjorli-vegetation-budget.test.mjs tests/vegetation-motion.test.mjs tests/vegetation-batches.test.mjs`.

Use `npm run dev` and [Bjorli airfield inspection](http://127.0.0.1:4173/?location=bjorli&aircraft=as33me&airfieldinspect=1) in Chrome WebGPU. Wait for the six elements, grounded status and z16 terrain. Compare Overview, On the apron, Hangar and Forest edge against the same URL with `&sceneryshadows=0`. The game canvas exposes `sceneryShadows`, `sceneryCasters`, `sceneryShadowTrees` and `sceneryShadowUpdates` on its dataset. Caster counts describe the loaded batches. Updates count cache refreshes, including those caused by tree streaming.

In the Chrome comparison at 1100 × 680, Overview contained 294 structural and parked-aircraft parts plus 85 tree proxies. The Forest edge view submitted 105 tree proxies. Shadows became visible beneath the wings of both parked Discus gliders and the parked Eurofox, by the trailers and under the hangar frontage. Both settings completed the four views without browser or shader errors. These checks used still inspection cameras and validate appearance only. They predate the final cache guards for unchanged render-pass materials and empty tree batches.

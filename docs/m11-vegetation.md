# M11 • Bjorli forest structure

## What changes

Streamed Bjorli flights now use the existing articulated needle and leaf sprays near the camera and closed spruce skirts or clustered pine and broadleaf crowns at middle distance. Standard quality gains these tree shapes without enabling the cinematic shader, atlas or forest floor. Cinematic already had those shapes. Both modes now vary the canopy vertically and in brightness within a stand. The change uses the existing instance attributes, density budgets, atlas levels and camera-independent seed order.

The new height distribution applies after all existing placement tests, including the runway, apron, land classes, roads, buildings, water, slope limit and harvest vetoes. It excludes explicit placements, forced species, ground cover and shrubs. The geometry templates apply to all trees of the corresponding visual type. The standalone vegetation studio, other sites and the streaming opt-out keep their previous rendering. Use `&forestRealism=0` on an otherwise identical Bjorli flight for the baseline. With trees active, inspect `JSON.parse(document.querySelector('#game').dataset.vegetationStats).forestRealism` after a forest update.

## Sources and assumptions

The [existing attribution](../ATTRIBUTION.md) covers NIBIO SR16R inventory, ESA WorldCover, mapped exclusions and Kartverket terrain. No new assets or derived rasters were imported. Inventory lookup remains in native 16 m cells using the existing EPSG:25833 projection. Simulation X is east and Z is south from ENLB. Heights in metres relative to ENLB use 583 m MSL as the reference. The simulator supplies ground contact elevation for roots. The field changes no physics, atmosphere, terrain queries or raster coverage.

The inventory describes stands. Individual crown positions, tree ages and apparent lighting are inferred. A continuous 31 m noise field controls the local share of shorter crowns, from 7% up to 28% depending on stock density. Short crowns average 57% of their original height. Remaining mature trees receive a compensating multiplier to retain the expected stand height. Existing cinematic juveniles stay separate. A variable fringe near the 1,080 m ceiling favours mountain birch over taller broadleaf shapes and shortens trees lacking inventory height. The original hard ceiling and candidate locations remain in force. This is a visual approximation of forest structure and does not identify individual trees on the ground.

## Verification

```sh
node --test tests/m11-vegetation.test.mjs tests/*vegetation*.test.mjs tests/terrain-grid.test.mjs tests/terrain-stream.test.mjs tests/terrain-tile-loader.test.mjs
```

The 93 checks passed. On a 32-tile transect at tile X −3 from Z −16 to 15 with the DTM10 raster, real inventory and WorldCover, all 43,172 accepted root positions, elevations, gradients and ranks matched the control. Of these, 1,615 were above 900 m MSL and 6,084 were shorter than 74% of their former height. This is a full candidate sample without camera thinning. Three known inventory-cell fixtures on level ground preserved dominant group shares above 80% and mean heights within 7% of inventory. The harvest fixture remained empty. Incremental generation of nine neighbouring tiles produced identical buffers to a single pass in both profiles.

At standard quality the first spruce variant rises from 1,056 to 1,280 near triangles per instance and pine from 692 to 818. Mid crowns stay at 92 triangles including trunk and twigs. Distant impostor geometry is unchanged. These counts do not measure render time. Suggested short visual comparisons include woodland, spruce, pine, broadleaf and harvest viewpoints in [viewer-camera.js](../src/scenery/vegetation/viewer-camera.js), applied to the streamed flight scene.

Standard forest shading uses the existing species, density and crown light attributes to deepen shaded foliage and separate conifers from broadleaf crowns. Close tree trunks retain their bark colours. The effect fades between 1.4 and 3.5 km. The vegetation diagnostics now publish pending-to-idle changes in standard mode as well as cinematic, so static review can wait for the last page to settle.

# Inland water boundary audit — 2026-09-24

Molde uses unsimplified OSM coastline raster tiles: 2048 cells per
0.16° longitude / 0.08° latitude, roughly 4–4.4 metres per cell.

The inland lakes use vector water geometry, not Molde's sea-level coast mask.
Applying the sea mask inland would incorrectly classify lakes as land and
use the wrong water elevation.

Updated from OpenStreetMap API relation/full JSON, without simplification:

| Area | Relation | Previous outer vertices | New outer vertices | Island rings |
| --- | --- | ---: | ---: | ---: |
| Vågåvatnet | 4207649 | 242 (12 m simplification) | 870 | 4 |
| Lesjaskogsvatnet / Bjorli | 4059980 + 3825227 | 263 (35 m simplification) | 6928 | 38 |

The secondary Bjorli relation contains two outer rings; both are retained.
Coordinates are rounded only to centimetres in the existing local projection.
Water stays at the existing 362 m / 611 m elevations. Island holes are used
both for water triangulation and terrain water classification.

The shoreline distance texture previously had a 1024-pixel longest edge
(about 16 m/cell at Vågå). It now targets 4 m/cell, with an 8192 size cap.
These two lake bounds fit below the cap. This is generated once, not per frame.
The actual visible boundary is vector geometry and is not limited by that raster.

Sources: https://www.openstreetmap.org/relation/4207649,
https://www.openstreetmap.org/relation/4059980,
https://www.openstreetmap.org/relation/3825227.
© OpenStreetMap contributors, ODbL-1.0. Source positional accuracy varies;
4 m raster sampling is not a claim of surveyed 4 m accuracy.

Rebuild: download each `/api/0.6/relation/ID/full.json` using the filenames in
`scripts/import-inland-water.mjs`, then run that script with the input directory.
Tests verify all ring coordinates, expected detail/island counts and successful
Three.js triangulation. Visual inspection in both locations is still required.

Scope: the existing Vågåvatnet and Lesjaskogsvatnet water bodies, not complete
regional hydrology. Additional lakes and sloping rivers require their own
boundary data and elevations, rather than one shared horizontal water plane.

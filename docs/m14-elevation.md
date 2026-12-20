# M14 regional elevation

Bjorli keeps its departure geometry and fine Kartverket grids. The [regional controller](../src/scenery/terrain/regional-elevation.js) adds an 11 × 11 z10 horizon window and a 5 × 5 z11 sampling window centred on the aircraft. It avoids duplicating departure tiles, including z10 parents covered by all four permanent z11 children. The 80 km far plane fits inside the moving z10 footprint at the tested latitudes. Three jobs can run concurrently. A newer position supersedes queued positions. A failed handoff keeps the previous window until retry, subject to a hard cap of two windows. At most 146 moving entries are needed in steady state and 292 during replacement, or 36.5 and 73 MiB of decoded RGBA samples respectively. These are bounds excluding permanent tiles, fine terrain, mesh buffers, in-flight work and image caches. They are not observed heap sizes. Released meshes dispose geometry and retain the shared material.

## Data and limitations

© Kartverket, [NHM DTM](https://hoydedata.no/arcgis/rest/services/NHM_DTM_25833/ImageServer), CC BY 4.0. The [exporter](../scripts/m14-elevation.py) requests bilinearly sampled EPSG:3857 elevations in 36 blocks, each 1531 pixels square. The 36 × 36 z10 tiles have 255 intervals and duplicated endpoints. The encoded RGB represents R × 256 + G + B / 256 − 32768 metres, rounded to quarter metres. Source spacing at Bjorli is approximately 71 m in the packed product. Quantisation is not a vertical accuracy claim. The horizon mesh subsamples the grid. The existing z11–13 Terrarium tiles remain preferred for finer detail outside the departure DTM. Rejected network reads within the pack can use bilinearly expanded parent heights. These approximations can persist until eviction. The renderer does not reconstruct missing aerial photography from these data.

The pack spans tile columns 517–552 and rows 266–301. It covers the tested ±200 km ENLB offsets including horizon margins. Beyond this window the ordinary online Terrarium source is required. The pack has no explicit void sentinels, but sea cells and any zeros supplied by the service are retained. This does not establish geographic accuracy outside Norway. The 3D mesh can still have different edge sampling across LOD boundaries. Immediate camera jumps or a slow connection can outrun background work. No guarantee of full offline scenery or uninterrupted browser rendering follows from these tests.

## Reproduction

With NumPy, Pillow and tifffile from scripts/requirements-terrain.txt installed, run from the repository root.

```sh
python3 scripts/m14-elevation.py --verify
node --test tests/m14-elevation.test.mjs tests/terrain-stream.test.mjs tests/terrain-grid.test.mjs
```

The pack audit decoded all 1,296 PNGs, checked all neighbouring edges for exact equality and reported 46,357,676 bytes with zero explicit voids. Row-major concatenated SHA-256 was `7d8fe3915491587a48ee27dcc23d92b113250aa36a1f6aa054f9a42905be3c3d`. Eighteen focused tests passed, including 10 km-spaced footprint checks, sample subdivision, failed transfer, retry and disposal. To generate missing blocks run the Python command without --verify. Complete blocks are reused. A fresh export should use a separate clean destination for comparison because source data and encoders can change.

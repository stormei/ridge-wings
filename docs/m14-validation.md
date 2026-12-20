# M14 · Continuous Norwegian terrain and inland water streaming

Bjorli flights with the normal terrain stream now load regional scenery by position. Use [Upland](http://127.0.0.1:4173/?location=bjorli&aircraft=as33me&preview=cockpit&cockpitinspect=1&viewtrack=replay&sceneryreview=upland) for an inspection 198.2 km from the airfield in simulator coordinates. The M14 toggle resets the scene at the selected pose. Use scenery14=0 to disable the new regional layers. Leave the older experimental regionallakes=1 switch off. It selects the legacy lake catalogue instead of the new water and horizon streams.

## Data and runtime

The [elevation](m14-elevation.md), [land cover](m14-cover.md) and [water data](m14-data.md) specialists built distinct packs. The lead integrated them with the Bjorli runtime, the terrain grid worker, the photographic rings and the viewer. [Independent QA](m14-qa.md) used separate source checks and headless position replays. Data credits and transformations appear in [attribution](../ATTRIBUTION.md).

- Kartverket supplies the regional horizon and a backup for failed elevation reads. The local 1 m and 10 m grids remain centred on departure. High-detail imagery and finer regional terrain still rely on online providers. The generated local assets occupy roughly 136 MiB on disk. The default browser cache policy still applies.
- The water scheduler requests a 3 × 3 neighbourhood of 20 km tiles plus the neighbourhood at a two-minute velocity projection. It runs two loads concurrently, retries failures and caps retained tiles at 18. A worker decompresses local files, triangulates polygons including islands, indexes ELVIS segments and computes east-west spans every four metres. One lake crossing multiple tiles shares its mesh via reference counting. Interior lakes batch per tile.
- The grid worker receives masks on changes. New masks invalidate affected photographic ring footprints and cached local terrain samples. Underwater grid points use a visual bed 2.25 m below the mapped or estimated surface. This depth is a rendering allowance. JSBSim contact and atmospheric relief continue using their own elevation queries. Visual mask changes do not redefine the flight model or add water collision.
- Up to 96 nearby river reaches within 6 km are selected by bounds. One strip at a time follows visible terrain with the existing directional shader. The local M13 channel takes priority inside a 1.5 km half-width. The vegetation sampler rejects local water cells and estimated ELVIS channel widths as well as regional lakes. The streaming window can include many more river features than are drawn.
- Inspect the game canvas datasets hydro, regionalElevation, terrainStream and vegetationStats.regionalCover. Lake counts there include shared parts across tiles. They differ from the unique part inventory. Unavailable areas outside the packaged region do not silently extend the data set.

## Verification

Run with Node 22. The first route audit requires the DEM fixture fetch described in [QA](m14-qa.md).

```sh
node scripts/m14-verify.mjs
node --test tests/m14-*.test.mjs
npm run test:foundation
npm run build -- --outDir tmp/m14-production
node scripts/m11-views.mjs http://127.0.0.1:4173/ --m14
node scripts/m11-compare.mjs tmp/DIRECTORY --m14
```

Replace DIRECTORY with the capture folder printed by the preceding command. The four short static comparisons use the current build with M14 disabled and enabled. The older M11–M13 capture commands now disable M14 explicitly. Existing local interface edits were present. The AS 33 Me, aircraft data, flight parameters and fixed step are unchanged from 38805fc.

Apple M5 MacBook Air, 16 GiB, macOS 26.6.2, Chrome 159.0.8154.108, Babylon WebGPU, 1440 × 900 at scale 1, high trees and low clouds, 14:00 on 21 June. The Upland pose uses NVE lake 35898 at 768 m MSL as its camera reference so the view can jump there before the terrain arrives.

The production build passed and included the water worker and all 576 compressed geographic tiles. The 395 foundation checks passed, including 16 M14 tests, plus water type checking. All four matched WebGPU views (Tarn, Basin, River and Upland) loaded the seven photographic rings without reported tile failures or fallbacks. Upland preserved the central island and showed forest around the shoreline. That capture had 14 resident hydrographic tiles, 146 moving elevation entries and no pending water loads. These are point observations.

An initial inspection found a duplicate bright strip over the local channel. Giving M13 priority removed it. Two trees still appeared inside the channel because the local land-cover mask missed the stems. Indexing the ELVIS segments for vegetation exclusion removed both in the final River inspection. Basin still has stepped shoreline sections, and the Tarn polygon covers part of a dry margin in the photograph. Shoreline survey dates, simplified outlines, terrain resolution and estimated levels can disagree. The existing lake shader uses approximate reflections. This work does not add surveyed riverbanks, bathymetry, a sea surface or a nationwide scenery pack.

The eight one-hour routes are headless checks with each position allowed to settle. The 200 km target is measured in the simulator frame. The browser checks use fixed viewpoints. Extended browser runs remain paused, so sustained quality during movement, bandwidth demands, long-run resource use and frame pacing remain unverified.

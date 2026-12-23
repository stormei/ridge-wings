# M42 · Norwegian rock faces

M42 is enabled by default for Bjorli flight and Terrain Explorer. Both modes use a 2K photographic rock texture, weathering bands and a terrain mesh refinement. Reload with `&scenery42=0` to return to the M41 implementation including its 1K material. Earlier terrain comparison switches also disable M42. The reference for scale and texture clarity is the [Norway flight at 5:44](https://www.youtube.com/watch?v=F-7i6U45bZQ&t=344s). No material from that simulator is used.

## Sources and approximation

* The [offline packer](../scripts/m42-pack.py) takes a new 1,856 × 1,856 crop from the original 1,960 × 2,940 Trollveggen photograph by Ximonic. The 2,048 × 2,048 output is a texture size, not additional captured resolution. Two high-pass bands separate large fissures from chips. Channels XY retain the floor normal, Z combines fine edges and the CC0 scan, and W stores joints. See [source and licence](../ATTRIBUTION.md#m42-trollveggen-material). The photo and adaptation are CC BY-SA 3.0.
* The packed texture replaces the 1K compressed texture on supported WebGPU adapters. Both use the same binding. The KTX2 grows from 1,396,437 to 5,435,855 bytes. Twelve mip levels use roughly 5.33 MiB on the GPU versus 1.33 MiB before. Unsupported compression and decode errors retain the existing 1K fallback. The final version uses two triplanar projections for the cliff and reuses their channels for rock detail. M41 also evaluated two separate triplanar projections on nearby stone.
* Colour and relief variation use broad world-space folds, light and dark mineral bands, oxide tones, M41 rock weights and existing slope, exposure and weathering masks. These are plausible formations from one representative wall. There is no surveyed geological identification for individual faces.
* The first trial of separate outcrops was rejected after the visible blocks failed to blend into steep walls. [Cliff relief](../src/scenery/terrain/cliff-relief.js) instead reshapes the existing render triangles. It reads a centred elevation stencil after the static sample cache is saved and before stitching. The same implementation runs in the fallback grid builder. Intensity tapers below 740 m MSL, to zero at 520 m, at fine grid boundaries, on gentle slopes and as pitch increases from 7 to 23 m. The theoretical maximum change is 4.36 m vertically. No change to survey packs, atmospheric terrain, JSBSim contact heights or terrain triangle count. Visual rock features have no separate collision representation.
* M42 applies across the Bjorli scenery where its masks and resolution allow. It cannot resolve overhangs, individual strata or missing survey detail. Detail fades at distance, and far ridges keep their lower resolution. The full-resolution image does not change the regional aerial imagery.

## Verification

The local pack command uses a copy of the original photo at `tmp/m42/troll.jpg`, Pillow, NumPy and the existing Basis Universal encoder. Verify the hash embedded in the packer. The browser scripts use Chrome WebGPU and write ignored local captures. A fresh M27 check requires a new label.

```sh
BASISU=tmp/ktx-inspect/encoder/package/bin/darwin/arm64/basisu .venv-terrain/bin/python scripts/m42-pack.py
node --test tests/m42-cliffs.test.mjs
npm run test:foundation
npm run build -- --outDir tmp/m42/production
node scripts/m41-views.mjs relief --m42
node scripts/m41-views.mjs prior --m42
node scripts/m27-visual.mjs tmp/m42/production m42-relief --m42
node scripts/m27-compare.mjs m42-relief
node scripts/m35-forest.mjs m42-relief --m42
node scripts/m35-compare.mjs m42-relief
```

### First matched run (opening preview)

Apple M5 (Mac17,4) on AC, Chrome 159.0.8154.113 WebGPU, 1440 × 900 at scale 1, standard atmosphere, cinematic clouds. Each run sampled 240 animation frames after 30 warm-up frames, then repeated with both camera and glider translated north by 0.6 m per frame. The runs were sequential, M42 first. These are display intervals for short camera replays near a steep wall, with no continuous cross-country flight or isolated GPU timings.

| Camera | M41 median / p95 (ms) | M42 median / p95 (ms) |
| --- | --- | --- |
| Explorer fixed | 33.3 / 50.0 | 33.3 / 50.0 |
| Explorer moving | 33.3 / 66.6 | 33.3 / 50.1 |
| Cockpit fixed | 50.0 / 66.7 | 50.0 / 66.7 |
| Cockpit moving | 50.0 / 66.7 | 50.0 / 66.7 |

No higher median or p95 here. The moving samples exceeding 25 ms went from 187 to 188 in Explorer and from 235 to 236 in the cockpit. These small differences and the Explorer p95 improvement need repeated runs before assigning a cause. Both modes loaded the 2048 texture and reported 261,736 cumulative vertex adjustments across grid builds. M41 loaded 1024 and reported zero adjustments. No WebGPU errors were reported.

The six paired local views are in `tmp/m42/compare.html`. The M41 Explorer crop metric (mean absolute adjacent pixel difference across both axes on average RGB, x 100–1339 and y 330–749) changed from 4.56 to 4.57 on the wall, 5.48 to 5.53 on the ridge and 6.04 to 6.22 on scree. The wall darkened from 114.26 to 110.28 out of 255. The colour breakup is more noticeable than the difference in sharpness. Broad smooth faces remain visible. These tests do not establish photographic accuracy.

The production build and 628 foundation tests passed. The SHA-256 checks of both frozen benchmark manifests matched the earlier M41 record.

All six M27 visual comparisons passed. In the separate 1100 × 700 M35 forest run both versions passed appearance, instance stability, triangle count, movement and vegetation refresh. Both missed the frozen frame interval gate in both modes. M41 to M42 median / p95 was 16.7 / 33.4 to 16.7 / 49.9 ms in Explorer and 49.9 / 66.6 to 33.4 / 66.7 ms in flight. The Explorer tail requires further profiling. The original measurements used M42 enabled by default and an explicit M41 control. Following those results the preview became opt-in. The opening commands now activate the current M42 renderer. The subsequent revision supersedes these preview timings.

## M42 refinement and cross-country test

The second projection now spans 113 m and tilts across the main joints. Its explicit mip gradients use the same shear as the texture coordinates. The larger projection still spans 267 × 410 m on walls. The middle-distance layer combines their filtered relief with M41 bedding, cut lines and exposure. It fades from 2.6 to 6.3 km or earlier if the ground footprint reaches 7.5 m per pixel. The chip layer fades from 1.05 to 2.9 km. Both layers use the existing samples. The first trial included another projection for chips and dynamic branches for each axis. It recorded 18 moving Explorer intervals above 25 ms out of 240, versus zero for M41. Those branches and the extra projection were removed.

The mesh varies fracture direction across buttresses, sharpens the rib profile and flattens ledges. The ledge term fades when the estimated height change across one grid interval grows from about 13 to 28 m. This limits aliasing on very steep faces. The opening constraints on displacement, land cover, elevation, tile edges and terrain resolution still apply. Neither the contact surface nor the relief used by the atmosphere changes. Shapes are illustrative. The 10 m DEM still limits silhouettes and the texture comes from a single Norwegian wall.

The [M41 flight procedure](m41-rocks.md) uses the same archived weather for both renderers. The flight advances JSBSim at 120 Hz and records one pose per simulated second. Browser playback presents one pose per animation frame. Five separate settled views follow the timed segment. Measurements use Chrome WebGPU on Apple M5, 1440 × 900 for the route and detail views, 1100 × 700 for the M35 check. Local comparisons are in `tmp/m42/finish/compare.html`.

```sh
node scripts/m31-cross-country.mjs --circle --msl=2300 --m42
node scripts/m36-route.mjs --m42=control
node scripts/m36-route.mjs --m42=final
node scripts/m41-views.mjs m41 --m42
node scripts/m41-views.mjs m42 --m42
node scripts/m35-forest.mjs m42-complete --m42
node scripts/m35-compare.mjs m42-complete
npm run test:foundation
npm run build -- --outDir tmp/m42/finish/production
node scripts/m27-visual.mjs tmp/m42/finish/production m42-complete --m42
node scripts/m27-compare.mjs m42-complete
```

The AS 33 Me covered 80.305 km from Bjorli to Molde Årø in 2,394.98 simulated seconds. It gained 121.55 m over three thermal circles. From 2,300 m MSL it arrived airborne at 1,066 m MSL with minimum terrain clearance of 695.52 m along the route. The archived MET Norway weather begins at 12 UTC on 11 June 2026.


### Measurements

In a matched 1440 × 900 Explorer crop the adjacent-pixel contrast metric went from 4.595 to 7.056 on the wall, 4.987 to 5.396 with the camera 1,750 m farther south, 5.530 to 5.984 on the ridge and 6.031 to 6.152 on scree. Local contrast measures detail and can also include noise. It does not measure ground resolution. Both moving views held a 16.7 ms median. Explorer had zero intervals above 25 ms in both cases and the cockpit went from 31 to 15 of 240. The slider and these measurements precede the final woodland mask.

At standard atmosphere quality and cinematic 720 × 450 clouds, both full route replays held seven terrain levels and applied all 160 weather updates across 2,396 poses. Neither had load failures or reported WebGPU errors. The M41 control and revised M42 both measured 16.7 / 33.4 ms median / p95. Intervals over 40 ms fell from 58 to 44 and the longest interval fell from 149.9 to 100 ms. These are sequential playback tests with no assertion of sustained real-time frame rate.

The first production Sjoa capture exceeded the M27 upper detail ratio of 1.12 at 1.12033. The final shader scales the added rock contrast by open land or steep wall coverage, preserving cliff detail where the forest classification extends over a wall. The same gates and reference files apply. Repeat the checks with fresh output labels.

```sh
npm run build -- --outDir tmp/m42/finish/default-build
node scripts/m27-visual.mjs tmp/m42/finish/default-build m42-default
node scripts/m27-compare.mjs m42-default
node scripts/m35-forest.mjs m42-default
node scripts/m35-compare.mjs m42-default
node scripts/m36-route.mjs --m42=final --timing
node scripts/m36-route.mjs --m42=control --timing
```

The default production build and all 629 foundation tests passed. All six M27 views passed, including Sjoa at 1.11826, close to the 1.12 limit. Both M35 views passed every check at 16.7 / 16.8 ms median / p95. The original M27 and M35 manifest SHA-256 hashes matched after testing.

In the final timing pair M42 ran first. Both versions measured 16.7 / 33.4 / 50.0 ms median / p95 / p99. M42 recorded 459 intervals above 25 ms, 39 above 40 ms and a 99.9 ms peak. M41 recorded 597, 50 and 100 ms respectively. Both retained all seven terrain levels and delivered all 160 weather updates without reported browser errors or failed loads. The final run confirmed the 2048 texture and 142,453 vertex adjustments across grid builds. The control used 1024 and made no adjustments. Isolated hitches remain.

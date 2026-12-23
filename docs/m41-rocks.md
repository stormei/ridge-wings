# M41 · Bjorli rock surfaces

The Bjorli WebGPU ground material uses the same regional raster in Explorer and flight. Add `&scenery41=0` to the URL and reload for the preceding material. Disabling terrain realism or the older M12, M20 or M21 path also bypasses M41. The standalone Three.js viewer stays unchanged.

## Evidence and inference

[Source credits](../ATTRIBUTION.md#m41-regional-rock-surface) and [exporter](../scripts/m41-rocks.py). Coordinates follow the existing ENLB frame centred at 62.235° N, 8.245278° E. The 2,800 × 2,800 north-first grid spans 224 km. Each 80 m cell combines 64 ten-metre Kartverket height differences per axis and 16 regional WorldCover probes. The build rejects missing inputs throughout the 105 km disk with an 80 m guard. Influence fades outside 105.1 km and reaches zero by 106 km. Coverage uses the simulator's local distances.

The OSM extraction includes nodes and ways with at least one vertex within 110 km. The local snapshot yielded 646 cliffs, 1,306 bare-rock features, 367 scree, 148 shingle and 165 rock or stone features. These counts include the buffer. Relations and polygon holes are omitted. The exporter draws open ways as lines. An isolated point influences a cell and cannot define the exact geometry of an individual stone.

The four channels store weights, quantized to 16 levels each, in a DEFLATE-compressed unsigned RGBA byte array. Zero indicates no added detail. Channels can overlap.

| Channel | Mapped evidence | Terrain inference |
| --- | --- | --- |
| Red | Cliff, exposed bedrock | Steep open faces with rise/run above 1.15 |
| Green | Rock, stone, blockfield | Rough bare highlands, increasing from 800 to 1,200 m MSL |
| Blue | Scree | Bare slopes with rise/run between 0.42 and 0.86 |
| Alpha | Shingle, gravel | Weak prior on smooth, low-gradient bare ground |

These are visual estimates. Bare ground can include soil. A mapped rock can be buried or too small to see. The raster does not provide geological survey coverage, measured grain sizes or positions for individual generated boulders. No NGU layer was available for this build.

## Rendering and cost

Each scenery loader requests one local pack (1,433,864 bytes). The decoded texture occupies 31,360,000 bytes per copy on CPU and GPU without mipmaps. A zero texel supplies a neutral fallback while loading or after failure. No new per-tile requests, streamed objects or draw calls. The first fragment approach exceeded WebGPU's 16 sampled texture limit. The current shader samples once per terrain vertex, then interpolates the weights. Farther LODs can smooth out small deposits.

The [surface shader](../src/rendering/babylon/rock-surface.js) strengthens cliff seams, adds world-fixed faceted relief to block fields and scree, and samples the existing gravel scan at close range. It uses the existing natural surface, land class, exposure and snow filters. Subpixel detail fades with footprint. The entire effect fades between 2.4 and 4.4 km from the eye. The new relief affects colour and lit normals. Boulders have no independent silhouettes, collision shapes or cast shadows. Contact terrain, atmospheric relief, aircraft and forest placement are unchanged.

## Reproduction

Use the M25 Geofabrik file at `tmp/m23/norway.osm.pbf`, M25 alpine tiles and M14 WorldCover pack. Python requires Pillow, NumPy and osmium. The local extract at `tmp/m41/rocks.jsonl` is reused. Move that cache aside when changing OSM inputs or filters. Rebuilding replaces the distributed rock raster.

```sh
PYTHONPATH=tmp/m23/deps .venv-terrain/bin/python scripts/m41-rocks.py
node --test tests/m41-rocks.test.mjs
npm run test:foundation
npm run build -- --outDir tmp/m41/production
node scripts/m41-views.mjs control
node scripts/m41-views.mjs active
node scripts/m35-forest.mjs m41-rock
node scripts/m35-compare.mjs m41-rock
node scripts/m27-visual.mjs tmp/m41/production m41-rock
node scripts/m27-compare.mjs m41-rock
```

Use a fresh capture label for subsequent M27/M35 runs. The M41 probe uses an AS 33 Me replay over a scree field 75.6 km east and 46.8 km north of Bjorli. The eye is at 1,693 m MSL. It measures 240 animation frame intervals after 30 warm-up frames each at rest and moving north 0.6 m per frame. The downward cockpit camera includes substantial instrument panel area. Additional closer views look forward over blocks and towards a cliff. These short runs cannot establish sustained performance on a cross-country flight.

## First verification

The production build succeeded. All 621 foundation checks passed, including two new rock tests. The regional test checks four channels in each of eight sectors of the outer 90–105 km annulus, orientation against mapped examples and zero weight beyond the feather. The exporter checked 5,420,004 cells including the guard.

Chrome 159.0.8154.113 on WebGPU, AC power, 1440 × 900, render scale 1, standard atmosphere and cinematic clouds. Elapsed animation frame median / 95th percentile in milliseconds, with no frames over 25 ms in the windows below.

| View | M40 still | M41 still | M40 moving | M41 moving |
| --- | --- | --- | --- | --- |
| Explorer | 16.7 / 16.7 | 16.7 / 16.8 | 16.7 / 16.8 | 16.7 / 16.7 |
| Cockpit | 16.7 / 16.7 | 16.7 / 16.7 | 16.7 / 16.7 | 16.7 / 16.8 |

The active runs loaded the pack once per page, and controls omitted it. Inspected the active cliff and ridge in both views. The scree change is subtle, with a mean absolute difference of about one 8-bit level per RGB channel between Explorer captures. The ridge silhouette remains the underlying DEM. These measurements exclude startup, upload and settling. No GPU timing or long endurance claim.

The M35 frozen checks passed appearance, instance count, triangles, motion, frame time and refresh in both views. Both had 142,692 instances and 845,498 triangles, with at least 99.54% of starting coverage through the motion sample. Frame median / p95 were 16.7 / 16.7 ms in Explorer and 16.7 / 16.8 ms in the cockpit.

M27 passed all six production views. Sjoa detail was 1.11764 against the 1.12 upper limit, so the remaining margin is small. Both frozen manifest hashes matched their pre-M41 values.

## M41 completion · instanced boulders and scree

The first verification above describes the opening surface-only version. The finished WebGPU scene adds [instanced geometry](../src/scenery/bjorli/rock-field.js) and finer cliff relief. Use `&rockGeometry=0` and reload for the opening M41 appearance. The `scenery41=0` switch still returns to M40. Both the AS 33 flight and Terrain Explorer share the Bjorli scenery update. Editors stay on their previous paths.

### Placement and transitions

* Each 80 m cell seeds an independent sequence from its integer east and south indices. Block, scree and bedrock weights govern the likelihood of an erratic and nearby clusters. Radii, proportions, yaw and fragment spreads vary. A cluster around an erratic leaves space at the centre. Fine material remains in the surface shader.
* The existing vegetation layer supplies a read-only WorldCover lookup. Only bare/sparse and moss/lichen classes qualify. Unknown cover, sea level, mapped water and loaded settlement exclusions veto placement. Without loaded cover, including when trees are disabled at launch, only the surface shading is available. Sparse masks can miss narrow features.
* Each frame uses the current visible triangle at the stone centre, with cinematic focus patches first. An asymmetric flat-shaded mesh intersects the slope slightly below its centre. The existing gravel scan, darker lower vertices and world lighting provide texture and contact shading. The new face shader breaks up the bedding with world-space seams and flakes. It uses the existing surface gradient and no additional fragment texture.
* A 33 × 33 cell window keeps large candidates, with a 13 × 13 inner window for up to 27 extra fragments per cell. One instanced mesh holds at most 5,652 transforms. A block keeps its seed and arrival time across both windows. The final 38% of each visibility range smoothly reduces the geometry into the underlying material. Smaller pieces end by 395 m and the largest by 1,150 m. Newly available stones grow in over 420 ms. No extra provider requests.
* Rocks are rendered visual features. They do not change JSBSim contact terrain, atmospheric relief, aircraft or vegetation placement. They do not cast separate shadows. Orientation and scatter are procedural. One centre sample cannot exactly fit the entire base on a broken cliff. Sudden teleports, late water or settlement exclusions and replacing a terrain triangle can still change a placement.

### Repeatable checks

Run the foundation and production commands above with `tmp/m41/finish/production` as the build directory. Use the local weather archive described in [M40](m40-clouds.md). The producer runs the 120 Hz simulation once. Compare the same track and weather in two serial browser runs. The independent views test includes a vertical sweep in 10 m increments over the scree site and an additional close view at 1,576 m MSL.

```sh
node scripts/m31-cross-country.mjs --circle --msl=2300 --m41
node scripts/m36-route.mjs --m41=control
node scripts/m36-route.mjs --m41=final
node scripts/m41-views.mjs finished
node scripts/m35-forest.mjs m41-finished
node scripts/m35-compare.mjs m41-finished
node scripts/m27-visual.mjs tmp/m41/finish/production m41-finished
node scripts/m27-compare.mjs m41-finished
```

The browser route renders one pose per simulated second. The normal-speed simulation duration and browser presentation timing describe different clocks. Screenshots at five stops are collected after timing. Rock counts are submitted instances, including any outside the camera frustum.

### Completion measurements

The AS 33 Me started at 2,300 m MSL above Bjorli with the 11 June 2026 MET Norway archive at 12:00 UTC. The accelerated JSBSim flight covered 80.305 km in 2,394.98 simulated seconds. Three thermal circles gained 121.55 m. Minimum clearance was 695.52 m and arrival altitude near Molde Årø was 1,066 m MSL. The aircraft remained airborne. The replay uses 2,396 poses and 160 weather updates.

The first geometry replay had a 366.6 ms interval at pose 731. An offline estimate using NHM, rock positions and distance alone put the first candidate near pose 724. This suggested first-use pipeline compilation, though it does not identify the cause conclusively. The ordinary Babylon warm-up excludes instanced vertex buffers. The revised version submits one instance beyond the far plane for up to 45 startup frames after the texture is ready. This uses the real vertex layout and no extra visible objects. That work is outside the timed flight. A regression test checks that this ends, reuses the buffer and stays out of rock counts.

The local 1440 × 900 scree pass used Chrome 159.0.8154.113 and WebGPU at full scale, standard atmosphere and cinematic clouds. Explorer had 690 submitted rocks at the end of motion and 1,048 in the closer view. Cockpit had 702 and 1,049 respectively. Median / p95 intervals were 16.7 / 16.7 ms moving in Explorer and 16.7 / 16.8 ms moving in the cockpit. Neither moving window had a frame over 25 ms. The stationary cockpit window had one. Both upward sweeps reduced the count to zero as individual ranges expired. The Explorer page had already loaded before the startup adjustment. Its geometry and shader were unchanged. The separate route is the startup check.

The production build and 624 foundation checks passed. M35 passed appearance, instances, triangles, motion, frame time and refresh in both modes. Explorer measured 16.7 / 16.8 ms and the cockpit 16.7 / 16.7 ms at 1100 × 700.

### Final buffer optimization and comparison

The final implementation uses fixed rolling slots for the 33 × 33 square. Only an arriving cell or a change between the two radii regenerates its candidates. The rock batch opts into Babylon partial matrix updates. At 13 submitted instances, an update transfers 832 bytes of matrices instead of 361,728 bytes for the allocated capacity, calculated at 64 bytes per transform. Initial allocation still covers the whole pool. Other instanced meshes keep their existing update path. The 624 foundation checks and production build passed again.

The local scree screenshots, sweeps and first forest check above predate this last buffer change. The first M27 comparison passed five of six views with Sjoa detail 1.12027 against the limit of 1.12. The final production comparison (`m41-stream`) passed all six including Sjoa at 1.09316. Different captures vary, so the change in ratio cannot be attributed to the buffer optimization. Both reference manifests retained their original SHA-256 hashes.

Chrome 159.0.8154.113, WebGPU, standard atmosphere, cinematic clouds at 720 × 450, 1440 × 900 viewport, AC power. Times in ms. Each route had 2,395 frame intervals, seven terrain levels, zero failed loads and no reported browser errors. The first two rows were collected before the startup adjustment. The third retains the original buffer update. The last three use the optimized code. The final pair ran consecutively after a 65 s pause, with the geometry switch disabled for the control. Add `--timing` to each M41 replay command to omit the five additional stops and isolate the output under `tmp/m41/finish/timing-*`.

| Replay | Median | p95 | p99 | Max | Over 40 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Opening | 16.7 | 16.8 | 33.4 | 100 | 12 |
| First geometry | 16.7 | 16.8 | 33.4 | 366.6 | 9 |
| Startup preparation | 16.7 | 33.3 | 33.4 | 66.7 | 13 |
| Optimized, high load | 50 | 83.3 | 116.7 | 216.6 | 1,806 |
| Repeat opening | 50 | 83.3 | 116.7 | 216.6 | 1,737 |
| Repeat optimized | 50 | 66.7 | 100 | 200 | 1,413 |

The optimized repeat submitted rocks on 354 frames, starting at pose 726, peaking at 13. The isolated 366.6 ms hitch did not recur. Most of the route was too high for the fine scree. The two later builds ran much slower than the early tests. One-minute system load reached 41.13 during the production checks and was 3.00, 9.32 and 6.93 before, between and after the final pair. These runs cannot separate thermal, scheduling and rendering costs. The relative timings show no median regression in the final pair. Sustained 60 Hz and real-time cross-country performance remain unverified.

The final M35 runs (`m41-stream`, `m41-repeat`) passed all checks except frame time. Explorer was 16.7 / 33.4 ms in both. Cockpit was 33.4 / 66.6 and 33.4 / 66.7 ms. A local copy of the same capture tool in `tmp/m41/finish/forest-opening.mjs` used `&rockGeometry=0` and adjusted relative imports. The opening run also failed frame time in both views, with Explorer 16.7 / 33.4 and cockpit 33.4 / 50.1 ms. The slower cockpit tail with geometry enabled remains an open risk. The frozen M35 timing criteria are unmet. No reference or threshold was changed.

### Rock texture refinement

Both cameras now resolve an additional 43 m layer of the existing Poly Haven and Trollveggen scans. The shader subtracts a coarser filtered sample at the same world coordinates and uses the resulting local contrast in the albedo and surface normal. The three projection weights follow the surface orientation. Detail falls away from 950 to 2,600 m and with increasing metres per pixel. This uses six extra filtered reads on qualifying fragments and reuses the existing sampler. Geometry, imagery requests, resolution and scenery baselines are unchanged. Add `&rockDetail=0` to keep the 3D boulders and disable only this pass.

```sh
node --test tests/m41-rocks.test.mjs
node scripts/m41-views.mjs sharp-rock
node scripts/m41-views.mjs soft-rock
npm run build -- --outDir tmp/m41/sharp/production
node scripts/m27-visual.mjs tmp/m41/sharp/production m41-sharp
node scripts/m27-compare.mjs m41-sharp
```

At 1440 × 900 in Chrome WebGPU the mean absolute horizontal and vertical neighbour differences in the Explorer cliff crop (x 100–1339, y 330–749, mean of RGB) averaged 3.59 before and 4.36 after. Mean brightness shifted from 114.42 to 115.24 out of 255. The same measurement increased about 5% on the ridge. This measures local contrast, not geographic resolution or similarity to a reference simulator. Fine detail cannot restore missing cliff geometry or distant imagery. The locally generated comparison slider is in `tmp/m41/sharp/compare.html`.

All six M41 tests, the production build and all six M27 comparisons passed. Both frozen manifests retained their hashes. M35 timing was not rerun. In the moving check Explorer median / p95 changed from 33.3 / 50.0 to 33.3 / 66.6 ms and flight from 33.3 / 50.1 to 33.4 / 50.1 ms. Stationary Explorer changed from 16.7 / 33.4 to 33.3 / 50.1 ms and flight from 33.3 / 50.1 to 33.3 / 66.6 ms. The captures were sequential and noisy. Performance parity is unproven.

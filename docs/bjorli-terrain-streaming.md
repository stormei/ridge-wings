# Bjorli terrain streaming

The Bjorli flight path keeps its seven photographic terrain levels, Kartverket DTM1 airfield patch, DTM10 region, and Terrarium fallback. The [M1 terrain service](foundation-engineering.md) supplies JSBSim independently of visible rings. Other locations retain the previous scheduler. Use [the AS 33 Me at Bjorli](http://127.0.0.1:4174/?location=bjorli&aircraft=as33me) on the local server. The actual port depends on Vite.

## What changes during a flight

1. **Progressive departure.** [The loader](../src/app/game.js) overlaps the 76 permanent elevation meshes with three photographic levels. At 3,000 ft it starts with z16, z15 and z12. A low start or the airfield inspector starts with z18, z16 and z12. Both cover 264 image tile positions on the launch path, down from 680. Cache hits, parent lookups and elevation requests mean these counts differ from network requests. The existing aircraft, physics and shader checks remain. [Two independent queues](../src/scenery/terrain/terrain-departure.js) fill the close and distant gaps. Already resident levels can move without waiting for those jobs. While distant layers load the valley can look softer and the shape of distant ridges can refine.
2. **Predictive streaming.** [The scheduler](../src/scenery/terrain/terrain-stream.js) forecasts the next quarter-ring crossings from JSBSim ground velocity, converting east and north in ft/s to east and south in m/s. At normal speed the window is 20 seconds. Forecasts track simulation rate and run once per second while flying. Up to 24 incoming images can be requested ahead. Two speculative slots share a 12-request ceiling. Current demand takes priority. A turn cancels unwanted speculative requests. Full rings remain available behind the glider for circling.
3. **Incremental WebGPU imagery.** [The atlas updater](../src/rendering/babylon/terrain-atlas.js) keeps the existing sRGB textures and UVs for the flight, forest and reflection shaders. It moves retained texels through one shared 6 MiB, two-layer GPU texture array, uploads the exposed strips and both changed feather borders, then regenerates mipmaps once. A two-column z18 shift reuses 1,392 of 2,048 columns after accounting for the two 72-pixel borders. Full uploads cover jumps, missing revisions, repaired fallback imagery and unsupported partial copies. This measures logical base-level texels. CPU mosaics, browser canvas copies, GPU copies and mip generation still cost time and memory.
4. **Incremental geometry.** A completed replacement updates the resident mesh, bounds, slope map and ground samples together. Opaque Bjorli grids retain fixed colours, UVs, topology and camera-specific compact index buffers. [Vertex writes](../src/rendering/babylon/terrain-vertices.js) compare changed blocks, skip identical attributes and coalesce nearby writes. Large changes, skipped revisions and in-place edits take the full path. The visible triangles approximate the CPU elevation rasters. JSBSim now uses the rasters directly with runway and apron shaping, so LOD swaps cannot change contact inside local DTM coverage. A failed morph worker releases all jobs for synchronous retry.
5. **Background preparation.** [The grid worker](../src/scenery/terrain/terrain-grid.js) computes elevations, submerged beds, runway and apron blending, land classes, normals and grid layout. The DTM1 and DTM10 rasters are cloned once per worker, about 25 MiB of additional CPU memory. Only intersecting external height tiles travel with each job. An exact coordinate match allows local heights and land classes to be reused. North–south movement can change the Mercator spacing and require fresh samples. The worker transfers its output to the flight thread. Existing cover and edge-stitching workers still handle feathering and mesh transitions. The experimental regional-lake mode and failed worker starts use the original time-sliced builder.
6. **Cache management.** Decoded tiles use a 48 MiB least-recently-used budget, including up to 6 MiB of unused predictions. Detail elevation tiles have a separate 48 MiB soft budget. Active and incoming heights and permanent z10/z11 tiles stay protected. Within the loaded DTM10 bounds a fully covered detail height tile needs no Terrarium request. The browser's existing Cache Storage remains shared across locations and subject to browser storage limits. Only demand fetches that decode successfully enter that cache. The Bjorli provider requests explicit missing-image responses. A missing child can use the corresponding area of a coarser parent up to three levels away. A degraded ring is eligible for a native retry after 30 seconds. A failed replacement preserves the old surface.

## Refinements for the AS 33 Me flight

- [Camera replay and CPU pass timings](babylon-frame-pacing.md) make a recorded turn repeatable in a paused cockpit inspection. The profiler is opt-in. Unsupported GPU timestamps are labelled unavailable.
- [The renderer's frame budget](../src/rendering/babylon/flight-frame-budget.js) prioritizes departure and close terrain. It can postpone distant updates and reflection captures by up to three frames and movement-only shadow updates by one frame within their coverage margins.
- [Incremental CPU imagery](terrain-cover-updates.md) carries forward the unfiltered overlap and unchanged feathered pixels. Incoming strips, changed edges and previous substitutes receive fresh pixels. The idle raw canvas pool is limited to 48 MiB.
- [Local ground checks](babylon-scenery-shadows.md#local-terrain-changes-at-bjorli) track the old and new extents and vertex revisions of changed grids. Unchanged heights keep pavement normals, object placement and cached shadow geometry.
- **Altitude selection** uses metres above local terrain. At or above 550 m, 64 z15 tiles cover the middle distance. The z18 grid keeps its original geometry and uses 64-pixel crops from z16 images in a temporary 512 × 512 mosaic. A missing z16 crop can fall back to z15. Native z18 imagery is first in the close queue, followed by z17. Below 550 m, close imagery takes priority and z17 precedes z15. The distant queue loads z14 then z13. Only actual layers count toward the seven-layer milestone. No flight model, physical terrain scale or collision height has been adjusted.
- [Photographic transitions](../src/scenery/terrain/terrain-transition.js) use a 360 ms smoothstep and the same incoming weights for terrain and forest tint. A new level samples its visible parent in world coordinates. A moving level keeps its interior and blends incoming ground and the old feather border. Stationary missing-tile repairs publish directly. The z15 layer colours the outer forest until z14 arrives. The terrain shader reuses the blended photograph for its emissive contribution to stay within the tested 16-texture WebGPU limit.

Use `&terrainaltitude=0` for the original close-first departure, `&terrainblend=0` for immediate replacement, `&terraincpu=0` for complete CPU image preparation and `&framebudget=0` for the original scheduling. The game canvas exposes `terrainPreview`, `terrainCover`, `terrainBlends`, `bjorliGroundRefreshes` and `frameBudget`. The blend counts are snapshots from the last streaming update.

## Verification

Append `&terrainstream=0` to exercise the previous scheduler and full uploads. `&terrainatlas=0` isolates complete image uploads while retaining the scheduler. `&terrainworker=0` uses the main thread for grid, cover and stitching. Inspect `terrainLods`, `terrainStream`, `terrainGrid`, `terrainAtlas` and `terrainVertices` on the game canvas dataset. Counters are cumulative and sampled at updates.

Use Node 22.12+ on the Node 22 line and Chrome with a WebGPU adapter.

```sh
node --test tests/terrain*.test.mjs tests/babylon-geometry.test.mjs tests/babylon-materials.test.mjs
npm test
npm run build
npm run test:flight-webgpu
node scripts/babylon-terrain-recovery.mjs
```

The comparison uses a separate production build made immediately before the streaming work, including the preceding graphics changes. For a new comparison, build the reference first, keep both builds available, and run the same script for each without simultaneous browser benchmarks.

```sh
npm run build -- --outDir tmp/terrain-comparison/baseline
node scripts/babylon-bjorli-compare.mjs before tmp/terrain-comparison/baseline 150 '' --terrain
# After applying the changes
npm run build
node scripts/babylon-bjorli-compare.mjs after dist 150 '' --terrain
node scripts/babylon-bjorli-terrain-report.mjs
```

The generated data and captures stay under the ignored `tmp/terrain-comparison/` directory. A fresh Chrome context supplies the first start, and a reload after the flight uses the same context. The loader records navigation to the first animation frame with flight controls available and to the first report of all seven rings. The second time can precede the first during shader warm-up. Both are measured from navigation.

The standard free flight starts in chase view. The script switches to the cockpit, warms up for six seconds and samples 150 seconds of animation frame intervals at 1100 × 680 CSS pixels and 2× pixel density. This includes streaming that continues after warm-up. The first seat switch and screenshots are excluded. A separate paused inspection captures the first available chase view and the settled chase, cockpit, valley and instrument views. The airfield camera supplies overview, apron and approach images after the seven layers are present. Weather, traffic, GPU load, adaptive resolution and network responses vary.

## Original streaming comparison, 16 December 2026

Open `tmp/terrain-comparison/comparison.html` after generating both sets of measurements. The divider compares eight pairs of images. The frame chart shows the longest interval that began in each second. The 1% low is 1000 divided by the mean duration in milliseconds of the slowest 1% of frames.

| Chrome WebGPU, one production run per build | Before | After |
|---|---:|---:|
| Cold start to Free Flight | 39.34 s | 16.57 s |
| Cold start to all seven layers | 38.52 s | 28.19 s |
| Reload to Free Flight | 26.63 s | 8.82 s |
| Reload to all seven layers | 25.62 s | 21.80 s |
| Average FPS | 58.66 | 58.10 |
| 1% low FPS | 18.79 | 17.30 |
| 95th percentile frame time | 16.8 ms | 16.8 ms |
| 99th percentile frame time | 33.3 ms | 33.3 ms |
| Frames over 25 ms | 96 | 157 |
| Frames over 50 ms | 23 | 24 |
| Longest frame | 250.0 ms | 350.1 ms |

The cold wait to fly fell by 58% and the reload wait by 67%. Full detail arrived 11.62 seconds after the flight became available on the new cold start. During the separate camera inspection that interval was 22.83 seconds. Roads, distant slopes and the forest floor were noticeably softer in the first chase view, with brighter trees against the coarse imagery. After refinement the valley, approach, apron, runway edges and cockpit looked comparable. No obvious terrain gaps appeared in the captures. These stills cannot establish how smooth the transitions look in motion.

The one-second samples in both flights reported a 2200 × 1360 cockpit and a 1467 × 907 landscape. The average frame rate fell slightly and long gaps became more common. Both worst gaps occurred around 85 seconds, with 221 ms and 287 ms respectively spent inside the renderer. This timing includes more than terrain work and does not isolate a cause. A single pair of live flights cannot establish a sustained speed improvement.

At the end of the updated run the renderer reported 89 partial and eight complete imagery uploads. It supplied 720,303,104 bytes and reused 1,130,433,536 bytes of base-level RGBA pixels. That saves 61% of the incoming pixels relative to uploading every updated texture in full on that run. This is a logical pixel count. It does not measure network traffic, total GPU bandwidth or mipmap generation. The renderer retained 91 meshes and skipped 58,787,972 bytes of vertex writes. The worker completed 98 grids, reusing 1,823,610 vertex samples. Of 1,508 predictions started, 973 were ready on demand and 409 were still in flight when needed.

The WebGPU smoke test reads the first shifted atlas back and compares it with a complete upload of the same image. The sampled 2048 × 2048 texture matched in every channel. The separate recovery check disables the workers and partial uploads, forces a single z18 response to return HTTP 404, then waits for native imagery and a replacement upload. The benchmark runs use normal network responses. After timing, a cleanup change suppressed warnings from cancelled requests during shutdown and kept the previous land-cover sample until its new mesh was ready.

The final build passed all 1,084 Node tests on Node 22.23.5, the Vite production build and both Chrome checks. The recovery run issued two requests for the affected tile and finished with seven layers, eight complete uploads and zero fallback tiles.

## Follow-up comparison of the six refinements

The new reference is the production build with the original streaming changes already enabled. Both flights used the same local Chrome WebGPU settings and ran with the in-game profiler off. Each row describes one 150-second AS 33 Me flight per build, with live imagery and weather. The second run recorded the final 25 seconds of aircraft and camera poses for a separate rendering replay. The free flights ended on different headings. Results can vary even without a code change.

```sh
# Build the original streaming version first.
npm run build -- --outDir tmp/terrain-refinement/baseline
node scripts/babylon-bjorli-compare.mjs reference tmp/terrain-refinement/baseline 150 '' --refinement --normal
# Build the revised version and compare.
npm run build
node scripts/babylon-bjorli-compare.mjs after dist 150 '' --refinement --normal --record-turn
node scripts/babylon-bjorli-replay.mjs after '' turn-profile --inspect
node scripts/babylon-bjorli-replay.mjs after 'framebudget=0' turn-original
node scripts/babylon-bjorli-replay.mjs after 'framebudget=0' turn-original-repeat
node scripts/babylon-bjorli-replay.mjs after '' turn-profile-repeat
node scripts/babylon-bjorli-terrain-report.mjs --refinement
```

Open `tmp/terrain-refinement/comparison.html` to inspect the eight camera pairs and the frame timeline. The cold and reload results come from the timed session. The other camera inspections have independent loads. The resolution samples stayed at 2200 × 1360 for the cockpit, 1467 × 907 for the landscape and 825 × 510 for clouds.

| Chrome WebGPU at Bjorli | Original streaming | With refinements |
|---|---:|---:|
| Cold start to Free Flight | 15.93 s | 15.94 s |
| Cold start to all seven layers | 21.82 s | 21.85 s |
| Reload to Free Flight | 7.18 s | 9.15 s |
| Reload to all seven layers | 18.45 s | 20.71 s |
| Average FPS | 59.06 | 59.54 |
| 1% low FPS | 23.17 | 33.65 |
| 95th percentile frame time | 16.8 ms | 16.7 ms |
| 99th percentile frame time | 16.8 ms | 16.8 ms |
| Frames over 25 ms | 38 | 29 |
| Frames over 50 ms | 11 | 9 |
| Frames over 100 ms | 7 | 3 |
| Longest frame | 416.7 ms | 200.0 ms |
| Last 25 seconds, FPS | 59.40 | 58.84 |
| Last 25 seconds, frames over 25 ms | 10 | 12 |

Cold readiness and full detail were effectively unchanged. Reload took 1.97 seconds longer to reach Free Flight. Long interruptions were less frequent overall, but the last 25 seconds had four gaps above 50 ms compared with one in the reference flight. The longest interval in the new run occurred around 141 seconds.

The airfield reported 99 refreshes in the old version and 23 in the revised one, including startup. The new counter excludes height checks that lead to no surface or placement change. The cover worker produced 89 partial images across 97 jobs, skipped 282,682,880 full-resolution feather pixels and borrowed a pooled canvas 79 times. The atlas made 89 partial and eight complete uploads. No degraded tile remained in either flight. The budget delayed one distant image by one frame, one scenery shadow update and 28 interior and 23 exterior capture frames. The counters describe work performed and cannot isolate its effect on frame rate.

In the first chase view the clearing below the right wing showed more forest detail and fewer bright yellow-green patches. The distant ridge and the roads on the left still looked soft. After loading, the valley, panel, runway and apron appeared similar. The paused instrument screen showed POSITION LOST in both builds. The separate inspection moved the paused aircraft to a 50° bank and to the runway centreline 620 m back from the airfield centre, 55 m above the runway datum. The banked view sharpened as terrain and trees filled in. There were no obvious gaps in the sampled frames. These stills cannot rule out momentary flashes during motion.

The two timed runs used the ordinary image provider. After timing, the failure path gained a z15 substitute for missing preview crops and a guard against fading a complete stationary layer during a tile repair. The final code passed 1,105 Node tests, the production build and Chrome WebGPU checks. The 2560 × 2560 atlas readback matched a full upload in every channel. With workers and partial uploads off, a forced z18 HTTP 404 recovered on the second request. The simulator finished with seven layers, eight complete uploads and no outstanding substitutions.

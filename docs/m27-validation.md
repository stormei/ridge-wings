# M27 · Bjorli streaming and cross-country checks

## Runtime changes

The Bjorli flight and Explorer paths share the same regional assets, LOD resolutions and terrain cache budgets. The JSBSim aircraft, fixed step, ground contact and atmospheric relief models are unchanged.

- In flight the forecast uses east and south ground velocity scaled by simulation rate. In paused views it follows camera translation, limited to 150 m/s so the two-minute water forecast extends at most 18 km. A stationary view clears speculative demand on the next prediction.
- A displacement over 1.5 km between samples triggers immediate ring checks. Queued obsolete image work can stop, and obsolete stitching results are rejected before modifying resident geometry. Already running decodes may finish. The last complete ring stays resident until replaced. On jumps only, mesh preparation can wait up to 350 ms for water masks while imagery downloads proceed. This reduces redundant grid builds when a late lake mask would invalidate a new mesh. The shared forest and water scheduler cancels unwanted fetches while keeping its two-request limit.
- The grid worker accepts added, replaced and removed elevation tiles and water masks. It retains only the previous request's elevation footprint. A complete 10 m survey interpolation skips the fallback map lookup. Void taps, incomplete edges, local DTM and outer ring blending keep their fallback paths.
- Opaque terrain grids reuse up to eight regular index layouts in the stitching worker. Custom topology still sends explicit indices. The saved byte counters count omitted array payloads. They do not measure GPU memory or network traffic.
- Regional scenery skips road and building height updates when the ground change tracker rules out an intersection. Bounds include bridge deck endpoints. Traffic skips tiles wholly beyond the 2.4 km vehicle query. Tiles waiting for an earlier revision still refresh.

## Reproduce

Run from the repository root with Node 22. Run the Chrome jobs sequentially. The two controlled runs use the same local PNG fixture as the regional endurance harness in `tmp/m2-qa/11-1070-568.png`. Vite preview redirects external photography and Terrarium requests to this fixture. The 10 m survey and regional scenery remain local production data. Use the live run for visual inspection.

```sh
node scripts/m27-cross-country.mjs
node --test tests/m27-streaming.test.mjs tests/terrain-grid.test.mjs tests/terrain-morph.test.mjs
npm run build -- --outDir tmp/m27/optimized
node scripts/m27-streaming.mjs tmp/m27/optimized replay
node scripts/m27-streaming.mjs tmp/m27/optimized explorer
node scripts/m27-streaming.mjs tmp/m27/optimized live
npm run test:foundation -- --webgpu
```

The existing M21 survey audit samples 16 bearings at 1 km intervals out to 105 km, and the M26 checks exercise regional coverage. The cross-country test covers one route. Its test pilot holds pitch and heading on a 112° still-air glide from 4,800 m MSL, trimmed at 58 kt. It uses the raw M25 survey as controlled ground input and checks the moving visual cache independently. Browser contact and weather use the simulator's normal separate samplers.

The cockpit replay applies one recorded position and heading every frame with a fixed viewing pitch. There are two simulated seconds between samples. This is a deliberately accelerated rendering stress test with paused physics. The separate live check runs JSBSim at normal speed with fair weather, zero configured wind, high trees and low cloud quality requested. Frame intervals come from requestAnimationFrame, including browser scheduling delays.

## Measurements

Apple M5 MacBook Air, 16 GB, lid open on AC power, Chrome 159.0.8154.108 WebGPU, 1280 × 800 at device scale 1, Node 22.23.5. The pre-M27 comparison used the same working tree including M26 scenery. The short replay is sensitive to system load and asynchronous work. The number of requests and completed grids varies with elapsed time even when the camera visits the same 1,454 poses.

The still-air flight took 348,535 steps at 120 Hz (48 min 24 s simulated). The endpoint was 97.24 km east and 39.35 km south of ENLB, 104.9 km from departure. The path crossed 17 raw survey sheets, finishing at 2,855 m MSL with minimum terrain clearance of 1,577 m along the route. This high start tests cruise streaming. It does not exercise thermalling or low approaches.

The independent moving window loaded 47 sheets and evicted 35. It stayed within 12 resident sheets and matched the raw survey at all 1,336 sampled positions beyond the departure DTM blend, with zero load failures. The offline check waits for each kilometre's window before sampling, so it measures data correctness separately from browser latency.

### Browser observations

The first controlled pre-M27 replay took 49.65 s with 97.4 ms p95 and 302 intervals above 50 ms. The first M27 pass took 31.06 s with 37.1 ms p95 and 24 intervals above 50 ms. This pass preceded the short mask wait and later water footprint sampling. It omitted 351 MiB of index arrays, 53 MiB of elevation arrays and 120 redundant mask copies through the end of motion, including startup. A repeat of the baseline under system pressure took 97.05 s with 126.1 ms p95, 1,021 slow intervals and one failed alpine load. It failed the zero-failure gate. These timings are too variable to infer a reliable speedup.

On the revised build the four 180-frame Explorer jumps visited Vinjefjorden, Gudbrandsdalslågen, the northern forest lake and home. Jump p95 values ranged from 96 to 132 ms. The next 360 frames of forward movement had 124 ms p95. After settling, all seven layers were present, with 39 alpine loads, 27 evictions, 12 resident sheets and zero load failures. The imagery cache recorded 24 prefetch hits. Frame pacing under pressure remains an open issue.

An initial 900-frame, 4× live attempt reached ground contact during the sample. Exclude it from airborne measurements. The revised live check requires at least 100 m clearance throughout. At normal speed the aircraft travelled 745 m in 420 frames over 23.86 s, starting roughly 86 km southeast of ENLB. Minimum clearance was 1,118 m. The p50 and p95 intervals were 52.2 and 97.9 ms. The renderer reported 176 imagery prefetch hits including startup, all seven layers present, no terrain grid fallbacks and no imagery or alpine load failures. Visual inspection showed an airborne cockpit with forest, lakes and ridges ahead.

The final repeat completed all 1,454 poses in 109.12 s, with 66.9 ms p50, 137 ms p95 and 1,169 intervals over 50 ms. This was slower than the second baseline. It completed 210 grid jobs by the last pose versus 77 in that baseline. Grid scheduling is wall-clock driven while this stress track advances by frame. The differing workload and system pressure prevent isolating the cause from these runs. No consistent frame-time improvement was established.

Through the last pose, counters recorded 1,204,466,688 bytes of index payloads and 88,342,528 bytes of elevation payloads avoided relative to sending each requested array in full, plus 132 reused masks. These are savings within that run, not differences in total bytes between runs. At settlement all seven layers were visible with zero pending rings, 44 alpine loads, 32 evictions, 12 resident sheets, zero failed imagery or survey loads and no grid fallback. The accelerated movement had 1,072 speculative imagery loads, just six completed prefetch hits and 160 in-flight promotions. Forecast usefulness falls off at these speeds. A future comparison needs fixed work per simulated distance as well as frame timing.

The production foundation run passed 515 tests with no skips, including water checks and the fixed-step aircraft regressions. The separate targeted run passed 20 tests. The production WebGPU flight passed, including zero differing pixels between the atlas and reference canvas. Full-flight browser endurance at normal speed remains unmeasured.

## Scenery freeze and final optimization pass

The freeze point is the previous M27 production build, before compact position transfer, optimized normal calculation and serialized publication. The reference manifest is [benchmarks/m27-visual.json](../benchmarks/m27-visual.json). It fixes the camera settings, image dimensions via the capture check, browser version, LOD list, SHA-256 of each original PNG, average RGB of each 80 × 80 region and mean adjacent-pixel contrast. Full 1280 × 800 captures and diagnostics stay in ignored local storage under `tmp/m27/visual/reference`. Preserve that directory for slider comparisons. The manifest alone supports numerical checks on another machine.

The six real-imagery views cover Bjorli, Vinjefjorden, Lesja, two heights near Sjoa and the AS 33 Me cockpit. Sjoa uses the two reported coordinates and headings, 196 and 605 m above a nearest 10 m survey sample. Downward pitch is estimated from the screenshots. Explorer uses its normal terrain renderer with a fixed camera pose to remove arrival-dependent changes in eye height. The cockpit inspection also uses a fixed pose. These captures are separate from live flight timing.

Use a new label for each run. The capture tool refuses to reuse a directory unless explicitly resumed with `--resume`. The original freeze was created with the label `reference` for both scripts. The manifest writer uses exclusive creation. Never update the references just to clear a failing check.

```sh
npm run build -- --outDir tmp/m27/release
node scripts/m27-visual.mjs tmp/m27/release candidate
node scripts/m27-compare.mjs candidate
node scripts/m27-grid-benchmark.mjs
node --test tests/m27-*.test.mjs tests/terrain-grid.test.mjs tests/terrain-morph.test.mjs
node scripts/m27-streaming.mjs tmp/m27/release explorer
node scripts/m27-streaming.mjs tmp/m27/release live
FLIGHTLINE_BUILD_DIR=tmp/m27/release FLIGHTLINE_SMOKE_DIR=tmp/m27/release-smoke npm run test:flight-webgpu
npm run test:foundation
```

The comparison checks WebGPU, seven layers, imagery and elevation load errors, worker fallback and the stored poses. It flags average block-channel change over 5 on a 0–255 scale, p95 over 15, or contrast change over 12%. These are review thresholds. Moving vehicles, water, vegetation arrival and live imagery updates can affect the results. Inspect `tmp/m27/visual/candidate/compare.html` alongside the metrics for localized defects. This cannot certify every viewpoint across the region.

### Performance changes

The regular grid has one east coordinate per column and one south coordinate per row. Transmit their original Float32 values alongside the unchanged base heights. Reconstruct the position array in the stitching worker, using the same index order, Float32 normal accumulation, vertex heights and bounds. Custom geometry retains the explicit topology path. Only the dependent stitching and publication stage queues behind the prior commit. Raster downloads, grid generation and imagery work remain concurrent. Each queued request checks for disposal and camera jumps before work and the queue releases on error. No changes to imagery zoom, survey resolution, shadows, tree density, visibility distance, camera settings in gameplay or flight physics.

The paired CPU check uses all seven standard grid resolutions and identical synthetic heights, a parent surface, alternating order, two warmups and twelve measured passes per path. It checks every returned position, normal, bounding box and sphere against the Three.js calculation. It isolates surface processing and the outgoing position array. Base heights, parent samples, returned arrays and GPU upload costs are additional.

### Frozen view results

All six views passed the comparison in Chrome 159 at device scale 1. Each capture had all seven native zoom levels, zero failed imagery or alpine loads and zero terrain grid fallbacks. The entire five-view Explorer sequence used 31 stitching jobs with zero dependency retries. The separate cockpit view used 17. Visual inspection found the same landmarks and scenery detail. The differences include moving traffic and the appearance of water. The 605 m Sjoa reference was captured in a fresh Explorer session and the candidate followed the 196 m view, which may also affect vegetation residency.

| View | Mean block RGB difference, 0–255 | 95th percentile | Change in adjacent-pixel contrast |
|---|---:|---:|---:|
| Bjorli airfield | 0.54 | 2 | +1.28% |
| Vinjefjorden | 0.45 | 2 | +1.22% |
| Lesja | 0.09 | 1 | +0.02% |
| Sjoa, 196 m | 0.72 | 4 | +1.55% |
| Sjoa, 605 m | 2.05 | 6 | +5.54% |
| Cockpit | 0.58 | 3 | +3.53% |

### Final measurements

The seven position payloads fell from 7,433,940 bytes to 15,288 bytes. The median CPU times for the seven grids were 133.5 ms with the original full layout and Three.js path and 21.9 ms with the compact path. A second paired run measured 348.6 and 53.3 ms respectively. System load changed substantially, while both paired runs showed about a sixfold improvement in this specific computation. These numbers do not predict whole-frame speed.

| Browser check | Frames | Median frame | p95 frame | Intervals above 50 ms |
|---|---:|---:|---:|---:|
| Explorer forward movement, controlled imagery | 360 | 27.7 ms | 67.3 ms | 45 |
| Live AS 33 Me at normal speed, provider imagery | 420 | 38.6 ms | 64.1 ms | 79 |

The four controlled Explorer jumps had p95 intervals of 51.8, 51.6, 46.7 and 64.6 ms in the same order as the earlier check. Including startup and settlement, the full Explorer check reported 72 stitching jobs, zero retries and 41 hits on prefetched images. The live check moved 544 m over 17.14 s with 1,118 m minimum clearance. Its session reported 23 stitching jobs, zero retries and 124 prefetch hits. Both sessions finished with all seven levels and zero survey or imagery failures. Long frames still occur, especially while moving between areas. The wall-clock scheduler, provider and changing machine load prevent a controlled whole-flight speedup claim.

The production bundle, separate WebGPU smoke, 518 foundation tests with no skips, water type checks and 13 targeted surface and morph tests passed. Three surface cases overlap the foundation suite. The 2560 × 2560 atlas comparison reported zero changed pixels. The temporary release preview linked the unchanged terrain and scenery directories to the project originals after the build to conserve disk space.

The final 104.9 km recorded glide replay took 79.06 s over 1,454 frames, with 48.8 ms median, 98.5 ms p95 and 680 intervals over 50 ms. At settlement there were 144 stitching jobs, no dependency retries, no pending rings, no imagery or alpine failures, and all seven levels. This accelerated stress case still shows uneven pacing. It uses controlled external tiles and the existing headless flight recording, not a continuous 48-minute WebGPU flight. The comparison slider was exercised with all six full-resolution image pairs in Chrome.

## Forest continuity during scenery updates

Flight and Terrain Explorer now refresh streamed forest inventory, land cover, coastline, hydrography and settlement exclusions in place. A revision requests new sampling. Existing stands remain available to the draw list and canopy field until each replacement finishes. Occupied tiles skip the sparse airborne preview and retain their original fade time. New terrain still streams in progressively. Explicit editor and species resets discard the cache.

This assumes that streamed revisions share the same world coordinates. A changed exclusion can leave an old tree visible briefly while that tile is queued. Large camera jumps into uncached terrain and real changes in tree coverage can still be visible. Quality, draw range and density settings are unchanged.

Run `node --test tests/vegetation-motion.test.mjs` for overlapping updates, crown and shadow timing, and eventual removal by exclusions. Run `npm run test:foundation -- --webgpu` for the production flight smoke test. For a controlled browser comparison, pin a Bjorli replay at 550 m AGL looking 300° with pitch −24°, disable adaptive tree quality, and trigger vegetation refreshes on frames 1, 6 and 19 of 90. Compare submitted instance counts in both Explorer and cockpit views. Counts include overlapping LODs and are not unique trees or a frame-rate benchmark.

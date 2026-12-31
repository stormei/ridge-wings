# Bjorli 10 × 10 km visual quality and 60 FPS implementation plan

Proposed work against d40636e4, which retains the M140 simulator. No new benchmark or visual comparison has been run for this plan. All thresholds, budgets and estimates below are proposed unless identified as historical. The first deliverable is a measured flight over one representative corridor. Expand to 100 km² only after it looks better in motion and meets the performance gate.

## 1. Define the target

Use the existing ENLB origin at 62.235° N, 8.245278° E, 583 m MSL. In local metres, east X and south Z each span −5,000 to +5,000. Include all four corners, up to 7.07 km radially. Use a 500 m exterior apron for blending back to regional scenery. Keep surrounding mountain silhouettes and their contribution to shadows beyond the square. No rectangular colour boundary or sudden quality change on departure.

Optimize first for a glider cockpit at 50–800 m above ground, especially banked turns alongside terrain, then final approach, parked views and external flight. Target summer daylight, low sun and broken cloud with existing weather. Validate other supported conditions for regressions. Keep the AS 33 Me, 120 Hz JSBSim step, contact heights, atmospheric relief, weather physics, route coordinates and aircraft materials unchanged. Scope new assets and policies to Bjorli. Other airports and missing-pack operation retain the existing path.

Use MSFS 2024 as a visual reference. [Microsoft describes its ground detail](https://www.flightsimulator.com/msfs2024-preorder-now-available/) down to individual 3D gravel and grass. The key test here is whether the ground retains depth, texture and consistent light as it moves past the pilot. Use original or licensed inputs. Do not extract simulator assets. A photographic match to Bjorli takes priority where the simulators disagree on geography.

### Reference machine and pass criteria

Start with the [M140 configuration](m140-validation.md) on Apple M5, macOS arm64, AC power, lid open, Chrome WebGPU, 60 Hz, 1280 × 800 output at DPR 1. Record actual OS, RAM, browser and GPU adapter, battery mode, refresh rate, thermal conditions, settings, weather seed, pack revision and cache state. Recheck in a visible foreground browser. A 1920 × 1080 run is a separate stretch target with 2.03× the pixels. Make no general hardware guarantee.

| Gate | Proposed release requirement |
|---|---|
| Sustained 60 Hz | Target one frame every 16.67 ms. In **each** timed run require ≥59.5 FPS, p99 callback interval ≤17.5 ms, ≤0.5% over 25 ms, no interval over 50 ms and no rolling 10 s window below 58 FPS. Report misses even on a pass. |
| Resolution | Pass the main suite with native landscape and output at 1280 × 800. Repeat with shipping adaptive settings, ≥95% native landscape frames, never below 90% per axis. Keep cockpit and UI native. Record cloud scale, vegetation density and reflection age too. Adaptive-only success is a partial result. |
| Quality | Pass the visual scorecard below at shipping settings. No holes, detached structures, water steps, visible page boundaries, abrupt tree substitutions, persistent ghost trails or displaced runway markings. |
| Stability | Zero new validation errors, device loss, missing required pages on a warmed route or unbounded cache growth. After warmup, owned GPU allocations and resident page counts stay within caps through three loops. Inspect heap retention separately. |
| Correctness | Identical deterministic flight inputs and physics outputs within existing tolerances. No change to contact or lift samples. Other airports and pack-disabled Bjorli pass smoke checks. |

Compute FPS as completed intervals divided by elapsed seconds. Use nearest-rank percentiles and report per-leg distributions, worst consecutive misses and cut timestamps. Include turns, camera cuts and streaming in timed windows. Browser callbacks are a pacing proxy. Verify one separate foreground trace for repeated or dropped presentations and compositor stalls before claiming display cadence. A literal locked 60 requires zero missed refreshes. Label any result with misses accordingly.

## 2. Establish evidence before changing the scene

[The M140 endurance run](m140-validation.md) achieved 58.02 FPS over 189 s, p99 33.4 ms, 3.29% over 25 ms and a maximum 83.5 ms. Landscape resolution was 1152 × 720 in 73 of 190 samples. The short 63 s result of 59.49 FPS hid this problem. [The discarded M141 experiment](m141-scheduling.md) measured a 10.75 ms median landscape/cloud pass and expensive intermittent reflection work. These measurements came from a different build with profiling overhead. Do not add pass percentiles or infer that reflections caused the stalls.

### Build two independent evaluation paths

1. Preserve `scripts/m140-validation.mjs` as the historical free-flight check. Add a sibling route runner under `scripts/` and a versioned JSON pose/lighting manifest. Record or author legal in-sim trajectories against sampled terrain, convert AGL to MSL offline and freeze poses, quaternion, lens, time, cloud seed and camera cuts. Use time-based playback independent of frame rate. Keep camera replay separate from live JSBSim results.
2. Run matched baseline and candidate builds with identical local fixture content and cache policy. Warm shaders on the same 30 s preflight. Alternate A/B order for three pairs per release route, one pair for daily screening. Use a fresh browser per run. Log lightweight counters into preallocated storage, write after timing. No screenshots, continuous timestamps, heap snapshots or DevTools in pacing runs.
3. Separately run a cold start with empty caches and a missing/corrupt page test. Record time to flyable view, time to complete visible detail, peak transfer, fallback duration and pauses. Require continuous coarse coverage and no violation of the pacing gate after controls become active. Test network loss with the local pack installed. Publish live imagery variability separately.
4. For review only, capture settled lossless frames and matched 10 s motion clips at fixed exposure and at gameplay exposure. Use matched MSFS 2024 views where a licensed installation or supplied captures are available. Match position, camera height, heading, vertical FOV, aspect, solar angle, visibility and cloud state. Record unavoidable differences. Otherwise use local photography and mark MSFS comparison pending. Never infer parity from an A/B against RidgeWings alone.

| Route | Planned exercise | Failure exposed |
|---|---|---|
| Historical | 189 s M140 with all six cuts, inspect 147–168 s separately | Repeated transitions, adaptive softening |
| Airfield | 120 s apron, roll, climb and low pass, 0–120 m AGL | Grass crawl, surface contact, markings, shadow acne |
| Valley | 180 s along surveyed river, road and settlement, 80–300 m AGL, reverse direction | Baked shadows, water seams, floating buildings, streaming behind camera |
| Ridge | 180 s along steepest verified in-square forest/rock boundary, 75–250 m clearance, two 45° bank circles | Cliff stretching, tree transitions, temporal breakup |
| Overview | 150 s at 800–1,500 m AGL across diagonal and beyond boundary | Repeated texture, missing silhouettes, edge seams |
| Endurance | 15 minutes repeating the heaviest five-minute combination, then reverse it in a separate run | Thermal throttling, eviction churn, retained GPU resources |

Use the three most demanding routes under both low sun and broken cloud in addition to the default midday suite. For static review select two poses per first five routes plus a forest edge and a shoreline, each under all three lighting presets, giving 36 matched views. Verify mapped features are actually inside the square before freezing the manifest.

### Scorecard

Randomize A/B order. Have two reviewers independently grade each applicable category from 0 (missing or broken) through 3 (plausible with visible artifacts) to 5 (reference-level in motion). Record a specific image region or clip timestamp for each deduction. Normalize applicable weights per view and average by route so the apron cannot dominate.

| Category | Weight | Inspect |
|---|---:|---|
| Relief and ground materials | 25% | Ridge outline, cliff parallax, scale, tiling, photograph-to-mesh alignment |
| Vegetation | 20% | Stand structure, forest floor, silhouette, depth in turns |
| Lighting and air | 20% | Shadow direction, valley shade, sky fill, distance separation, cloud coherence |
| Motion stability | 20% | Shimmer, ghosting, popping, texture residency, resolution changes |
| Human detail and water | 15% | Roads, roofs, apron edges, riverbanks, reflection continuity |

Aim for ≥4/5 weighted, no category below 3.5, no route regression and ≥75% candidate preference on non-tied pairs. Report tie counts and reviewer disagreement. Require a measurable gain in the targeted category to keep a costly change. With no matched external reference, report internal improvement only.

## 3. Recover frame time before spending it

Treat the following as provisional engineering envelopes. CPU and GPU overlap. The 16.67 ms deadline applies to the complete frame, including browser overhead.

| GPU work in a single frame | Target ms |
|---|---:|
| Terrain, structures and ground detail | 3.4 |
| Vegetation including visibility | 2.2 |
| Sky, aerial perspective and clouds | 2.4 |
| Main-view water and scenery shadows | 1.4 |
| Aircraft, instruments and cockpit | 1.6 |
| Reconstruction, post effects and composition | 1.2 |
| Extra reflection, probe filtering or page work | 1.8 |
| **GPU target** | **14.0** |

Aim for p95 total GPU work ≤14 ms and p95 main-thread work ≤8 ms, with ≤2 ms of that for foreground streaming and publication. Measure actual complete frames where supported. Shared passes require controlled feature toggles to estimate marginal costs. Tag estimates and missing counters. Keep 2.67 ms of GPU margin for variation. Reallocate by measured impact. Never count the same shadow or reflection twice.

**Performance work order**

1. Extend [M131 diagnostics](m131-gpu.md) with frame IDs joining CPU phases, grid jobs, upload bytes, visibility counts, pass execution, target sizes, probe face/mip, shader creation, queue waits and missed intervals. Compare the troublesome cockpit leg to a clean leg. Use separate fixed-scale, fixed-cloud and fixed-density diagnostic runs.
2. Toggle one cost at a time in diagnostics only. Hold probe content, suppress lake refresh, freeze tile publication, hold cloud work, then isolate foliage overdraw. Repeat the best hypothesis in normal timing. If CPU-bound, remove synchronous decode, buffer recreation, excessive publication and hot allocations first.
3. If auxiliary GPU work correlates with misses, test incremental cube faces and GGX mip batches, screen-area and camera-error refresh priorities, and a complete previous target until the replacement is ready. Refresh urgent visible water first. Bound staleness by measured reflection movement and inspect rapid turns. Reject stale highlights, time-of-day lag or increased worst-leg misses. Do not reinstate the rejected M141 policy wholesale.
4. Reuse [M130 pressure levels](m130-adaptive.md), [M134 terrain submission](m134-terrain.md) and [M126 vegetation visibility](m126-vegetation.md). Publish ready pages under a shared time and byte limit. Prewarm the small set of required pipelines before flight. Prove recovery at unchanged image quality before enabling new layers by default.
5. If baseline recovery fails, keep features experimental and narrow the next prototype to cost-neutral replacements. Report the failing hardware, resolution and route. Do not silently lower the target.

## 4. Build the scenery in reversible increments

Each increment gets an independent development switch, headless tests, matched images, a moving comparison and a timing delta. Proposed master switch `?bjorli10=0|1` defaults off during development. Parse once in the existing application configuration and pass a scoped options object to scenery and rendering. Avoid a new scene root, renderer or second scheduler. A missing manifest selects the old path.

### A. Survey and tile the region

- Audit [the current 2 km DTM1 patch](../public/terrain/bjorli-dtm1-source.md), DTM10, local high-resolution surveys, seven photographic rings, land cover, SR16 stands, mapped water, exclusion masks, buildings and roads. Produce a 20 × 20 coverage map with actual source resolution, date, holes, offsets, licenses and confidence per 500 m cell. Distinguish resampled spacing from source accuracy. Check bridge ends, runway thresholds and river bends as control points.
- Extend `scripts/build-bjorli-dtm1.py` or reuse its transforms in an offline builder. Acquire permitted bare-earth coverage up to 1 m where available. Preserve higher-confidence existing surveys. Audit imagery rights separately, including offline storage and redistribution. Keep raw data ignored, record derived assets and licenses in `ATTRIBUTION.md`. Use existing imagery streaming where offline imagery is unavailable.
- Build 400 core cells and 84 exterior blend cells. Use integer global sample indices, a shared edge at 501 × 501 height nodes per 500 m, halo samples for normals, common vertical datum and a common quantization origin. Bake filtered 2, 5 and 10 m levels with matching edges. Verify nodata handling and datum before quantizing. A 501² unsigned 16-bit grid costs about 0.48 MiB, or 192 MiB across the core before halos, coarser levels and compression. Keep it paged.
- Emit a versioned manifest with local bounds, source IDs, min/max height, per-level geometric error, byte sizes, checksums, neighbors and fallback IDs. Bake slope, curvature, wetness proxies, material weights, sky visibility and coarse horizon angles offline. Keep measured elevation separate from inferred material classes. Generate seams from shared source neighborhoods.
- Tests cover negative indices, corners, edge equality after decode, normal continuity, round trips, missing halo, invalid bytes, older manifests and deterministic rebuilds. Reject systematic control-point shifts over one native source pixel or unexplained datum steps. Publish uncertainty where sources disagree.

### B. Prove a representative corridor

Select a 1 × 3 km strip from the coverage map linking a valley floor to a wooded slope and exposed rock. Add a separate apron control pose if the strip misses ENLB. Build terrain, one rock material, one forest stand and one lighting treatment together here first. Capture each layer alone and combined. Require a visible improvement in banked motion, no geometry or contact regressions and a passing corridor timing run before baking all cells.

- Integrate page selection with `src/scenery/terrain/terrain-stream.js`, `terrain-residency.js`, `terrain-grid-worker.js` and the existing JS/WASM grid paths. Decode off-thread, reject stale generations, coalesce duplicate requests, transfer buffers and keep parents resident until children and edge data are ready. Keep the original shared DTM1 and physics caches untouched.
- Start with a 5 × 5 neighborhood of fine height pages, about 12 MiB before overhead. Prioritize by projected geometric error, predicted position 3–5 seconds ahead and turn rate. Retain behind-camera parents for a 180° reversal. Refine above 1.5 screen pixels and coarsen below 0.8, using actual focal length, distance and precomputed error. Adjust these values from the motion clips.
- Feed the existing clipmap at its supported pitch. Measure effective vertices per metre. If the near grid loses critical relief, add bounded subdivisions only in high-error blocks, sharing edge indices with the coarse neighbor. Morph heights and normals together. Update terrain bounds, picking, shadow receivers and reflection geometry on the same revision. Disable overlapping `cliff-relief.js` shaping where surveyed geometry already carries that detail.
- Compare visual elevation against contact at runway, apron, landing fields, banks and road crossings. Pin landable surfaces to existing contact geometry, feather outside protected masks and flag any new discrepancy over 0.1 m there. Keep mapped water boundaries constrained. If high-resolution relief creates unsafe visual divergence elsewhere, retain coarse geometry and use normal detail pending a separate physics review.

**Initial additional residency caps** above measured baseline are 128 MiB GPU and 192 MiB CPU including workers. Split GPU allowance into 32 MiB terrain, 48 MiB materials and masks, 32 MiB vegetation and structures, 16 MiB staging/history. Count mips, padding, duplicate buffers and transition peaks. Enforce a byte ledger before admission. Start at 2 MiB of incremental uploads per frame within the global ceiling, zero speculative uploads under critical pressure. Evict unpinned distant children first. Test rapid reversals and adapter recovery with half the cap.

### C. Replace close-range photographic artifacts

Work through `bjorli-ground-material.js`, `bjorli-scans.js`, `terrain-surface-detail.js`, Babylon `terrain.js` and `terrain-atlas.js`. Trace the active shader bindings before editing. [Existing scans](bjorli-ktx2.md) already cover several airfield materials.

1. Use the photo for large-scale colour and geographic patterns. Detect baked tree shadows, rooftops and water fringes under mapped geometry. Correct only high-confidence masks. Preserve paths, field boundaries and genuine dark ground.
2. Create a small mipmapped library of locally appropriate bedrock, scree, moss, forest litter, meadow, gravel and wet margin surfaces. Use licensed scans or procedural originals. Decode colour as sRGB and normals/roughness as linear. Pack compatible channels and provide a measured fallback on devices without the preferred compression.
3. Blend the strongest two classes near the camera using slope, cover and drainage. Use world-space mapping on flats and slope-aligned projection only on steep faces. Align rock bedding across cells. Gate expensive samples by projected footprint and prefilter distant normals and roughness. Test grazing angles for stretching, sparkling and visible repeats.
4. Extend `rock-field.js` and existing grass scatter with stable global seeds, clustered density, ground-aligned bases and mapped exclusions. Use geometry where it changes silhouettes or creates parallax. Fade small stones and blades into matching material detail as they become subpixel. No new colliders.
5. Gate on matched low passes and side-lit slopes. Reject a sharper still frame if it increases crawling in motion. Cut the third material sample, tiny geometry or distant normal detail first if over budget.

### D. Make forests retain depth in turns

- Extend `src/scenery/vegetation/habitat.js` and `foliage.js`. Derive stand age, height dispersion, crown gaps, species mix and edge thinning from existing inventory and terrain. Keep inferred stems deterministic across tile loads. Test roads, runway, buildings, lake and river exclusions including tile borders.
- Prototype projected crown diameter bands above 40 px for detailed crowns, 10–40 px for clustered branches, 2–10 px for existing crown fans and below 2 px for distant cover. Reuse the current page layout and GPU compaction. Match silhouette, integrated opacity and average luminance across levels. Use narrow stable transitions with hysteresis and no double shadows.
- Add forest-floor darkening from canopy coverage and directional needle shading. Limit moving foliage to resolvable crowns. Check [M136 reconstruction](m136-temporal-reconstruction.md) for leaf trails and [M139 shadows](m139-lighting.md) for stale tree silhouettes. Profile alpha overdraw while looking sideways through the treeline. Reduce transparent overlap before reducing stand density.

### E. Unify sunlight, sky and distance

- Bake a low-resolution horizon field from surrounding regional relief, including terrain outside the pack. Start with 16 azimuth bins at 20 m spacing. Interpolate cyclically around north and soften sun visibility near the horizon. Compare sunrise and late-day shadow boundaries to independent DEM ray samples. Increase angular resolution only where visible errors justify it.
- Share sun visibility, cloud attenuation, diffuse sky visibility and approximate ground bounce across terrain, foliage, roofs and banks. Apply visibility to direct light once. Preserve existing near shadow filtering and avoid double darkening where cascades, contact masks and baked occlusion overlap. Keep reflected views consistent.
- Calibrate exposure using the same grass, rock, white fuselage and shaded cockpit patches at noon, low sun and broken cloud. Check horizon haze against depth, shadow colour and exposure recovery on a cockpit cut. Reuse current cloud and atmospheric passes. Add no full-resolution global illumination pass without demonstrated headroom.
- Gate on continuous shade across a slope, readable cockpit instruments, no sun leaks at the valley wall and stable cloud shadows in turns. If over budget, precombine low-frequency terms per page.

### F. Finish the places pilots recognize

1. Rank mismatches by projected area and duration on the routes. Correct footprints, roof pitch, façade variation and ground contact in `mapped-buildings.js`, `local-homes.js` and `static-batches.js`. Keep unique geometry for prominent landmarks. Batch repeated roofs, fences, poles and sheds.
2. Align `bjorli-roads.js`, tracks, bridges, ditches, verges and vegetation clearances. Resolve photographic duplicates and pavement seams before adding props. Check parked and both approach directions.
3. Align existing river meshes, bank masks, wet gravel and shore vegetation to one edge. Preserve water levels and flow. Reuse [M138 reflection filtering](m138-reflection-filtering.md). Test calm and windy views, banked reflections and off-screen water. No extra full-scene mirror.
4. Expand accepted layers across all cells. Run a headless sweep of 400 centres, shared boundaries and corners plus a visual mosaic of the 100 one-kilometre squares. Fly across all four sides and two diagonals in both directions. Record unresolved anomalies by tile and priority.

## 5. Integration, quality control and release

Preserve the existing pressure controller. First defer invisible/speculative work, then lower refresh frequency for low-impact reflections, thin subpixel ground clutter, and reduce distant foliage shading. Recover gradually with hysteresis. Use landscape resolution last within the stated floor. Never hide an overloaded frame by dropping terrain coverage, changing physics, blurring instruments or reducing the reference camera FOV. Log every quality transition and verify that density recovers after pressure clears.

| Milestone | Indicative engineer-weeks | Exit evidence |
|---|---:|---|
| 0. Freeze builds, routes and reference pairs | 1–2 | Reproducible baseline, ranked visible defects and measured bottlenecks |
| 1. Recover pacing | 2–4 | Baseline-quality 60 Hz gate on critical routes, documented frame margin |
| 2. Data audit, paged terrain and corridor | 2–4 | Source ledger, seam and contact tests, bounded residency, corridor proof |
| 3. Ground and forest refinement | 3–5 | Matched low passes, ridge circles, vegetation and overdraw audit |
| 4. Shared lighting and atmospheric calibration | 2–3 | Three lighting sets, shadow comparisons and camera-cut stability |
| 5. Buildings, water, full coverage | 2–4 | Coverage report, edge crossings and landmark review |
| 6. Endurance, regression and release | 1–2 | Three paired release runs per route, scorecard, fallback and rollback check |

Total planning estimate **13–24 engineer-weeks** for one experienced implementer with existing assets. Re-estimate after milestones 0 and 2. Data licensing delays, extensive custom modeling and major engine redesign are outside the estimate. Data discovery can begin during profiling. Integrate one measured layer at a time and keep one owner for shared renderer configuration.

### Verification commands

Use Node 22.12+ on the Node 22 line, with `npm ci` for a fresh checkout. Review disk space before creating production builds. Freeze the baseline in its own checkout with matching versioned public assets. Use unique output folders and labels since the existing runner writes reports under `tmp/m140/<label>`. These commands exercise existing checks. The proposed route runner and pack tests are milestone deliverables.

```sh
npm run test:foundation
node --test tests/as33me-flight.test.mjs tests/m136-reconstruction.test.mjs tests/babylon-scenery-resolve.test.mjs
npm run typecheck:water
npm run test:water
npm run build -- --outDir tmp/bjorli10/candidate-01
node scripts/m140-validation.mjs tmp/bjorli10/candidate-01 b10-c01 --endurance
npm run test:foundation -- --webgpu
```

Use `npm run dev` and [Bjorli free flight](http://127.0.0.1:4173/?location=bjorli&aircraft=as33me) for hands-on review. Keep captures, raw provider data, builds and traces in ignored local storage. Commit the compact manifest, test fixtures with redistribution rights, summary tables, known limits and reproducible commands. Report skipped checks separately.

For every milestone publish the build and pack IDs, route, cache mode, visual scores and worst defects, per-run FPS, interval tails, misses, native fraction, quality settings over time, CPU/GPU diagnostics from separate runs, resident bytes, failures and keep/revert decision. If a layer loses its gate, disable that layer and retain the last passing combination. Enable the pack by default only after the complete suite passes. Verify the master switch restores the original scenery without downloading the pack.

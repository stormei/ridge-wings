# Bjorli frame timing and scheduling

## How to measure the AS 33 Me

For a normal flight, use `/?location=bjorli&aircraft=as33me` with the profiler off. Use the same launch, cockpit camera, motion and resolution in each comparison. Separate the first seat change, the return toward the airfield and isolated long pauses. The profiler adds CPU work. Compare throughput separately with it off.

Add `&passprofile=1` for [CPU pass timings](../src/rendering/babylon/flight-pass-profile.js) without the flight overlay. The existing `&perf=1` enables both by default. Add `&passprofile=0` to keep only the old overlay and stall monitor. The game canvas exposes these diagnostic dataset properties.

| Property | Meaning |
|---|---|
| `flightPasses` | Cumulative frame count, mean milliseconds per frame, per-stage peaks and the most recent sampled frame. Published on the first frame and every 60 renders. A target's mean includes frames when it was idle. |
| `flightPassStalls` | Last 80 renders with at least 25 ms of CPU time or at least 40 ms between render starts. Each record has its start time `at` in milliseconds relative to navigation, renderer frame number, CPU duration, gap to next render, draw count, terrain reservations and synchronous pipeline count. |
| `frameBudget` | Cumulative terrain reservations and deferral counts. A deferred reflection counts once per postponed frame. The terrain counts describe scheduling before the final stale check. Use `terrainAtlas` to count actual image uploads. |
| `flightGpuTiming` | When the overlay requests whole-frame timestamps, four consecutive invalid or sub-0.005 ms readings disable the observer and set this field to `unavailable`. Another observer can still hold its own query subscription. |

Each stall separates top-level renderer stages and the duration between render starts. The stages cover source transforms, scenery shadow preparation, camera and sky, aircraft pass preparation, object synchronization, render list updates and eviction, target preparation, Babylon scene rendering, pass cleanup and submission. The named target spans run from bind to unbind and are contained within scene rendering. This covers the aircraft sun, cockpit skylight, scenery shadows, mirror, probe captures, reflection filtering, cockpit and landscape passes. A cube bind includes all six faces. A terrain upload is also included in the stage which calls it. Adding these nested times again would double-count work. All these times measure synchronous CPU activity, including any blocking inside the browser's GPU API. They cannot measure GPU execution time. The gap also includes work outside the renderer and scheduling delays.

## WebGPU pass timings and Bjorli graphics checks

Use [Bjorli in Cinematic with target timestamps](http://127.0.0.1:4174/?location=bjorli&aircraft=as33me&atmosphere=cinematic&passprofile=gpu) on the local Vite port. The renderer requests continuous timing before Babylon allocates the targets when the device supports timestamp queries. This mode owns the capture even with the FPS overlay open. It adds readbacks, so remove the parameter for startup and frame-rate measurements.

In the game canvas dataset, parse `flightPasses` as JSON. For each target, `gpuMs` gives the last valid GPU duration, `gpuMedianMs` the median of up to 120 recent observations and `gpuSamples` the number of observations since profiling began. Repeated counter values, zero and invalid durations do not enter the window. An empty table means no usable timestamps yet. The counters arrive asynchronously. Sparse probe captures have fewer readings than the colour pass. Do not sum the medians or use them as wall time.

For the AS 33 Me, the outdoor reflection uses the existing terrain index buffer. Each cube face can drop whole bands before the first potentially visible block and after the last one. The padded block bounds follow terrain morphs. A strip that crosses a face seam stays in both draws. The main view and the full CPU grid are unchanged. Unpartitioned terrain and full render-bundle mode retain the original draw ranges.

The Cinematic acrylic composite only uses solar specular lighting, so the sheet omits the unused secondary shadow filter. Instrument glass and opaque parts retain their receivers. The terrain shader skips zero-weight photo detail and verge noise. Tree impostors test the existing dither threshold before atlas reads, after computing screen gradients. Cloud rays skip empty height intervals and skip low-deck regional modulation outside those decks. Ray counts, temporal patterns, shadow resolutions, AA and reflection refresh intervals are unchanged.

Run `node --test tests/terrain-visibility.test.mjs tests/babylon-frame-budget.test.mjs tests/babylon-cloud-march.test.mjs tests/babylon-cinematic-land.test.mjs`, `npm run build` and `npm run test:flight-webgpu -- --atmosphere=cinematic`. Check the receiver plane at `/tests/as33me-shadow-filter.html`. Compare the same camera and weather using `&preview=cockpit&cockpitinspect=1&reflectioncompare=1&meacceptance=midday` at 1100 × 680 CSS pixels with 2× device scale. Record cockpit, scenery and cloud dimensions and fallback tiles. Free flight adapts to load and can end at a different resolution. A timing change while streaming cannot be attributed to one shader.

## Free Flight loading and moving views

At Bjorli the tile streamer now sends cache reads, network requests, response decoding and cache writes to a dedicated module worker. Each completed ImageBitmap transfers back to the existing mosaic builder. The stream still limits active loads to 12, predictions to two and decoded residency to 48 MiB. Normal imagery rings can queue eight jobs each under that shared limit. Focus patches keep two. The existing URLs, cache namespace, blank-tile handling, parent imagery retries and departure checks are unchanged.

The worker and window share [the decoder](../src/scenery/terrain/terrain-tile-decode.js). A worker startup failure returns pending requests to the window with the same abort signals. A missing bitmap decoder uses the window's image fallback. HTTP errors still reach the stream. A late bitmap from a cancelled prediction is closed. Check `JSON.parse(document.querySelector('#game').dataset.tileLoader)` for worker completions and window retries. The existing `terrainworker=0` switch disables this worker along with the other terrain workers, so it cannot isolate the cost of one worker.

In a moving view the terrain compactor now preserves the packed prefix of unchanged 32-row bands. It can also stop when the remaining visibility is unchanged and the packed offset matches. The two view slots remain independent. The Me's rigid batches track the last destination offset of each member in each pass. Changing only the draw length needs no buffer write. A moved range uses one aligned WebGPU write. Other engines retain a full upload for a changed range. These changes preserve vertex attributes, triangle selection and order, shadow and reflection cadence, and all resolution controls.

Run `node --test tests/terrain-tile-loader.test.mjs tests/terrain-stream.test.mjs tests/terrain-visibility.test.mjs tests/babylon-as33-performance.test.mjs`, `npm run build` and `node scripts/babylon-flight-smoke.mjs --atmosphere=cinematic`. The smoke flight checks bitmap worker completion and compares a shifted atlas against the complete canvas. For an extended flight sample use `node scripts/babylon-bjorli-compare.mjs flight dist 150 atmosphere=cinematic --terrain --normal --timing-only`. This writes comparison data under `tmp/`.

### Bjorli check on 17 December 2026

A Chrome CPU trace showed repeated WebGPU queue writes during flight, including index uploads from the rigid batches and terrain visibility. On a fresh navigation the window was also coordinating hundreds of tile requests and bitmap decodes while submitting WebGPU work. This identifies work that can be removed or moved off the render thread. The trace does not establish the cause of every slow frame in the earlier GPU comparison.

The baseline was the working production build immediately before these changes. In two fresh Chrome sessions per build, the order was baseline, revised, revised, baseline. Use the AS 33 Me Revision 15 in Cinematic at Bjorli, 1100 × 680 CSS pixels, device scale 2, trees high and lift guide off. Enter Free Flight and switch to the cockpit. Time from navigation to enabled flight controls and the first report of seven native rings. The latter can precede the last focus patch. Sample 20 seconds of animation frame gaps after all seven rings, 90 warm-up frames and at least 25 seconds in the cockpit.

| Live measurement | Baseline | Revised |
|---|---:|---:|
| Mean time to Free Flight | 20.03 s | 9.88 s |
| Mean time to seven levels | 46.91 s | 16.20 s |
| FPS by trial | 36.77, 34.67 | 41.48, 40.52 |
| Mean 1% low | 14.2 FPS | 19.6 FPS |
| 95th percentile frame interval in both trials | 50.0 ms | 33.4 ms |
| Total intervals over 50 ms | 31 | 7 |

No fallback tiles were reported at the end. These flights used the normal adaptive controller. Both builds kept the 2200 × 1360 cockpit. Scenery and cloud resolutions differed in flight, and the network and machine load varied. This comparison measures the experience with adaptation enabled.

A separate replay of poses 280 through 759 from the recorded turn held scenery at 1730 × 1069 and clouds at 1518 × 938. It measured 47.76 and 48.16 FPS respectively, both with a 33.4 ms 95th percentile. The 1% low went from 18.7 to 17.6 FPS. This single replay shows little change in sustained throughput at the same resolution. The mean absolute channel difference in four matched midday cockpit views was 1.01 to 2.49 on a 0–255 scale and 1.08 at the final turn pose. Clouds, probes and temporal samples can vary between captures.

A second pair of replays counted `GPUQueue.writeBuffer` calls targeting buffers with `GPUBufferUsage.INDEX` during the same 480 poses. Across the full scene the tally fell from 1,559 writes and 725,703,512 bytes to 1,160 writes and 510,640,764 bytes. Instrumented throughput was 45.36 FPS before and 43.24 FPS after. The counts describe queue uploads only. They do not measure GPU execution time or include texture uploads.

## Repeat the final 25 seconds

With a production build and Chrome WebGPU available, run each command separately from the repository root.

```sh
node scripts/babylon-bjorli-compare.mjs after dist 150 '' --refinement --normal --record-turn
node scripts/babylon-bjorli-replay.mjs after
node scripts/babylon-bjorli-replay.mjs after 'framebudget=0' turn-original
```

The first command saves aircraft and camera position and orientation for the final 25 seconds to `tmp/terrain-refinement/after/turn.json`. It captures 14 numbers per rendered pose with the in-game profiler off. [The replay](../scripts/babylon-bjorli-replay.mjs) uses `viewtrack=replay` in a paused cockpit inspection. It holds the first pose for at least 2.4 seconds to allow local imagery to recenter, then displays one recorded pose per frame with pass timings enabled. The second and third commands write separate profiles for the default scheduler and its disabled setting on the same build. Append `--inspect` after the output name to collect separate banked and low-approach images after timing.

This reproduces the visible route independently of frame rate. JSBSim stays paused. Weather, instrument motion, stream latency and shadow and reflection clocks may vary. Do not use this inspector run to measure a moving flight's FPS. The [comparison](bjorli-terrain-streaming.md) uses separate full flights for that measurement.

## Scheduling rules

[The frame budget](../src/rendering/babylon/flight-frame-budget.js) becomes active on the first streamed terrain reservation. Add `&framebudget=0` to compare the original timings. A render submission above 14 ms signals limited headroom for optional work on the next frame.

- Departure and nearby imagery at zoom 16 or finer publish immediately. Distant images may wait for an available frame. Terrain admission occurs after background mesh preparation and before validating the parent and dependent grids. An out-of-date mesh retries before modifying the active surface.
- The queue normally releases one distant reservation per available frame. The fallback deadline is three submitted renders or a 75 ms browser timer. Both are best effort while JavaScript is busy. Hiding the document and disposing the renderer release waiters.
- Initialize both reflection histories immediately. Once warm, choose at most one cabin or outdoor job per render, including each remaining face pair and GGX convolution stage. Keep the last complete cube and filtered atlas visible while their replacements are in progress. Prefer frames without a mirror refresh, terrain reservation or changed scenery shadow. A slow CPU submission or sampled GPU pressure can also postpone a new capture once.
- Under continuous contention allow a job through after three frames, or six for alternating conflicts. A tie goes to the cabin, then the older request wins. This can add one frame to the wait. Retain up to a quarter of the refresh interval as credit for time already spent waiting. The mirror keeps its original cadence.
- With an upload pending or a reflection waiting at least two frames, a scenery shadow triggered only by motion can retain its previous projection for one additional frame. The near and far camera displacements must be under 22 m and 96 m respectively, inside the unused coverage margins. Light changes, structural rebuilds and the aircraft's two shadow passes keep their normal priority.

## Regression checks

```sh
node --test tests/babylon-*.test.mjs tests/terrain-morph.test.mjs tests/water-gpu-timer.test.mjs
npm run build
npm run test:flight-webgpu
```

For browser verification, compare the two frame-budget settings over a flight long enough for a return turn. Check the stage breakdown with profiling enabled, actual terrain shifts, shadows, mirror, both reflection histories and cockpit detail. A deferred image should leave the previous complete ground surface visible. Use the normal unprofiled flight for user-facing frame statistics.

## Recorded turn at Bjorli, 16 December 2026

The [follow-up flight](bjorli-terrain-streaming.md#follow-up-comparison-of-the-six-refinements) recorded 1,471 aircraft and camera poses. Chrome displayed all 1,471 poses in each profiled replay. The scheduler setting was tested in both orders on the revised production build.

| Run | Frame budget | Average FPS | 1% low FPS | Intervals over 50 ms | Longest interval |
|---|---|---:|---:|---:|---:|
| 1 | On | 58.57 | 19.56 | 5 | 116.6 ms |
| 2 | Off | 59.16 | 25.00 | 3 | 66.7 ms |
| 3 | Off | 59.00 | 24.99 | 3 | 66.7 ms |
| 4 | On | 59.04 | 23.09 | 2 | 99.9 ms |

The budget postponed some captures, but showed no consistent frame-rate gain here. Both enabled runs had a longer worst frame. In all four runs, renderer stalls near 5.7 and 10.3 seconds coincided with eight and nine synchronous pipeline creations respectively. The cockpit skylight target occupied 49.7–59.7 ms of CPU time on these frames. No terrain upload was logged on them. In run 1 the largest renderer gap included 100.5 ms in the opaque aircraft and instrument colour pass. That peak did not repeat consistently. Profiling the skylight pipeline variants at the two repeatable poses is a useful next check. These timings cannot distinguish compilation, driver waits and other pauses within a pass.

## Cockpit skylight optimization

A follow-up test measured new synchronous WebGPU pipelines inside the cockpit skylight target itself. The original 1,471-pose replay created 54 of them. All 54 vertex shaders contained the wing deformation. The largest two groups occurred at pose indices 336 and 612, when eight and nine new variants entered the light volume. The setup and compilation work around the draws mattered more than the duration of the device calls alone.

The [wing depth material](../src/rendering/babylon/as33-wing-shadow.js) shares one standalone Babylon shadow wrapper across opaque wing and airbrake parts. The wrapper binds each attachment's current model and inverse matrices and tip deflections at draw time. It uses the same position deformation as the colour shader. Each winding keeps its own culling state. The skylight still runs every active cockpit frame at 2048 × 2048 with the existing high-quality PCF filter and reverse-depth bias. The aircraft sun uses the same optimized shader with its own projection, bias and original caster selection. Using it only for the skylight moved shader compilation into the sun pass later in the turn. Pilot, alpha cutouts, instruments and regular colour draws retain their existing paths.

The skylight also checks the oriented rest box after the normal broad sphere test. It extends support along the transformed model up vector by the maximum possible current deflection toward each plane and leaves a 2 cm margin. The calculation assumes the wing bend stays between the undeformed root and the left or right tip displacement. Skinned, instanced, morphed and edited positions bypass the extra box test. Append `&skylightdepth=0` to disable both changes for comparison.

### Reproducing the comparison

Use the same production settings and one Chrome flight at a time. Save a copy of the build before the optimization under `tmp/skylight-comparison/baseline`, including the optional `sampleSky` timing hook. Copy the recorded `turn.json` from the terrain comparison into `tmp/skylight-comparison/`. A new turn can also be captured with `--record-turn` on the reference flight. Keep its pose file fixed across all replays.

```sh
node --test tests/babylon-lighting.test.mjs tests/babylon-frame-budget.test.mjs tests/babylon-temporal.test.mjs tests/wing-flex.test.mjs
npm run build
npm run test:flight-webgpu
node scripts/babylon-bjorli-compare.mjs before tmp/skylight-comparison/baseline 150 '' --normal --skylight
node scripts/babylon-bjorli-compare.mjs after dist 150 '' --normal --skylight
for build in before after
do
  node scripts/babylon-bjorli-replay.mjs "$build" '' replay --skylight --inspect
  node scripts/babylon-bjorli-replay.mjs "$build" '' replay-repeat --skylight --depth
done
node scripts/babylon-bjorli-skylight-report.mjs
```

The report opens at `/tmp/skylight-comparison/comparison.html` on Vite. The timeline aligns by recorded pose, because slower frames change wall-clock time. The normal moving flights run with the in-game profiler off. Screen captures and shadow map checks take place outside the timed replay. At six fixed poses, `--depth` samples the entire depth attachment for each aircraft light as 32-bit floats and hashes the resulting bytes with SHA-256. The caster count is the size of the submitted render list, which can differ from hardware draw calls.

### AS 33 Me at Bjorli, 16 December 2026

Chrome WebGPU used a 1100 × 680 viewport at 2× device scale. Both production builds kept the cockpit at 2200 × 1360 and the scenery input at 1467 × 907 throughout the two live flights. Each 150-second measurement began six seconds after entering the cockpit.

| Live flight | Before | After |
|---|---:|---:|
| Cold start to Free Flight | 16.08 s | 15.99 s |
| Cold start to all seven terrain layers | 22.12 s | 21.68 s |
| Reload to Free Flight | 8.71 s | 6.13 s |
| Reload to all seven terrain layers | 20.50 s | 17.17 s |
| Average FPS | 59.06 | 59.98 |
| 1% low FPS | 23.11 | 57.63 |
| Longest frame | 250 ms | 50 ms |
| Frames over 50 ms | 10 | 0 |
| Synchronous render pipelines created during flight | 176 | 36 |

There was one live flight per build. The end altitudes differed by 15 m and the scene workload varied. Most of the faster reload occurred during scenery and imagery loading, before the shader preparation step. Use the matched replays to isolate the change in skylight work.

| Recorded turn, 1,471 poses per run | Before 1 | After 1 | Before 2 | After 2 |
|---|---:|---:|---:|---:|
| Mean skylight CPU time | 0.95 ms | 0.26 ms | 1.01 ms | 0.26 ms |
| Peak skylight CPU time | 59.1 ms | 0.7 ms | 60.2 ms | 0.8 ms |
| Skylight passes over 16.67 ms | 5 | 0 | 5 | 0 |
| New synchronous pipelines in the skylight pass | 54 | 0 | 54 | 0 |
| Average FPS | 58.92 | 59.72 | 58.72 | 59.80 |
| 1% low FPS | 23.08 | 40.78 | 24.31 | 44.82 |
| Longest frame | 83.3 ms | 50.0 ms | 66.6 ms | 33.4 ms |

Across the timed replays, mean skylight CPU time fell by 73%. The figures include synchronous browser waits. No GPU execution time was inferred. The first revised replay briefly reported limited scenery at startup. Both runs loaded all seven layers and waited for streaming to settle before starting the recorded motion.

At zero-based poses 0, 336, 352, 612, 644 and 1100, all six skylight and all six aircraft sun depth maps were byte-identical across builds. The skylight lists held 642 entries in total, down from 896 (28.3% fewer). The aircraft sun lists were unchanged. This checks depth at the sampled poses only. It does not guarantee identical final pixels under changing weather, reflections or terrain streaming.

Nine paired views showed consistent shading on the dial rims, dashboard, canopy rails and cockpit sides through the bank. The forward view showed a less resolved cloud layer in the original capture. The approaching ground also varied during tile streaming. Neither is evidence of a change to the sky or landscape shaders.

## Returning to Bjorli with the AS 33 Me

The preflight group originally stopped at the authored clubhouse and parked aircraft. The runway and its markings sit under a sibling group. Their depth offsets differ, and the asynchronous preparation API does not model either offset. When the runway entered the recorded turn near pose 723, the first two draws took about 11 and 7.6 ms in an instrumented replay. The WebGPU pipeline calls themselves returned quickly. These are CPU spans for the whole draws.

Include the runway group in departure preparation and allow a second clipped submission after asynchronous preparation or the existing two-second timeout. Both passes happen during loading. The second pass exercises the actual draw states. The comparison switch `prewarm=0` retains the original single submission of the club and parked aircraft.

The second delay appeared as hundreds of airfield meshes entered the view together around pose 734. Queue writes blocked a few frames later, including writes for unrelated forest pages. The delay moved between stages across runs. Isolating the parked aircraft removed the repeatable long wait. Keeping the largest colour textures active also helped, though a WebGPU trace cannot prove the driver's internal memory policy. In the final version the renderer checks one large colour map per frame in rotation. It can submit a mesh for hardware clipping only when it approaches the edge of the view, with a gap greater than 20 m and less than or equal to 45% of its distance from the eye. This leaves maps behind the pilot idle during departure. This costs at most one extra draw in that frame and uses the original textures and materials.

In the cockpit, the renderer tests distant rigid airfield meshes against the actual single-sample landscape grid, including the current temporal jitter. A mesh can be skipped only if a conservative projection of its entire box fits between sample centres on at least one axis. A rounding margin protects pixel edges. Close, dynamic and unsupported geometry follows the regular visibility path. This test does not change shadow or mirror lists. A separate conservative cabin reflection box test retains the 2 cm seam margin on the original six cube faces. The capture frequency, native dashboard resolution, pilot, weather, shadow maps and aircraft assets are unchanged.

Forest pages store their 13 shader parameters directly in Babylon's 16-float instance layout. This avoids a conversion loop and a second full CPU buffer when an incoming page is submitted. CPU pages grow by three floats per instance before upload. The GPU layout, all placements and the partial update ranges remain the same. This change also applies to other users of the Babylon forest renderer.

For verification, run `node --test tests/babylon-*.test.mjs tests/vegetation-*.test.mjs tests/bjorli-airfield.test.mjs tests/as33me-pilot.test.mjs` and `npm run build`. Use the recorded 1,471-pose replay above with `--depth --inspect`. Check the runway entries around pose 723 and the parked aircraft around poses 734–760. Compare frame gaps in addition to the whole-run average. For live timing, use the 150-second free flight with the overlay and pass profiler off, in Chrome WebGPU at 1100 × 680 CSS pixels with device scale 2. Compare the final 25 seconds separately. Replays use the same poses but can differ in tile readiness, scheduling and temperature.

### Checks on 16 December 2026

The initial profile of the current production build measured 59.60 FPS overall, 55.0 FPS across poses 670–779 and a 50.1 ms peak. After runway preparation, no synchronous runway pipelines appeared at pose 723. In a separate instrumented comparison, the parked-airfield mesh count averaged about 89 instead of 338 across poses 735–755. Draw count alone did not predict latency. With an earlier trial of texture rotation every fourth frame, the 1,471-pose test peaked at 33.4 ms. With the additional cabin box filter the recorded run averaged 57.73 FPS and peaked at 50 ms. These are individual profiles, with timing variability across repeats. The airfield-only offscreen preview experiment did not remove the stall and was discarded.

All twelve 2048 × 2048 sun and skylight depth readbacks at six poses matched the prior build by SHA-256. This checks shadow maps at those poses only. The build, 236 automated checks and all 223 frozen model checksums passed. The packaged aircraft, pilot and visibility data also matched their source hashes.

In three 150-second live trials before limiting texture preparation to the edge of the view, the flight averages were 41.44, 55.20 and 21.89 FPS. The second started at 60 FPS and slowed before the airfield came into view. The third was already slow at departure. A follow-up 45-second test of the earlier, unmodified production build then averaged 20.99 FPS. macOS reported a fair thermal state throughout the last two tests. That is insufficient to identify the cause. In these slow runs, the existing adaptive scenery controller reduced landscape and cloud resolution. The dashboard remained at 2200 × 1360.

In the final build a 32-frame held check in each of Pilot, chase and Pilot again showed uninterrupted cloud reprojection. In the two cockpit samples, the mean absolute frame-to-frame changes on an 8-bit RGB scale were 0.043 in the sky, 0.13 over the instruments and at most 0.020 on the LX9070. These were downsampled regions. They give a check for obvious flashing and cannot exclude a sporadic issue during longer flight.

The final build used preparation near the frustum edge only. After two minutes without GPU testing, the 150-second live run averaged 57.29 FPS. It averaged 59.75 in the first minute and 59.20 over the last 25 seconds. During seconds 134–144, the heading moved from 228° through north to 140°. The frame rate was 60.00 FPS with a longest interval of 16.8 ms. Five 33 ms intervals followed between seconds 144 and 147. This single turn does not establish a minimum over other flights.

The full flight had 38 intervals over 50 ms, including a 499.9 ms gap near second 79. A macOS thermal sample reached critical during the mid-flight slowdown and returned to fair at the next reading. The 15-second samples show coincidence and cannot attribute every stall. The 2200 × 1360 cockpit and 1467 × 907 landscape stayed constant with the pilot visible. The existing adaptive cloud controller used sizes from 524 × 324 to 825 × 510, including 798 × 493 during the turn. No quality threshold was changed. A sustained 58 FPS throughout the flight with all layers at their highest resolution remains unverified.

## Cinematic Free Flight, 17 December 2026

The following changes target the AS 33 Me cockpit at Bjorli.

- The colour batcher admits pairs with the same material, vertex layout and transform. It still checks changed attributes, winding, visibility and pose. The render lists reuse Babylon's observed arrays. A complete single-material submesh keeps its existing draw range.
- In Cinematic at Bjorli, the first outdoor capture still seeds all six directions. Subsequent captures use two 256-pixel cubes. The staging cube draws two faces per frame at a fixed probe position and wind offset. Skipped faces retain their colour. The motor mirror switches to a completed cube and the GGX chain retains its 256 samples and full mip sequence. The new cube takes two extra frames to complete. Terrain streaming and changes to daylight can still occur during that interval. The two interior probes remain single-frame captures with an additional face test against the eight transformed bounding-box corners.
- The weather test uses the normalized guide and maximum regional multiplier to bound coverage before sampling the thermal field or evaluating the regional noise. An empty sample returns the same marker used by the existing stepper. March budgets, jitter, temporal reconstruction and sun taps are unchanged.
- The terrain block bounds scan the same position attributes directly. The Cinematic forest vertex shader tests a conservative box around a stem before shaping the crown. The test excludes ground vegetation and projected shadows. The CPU retains the turn reserve, rank, overlaps and density.
- A shadow tap with four lit texels can return full visibility directly. Only the first two taps measure blocker distance. Mixed samples retain the receiver-plane comparisons and bilinear interpolation, including the second ring for penumbras.
- The renderer samples Babylon's accumulated render-pass timestamps every 45 frames on supported adapters during a streamed Cinematic Bjorli cockpit flight. It reads the result eight frames later. The value in `JSON.parse(document.querySelector('#game').dataset.frameBudget).gpuMs` is a pressure signal only. It can exclude the final presentation pass and any dedicated profiler counters. Samples expire after 120 frames. The CPU deadline, first capture, near terrain priority and three-frame limit still apply. Use `gputiming=0` to suppress the extra timestamps or `passprofile=gpu` to profile individual passes instead.

No flight dynamics, quality presets, resolution thresholds, model assets or baked lighting were changed in this pass.

### Verification

Run `npm run build`, `npm test` and `node --test tests/babylon-as33-performance.test.mjs tests/babylon-cloud-march.test.mjs tests/babylon-frame-budget.test.mjs`. The browser receiver-plane test is at `/tests/as33me-shadow-filter.html` on Vite.

The full suite passed 1,187 tests. Five additional regression cases were then included in the 28 passing targeted tests. Chrome WebGPU reported 100% visibility in both unobstructed panel tests, 9.02% behind the blocker and a far-to-near edge spread ratio of 1.23. A separate readback observed alternating outdoor cubes with the draw and clear masks both cycling through 17, 34 and 12. All six faces had 65,536 nonzero RGB sums after the third swap. This checks coverage, not exact pixel equivalence.

The browser comparison used Chrome WebGPU on an Apple M5 and the production URL `/?location=bjorli&aircraft=as33me&atmosphere=cinematic`. Start Free Flight, enter the Revision 15 cockpit and use high trees with the lift guide off. In both test tabs the benchmark bypassed automatic scale changes from startup. Verify the 2200 × 1360 cockpit, 1730 × 1069 landscape and 1518 × 938 cloud target throughout. Measure from navigation to launch readiness and to seven terrain zoom levels. After all levels and 90 warm-up frames, record 45 seconds of animation callback intervals without pilot inputs. The 1% low is 1000 divided by the mean of the slowest 1% of intervals in milliseconds.

The recorded 480-pose bank measured 30.22 FPS before and 30.29 after. The 1% low rose from 9.67 to 11.54 FPS. Intervals above 50 ms fell from 39 to 32. Both p95 values were 66.6 ms. The original build's replay overlapped part of a production build during startup. The timed replay started after that build finished.

Two sustained pairs used the order baseline, updated, updated, baseline. The first baseline startup overlapped the end of the automated tests. The separate initial runs were excluded from this comparison. The first baseline after a break reached 57.11 FPS, while the first updated run ran alongside the CPU-intensive aircraft checks. This variation makes a cold-versus-sustained comparison unreliable.

| Build | Ready (s) | Seven levels (s) | FPS | 1% low | p95 (ms) | Intervals >50 ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Baseline 2 | 13.19 | 21.68 | 24.79 | 10.43 | 66.7 | 151 |
| Updated 2 | 11.33 | 18.96 | 26.36 | 11.25 | 66.6 | 126 |
| Updated 3 | 12.97 | 20.87 | 26.65 | 13.67 | 50.1 | 103 |
| Baseline 3 | 11.86 | 19.13 | 25.23 | 10.75 | 66.7 | 158 |

Pooling the two timed windows per build gives 25.01 to 26.50 FPS and 309 to 229 intervals over 50 ms. Loading differences changed direction between pairs. Both builds still missed 16.7 ms frequently. The GPU sampler reported 30 samples per updated run by the final budget snapshots. CPU pressure already triggered most deferrals. The longer capture sequence also increased counted overlaps with other work, from 3–4 to 16 per run. This includes the smaller face pairs. The comparison cannot isolate individual optimizations.

The nine matching views covered midday, low sun, overcast, dashboard, hands, grip, oblique and upward canopy views and the bank. Mean absolute channel differences ranged from 0.09 to 1.69 on an 8-bit scale. The two builds used the same resolution and high tree setting. No tile fallback or pipeline failure was reported. Weather motion and temporal history remain live. These checks do not prove identical pixels or exclude brief artifacts in untested manoeuvres.

## Reflection scheduling follow-up on 17 December 2026

The previous scheduler could postpone an outdoor capture request while the renderer advanced an unfinished cube or filter anyway. It also allowed both probes through on equal deadlines. Each warm stage now requires its own grant. A postponed stage keeps its face mask, staging texture and filter position. The renderer tells the scheduler when the motor mirror will draw.

In the game canvas dataset, `frameBudget.cabin` counts cabin updates, `outdoor` counts outdoor starts and `continuations` counts later face pairs and filter stages. `overlap` counts submissions with both probes or a probe alongside a terrain reservation or changed scenery shadow. `seedOverlap` identifies initialization in that count. `mirrorOverlap` separately counts mirror and probe submissions. Categories can intersect. `maxProbeWait` is the longest completed wait in frames since startup. The dataset updates every 60 frames.

The final cockpit composite now considers just meshes on its display layer. The explicit scenery, depth, shadow, mirror and probe lists stay separate. The glass shader evaluates the same cloud atlas taps at the vertices and passes the result without interpolation. The projection depends only on the aircraft origin and lighting uniforms. Opaque surfaces retain their existing path. Cube captures reuse terrain block selection and face ranges across chunks while the grid, clip hole and transforms remain valid. A different secondary camera invalidates the shared selection.

### Browser verification

Use the same Chrome WebGPU production flight and fixed resolutions described above. Compare separate builds in fresh Chrome sessions. For the timings below, wait for all seven terrain levels and 90 additional frames. Record animation callbacks while flying without pilot input. Check the actual cabin capture flag, outdoor refresh flag, remaining GGX targets, mirror bind, terrain reservations and changed scenery shadows each render. A reservation can be superseded before an image upload. The overlap counts exclude warm-up. The normal adaptive controller remains enabled outside the test harness.

In the first minute there were 122 distinct overlapping submissions before and zero after. The baseline had two simultaneous probe updates, 110 mirror conflicts and 12 terrain or shadow conflicts. The revised build ran 145 cabin updates, 180 outdoor face pairs and 120 remaining filter stages, compared with 142, 177 and 118 before. The longest observed wait after startup was at most three frames in this run. The revised build delivered 1,800 animation intervals in the first 30 seconds and slowed during the second half.

The outdoor readback after three swaps showed matching clear and draw masks of 17, 34 and 12 in order on alternating cubes. Each of the six 256 × 256 faces contained 65,536 pixels with a positive RGB sum. The readback checks coverage. It cannot rule out temporal artifacts during rapid head movement.

| Free Flight | Ready (s) | Seven levels (s) | FPS | 1% low (FPS) | p95 (ms) | p99 (ms) | Intervals >50 ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Baseline 1, 60 s | 9.20 | 13.47 | 59.19 | 29.58 | 16.8 | 33.3 | 0 |
| Updated 1, 60 s | 8.99 | 13.25 | 56.10 | 26.46 | 33.3 | 33.4 | 1 |
| Baseline 2, 45 s | 10.70 | 17.75 | 27.54 | 11.82 | 66.6 | 66.8 | 103 |
| Updated 2, 45 s | 11.90 | 19.20 | 30.72 | 13.77 | 50.0 | 66.6 | 48 |
| Updated 3, 45 s | 10.91 | 17.88 | 30.38 | 15.00 | 50.0 | 50.1 | 41 |
| Baseline 3, 45 s | 10.99 | 18.09 | 30.08 | 13.33 | 50.0 | 66.6 | 40 |

The first pair was separated by development and build work. The four sustained flights then ran sequentially in the order shown, with one browser at a time and no concurrent builds or test suites. Chrome used WebGPU on the same Apple M5. Device load, browser timing and tile latency were uncontrolled. The variation between runs exceeds the change in mean FPS, particularly in the first pair. Loading improved slightly in the first pair and took longer on average in the sustained pairs.

Pooling just the sustained flights gives 28.81 to 30.55 FPS. The 1% low rose from 12.48 to 14.24 FPS. Intervals over 50 ms fell from 143 to 89. The median wall time inside Babylon’s scene render on cabin frames fell from 33.4 to 29.4 ms, on outdoor face frames from 20.4 to 16.0 ms and on frames without any of the recorded jobs from 14.7 to 14.0 ms. This timing includes CPU submission and any driver waits. It cannot isolate GPU execution time. Cabin rendering alone frequently exceeded the entire 16.7 ms target.

Across all 150 seconds per build, average FPS changed from 40.96 to 40.77 and the 1% low from 13.83 to 16.89 FPS. Distinct overlapping submissions fell from 438 to 5. Simultaneous cabin and outdoor jobs fell from 17 to zero, collisions with terrain reservations or changed shadows from 59 to zero, and mirror conflicts from 399 to 5. Those five outdoor jobs reached their deadline during a mirror refresh. Four were filter stages and one was a face pair. The longest completed wait was six frames. No fallback tiles or failed pipelines were reported at the end of any timed flight.

The first 480-pose turn went from 55.71 to 37.02 FPS. Replaying the same turn back-to-back in reverse order under sustained load gave 37.90 FPS before and 37.95 after, both with p95 of 50 ms. Nine paired views had mean absolute RGB differences from 0.18 to 1.75 per channel on a 0–255 scale. The largest difference was in the turn. Weather and temporal histories remained live. The test found no obvious loss of canopy, panel or scene detail at the same resolutions. It does not establish identical images.

The production build passed with `npm run build`. The following command passed 158 checks.

```sh
node --test tests/babylon-*.test.mjs tests/terrain-visibility.test.mjs tests/terrain-morph.test.mjs tests/water-gpu-timer.test.mjs
```

In Chrome WebGPU, `/tests/as33me-shadow-filter.html` passed with 100% visibility in both unobstructed cases, 9.02% behind the blocker and a far-to-near edge spread ratio of 1.23.

## Cockpit reflection cost at Bjorli, 17 December 2026

The eye and forward probes still capture six faces synchronously at 512 and 256 pixels per face respectively. Both retain their original cadence, radial depth in alpha, hardware mip chains, full lighting and shadow receivers. The following work reduces CPU submission and the number of redundant draws.

- Select cube faces for each fitting before batching. A packed draw uses the union of its currently active parts' face masks. This avoids drawing the empty space between disconnected fittings. The oriented corner test uses a 1 mm guard in aircraft-relative coordinates. Terrain retains its original margin.
- The forward probe has one consumer, `panelReturn` in `as33-shaders.js`. Its ray intersects a sloped ellipse covering the instrument board. Cull geometry outside a conservative cone in the model frame. Keep the entire ellipse, both mip levels sampled at LOD 0.38 and the full 49 mm depth adjustment. The bounds assume the glider's rigid, metre-scale transform. Revisit the cone and its tests if the shader, capture point or scale changes. The eye probe retains all directions.
- Babylon normally performs complete material and shadow readiness walks for one-shot targets. Keep complete checks during explicit readiness queries. While drawing cabin probes and the motor mirror, use the mesh readiness check and let the draw and shadow passes validate their own materials. Preserve one-shot behavior and synchronous pipeline waits.
- Rigid parts under different parents can arrive at the same pose with tiny differences in the last bits. Browser diagnostics observed differences from approximately 2e-16 to 1e-13. An intermediate build sometimes submitted around 800 draws on ordinary frames instead of 590. Round the initial bin key to 1e-9 and recheck every matrix element within 1e-10 before each draw. The selected transform itself stays unrounded. Changed geometry, material and animated parts still leave their batch.

An alternating trial of WebGPU bundles for the two cockpit probes gave mixed timings, including a slower median forward capture. The default bundle settings remain unchanged.

### Verification method

Use Chrome WebGPU on the same production Bjorli Free Flight URL and aircraft as above. Keep the cockpit at 2200 × 1360, scenery at 1730 × 1069, clouds at 1518 × 938, trees high and lift guide off. Hold the resolution controller fixed only in the test tab, wait for all seven zoom levels and 90 warm-up frames, then measure without pilot inputs. Record the probe target and draw count for each render. During sustained flights measure the CPU interval between the probe's before-bind and after-unbind events separately from the entire scene render. Neither measure isolates GPU execution time. The sustained flights ran in baseline, revised, revised, baseline order for 45 seconds each, one production build and browser session at a time.

### Sustained results

| Metric | Baseline | Revised |
| --- | ---: | ---: |
| Mean launch readiness | 9.60 s | 9.88 s |
| Mean time to seven terrain levels | 16.24 s | 16.26 s |
| Two flights, FPS | 35.46 and 37.68 | 39.21 and 38.70 |
| Pooled FPS | 36.57 | 38.95 |
| 1% low | 18.48 FPS | 18.94 FPS |
| Frame interval p95 | 33.4 ms | 33.4 ms |
| Intervals above 50 ms | 26 | 20 |
| Median eye capture alone | 13.9 ms | 11.1 ms |
| Median forward capture alone | 13.3 ms | 8.9 ms |
| Median of both capture types | 13.5 ms | 9.8 ms |
| Capture time p95 | 19.8 ms | 13.5 ms |
| Median scene render on capture frames | 25.7 ms | 21.3 ms |
| Scene render p95 on capture frames | 34.2 ms | 26.2 ms |
| Median draws on eye frames | 969 | 903 |
| Median draws on forward frames | 968 | 837 |

The baseline had 213 cockpit updates and the revised build had 215. Neither build recorded a cabin collision with the mirror, a terrain reservation, a changed scenery shadow or another probe. One outdoor filtering stage in the revised build reached its deadline on a mirror frame. The baseline batching spike appeared in the first sustained flight but not the second. Both revised runs had a median of 574 draws without the tracked auxiliary jobs and a maximum of 607. The reduction in capture cost was consistent across both pairs. The full scene on capture frames still exceeded the 16.7 ms budget, and the launch and terrain timings show no loading improvement. With two pairs these are observations on this device, not estimates of performance across hardware.

### Additional checks and limitations

The separate one-minute baseline after a break delivered 59.97 FPS and a 56.44 FPS 1% low. The one-minute revised flight directly after the sustained sequence delivered 35.73 FPS and an 18.31 FPS 1% low. These checks had very different starting conditions. Even ordinary frames without any tracked job took 5.7 and 12.5 ms inside the renderer respectively. The 480-pose turns immediately following these runs measured 58.54 and 46.16 FPS with zero and two intervals above 50 ms respectively. Compare the alternating pairs for a better indication of sustained performance.

The nine matched cockpit images covered midday, low sun, overcast, the dashboard, hands, grip, oblique and upward views and the turn. Mean absolute RGB differences ranged from 0.05 to 1.79 per channel on the 0–255 scale. No obvious loss of panel, canopy or mirror detail was visible. Moving weather and temporal histories preclude exact pixel comparisons. Reading back both probes in the midday inspection showed radiance and matching nonzero depth coverage on five faces each. The upward face was transparent, consistent with the open sky through the canopy. The WebGPU shadow filter check passed with 100% visibility in both unobstructed cases, 9.02% behind the blocker and a 1.23 edge spread ratio.

The production build and 163 tests passed. Run the following from the Babylon repository and use `/tests/as33me-shadow-filter.html` in a WebGPU browser.

```sh
npm run build
node --test tests/babylon-*.test.mjs tests/terrain-visibility.test.mjs tests/terrain-morph.test.mjs tests/water-gpu-timer.test.mjs
```

After a two-minute break between flight sessions, the final build repeated the one-minute run at 58.32 FPS. Launch readiness took 8.65 s and seven terrain levels took 12.80 s, compared with 8.94 s and 13.02 s for the initial baseline. The 1% low was still lower at 29.11 versus 56.44 FPS. The repeat had one interval above 50 ms and no reflection scheduling collisions. The original baseline had a longer idle period. These single runs do not establish a cold-start speedup or sustained 60 FPS.

## Full scene rendering on reflection frames, 17 December 2026

The first 60-second Bjorli baseline recorded 146 cockpit updates. On these frames the median scene render took 9.6 ms. The cockpit probe took 4.3 ms, the opaque cockpit and instruments took 3.0 ms, and the aircraft sun and skylight shadow targets took 0.7 and 0.2 ms respectively. Target measurements are nested CPU wall times. They include driver waits and exclude work outside the scene render. They cannot measure GPU execution time in isolation. Individual medians do not necessarily add up.

On cockpit capture frames the WebGPU renderer submits the completed shadow and cloud work before encoding the six cabin views. The existing submission before opaque cockpit color is still in place. This lets the GPU start work as the CPU prepares the reflection draws. Neither submission waits for the GPU. The camera, lighting, capture interval and temporal histories are unchanged.

The instrument probe also checks the tilted panel ellipse against the four side planes of each cube face in its capture pose. For each plane it computes the maximum projection of the ellipse and allows 70 mm for the depth refinement and mip footprint. This assumes a rigid, metre-scale aircraft, a 256-pixel face and the current panelReturn shader. Empty faces still clear during the same capture. Only the geometry submissions outside the possible sample directions are removed. The eye probe keeps all directions. The regression test sweeps 24 orientations and 48 points on the rim per pose, including seam crossings.

Two experiments were removed. A fast path for PBR material checks skipped almost all revalidation calls but gave no reliable frame-time benefit. Moving opaque finish cloud transmission to vertices hit the fragment input limit in one variant and the version that fit the limit gave no sustained FPS gain. Both production builds use the original material and shader paths.

### How to verify

Run the production build, the rendering checks below, and `/tests/as33me-shadow-filter.html` on a local WebGPU Vite preview. For the comparison use the same Chrome WebGPU flight, seven terrain levels, 90-frame warm-up and fixed render sizes as above. Select Bjorli, AS 33 Me Revision 15, Cinematic, cockpit, high trees and no lift guide. The benchmark disables resolution adaptation only in its test tabs. Use the ordinary unprofiled flight path. Wrap `scene.render` and the before-bind and after-unbind observers of the cockpit probes, opaque cockpit color and shadow targets. Record the animation frame intervals separately. Classify the reflection frames by actual cockpit target. Include the full cost of the other passes on those frames.

```sh
npm run build
node --test tests/babylon-*.test.mjs tests/terrain-visibility.test.mjs tests/terrain-morph.test.mjs tests/water-gpu-timer.test.mjs
```

### Alternating flight measurements

Chrome WebGPU on Apple M5, production builds, fixed 2200 × 1360 cockpit, 1730 × 1069 scenery and 1518 × 938 clouds. Each flight used a fresh browser. In chronological order the four 30-second samples ran at 59.77 FPS before, 48.44 after, 32.82 after and 29.48 before. This strong order effect also appeared in the median scene time on frames with no tracked auxiliary job, which rose from 5.8 to 9.1 to 13.4 to 13.8 ms. Clocks and thermals were not measured.

| Two 30-second flights per build | Before | After |
| --- | ---: | ---: |
| Mean time to launch readiness | 9.55 s | 9.02 s |
| Mean time to seven terrain levels | 14.96 s | 14.59 s |
| Pooled FPS | 44.63 | 40.63 |
| 1% low, reciprocal of mean slowest 1% interval | 16.85 FPS | 17.42 FPS |
| Intervals above 50 ms | 34 | 32 |
| Cockpit captures | 140 | 141 |
| Median scene render on capture frames | 14.5 ms | 20.1 ms |
| Scene render p95 on capture frames | 31.8 ms | 31.2 ms |
| Median draws on panel capture frames | 838 | 798 |
| Median draws on eye capture frames | 904 | 905 |

No cockpit capture overlapped a mirror, outdoor job, changed scenery shadow or reserved upload. One outdoor update coincided with an upload in the revised build. No terrain fallbacks or failed pipelines were recorded. Loading and frame rates depend heavily on the order here. This sequence shows a pooled FPS regression and does not establish a startup improvement.

A separate 60-second diagnostic alternated four combinations of face filtering and early submission in one moving flight. Each setting lasted one eye and one panel capture. The sequence ran forwards and backwards. After excluding the initial capture, the original and combined modes each had 18 eye and 18 panel samples. This test kept the revised batch selection code and toggled the face mask between all six faces and the geometric selection.

| Within-flight medians | Both disabled | Both enabled |
| --- | ---: | ---: |
| Panel update, entire scene | 23.4 ms | 23.0 ms |
| Panel probe alone | 9.9 ms | 8.9 ms |
| Panel update, scene draws | 834 | 795 |
| Eye update, entire scene | 27.2 ms | 25.9 ms |
| Eye probe alone | 12.8 ms | 12.5 ms |
| Both update types, entire scene | 24.5 ms | 24.6 ms |
| Both update types, probes alone | 11.6 ms | 11.0 ms |

Pooling both face settings, early submission changed the median and p95 scene times from 24.5 and 32.1 ms to 24.2 and 31.1 ms. Mean time was essentially flat at 24.33 and 24.43 ms. The repeatable gain is fewer panel submissions. These small timing differences do not demonstrate sustained 60 FPS. Even outside the probe, the median scene cost in the combined mode was 13.4 ms, leaving roughly 3.3 ms for capture, simulation and the rest of the frame.

### One-minute free flights after breaks

Both flights measured 146 cockpit captures. The updated session followed a much longer break and interrupted network loads. Excluded attempts include a terrain timeout and a flight with 160 fallback tiles. The measured flights had all seven terrain levels, zero fallback tiles, no failed pipelines and no tracked capture collisions.

| Metric | Before | After |
| --- | ---: | ---: |
| Ready | 8.66 s | 11.47 s |
| Seven terrain levels | 12.70 s | 17.10 s |
| FPS | 59.44 | 59.99 |
| 1% low | 30.81 FPS | 57.94 FPS |
| Median scene render on cockpit capture frames | 9.6 ms | 8.4 ms |
| Scene render p95 on those frames | 14.0 ms | 10.0 ms |
| Captures with scene render within 16.67 ms | 142 / 146 | 146 / 146 |
| Median probe alone | 4.3 ms | 3.8 ms |
| Median opaque cockpit color on capture frames | 3.0 ms | 2.6 ms |
| Median scene render without tracked jobs | 5.5 ms | 4.9 ms |
| Median draws on panel update frames | 839 | 799 |

Ordinary frames were faster too. The different machine and network conditions prevent attributing the full difference to the renderer.

### Graphics checks

The 480-pose bank replay measured 59.38 FPS before and 59.51 FPS after. Both had a 16.7 ms p95 interval, no intervals above 50 ms and no fallback tiles. Midday probe readback showed the same nonzero radiance and depth coverage counts on every eye face. The forward probe had identical counts on faces 0, 2, 3 and 5. Faces 1 and 4 now clear to transparent because no panel sample can reach them at this orientation. The outdoor probe still updated all six faces in three pairs before publication. Coverage counts alone cannot establish pixel equality.

Nine matched views covered midday, low sun, overcast, instruments, hands, grip, oblique and upper canopy, and the bank. Mean absolute RGB differences ranged from 0.22 to 1.45 per channel on a 0–255 scale. No obvious loss of cockpit or canopy detail was visible. Cloud motion and temporal sampling can change between captures. The browser shadow-filter check passed, including 9.02% transmission behind the blocker. The production build and all 164 rendering checks passed.

### Final back-to-back repeat

To limit the effect of the long break, the later session ran another 30 seconds per build after the visual checks. Each measured 71 cockpit captures and no scheduling conflicts, pipeline failures or terrain fallbacks. Before and after respectively, readiness took 9.55 and 10.03 seconds, seven terrain levels took 13.87 and 14.34 seconds, and frame rates were 59.70 and 59.87 FPS. The 1% low was 39.88 and 48.83 FPS. Scene render median and p95 during cockpit captures went from 10.1 and 13.4 ms to 9.9 and 12.9 ms. Panel frame draws fell from 840 to 800 while eye frames stayed at 906 draws. The repeat confirms the draw reduction and shows a small timing improvement in this session. The earlier alternating results still rule out a general claim of stable 60 FPS.

## Bjorli startup and sustained rendering, 17 December 2026

The first production trace reached native z15 imagery at 4.14 seconds and z16 at 4.82 seconds. The far z12 ring joined at 8.35 seconds. The flight controls became available at 9.32 seconds and all seven native imagery levels were present at 13.52 seconds. Loading was still waiting on the far terrain before it began the final airfield and cockpit shader preparation.

### Changes

- Bjorli with the bitmap worker allows up to 20 simultaneous tile jobs while the permanent base and departure mosaics load. The elevation and photography queues can each feed up to 12 jobs per ring under that shared limit. Previously there were five and eight respectively, with a shared cap of 12. Pending requests still coalesce. Completion or failure restores the shared cap of 12 and the existing prediction and residency limits. The explicit worker-off configuration retains its original limits.
- When a refinement lane finishes a missing or provisional ring, request the next due layer on the following frame. Retain the normal per-ring refresh timers and tile fallback policy. Flight readiness still waits for the original launch rings, base terrain, aircraft, physics and shader preparation.
- Cloud color already contains the integrated shaft illumination from the volume march. The history pass was also filtering a separate shaft distance which never affected the composite. Remove those extra samples and carry just opacity-weighted depth in a single R16F channel. At 1518 × 938, two range histories save 16.3 MiB before driver padding. Both retain their half-float precision, bilinear filtering and full dimensions. The march, shadow cascades, color history, reprojection and disocclusion checks are unchanged.

### Verification

Use a production preview with Chrome WebGPU on the Apple M5. Start AS 33 Me Revision 15 Free Flight at Bjorli with the Cinematic atmosphere, switch to the cockpit and use high trees with the lift guide off. Record timestamps from navigation, including the first frame with seven native imagery levels. Warm up for another 90 frames and let the aircraft fly without input. In test pages only, hold cockpit, scenery and cloud sizes at 2200 × 1360, 1730 × 1069 and 1518 × 938. Compare animation frame intervals and wall time in the Babylon scene render separately. The 1% low uses the reciprocal of the mean of the slowest 1% of intervals.

```sh
npm run build
node --test tests/babylon-*.test.mjs tests/terrain-*.test.mjs tests/wing-flex.test.mjs tests/water-gpu-timer.test.mjs
npm run test:flight-webgpu -- --atmosphere=cinematic
```

### Intermediate terrain and cloud changes, consecutive 45-second flights

Each browser started with a fresh profile. The order was revised, baseline, baseline, revised. There were no intervening builds or parallel flights. The first revised flight averaged 59.27 FPS, followed by 51.78 and 51.58 FPS on the baseline, then 49.78 FPS on the revised build. The reduced launch latency repeated in both orders. The frame rate advantage only held in the first pair. The macOS process thermal state read fair throughout the 18 samples taken 15 seconds apart. These readings do not identify a specific cause for the drift.

| Pooled or mean metric | Before | After |
| --- | ---: | ---: |
| Time to launch readiness | 9.77 s | 7.90 s |
| Time to seven native terrain levels | 14.40 s | 12.33 s |
| FPS | 51.68 | 54.53 |
| 1% low | 24.71 FPS | 25.82 FPS |
| Intervals below 17 ms | 84.33% | 90.28% |
| Frame interval p95 | 33.4 ms | 33.3 ms |
| Intervals above 50 ms | 7 | 6 |
| Scene render on cockpit captures, median | 16.0 ms | 13.8 ms |
| Scene render on cockpit captures, p95 | 22.1 ms | 20.5 ms |
| Cockpit captures | 216 | 217 |

All four flights reported zero failed pipelines, fallback tiles and tracked overlaps of reflection jobs with each other, mirror draws, changed scenery shadows or terrain reservations. The slow frames persisted without those conflicts. The render times above include CPU submission and possible driver waits. The end-to-end frame intervals still exceeded the 16.67 ms budget in both builds.

### CPU profile and longer flights

The revised cloud and terrain build reached 56.41 FPS in a longer run, below the original 59.82. On frames without scheduled jobs the median scene render rose from 6.2 ms in the first 15 seconds to 8.9 ms in the last 15 seconds. Chrome CPU sampling showed a second traversal of the entire aircraft hierarchy for wing flex. The final build updates each shared hinge and wing path once in the flex pass. This includes meshes under animated parents even when their own local matrices are fixed. The renderer still visits the whole aircraft. The spring, shader, geometry, controls and simulation time step are unchanged.

| Separate 90-second flights | Original | Terrain and clouds | With wing traversal change |
| --- | ---: | ---: | ---: |
| Launch ready | 9.32 s | 7.83 s | 8.16 s |
| Seven native levels | 13.52 s | 11.79 s | 12.03 s |
| FPS | 59.82 | 56.41 | 57.45 |
| Last 15 seconds | 59.94 FPS | 54.01 FPS | 55.94 FPS |
| 1% low | 46.09 FPS | 28.03 FPS | 29.66 FPS |
| Frame interval p95 | 16.8 ms | 33.3 ms | 16.8 ms |
| Intervals under 17 ms | 99.70% | 93.78% | 95.57% |
| Intervals over 50 ms | 0 | 2 | 0 |
| Median scene render on cockpit captures | 10.3 ms | 13.7 ms | 13.7 ms |

The baseline had a longer idle period before launch. All three runs finished without failed pipelines, fallback tiles or tracked overlaps. The longer run still missed the sustained 60 FPS target. The isolated timing differences cannot establish the size of the CPU saving in flight.

A separate Node check loaded the Revision 15 GLB with image decoding disabled. It compared flex-path matrices with a full traversal after changes to translation, bank, yaw and part rotation. All 98 flexing meshes matched exactly at four poses. Calls to update world matrices inside the model fell from 1,584 to 115 for this pass.

### Consecutive flights on the final build

The 90-second run on the final build was followed by four 45-second flights in the same revised, original, original, revised order. The FPS values in sequence were 36.81, 45.10, 41.28 and 33.92. Each flight had a fresh browser profile and the same render sizes as before.

| Pooled or mean metric | Original | Final |
| --- | ---: | ---: |
| Launch ready | 9.68 s | 8.77 s |
| Seven native levels | 16.06 s | 14.70 s |
| FPS | 43.19 | 35.37 |
| 1% low | 17.99 FPS | 17.12 FPS |
| Frame interval p95 | 33.4 ms | 49.9 ms |
| Intervals over 50 ms | 20 | 42 |
| Median scene render without scheduled jobs | 10.0 ms | 12.7 ms |
| Median scene render on cockpit captures | 18.8 ms | 23.1 ms |
| Cockpit captures | 215 | 214 |

All flights had zero fallback tiles and failed pipelines. Two baseline frames had overlapping scheduled work, with zero such frames on the final build. Even ordinary frames slowed. The twelve macOS thermal samples taken from the first baseline flight onward read fair. Free disk space fell below 600 MiB by the end of this sequence. Neither observation establishes the cause of the regression. The final build regressed in both pairs on average FPS. The loading gain on the second pair was small and the last native level took 0.15 seconds longer.

### Repeat and overall result

After duplicate test assets were removed, a separate 45-second repeat measured 29.76 FPS on the original build and 40.81 FPS on the final build. Launch readiness improved from 13.51 to 11.89 seconds and seven native levels from 23.60 to 19.93 seconds. One mirror and probe overlap occurred per build. Available space fell again to about 510 MiB during the baseline flight. The repeat does not isolate disk pressure.

Across all six 45-second original and final flights, averaging loading times and pooling frame intervals, readiness improved from 10.95 to 9.81 seconds, seven levels from 18.58 to 16.45 seconds and the 1% low from 13.70 to 16.52 FPS. Intervals over 50 ms dropped from 109 to 65. Average FPS fell from 38.71 to 37.18. These tests support a loading improvement. Sustained frame rate remains unresolved.

### GPU timing and replay

Before the wing traversal change, separate runs with `passprofile=gpu` measured the median GPU time for each alternating cloud history target at 0.59 ms before and 0.46 ms after. That saves about 0.13 ms on a frame, since the two targets alternate. The largest remaining passes in the final profiling window were the cloud march (4.29 ms) and opaque cockpit and instruments (3.05 ms). Profiling itself adds work. The FPS comparisons above use runs without that flag.

On the final build, the recorded 480-pose bank averaged 53.34 FPS before and 56.25 FPS after. Intervals over 50 ms fell from three to zero and p95 stayed at 33.3 ms. Probe readback showed matching depth and lit-pixel counts on all six faces of each cockpit probe. These counts measure coverage only.

Nine matched images covered midday, low sun, overcast, instruments, hands, grip, oblique and upper canopy, and the bank. Per-image mean absolute RGB differences ranged from 0.20 to 1.45 per channel out of 255. The comparison showed no obvious loss of detail. Temporal sampling, moving clouds and reflection history can differ. All 224 Node checks and the production build passed. The regular Cinematic WebGPU smoke flight passed, including both R16F history targets on resize and a pixel-exact terrain atlas comparison. The browser shadow test measured 9.02% transmission behind the blocker.

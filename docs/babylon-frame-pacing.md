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
- New reflection histories initialize immediately. Later interior and outdoor captures can wait up to three rendered frames when competing with uploads, active scenery shadows or ongoing reflection filtering. The existing three filtering stages still finish in order.
- With an upload pending, a scenery shadow triggered only by motion can retain its previous projection for one additional frame. The near and far camera displacements must be under 22 m and 96 m respectively, inside the unused coverage margins. Light changes, structural rebuilds and the aircraft's two shadow passes keep their normal priority.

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

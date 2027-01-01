# Exterior frame pacing at Bjorli

[ADR 0005](adr/0005-exterior-submission.md) · [Engineering budget](PERFORMANCE_BUDGET.md) · [F3 baseline](terrain-flow.md) · [GPU research](research/GPU_OPTIMIZATION.md)

## Investigation

On 31 December 2026 the existing terrain experiment had 274 intervals longer than 25 ms during a 63 s live flight. The first and last nominal 21 s windows accounted for 272. Only six were within 500 ms of a scheduled view change. The two cockpit-window misses started within 140 ms of the first change. Window boundaries are based on elapsed time. A Playwright keypress occurs after the threshold, so those boundaries do not identify the first displayed frame of the new view.

A separate 20.34 s Chrome CPU sampling trace (`g1cpu`, 500 µs nominal sample interval) on the previous survey build showed 13.44 s inclusive in renderer work, 6.12 s in main camera opaque mesh rendering including 2.95 s binding materials and 1.85 s drawing. Vegetation update took 1.78 s inclusive. A separate layer inspection found hundreds of candidate aircraft parts. Candidate counts are not draw counts. These measurements include profiler overhead and use an earlier build for source maps. They motivate overlapping completed terrain work with aircraft submission. They cannot measure the GPU's idle time.

## Implementation

- `exteriorQueue=1` or `--exterior-queue` submits completed landscape commands to WebGPU after the landscape target unbinds. No waiting, readback or draw omission. The existing cockpit submission stays in place. The target observer and its counter are released with [the temporal renderer](../../src/rendering/babylon/as33-temporal.js).
- `probeBands=1` or `--probe-bands` uses two 192 × 256 strips in [the warm reflection filter](../../src/rendering/babylon/as33-pmrem.js). A marker tracks the actual mesh submission. The [scheduler](../../src/rendering/babylon/as33-pass.js) retains the previous published atlas until both halves and the remaining levels are ready. Initial capture and missed-strip recovery use the full width. There is one additional scheduling step for a warm refresh. The resulting change in reflection latency can exceed one frame under contention.
- The additional `primeTerrain=1` or `--prime-terrain` trial starts [missing or preview imagery](../../src/scenery/terrain/terrain-departure.js) during the AS 33 Me briefing at Bjorli. The normal departure layers load first. Refinement runs in the existing near and wide lanes during shader preparation. Stop requesting at 2 s or cancellation and leave in-flight jobs subject to the usual publication checks. The timer bounds waiting on asynchronous jobs and cannot interrupt a synchronous task. No change to airframe, survey data, draw range, resolution, number of GGX samples or JSBSim step.

The regular launch keeps all three disabled. For the previous trial keep `terrainFlow=1&gpuFlow=1&terrainDetail=1`. Omit all six options for the normal renderer. The browser script reads the new counters after motion. Counters include preparation and warm-up, so the total cannot be equated to the number of frames in a timed leg.

## Native live flights

Apple M5, 16 GiB, Darwin 25.6.0, AC with lid open, Node 22.23.5, Chrome 159.0.8154.113 headless WebGPU. Production builds with matching local assets and the existing terrain trial enabled. Each flight covered about 2.32 km with JSBSim in 63 s, exterior → cockpit → exterior. Every recorded frame was 1280 × 800 at DPR 1. Sampled cloud history 640 × 400, march 160 × 100 and water mirror 832 × 520. No continuous profiling or recording. Screenshots were taken after the measurements. The controls are the prior frozen F3 build. The two new flights enable early submission and split filtering together. The first control preceded the diagnostic work. The other three flights used distinct browser launches in succession. Absolute temperature, driver build, background activity and monitor scanout were not measured.

| Run | OS thermal | Mean FPS | P95 / P99 / max ms | >25 ms by nominal leg | Worst 10 s FPS | Leg means FPS | Gate |
| --- | --- | ---: | --- | --- | ---: | --- | --- |
| g1livea1 | Fair | 58.07 | 16.8 / 33.4 / 83.4 | 63 / 3 / 45 | 54.9 | 56.58 / 59.76 / 57.86 | Fail |
| g1liveb1 | Nominal → fair | 59.53 | 16.8 / 16.8 / 66.7 | 20 / 1 / 2 | 57.8 | 58.86 / 59.86 / 59.86 | Fail |
| g1liveb2 | Fair | 59.15 | 16.8 / 33.3 / 66.7 | 26 / 1 / 19 | 57.5 | 58.57 / 59.91 / 58.95 | Fail |
| g1livea2 | Fair | 54.18 | 33.3 / 33.4 / 116.7 | 176 / 21 / 148 | 47.9 | 50.77 / 58.91 / 52.86 | Fail |

Both paired differences were positive (+1.46 and +4.97 FPS). Their mean of +3.22 FPS is below the 3.89 FPS drift between controls. The two revised runs differed by 0.38 FPS. This is promising but insufficient for a robust attribution. Early submissions numbered 2,726 and 2,697. Each trial issued 53 left and 53 right draws with no retries. No browser errors were recorded. The first five seconds contained 17 of 23 and 20 of 46 long intervals, motivating the separate departure experiment.

The post-flight images retained the glider, canopy, cockpit instruments, clouds, forest, terrain, road and water. The camera and atmosphere vary slightly between launches. The isolated [GPU check](../../scripts/probe-bands-webgpu.mjs) rendered a stationary, spatially varying source through the actual Babylon convolution target. It compared all 393,216 half-float channel words across the 384 × 256 image and found zero differing words, with 642 distinct red channel values. This checks that the second frame preserves the first strip. It cannot rule out a lag in a changing sky.

## Reproduction

Use the Node 22 setup and [performance protocol](PERFORMANCE_BUDGET.md). For this local run the production preview used a Vite production build with the same public folder cloned copy-on-write. Set a fresh output path and unique labels for each repetition. On this Mac the browser commands used `caffeinate -s`. Run one browser job at a time. An unsuccessful gate returns nonzero after preserving evidence. Check errors and per-run settings before comparing the series. No frame is dropped from the start or camera transitions. Do not use the isolated GPU readback test during timing.

```sh
npm run build -- --outDir tmp/exterior/build
node scripts/m140-validation.mjs tmp/exterior/build liveA1 --native --terrain-flight
node scripts/m140-validation.mjs tmp/exterior/build liveB1 --native --terrain-flight --exterior-queue --probe-bands
node scripts/m140-validation.mjs tmp/exterior/build liveB2 --native --terrain-flight --exterior-queue --probe-bands
node scripts/m140-validation.mjs tmp/exterior/build liveA2 --native --terrain-flight
node scripts/m140-validation.mjs tmp/exterior/build livePrime --native --terrain-flight --exterior-queue --probe-bands --prime-terrain
node scripts/bjorli10-lowpass.mjs tmp/exterior/build runwayPrime runway --takram --sustained --terrain-flight --exterior-queue --probe-bands --prime-terrain
node scripts/probe-bands-webgpu.mjs
node --test --test-concurrency=3 tests/{departure-prime,exterior-queue,probe-bands,babylon-pmrem,babylon-as33-performance,babylon-frame-budget,lowpass-pacing,gpu-flow,terrain-flight,tree-survey,as33-flight,as33me-flight,stall-profile}.test.mjs tests/*terrain*.test.mjs tests/bjorli10*.test.mjs
```

These commands exercise the current revision with feature switches. The initial paired trials used separate frozen production builds before the aircraft-presence guard. Inspect `tmp/m140/<label>/report.json` and `tmp/bjorli10/<label>/lowpass.json`. Read back the logged `flight.bands`, `flight.exteriorQueue` and `flight.departure` counters to confirm that a particular path ran. The offscreen GPU test builds its entry in memory and uses a local intercepted document. No scenery credentials, new assets or derived imagery are required.

## Guarded submission and briefing trial

The first replay (`g1run`) sent work to WebGPU 6,183 times including setup, even though the scenery camera had no aircraft draws to encode during motion. The final version checks the [actual foreground set](../../src/rendering/babylon/as33-temporal.js) in addition to camera state. The empty foreground takes the existing single-submission path. The same two live camera transitions and native timing criteria apply to both later live runs. These sessions ran in the order shown.

| Flight | Ready seconds | FPS | P95 / P99 / max ms | >25 ms by nominal leg | Worst 10 s FPS | Leg means FPS | Gate |
| --- | ---: | ---: | --- | --- | ---: | --- | --- |
| g2liveprime, prefill on | 9.70 | 58.99 | 16.8 / 33.3 / 116.7 | 41 / 2 / 11 | 56.5 | 57.91 / 59.62 / 59.43 | Fail |
| g2livebase, prefill off | 9.49 | 55.56 | 33.3 / 33.4 / 100.0 | 134 / 14 / 108 | 50.7 | 53.06 / 59.10 / 54.53 | Fail |

The briefing requested z18, z14, z17 and z13. z18 and z14 had non-preview meshes by the timeout. Resident status does not rule out tiles sourced from a parent. The two-second timer fired at 2,029.5 ms, including 1,053.9 ms outstanding after other preparations. Total readiness differed by only 213 ms across launches because startup phases overlap and vary. Readiness is measured from browser navigation to the completed setup selector, excluding browser startup.

Prefill had 26 long intervals in the first five seconds and the repeat without it had 58. The previous two runs without prefill had 17 and 20. This evidence cannot establish a prefill gain. Both flights used the new guard and logged 54 complete filter pairs each, zero retries, 2,750 and 2,479 early submissions respectively. Both remained native and error-free. The 116.7 and 100 ms gaps both ended about 21.17 s into the session near entry to the cockpit. The cause of these stalls remains unresolved.

### Low passes

The moving camera traverses 660 m four times at 5–41 m above the field over 80 seconds with physics paused. Clouds are Takram with history at 640 × 400 and march at 160 × 100. The reflection is 832 × 520. Keep this separate from the 63 s JSBSim flights above.

| Run | FPS | P95 / P99 / max ms | >25 / >33.33 ms | Worst 10 s FPS | Gate |
| --- | ---: | --- | ---: | ---: | --- |
| g1run, first scheduling trial | 54.82 | 33.3 / 49.9 / 83.3 | 357 / 170 | 51.7 | Fail |
| g2run, foreground guard and prefill | 54.39 | 33.3 / 49.9 / 83.3 | 389 / 166 | 46.4 | Fail |

The guarded replay reported 244 early submissions including setup, down from 6,183. The counter was sampled only after motion. Neither trial showed a pacing pass. The later run recorded 38 prepared and committed atlas shifts, zero failures or fallback uploads, and no additional external bytes from abandoned stages. It timed out on departure preparation after 2,023.5 ms with only z18 resident out of the two requested levels. Its first, second, third and fourth traversals averaged 53.01, 56.55, 57.05 and 50.95 FPS. These two replays differ in both preparation and scheduling, so their difference cannot be attributed to one switch.

## Decision

Keep all three new changes opt-in. The guarded exterior and filter switches are available together for manual testing. Leave prefill off in that link. The [local comparison](http://127.0.0.1:4198/exterior/) includes the eight sessions, interval-based charts and post-flight images. It depends on local ignored captures and a running preview server. The inspector, both camera choices, image loading and production preview response were checked with Chrome.

Next isolate opaque draw submission in the main camera and the near-ground landscape workload independently. The low-pass camera already omits the aircraft draws. No one-hour thermal qualification, secondary GPU run, measured display scanout, time-varying reflection error bound or new cross-region assessment was performed. Neither the short cockpit windows nor a nearly 60 FPS mean establish sustained 60 FPS.

The production builds and 217 focused tests passed. The first foundation group passed 426/428. The previously recorded soil shader expression in `m2-render.test.mjs` and regional forest checksum in `m35-region.test.mjs` failed again. The wrapper stopped before subsequent groups. The tests and acceptance thresholds were preserved.

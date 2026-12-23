# Bjorli to Molde cockpit frame times

## Investigation

The [previous LX9070 run](as33me-lx9070.md) had a 33.3 ms median even in the 19,538 intervals without an imagery ring loading or a terrain revision change. Median elapsed time inside the game callback was 27.9 ms overall and 30.0 ms over minutes 13–18. This rules out a simple 30 Hz timer as the sole explanation. The callback includes time spent waiting or descheduled. Earlier [route timings](terrain-streaming-frame-time.md) also varied considerably between runs.

In separate 133 s WebGPU profiles starting over Bjorli, both versions delivered a 16.7 ms median in each 10 s window. The renderer took about 7–8 ms of the roughly 9 ms typical callback, with Babylon scene rendering the largest component. These diagnostics used pass profiling, disabled GPU sampling and two short CPU sampling windows. They are separate from the uninterrupted route measurement.

## Changes

- The Bjorli facilities group skips the recursive Three.js world transform walk when the existing 4.5 km visibility gate hides it. Models remain resident. Asset loading and terrain placement can continue. The first visible walk propagates changes before shadow selection and drawing. In the final 10 s profile window, mean transform time changed from 0.54 to 0.43 ms.
- For a single aircraft part, the renderer transforms the geometry sphere once for the cockpit, mirror and light frusta. Each view still performs its own intersection test. Mesh-specific bounds, wing flex and separate rigid-part tests remain in effect. The scratch sphere is reused only within that visit. No cross-frame cache is involved.
- Render targets, draw distances, detail, weather, aircraft, physics and the existing adaptive quality rules are unchanged. The short profiles do not establish a large overall speedup or identify the cause of the full earlier slowdown.

## Route protocol

Run `node scripts/bjorli-molde-realtime.mjs` with the regional packs and local Chrome installed. On this Mac the repeat used `caffeinate -di node scripts/bjorli-molde-realtime.mjs` to keep the system and display awake during the test. The harness runs a local Vite server with a test-only air start and stick controller. The AS 33 Me starts over Bjorli at 4,000 m MSL and steers for Molde / Årø at 95 kt indicated. JSBSim runs at 120 Hz and 1×. The end condition is airborne within 500 m. The June 21 soaring preset uses 14:00, wind from 138° at 18 kt and high trees. There is no takeoff, landing, position replay or accelerated time.

The ignored output directory contains a report with per-minute summaries, a track, cockpit and map captures, and two timing files.

- `frames.json` retains the four original columns (animation interval, preceding callback duration, imagery loading flag, terrain revision change flag). The four additional columns measure time before entering the renderer, scene matrix updates, remaining preparation and Babylon scene render, all in ms. The callback also includes cleanup and other work. Each percentile is calculated independently. Times include scheduling delays and do not measure physical display presentation.
- `quality.json` samples flight time, render scale, cloud target size and the frame budget's latest GPU pressure estimate roughly once a second. This uses the existing sampling policy. Zero can indicate no sample. Normal rendering runs without a pass profiler or additional GPU readbacks.

## Real-time results

MacBook Air M5, 16 GB, macOS 26.6, lid open, AC power, Chrome 159.0.8154.113 WebGPU, 1440 × 900. The full 75.666 km glide took 1,105.97 s of simulation time, 1,105.83 s on the browser clock and 1,106.39 s by the driver. The aircraft arrived 499 m from the target at 2,445 m MSL. Minimum clearance was 2,089 m. The tab stayed visible.

| Metric | Prior LX9070 run | Repeat |
| --- | ---: | ---: |
| Animation intervals | 35,965 | 66,201 |
| Mean frames/s by browser elapsed time | 32.52 | 59.87 |
| Interval median / p95 / p99, ms | 33.3 / 50.0 / 66.6 | 16.7 / 16.7 / 16.8 |
| Callback median / p95, ms | 27.9 / 44.3 | 9.6 / 14.4 |
| Intervals over 40 ms / over 75 ms | 4,828 / 108 | 18 / 1 |
| Terrain revision intervals over 40 ms | 311 of 1,272 | 1 of 1,260 |
| Longest interval, ms | 466.6 | 133.3 |

All 18 full minutes and the partial final minute had a 16.7 ms median. The longest interval was the first. The largest remaining interval was 66.7 ms. Callback stage medians were 1.4 ms before the renderer, 0.5 ms for transforms, 2.2 ms for remaining preparation and 5.0 ms for scene rendering. At terrain revisions the interval p95 was 16.8 ms.

All 1,107 quality samples recorded scale 1.00 and cloud target 720 × 450. The load counter increased from 476 to 26,605 with zero failed loads. Seven imagery levels were present at arrival. All 1,107 LX9070 samples had ground and a solution with no terrain gaps. The displayed terrain conflict at Molde concerns the glide back to ENLB. No page or captured WebGPU errors were reported.

The complete repeat demonstrates sustained 60 Hz pacing on this machine under the observed load. The prior run lacked stage and quality traces, used only the system idle sleep assertion, and ran at a different time. Background contention, clock speeds and GPU waits were uncontrolled. The measured reduction in transform work is small compared with the change in callback duration. The full difference cannot be attributed to the two renderer changes. If the slowdown returns, compare the per-minute stage medians and quality samples alongside system load before changing drawing quality.

## Verification commands

```sh
node --test tests/bjorli-airfield.test.mjs tests/babylon-as33-performance.test.mjs tests/babylon-airfield-sample.test.mjs tests/babylon-scenery-shadows.test.mjs tests/babylon-frame-budget.test.mjs
npm run test:foundation
npm run build -- --outDir tmp/long37/production
node scripts/m35-forest.mjs long-pace
node scripts/m35-compare.mjs long-pace
node scripts/m27-visual.mjs tmp/long37/production long-pace
node scripts/m27-compare.mjs long-pace
FLIGHTLINE_BUILD_DIR=tmp/long37/production FLIGHTLINE_SMOKE_DIR=tmp/long37/flight npm run test:flight-webgpu
```

Use a fresh capture label for another M27 or M35 comparison. The browser checks ran sequentially with idle system and display sleep prevented. Node 22.23.5 passed 54 focused tests and all 591 foundation tests, with none skipped. The production build passed.

All six M27 views passed their existing thresholds, with all seven imagery levels. M35 passed appearance, instance count, triangles, motion, frame time and refresh checks. Explorer measured 16.7 / 16.8 ms median / p95 and flight measured 16.7 / 16.7 ms. Both retained 142,692 submitted instances. SHA-256 checks confirmed the original M27 and M35 benchmark files were unchanged. The production WebGPU flight passed, with zero differing pixels in the 2560 × 2560 GPU atlas comparison.

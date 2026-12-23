# Streaming terrain between Bjorli and Molde

This extends the [M35 frame pacing checks](m35-frame-time.md) to moving views. Both the terrain and scenery shadow changes run in Explorer and flight.

## Where the work moved

- The terrain worker computes the padded 32 × 32 cell bounds after stitching each grid, including the shared edge and partial final blocks. It transfers six Float64 values per block. The main thread publishes those values with the corresponding positions only after the existing parent, dependent and stale request checks pass. Visibility falls back to the original scan when the position array, version or grid size differs. Each updated grid still gets new boxes for reflection cache invalidation. This adds 48 bytes per block to the worker response.
- A regional building tile already contains a merged mesh in world coordinates. Both shadow cascades can use that tile's Babylon geometry through an independent depth draw, even when the colour pass culls it. Rebuilding the caster list used to transform and upload every nearby vertex again on tile changes and after 180 m of travel. Reuse trades one depth draw per admitted tile for less copying. The shadow pass releases retired tiles independently of the colour pass. Transformed objects and instances still use the old world-space packing.
- The thresholds for caster admission, shadow map resolution, terrain detail, textures, reflection settings, forest density and aircraft physics are unchanged.

## Moving camera diagnostic

Chrome 159.0.8154.113 WebGPU on Apple M5, AC power, lid open. Views used 1440 × 900 CSS pixels at default scale. A local instrumented copy of `scripts/m36-route.mjs --m37` recorded frame intervals, renderer stages and terrain releases with `passprofile=1&perf=1`. The Explorer run used the landscape camera and `sceneryreview=explorer`. Both versions used the same archived 80.31 km route, 2,396 one-second poses and 160 weather fields. Each display frame advanced one recorded second. This intentionally drives streaming much faster than normal. Both modes retained seven levels with no reported load failures.

| Measure | Explorer before | Explorer after | Cockpit before | Cockpit after |
| --- | ---: | ---: | ---: | ---: |
| Intervals over 40 ms | 73 | 6 | 57 | 38 |
| Intervals over 75 ms | 20 | 0 | 5 | 5 |
| Overall p95 interval, ms | 33.4 | 16.8 | 33.4 | 33.4 |
| Worst interval, ms | 400.0 | 66.6 | 100.0 | 166.7 |
| Shadow preparation over 10 ms | 59 | 0 | 61 | 0 |
| Worst shadow preparation, ms | 51.1 | 3.0 | 47.1 | 5.3 |
| Terrain publication frames | 74 | 80 | 84 | 88 |
| Publication frames followed by an interval over 40 ms | 7 | 0 | 6 | 2 |
| Object sync p95 on publication frames, ms | 12.4 | 4.0 | 11.9 | 10.0 |

These are single runs. The number of completed publications depends on worker and browser scheduling. The diagnostic collected 2,395–2,396 intervals per run. The largest revised cockpit gap occurred away from a publication. The render call took about 50 ms on that frame. The trace cannot assign the entire gap to GPU work or rule out browser and system contention.

## Real-time cockpit flight

Run `node scripts/bjorli-molde-realtime.mjs` separately with the Bjorli packs and Chrome installed. The script creates a fresh ignored directory under `tmp/` containing the report, one-second track, frame samples and a Molde screenshot. Its local Vite transform sets an airborne start over Bjorli at 4,000 m MSL and steers the AS 33 Me through the stick inputs toward Molde / Årø. Target speed is 95 kt indicated. The June soaring preset uses 14:00, wind from 138° at 18 kt and high tree quality. The 120 Hz JSBSim model advances at 1×. The test ends airborne within 500 m of the airport. It exercises a direct glide without a takeoff or landing.

Frame rows contain the animation interval in ms, elapsed work in the preceding game callback in ms, a ring-loading flag and a terrain revision change flag. The latter includes initial setup. Loading and revision flags can overlap. The browser's frame timestamps measure scheduling and submission delays together. A five-second driver poll provides an independent elapsed-time check with endpoint uncertainty.


The flight covered 75.666 km in 1,105.97 s of simulated time and 1,106.26 s on the browser clock. The independent driver measured 1,110.03 s. Arrival was 499 m from the target at 2,445 m MSL. The tab stayed visible. The load counter rose from 479 to 26,532, including repeat loads. Two requests were still pending at the finish. There were zero load failures, zero fallback tiles at the last status update and no captured JavaScript or WebGPU errors.

| Sample | Frames | Median, ms | p95, ms | p99, ms | Worst, ms | Over 40 ms | Over 75 ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Entire flight | 53,525 | 16.7 | 49.9 | 66.7 | 533.3 | 2,885 | 310 |
| Ring loading | 20,084 | 16.7 | 50.0 | 83.3 | 533.3 | 2,035 | 212 |
| Terrain revision changed | 1,259 | 16.7 | 50.0 | 83.3 | 133.4 | 163 | 18 |
| Neither flag | 32,651 | 16.7 | 33.4 | 50.0 | 166.6 | 774 | 94 |

The largest gap occurred in the first second of startup. The interval at 393 seconds was 466.7 ms with about 21 ms in the preceding game callback. The M5 was running a second busy Chrome renderer and GPU process during a mid-flight spot check. Frame delivery varied considerably with similar streaming rates. Between minutes 12 and 16 the 259 revision changes had zero intervals over 40 ms. In the remaining 146 seconds, 76 of 169 exceeded 40 ms. No process was stopped or throttled. These timings include contention and cannot isolate its effect. A single flight has no matched 1× control.

The arrival screenshot shows the LX9070 warning about missing terrain at the aircraft. For an ENLB departure, [the instrument](../src/flight/instruments/lx/9070/device.js) reads the local ±8 km DTM directly. Its return glide target still points to ENLB. The regional renderer showed all seven levels at arrival. The instrument and the separate simulation contact and atmospheric height queries were left unchanged.

## Normal-speed arrival replay

A separate local diagnostic used samples from 945 s through arrival, covering 10.72 km in 161 s. It interpolated the recorded positions against browser time via the existing inspection track. Both views used the same fixed course and −7° pitch after a warmup at the first position. The Explorer overlay continues to show the manual starting pose in this test. This isolates camera and streaming work from the live flight dynamics. Both runs ended with seven levels, no load failures and no captured browser errors.

| View | Intervals | Median / p95, ms | Over 40 ms | Terrain revisions | Revisions over 40 ms | Worst revision interval, ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Cockpit | 8,666 | 16.7 / 33.3 | 110 | 174 | 5 | 66.6 |
| Explorer | 9,552 | 16.7 / 16.8 | 19 | 170 | 2 | 83.4 |

The first 40 seconds accounted for 99 of the cockpit intervals over 40 ms, including all five that followed a revision. Other Chrome renderer and GPU processes used 135–172% CPU in the four ten-second samples during this period, then 5–12% for the rest of that replay. The cockpit had 136 more revisions with no interval above 40 ms. Explorer still had isolated long intervals. CPU samples are coarse and do not measure GPU execution.

## Regression checks

Run sequentially with unused candidate labels and output paths. The archived stress replay and arrival replay above were diagnostic runs. The real-time test below is repeatable independently.

```sh
node --test tests/babylon-scenery-shadows.test.mjs tests/terrain-visibility.test.mjs tests/terrain-morph.test.mjs tests/m6-memory.test.mjs tests/terrain-vertices.test.mjs tests/vegetation-motion.test.mjs
npm run test:foundation
node scripts/bjorli-molde-realtime.mjs
npm run build -- --outDir tmp/stream-time/production
node scripts/m35-forest.mjs stream-pace
node scripts/m35-compare.mjs stream-pace
node scripts/m27-visual.mjs tmp/stream-time/production stream-pace
node scripts/m27-compare.mjs stream-pace
FLIGHTLINE_BUILD_DIR=tmp/stream-time/production FLIGHTLINE_SMOKE_DIR=tmp/stream-time/flight npm run test:flight-webgpu
```

Node 22.23.5 passed the focused set (33 tests) and foundation suite (590 tests, zero skipped), including water type checking. The production build and WebGPU flight smoke passed. The 2048 × 2048 scrolled aerial atlas matched the reference canvas exactly. All six 1280 × 800 M27 views passed the existing thresholds. M35 at 1100 × 700 passed appearance, instance, triangle, motion, refresh and interval checks in both views. The 240 steady intervals measured 16.7 / 16.8 ms median / p95 in Explorer and 16.7 / 16.7 ms in flight. Both retained 142,692 submitted instances. The SHA-256 hashes of both frozen benchmark JSON files matched the pre-change values.

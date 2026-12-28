# M75 · Bjorli reflection, draw and upload costs

## What changed

The [M73 reference](../benchmarks/m74.json) is unchanged. Append `&m75=0` to a Bjorli URL for the previous policies on the current build. The measurements use a separate frozen production bundle for M73. No flight model, source assets, cockpit controls, graphics presets, LOD distances or target resolutions changed.

- [River reflection](../src/rendering/babylon/lake-mirror.js) keeps the capture matrix and plane paired with the rendered image. The shader already projects the current water surface into that image. After the normal 80 ms interval the scheduler scores water again. For the detailed river path it can reuse the current capture below 200 ms of age if the nearest sampled water is at least 180 m away, the selected plane differs by at most 20 cm, the camera axes remain within about 1.5°, the projection scales match and eye travel is below 1.5% of the nearer sampled distance divided by the vertical projection scale (minimum divisor 1). The ordinary lake, nearby water, stationary and competing probe rules remain. The reuse count records deferred checks, not a count of avoided draws. Water samples are sparse and this bound is approximate. A distant reflection may lag a changing sky or a newly streamed object.
- [Uniform upload range](../src/rendering/babylon/uniform-range.js) uses the underlying GPU allocation as a weak key. For full Float32 writes of at least 1 KiB the Bjorli engine tracks a raw bit copy and sends one aligned span from the first to the last differing word. An identical block needs no write. Smaller blocks, partial writes, other array types and replacement allocations invalidate or bypass the saved copy. This trades some CPU comparison and shadow storage for fewer uploaded bytes. Babylon retains responsibility for choosing separate buffers when a draw changes uniforms within a frame. Recheck byte offsets and write paths when upgrading Babylon.
- [Static batches](../src/scenery/bjorli/static-batches.js) merge compatible rigid, opaque, indexed GLB leaves within a single parked model or club building. Each batch keeps its material, layout, layer, draw order and shadow flags. Positions are transformed into the holder's frame once. Ground corrections move the holder. Transparent surfaces, mirrored transforms, dynamic equipment, animated parts and the flying aircraft remain independent. Larger bounds may keep some offscreen triangles submitted. The source meshes remain for disposal and depth selection.
- [Scenery shadow packing](../src/rendering/babylon/scenery-shadows.js) applies the existing size and distance tests to the original parts. It reuses the club depth mesh across regional tile changes and travel checks while selected geometry, attribute versions, order and transforms match. It releases the old mesh on replacement and disposal. The two shadow cameras still refresh at their existing thresholds.

## Protocol

See [M74 profiling](m74-profiling.md) for the reference, test design, units and profiler limitations. Apple M5, 16 GiB, macOS 26.6.2, headless Chrome 159.0.8154.113 WebGPU, 1440 × 900, scale 1, M66 clouds, AS 33 Me, Bjorli. AC, lid open. Production build, fresh browser per flight. Actual JSBSim cold start, runway roll and 12 seconds of powered climb, then reset to the assisted dry Runway 30 landing in a 10 kt right crosswind. Chase camera from 2.2 seconds on final except for the cockpit comparison. Default adaptation allowed. The short exercise cannot establish performance during a long flight.

Two plain timing runs bracket the instrumented profiles. All profile columns compare the same mode across builds. Render time is CPU elapsed time within the flight loop. Draws are sparse samples. The pass profiler reports delayed rolling medians for active captures. The independent graphics probe samples every 15th callback and can alias periodic schedules. Its spans omit most queue uploads. The results are separate observations and cannot be summed.

The first M75 trial had no shadow cache. It ran cooler at startup and recorded 46.65 FPS on final. Its instrumented approach showed 27.2 and 29.6 ms scenery shadow rebuilds. The final comparison excludes these pilot runs.

## Measured comparison

M73 → M75. Each plain flight is shown separately.

| Phase | First FPS | Repeat FPS | First p95 ms | Repeat p95 ms | Gaps >50 ms, both runs |
| --- | ---: | ---: | ---: | ---: | ---: |
| Runway | 46.44 → 52.99 | 47.74 → 45.98 | 33.40 → 33.40 | 33.40 → 33.40 | 8 → 7 |
| Climb | 45.84 → 47.77 | 46.66 → 45.89 | 33.40 → 33.40 | 33.40 → 33.40 | 4 → 0 |
| Final | 34.87 → 35.57 | 33.71 → 36.30 | 33.40 → 33.40 | 49.90 → 33.40 | 18 → 17 |
| Flare | 42.33 → 43.26 | 41.03 → 43.48 | 33.40 → 33.40 | 33.40 → 33.40 | 0 → 1 |
| Rollout | 46.77 → 46.80 | 46.60 → 47.27 | 33.40 → 33.40 | 33.40 → 33.40 | 0 → 0 |

| Phase | CPU ms | Render ms | Draws | Writes | KiB | Mirror passes/s¹ |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Runway | 20.88 → 19.01 | 17.55 → 15.83 | 957 → 893 | 1158 → 1122 | 2134 → 660 | 10.11 → 7.45 |
| Climb | 21.53 → 20.70 | 17.30 → 16.43 | 875 → 832 | 1085 → 1100 | 2076 → 832 | 10.76 → 10.56 |
| Final | 28.62 → 29.12 | 24.20 → 23.91 | 1323 → 1128 | 1834 → 1658 | 4200 → 1267 | 9.93 → 7.84 |
| Flare | 24.62 → 19.64 | 20.87 → 16.32 | 1340 → 1175 | 1795 → 1654 | 3998 → 1192 | 10.55 → 8.68 |
| Rollout | 21.47 → 19.28 | 17.86 → 15.83 | 1063 → 1050 | 1564 → 1552 | 2982 → 980 | 9.93 → 5.74 |

¹ Approximation from mean phase FPS and mirror count between polls.

| Phase | Landscape ms | Mirror ms | Graphics median ms | Graphics p95 ms | Over 16.67 ms / samples |
| --- | ---: | ---: | ---: | ---: | ---: |
| Runway | 7.21 → 7.41 | 9.27 → 8.72 | 10.75 → 11.73 | 19.20 → 20.38 | 18/120 → 19/105 |
| Climb | 7.08 → 6.85 | 8.45 → 9.04 | 10.62 → 11.40 | 18.48 → 18.74 | 6/46 → 6/39 |
| Final | 10.19 → 9.86 | 9.04 → 8.39 | 12.26 → 14.94 | 21.23 → 22.09 | 9/52 → 17/42 |
| Flare | 9.54 → 8.00 | 9.34 → 8.39 | 9.63 → 11.60 | 21.82 → 22.15 | 2/14 → 4/14 |
| Rollout | 8.88 → 8.85 | 9.18 → 9.18 | 10.36 → 11.34 | 21.36 → 21.10 | 9/54 → 7/52 |

| Memory in MiB | Preflight after GC | Peak | Parked after GC |
| --- | ---: | ---: | ---: |
| heap | 282.71 → 278.86 | 482.43 → 425.55 | 286.87 → 289.52 |
| backing | 660.35 → 684.13 | 1042.90 → 945.54 | 740.68 → 738.99 |
| workerHeap | 38.59 → 41.13 | 46.77 → 51.12 | 31.63 → 44.37 |
| rendererRSS | 3491.95 → 1695.95 | 3857.14 → 1937.19 | 2705.25 → 1237.86 |
| gpuRSS | 1582.00 → 888.80 | 1618.33 → 888.80 | 986.27 → 284.66 |


All eight final-build flights started and finished with macOS thermal state fair. Each reported 56.9 kt IAS, zero bounces and 246 m rollout. Some flights recorded cancelled requests, with no page exceptions. The built-in whole-frame timer again stayed pending. The graphics columns use the direct pass timestamps instead. The diagnostic scene render means are elapsed CPU work, including any waiting. CPU summaries span only one 120-frame window in flare.

- **Timing.** A fresh M73 control immediately before the sequence averaged 54.76 / 51.86 / 34.82 / 46.31 / 47.56 FPS across the five phases. Relative to this control M75 gained on final and lost in several other phases. On final the two-run mean rose from 34.29 to 35.93 FPS against the archived controls (+4.8%). The slowest final intervals were 83.4 / 100.0 ms in M73 and 83.4 / 83.3 ms in M75. Excluding the first three seconds around camera transition, M75 averaged 36.69 / 37.08 FPS versus 35.90 / 34.83 FPS. Staying in the cockpit yielded 40.50 FPS versus 39.11, with eleven versus nine gaps above 50 ms. There is no general 60 FPS result.
- **CPU and draws.** On final, sampled draws fell 14.7% and the data written per callback fell 69.8%. The CPU cost of scene rendering fell from 17.48 to 16.84 ms, while sync rose from 4.61 to 4.82 ms. Total flight-loop CPU increased 0.50 ms. Main-thread V8 self samples for `writeBuffer` fell from 5315/74239 to 3043/87807. Comparing uniform ranges itself took 2093/87807 samples. The retained final stall list had no scenery shadow stages above 5 ms, but the running peak still reached 30.8 ms by climb. Stall history is bounded.
- **Reflection timing.** Exact counts divided by elapsed time between memory polls give 10.01 → 7.86 captures/s on final and 9.93 → 5.74 on rollout. The target remained 896 × 560. Climb stayed close to the original cadence. Direct graphics sampling recorded 53 of 252 intervals above budget in M75 versus 44 of 286 in M73. Of those, 43 in each build included a reflection. The final M75 graphics sample had 11 reflection intervals averaging 20.13 ms and 31 other intervals averaging 14.37 ms. Adaptive cloud targets and device conditions changed across flights. Do not infer constant GPU cost from a reduction in draw calls.
- **Memory.** The page heap after collection increased by 10.66 MiB across the candidate flight. Backing storage increased by 54.86 MiB. The logical texture estimate was 1809.6–1813.5 MiB in both builds. Chrome process residency already differed widely at preflight. RSS includes shared memory and is not a measure of device allocation. These observations cannot establish a memory saving or a leak.

A fresh M73 graphics control after the M75 sequence recorded 49 of 262 samples over budget, compared with 53 of 252 on M75. On final that control measured 13.50 ms median and 22.81 ms p95 with 11 of 48 over budget. M75 had a slower median, slightly lower p95 and 17 of 42 over budget. A general GPU speedup is unproven. Frequent material binding and draw encoding remain worth investigating. The extra CPU comparison of uniform data also warrants a matched ablation.

## Visual verification

Two separate production bundles rendered the same inspection views in Chrome. The additional 121-pose landscape replay exercised the reuse path (26 deferred checks in M75). Pilot, parked gliders, shadow placement, hangar details, runway, riverbank and reflected terrain remained visible in the compared captures. No obvious missing geometry was found. Absolute mean RGB differences on a 0–255 scale were 0.14 for the hangar, 1.07 for the apron, 1.37 for the runway, 0.77 for the cockpit, 1.58 and 2.00 for the river and 2.01 and 2.13 for approach endpoints. The lake close-up differed by 16.33 with visibly different ripple phases. Time-varying water, weather and temporal reconstruction were not synchronized. The endpoint comparison cannot rule out transient lag during every turn.

The build, 31 focused rendering checks, eight profiling and flight performance tests and 648 foundation tests passed. Water type checking passed. All four standard inspection views settled with seven terrain levels and zero reported fallback tiles. The M74 flight runner exercised production WebGPU separately. The generic foundation WebGPU smoke and long endurance tests were not run.

## Validation and reproduction

Use Node 22.12+ on the 22 line and Chrome. Build and serve M73 separately from its pinned checkout as described in [M74](m74-profiling.md). Port 4274 is the reference and 4276 the candidate. The runner's git HEAD identifies the checkout, including when there are uncommitted candidate edits. Identify each capture by the served URL and keep its directory with that build.

```sh
npm ci
npm run build -- --outDir tmp/m75-production
node_modules/.bin/vite preview --outDir tmp/m75-production --host 127.0.0.1 --port 4276 --strictPort
```

From a second terminal collect the fresh M73 control, then run M75 sequentially. Keep the browser profiles separate from builds, automated tests and visual inspection.

```sh
M74_URL=http://127.0.0.1:4274/ node scripts/m74-flight.mjs pace
for mode in pace gpu cpu memory timer pace queue cockpit; do
  M74_URL=http://127.0.0.1:4276/ node scripts/m74-flight.mjs "$mode" || break
done
```

Pass the eight printed candidate directories in that order to `node scripts/m74-report.mjs`, redirecting stdout to `tmp/m75-summary.json`. The same M74 tool generates `tmp/m74-summary.json` from the archived M73 flights. Exclude the extra fresh M73 control from both inputs.

```sh
node scripts/m75-compare.mjs tmp/m74-summary.json tmp/m75-summary.json
for port in 4274 4276; do
  node scripts/m11-views.mjs "http://127.0.0.1:$port/" --m16 --candidate --views=runway,river,mirror,cockpit --motion
done
node scripts/m75-views.mjs http://127.0.0.1:4274/ http://127.0.0.1:4276/
node --test tests/m75-rendering.test.mjs tests/m15-mirror.test.mjs tests/m16-surface.test.mjs tests/m17-optics.test.mjs tests/bjorli-airfield.test.mjs tests/babylon-airfield-sample.test.mjs tests/babylon-scenery-shadows.test.mjs
npm run test:foundation
```

The scenery script uses its candidate settings on both bundles to keep water and terrain features matched. The additional M75 viewer pins two apron angles and a 121-pose approach. Its images use paused physics. Compare content as well as aggregate pixel deltas. All captures and raw reports stay in ignored local storage.

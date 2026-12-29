# M80 · AS 33 Me GPU lifetimes, material binding and batching

## Scope

M80 is enabled on the [M79](m79-rendering.md) native path for the AS 33 Me at Bjorli. Append `&m80=0` for the previous path. The existing M79, M78 and M77 switches still work. The Blender model, graphics presets, JSBSim configuration, controls, terrain, cloud and reflection settings are unchanged.

- [Material management](../src/rendering/babylon/me-submission.js) skips unchanged colour writes and reuses texture bindings when the current Babylon handle and source image, version, dimensions, wrap and UV transform still match. The compass, live displays, lamps and propeller remain dynamic. Per-draw eye and lighting uniforms are still active.
- [Pass cleanup](../src/rendering/babylon/me-resources.js) removes disposed aircraft meshes from Babylon's shadow and eye-depth material maps. The rigid draw lists drop references to disposed members on collection, even if siblings remain. A partial group keeps its immutable GPU storage until the final member retires. This avoids reallocating the group during visibility changes.
- [Draw packing](../src/rendering/babylon/as33-depth.js) pools small depth groups by winding and batches additional opaque fittings sharing a material and vertex layout. Eligible parts with different poses are transformed into aircraft space. Colour batches require proper rotations and translations. Normals and tangent directions rotate while UVs, tangent signs and baked lighting retain their values. Objects with local finish shaders, dial coordinates, mirror or panel-atlas mappings retain their original coordinates. Animated or changed members fall back to individual draws when their pose or fields diverge. Each camera keeps its own index selection. Each packed colour mesh uses one interleaved vertex buffer.

The renderer still consumes Three.js source data. This milestone targets resource and submission costs on the existing native path.

## Resource lifetime check

[The separate browser diagnostic](../scripts/m80-resources.mjs) used four cold-start to landing exercise cycles, alternating cockpit and chase. Each sample counted Babylon aircraft material binds over at least 60 frames after a 2.6 s wait. This includes extra camera passes. It also recorded scene and resource inventories. The measurements below use the fourth cycle. The first prototype increased buffer counts and was replaced before timing.

| Measurement | M79 cockpit | M80 cockpit | M79 chase | M80 chase |
| --- | ---: | ---: | ---: | ---: |
| Aircraft material binds per frame | 308.3 | 296.4 | 563 | 505 |
| Distinct packed vertex and index buffers | 534 | 354 | 536 | 356 |
| Packed vertices across passes | 523,861 | 592,944 | 531,775 | 600,858 |
| Packed meshes across passes | 129 | 177 | 130 | 178 |
| Aircraft material slots | 380 | 380 | 380 | 380 |
| Disposed meshes in scene material maps | 0 | 0 | 0 | 0 |
| Device buffers created less explicit destroys | 10,242 | 9,684 | 10,016 | 9,648 |
| Device textures created less explicit destroys | 264 | 264 | 264 | 264 |

M80 used 34% fewer packed buffer objects and 10% fewer chase material binds. It retained more packed vertices to combine parts. Both builds reached stable aircraft counts after warm-up. Neither showed disposed meshes in the sampled material maps. A forced disposal test covers the cleanup path. The GPU device counters cover the wider scene and omit implicit garbage collection. They cannot establish live bytes, VRAM use or a long-term leak. The first part of the diagnostic overlapped headless tests. Timing profiles ran separately.

## Visual comparison

Matched paused daylight inspection at 1440 × 900 against archived M79. Absolute RGB channel differences use a 0–255 scale. Temporal history and clouds were not locked.

| View | M80 mean | M80 p95 | M80 disabled mean |
| --- | ---: | ---: | ---: |
| Pilot | 0.234 | 1 | 0.231 |
| Dashboard | 0.064 | 0 | 0.217 |
| LX9070 | 0.122 | 1 | 0.027 |
| Radio | 0.140 | 1 | 0.134 |
| Switches | 0.097 | 1 | 0.079 |
| CU-34 | 0.341 | 1 | 0.205 |
| Wide | 0.025 | 0 | 0.255 |
| Exterior | 0.685 | 3 | 0.867 |

No visible loss of contrast under the glare hood, labels, dial detail, mirror image, pilot or exterior geometry appeared in these views. Each showed 66 active native deck entries and no duplicate registrations. Both bus buttons and both battery selectors reached their expected controls with click and wheel input. These checks cover the sampled poses and gestures only.

## Bjorli flight profiles

Same [M74 protocol](m74-profiling.md) with archived M76–M79 series. Apple M5, 16 GiB, macOS 26.6.2, headless Chrome 159.0.8154.113, WebGPU via Metal, 1440 × 900 at scale 1, lid open on AC power. M80 recorded fair thermal state at both ends of all eight flights. M76 and M77 first flights began at nominal. Browser workloads are adaptive even with identical settings.

Each fresh browser ran the production AS 33 Me with M66 clouds, a cold start, departure, 12 seconds of powered climb, then a reset to dry Runway 30 final in a 10 kt right crosswind. The camera switched to chase 2.2 seconds into final except for the cockpit control. All eight M80 runs confirmed the optimization flag, Babylon submission and 285 panel parts, no page exceptions, and a matching landing result (56.9 kt touchdown IAS, no bounces, 246 m roll). The harness counted 0–4 aborted requests per flight without identifying assets.

CPU and render elapsed times use complete 120-frame summaries. The M80 flare had no eligible window for those two metrics. Draws are sparse samples. Writes and KiB measure queue uploads per frame. Mirror means lake reflection. GPU targets use rolling medians, while the graphics queue probe samples every fifteenth callback independently. Whole-frame timing returned zero samples. Separate flights should not be added. The final table pairs cockpit-control FPS with rendering stages from the separate CPU flight. Process resident memory includes shared and reclaimable pages and cannot isolate VRAM.

M76 → M77 → M78 → M79 → M80. Each plain flight is shown separately.

| Phase | First FPS | Repeat FPS | First p95 ms | Repeat p95 ms | Gaps >50 ms, both runs |
| --- | ---: | ---: | ---: | ---: | ---: |
| Runway | 59.97 → 59.72 → 49.50 → 59.23 → 57.25 | 52.62 → 50.26 → 48.51 → 54.56 → 53.79 | 16.80 → 16.80 → 33.40 → 16.80 → 16.80 | 33.40 → 33.40 → 33.40 → 33.30 → 33.30 | 0 → 1 → 3 → 4 → 5 |
| Climb | 59.92 → 58.75 → 46.37 → 57.25 → 55.28 | 51.89 → 49.72 → 47.26 → 52.64 → 51.98 | 16.70 → 16.80 → 33.40 → 16.80 → 33.30 | 33.40 → 33.40 → 33.40 → 33.40 → 33.30 | 2 → 0 → 2 → 0 → 1 |
| Final | 50.78 → 47.05 → 35.77 → 44.15 → 42.09 | 40.58 → 38.40 → 37.20 → 38.55 → 40.64 | 33.40 → 33.40 → 33.40 → 33.40 → 33.40 | 33.40 → 33.40 → 33.40 → 33.40 → 33.40 | 3 → 13 → 21 → 9 → 15 |
| Flare | 57.60 → 53.41 → 46.16 → 52.18 → 51.24 | 48.79 → 48.05 → 45.16 → 43.92 → 50.52 | 16.80 → 33.30 → 33.40 → 33.30 → 33.40 | 33.40 → 33.40 → 33.40 → 33.40 → 33.40 | 0 → 0 → 0 → 1 → 1 |
| Rollout | 58.16 → 58.98 → 47.62 → 54.51 → 52.29 | 53.95 → 49.08 → 48.92 → 48.79 → 50.18 | 16.80 → 16.80 → 33.40 → 33.30 → 33.30 | 33.30 → 33.40 → 33.40 → 33.40 → 33.40 | 0 → 2 → 1 → 0 → 0 |

| Phase | CPU ms | Render ms | Draws | Writes | KiB | Mirror passes/s¹ |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Runway | 14.14 → 18.14 → 19.52 → 16.39 → 18.48 | 11.82 → 15.18 → 16.25 → 13.71 → 15.13 | 1001 → 897 → 880 → 906 → 919 | 1105 → 1110 → 1111 → 1104 → 1090 | 645 → 663 → 657 → 644 → 660 | 7.58 → 7.59 → 7.51 → 7.57 → 7.47 |
| Climb | 15.67 → 20.46 → 20.89 → 17.55 → 20.13 | 12.21 → 16.33 → 16.74 → 13.82 → 15.64 | 888 → 896 → 848 → 896 → 918 | 1075 → 1092 → 1091 → 1078 → 1070 | 834 → 834 → 807 → 807 → 795 | 10.97 → 10.76 → 10.77 → 10.90 → 10.64 |
| Final | 21.64 → 26.09 → 26.18 → 24.62 → 25.61 | 17.87 → 21.77 → 21.75 → 20.45 → 20.76 | 1162 → 1164 → 1157 → 1166 → 1118 | 1660 → 1660 → 1665 → 1657 → 1572 | 1240 → 1270 → 1219 → 1191 → 1237 | 8.07 → 8.10 → 7.83 → 7.98 → 8.16 |
| Flare | 19.98 → 20.89 → 22.07 → 21.94 → — | 16.53 → 17.51 → 18.69 → 18.30 → — | 1177 → 1153 → 1158 → 1160 → 1157 | 1656 → 1665 → 1661 → 1651 → 1571 | 1238 → 1238 → 1205 → 1232 → 1144 | 9.10 → 9.26 → 9.09 → 9.37 → 8.54 |
| Rollout | 17.38 → 21.41 → 19.98 → 17.56 → 18.92 | 14.92 → 17.72 → 16.52 → 14.57 → 15.26 | 1055 → 1048 → 1056 → 1061 → 1042 | 1555 → 1555 → 1553 → 1551 → 1491 | 973 → 1002 → 1048 → 949 → 1012 | 5.77 → 5.88 → 5.90 → 5.86 → 5.76 |

¹ Approximation from mean phase FPS and mirror count between polls.

| Phase | Landscape ms | Mirror ms | Graphics median ms | Graphics p95 ms | Over 16.67 ms / samples |
| --- | ---: | ---: | ---: | ---: | ---: |
| Runway | 5.77 → 7.73 → 7.14 → 7.60 → 7.67 | 8.26 → 9.14 → 8.13 → 9.40 → 9.11 | 11.60 → 11.73 → 11.40 → 11.14 → 11.40 | 19.66 → 19.20 → 20.97 → 18.74 → 19.07 | 12/107 → 13/108 → 16/107 → 9/117 → 10/105 |
| Climb | 5.11 → 7.21 → 6.29 → 6.95 → 6.88 | 7.08 → 8.42 → 7.41 → 8.88 → 8.59 | 10.88 → 11.08 → 11.40 → 10.75 → 12.19 | 16.32 → 21.17 → 21.56 → 17.50 → 18.29 | 2/40 → 6/39 → 8/40 → 3/43 → 8/41 |
| Final | 8.59 → 10.68 → 8.78 → 9.76 → 10.09 | 8.52 → 9.24 → 8.06 → 9.24 → 8.91 | 13.50 → 14.42 → 14.55 → 13.89 → 13.96 | 22.54 → 24.12 → 21.95 → 23.92 → 21.76 | 13/52 → 15/51 → 13/49 → 12/53 → 18/51 |
| Flare | 7.37 → 9.99 → 9.14 → 9.11 → 8.91 | 8.59 → 9.37 → 8.45 → 9.57 → 8.88 | 10.68 → 11.66 → 11.73 → 11.01 → 10.88 | 21.23 → 23.53 → 25.17 → 17.96 → 22.41 | 2/15 → 4/15 → 3/15 → 2/15 → 3/14 |
| Rollout | 8.55 → 10.49 → 9.40 → 9.96 → 10.35 | 9.37 → 10.42 → 9.18 → 10.78 → 10.03 | 11.93 → 12.26 → 11.99 → 11.53 → 11.66 | 23.59 → 20.05 → 21.23 → 18.29 → 20.58 | 5/55 → 5/50 → 5/51 → 5/55 → 6/52 |

| Memory in MiB | Preflight after GC | Peak | Parked after GC |
| --- | ---: | ---: | ---: |
| heap | 279.89 → 278.26 → 279.23 → 279.67 → 279.70 | 485.82 → 468.25 → 472.75 → 482.64 → 476.70 | 295.14 → 289.03 → 287.64 → 289.56 → 290.18 |
| backing | 693.37 → 692.87 → 688.95 → 686.72 → 687.37 | 1148.77 → 986.85 → 1135.92 → 1118.67 → 1090.07 | 745.09 → 740.57 → 740.54 → 739.30 → 757.57 |
| workerHeap | 62.38 → 45.19 → 39.19 → 65.41 → 37.03 | 84.15 → 59.08 → 67.19 → 65.41 → 50.48 | 32.03 → 54.44 → 31.85 → 31.18 → 37.33 |
| rendererRSS | 2417.17 → 1662.28 → 3264.23 → 2503.31 → 2486.50 | 2565.86 → 2036.39 → 3395.97 → 2811.16 → 2903.09 | 1469.78 → 1811.56 → 2064.33 → 2101.67 → 1782.19 |
| gpuRSS | 1248.14 → 819.19 → 1190.92 → 1328.66 → 1074.92 | 1259.14 → 840.42 → 1236.53 → 1337.91 → 1098.14 | 353.22 → 413.31 → 520.05 → 581.59 → 423.34 |

| Phase | Cockpit FPS | Cockpit p95 ms | Transform ms | Object sync ms | Scene render ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Runway | 52.20 → 48.48 → 49.73 → 55.21 → 48.98 | 33.40 → 33.40 → 33.40 → 33.30 → 33.40 | 0.59 → 0.68 → 0.44 → 0.43 → 0.50 | 2.65 → 3.26 → 3.51 → 2.56 → 2.82 | 7.71 → 10.11 → 11.26 → 9.76 → 10.77 |
| Climb | 50.59 → 53.22 → 47.33 → 53.07 → 47.26 | 33.40 → 33.40 → 33.40 → 33.40 → 33.40 | 0.68 → 0.78 → 0.47 → 0.53 → 0.53 | 2.77 → 3.55 → 3.71 → 2.73 → 2.91 | 7.92 → 10.78 → 11.48 → 9.80 → 11.06 |
| Final | 43.00 → 46.55 → 41.02 → 44.52 → 41.48 | 33.40 → 33.40 → 33.40 → 33.40 → 33.40 | 0.70 → 0.73 → 0.41 → 0.48 → 0.53 | 3.44 → 4.05 → 4.17 → 3.30 → 3.52 | 12.68 → 15.53 → 16.34 → 15.49 → 15.45 |
| Flare | 50.97 → 55.42 → 47.39 → 53.21 → 49.71 | 33.40 → 33.30 → 33.40 → 33.30 → 33.40 | 0.60 → 0.67 → 0.41 → 0.43 → 0.48 | 3.12 → 3.53 → 3.85 → 2.94 → 3.19 | 11.58 → 12.61 → 13.49 → 13.90 → 14.13 |
| Rollout | 52.17 → 55.28 → 50.51 → 55.99 → 52.01 | 33.40 → 33.30 → 33.40 → 33.30 → 33.40 | 0.68 → 0.76 → 0.41 → 0.43 → 0.41 | 3.07 → 3.50 → 3.39 → 2.43 → 2.64 | 10.56 → 12.31 → 12.03 → 10.79 → 11.36 |

The CPU profile sampled 4.1% fewer final draws than M79, 0.3% fewer in flare and 1.8% fewer on rollout. Runway and climb samples rose 1.4% and 2.4%. Final queue writes fell 5.2% but their payload rose from 1,191 to 1,237 KiB per frame. Median graphics time on final stayed close to M79, with lower p95 but more over-budget samples (18/51 vs 12/53). M80's GPU flight used cloud sizes down to 416 × 260 on final, compared with 612 × 383 for M79. CPU synchronization and total CPU time increased in the archived comparison. The plain flights had 15 final gaps over 50 ms versus 9 in M79.

## Fresh five-build controls

One additional plain flight per build in ascending order, followed by a memory flight per build in descending order. All reported fair thermal state at both ends, no page exceptions and the same recorded landing outcome. These runs are separate from the archived series above.

| Metric | M76 | M77 | M78 | M79 | M80 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Runway FPS | 47.18 | 45.92 | 49.84 | 51.26 | 51.53 |
| Climb FPS | 46.16 | 42.64 | 49.02 | 50.81 | 47.71 |
| Final FPS | 36.65 | 38.27 | 37.51 | 38.37 | 38.24 |
| Flare FPS | 45.55 | 47.44 | 46.33 | 48.40 | 49.09 |
| Rollout FPS | 46.71 | 47.39 | 47.85 | 50.50 | 52.39 |
| Final after 3 s FPS | 37.49 | 39.17 | 38.63 | 39.56 | 40.12 |
| Final p95 ms | 33.4 | 33.4 | 33.4 | 33.4 | 33.4 |
| Final gaps over 50 ms | 7 | 5 | 11 | 5 | 18 |
| Peak JS heap MiB | 445 | 440 | 497 | 500 | 486 |
| Peak backing storage MiB | 970 | 980 | 1131 | 1076 | 1116 |
| Peak renderer RSS MiB | 2169 | 2650 | 2502 | 2413 | 2516 |
| Peak GPU process RSS MiB | 1278 | 1375 | 1197 | 1220 | 1245 |
| Parked after GC JS heap MiB | 290 | 290 | 289 | 290 | 289 |
| Parked after GC backing storage MiB | 744 | 744 | 741 | 740 | 745 |
| Parked after GC renderer RSS MiB | 1774 | 1651 | 1568 | 1610 | 1542 |
| Parked after GC GPU process RSS MiB | 411 | 378 | 370 | 375 | 365 |

M80 was 0.13 FPS behind M79 on final. Of 18 gaps over 50 ms on M80, 13 occurred during the first three seconds around the landing reset and camera change. M79 had three of five in that interval. The steady portion was slightly faster on M80, but its longest remaining gap was 116.6 ms. The matched memory run had 40 MiB higher peak backing storage than M79. Parked renderer and GPU process RSS were 68 and 10 MiB lower. The difference in parked GPU process memory was much smaller than in the archived comparison. No consistent overall memory reduction follows from the buffer count alone.

## Reverse-order checks and decision

To check the transition gaps, cockpit timing and missing flare window, six further runs paired M80 then M79 for each mode. All reported fair thermal state. Keep these results separate from the original series.

| Metric | M79 | M80 |
| --- | ---: | ---: |
| Chase final FPS | 36.30 | 38.49 |
| Chase final after 3 s FPS | 36.73 | 39.60 |
| Chase gaps over 50 ms in first 3 s | 3 | 7 |
| Chase gaps over 50 ms after 3 s | 6 | 5 |
| Cockpit final FPS | 41.93 | 42.22 |
| Cockpit final p95 ms | 33.4 | 33.4 |
| CPU run final draws | 1174 | 1115 |
| CPU run final CPU / render ms | 26.50 / 21.84 | 26.17 / 21.08 |
| CPU run flare CPU / render ms | 20.04 / 16.58 | 20.70 / 16.45 |

The repeated CPU comparison showed 5.1% fewer draws on final. Flare elapsed times come from one complete window in each repeat. As in the first pair, cloud resolution differed. The reduction in chase binds, packed buffers and sampled final draws is the clearest result. Timing varies by build order and adaptive workload. The data do not establish an overall FPS gain. The extra transition gaps persisted in both matched pairs. Keep the scope limited to Bjorli and the Me. Investigate first-use pipeline work, index updates and batch creation during landing reset and camera changes before broadening the rollout.

## Reproduction

Use Node 22 with archived production previews on 4277–4280 for M76 through M79. M76 is 1ce3343. M77 through M80 are successive local builds based on the same HEAD. The raw flight URL, deck inventory, submission and optimization fields distinguish them. The new control report validates the inventory and run order. Raw data, production bundles and captures stay in ignored storage.

```sh
npm run build -- --outDir tmp/m80-production --emptyOutDir
node_modules/.bin/vite preview --outDir tmp/m80-production --host 127.0.0.1 --port 4281 --strictPort

# Second terminal
node --test tests/m7{4,5,6,7,8,9}*.test.mjs tests/m80-*.test.mjs tests/babylon-*.test.mjs tests/as33me-*.test.mjs tests/as33-flight.test.mjs tests/lx-cockpit-interaction.test.mjs
npm run test:foundation
node scripts/m80-resources.mjs >tmp/m80-lifetime.jsonl
node scripts/m77-views.mjs --m80
node scripts/m78-controls.mjs --m80
for mode in pace gpu cpu memory timer pace queue cockpit; do M74_URL=http://127.0.0.1:4281/ node scripts/m74-flight.mjs "$mode" || exit 1; done
for port in 4277 4278 4279 4280 4281; do M74_URL=http://127.0.0.1:$port/ node scripts/m74-flight.mjs pace || exit 1; done
for port in 4281 4280 4279 4278 4277; do M74_URL=http://127.0.0.1:$port/ node scripts/m74-flight.mjs memory || exit 1; done
for mode in pace cockpit cpu; do for port in 4281 4280; do M74_URL=http://127.0.0.1:$port/ node scripts/m74-flight.mjs "$mode" || exit 1; done; done

# Substitute new capture directories in the same order on rerun
node scripts/m74-report.mjs tmp/m74-pace-qcpNKT tmp/m74-gpu-uHifYD tmp/m74-cpu-4z6KG9 tmp/m74-memory-xwocae tmp/m74-timer-NTSZme tmp/m74-pace-Mu1tim tmp/m74-queue-94y7uW tmp/m74-cockpit-rgdwWU >tmp/m80-summary.json && node scripts/m75-compare.mjs --m80 tmp/m7{6,7,8,9}-summary.json tmp/m80-summary.json >tmp/m80-tables.md
node scripts/m80-controls-report.mjs tmp/m74-pace-XF2r2G tmp/m74-pace-RjkdVC tmp/m74-pace-MKziM1 tmp/m74-pace-j0bc2l tmp/m74-pace-FgxYad tmp/m74-memory-fNEi2h tmp/m74-memory-SLqt3b tmp/m74-memory-8XvIaP tmp/m74-memory-J5w9NJ tmp/m74-memory-hmedx8 >tmp/m80-ctrl.md
node scripts/m74-report.mjs tmp/m74-pace-9y6r3F tmp/m74-pace-eUDMi2 tmp/m74-cockpit-7jsyyz tmp/m74-cockpit-z3dnJq tmp/m74-cpu-x5mIz5 tmp/m74-cpu-B3nxro >tmp/m80-reverse.json
```

Production build, 300 focused tests and 648 foundation checks passed, zero skipped. Suites overlap. New tests check vertex buffer sharing, transformed positions and normals, daylight channels, independent camera selection, motion, disposal, excluded surfaces and dynamic texture and lamp updates. The M79 comparison output was reproduced unchanged. Browser coverage used 24 production flights across the five builds, plus the separate resource and inspection probes. The generic foundation WebGPU smoke and extended endurance suites were not run.

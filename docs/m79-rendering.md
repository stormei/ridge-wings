# M79 · AS 33 Me material management and submission

## Scope

The AS 33 Me at Bjorli now has an [aircraft submission module](../src/rendering/babylon/me-submission.js). Use `&m79=0` to restore [M78](m78-rendering.md). The earlier `m78=0` and `m77=0` switches also bypass M79. Other aircraft and locations retain the existing route. The aircraft assets, physics, timestep, exposure, shader quality, lighting, reflections and scenery settings are unchanged.

The module owns Babylon PBR, shader and multi-material instances. It uses the same surface factory, image processing, texture storage and optical plugins as the scene. It imports state on first use, material revision, environment change, texture replacement or blend/depth changes. Custom shader state refreshes per pass. The remaining live updates include valve and beacon colours, display canvas changes, compass UV motion and the motor mirror override. Propeller opacity can change without a revision. Other fixed PBR parameters require a source revision when edited. Eye, pilot and canopy uniforms stay live.

The renderer routes the aircraft through its own visibility, material and submission path. The 285 M78 deck parts keep their existing native buffers. Other rigid indexed parts reuse the shared geometry library's resident path with identity and version checks. Skinning, morphs, grouped materials and instances retain the dynamic path. One renderer registry keeps the mesh lifecycle, camera passes, visibility stamps and retirement consistent. Source disposal releases material slots, and changing aircraft releases owned entries without destroying shared textures.

**Remaining Three.js dependencies.** The GLTF loader, source objects and material inputs, hierarchy, animation, part of picking, sibling batching, world transforms, culling and parts of geometry conversion and pass preparation still use Three.js. A zero generic aircraft sync count measures the routing of draws. It does not imply removal of the Three.js runtime or fewer GPU draws.

## Visual and input checks

An early separate mesh registry reproduced a darker band beneath the glare hood. The LX9070 close-up differed by about 2.5 levels per channel from M78. Forcing full material updates or disabling resident geometry did not solve it. Keeping the existing renderer registry restored the reference appearance while retaining native submission. The exact underlying lighting interaction remains unresolved. The rejected variants were excluded from timing.

The table shows absolute RGB channel differences against archived M78 at 1440 × 900, scale 1, paused daylight inspection. Temporal histories and clouds can differ. The fallback ran on the new production bundle with M79 disabled.

| View | M79 mean / 255 | M79 p95 | Fallback mean / 255 |
| --- | ---: | ---: | ---: |
| Pilot | 0.281 | 1 | 0.084 |
| Dashboard | 0.073 | 1 | 0.207 |
| LX9070 | 0.019 | 0 | 0.118 |
| Radio | 0.170 | 1 | 0.128 |
| Switches | 0.120 | 1 | 0.116 |
| CU-34 | 0.205 | 1 | 0.205 |
| Wide | 0.255 | 1 | 0.133 |
| Exterior | 0.001 | 0 | 0.631 |

The matched views showed the panel lighting, dial markings, mirror, screens, pilot and exterior intact. Each had 66 active native deck draws with no duplicate registrations. Mouse clicks and wheel input reached the same main and reserve bus buttons and both battery selectors on M78 and M79. These views and gestures do not cover every lighting or flight state.

## Live ownership probe

A separate diagnostic wrapped the draw functions for 120 frames in each view. Calls per frame include culling candidates and are distinct from final GPU draw counts.

| M79 sample | Generic aircraft calls | Native aircraft calls outside deck | Native deck calls | Material slots | Duplicate owned meshes |
| --- | ---: | ---: | ---: | ---: | ---: |
| Cold start | 0 | 647 | 128 | 380 | 0 |
| Chase final | 0 | 550 | 66 | 380 | 0 |

Generic aircraft calls on final were 616, 597 and 550 in M76, M77 and M78 respectively. Combined M79 wrapped time on final was about 1.41 ms, versus 2.43 ms for M78. Instrumentation adds overhead and excludes traversal and other stages. The diagnostic emitted the existing launch trim warning during the 58 kt reset. No physics changes were made.

## Profiling at Bjorli

[The M74 flight protocol](m74-profiling.md) uses eight fresh headless Chrome browsers, each running the production simulator. Apple M5, 16 GiB, macOS 26.6.2, Chrome 159.0.8154.113, WebGPU over Metal, 1440 × 900, scale 1, AC power, lid open. AS 33 Me, M66 clouds and normal adaptive rendering. Cold start and departure, 12 seconds of powered climb, then a reset to a dry Runway 30 landing with a 10 kt right crosswind. Chase view begins 2.2 seconds into final except in the cockpit control.

All eight M79 flights registered the Babylon submission path and 285 deck parts. All ended at 56.9 kt touchdown IAS with zero bounces and a 246 m roll. There were no page exceptions. The first pace flight recorded three aborted requests. Request counts alone cannot identify their contents. M79 and M78 started and ended at fair thermal state, while M76 and M77 began their series at nominal. Adaptive resolution and CPU/GPU clocks may differ.

CPU and render measurements are elapsed time. Draw counts are sampled. Writes and KiB are uploads per frame. Mirror here means the lake reflection. Render-target times are rolling medians. The whole-frame query returned zero samples, so graphics times come from the separate queue probe sampled every fifteenth callback. Do not sum profiler modes. Process RSS includes shared and reclaimable pages and does not measure dedicated VRAM. The last table combines FPS from the cockpit control with stage times from the CPU flight, which uses chase on final.

M76 → M77 → M78 → M79. Each plain flight is shown separately.

| Phase | First FPS | Repeat FPS | First p95 ms | Repeat p95 ms | Gaps >50 ms, both runs |
| --- | ---: | ---: | ---: | ---: | ---: |
| Runway | 59.97 → 59.72 → 49.50 → 59.23 | 52.62 → 50.26 → 48.51 → 54.56 | 16.80 → 16.80 → 33.40 → 16.80 | 33.40 → 33.40 → 33.40 → 33.30 | 0 → 1 → 3 → 4 |
| Climb | 59.92 → 58.75 → 46.37 → 57.25 | 51.89 → 49.72 → 47.26 → 52.64 | 16.70 → 16.80 → 33.40 → 16.80 | 33.40 → 33.40 → 33.40 → 33.40 | 2 → 0 → 2 → 0 |
| Final | 50.78 → 47.05 → 35.77 → 44.15 | 40.58 → 38.40 → 37.20 → 38.55 | 33.40 → 33.40 → 33.40 → 33.40 | 33.40 → 33.40 → 33.40 → 33.40 | 3 → 13 → 21 → 9 |
| Flare | 57.60 → 53.41 → 46.16 → 52.18 | 48.79 → 48.05 → 45.16 → 43.92 | 16.80 → 33.30 → 33.40 → 33.30 | 33.40 → 33.40 → 33.40 → 33.40 | 0 → 0 → 0 → 1 |
| Rollout | 58.16 → 58.98 → 47.62 → 54.51 | 53.95 → 49.08 → 48.92 → 48.79 | 16.80 → 16.80 → 33.40 → 33.30 | 33.30 → 33.40 → 33.40 → 33.40 | 0 → 2 → 1 → 0 |

| Phase | CPU ms | Render ms | Draws | Writes | KiB | Mirror passes/s¹ |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Runway | 14.14 → 18.14 → 19.52 → 16.39 | 11.82 → 15.18 → 16.25 → 13.71 | 1001 → 897 → 880 → 906 | 1105 → 1110 → 1111 → 1104 | 645 → 663 → 657 → 644 | 7.58 → 7.59 → 7.51 → 7.57 |
| Climb | 15.67 → 20.46 → 20.89 → 17.55 | 12.21 → 16.33 → 16.74 → 13.82 | 888 → 896 → 848 → 896 | 1075 → 1092 → 1091 → 1078 | 834 → 834 → 807 → 807 | 10.97 → 10.76 → 10.77 → 10.90 |
| Final | 21.64 → 26.09 → 26.18 → 24.62 | 17.87 → 21.77 → 21.75 → 20.45 | 1162 → 1164 → 1157 → 1166 | 1660 → 1660 → 1665 → 1657 | 1240 → 1270 → 1219 → 1191 | 8.07 → 8.10 → 7.83 → 7.98 |
| Flare | 19.98 → 20.89 → 22.07 → 21.94 | 16.53 → 17.51 → 18.69 → 18.30 | 1177 → 1153 → 1158 → 1160 | 1656 → 1665 → 1661 → 1651 | 1238 → 1238 → 1205 → 1232 | 9.10 → 9.26 → 9.09 → 9.37 |
| Rollout | 17.38 → 21.41 → 19.98 → 17.56 | 14.92 → 17.72 → 16.52 → 14.57 | 1055 → 1048 → 1056 → 1061 | 1555 → 1555 → 1553 → 1551 | 973 → 1002 → 1048 → 949 | 5.77 → 5.88 → 5.90 → 5.86 |

¹ Approximation from mean phase FPS and mirror count between polls.

| Phase | Landscape ms | Mirror ms | Graphics median ms | Graphics p95 ms | Over 16.67 ms / samples |
| --- | ---: | ---: | ---: | ---: | ---: |
| Runway | 5.77 → 7.73 → 7.14 → 7.60 | 8.26 → 9.14 → 8.13 → 9.40 | 11.60 → 11.73 → 11.40 → 11.14 | 19.66 → 19.20 → 20.97 → 18.74 | 12/107 → 13/108 → 16/107 → 9/117 |
| Climb | 5.11 → 7.21 → 6.29 → 6.95 | 7.08 → 8.42 → 7.41 → 8.88 | 10.88 → 11.08 → 11.40 → 10.75 | 16.32 → 21.17 → 21.56 → 17.50 | 2/40 → 6/39 → 8/40 → 3/43 |
| Final | 8.59 → 10.68 → 8.78 → 9.76 | 8.52 → 9.24 → 8.06 → 9.24 | 13.50 → 14.42 → 14.55 → 13.89 | 22.54 → 24.12 → 21.95 → 23.92 | 13/52 → 15/51 → 13/49 → 12/53 |
| Flare | 7.37 → 9.99 → 9.14 → 9.11 | 8.59 → 9.37 → 8.45 → 9.57 | 10.68 → 11.66 → 11.73 → 11.01 | 21.23 → 23.53 → 25.17 → 17.96 | 2/15 → 4/15 → 3/15 → 2/15 |
| Rollout | 8.55 → 10.49 → 9.40 → 9.96 | 9.37 → 10.42 → 9.18 → 10.78 | 11.93 → 12.26 → 11.99 → 11.53 | 23.59 → 20.05 → 21.23 → 18.29 | 5/55 → 5/50 → 5/51 → 5/55 |

| Memory in MiB | Preflight after GC | Peak | Parked after GC |
| --- | ---: | ---: | ---: |
| heap | 279.89 → 278.26 → 279.23 → 279.67 | 485.82 → 468.25 → 472.75 → 482.64 | 295.14 → 289.03 → 287.64 → 289.56 |
| backing | 693.37 → 692.87 → 688.95 → 686.72 | 1148.77 → 986.85 → 1135.92 → 1118.67 | 745.09 → 740.57 → 740.54 → 739.30 |
| workerHeap | 62.38 → 45.19 → 39.19 → 65.41 | 84.15 → 59.08 → 67.19 → 65.41 | 32.03 → 54.44 → 31.85 → 31.18 |
| rendererRSS | 2417.17 → 1662.28 → 3264.23 → 2503.31 | 2565.86 → 2036.39 → 3395.97 → 2811.16 | 1469.78 → 1811.56 → 2064.33 → 2101.67 |
| gpuRSS | 1248.14 → 819.19 → 1190.92 → 1328.66 | 1259.14 → 840.42 → 1236.53 → 1337.91 | 353.22 → 413.31 → 520.05 → 581.59 |

| Phase | Cockpit FPS | Cockpit p95 ms | Transform ms | Object sync ms | Scene render ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Runway | 52.20 → 48.48 → 49.73 → 55.21 | 33.40 → 33.40 → 33.40 → 33.30 | 0.59 → 0.68 → 0.44 → 0.43 | 2.65 → 3.26 → 3.51 → 2.56 | 7.71 → 10.11 → 11.26 → 9.76 |
| Climb | 50.59 → 53.22 → 47.33 → 53.07 | 33.40 → 33.40 → 33.40 → 33.40 | 0.68 → 0.78 → 0.47 → 0.53 | 2.77 → 3.55 → 3.71 → 2.73 | 7.92 → 10.78 → 11.48 → 9.80 |
| Final | 43.00 → 46.55 → 41.02 → 44.52 | 33.40 → 33.40 → 33.40 → 33.40 | 0.70 → 0.73 → 0.41 → 0.48 | 3.44 → 4.05 → 4.17 → 3.30 | 12.68 → 15.53 → 16.34 → 15.49 |
| Flare | 50.97 → 55.42 → 47.39 → 53.21 | 33.40 → 33.30 → 33.40 → 33.30 | 0.60 → 0.67 → 0.41 → 0.43 | 3.12 → 3.53 → 3.85 → 2.94 | 11.58 → 12.61 → 13.49 → 13.90 |
| Rollout | 52.17 → 55.28 → 50.51 → 55.99 | 33.40 → 33.30 → 33.40 → 33.30 | 0.68 → 0.76 → 0.41 → 0.43 | 3.07 → 3.50 → 3.39 → 2.43 | 10.56 → 12.31 → 12.03 → 10.79 |

## Matched controls and interpretation

One further plain flight per build ran in ascending milestone order, immediately followed by four memory flights in reverse order. Power stayed on AC, lid open, thermal state fair at both ends. All eight landed with the same recorded outcome and no page exceptions. One sample per build in each order cannot establish statistical significance.

| Metric | M76 | M77 | M78 | M79 |
| --- | ---: | ---: | ---: | ---: |
| Runway FPS | 52.07 | 52.45 | 52.20 | 53.79 |
| Climb FPS | 50.35 | 50.26 | 51.31 | 51.26 |
| Chase final FPS | 40.07 | 38.98 | 39.61 | 40.12 |
| Flare FPS | 46.24 | 46.94 | 49.45 | 48.49 |
| Rollout FPS | 49.44 | 50.99 | 51.22 | 49.48 |
| Chase final p95 ms | 33.4 | 33.4 | 33.4 | 33.4 |
| Chase final gaps over 50 ms | 5 | 6 | 3 | 4 |
| Peak JS heap MiB | 440 | 448 | 436 | 425 |
| Peak backing storage MiB | 1003 | 1035 | 993 | 980 |
| Peak renderer RSS MiB | 2641 | 2408 | 2876 | 3005 |
| Peak GPU process RSS MiB | 1369 | 1079 | 1284 | 1329 |
| Parked JS heap after GC MiB | 316 | 290 | 294 | 289 |
| Parked backing storage after GC MiB | 749 | 744 | 742 | 743 |
| Parked renderer RSS after GC MiB | 1866 | 1650 | 1815 | 2195 |
| Parked GPU process RSS after GC MiB | 432 | 375 | 420 | 722 |

Object sync on final decreased by about 21% from M78. The CPU profile measured 1.30 ms less rendering work on final. Draw count and queue writes remained close to M78. The M79 GPU median improved but p95 increased. The M79 render-target probe used cloud sizes from 720 × 450 to 612 × 383 on final, versus 490 × 306 to 416 × 260 for M78. The graphics workload can change even with identical settings. The controlled final improved by 0.51 FPS over M78 and was within 0.05 FPS of M76. The matched flare and rollout were slower than M78. These data support a reduction in CPU synchronization work without a clear overall FPS win.

Retained JS heap and backing storage are close to M78. GPU process RSS after collection was higher in both M79 runs than in their M78 counterparts. Parked renderer RSS was also higher. The two flights cannot determine whether this is caching, unrelated process residency or a resource lifetime issue. Before expanding the path beyond Bjorli, track Babylon material, buffer, texture and bind-group lifetimes across repeated camera changes and aircraft resets. Profile the remaining scene submission cost, especially bindForSubMesh, writeBuffer and draw calls.

## Reproduction

Use Node 22 and the archived production bundles on ports 4277 (M76), 4278 (M77) and 4279 (M78). M76 is commit 1ce3343. M77–M79 are successive working-tree builds based on the same HEAD. Check the URL, deck inventory and submission flag in each raw flight. Reports and captures are ignored locally.

```sh
npm run build -- --outDir tmp/m79-production --emptyOutDir
node_modules/.bin/vite preview --outDir tmp/m79-production --host 127.0.0.1 --port 4280 --strictPort

# In another terminal
node --test tests/m7{4,5,6,7,8,9}*.test.mjs tests/babylon-*.test.mjs tests/as33me-*.test.mjs tests/as33-flight.test.mjs tests/lx-cockpit-interaction.test.mjs
npm run test:foundation
node scripts/audit-three-flight.mjs http://127.0.0.1:4280/
node scripts/m77-views.mjs --m79
node scripts/m78-controls.mjs --m79
for mode in pace gpu cpu memory timer pace queue cockpit; do M74_URL=http://127.0.0.1:4280/ node scripts/m74-flight.mjs "$mode" || exit 1; done
for port in 4277 4278 4279 4280; do M74_URL=http://127.0.0.1:$port/ node scripts/m74-flight.mjs pace || exit 1; done
for port in 4280 4279 4278 4277; do M74_URL=http://127.0.0.1:$port/ node scripts/m74-flight.mjs memory || exit 1; done

# Replace directories with those printed by the new runs in the same order
node scripts/m74-report.mjs tmp/m74-pace-7smpaf tmp/m74-gpu-Y1ei8G tmp/m74-cpu-dzv01y tmp/m74-memory-b180tZ tmp/m74-timer-pgZUgH tmp/m74-pace-sNtOMK tmp/m74-queue-nl3C3Q tmp/m74-cockpit-wkxoyd >tmp/m79-summary.json && node scripts/m75-compare.mjs --m79 tmp/m7{6,7,8,9}-summary.json >tmp/m79-tables.md
node scripts/m74-report.mjs tmp/m74-pace-L621Hw tmp/m74-pace-ZXPhKq tmp/m74-pace-DH6vnZ tmp/m74-pace-fLDWCK >tmp/m79-pace-controls.json
node scripts/m74-report.mjs tmp/m74-memory-lBFtkH tmp/m74-memory-IvuQpP tmp/m74-memory-oMFqOC tmp/m74-memory-1YDIkR >tmp/m79-memory-controls.json
```

Production bundling, 296 focused tests and 648 foundation checks passed with zero skips. Suites overlap. The new tests cover shared PBR identity, live colour and opacity, revisions, mirror overrides, grouped materials, geometry invalidation, empty draws, UV and texture changes, and disposal. Browser verification used the production M74 flight suite. The separate foundation WebGPU smoke test and extended endurance suite were not run.

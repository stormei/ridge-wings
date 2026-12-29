# M77 · First native AS 33 Me instrument-panel assembly

## Scope and ownership

The [M76 checkpoint](m76-rendering.md) is commit `1ce3343eed482bead803f67ccd49f3f3936954e5`. This pilot covers the explicitly selected AS 33 Me at Bjorli. Append `&m77=0` for the M76 bridge on the candidate build. The archived M76 production bundle is the independent reference.

[The new loader](../src/rendering/babylon/me-deck.js) reads a fixed selection of 71 rigid R2 fittings from the revision 15 flight GLB. These include instrument fascias, housings, sockets, washers, the glare hood and fasteners. It reuses the GLB parser's buffer views, decodes indices and vertex attributes directly, adds the existing contact and daylight bake, and builds one interleaved Babylon vertex stream per mesh. The 4,388 vertices and 5,366 triangles use the authored coordinates, normalized colors, UVs, normals and indices. The native module has no Three import. There is no additional download or asset export.

[Game setup](../src/app/game.js) prepares the assembly once after aircraft preparation. [The renderer](../src/rendering/babylon/renderer.js) registers it after the Me pass has its foreground and caster sets. During scene traversal the deck emits native entries in sibling order, bypassing the generic object sync and geometry library. Native meshes retain their material binding until source, version or environment changes. Only fixed materials are eligible. Bindings use the same camera-relative transform, main and motor mirror frusta, lighting, color, depth and shadow rules as the reference. Hidden meshes start each frame disabled. Changing foreground or disposing the renderer releases the assembly.

**Migration boundary.** The existing Three loader still constructs the original nodes, and they remain available for transforms, picking, pass metadata, shadow and color packing. A compatible M76 sibling batch can hide several originals and draw its merged proxy instead, especially in exterior views. Registration count is not a count of native draws. Only visible independent fittings use the new draw path. Preserving this behavior avoids displacing existing batches. The prototype that excluded native leaves from batching was discarded before measurement.

The original material converter, animations, pilot, moving needles, controls, live screens, glass, flight model, graphic presets and assets are unchanged. Unknown revisions, unsupported layouts, mismatching buffers and initialization failures retain the legacy route. Selected geometry is assumed immutable after preparation. Review the allowlist and tests on asset revisions. The pilot establishes native GPU resource ownership and leaves CPU scene duplication for a later migration.

## Bjorli profiles

Same [M74 protocol](m74-profiling.md) and phase definitions. Apple M5, 16 GiB, macOS 26.6.2, Chrome 159.0.8154.113 headless, WebGPU via Metal, 1440 × 900 scale 1, AC with lid open. Production AS 33 Me with M66 clouds, default adaptation. Cold start and takeoff, 12 seconds powered climb, reset to dry Runway 30 landing with a 10 kt right crosswind. Switch to chase 2.2 seconds into final except in the cockpit control. Each mode uses a fresh browser. The harness also records the registered deck inventory when saving each flight.

The archived M76 first plain flight stayed nominal and its pass profile changed to fair. M77 went from nominal to fair during its first plain flight. Remaining M77 series readings were fair at both ends. The table reports both runs. Thermal categories do not fix processor clocks. CPU and render columns are elapsed milliseconds. Draws are sparse samples. Writes and KiB are queue uploads per frame. Target times are rolling medians and the separate graphics probe samples every fifteenth callback. The whole-frame timer remained pending with zero samples. Do not add separate profiler measurements. Process RSS includes shared and reclaimable memory and cannot establish VRAM consumption.
M76 → M77. Each plain flight is shown separately.

| Phase | First FPS | Repeat FPS | First p95 ms | Repeat p95 ms | Gaps >50 ms, both runs |
| --- | ---: | ---: | ---: | ---: | ---: |
| Runway | 59.97 → 59.72 | 52.62 → 50.26 | 16.80 → 16.80 | 33.40 → 33.40 | 0 → 1 |
| Climb | 59.92 → 58.75 | 51.89 → 49.72 | 16.70 → 16.80 | 33.40 → 33.40 | 2 → 0 |
| Final | 50.78 → 47.05 | 40.58 → 38.40 | 33.40 → 33.40 | 33.40 → 33.40 | 3 → 13 |
| Flare | 57.60 → 53.41 | 48.79 → 48.05 | 16.80 → 33.30 | 33.40 → 33.40 | 0 → 0 |
| Rollout | 58.16 → 58.98 | 53.95 → 49.08 | 16.80 → 16.80 | 33.30 → 33.40 | 0 → 2 |

| Phase | CPU ms | Render ms | Draws | Writes | KiB | Mirror passes/s¹ |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Runway | 14.14 → 18.14 | 11.82 → 15.18 | 1001 → 897 | 1105 → 1110 | 645 → 663 | 7.58 → 7.59 |
| Climb | 15.67 → 20.46 | 12.21 → 16.33 | 888 → 896 | 1075 → 1092 | 834 → 834 | 10.97 → 10.76 |
| Final | 21.64 → 26.09 | 17.87 → 21.77 | 1162 → 1164 | 1660 → 1660 | 1240 → 1270 | 8.07 → 8.10 |
| Flare | 19.98 → 20.89 | 16.53 → 17.51 | 1177 → 1153 | 1656 → 1665 | 1238 → 1238 | 9.10 → 9.26 |
| Rollout | 17.38 → 21.41 | 14.92 → 17.72 | 1055 → 1048 | 1555 → 1555 | 973 → 1002 | 5.77 → 5.88 |

¹ Approximation from mean phase FPS and mirror count between polls.

| Phase | Landscape ms | Mirror ms | Graphics median ms | Graphics p95 ms | Over 16.67 ms / samples |
| --- | ---: | ---: | ---: | ---: | ---: |
| Runway | 5.77 → 7.73 | 8.26 → 9.14 | 11.60 → 11.73 | 19.66 → 19.20 | 12/107 → 13/108 |
| Climb | 5.11 → 7.21 | 7.08 → 8.42 | 10.88 → 11.08 | 16.32 → 21.17 | 2/40 → 6/39 |
| Final | 8.59 → 10.68 | 8.52 → 9.24 | 13.50 → 14.42 | 22.54 → 24.12 | 13/52 → 15/51 |
| Flare | 7.37 → 9.99 | 8.59 → 9.37 | 10.68 → 11.66 | 21.23 → 23.53 | 2/15 → 4/15 |
| Rollout | 8.55 → 10.49 | 9.37 → 10.42 | 11.93 → 12.26 | 23.59 → 20.05 | 5/55 → 5/50 |

| Memory in MiB | Preflight after GC | Peak | Parked after GC |
| --- | ---: | ---: | ---: |
| heap | 279.89 → 278.26 | 485.82 → 468.25 | 295.14 → 289.03 |
| backing | 693.37 → 692.87 | 1148.77 → 986.85 | 745.09 → 740.57 |
| workerHeap | 62.38 → 45.19 | 84.15 → 59.08 | 32.03 → 54.44 |
| rendererRSS | 2417.17 → 1662.28 | 2565.86 → 2036.39 | 1469.78 → 1811.56 |
| gpuRSS | 1248.14 → 819.19 | 1259.14 → 840.42 | 353.22 → 413.31 |

## Fresh controls

Six additional uninterrupted runs used the archived M76 bundle and final M77 build in order M76, M77, M77, M76, M76, M77. All reported fair thermal state on AC with the lid open. The table uses the median of each set of three, including the median of per-flight percentiles.

| Phase | M76 FPS | M77 FPS | p95 ms both | p99 ms both |
|---|---:|---:|---:|---:|
| Runway | 57.63 | 57.99 | 16.8 | 33.4 |
| Climb | 55.42 | 56.29 | 33.3 | 33.4 |
| Final | 42.76 | 44.03 | 33.4 | 50.0 |
| Flare | 51.71 | 52.02 | 33.4 | 33.4 |
| Rollout | 55.60 | 55.24 | 33.3 | 33.4 |

- Final pairs in M76 → M77 order were 44.71 → 43.78, 42.76 → 44.87 and 42.34 → 44.03 FPS. Median FPS rose about 3%. There were eight versus six gaps over 50 ms across the three finals. The difference changes sign, and reported frame-time percentiles match. This is consistent with similar performance. It does not establish a repeatable speedup.
- The archived series comparison was less favorable. Warm repeat final fell from 40.58 to 38.40 FPS and gaps over 50 ms rose from three to ten. The single cockpit-only control improved from 43.00 to 46.55 FPS with unchanged p95 of 33.4 ms. All eight M77 flights registered 71 parts and reached parking with no page exceptions. Three recorded aborted requests. The landing readout showed 56.9 kt, 1.0 m/s down, zero bounces and 246 m roll.
- The additional paired CPU flights ran M77 first. Final CPU elapsed time was 27.80 → 26.09 ms, rendering 23.00 → 21.69 ms, object sync 4.51 → 4.24 ms and scene render 16.04 → 15.69 ms in M76 → M77 order. Climb rendering increased from 16.08 to 16.63 ms. Even untouched physics and weather varied. These measurements differ substantially from the earlier M76 reference.
- On final the aircraft opaque and instrument color rolling GPU median went from 1.64 to 1.97 ms and cockpit depth stayed at 0.20 ms. The graphics samples included 10 of 52 reflection frames in M76 and 16 of 51 in M77. Their means were 20.31 → 21.25 ms. Other samples averaged 13.14 → 13.18 ms. Both graphics runs saw scales 1, 0.9 and 0.85 and cloud buffers from 720 × 450 down to 612 × 383. The sample mix and timing variability prevent attributing these changes solely to the panel.
- Peak JS heap and backing storage were lower. Parked worker heap and renderer and GPU process RSS after GC were higher. A single short memory flight cannot establish retention or overall savings.

## Reproduction

Node 22.12+ on the 22 line and Chrome. Keep M76 served on loopback port 4277 from its frozen production build. Serve the independent candidate on 4278. The checkout HEAD recorded by the runner does not distinguish uncommitted builds. Identify each flight by served URL and the saved `meNativeDeck` field.

```sh
npm run build -- --outDir tmp/m77-production
node_modules/.bin/vite preview --outDir tmp/m77-production --host 127.0.0.1 --port 4278 --strictPort
```

In another terminal run the series sequentially. Keep diagnostics, screenshots and headless tests separate from uninterrupted frame-rate runs.

```sh
for mode in pace gpu cpu memory timer pace queue cockpit; do
  M74_URL=http://127.0.0.1:4278/ node scripts/m74-flight.mjs "$mode" || break
done
# Supply the eight directories printed above in order to scripts/m74-report.mjs.
# Save stdout as tmp/m77-summary.json and use the archived M76 report.
node scripts/m75-compare.mjs --m77 tmp/m76-summary.json tmp/m77-summary.json
for port in 4277 4278 4278 4277 4277 4278; do
  M74_URL="http://127.0.0.1:$port/" node scripts/m74-flight.mjs pace || break
done
for port in 4278 4277; do
  M74_URL="http://127.0.0.1:$port/" node scripts/m74-flight.mjs cpu || break
done
node scripts/m77-views.mjs
for port in 4277 4278; do
  node scripts/audit-three-flight.mjs "http://127.0.0.1:$port/"
done
node --test tests/m7{4,5,6,7}*.test.mjs tests/babylon-*.test.mjs tests/as33me-v1-rendering.test.mjs tests/as33-flight.test.mjs tests/as33me-flight.test.mjs
npm run test:foundation
```

The build, 205 focused checks and 648 foundation checks passed, including water type checking. The suites overlap. The real GLB test compares all native vertex streams and indices with the M76 geometry conversion, checks traversal order through batching, hidden parent behavior, disposal and revision fallback. Production flights used the M74 harness. The generic foundation WebGPU smoke and long endurance checks were not run.

## Matched visual inspection

The production inspection compared the archived bundle, M77 and the M77 fallback in separate browser contexts. The probe only instruments the local response. Pilot, dashboard, LX9070, radio, switches, CU-34, wide cockpit and exterior were inspected at 1440 × 900 with paused simulation. The respective mean absolute RGB differences from M76 were 0.301, 0.367, 0.395, 0.384, 0.418, 0.199, 0.081 and 0.095 on a 0–255 scale. The 95th percentile was one channel level in all eight comparisons. The fallback itself varied by 0.015–0.687 across these views. Temporal histories and clouds were not locked.

All eight M77 samples had 19 active native meshes and no duplicate bridge entries for registered fittings. The comparison switch removed all native registrations. No obvious loss of fasteners, instrument surrounds, shadow detail, reflections or exterior geometry appeared in the captures. These checks cover a limited set of poses. They cannot prove equality at every instant or isolate each shadow and reflection pass.

## Live ownership diagnostic

The additional 120-frame probes measured 775 → 704 generic foreground calls per frame at cold start and 616 → 597 on chase final. Native calls filled the difference exactly (71 and 19 respectively). No registered fitting had a duplicate bridge entry in either sample. Total bridge entries on final were 1,208 → 1,137. Both scenes still had 1,376 Babylon meshes. The native path avoids conversion work and does not by itself reduce the number of meshes.

Summing the two foreground paths gave about 1.61 → 1.61 ms per frame at startup and 2.60 → 2.43 ms on final. Wrapping small functions introduces timing overhead. One fresh browser per build reported about 9.65 → 9.63 seconds from navigation to the setup completion marker including terrain and other loading. These are diagnostic samples only. Both builds emitted the existing launch-trim nonconvergence warning during the 58 kt reset. No flight-model changes were made.

**Decision.** Keep the pilot enabled for the tested location and variant. The next step is to give native Babylon ownership of the compatible merged fittings and reduce dependence on the original hierarchy for transform and picking data before expanding to animated assemblies.

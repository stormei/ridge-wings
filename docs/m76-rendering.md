# M76 · Bjorli rendering architecture

## Scope

M76 applies to Bjorli with the AS 33 Me. The pinned [M73 reference](../benchmarks/m74.json), [M75 capture policy](m75-rendering.md), aircraft assets, flight dynamics, forest density, dissolve ranges, shaders for visible trees and graphics presets are unchanged. Append `&m76=0` to disable both paths, or `&indirect=0` to keep the rigid prop cache alone.

- [Rigid prop selection](../src/scenery/bjorli/static-batches.js) identifies the opaque indexed, non-animated GLB leaves and batches from the parked models and buildings. The [geometry bridge](../src/rendering/babylon/geometry.js) reuses a successful full-range binding until the geometry, attribute identities or versions, index, vertex color use or draw range change. The [renderer](../src/rendering/babylon/renderer.js) compares the original double-precision pose before conversion so a stationary prop can keep its frozen Babylon transform. Ground corrections still move each holder. [Materials](../src/rendering/babylon/materials.js) reuse the converted surface until the source version or environment changes. This assumes fixed layouts and immutable material inputs on those GLBs. Mark the material dirty on edits and keep animated maps and mutable layouts outside this path.
- [Forest visibility](../src/rendering/babylon/forest-visibility.js) keeps up to 16 middle-distance pages of 2,048 stems in storage buffers. The existing CPU streamer owns selection, ground contact and arrivals. New and changed pages upload their live prefix. A workgroup per page filters stems using the union of the landscape and active water views with extra padding around the existing shader tests. A parallel prefix sum preserves order within a page. The GPU copies the compacted prefix into the existing instance stream and supplies the draw count through indexed indirect arguments. The original shader still applies fade, density and species logic. No readback during flight. Two 2 MiB storage buffers plus 880 bytes of configuration and arguments are allocated before driver overhead.
- Unsupported compute, an unready shader, unavailable camera, small pages and overflow use direct draws. Switching back restores CPU data before a direct draw. The implementation depends on Babylon's current render encoder, pass IDs and thin-instance layout. Recheck them on engine upgrades and before adding new cameras that render middle-distance trees.

## Measurement

[Same M74 flight procedure](m74-profiling.md). Apple M5, 16 GiB, macOS 26.6.2, headless Chrome 159.0.8154.113 WebGPU, AC, lid open, 1440 × 900, scale 1, M66 clouds. Fresh browser per production flight. JSBSim cold start, takeoff, 12 seconds powered climb, then reset to assisted dry Runway 30 landing in a 10 kt right crosswind. Chase from 2.2 seconds on final except the cockpit control. Adaptive quality remained enabled. Compare like modes only. M73 and M75 use archived eight-flight results. M76's first plain run started and ended at nominal thermal state, the pass profile went from nominal to fair, and the remaining runs and archived references were fair at both endpoints. Use the second plain run for the closer match. Power samples cannot control processor clocks or background activity.

CPU and render columns are elapsed milliseconds inside the instrumented flight loop. Draws are sparse samples. Writes and KiB are per-frame CPU queue uploads. Target times are delayed rolling medians in a separate flight. Graphics timestamps sample every fifteenth callback and omit work outside the graphics spans, including the initial compute dispatch and most uploads. Periodic work can alias. The whole-frame timer remained pending with zero samples. Chrome process RSS includes shared and reclaimable pages and does not measure dedicated VRAM. Peaks are sampled and columns overlap.

M73 → M75 → M76. Each plain flight is shown separately.

| Phase | First FPS | Repeat FPS | First p95 ms | Repeat p95 ms | Gaps >50 ms, both runs |
| --- | ---: | ---: | ---: | ---: | ---: |
| Runway | 46.44 → 52.99 → 59.97 | 47.74 → 45.98 → 52.62 | 33.40 → 33.40 → 16.80 | 33.40 → 33.40 → 33.40 | 8 → 7 → 0 |
| Climb | 45.84 → 47.77 → 59.92 | 46.66 → 45.89 → 51.89 | 33.40 → 33.40 → 16.70 | 33.40 → 33.40 → 33.40 | 4 → 0 → 2 |
| Final | 34.87 → 35.57 → 50.78 | 33.71 → 36.30 → 40.58 | 33.40 → 33.40 → 33.40 | 49.90 → 33.40 → 33.40 | 18 → 17 → 3 |
| Flare | 42.33 → 43.26 → 57.60 | 41.03 → 43.48 → 48.79 | 33.40 → 33.40 → 16.80 | 33.40 → 33.40 → 33.40 | 0 → 1 → 0 |
| Rollout | 46.77 → 46.80 → 58.16 | 46.60 → 47.27 → 53.95 | 33.40 → 33.40 → 16.80 | 33.40 → 33.40 → 33.30 | 0 → 0 → 0 |

| Phase | CPU ms | Render ms | Draws | Writes | KiB | Mirror passes/s¹ |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Runway | 20.88 → 19.01 → 14.14 | 17.55 → 15.83 → 11.82 | 957 → 893 → 1001 | 1158 → 1122 → 1105 | 2134 → 660 → 645 | 10.11 → 7.45 → 7.58 |
| Climb | 21.53 → 20.70 → 15.67 | 17.30 → 16.43 → 12.21 | 875 → 832 → 888 | 1085 → 1100 → 1075 | 2076 → 832 → 834 | 10.76 → 10.56 → 10.97 |
| Final | 28.62 → 29.12 → 21.64 | 24.20 → 23.91 → 17.87 | 1323 → 1128 → 1162 | 1834 → 1658 → 1660 | 4200 → 1267 → 1240 | 9.93 → 7.84 → 8.07 |
| Flare | 24.62 → 19.64 → 19.98 | 20.87 → 16.32 → 16.53 | 1340 → 1175 → 1177 | 1795 → 1654 → 1656 | 3998 → 1192 → 1238 | 10.55 → 8.68 → 9.10 |
| Rollout | 21.47 → 19.28 → 17.38 | 17.86 → 15.83 → 14.92 | 1063 → 1050 → 1055 | 1564 → 1552 → 1555 | 2982 → 980 → 973 | 9.93 → 5.74 → 5.77 |

¹ Approximation from mean phase FPS and mirror count between polls.

| Phase | Landscape ms | Mirror ms | Graphics median ms | Graphics p95 ms | Over 16.67 ms / samples |
| --- | ---: | ---: | ---: | ---: | ---: |
| Runway | 7.21 → 7.41 → 5.77 | 9.27 → 8.72 → 8.26 | 10.75 → 11.73 → 11.60 | 19.20 → 20.38 → 19.66 | 18/120 → 19/105 → 12/107 |
| Climb | 7.08 → 6.85 → 5.11 | 8.45 → 9.04 → 7.08 | 10.62 → 11.40 → 10.88 | 18.48 → 18.74 → 16.32 | 6/46 → 6/39 → 2/40 |
| Final | 10.19 → 9.86 → 8.59 | 9.04 → 8.39 → 8.52 | 12.26 → 14.94 → 13.50 | 21.23 → 22.09 → 22.54 | 9/52 → 17/42 → 13/52 |
| Flare | 9.54 → 8.00 → 7.37 | 9.34 → 8.39 → 8.59 | 9.63 → 11.60 → 10.68 | 21.82 → 22.15 → 21.23 | 2/14 → 4/14 → 2/15 |
| Rollout | 8.88 → 8.85 → 8.55 | 9.18 → 9.18 → 9.37 | 10.36 → 11.34 → 11.93 | 21.36 → 21.10 → 23.59 | 9/54 → 7/52 → 5/55 |

| Memory in MiB | Preflight after GC | Peak | Parked after GC |
| --- | ---: | ---: | ---: |
| heap | 282.71 → 278.86 → 279.89 | 482.43 → 425.55 → 485.82 | 286.87 → 289.52 → 295.14 |
| backing | 660.35 → 684.13 → 693.37 | 1042.90 → 945.54 → 1148.77 | 740.68 → 738.99 → 745.09 |
| workerHeap | 38.59 → 41.13 → 62.38 | 46.77 → 51.12 → 84.15 | 31.63 → 44.37 → 32.03 |
| rendererRSS | 3491.95 → 1695.95 → 2417.17 | 3857.14 → 1937.19 → 2565.86 | 2705.25 → 1237.86 → 1469.78 |
| gpuRSS | 1582.00 → 888.80 → 1248.14 | 1618.33 → 888.80 → 1259.14 | 986.27 → 284.66 → 353.22 |

## Interpretation

- Repeat final improved by 20.4% over M73 and 11.8% over M75. A separate back-to-back M75 → M76 control after the series stayed at fair on AC. FPS was 53.25 → 55.42 on the runway, 50.13 → 55.03 climbing, 38.95 → 43.06 on final (+10.5%), 47.35 → 50.77 in flare and 52.30 → 53.41 rolling out. Final p95 stayed at 33.4 ms and gaps over 50 ms went from five to six in that pair. The cockpit-only final measured 39.11 → 40.50 → 43.00 FPS across the three builds with p95 33.4 ms in all three. Frame pacing remains uneven. The cold first run is not a sustained 60 FPS result.
- On final the CPU profiler's median polled rolling means after the first 120 frames were 3.87 → 3.81 → 2.77 ms in object synchronization and 12.56 → 11.76 → 8.53 ms inside scene rendering. The M76 CPU flight reported 6–11 indirect pages. The number of sampled draws increased relative to M75. Filtering reduces work within a draw. These comparisons include adaptive scheduling, streaming and machine variability. They do not isolate the contribution of each change.
- Graphics median on final recovered some of M75's regression. The p95 worsened slightly. M76's ten sampled reflection frames averaged 20.31 ms and all exceeded 16.67 ms. Other sampled frames averaged 13.14 ms and three of 42 exceeded budget. All three graphics probes saw scales 1, 0.9 and 0.85. The smallest sampled cloud buffer on final was 612 × 383 for M73 and M76 and 416 × 260 for M75. More predictable reflection scheduling deserves further study.
- Peak JS heap, backing storage and process RSS rose versus M75. After GC at parking the M76 JS heap was 5.62 MiB above M75, and backing storage 6.10 MiB higher. The snapshot differences exceed the explicit compute allocations. This short test cannot establish a leak or long-term stability.
- All eight M76 flights completed with no reported page errors. Three flights recorded one to four aborted requests. The landing readouts agreed at 56.9 kt, 1.0 m/s down, zero bounces and 246 m roll.

## Reproduction

Use Node 22.12+ on the 22 line and Chrome. Keep the archived M73 and M75 bundles and reports separate as described in [M75](m75-rendering.md). Serve M76 from a third production directory. Git HEAD alone does not distinguish uncommitted builds.

```sh
npm run build -- --outDir tmp/m76-production
node_modules/.bin/vite preview --outDir tmp/m76-production --host 127.0.0.1 --port 4277 --strictPort
```

In another terminal, run each flight separately from tests, builds and captures.

```sh
for mode in pace gpu cpu memory timer pace queue cockpit; do
  M74_URL=http://127.0.0.1:4277/ node scripts/m74-flight.mjs "$mode" || break
done
# Pass the eight printed directories in order as arguments to scripts/m74-report.mjs.
# Save its stdout as tmp/m76-summary.json before comparing.
node scripts/m75-compare.mjs tmp/m74-summary.json tmp/m75-summary.json tmp/m76-summary.json
for port in 4276 4277; do
  M74_URL="http://127.0.0.1:$port/" node scripts/m74-flight.mjs pace
done
node scripts/m76-visibility.mjs http://127.0.0.1:4277/
node scripts/m11-views.mjs http://127.0.0.1:4277/ --m16 --candidate --views=runway,river,mirror,cockpit --motion
node scripts/m75-views.mjs http://127.0.0.1:4276/ http://127.0.0.1:4277/ --m76
node --test tests/m7{4,5,6}*.test.mjs tests/babylon-*.test.mjs tests/bjorli-airfield.test.mjs tests/m15-mirror.test.mjs tests/m16-surface.test.mjs tests/m17-optics.test.mjs
npm run test:foundation
npm run build
```

## Verification

The standalone Chrome WebGPU test checked actual indexed arguments and every output ID in two reordered synthetic pages, including dissolve boundaries and extended range. Main view counts were 1,280 and 86. Adding the reflection retained 1,536 and 103. A separate development probe observed indirect calls in Chrome. Production profiling used no readback of the visibility buffers.

Build, 205 focused checks and 648 foundation checks passed, including water type checking in the foundation command. The suites overlap. After profiling, a guard for material library callers that omit the object was added and tested in the final build. The flight renderer always supplies the object. Generic foundation WebGPU smoke and long endurance were not run.

All four standard views settled at seven terrain levels and zero fallback tiles. Compared with M75, mean absolute RGB differences on a 0–255 scale were 1.25 for the runway, 1.96 and 1.70 for the river, 0.64 for the cockpit and 16.02 for the lake close-up. Ripple phases visibly differed. Against M73 the same differences were 1.40, 1.74, 1.54, 1.25 and 17.87. Matched M75 → M76 apron and hangar captures differed by 0.79 and 0.56. Start and end of the 121-pose approach differed by 0.12 and 2.00. Parked gliders, hangar detail, tree lines, ground shadows, shoreline and cockpit instruments remained visible. Paused views and replay endpoints cannot exclude transient artifacts on every turn. Water, weather and temporal histories were not synchronized.

# M83 · Rendering consistency and scenery streaming

M83 builds on [M82](m82-geographic-flight.md) at cbcd047. The normal renderer selection, reflection resolution, cadence, reprojection thresholds, adaptive resolution policy, scenery distances, aircraft assets, flight model and 120 Hz integration are unchanged.

## Changes

* During a Bjorli arrival, prepare the apron below 13.2 km when the terrain is available, then set up the forest below 12.1 km. Both stay under the hidden arrival root. The existing visibility thresholds and the fallback for direct entries remain in effect.
* Molde now uses the existing terrain cover worker's incremental path. Movement copies the overlapping raw photography and refreshes changed feathered edges. The 48 MiB idle canvas pool is bounded. The old source stays owned by the displayed ring until publication. This avoids allocating a full new raw canvas on every shift when a matching one is available.
* A water mask revision at an unchanged ring anchor can reuse the current source, display image and land-cover sample in Molde and Bjorli. The mesh and elevations still rebuild. A resident Bjorli mesh keeps its atlas without a new image upload in this case. Forced loads, previews and pending fallback repairs stay on the existing path.
* For uncached Molde zoom 19 and 20 imagery, one ArcGIS tilemap request covers a 16 × 16 block. Up to 64 block promises are retained. Only an explicit zero in a valid, correctly positioned response skips a native network request. It uses the same parent quadrant as a 404. A timeout, bad response or adjusted block falls back to requesting native imagery. An incorrect provider mask can still affect which tile is selected.
* The reflection selector intersects vertical columns with the four clip side planes before querying lake and channel elevations. It keeps the original sample positions, order, exact point test, margin and weights. The render target keeps its observed list and clears references at the end of each pass. The 60-pose test used 18,073 of 54,720 column lookups and retained all 44,373 visible point checks across six heights. This is a geometric fixture, not a GPU timing.

## Protocol

The crossing uses the default renderer in an isolated test build. It starts airborne at 3,900 m MSL above Molde, with zero wind, ridge and turbulence controls and M66 clouds. The pilot uses flight controls only. It crosses Bjorli in chase view. Captures and polling continue during flight, with no forced garbage collection. M82 ran at 4×, M83 at 1×. Compare streaming behaviour and coverage. Frame times and raw stall counts have different workloads and observation durations. M81 has no matching crossing.

The Bjorli flights follow the [M74 plan](../benchmarks/m74.json) on the AS 33 Me at 1440 × 900, DPR 1. The M81 flag stays enabled for all three builds here to reproduce M82 profiling. M81 predates the integrated airfield and its adaptive policy. The archived M81 and M82 series and new M83 series use separate flights for pace, pass timings, CPU, memory, whole-frame timing, repeat pace, graphics timestamps and cockpit. Additional same-session plain flights use the original production bundles. They include takeoff, climb, a reset to final, a camera switch, landing and parking.

## Continuous crossing

**Passed.** Chrome 159.0.8154.113, Apple M5, 16 GiB, macOS 26.6.2, Metal WebGPU, 1440 × 900, AC and lid open. Thermal state was fair at both ends. The AS 33 Me covered 75.60 km in 2,066.91 simulated seconds over 2,068.62 wall seconds. The 248,029 fixed steps brought it to within 0.59 m horizontally of the reference before continuing past the field. Minimum simulated clearance was 503.48 m. Maximum horizontal movement was 1.87 m per rendered frame.

| Measurement | M82 at 4× | M83 at 1× |
| --- | ---: | ---: |
| Rendered frames | 28,857 | 122,575 |
| Average FPS | 55.63 | 59.25 |
| Frame p95 / p99 ms | 33.3 / 33.4 | 16.8 / 33.2 |
| FPS inside 5 km | 44.80 | 54.64 |
| 1% low FPS inside 5 km | 10.59 | 15.70 |
| Gaps over 50 ms inside 5 km | 9 of 1,800 | 50 of 8,379 |
| All gaps over 50 ms | 27 | 73 |
| Worst gap ms | 550.0 | 466.7 |
| ArcGIS request failures observed | 256 | 0 |
| First resident / visible / detail km | 13.86 / 10.83 / 4.85 | 13.86 / 10.92 / 4.93 |
| Grounded buildings and full lighting inside 5 km | 38/38 | 150/150 |
| Sampled coverage misses | 0/509 | 0/2,047 |
| Water tiles loaded / evicted / final | 21 / 12 / 9 | 26 / 17 / 9 |
| Heap peak / last MiB | 420 / 326 | 503 / 383 |
| Backing storage peak / last MiB | 1,520 / 1,317 | 1,639 / 1,577 |
| Renderer RSS peak / last MiB | 2,566 / 1,656 | 2,774 / 1,775 |
| GPU process RSS peak / last MiB | 1,118 / 301 | 1,191 / 391 |

The approach still had 5.0 gaps over 50 ms per thousand frames for M82 and 6.0 for M83. The largest M83 gap was near 4.1 km, with another 216.6 ms near first visibility at 10.9 km. The sample distances are approximate. The capture cannot isolate the causes. Memory readings are process samples, not dedicated VRAM. The higher peaks warrant further investigation, especially backing storage. One crossing does not establish a leak.

All 30 availability masks returned usable data. They identified 2,272 absent child requests, including repeat lookups. These counts are neither distinct tile counts nor a measured reduction of 2,272 failures. Parent imagery still covers missing native tiles. There were no browser request failures, page errors, pipeline failures or shoreline update errors. Coverage tests check bounds. Visual inspection of the fjord, mountains and final approach showed the river and runway in the expected locations without visible terrain gaps. The flights differ in timing and cloud positions.

The cover worker completed 356 jobs, 345 partially. It reused canvases 237 times, skipped feathering 1,152,037,152 pixels in aggregate and had no main-thread fallback jobs. Four mask revisions reused the full photo. These are work counters, not measured time savings.

An earlier 1× development run before the mirror list correction and staggered apron and forest setup reached 57.92 FPS overall and 47.44 FPS inside 5 km. Its first visibility gap reached 266.7 ms and its worst gap near 4.1 km reached 383.4 ms. These exploratory observations suggest checking the first visible facility draws near the 4,500 m apron threshold. Neither run isolates a single change.

## Bjorli profiling

All eight accepted flights reached parking with no page errors or failed pipelines. The GPU pass and CPU flights each had two aborted requests. The other six had none. All power checkpoints were on AC with the lid open and thermal state fair. An earlier prototype modified the Babylon render list via observed array methods. This triggered scene-wide lighting invalidation. Its incomplete series is excluded. The corrected code writes indices and resets length, with a NullEngine regression check for list lifetime and zero light invalidations.

The archived series includes a slow first M82 flight. M83 had ten long gaps across both plain finals, eight during the first three seconds. CPU and render are per-frame instrumented wall times. Final CPU-run terrain scales were 1.00–0.85 for M81, 0.76 for M82, and 1.00–0.80 for M83. Cloud targets also varied. This prevents attributing the full difference to code changes. The simulation used the same adaptive settings as M82.

Buffer writes and KiB are per frame. The GPU pass columns give the last rolling medians. The separate graphics measurements use submission timestamps. The whole-frame timer again produced no valid samples. The pass medians cannot be added. Final graphics p95 improved, but the median rose slightly against M82 and the reflection pass remained expensive. Heap and backing storage peaks fell in this series. Parked renderer and GPU process RSS after GC were higher. No persistent memory improvement is established.

M81 → M82 → M83. Each plain flight is shown separately.

| Phase | First FPS | Repeat FPS | First p95 ms | Repeat p95 ms | Gaps >50 ms, both runs |
| --- | ---: | ---: | ---: | ---: | ---: |
| Runway | 42.29 → 59.26 → 59.91 | 41.61 → 52.72 → 59.14 | 33.40 → 16.80 → 16.80 | 33.40 → 33.40 → 16.80 | 14 → 7 → 0 |
| Climb | 41.52 → 50.77 → 59.76 | 41.16 → 50.26 → 57.51 | 33.40 → 33.40 → 16.70 | 33.40 → 33.40 → 16.80 | 14 → 6 → 0 |
| Final | 30.55 → 23.42 → 53.53 | 33.37 → 42.91 → 46.01 | 50.00 → 66.70 → 33.30 | 50.00 → 33.40 → 33.40 | 45 → 81 → 10 |
| Flare | 41.57 → 28.24 → 58.27 | 42.05 → 50.77 → 55.86 | 33.40 → 50.00 → 16.80 | 33.40 → 33.40 → 33.30 | 0 → 4 → 0 |
| Rollout | 43.53 → 19.77 → 59.68 | 42.78 → 52.88 → 57.51 | 33.40 → 83.20 → 16.70 | 33.40 → 33.40 → 16.80 | 5 → 132 → 0 |

| Phase | CPU ms | Render ms | Draws | Writes | KiB | Mirror passes/s¹ |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Runway | 25.74 → 18.99 → 11.70 | 21.07 → 15.37 → 9.44 | 911 → 857 → 885 | 1103 → 1059 → 1052 | 675 → 579 → 578 | 7.30 → 7.52 → 7.71 |
| Climb | 26.77 → 19.16 → 13.01 | 20.66 → 14.91 → 9.94 | 889 → 859 → 958 | 1078 → 1062 → 1056 | 831 → 648 → 686 | 10.41 → 11.00 → 11.10 |
| Final | 35.47 → 22.37 → 19.38 | 28.46 → 17.94 → 15.16 | 1170 → 1057 → 1079 | 1580 → 1502 → 1491 | 1233 → 1005 → 1009 | 7.74 → 7.99 → 8.18 |
| Flare | — → 16.89 → 15.36 | — → 13.57 → 12.46 | 1162 → 1057 → 1060 | 1581 → 1504 → 1500 | 1114 → 990 → 977 | 8.52 → 9.41 → 9.10 |
| Rollout | 23.16 → 18.10 → 13.99 | 18.95 → 14.53 → 11.90 | 1035 → 1038 → 1046 | 1480 → 1479 → 1480 | 952 → 867 → 902 | 5.77 → 5.95 → 5.83 |

¹ Approximation from mean phase FPS and mirror count between polls.

| Phase | Landscape ms | Mirror ms | Graphics median ms | Graphics p95 ms | Over 16.67 ms / samples |
| --- | ---: | ---: | ---: | ---: | ---: |
| Runway | 6.82 → 5.67 → 7.11 | 7.96 → 8.75 → 10.55 | 12.39 → 11.27 → 11.34 | 21.89 → 19.53 → 19.59 | 16/91 → 14/116 → 16/127 |
| Climb | 6.49 → 5.77 → 7.01 | 7.34 → 8.16 → 9.96 | 13.70 → 11.14 → 10.68 | 23.66 → 19.00 → 18.22 | 12/31 → 4/41 → 5/47 |
| Final | 9.90 → 10.35 → 9.37 | 7.05 → 9.14 → 9.57 | 14.03 → 12.45 → 12.58 | 22.68 → 22.22 → 19.86 | 11/44 → 14/59 → 11/63 |
| Flare | 8.19 → 7.93 → 8.81 | 7.01 → 9.18 → 9.60 | 11.80 → 10.22 → 9.83 | 20.97 → 20.51 → 17.63 | 2/11 → 1/17 → 1/18 |
| Rollout | 9.50 → 10.09 → 10.81 | 8.00 → 10.98 → 11.63 | 12.32 → 11.40 → 9.70 | 20.45 → 16.91 → 17.56 | 5/44 → 3/55 → 5/61 |

| Memory in MiB | Preflight after GC | Peak | Parked after GC |
| --- | ---: | ---: | ---: |
| heap | 279.01 → 266.83 → 267.98 | 472.07 → 468.15 → 405.10 | 290.02 → 278.10 → 278.89 |
| backing | 670.17 → 679.36 → 684.18 | 1067.96 → 1044.14 → 891.97 | 733.24 → 725.11 → 732.97 |
| workerHeap | 53.65 → 52.64 → 64.32 | 57.27 → 70.13 → 65.09 | 45.03 → 49.39 → 30.88 |
| rendererRSS | 2362.64 → 2966.50 → 2855.63 | 2553.78 → 3105.22 → 3076.25 | 1574.33 → 1409.00 → 2219.84 |
| gpuRSS | 1305.05 → 1150.09 → 1026.48 | 1340.09 → 1238.86 → 1029.48 | 365.00 → 322.42 → 885.86 |

| Phase | Cockpit FPS | Cockpit p95 ms | Transform ms | Object sync ms | Scene render ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Runway | 38.19 → 54.11 → 58.86 | 33.40 → 33.30 → 16.80 | 0.70 → 0.40 → 0.26 | 3.80 → 2.81 → 1.75 | 14.85 → 11.05 → 6.76 |
| Climb | 36.81 → 53.36 → 57.21 | 49.90 → 33.30 → 16.80 | 0.67 → 0.43 → 0.25 | 3.91 → 2.72 → 1.82 | 14.49 → 10.70 → 7.06 |
| Final | 31.83 → 48.29 → 52.25 | 50.10 → 33.40 → 33.30 | 0.73 → 0.38 → 0.31 | 5.12 → 3.05 → 2.50 | 21.56 → 13.65 → 11.58 |
| Flare | 41.46 → 57.63 → 59.13 | 33.40 → 16.80 → 16.80 | 0.48 → 0.38 → 0.26 | 3.53 → 2.62 → 2.19 | 15.06 → 11.06 → 10.18 |
| Rollout | 42.64 → 58.08 → 59.37 | 33.40 → 16.80 → 16.80 | 0.54 → 0.31 → 0.26 | 3.26 → 2.44 → 1.96 | 13.86 → 10.97 → 9.19 |

## Fresh Bjorli controls

Each cell lists M81 → M82 → M83, regardless of execution order. Chrome ran all six flights on AC with the lid open and fair thermal readings. One aborted request occurred on the forward M83 flight. The [M81](m81-rendering.md) and [M82](m82-geographic-flight.md) controls used the preserved production builds served on 4282 and 4288 respectively.

The average of the two independent phase FPS readings on final was 45.86, 46.62 and 47.05. The order reversed which build led. The two finals per build had 8, 12 and 13 gaps over 50 ms in total. After the first three seconds there were 1, 5 and 3. The evidence supports a reduction in redundant streaming work. It does not establish a repeatable overall pacing improvement. The largest remaining issues are the first visible facility draws on arrival, the reset and camera transition on final, and GPU reflection cost.

### Forward order

| Phase | FPS | p95 ms | 1% low FPS | Gaps over 50 ms |
| --- | ---: | ---: | ---: | ---: |
| Runway | 58.33 → 58.77 → 58.70 | 16.80 → 16.80 → 16.80 | 27.76 → 28.55 → 27.87 | 0 → 1 → 0 |
| Climb | 58.05 → 55.86 → 56.76 | 16.80 → 33.30 → 33.20 | 28.19 → 26.62 → 26.22 | 0 → 0 → 0 |
| Final | 46.11 → 46.97 → 45.83 | 33.40 → 33.40 → 33.40 | 18.75 → 17.64 → 15.38 | 3 → 5 → 9 |
| Final after 3 s | 47.16 → 48.73 → 47.47 | 33.40 → 33.40 → 33.40 | 24.52 → 21.57 → 19.99 | 0 → 2 → 3 |
| Flare | 53.85 → 52.78 → 56.33 | 33.30 → 33.30 → 33.30 | 29.94 → 29.94 → 25.71 | 0 → 0 → 0 |
| Rollout | 57.39 → 58.60 → 56.99 | 16.80 → 16.80 → 16.80 | 29.94 → 29.95 → 25.69 | 0 → 0 → 0 |

### Reverse order

| Phase | FPS | p95 ms | 1% low FPS | Gaps over 50 ms |
| --- | ---: | ---: | ---: | ---: |
| Runway | 58.34 → 58.67 → 59.51 | 16.80 → 16.80 → 16.80 | 27.11 → 28.48 → 33.31 | 0 → 0 → 0 |
| Climb | 57.27 → 57.11 → 59.36 | 16.80 → 16.80 → 16.80 | 26.22 → 27.95 → 30.00 | 0 → 0 → 0 |
| Final | 45.61 → 46.27 → 48.28 | 33.40 → 33.40 → 33.40 | 19.35 → 17.14 → 18.18 | 5 → 7 → 4 |
| Final after 3 s | 46.28 → 47.23 → 49.71 | 33.40 → 33.40 → 33.40 | 23.98 → 19.28 → 23.47 | 1 → 3 → 0 |
| Flare | 53.29 → 55.54 → 57.80 | 33.30 → 33.30 → 16.80 | 29.94 → 22.49 → 29.94 | 0 → 0 → 0 |
| Rollout | 57.01 → 57.91 → 58.54 | 33.30 → 16.80 → 16.80 | 29.94 → 28.51 → 28.52 | 0 → 1 → 0 |

## Reproduction

Use Node 22, Chrome with WebGPU and separate directories for each build. Run each timed flight in isolation. Keep the older build directories intact. Use the saved M81 and M82 summaries with the same mode order. Local captures and profiles stay under ignored storage.

```sh
npm run build -- --outDir tmp/m83-final
node_modules/.bin/vite preview --outDir tmp/m83-final --host 127.0.0.1 --port 4291 --strictPort
# Run the following in a separate terminal.
mkdir -p tmp/m83final
for mode in pace gpu cpu memory timer pace queue cockpit; do
  M81=1 M74_URL=http://127.0.0.1:4291/ node scripts/m74-flight.mjs "$mode" || break
done
# Supply the eight printed capture directories as positional arguments, in order.
node scripts/m74-report.mjs "$@" >tmp/m83final/summary.json
node scripts/m75-compare.mjs --m83 tmp/m81-summary.json tmp/m82/summary.json tmp/m83final/summary.json
# With both old previews running, run the crossing between the forward and reverse controls to match this session.
for port in 4282 4288 4291; do
  M81=1 M74_URL="http://127.0.0.1:$port/" node scripts/m74-flight.mjs pace || break
done
M82_RATE=1 node scripts/m82-endurance.mjs
# Set ROUTE_DIR to the directory printed at startup.
node scripts/m82-route-report.mjs "$ROUTE_DIR"
for port in 4291 4288 4282; do
  M81=1 M74_URL="http://127.0.0.1:$port/" node scripts/m74-flight.mjs pace || break
done
node --test tests/m83-streaming.test.mjs tests/m15-mirror.test.mjs tests/scenery-regions.test.mjs tests/terrain-cover-shift.test.mjs tests/swiss-scenery.test.mjs
npm run test:foundation
npm run typecheck:water
npm run test:water
```

The production build, 445 focused tests, 651 foundation checks, water type check and 42 water tests passed. The suites overlap and reported zero skips. The browser checks above were separate from the headless foundation run.

For visual validation run `npm run dev`, open `/tests/terrain-cover-validation.html` and run `node scripts/check-scenery-arrival.mjs` against the dev server. The Chrome pixel fixture passed with a maximum channel difference of one for shifted images and zero for the standalone feather comparison. The separate 1280 × 800 view check from Molde passed at inbound, overhead, apron and runway positions. The approach showed the hangar, clubhouse, equipment, windsock and runway markings. The airfield registration cleared at 20 km. This check uses camera jumps and is excluded from timing measurements.

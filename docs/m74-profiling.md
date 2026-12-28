# M74 · Bjorli flight profiling

**Start with render submission on approach and the water reflection pass.** Final averaged 33.71–34.87 FPS in the M73 exercise. The profiled flight loop spent 24.21 of 28.62 ms rendering. The two largest measured GPU targets were the main landscape and the intermittent reflection. A rewrite of flight physics would leave nearly all measured main-thread cost in place.

## Frozen reference

[The flight plan](../benchmarks/m74.json) pins M73 at `1a2781ff855b12898192151754db0a0743d06643` and records the source, aircraft, public data and lockfile Git object IDs. This revision includes the M73 grass, adaptive forest and windsock. M74 adds external measurement tools only. No changes to runtime, shaders, assets, physics or quality defaults. The M73 script's `--baseline` flag disables M73 and is inappropriate here.

Apple M5, 16 GiB, macOS 26.6.2, Chrome 159.0.8154.113 headless WebGPU, Node 22.23.5, production Vite build. Fresh Chrome profile per flight, 1440 × 900 at device scale 1, default adaptive settings, M66 clouds. Keep AC connected and the lid open. The recorder saves the power and thermal state at each end.

The script flies the production AS 33 Me at Bjorli through the visible instructor controls. Cold start, assisted electric launch, cockpit runway roll and about 12 seconds of powered climb. Reset, assisted dry Runway 30 final with a 10 kt right crosswind, chase view after 2.2 seconds, flare, braking and stop. Both segments run JSBSim. The reset separates two exercises. No camera replay or position injection. These short local flights cannot establish regional streaming, endurance, steady-state memory growth or 1080p performance.

## Reproduction

From the M74 workspace, use Node 22.12+ on the Node 22 line and installed Chrome. Build a fresh directory and leave the server running while collecting. To repeat after runtime changes, build from the pinned M73 revision in a separate checkout and use the M74 tools from this workspace. The revision in the capture identifies the runner checkout. Verify the served build separately.

```sh
npm ci
npm run build -- --outDir tmp/m74-production
node_modules/.bin/vite preview --outDir tmp/m74-production --port 4274 --strictPort --host 127.0.0.1
```

In another terminal, run sequentially. M74_URL can override the server root. Use the printed directories under ignored tmp for the report. Keep raw profiles local.

```sh
for mode in pace gpu cpu memory timer pace queue cockpit; do
  node scripts/m74-flight.mjs "$mode" || break
done
node scripts/m74-report.mjs tmp/m74-pace-EXAMPLE
node --test tests/m74-profile.test.mjs tests/flight-performance.test.mjs
npm run test:foundation
```

## Reading the captures

- **pace** records consecutive animation callback timestamps within each displayed phase. FPS equals interval count divided by elapsed seconds. The 1% low is the reciprocal of the mean slowest 1% of intervals. Callbacks do not measure display presentation or input latency. Phase boundaries and the reset are excluded. The recorder looks up the current instructor element every frame because reset replaces it.
- **cpu** uses V8 main-thread sampling at a requested 1 ms interval and the existing flight and pass profilers. Frame CPU values measure elapsed JS and render submission time including any waiting. Physics includes weather. The renderer stage estimates difference cumulative rounded means published every 60 frames. They can include part of the preceding phase. Target timings nest within scene rendering. Never sum them with their parent. V8 self samples cover the whole exercise including preflight and reset.
- **gpu** enables continuous Babylon target timestamps. Each reported median covers up to the last 120 successful samples for that target. Counts advance asynchronously, so sparse targets may include previous phases. Targets do not cover every GPU operation. Their medians cannot be summed into a frame time.
- **timer** uses the existing intermittent whole-frame GPU observer separately. It reports an exponential moving average with 20% weight for each new sample. In this run the status remained pending with zero samples. No whole-frame measurement is available from this observer.
- **queue** attaches timestamp pairs directly to graphics passes on every fifteenth callback, with a single asynchronous readback per sampled command encoder. The report takes the first pass start through the last pass end per encoder and sums those spans per callback. It excludes work before and after the graphics passes, including most queue uploads. Overlap, scheduling and waits within a span can affect these timings.
- **memory** samples Chrome DevTools Protocol heaps and process counters, macOS RSS, Babylon cache diagnostics and WebGPU queue traffic. It forces page collection only before the launch sequence and after parking. Worker heaps remain uncollected. RSS can include shared pages. GPU process RSS does not measure VRAM. Cache estimates are logical RGBA8 equivalents excluding padding and transient allocations. The buffer counter measures API payloads, excluding texture uploads and mapped writes.
- Diagnostic modes poll at approximately 500 ms. The CPU report skips the first 120 rendered frames of each phase and deduplicates 120-frame publications. Short phases may have no complete publication. Adaptive rendering and profiler overhead can change the workload. Compare pacing only between plain controls.

## Uninterrupted timing controls

Two independent plain production runs, bracketing the CPU, pass, memory and built-in timer diagnostics. Entries show first / repeat. Both runs recorded AC power, open lid and macOS thermal state fair at start and finish. The two overlapping pilot runs were discarded. Reset replaced the instructor element and invalidated their phase labels. All reported controls passed phase and landing checks.

| Phase | FPS | 1% low FPS | p95 ms | p99 ms | Worst ms | Gaps >50 ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Runway | 46.44 / 47.74 | 18.11 / 19.59 | 33.4 / 33.4 | 50 / 50 | 66.7 / 66.7 | 6 / 2 |
| Climb | 45.84 / 46.66 | 19.99 / 17.99 | 33.4 / 33.4 | 33.5 / 50 | 66.8 / 66.8 | 1 / 3 |
| Final | 34.87 / 33.71 | 14.54 / 12.72 | 33.4 / 49.9 | 50.1 / 66.7 | 83.4 / 100 | 9 / 9 |
| Flare | 42.33 / 41.03 | 20.04 / 23.98 | 33.4 / 33.4 | 49.9 / 33.4 | 49.9 / 50 | 0 / 0 |
| Rollout | 46.77 / 46.60 | 26.62 / 28.19 | 33.4 / 33.4 | 33.4 / 33.4 | 50 / 50 | 0 / 0 |

Final had 475 of 706 and 480 of 682 intervals above 20 ms. The 95th percentile straddles a display interval boundary, so both the counts and the percentiles matter. Each landing recorded 56.9 kt IAS, zero bounces and 246 m roll. No page exceptions or HTTP error responses were recorded in the controls. Chrome reported six cancelled requests in the first and none in the repeat. The captures do not identify their causes.

### Cockpit-only comparison

The additional `cockpit` run follows the same launch and landing without pressing C on final. Runway and climb remained close to the controls at 47.84 and 46.85 FPS. Final rose to 39.11 FPS with 33.4 ms p95, 50.1 ms p99, 83.3 ms worst and nine gaps over 50 ms. Flare and rollout reached 47.43 and 49.45 FPS. This one additional flight suggests that camera choice contributes to the slowdown. Even in the cockpit final was slower than climb. The main CPU and GPU breakdowns above the runway include the chase camera transition, so do not apply those costs directly to cockpit-only landing.

Excluding the first three seconds of final, which include settling after reset and the camera change in the controls, the chase runs still averaged 35.90 and 34.83 FPS. The cockpit averaged 40.33 FPS. Gaps above 50 ms dropped to three, five and three respectively. Separate exercise startup latency from sustained approach cost when testing fixes.

## Main-thread cost

Mean elapsed milliseconds in the CPU run. Draws are sampled every 60 renderer frames. Scene and sync are parts of rendering, measured on slightly different boundaries from the 120-frame CPU windows.

| Phase | Windows | Flight loop | Render | Physics + weather | Scene render | Object sync | Draws |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Runway | 12 | 20.88 | 17.55 | 0.39 | 11.66 | 3.76 | 957 |
| Climb | 3 | 21.53 | 17.31 | 0.42 | 11.14 | 3.71 | 875 |
| Final | 4 | 28.62 | 24.21 | 0.47 | 17.48 | 4.61 | 1,323 |
| Flare | 1 | 24.62 | 20.87 | 0.42 | 15.61 | 4.15 | 1,340 |
| Rollout | 5 | 21.47 | 17.86 | 0.38 | 12.62 | 3.60 | 1,063 |

On final, the draw count was 51% above powered climb and scene rendering rose by 6.34 ms. The [visible object traversal](../src/rendering/babylon/renderer.js) is material at 4.61 ms. Matrix transforms added 0.93 ms and list maintenance 0.32 ms. Even eliminating all three would leave a substantial gap to 16.67 ms. Physics plus weather took under half a millisecond in all five window averages.

Of 74,239 main-thread V8 samples, 5,315 (7.2%) landed in `writeBuffer`. Following callers past `setRawData` and `setSubData` traced 3,841 of those to Babylon's `_updateOwnerKeyed` uniform path, 645 to `updateUniformBuffer` and 603 to `updateDynamicVertexBuffer`. Other prominent self counts included `bindForSubMesh` (2,957), `_draw` (2,470), `_updateOwnerKeyed` (2,284), and `syncObject` (1,861). Garbage collection accounted for 394 samples (0.53%). Self counts aggregate same-named functions and are not predicted savings.

## GPU pass costs

End-of-phase rolling medians in ms, with fresh timing publications in parentheses. Sparse targets carry history across phases. The lake reflection only runs on selected frames. The separate cumulus pass covers part of the atmosphere work.

| Phase | Landscape and clouds | Lake reflection | Cumulus motion |
| --- | ---: | ---: | ---: |
| Runway | 7.21 (1175) | 9.27 (268) | 0.07 (1148) |
| Climb | 7.08 (386) | 8.45 (97) | 0.13 (379) |
| Final | 10.19 (515) | 9.04 (165) | 0.07 (505) |
| Flare | 9.54 (107) | 9.34 (29) | 0.07 (107) |
| Rollout | 8.88 (604) | 9.18 (143) | 0.07 (603) |

The [lake pass](../src/rendering/babylon/lake-mirror.js) renders another view of terrain, trees and sky. It is a strong candidate for intermittent GPU pressure. These asynchronous timestamps cannot identify which individual missed frames it caused. The cockpit opaque and instrument colour pass was 1.97 ms on runway and 2.23 ms in climb. Final crossed from cockpit to chase and render scale fell from 1.0 to 0.85. Cloud resolution began at 490 × 306 on the GPU run versus 720 × 450 in the CPU run, ending at 416 × 260 in both. Continuous GPU instrumentation ran at 39.6 FPS on runway and 32.4 on final. Keep this separate from baseline pacing.

## Queue traffic and memory

Independent memory run, 47 checkpoints including eight or nine workers per checkpoint. The measured climb passed from 5 to 44 m AGL at 3,000 rpm. Final descended from 45 to 8 m AGL with the motor stopped. The buffer counter covers each interval between the first and last poll of a phase.

| Phase | Intervals | Writes / interval | ≤1 KiB | KiB / interval | Submits / interval | Reflection passes |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Runway | 1545 | 1158 | 59% | 2134 | 2.13 | 325 |
| Climb | 611 | 1085 | 62% | 2076 | 2.17 | 137 |
| Final | 679 | 1834 | 48% | 4200 | 1.30 | 195 |
| Flare | 196 | 1795 | 50% | 3998 | 1.16 | 48 |
| Rollout | 685 | 1564 | 58% | 2982 | 1.14 | 147 |

Final had 69% more writes and twice the upload bytes per callback compared with climb, despite fewer queue submissions. The 896 × 560 water reflection ran on about 29% of final intervals. Over 112.5 seconds from the first collected checkpoint to parking, Chrome renderer processes accrued 140.8 CPU seconds and the GPU process 48.5 CPU seconds. These are process CPU counters, including threads outside the main V8 profile.

| Metric in MiB except nodes | Preflight after GC | Sampled peak | Parked | Parked after GC |
| --- | ---: | ---: | ---: | ---: |
| Page V8 heap used | 282.7 | 482.4 | 346.0 | 286.9 |
| Page backing storage | 660.4 | 1042.9 | 806.0 | 740.7 |
| Worker V8 heaps | 38.6 | 46.8 | 31.6 | 31.6 |
| Renderer RSS | 3492 | 3857 | 2923 | 2705 |
| GPU process RSS | 1582 | 1618 | 990 | 986 |
| DOM nodes | 3196 | 32711 | 12686 | 3202 |

Page heap peaked during runway roll and backing storage on final. The logical texture cache estimate stayed within 1809.6–1813.5 MiB during the measured phases, ending with 255 cached textures. Do not add these overlapping metrics. The page heap returned to within 4.2 MiB of preflight. The 80.3 MiB backing-store difference merits a repeated same-view test. Changing camera, resetting the instructor and populating caches complicate interpretation. A single landing cannot establish a leak.

## Independent graphics timestamp cross-check

The built-in whole-frame counter remained pending. Empty compute markers returned invalid timestamps and nonempty compute markers failed to bracket graphics work reliably. Both pilot probes were discarded. The final queue script stamps graphics passes directly, without enabling continuous Babylon profiling. All measured flight phases had resolved samples. One pending post-flight reading in Parked was excluded.

| Phase | Sampled intervals | Median ms | p95 ms | With water reflection, mean ms (n) | Without, mean ms (n) | Over 16.67 ms with / without |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Runway | 120 | 10.75 | 19.20 | 17.74 (25) | 10.46 (95) | 18 / 0 |
| Climb | 46 | 10.62 | 18.48 | 17.22 (9) | 10.55 (37) | 6 / 0 |
| Final | 52 | 12.26 | 21.23 | 19.75 (9) | 12.11 (43) | 8 / 1 |
| Flare | 14 | 9.63 | 21.82 | 19.79 (2) | 10.26 (12) | 2 / 0 |
| Rollout | 54 | 10.35 | 21.36 | 19.51 (9) | 10.30 (45) | 9 / 0 |

**43 of 44 graphics intervals exceeding the 60 Hz budget contained the ENLB water reflection pass.** Across all five phases, 43 of 54 with reflection exceeded the budget versus 1 of 232 without. This is an association within a separate instrumented run. The scheduler also changes other work in reflection frames. Sampling every fifteenth callback can alias periodic updates. Confirm the effect with a matched reflection scheduling experiment before predicting recovered FPS. No full-device utilization percentage or display latency was measured.

## Priorities for M75

1. Profile draw groups in the main and reflection cameras. Count dirty uniform writes and instance ranges by material. Test persistent buffers for unchanged scenery and fewer per-draw bindings. Repeat both final views against the frozen build. Watch the upload count and bytes, scene render time, p95 and visual stability.
2. Test water visibility, update frequency and reflected terrain/forest detail separately. Check matched lake and river views for stale or missing reflections during head turns. A measured expensive pass does not establish that skipping it will save its full duration.
3. Measure object synchronization using the existing opt-in detailed probe before replacing scene data structures. Prioritize static regions and avoid per-frame work on unchanged objects.
4. Repeat the same route, camera and cache state over a longer session. Track backing storage, heap after collection and process residency separately. Keep pauses for collection out of continuous timing. Leave JSBSim and aircraft assets frozen.

## Checks

The production build and both plain flights passed. The dedicated profile and flight performance checks passed eight tests. Foundation passed 422 simulator, 176 Babylon, 42 water and eight LS8 tests with zero skipped tests, plus water type checking. The production M74 flights were run separately from the headless suite. The optional generic foundation WebGPU smoke run and the long endurance protocol were not run.

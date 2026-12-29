# M84 · First-use rendering stalls

M84 builds on [M83](m83-streaming.md) at fe156e1 above cbcd047. The previous production builds and M81, M82 and M83 reports were preserved separately. Aircraft, control inputs, JSBSim parameters, 120 Hz integration, visibility distances, tree density, texture resolution, adaptive resolution settings, reflection sampling and refresh intervals are unchanged.

## Approach

The M83 scripted approach reproduced two different kinds of stalls. The frame revealing the facilities near the 4,060 m test position took 287 ms in the renderer, with 170 ms in material synchronization and 102 ms in scene rendering. The corresponding browser trace recorded 44 textures, 414 buffers and 11 synchronous pipelines. At first site visibility the peak renderer time was 176 ms. These are instrumented, discontinuous camera views. The separate normal-speed flight measures the actual crossing.

* Between 20 and 14 km from Bjorli, generate runway and apron wear in deterministic strips, paint the lettering in batches and build one vegetation template at a time. The generator checks a soft 1.25 ms slice between strips. A single indivisible operation can run longer. Direct entries retain the full synchronous path for any incomplete asset. The synchronous and incremental pavement tests compare the full RGBA arrays.
* The airfield remains hidden during preparation. Construct the apron inside 13.6 km, update ground contact inside 13.2 km and preserve M83 forest setup and display gates. Only complete textures and geometry are borrowed. Disposal releases the preparation queue. The ordinary visible draw remains authoritative.
* The Babylon renderer admits one queued item after a scene submission. It prepares existing textures, mesh buffers and eligible PBR pipelines with the landscape attachment, winding and material depth bias. Unready pipelines can retry once. Preparation does not submit hidden meshes to the visible pass. A single material may request more than one resource. Pipeline completion remains asynchronous.
* The Bjorli AS 33 Me path can keep up to 160 additional inactive forest pages beyond the standard 180-frame eviction age for at most 3,600 frames. The 32 MiB budget charges estimated vertex, index and instance payload, not total driver allocations. It does not apply to visible pages. Detached forests and replaced geometry cannot extend residency. The aim is to avoid recreating alternating vegetation buffers on a turn or reset.

## Measurement protocol

Use the same [M74 plan](../benchmarks/m74.json) as M83. The Bjorli AS 33 Me runs use M66 clouds, right10 wind, M72/M73 and the optional M81 renderer flag across all builds. Normal flight defaults are unchanged. Each timing flight runs through launch, climb, reset to final, the camera switch after about 2.2 seconds, landing and parking. The cockpit control omits that switch. Plain pacing, GPU passes, CPU, memory, whole-frame timer, repeat pacing, graphics timestamps and cockpit use eight different runs. Keep the two opposite-order control sets separate from the archived eight-flight comparisons. Archived M81 predates the integrated airfield.

The continuous crossing uses the default renderer and the isolated M82 harness. It starts airborne directly over Molde at 3,900 m MSL, with zero wind, turbulence and ridge controls. The pilot flies the unpowered glider through Bjorli with control inputs only. No repositioning, pause or forced GC occurs. Captures continue during flight. M83 and M84 use 1×, M82 used 4× and M81 has no equivalent crossing. Browser gaps are animation frame intervals. Position is sampled about once per wall second so the reported location of a long interval is approximate.

## Bjorli profiling

Chrome 159.0.8154.113, Apple M5 with 16 GiB, macOS 26.6.2, WebGPU via Metal, 1440 × 900 at DPR 1, AC, lid open. M84 profile thermal samples read fair. No page errors or failed pipelines across the eight runs. Chrome reported 12 aborted requests on the first plain flight and two in cockpit. The harness groups them by error without recording their URLs.

The first three series below are historical. CPU numbers are per frame. GPU passes and graphics timestamps come from separate flights and cannot be summed. The whole-frame timer returned zero samples on M84 final. GPU process RSS includes shared and driver memory and cannot measure VRAM. Identical adaptive policy still lets workloads differ. On M84 final the CPU run ranged from scale 1 to 0.8 (clouds 720 × 450 to 576 × 360), the pass run from 0.76 to 0.70 (547 × 342 to 343 × 214). The timestamp run used scale 0.76.

M81 → M82 → M83 → M84. Each plain flight is shown separately.

| Phase | First FPS | Repeat FPS | First p95 ms | Repeat p95 ms | Gaps >50 ms, both runs |
| --- | ---: | ---: | ---: | ---: | ---: |
| Runway | 42.29 → 59.26 → 59.91 → 58.64 | 41.61 → 52.72 → 59.14 → 55.61 | 33.40 → 16.80 → 16.80 → 16.80 | 33.40 → 33.40 → 16.80 → 33.30 | 14 → 7 → 0 → 1 |
| Climb | 41.52 → 50.77 → 59.76 → 57.34 | 41.16 → 50.26 → 57.51 → 51.50 | 33.40 → 33.40 → 16.70 → 16.80 | 33.40 → 33.40 → 16.80 → 33.40 | 14 → 6 → 0 → 2 |
| Final | 30.55 → 23.42 → 53.53 → 44.10 | 33.37 → 42.91 → 46.01 → 40.96 | 50.00 → 66.70 → 33.30 → 33.40 | 50.00 → 33.40 → 33.40 → 33.40 | 45 → 81 → 10 → 29 |
| Flare | 41.57 → 28.24 → 58.27 → 57.36 | 42.05 → 50.77 → 55.86 → 56.95 | 33.40 → 50.00 → 16.80 → 16.80 | 33.40 → 33.40 → 33.30 → 33.30 | 0 → 4 → 0 → 0 |
| Rollout | 43.53 → 19.77 → 59.68 → 57.08 | 42.78 → 52.88 → 57.51 → 56.24 | 33.40 → 83.20 → 16.70 → 33.20 | 33.40 → 33.40 → 16.80 → 33.30 | 5 → 132 → 0 → 1 |

| Phase | CPU ms | Render ms | Draws | Writes | KiB | Mirror passes/s¹ |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Runway | 25.74 → 18.99 → 11.70 → 14.30 | 21.07 → 15.37 → 9.44 → 11.53 | 911 → 857 → 885 → 851 | 1103 → 1059 → 1052 → 1052 | 675 → 579 → 578 → 581 | 7.30 → 7.52 → 7.71 → 7.76 |
| Climb | 26.77 → 19.16 → 13.01 → 15.80 | 20.66 → 14.91 → 9.94 → 12.01 | 889 → 859 → 958 → 844 | 1078 → 1062 → 1056 → 1044 | 831 → 648 → 686 → 642 | 10.41 → 11.00 → 11.10 → 11.06 |
| Final | 35.47 → 22.37 → 19.38 → 21.68 | 28.46 → 17.94 → 15.16 → 16.98 | 1170 → 1057 → 1079 → 1090 | 1580 → 1502 → 1491 → 1488 | 1233 → 1005 → 1009 → 1027 | 7.74 → 7.99 → 8.18 → 8.30 |
| Flare | — → 16.89 → 15.36 → 16.28 | — → 13.57 → 12.46 → 13.09 | 1162 → 1057 → 1060 → 1094 | 1581 → 1504 → 1500 → 1499 | 1114 → 990 → 977 → 974 | 8.52 → 9.41 → 9.10 → 8.95 |
| Rollout | 23.16 → 18.10 → 13.99 → 15.69 | 18.95 → 14.53 → 11.90 → 12.88 | 1035 → 1038 → 1046 → 1034 | 1480 → 1479 → 1480 → 1480 | 952 → 867 → 902 → 918 | 5.77 → 5.95 → 5.83 → 5.88 |

¹ Approximation from mean phase FPS and mirror count between polls.

| Phase | Landscape ms | Mirror ms | Graphics median ms | Graphics p95 ms | Over 16.67 ms / samples |
| --- | ---: | ---: | ---: | ---: | ---: |
| Runway | 6.82 → 5.67 → 7.11 → 5.87 | 7.96 → 8.75 → 10.55 → 8.52 | 12.39 → 11.27 → 11.34 → 10.55 | 21.89 → 19.53 → 19.59 → 19.86 | 16/91 → 14/116 → 16/127 → 15/117 |
| Climb | 6.49 → 5.77 → 7.01 → 5.57 | 7.34 → 8.16 → 9.96 → 7.54 | 13.70 → 11.14 → 10.68 → 10.29 | 23.66 → 19.00 → 18.22 → 20.18 | 12/31 → 4/41 → 5/47 → 5/42 |
| Final | 9.90 → 10.35 → 9.37 → 8.39 | 7.05 → 9.14 → 9.57 → 8.32 | 14.03 → 12.45 → 12.58 → 12.98 | 22.68 → 22.22 → 19.86 → 24.51 | 11/44 → 14/59 → 11/63 → 14/57 |
| Flare | 8.19 → 7.93 → 8.81 → 7.21 | 7.01 → 9.18 → 9.60 → 8.36 | 11.80 → 10.22 → 9.83 → 11.66 | 20.97 → 20.51 → 17.63 → 26.28 | 2/11 → 1/17 → 1/18 → 5/16 |
| Rollout | 9.50 → 10.09 → 10.81 → 9.21 | 8.00 → 10.98 → 11.63 → 9.50 | 12.32 → 11.40 → 9.70 → 11.66 | 20.45 → 16.91 → 17.56 → 23.66 | 5/44 → 3/55 → 5/61 → 8/56 |

| Memory in MiB | Preflight after GC | Peak | Parked after GC |
| --- | ---: | ---: | ---: |
| heap | 279.01 → 266.83 → 267.98 → 268.11 | 472.07 → 468.15 → 405.10 → 505.38 | 290.02 → 278.10 → 278.89 → 279.38 |
| backing | 670.17 → 679.36 → 684.18 → 683.06 | 1067.96 → 1044.14 → 891.97 → 1096.59 | 733.24 → 725.11 → 732.97 → 732.65 |
| workerHeap | 53.65 → 52.64 → 64.32 → 36.80 | 57.27 → 70.13 → 65.09 → 53.22 | 45.03 → 49.39 → 30.88 → 30.73 |
| rendererRSS | 2362.64 → 2966.50 → 2855.63 → 3021.13 | 2553.78 → 3105.22 → 3076.25 → 3164.05 | 1574.33 → 1409.00 → 2219.84 → 1288.55 |
| gpuRSS | 1305.05 → 1150.09 → 1026.48 → 1132.38 | 1340.09 → 1238.86 → 1029.48 → 1132.38 | 365.00 → 322.42 → 885.86 → 327.45 |

| Phase | Cockpit FPS | Cockpit p95 ms | Transform ms | Object sync ms | Scene render ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Runway | 38.19 → 54.11 → 58.86 → 54.51 | 33.40 → 33.30 → 16.80 → 33.30 | 0.70 → 0.40 → 0.26 → 0.34 | 3.80 → 2.81 → 1.75 → 2.18 | 14.85 → 11.05 → 6.76 → 8.13 |
| Climb | 36.81 → 53.36 → 57.21 → 53.26 | 49.90 → 33.30 → 16.80 → 33.30 | 0.67 → 0.43 → 0.25 → 0.38 | 3.91 → 2.72 → 1.82 → 2.30 | 14.49 → 10.70 → 7.06 → 8.47 |
| Final | 31.83 → 48.29 → 52.25 → 48.39 | 50.10 → 33.40 → 33.30 → 33.40 | 0.73 → 0.38 → 0.31 → 0.38 | 5.12 → 3.05 → 2.50 → 2.89 | 21.56 → 13.65 → 11.58 → 12.85 |
| Flare | 41.46 → 57.63 → 59.13 → 56.06 | 33.40 → 16.80 → 16.80 → 33.30 | 0.48 → 0.38 → 0.26 → 0.33 | 3.53 → 2.62 → 2.19 → 2.33 | 15.06 → 11.06 → 10.18 → 10.72 |
| Rollout | 42.64 → 58.08 → 59.37 → 57.38 | 33.40 → 16.80 → 16.80 → 16.80 | 0.54 → 0.31 → 0.26 → 0.33 | 3.26 → 2.44 → 1.96 → 2.10 | 13.86 → 10.97 → 9.19 → 9.80 |


M84 missed the archived M83 final results in both plain runs. The M84 graphics p95 was 24.51 ms on final with 14 of 57 samples over 16.67 ms. Peak heap and renderer RSS increased by 100 and 88 MiB respectively versus M83. Parked values fell again. These are sampled peaks from different runs and do not isolate the cost of retained pages.

In separate diagnostic flights, counting WebGPU buffer creations relative to the first Final frame gave 999 → 799 just before reset (−1500 to −50 ms), 691 → 704 across the transition (−50 to 1500 ms), and 203 → 169 around the camera switch (2200 to 2600 ms) for M83 → M84. Less allocation activity in two windows did not remove the reset burst.

## Matched production controls

The four archived bundles ran in ascending order before the crossing and descending order after it. Each flight gets equal weight. Counts sum both flights. All sequences are M81 → M82 → M83 → M84.

| Phase | Average FPS | Mean p95 ms | Mean 1% low FPS | Gaps over 50 ms, both flights |
| --- | ---: | ---: | ---: | ---: |
| Runway | 54.09 → 57.21 → 58.59 → 56.86 | 33.35 → 25.05 → 16.80 → 25.05 | 24.02 → 27.11 → 28.88 → 24.99 | 3 → 1 → 1 → 3 |
| Climb | 51.14 → 54.81 → 56.36 → 56.26 | 33.35 → 25.10 → 25.05 → 25.00 | 26.32 → 24.53 → 26.65 → 27.65 | 0 → 1 → 0 → 1 |
| Final | 38.66 → 47.34 → 46.85 → 45.78 | 41.65 → 33.40 → 33.40 → 33.40 | 13.13 → 18.01 → 16.41 → 16.77 | 22 → 9 → 13 → 19 |
| Final after 3 s | 40.37 → 48.71 → 48.14 → 47.09 | 33.40 → 33.40 → 33.40 → 33.40 | 18.36 → 20.03 → 19.28 → 18.88 | 5 → 2 → 4 → 4 |
| Flare | 50.00 → 56.17 → 56.81 → 55.37 | 33.40 → 25.05 → 25.05 → 25.10 | 25.67 → 27.81 → 27.83 → 27.80 | 0 → 0 → 0 → 1 |
| Rollout | 52.82 → 58.15 → 57.46 → 56.10 | 33.35 → 16.80 → 25.05 → 25.05 | 23.16 → 28.46 → 29.18 → 27.11 | 3 → 1 → 0 → 0 |

Forward runs in milestone order averaged 38.65 → 46.01 → 45.51 → 43.01 FPS on final. Gaps over 50 ms were 8 → 8 → 9 → 15.

Reverse runs in milestone order averaged 38.67 → 48.66 → 48.19 → 48.55 FPS on final. Gaps over 50 ms were 14 → 1 → 4 → 4.

The forward controls ran before the break and reverse controls after the office crossing, so session and order are confounded. M84 final was 1.07 FPS below M83 on average. The order reversed their ranking. Of 19 long M84 final intervals, 15 occurred within the first three seconds around reset and the camera switch. M83 had nine there. Both had four subsequently. These measurements support a narrower claim of reduced first-use spikes during continuous arrival. They do not show consistently faster rendering or elimination of stalls.

## Molde to Bjorli

The 75.60 km normal-speed flight passed. It took 2,067.63 simulated seconds and 2,068.97 wall seconds with 248,115 physics steps and 122,736 frames. The flight passed within 0.62 m horizontally of the field reference and continued beyond it. Minimum simulated clearance was 503 m and the largest displacement per frame was 1.84 m. This was a flyover. Landing is exercised separately in the Bjorli profiles. AC and lid open throughout the measured run, nominal thermal state at start and fair at finish. Two earlier incomplete attempts were excluded, one interrupted by system sleep and one stopped manually.

| Metric | M82 4× | M83 1× | M84 1× |
| --- | ---: | ---: | ---: |
| Overall FPS | 55.63 | 59.25 | 59.32 |
| Overall p95 / p99 ms | 33.3 / 33.4 | 16.8 / 33.2 | 16.8 / 16.8 |
| Overall 1% low FPS | 23.85 | 27.05 | 27.86 |
| Gaps over 50 ms / intervals | 27 / 28,856 | 73 / 122,574 | 71 / 122,735 |
| Gaps per 1,000 | 0.936 | 0.596 | 0.578 |
| Longest interval including startup, ms | 550 | 466.7 | 216.7 |
| First visibility, 10.3–11.4 km max ms | 350 | 216.6 | 100 |
| Facilities, 3.8–4.4 km max ms | 550 | 466.7 | 150 |
| Inside 5 km FPS | 44.80 | 54.64 | 54.86 |
| Inside 5 km p95 / p99 ms | 33.4 / 49.9 | 33.3 / 50 | 33.3 / 49.9 |
| Inside 5 km 1% low FPS | 10.59 | 15.70 | 16.14 |
| Inside 5 km gaps over 50 ms / intervals | 9 / 1,800 | 50 / 8,379 | 52 / 8,456 |
| Inside 5 km gaps per 1,000 | 5.000 | 5.967 | 6.149 |
| Peak heap / backing MiB | 420 / 1,520 | 503 / 1,639 | 470 / 1,716 |
| Peak renderer / GPU process RSS MiB | 2,566 / 1,118 | 2,774 / 1,191 | 2,008 / 538 |

M81 has no comparable crossing. M82 provides accelerated context only. The M84 maximum was in the first sample. After that the longest interval was 150 ms, a 68% reduction from M83 at the facilities. The next worst interval was 133.3 ms in the same 4.11 km sample. Both builds had six gaps over 50 ms in the facilities window. The worst spikes improved, while the frequency of long approach frames did not. One flight per build cannot establish a stable improvement in average FPS or memory. Process RSS was already lower at departure on the office run. Backing memory ended at its sampled peak.

All 2,049 samples had terrain coverage with zero reported fallback. The field was resident by 13.87 km, visible by 10.89 km and detailed by 4.94 km. All 151 samples inside 5 km had all three assets grounded, no field errors and full local lighting gain. Water loaded 26 tiles and evicted 17, with nine remaining, 983 shore updates and zero failures. Imagery checked 29 availability blocks with no unknown responses and skipped 2,272 unavailable requests. All 361 cover jobs ran on workers. No page or network errors were recorded on the crossing.

## Visual checks and remaining work

The matched low views retained hangars, deck, picnic tables, canopy, apron lettering, cones and verge flowers. Runway and aerial views retained edge markings, wear, trees and the surrounding terrain. The 50 km, 4.5 km, 1 km and 250 m flight captures were also inspected. Thin colored vertical streaks are visible in both M83 and M84 approach captures. This inspection cannot establish frame-by-frame visual identity. The terrain canvas fixture passed with a maximum one-channel difference of one and zero feather difference. The scripted arrival verified loading, grounding, lighting and unloading.

In the separate development camera sweep, peak renderer time at the 4,060 m view fell from 287 to 10.7 ms. At 8,500 m it fell from 176 to 90.8 ms. The latter still contained about 50 ms of material synchronization and 34 ms of scene drawing, with ten synchronous pipelines, five textures and 50 buffers in that trace interval. The arrival update alone peaked at 55.8 ms at the 13,100 m view. The sweep begins at 14.3 km and skips much of the preparation window. Its jumps, instrumentation and wait times differ from the continuous route.

The remaining priorities are to identify the exact material and pipeline variants missed at first visibility, split ground preparation further and trace the reset and camera switch separately. Preserve the 1× crossing and compare long interval counts as well as maxima before claiming the stalls are resolved.

## Reproduction

Use Node 22.23.5 and local Chrome. Keep each build in a separate preview directory and use separate Chrome launches. Keep output directories under ignored local storage. Use the M83 procedure for the historical reports. Run the four plain controls in milestone order before the crossing and in reverse order afterward. Pass the capture directories to the report script in launch order.

```sh
npm run build -- --outDir tmp/m84-production
node_modules/.bin/vite preview --outDir tmp/m84-production --host 127.0.0.1 --port 4293 --strictPort
# Separate terminal
for mode in pace gpu cpu memory timer pace queue cockpit; do
  M81=1 M74_URL=http://127.0.0.1:4293/ node scripts/m74-flight.mjs "$mode"
done
node scripts/m74-report.mjs "$@" >tmp/m84-summary.json
node scripts/m75-compare.mjs --m84 tmp/m81-summary.json tmp/m82/summary.json tmp/m83final/summary.json tmp/m84-summary.json
M82_RATE=1 node scripts/m82-endurance.mjs
node scripts/m82-route-report.mjs "$ROUTE_DIR"
node scripts/m84-controls.mjs "$FORWARD_JSON" "$REVERSE_JSON"
node --test tests/m83-streaming.test.mjs tests/m84-arrival.test.mjs tests/m15-mirror.test.mjs
npm run test:foundation -- --webgpu
npm run typecheck:water
npm run test:water
# With Vite dev serving port 4292, also inspect /tests/terrain-cover-validation.html
SCENERY_URL=http://127.0.0.1:4292/ node scripts/check-scenery-arrival.mjs
SCENERY_URL=http://127.0.0.1:4292/ node scripts/m84-arrival-profile.mjs
```

The broader focused Node run passed 463 tests, the foundation command passed 651 and the water suite passed 42. These groups overlap. No skips. Water typechecking and production bundling passed.

The fresh production Bjorli WebGPU flight passed. The 2048 × 2048 GPU atlas comparison against the full canvas reported zero changed pixels.

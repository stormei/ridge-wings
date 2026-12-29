# M85 · Scenery preparation and forest buffer reuse

M85 uses [M84](m84-rendering.md) at 5a3c24d as the baseline. The AS 33 Me model, dynamics, 120 Hz physics, camera controls, visibility and LOD thresholds, vegetation density, texture resolution, antialiasing policy, shadows, reflections and adaptive resolution settings are unchanged.

## What changed

* Keep a pending image in the arrival queue when the browser has not finished loading it. A mesh waits for its maps so first use does not combine multiple texture uploads. Admit at most one queue item per frame. After 120 unsuccessful visits a job yields to the ordinary visible path. Cancellation and normal rendering remain authoritative.
* Prepare each mesh with the same shadow receiver flag used on screen. Use the AS 33 Me landscape target when the aircraft is visible. In landscape-only views with the aircraft hidden, use the active camera pass and the actual HDR postprocess input. On this machine those are different sample counts and depth formats. No extra hidden draw is submitted.
* Share immutable vertex buffers across forest pages built from the same attribute in the same scene. Each page owns a Babylon vertex view. Attribute version changes, format changes and last-owner disposal invalidate reuse. The live instance matrices, indirect compaction and index ranges remain independent. The existing inactive page budget is conservative because shared bytes can still be charged more than once.
* Stage the bank layout and ground equipment during the existing 20–14 km preparation window. Generate geometry in the original order, retain double coordinates through height sampling, and resolve ring getters once per synchronous ground update. Unfinished jobs fall back to the complete direct builder. No aircraft assets or provider tiles changed.

## Diagnostics outside the timing flights

The Vite camera sweep starts 14.3 km out, teleports between views and hides the aircraft. The nominal 8.5 km position is the first active view in this sequence. It differs from the first visible sample around 10.9 km on the continuous crossing. Local instrumentation recorded material and mesh calls plus WebGPU device events. Each row uses the peak renderer frame at the named view, except the separate ground update maximum.

| Diagnostic | M84 | M85 |
| --- | ---: | ---: |
| Peak arrival update at 13.1 km, ms | 55.6 | 24.6 |
| Renderer at 8.5 km, ms | 93.0 | 35.3 |
| Material sync in that frame, ms | 50.9 | 3.4 |
| Scene draw in that frame, ms | 34.7 | 22.2 |
| Synchronous pipelines in that frame | 10 | 7 |
| Renderer at 4.06 km, ms | 9.9 | 8.8 |
| Synchronous pipelines in that frame | 11 | 0 |

Early M85 sweeps still spent about 54 ms on the initial update after the bank layout change alone. Splitting the ground equipment build reduced that peak. Individual asphalt uploads still took about 25 ms. Camera-only sweeps previously prepared a single-sample depth32float landscape while drawing to four-sample depth24plus-stencil8. Correcting the mismatch eliminated synchronous creation on the facilities peak in this sweep. First visibility still needs work.

The separate Bjorli allocation trace counts WebGPU buffer creations and geometry bytes for usage flags 168 and 152 relative to the first Final animation tick. It includes diagnostics absent from the plain flights.

| Window in ms | M84 buffers | M85 buffers | M84 geometry MB | M85 geometry MB | Synchronous pipelines M84 → M85 |
| --- | ---: | ---: | ---: | ---: | ---: |
| −1,500 to −50 | 799 | 898 | 50.64 | 52.38 | 3 → 3 |
| −50 to 1,500 | 704 | 514 | 15.55 | 12.52 | 2 → 2 |
| 2,200 to 2,600 | 169 | 195 | 1.62 | 2.23 | 3 → 3 |

The reset window used fewer buffers, but both surrounding windows used more. This single pair cannot establish a consistent reduction in camera-switch cost.

## Measurement protocol

Use the [M74 plan](../benchmarks/m74.json) at 1440 × 900 and DPR 1. The Bjorli AS 33 Me profiles use right10 wind, M66 clouds, M72, M73 and M81 enabled across builds. Each launch runs through climb, reset to final, camera change, flare, rollout and parking. Cockpit omits the camera change. The eight profiles separate plain pacing, GPU passes, CPU, memory, whole-frame timer, repeat pacing, graphics timestamps and cockpit. GPU measurements from different flights cannot be added. The same adaptive policy can choose different internal sizes. Process RSS includes shared memory and does not measure VRAM.

The crossing uses the normal renderer with M66 clouds, zero wind and an airborne start over Molde at 3,900 m MSL. The pilot applies controls without writing the aircraft pose. The route passes over the airfield, with landing tested in the Bjorli profiles. Gaps are browser animation frame intervals. Locations are approximate because position is logged about once a second. The whole run includes startup and the harness captures images in flight.

## Eight Bjorli profiles

Apple M5, 16 GiB, macOS 26.6.2, Chrome 159.0.8154.113, WebGPU via Metal. AC, lid open, fair thermal readings during M85 profiling. M81–M84 in this section are the previous accepted measurements. M81 predates the integrated airfield. M85 completed all eight flights with zero page errors and zero pipeline failures. Chrome recorded two aborted requests in CPU, one in memory and four in repeat pace. The harness does not identify their URLs. The whole-frame timer returned zero final samples. The separate graphics timestamp flight returned 57 samples on final.

On M85 final the CPU run ranged from scale 1 to 0.8 and clouds 720 × 450 to 576 × 360. The GPU pass run used scales 0.76 and 0.70, clouds 372 × 233 and 343 × 214. The graphics timestamp flight used 0.76 and 547 × 342. The M84 GPU pass run started at a different cloud resolution. Interpret small differences cautiously.

M81 → M82 → M83 → M84 → M85. Each plain flight is shown separately.

| Phase | First FPS | Repeat FPS | First p95 ms | Repeat p95 ms | Gaps >50 ms, both runs |
| --- | ---: | ---: | ---: | ---: | ---: |
| Runway | 42.29 → 59.26 → 59.91 → 58.64 → 54.90 | 41.61 → 52.72 → 59.14 → 55.61 → 53.37 | 33.40 → 16.80 → 16.80 → 16.80 → 33.30 | 33.40 → 33.40 → 16.80 → 33.30 → 33.40 | 14 → 7 → 0 → 1 → 4 |
| Climb | 41.52 → 50.77 → 59.76 → 57.34 → 52.69 | 41.16 → 50.26 → 57.51 → 51.50 → 52.64 | 33.40 → 33.40 → 16.70 → 16.80 → 33.40 | 33.40 → 33.40 → 16.80 → 33.40 → 33.40 | 14 → 6 → 0 → 2 → 2 |
| Final | 30.55 → 23.42 → 53.53 → 44.10 → 44.80 | 33.37 → 42.91 → 46.01 → 40.96 → 42.65 | 50.00 → 66.70 → 33.30 → 33.40 → 33.40 | 50.00 → 33.40 → 33.40 → 33.40 → 33.40 | 45 → 81 → 10 → 29 → 21 |
| Flare | 41.57 → 28.24 → 58.27 → 57.36 → 51.19 | 42.05 → 50.77 → 55.86 → 56.95 → 52.20 | 33.40 → 50.00 → 16.80 → 16.80 → 33.40 | 33.40 → 33.40 → 33.30 → 33.30 → 33.30 | 0 → 4 → 0 → 0 → 0 |
| Rollout | 43.53 → 19.77 → 59.68 → 57.08 → 53.68 | 42.78 → 52.88 → 57.51 → 56.24 → 47.51 | 33.40 → 83.20 → 16.70 → 33.20 → 33.30 | 33.40 → 33.40 → 16.80 → 33.30 → 33.40 | 5 → 132 → 0 → 1 → 5 |

| Phase | CPU ms | Render ms | Draws | Writes | KiB | Mirror passes/s¹ |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Runway | 25.74 → 18.99 → 11.70 → 14.30 → 14.37 | 21.07 → 15.37 → 9.44 → 11.53 → 11.59 | 911 → 857 → 885 → 851 → 893 | 1103 → 1059 → 1052 → 1052 → 1061 | 675 → 579 → 578 → 581 → 581 | 7.30 → 7.52 → 7.71 → 7.76 → 7.50 |
| Climb | 26.77 → 19.16 → 13.01 → 15.80 → 15.96 | 20.66 → 14.91 → 9.94 → 12.01 → 12.13 | 889 → 859 → 958 → 844 → 852 | 1078 → 1062 → 1056 → 1044 → 1061 | 831 → 648 → 686 → 642 → 644 | 10.41 → 11.00 → 11.10 → 11.06 → 10.84 |
| Final | 35.47 → 22.37 → 19.38 → 21.68 → 19.18 | 28.46 → 17.94 → 15.16 → 16.98 → 15.15 | 1170 → 1057 → 1079 → 1090 → 1076 | 1580 → 1502 → 1491 → 1488 → 1500 | 1233 → 1005 → 1009 → 1027 → 1042 | 7.74 → 7.99 → 8.18 → 8.30 → 8.06 |
| Flare | — → 16.89 → 15.36 → 16.28 → 16.13 | — → 13.57 → 12.46 → 13.09 → 12.88 | 1162 → 1057 → 1060 → 1094 → 1056 | 1581 → 1504 → 1500 → 1499 → 1504 | 1114 → 990 → 977 → 974 → 979 | 8.52 → 9.41 → 9.10 → 8.95 → 9.04 |
| Rollout | 23.16 → 18.10 → 13.99 → 15.69 → 15.97 | 18.95 → 14.53 → 11.90 → 12.88 → 13.27 | 1035 → 1038 → 1046 → 1034 → 1043 | 1480 → 1479 → 1480 → 1480 → 1480 | 952 → 867 → 902 → 918 → 833 | 5.77 → 5.95 → 5.83 → 5.88 → 5.75 |

¹ Approximation from mean phase FPS and mirror count between polls.

| Phase | Landscape ms | Mirror ms | Graphics median ms | Graphics p95 ms | Over 16.67 ms / samples |
| --- | ---: | ---: | ---: | ---: | ---: |
| Runway | 6.82 → 5.67 → 7.11 → 5.87 → 6.16 | 7.96 → 8.75 → 10.55 → 8.52 → 8.45 | 12.39 → 11.27 → 11.34 → 10.55 → 11.53 | 21.89 → 19.53 → 19.59 → 19.86 → 18.22 | 16/91 → 14/116 → 16/127 → 15/117 → 10/111 |
| Climb | 6.49 → 5.77 → 7.01 → 5.57 → 5.90 | 7.34 → 8.16 → 9.96 → 7.54 → 8.39 | 13.70 → 11.14 → 10.68 → 10.29 → 11.66 | 23.66 → 19.00 → 18.22 → 20.18 → 18.55 | 12/31 → 4/41 → 5/47 → 5/42 → 5/42 |
| Final | 9.90 → 10.35 → 9.37 → 8.39 → 8.55 | 7.05 → 9.14 → 9.57 → 8.32 → 8.19 | 14.03 → 12.45 → 12.58 → 12.98 → 12.45 | 22.68 → 22.22 → 19.86 → 24.51 → 21.56 | 11/44 → 14/59 → 11/63 → 14/57 → 11/57 |
| Flare | 8.19 → 7.93 → 8.81 → 7.21 → 7.60 | 7.01 → 9.18 → 9.60 → 8.36 → 8.42 | 11.80 → 10.22 → 9.83 → 11.66 → 10.88 | 20.97 → 20.51 → 17.63 → 26.28 → 39.32 | 2/11 → 1/17 → 1/18 → 5/16 → 3/16 |
| Rollout | 9.50 → 10.09 → 10.81 → 9.21 → 8.29 | 8.00 → 10.98 → 11.63 → 9.50 → 10.16 | 12.32 → 11.40 → 9.70 → 11.66 → 11.14 | 20.45 → 16.91 → 17.56 → 23.66 → 22.09 | 5/44 → 3/55 → 5/61 → 8/56 → 6/55 |

| Memory in MiB | Preflight after GC | Peak | Parked after GC |
| --- | ---: | ---: | ---: |
| heap | 279.01 → 266.83 → 267.98 → 268.11 → 268.59 | 472.07 → 468.15 → 405.10 → 505.38 → 412.12 | 290.02 → 278.10 → 278.89 → 279.38 → 279.03 |
| backing | 670.17 → 679.36 → 684.18 → 683.06 → 682.18 | 1067.96 → 1044.14 → 891.97 → 1096.59 → 948.78 | 733.24 → 725.11 → 732.97 → 732.65 → 726.98 |
| workerHeap | 53.65 → 52.64 → 64.32 → 36.80 → 36.65 | 57.27 → 70.13 → 65.09 → 53.22 → 63.80 | 45.03 → 49.39 → 30.88 → 30.73 → 31.67 |
| rendererRSS | 2362.64 → 2966.50 → 2855.63 → 3021.13 → 2996.70 | 2553.78 → 3105.22 → 3076.25 → 3164.05 → 3277.72 | 1574.33 → 1409.00 → 2219.84 → 1288.55 → 1560.56 |
| gpuRSS | 1305.05 → 1150.09 → 1026.48 → 1132.38 → 1358.83 | 1340.09 → 1238.86 → 1029.48 → 1132.38 → 1360.20 | 365.00 → 322.42 → 885.86 → 327.45 → 349.73 |

| Phase | Cockpit FPS | Cockpit p95 ms | Transform ms | Object sync ms | Scene render ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Runway | 38.19 → 54.11 → 58.86 → 54.51 → 52.60 | 33.40 → 33.30 → 16.80 → 33.30 → 33.30 | 0.70 → 0.40 → 0.26 → 0.34 → 0.33 | 3.80 → 2.81 → 1.75 → 2.18 → 2.11 | 14.85 → 11.05 → 6.76 → 8.13 → 8.24 |
| Climb | 36.81 → 53.36 → 57.21 → 53.26 → 48.76 | 49.90 → 33.30 → 16.80 → 33.30 → 33.40 | 0.67 → 0.43 → 0.25 → 0.38 → 0.36 | 3.91 → 2.72 → 1.82 → 2.30 → 2.27 | 14.49 → 10.70 → 7.06 → 8.47 → 8.63 |
| Final | 31.83 → 48.29 → 52.25 → 48.39 → 46.94 | 50.10 → 33.40 → 33.30 → 33.40 → 33.40 | 0.73 → 0.38 → 0.31 → 0.38 → 0.36 | 5.12 → 3.05 → 2.50 → 2.89 → 2.55 | 21.56 → 13.65 → 11.58 → 12.85 → 11.53 |
| Flare | 41.46 → 57.63 → 59.13 → 56.06 → 56.69 | 33.40 → 16.80 → 16.80 → 33.30 → 33.30 | 0.48 → 0.38 → 0.26 → 0.33 → 0.32 | 3.53 → 2.62 → 2.19 → 2.33 → 2.24 | 15.06 → 11.06 → 10.18 → 10.72 → 10.23 |
| Rollout | 42.64 → 58.08 → 59.37 → 57.38 → 55.02 | 33.40 → 16.80 → 16.80 → 16.80 → 33.30 | 0.54 → 0.31 → 0.26 → 0.33 → 0.32 | 3.26 → 2.44 → 1.96 → 2.10 → 2.16 | 13.86 → 10.97 → 9.19 → 9.80 → 10.08 |


The two historical plain M84 final windows had 29 intervals over 50 ms combined. M85 had 21, seven in the first and 14 in the repeat. M83 had ten. M85 final CPU time was 2.50 ms lower than M84, and graphics p95 was 2.95 ms lower. The latter still exceeded one 60 Hz interval. Cockpit FPS fell by 1.45. Peak heap and backing stores fell by 93 and 148 MiB while renderer and GPU process RSS increased by 114 and 228 MiB. The GPU process already started 226 MiB higher before the flight. These measurements cannot attribute the differences to the shared buffers alone.

## Same-session production controls

The original ascending run switched from AC to battery during M84. M85 recorded 92 aborted requests and one timeout on that run. The entire set was excluded from the matched table. Its final FPS in milestone order was 38.42 → 42.68 → 44.87 → 39.62 → 50.15. The replacement controls ran on battery, first descending after the initial crossing and then ascending before the second crossing. Average the two per-flight metrics with equal weight and sum the counts. Each sequence reads M81 → M82 → M83 → M84 → M85.

| Phase | Average FPS | Mean p95 ms | Mean 1% low FPS | Gaps over 50 ms, both flights |
| --- | ---: | ---: | ---: | ---: |
| Runway | 53.77 → 54.33 → 49.50 → 51.45 → 53.39 | 33.35 → 33.30 → 33.35 → 33.35 → 33.35 | 26.96 → 20.05 → 20.60 → 21.85 → 21.69 | 1 → 10 → 12 → 9 → 4 |
| Climb | 51.62 → 53.28 → 46.12 → 48.83 → 48.21 | 33.40 → 33.35 → 33.45 → 33.35 → 33.35 | 22.16 → 22.34 → 21.00 → 18.18 → 20.64 | 1 → 1 → 8 → 6 → 7 |
| Final | 38.84 → 44.81 → 41.59 → 40.98 → 43.26 | 33.40 → 33.40 → 41.65 → 41.70 → 33.40 | 14.33 → 14.09 → 12.00 → 14.28 → 13.36 | 17 → 23 → 32 → 20 → 25 |
| Final after 3 s | 39.84 → 46.12 → 43.95 → 42.63 → 45.46 | 33.40 → 33.40 → 33.40 → 33.40 → 33.40 | 18.25 → 17.28 → 17.79 → 17.63 → 19.60 | 4 → 10 → 12 → 7 → 4 |
| Flare | 48.80 → 53.60 → 50.52 → 49.39 → 52.80 | 33.40 → 33.35 → 33.35 → 33.40 → 33.35 | 23.97 → 26.21 → 27.81 → 21.24 → 26.22 | 2 → 0 → 0 → 1 → 0 |
| Rollout | 51.33 → 54.33 → 52.95 → 50.22 → 53.14 | 33.35 → 33.30 → 33.35 → 33.40 → 33.35 | 27.58 → 23.49 → 22.27 → 22.21 → 23.90 | 0 → 3 → 1 → 3 → 3 |

Forward runs in milestone order averaged 39.13 → 46.60 → 44.11 → 44.52 → 46.50 FPS on final. Gaps over 50 ms were 7 → 11 → 15 → 5 → 8.

Reverse runs in milestone order averaged 38.55 → 43.02 → 39.07 → 37.44 → 40.02 FPS on final. Gaps over 50 ms were 10 → 12 → 17 → 15 → 17.

M85 gained 2.28 FPS on final against M84 across the two orders but had five more long intervals. M85 had 21 in the first three seconds around reset and the switch versus 13 for M84. Later in final, M85 had four versus seven. M82 led average final FPS. The spread across orders is substantial. Two runs per build are insufficient to conclude there is a general speedup. The eight-flight and descending Bjorli measurements preceded the Molde-only near imagery scheduling change. The replacement ascending control used the final bundle. The new scheduling is inactive for Bjorli starts.

## Normal-speed crossing and terrain coverage

The first M85 run started and finished on battery with the lid open and thermal state fair. It passed in 2,068.89 wall seconds, averaging 56.88 FPS with 101 intervals over 50 ms. All 150 samples inside 5 km had full grounded airport assets and lighting. Only 87 had the z19 ring directly below the aircraft even though it remained enabled. At 4.1 km, the largest gap was 83.4 ms and the aircraft was already outside that ring. Browser logs recorded two aborted height requests and zero fallback imagery tiles. This is a quality confound for the first run.

The previous global check ran at two-second intervals and could skip a check while wider imagery or elevation requests were pending. On a Molde departure with an eight-tile z19 near ring, the final version checks the near ring independently every 500 ms while flying below its existing AGL limit. Lead the atlas by up to 1.5 seconds of horizontal velocity, capped at 45 m. The ordinary key check avoids rebuilding an unchanged mosaic. The existing per-ring loading guard and serialized publication remain in place. Up to four near image requests can now overlap both existing lanes. This does not change the imagery source, zoom, mesh density, physics or any Bjorli departure settings.

The final flight passed over the reference within 0.62 m horizontally. It covered 75.60 km in 2,067.54 simulation seconds and 2,068.87 wall seconds with 248,105 fixed steps. Minimum simulated clearance was 503.28 m. The largest horizontal step was 1.87 m. M85 began on battery and finished on AC, with the lid open and fair thermal state at both checks. M83 and M84 ran on AC. M81 has no equivalent crossing. M82 at 4× provides historical context only.

| Metric | M82 4× | M83 1× | M84 1× | M85 1× final |
| --- | ---: | ---: | ---: | ---: |
| Overall FPS | 55.63 | 59.25 | 59.32 | 58.04 |
| Overall p95 / p99 ms | 33.3 / 33.4 | 16.8 / 33.2 | 16.8 / 16.8 | 16.8 / 33.4 |
| Overall 1% low FPS | 23.85 | 27.05 | 27.86 | 26.35 |
| Gaps over 50 ms / intervals | 27 / 28,856 | 73 / 122,574 | 71 / 122,735 | 85 / 120,095 |
| Gaps per 1,000 | 0.936 | 0.596 | 0.578 | 0.708 |
| Longest interval including startup, ms | 550 | 466.7 | 216.7 | 233.4 |
| Longest interval after first sample, ms | 550 | 466.7 | 150 | 83.4 |
| First visibility, 10.3–11.4 km max ms | 350 | 216.6 | 100 | 83.3 |
| Facilities, 3.8–4.4 km max ms | 550 | 466.7 | 150 | 83.4 |
| Inside 5 km FPS | 44.80 | 54.64 | 54.86 | 48.97 |
| Inside 5 km p95 / p99 ms | 33.4 / 49.9 | 33.3 / 50 | 33.3 / 49.9 | 33.4 / 50 |
| Inside 5 km 1% low FPS | 10.59 | 15.70 | 16.14 | 16.23 |
| Inside 5 km gaps over 50 ms / intervals | 9 / 1,800 | 50 / 8,379 | 52 / 8,456 | 52 / 7,547 |
| Inside 5 km gaps per 1,000 | 5.000 | 5.967 | 6.149 | 6.890 |
| Peak heap / backing MiB | 420 / 1,520 | 503 / 1,639 | 470 / 1,716 | 470 / 1,581 |
| Peak renderer / GPU process RSS MiB | 2,566 / 1,118 | 2,774 / 1,191 | 2,008 / 538 | 2,672 / 1,097 |

The final run had terrain coverage in all 2,043 samples and zero reported fallback tiles. All 150 samples within 5 km had z19 covering the aircraft, all three grounded airfield assets and full local lighting. The field became resident by 13.86 km, visible by 10.91 km and detailed by 4.94 km. Water loaded 26 tiles and evicted 17, with nine remaining, 982 shore updates and no failures. All 31 availability masks were usable, skipping 2,456 absent child requests including repeats. Workers handled all 405 cover jobs. There were no recorded network or page errors.

The final run cut the worst post-start interval by 44% versus M84 while restoring fine imagery coverage. It did not eliminate stalls. Inside 5 km the count over 50 ms was unchanged from M84, with fewer total frames. The higher normalized rate, lower approach FPS, higher number of cover jobs (405 versus 361) and mixed power state warrant a controlled repeat before drawing conclusions about throughput. The 233.4 ms startup interval is included in the full-route results.

## Reproduction and checks

Use Node 22.23.5 and local Chrome with one timed browser at a time. Follow [M84](m84-rendering.md) for archived reports, production previews and capture directory order. For each five-flight set supply the five printed directories to the M74 report in launch order. Keep diagnostics and raw captures out of the timing series.

```sh
npm run build -- --outDir tmp/m85-final
node_modules/.bin/vite preview --outDir tmp/m85-final --host 127.0.0.1 --port 4294 --strictPort
# Separate terminal
for mode in pace gpu cpu memory timer pace queue cockpit; do
  M81=1 M74_URL=http://127.0.0.1:4294/ node scripts/m74-flight.mjs "$mode"
done
node scripts/m74-report.mjs "$@" >tmp/m85-summary.json
node scripts/m75-compare.mjs --m85 tmp/m81-summary.json tmp/m82/summary.json tmp/m83final/summary.json tmp/m84/summary.json tmp/m85-summary.json
node scripts/m84-controls.mjs "$FORWARD_JSON" "$REVERSE_JSON"
M82_RATE=1 node scripts/m82-endurance.mjs
node scripts/m82-route-report.mjs "$ROUTE_DIR"
node --test tests/m85-rendering.test.mjs tests/m84-arrival.test.mjs tests/babylon-geometry.test.mjs tests/bjorli-*.test.mjs
npm run test:foundation -- --webgpu
npm run typecheck:water
npm run test:water
# With Vite dev on port 4292, also inspect /tests/terrain-cover-validation.html
SCENERY_URL=http://127.0.0.1:4292/ node scripts/check-scenery-arrival.mjs
SCENERY_URL=http://127.0.0.1:4292/ node scripts/m84-arrival-profile.mjs
```

The focused suite passed 467 tests, foundation passed 651 and water passed 42, with no skips. The suites overlap. Water typechecking, production build and Bjorli WebGPU flight passed. The GPU atlas versus full 2560 × 2560 canvas had zero changed pixels. The terrain fixture had maximum channel difference one and zero feather difference. The arrival and retirement check passed. Direct comparison against the original M84 geometry builder on sloped ground matched every attribute and index of 42,682 bank vertices and 13,312 grass vertices.

Inspected the 50 km, 4.5 km, 1 km and 250 m live captures plus low, strip and overhead views. The matched views retained facilities, markings, wind indicator, flowers, vegetation and runway wear. Thin vertical streaks remain visible in both M84 and M85 flight captures. Lighting and terrain loading vary between captures. These checks cannot guarantee every rendered frame is identical.

One visual verification sweep overlapped the production build and smoke test and recorded a 113.3 ms arrival update. A repeat run alone on the final source recorded 23.8 ms for that update, 35.3 ms rendering at first visibility with seven synchronous pipelines, and 9.0 ms at the facilities with none. The latter agrees with the isolated diagnostic measurements above. The report script now counts actual z19 footprint coverage and computes both activation maxima and the post-start maximum directly from route samples. Reanalysis returned 150/150 for M83, 151/151 for M84 and 150/150 for final M85.

The next investigation should isolate the 21 long frames around Bjorli reset and camera changes, measure the remaining first-visibility shader variants and separate image upload from flight and terrain work under fixed power. Keep the high-resolution coverage check alongside all timing comparisons.

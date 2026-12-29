# M81 · WebGPU frame pacing and cockpit pipeline preparation

**Scenery baseline.** All profiling tables below use the original Bjorli assets on ports 4277–4282. The [integrated M79 airfield](m79-bjorli.md) changes the scene, materials and adaptive settings. Rebuilding current sources on 4282 would replace the old benchmark. Use port 4283 and a separate output directory for the combined preview.

**Keep [M80](m80-rendering.md) as the default.** Append `&m81=1` to the AS 33 Me Bjorli flight URL to evaluate M81. It needs the M77–M80 native path. The normal-view runs in both orders showed more gaps over 50 ms in the first three seconds of final. Average FPS and overall p95 changed direction with run order. The gains in asynchronous preparation did not translate into a repeatable pacing improvement.

## Implementation

- [Preflight](../src/rendering/babylon/flight-pipelines.js) supplements the registry with the previous cockpit render list, including native instruments and packed rigid draws. It deduplicates by mesh, skips invalid and thin-instanced geometry and uses the real cockpit attachments. It waits only within the existing retry window for existing seat effects. A prototype that reevaluated material readiness under exterior lighting changed cockpit shading. Disabling seat preparation in isolation reduced CU-34 p95 from 16 to 1, while disabling either other change left it at 16. The corrected path reads the existing seat effect and leaves unresolved draws to Babylon. No additional seat replay ships.
- [Scheduling](../src/rendering/babylon/flight-frame-budget.js) reserves the submission when the camera crosses the cockpit near-plane boundary or moves over 100 world metres in one frame. It holds optional hidden terrain uploads and warm captures under the existing deadlines. Initial captures, visible work, close terrain and mirror policy are unchanged.
- [Renderer](../src/rendering/babylon/renderer.js) retains hidden master-batch proxies owned by the current aircraft across temporary detachment when prewarming is active. Native submission disposal releases them. This trades residency for fewer rebuilds. Aircraft assets, simulation, controls, quality settings and adaptive resolution rules are unchanged.

## Matched Bjorli flights

Apple M5, 16 GiB, macOS 26.6.2, headless Chrome 159.0.8154.113, WebGPU on Metal, 1440 × 900 at device scale 1. Lid open, AC power, thermal state fair at sampled endpoints. The [M74 plan](../benchmarks/m74.json) uses M66 clouds, M72 and M73, right10 wind and a camera switch about 2.2 seconds into final except in cockpit mode. The six builds ran sequentially in ascending order for pace and descending order for memory. Each cell is a single observed flight. The first three seconds include the reset and camera change. RSS is process memory, not dedicated VRAM. The memory rows are snapshots and cannot establish a leak or sustained savings.

| Metric | M76 | M77 | M78 | M79 | M80 | M81 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Runway FPS | 41.81 | 41.76 | 39.69 | 44.45 | 45.00 | 42.35 |
| Climb FPS | 35.97 | 41.50 | 41.25 | 43.88 | 43.96 | 38.52 |
| Final FPS | 32.02 | 32.54 | 32.33 | 31.88 | 28.42 | 31.85 |
| Flare FPS | 37.20 | 39.57 | 41.08 | 41.83 | 41.00 | 41.96 |
| Rollout FPS | 43.60 | 42.05 | 44.76 | 45.27 | 46.11 | 43.89 |
| Final after 3 s FPS | 33.33 | 33.19 | 33.41 | 32.59 | 28.69 | 33.64 |
| Final p95 ms | 50.0 | 50.0 | 50.0 | 50.0 | 66.6 | 50.0 |
| Final gaps over 50 ms | 19 | 25 | 29 | 31 | 52 | 30 |
| First 3 s gaps over 50 ms | 10 | 7 | 12 | 10 | 8 | 17 |
| Peak JS heap MiB | 506 | 483 | 459 | 409 | 473 | 412 |
| Peak backing storage MiB | 1101 | 1092 | 1065 | 928 | 1071 | 919 |
| Peak renderer RSS MiB | 2352 | 1866 | 1939 | 2738 | 2567 | 2311 |
| Peak GPU process RSS MiB | 1363 | 868 | 962 | 1437 | 1154 | 1025 |
| Parked after GC JS heap MiB | 291 | 289 | 288 | 297 | 290 | 289 |
| Parked after GC backing storage MiB | 735 | 727 | 724 | 739 | 741 | 734 |
| Parked after GC renderer RSS MiB | 1761 | 1216 | 1235 | 1186 | 1701 | 1429 |
| Parked after GC GPU process RSS MiB | 413 | 270 | 298 | 290 | 380 | 319 |

### Reverse order

Fresh paired flights, M81 followed by M80 for each mode. CPU figures are elapsed wall time from the instrumented run. Do not combine them with the plain FPS samples.

| Final approach | M81 | M80 |
| --- | ---: | ---: |
| Plain FPS | 34.51 | 36.47 |
| Plain p95 ms | 50.0 | 33.5 |
| Plain gaps over 50 ms | 19 | 12 |
| First 3 s gaps over 50 ms | 10 | 8 |
| After 3 s FPS | 35.44 | 37.73 |
| Cockpit FPS | 40.05 | 41.59 |
| Cockpit p95 ms | 33.4 | 33.4 |
| Cockpit gaps over 50 ms | 10 | 7 |
| CPU ms | 23.70 | 22.65 |
| Scene render ms | 14.62 | 14.21 |
| Object sync ms | 3.11 | 3.08 |

### Pipeline diagnostics

All eight M81 primary flights found 87 supplemental seat submeshes and reported 84 completed asynchronous pipeline preparations with zero failures. M80 reported 67 in the matched run. These counts do not imply every requested variant was used.

Separate device traces wrapped WebGPU creation methods. Both versions still created two synchronous pipelines at reset and three on the switch frame. On that frame M80 created 207 buffers and 298 bind groups, M81 created 163 and 388. Reset frames created 192 and 194 buffers respectively. These are single-frame creation events, not retained objects. The traces were separated in time and excluded from FPS comparisons. The next experiment should identify those five descriptors by pass and measure the cost of rebuilding bind groups on the exterior switch before adding more warmup work.

## Eight-flight series

M76–M80 columns use the saved series. M81 ran the same modes in sequence. Earlier builds also ran slower in this session's matched flights, so the historical difference cannot be attributed solely to code. Live terrain and adaptive cloud resolution vary. Whole-frame timing produced zero samples. Graphics figures use separate graphics-pass timestamps sampled every fifteenth callback. Target times are rolling medians. CPU and render times use complete 120-frame summaries, with missing windows marked by a dash. Draws are sampled. Writes and KiB are per frame.

M76 → M77 → M78 → M79 → M80 → M81. Each plain flight is shown separately.

| Phase | First FPS | Repeat FPS | First p95 ms | Repeat p95 ms | Gaps >50 ms, both runs |
| --- | ---: | ---: | ---: | ---: | ---: |
| Runway | 59.97 → 59.72 → 49.50 → 59.23 → 57.25 → 42.29 | 52.62 → 50.26 → 48.51 → 54.56 → 53.79 → 41.61 | 16.80 → 16.80 → 33.40 → 16.80 → 16.80 → 33.40 | 33.40 → 33.40 → 33.40 → 33.30 → 33.30 → 33.40 | 0 → 1 → 3 → 4 → 5 → 14 |
| Climb | 59.92 → 58.75 → 46.37 → 57.25 → 55.28 → 41.52 | 51.89 → 49.72 → 47.26 → 52.64 → 51.98 → 41.16 | 16.70 → 16.80 → 33.40 → 16.80 → 33.30 → 33.40 | 33.40 → 33.40 → 33.40 → 33.40 → 33.30 → 33.40 | 2 → 0 → 2 → 0 → 1 → 14 |
| Final | 50.78 → 47.05 → 35.77 → 44.15 → 42.09 → 30.55 | 40.58 → 38.40 → 37.20 → 38.55 → 40.64 → 33.37 | 33.40 → 33.40 → 33.40 → 33.40 → 33.40 → 50.00 | 33.40 → 33.40 → 33.40 → 33.40 → 33.40 → 50.00 | 3 → 13 → 21 → 9 → 15 → 45 |
| Flare | 57.60 → 53.41 → 46.16 → 52.18 → 51.24 → 41.57 | 48.79 → 48.05 → 45.16 → 43.92 → 50.52 → 42.05 | 16.80 → 33.30 → 33.40 → 33.30 → 33.40 → 33.40 | 33.40 → 33.40 → 33.40 → 33.40 → 33.40 → 33.40 | 0 → 0 → 0 → 1 → 1 → 0 |
| Rollout | 58.16 → 58.98 → 47.62 → 54.51 → 52.29 → 43.53 | 53.95 → 49.08 → 48.92 → 48.79 → 50.18 → 42.78 | 16.80 → 16.80 → 33.40 → 33.30 → 33.30 → 33.40 | 33.30 → 33.40 → 33.40 → 33.40 → 33.40 → 33.40 | 0 → 2 → 1 → 0 → 0 → 5 |

| Phase | CPU ms | Render ms | Draws | Writes | KiB | Mirror passes/s¹ |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Runway | 14.14 → 18.14 → 19.52 → 16.39 → 18.48 → 25.74 | 11.82 → 15.18 → 16.25 → 13.71 → 15.13 → 21.07 | 1001 → 897 → 880 → 906 → 919 → 911 | 1105 → 1110 → 1111 → 1104 → 1090 → 1103 | 645 → 663 → 657 → 644 → 660 → 675 | 7.58 → 7.59 → 7.51 → 7.57 → 7.47 → 7.30 |
| Climb | 15.67 → 20.46 → 20.89 → 17.55 → 20.13 → 26.77 | 12.21 → 16.33 → 16.74 → 13.82 → 15.64 → 20.66 | 888 → 896 → 848 → 896 → 918 → 889 | 1075 → 1092 → 1091 → 1078 → 1070 → 1078 | 834 → 834 → 807 → 807 → 795 → 831 | 10.97 → 10.76 → 10.77 → 10.90 → 10.64 → 10.41 |
| Final | 21.64 → 26.09 → 26.18 → 24.62 → 25.61 → 35.47 | 17.87 → 21.77 → 21.75 → 20.45 → 20.76 → 28.46 | 1162 → 1164 → 1157 → 1166 → 1118 → 1170 | 1660 → 1660 → 1665 → 1657 → 1572 → 1580 | 1240 → 1270 → 1219 → 1191 → 1237 → 1233 | 8.07 → 8.10 → 7.83 → 7.98 → 8.16 → 7.74 |
| Flare | 19.98 → 20.89 → 22.07 → 21.94 → — → — | 16.53 → 17.51 → 18.69 → 18.30 → — → — | 1177 → 1153 → 1158 → 1160 → 1157 → 1162 | 1656 → 1665 → 1661 → 1651 → 1571 → 1581 | 1238 → 1238 → 1205 → 1232 → 1144 → 1114 | 9.10 → 9.26 → 9.09 → 9.37 → 8.54 → 8.52 |
| Rollout | 17.38 → 21.41 → 19.98 → 17.56 → 18.92 → 23.16 | 14.92 → 17.72 → 16.52 → 14.57 → 15.26 → 18.95 | 1055 → 1048 → 1056 → 1061 → 1042 → 1035 | 1555 → 1555 → 1553 → 1551 → 1491 → 1480 | 973 → 1002 → 1048 → 949 → 1012 → 952 | 5.77 → 5.88 → 5.90 → 5.86 → 5.76 → 5.77 |

¹ Approximation from mean phase FPS and mirror count between polls.

| Phase | Landscape ms | Mirror ms | Graphics median ms | Graphics p95 ms | Over 16.67 ms / samples |
| --- | ---: | ---: | ---: | ---: | ---: |
| Runway | 5.77 → 7.73 → 7.14 → 7.60 → 7.67 → 6.82 | 8.26 → 9.14 → 8.13 → 9.40 → 9.11 → 7.96 | 11.60 → 11.73 → 11.40 → 11.14 → 11.40 → 12.39 | 19.66 → 19.20 → 20.97 → 18.74 → 19.07 → 21.89 | 12/107 → 13/108 → 16/107 → 9/117 → 10/105 → 16/91 |
| Climb | 5.11 → 7.21 → 6.29 → 6.95 → 6.88 → 6.49 | 7.08 → 8.42 → 7.41 → 8.88 → 8.59 → 7.34 | 10.88 → 11.08 → 11.40 → 10.75 → 12.19 → 13.70 | 16.32 → 21.17 → 21.56 → 17.50 → 18.29 → 23.66 | 2/40 → 6/39 → 8/40 → 3/43 → 8/41 → 12/31 |
| Final | 8.59 → 10.68 → 8.78 → 9.76 → 10.09 → 9.90 | 8.52 → 9.24 → 8.06 → 9.24 → 8.91 → 7.05 | 13.50 → 14.42 → 14.55 → 13.89 → 13.96 → 14.03 | 22.54 → 24.12 → 21.95 → 23.92 → 21.76 → 22.68 | 13/52 → 15/51 → 13/49 → 12/53 → 18/51 → 11/44 |
| Flare | 7.37 → 9.99 → 9.14 → 9.11 → 8.91 → 8.19 | 8.59 → 9.37 → 8.45 → 9.57 → 8.88 → 7.01 | 10.68 → 11.66 → 11.73 → 11.01 → 10.88 → 11.80 | 21.23 → 23.53 → 25.17 → 17.96 → 22.41 → 20.97 | 2/15 → 4/15 → 3/15 → 2/15 → 3/14 → 2/11 |
| Rollout | 8.55 → 10.49 → 9.40 → 9.96 → 10.35 → 9.50 | 9.37 → 10.42 → 9.18 → 10.78 → 10.03 → 8.00 | 11.93 → 12.26 → 11.99 → 11.53 → 11.66 → 12.32 | 23.59 → 20.05 → 21.23 → 18.29 → 20.58 → 20.45 | 5/55 → 5/50 → 5/51 → 5/55 → 6/52 → 5/44 |

| Memory in MiB | Preflight after GC | Peak | Parked after GC |
| --- | ---: | ---: | ---: |
| heap | 279.89 → 278.26 → 279.23 → 279.67 → 279.70 → 279.01 | 485.82 → 468.25 → 472.75 → 482.64 → 476.70 → 472.07 | 295.14 → 289.03 → 287.64 → 289.56 → 290.18 → 290.02 |
| backing | 693.37 → 692.87 → 688.95 → 686.72 → 687.37 → 670.17 | 1148.77 → 986.85 → 1135.92 → 1118.67 → 1090.07 → 1067.96 | 745.09 → 740.57 → 740.54 → 739.30 → 757.57 → 733.24 |
| workerHeap | 62.38 → 45.19 → 39.19 → 65.41 → 37.03 → 53.65 | 84.15 → 59.08 → 67.19 → 65.41 → 50.48 → 57.27 | 32.03 → 54.44 → 31.85 → 31.18 → 37.33 → 45.03 |
| rendererRSS | 2417.17 → 1662.28 → 3264.23 → 2503.31 → 2486.50 → 2362.64 | 2565.86 → 2036.39 → 3395.97 → 2811.16 → 2903.09 → 2553.78 | 1469.78 → 1811.56 → 2064.33 → 2101.67 → 1782.19 → 1574.33 |
| gpuRSS | 1248.14 → 819.19 → 1190.92 → 1328.66 → 1074.92 → 1305.05 | 1259.14 → 840.42 → 1236.53 → 1337.91 → 1098.14 → 1340.09 | 353.22 → 413.31 → 520.05 → 581.59 → 423.34 → 365.00 |

| Phase | Cockpit FPS | Cockpit p95 ms | Transform ms | Object sync ms | Scene render ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Runway | 52.20 → 48.48 → 49.73 → 55.21 → 48.98 → 38.19 | 33.40 → 33.40 → 33.40 → 33.30 → 33.40 → 33.40 | 0.59 → 0.68 → 0.44 → 0.43 → 0.50 → 0.70 | 2.65 → 3.26 → 3.51 → 2.56 → 2.82 → 3.80 | 7.71 → 10.11 → 11.26 → 9.76 → 10.77 → 14.85 |
| Climb | 50.59 → 53.22 → 47.33 → 53.07 → 47.26 → 36.81 | 33.40 → 33.40 → 33.40 → 33.40 → 33.40 → 49.90 | 0.68 → 0.78 → 0.47 → 0.53 → 0.53 → 0.67 | 2.77 → 3.55 → 3.71 → 2.73 → 2.91 → 3.91 | 7.92 → 10.78 → 11.48 → 9.80 → 11.06 → 14.49 |
| Final | 43.00 → 46.55 → 41.02 → 44.52 → 41.48 → 31.83 | 33.40 → 33.40 → 33.40 → 33.40 → 33.40 → 50.10 | 0.70 → 0.73 → 0.41 → 0.48 → 0.53 → 0.73 | 3.44 → 4.05 → 4.17 → 3.30 → 3.52 → 5.12 | 12.68 → 15.53 → 16.34 → 15.49 → 15.45 → 21.56 |
| Flare | 50.97 → 55.42 → 47.39 → 53.21 → 49.71 → 41.46 | 33.40 → 33.30 → 33.40 → 33.30 → 33.40 → 33.40 | 0.60 → 0.67 → 0.41 → 0.43 → 0.48 → 0.48 | 3.12 → 3.53 → 3.85 → 2.94 → 3.19 → 3.53 | 11.58 → 12.61 → 13.49 → 13.90 → 14.13 → 15.06 |
| Rollout | 52.17 → 55.28 → 50.51 → 55.99 → 52.01 → 42.64 | 33.40 → 33.30 → 33.40 → 33.30 → 33.40 → 33.40 | 0.68 → 0.76 → 0.41 → 0.43 → 0.41 → 0.54 | 3.07 → 3.50 → 3.39 → 2.43 → 2.64 → 3.26 | 10.56 → 12.31 → 12.03 → 10.79 → 11.36 → 13.86 |


## Verification and reproduction

The corrected renderer ran 26 comparison flights plus a separate trace. All completed with no page errors. Chrome reported 20 aborted requests across those 27 flights. After changing the default to M80, a further production flight with `m81=1` confirmed the same 84 prepared pipelines and zero preparation failures. Its 42.20 FPS on final is a separate smoke result. Prototype flights and diagnostic captures are excluded from the comparison tables.

Final paused comparisons against M80 used Pilot, Dashboard, LX9070, Radio, Switches, CU-34, Wide and Exterior. Per-channel mean absolute differences ranged from 0.001 to 0.209 out of 255 and p95 from 0 to 1. All views had 285 registered and 66 active panel draws with no duplicate mesh registrations. Both builds passed main and reserve bus clicks, the flight instrument wheel and radio supply click. The default path was checked separately against archived M80. These samples do not establish pixel identity across all poses or weather.

The production build, 314 focused checks and 650 foundation checks passed with zero skips. Suites overlap. The separate generic foundation WebGPU smoke and extended endurance tests were not run.

Use Node 22. M76 is 1ce3343. The subsequent production previews are successive local builds based on that HEAD. Keep their original previews running on ports 4277–4281. Local captures, logs and bundles stay in ignored storage. The M81 flag below selects the same code path measured before the default changed. Use the emitted capture directories in order.

```sh
npm run build -- --outDir tmp/m81-production --emptyOutDir
node_modules/.bin/vite preview --outDir tmp/m81-production --host 127.0.0.1 --port 4282 --strictPort
# In another shell
node --test tests/m7{4,5,6,7,8,9}*.test.mjs tests/m80-*.test.mjs tests/m8-*.test.mjs tests/babylon-*.test.mjs tests/as33me-*.test.mjs tests/as33-flight.test.mjs tests/lx-cockpit-interaction.test.mjs
npm run test:foundation
node scripts/m77-views.mjs --m81
node scripts/m78-controls.mjs --m81
flight() {
  local opt=0
  if [ "$1" = 4282 ]; then opt=1; fi
  M81="$opt" M74_URL="http://127.0.0.1:$1/" node scripts/m74-flight.mjs "$2" || return 1
}
for mode in pace gpu cpu memory timer pace queue cockpit; do flight 4282 "$mode" || break; done
for port in 4277 4278 4279 4280 4281 4282; do flight "$port" pace || break; done
for port in 4282 4281 4280 4279 4278 4277; do flight "$port" memory || break; done
for mode in pace cockpit cpu; do for port in 4282 4281; do flight "$port" "$mode" || break; done; done
M81_TRACE=1 flight 4282 pace
M81_TRACE=1 flight 4281 pace
# Replace the recorded directories on rerun
node scripts/m74-report.mjs tmp/m74-pace-uFQeDu tmp/m74-gpu-xOhMMR tmp/m74-cpu-zV1Q2D tmp/m74-memory-yjsSuh tmp/m74-timer-qWyLFG tmp/m74-pace-pSMAfy tmp/m74-queue-2Lo7pO tmp/m74-cockpit-TUhiDx >tmp/m81-summary.json
node scripts/m75-compare.mjs --m81 tmp/m7{6,7,8,9}-summary.json tmp/m8{0,1}-summary.json >tmp/m81-tables.md
node scripts/m80-controls-report.mjs --m81 tmp/m74-pace-WgQM0h tmp/m74-pace-BxFPwy tmp/m74-pace-guXxbc tmp/m74-pace-RNSXFD tmp/m74-pace-SNRyWb tmp/m74-pace-s9ar37 tmp/m74-memory-LrxudL tmp/m74-memory-9OM2J2 tmp/m74-memory-bQ6h8A tmp/m74-memory-tsHHXI tmp/m74-memory-uzGjvV tmp/m74-memory-LTnudF >tmp/m81-ctrl.md
node scripts/m74-report.mjs tmp/m74-pace-9v5w0a tmp/m74-pace-PPnwh1 tmp/m74-cockpit-yXErDY tmp/m74-cockpit-F6f0SG tmp/m74-cpu-REenDo tmp/m74-cpu-LPt7Lf >tmp/m81-reverse.json
```

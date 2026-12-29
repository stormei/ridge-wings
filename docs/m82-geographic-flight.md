# M82 · Geographic scenery in continuous flight

[Runtime and coverage](geographic-scenery.md) describes the site registry, loaded terrain rings, regional water, solar observer and asset-specific settings. [M81](m81-rendering.md) describes the previous renderer. M82 keeps the M80 renderer as the normal default and makes the integrated Bjorli scenery available from other airports.

## Bjorli comparison

The archived M81 build predates the integrated airfield. This comparison includes revised airfield assets, scenery streaming, lighting, water and the field's adaptive resolution policy. Both AS 33 Me builds used the M81 renderer flag to keep the renderer selection fixed. The production previews were separate, with the archived M81 on 4282 and M82 on 4288. The M82 sources include the pending M77–M81 changes on top of 1ce3343.

Apple M5, 16 GiB, macOS 26.6.2, Chrome 159.0.8154.113 headless, Metal WebGPU, 1440 × 900, DPR 1. AC and lid open. Thermal samples were fair except the first M82 start at nominal. The [M74 plan](../benchmarks/m74.json) uses M66 clouds, M72/M73 and right10 wind. Each flight ran from a cold start through takeoff and climb, reset to final, then landed and parked. The camera switches approximately 2.2 s into final except in the cockpit control. The cross-country test below uses a separate session.

## Same-session control

One additional uninstrumented flight per build, M81 then M82. Both had the lid open on AC and fair thermal state. Both parked successfully. M81 reported three aborted requests and M82 none. No browser errors were observed. A single pair does not establish statistical significance.

| Phase | M81 FPS | M82 FPS | Change | p95 ms M81 → M82 | Gaps over 50 ms M81 → M82 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Runway | 56.66 | 52.90 | −6.6% | 33.3 → 33.4 | 1 → 5 |
| Climb | 53.33 | 51.24 | −3.9% | 33.3 → 33.4 | 0 → 2 |
| Final | 39.82 | 41.88 | +5.2% | 33.4 → 33.4 | 10 → 18 |
| Final after 3 s | 40.62 | 44.74 | +10.1% | 33.4 → 33.4 | 3 → 4 |
| Flare | 48.40 | 50.81 | +5.0% | 33.4 → 33.4 | 0 → 0 |
| Rollout | 50.61 | 53.45 | +5.6% | 33.4 → 33.3 | 1 → 1 |

M82 improved average final FPS in this pair. It also had 14 long gaps in the first three seconds of final, versus seven for M81. The reset and camera switch are the first places to investigate. The separate GPU samples show costlier reflections on every phase. The renderer RSS peak increased by 551 MiB but parked renderer RSS after GC decreased by 165 MiB. Investigate transient allocations before interpreting the peak as retained memory.

## Eight-flight series

Each cell reads M81 → M82. M81 uses its archived eight-flight series. M82 ran the same eight modes sequentially. The two plain flights bracket instrumented work. Keep these timing runs separate from the CPU, GPU, queue, memory and cockpit runs. All eight M82 flights had zero page errors and zero failed pipelines. The GPU, CPU, memory and cockpit runs each recorded two aborted network requests. These captures do not identify their URLs.

The first plain M82 run slowed down during final and rollout. It had 52 long frames even after the first three seconds of final, compared with four during the repeat. The first flight completed at 56.9 kt, zero bounces and a 246 m roll. Keeping the slow observation matters for assessing consistency.

CPU and render times are instrumented wall time per frame. Writes and KiB are WebGPU buffer updates per frame in the memory run. On final the CPU run used terrain scales 1.00–0.85 for M81 and 0.76 for M82. Cloud buffers were 490 × 306 down to 416 × 260 and 547 × 342 respectively. Thus the CPU improvement cannot be separated from the change in workload. The dash marks a missing timing window.

GPU pass values are the last rolling medians in the phase. Graphics timestamps are a separate sample of submitted graphics work. The whole-frame timer had zero valid samples in both builds. Do not add the pass medians or interpret process RSS as dedicated VRAM. Memory values are sampled peaks and forced-GC checkpoints. The suites include no forced GC during plain frame timing.

| Phase | First FPS | Repeat FPS | First p95 ms | Repeat p95 ms | Gaps >50 ms, both runs |
| --- | ---: | ---: | ---: | ---: | ---: |
| Runway | 42.29 → 59.26 | 41.61 → 52.72 | 33.40 → 16.80 | 33.40 → 33.40 | 14 → 7 |
| Climb | 41.52 → 50.77 | 41.16 → 50.26 | 33.40 → 33.40 | 33.40 → 33.40 | 14 → 6 |
| Final | 30.55 → 23.42 | 33.37 → 42.91 | 50.00 → 66.70 | 50.00 → 33.40 | 45 → 81 |
| Flare | 41.57 → 28.24 | 42.05 → 50.77 | 33.40 → 50.00 | 33.40 → 33.40 | 0 → 4 |
| Rollout | 43.53 → 19.77 | 42.78 → 52.88 | 33.40 → 83.20 | 33.40 → 33.40 | 5 → 132 |

| Phase | CPU ms | Render ms | Draws | Writes | KiB | Mirror passes/s¹ |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Runway | 25.74 → 18.99 | 21.07 → 15.37 | 911 → 857 | 1103 → 1059 | 675 → 579 | 7.30 → 7.52 |
| Climb | 26.77 → 19.16 | 20.66 → 14.91 | 889 → 859 | 1078 → 1062 | 831 → 648 | 10.41 → 11.00 |
| Final | 35.47 → 22.37 | 28.46 → 17.94 | 1170 → 1057 | 1580 → 1502 | 1233 → 1005 | 7.74 → 7.99 |
| Flare | — → 16.89 | — → 13.57 | 1162 → 1057 | 1581 → 1504 | 1114 → 990 | 8.52 → 9.41 |
| Rollout | 23.16 → 18.10 | 18.95 → 14.53 | 1035 → 1038 | 1480 → 1479 | 952 → 867 | 5.77 → 5.95 |

¹ Approximation from mean phase FPS and mirror count between polls.

| Phase | Landscape ms | Mirror ms | Graphics median ms | Graphics p95 ms | Over 16.67 ms / samples |
| --- | ---: | ---: | ---: | ---: | ---: |
| Runway | 6.82 → 5.67 | 7.96 → 8.75 | 12.39 → 11.27 | 21.89 → 19.53 | 16/91 → 14/116 |
| Climb | 6.49 → 5.77 | 7.34 → 8.16 | 13.70 → 11.14 | 23.66 → 19.00 | 12/31 → 4/41 |
| Final | 9.90 → 10.35 | 7.05 → 9.14 | 14.03 → 12.45 | 22.68 → 22.22 | 11/44 → 14/59 |
| Flare | 8.19 → 7.93 | 7.01 → 9.18 | 11.80 → 10.22 | 20.97 → 20.51 | 2/11 → 1/17 |
| Rollout | 9.50 → 10.09 | 8.00 → 10.98 | 12.32 → 11.40 | 20.45 → 16.91 | 5/44 → 3/55 |

| Memory in MiB | Preflight after GC | Peak | Parked after GC |
| --- | ---: | ---: | ---: |
| heap | 279.01 → 266.83 | 472.07 → 468.15 | 290.02 → 278.10 |
| backing | 670.17 → 679.36 | 1067.96 → 1044.14 | 733.24 → 725.11 |
| workerHeap | 53.65 → 52.64 | 57.27 → 70.13 | 45.03 → 49.39 |
| rendererRSS | 2362.64 → 2966.50 | 2553.78 → 3105.22 | 1574.33 → 1409.00 |
| gpuRSS | 1305.05 → 1150.09 | 1340.09 → 1238.86 | 365.00 → 322.42 |

| Phase | Cockpit FPS | Cockpit p95 ms | Transform ms | Object sync ms | Scene render ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Runway | 38.19 → 54.11 | 33.40 → 33.30 | 0.70 → 0.40 | 3.80 → 2.81 | 14.85 → 11.05 |
| Climb | 36.81 → 53.36 | 49.90 → 33.30 | 0.67 → 0.43 | 3.91 → 2.72 | 14.49 → 10.70 |
| Final | 31.83 → 48.29 | 50.10 → 33.40 | 0.73 → 0.38 | 5.12 → 3.05 | 21.56 → 13.65 |
| Flare | 41.46 → 57.63 | 33.40 → 16.80 | 0.48 → 0.38 | 3.53 → 2.62 | 15.06 → 11.06 |
| Rollout | 42.64 → 58.08 | 33.40 → 16.80 | 0.54 → 0.31 | 3.26 → 2.44 | 13.86 → 10.97 |

## Continuous Molde to Bjorli flight

**Passed.** The AS 33 Me started airborne at 3,900 m MSL above Molde and glided 75.60 km to the Bjorli reference point. The test pilot commanded the controls through 248,165 JSBSim steps at 120 Hz without repositioning or pausing. The flight continued beyond the field. Closest horizontal distance was 0.98 m, minimum simulated ground clearance was 502.66 m and maximum horizontal movement per rendered frame was 7.62 m. The separate Bjorli tests cover takeoff and landing.

The isolated production build used the default renderer, M66 clouds, chase camera and zero wind, turbulence and ridge settings. At 4× speed the flight took 34 min 28 s simulated and 8 min 39 s elapsed. The same machine and viewport ran on AC with the lid open and fair thermal readings at both ends. This accelerated run includes live captures and polling. It has no matched M81 crossing.

* Bjorli was first sampled resident 13.86 km out, visible at 10.83 km and in full detail at 4.85 km. All 38 samples inside 5 km reported three grounded buildings, no model errors and full field lighting.
* Coastal detail and inland channels both registered. Regional water loaded 21 tiles, evicted 12 and ended with nine resident. There were no failed shore updates, page errors or failed pipelines.
* All 509 samples had a visible imagery layer covering the aircraft and zero reported fallback tiles. Chrome still recorded 256 failed ArcGIS requests. Coverage bounds alone cannot verify every texture. The approach captures showed terrain, river and runway.
* Across 28,857 frames the mean was 55.63 FPS, with 33.3 ms p95 and 27 gaps over 50 ms. Inside 5 km the mean was 44.80 FPS, with 33.4 ms p95 and nine such gaps.

Sampled memory in MiB during flight, without forced GC. A single crossing cannot establish long-term retention.

| Metric | First | Peak | Last |
| --- | ---: | ---: | ---: |
| JS heap | 340 | 420 | 326 |
| Backing storage | 770 | 1520 | 1317 |
| Renderer RSS | 2393 | 2566 | 1656 |
| GPU process RSS | 1091 | 1118 | 301 |

## Reproduction

Use Node 22 and Chrome with WebGPU. Keep the old M81 preview and capture directories separate. Store logs and captures under ignored local storage. Use a fresh directory for each series.

```sh
npm run build -- --outDir tmp/m82-production
node_modules/.bin/vite preview --outDir tmp/m82-production --host 127.0.0.1 --port 4288 --strictPort
# In a second terminal
mkdir -p tmp/m82
for mode in pace gpu cpu memory timer pace queue cockpit; do
  M81=1 M74_URL=http://127.0.0.1:4288/ node scripts/m74-flight.mjs "$mode" || break
done
# Set the eight printed directories as positional arguments in run order.
node scripts/m74-report.mjs "$@" > tmp/m82/summary.json
node scripts/m75-compare.mjs --m82 tmp/m81-summary.json tmp/m82/summary.json
node scripts/m82-endurance.mjs
node scripts/m82-route-report.mjs "$ROUTE_DIR" # use the printed directory
```

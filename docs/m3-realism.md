# M3 • Bjorli atmosphere, ground detail and sustained performance

Work stayed on `feature/m0-m1-simulator-foundation`. M0 is `6643ec5`, M1 is `ff52a29`, M2 is `dbe41e0`. Verification changes are in `8ce8c4c` and `11228f6`. The M3 runtime ends at `e33b2bb`. No files under aircraft or public/jsbsim-data changed since M0. The AS 33 Me was the existing test vehicle. No changes to its model, cockpit, drive, airframe, coefficients or fixed step.

The lead integrated the three changes, the shared weather status, the replay harness and production browser runs. Agents air_m3, visual_m3 and perf_m3 implemented separate changes. qa_m3 independently read the changes, wrote the [module comparison](../scripts/m3-verify.mjs) and [capture analysis](../scripts/m3-verify-visual.mjs), and ran both against all three revisions. The lead repeated both comparisons. See the [M2 report](m2-regional.md) for input provenance, terrain conventions and prior limitations.

## Decisions and measurements

1. **Imported wind** (`61a8669`). A second surface correction reduced even a supplied 10 m wind to 50.23% of its reference speed in a multilayer profile. A surface-only profile discarded its wind layer. In src/atmosphere, weather-import now retains that level through time and regional sampling. soaring-weather applies the existing smooth 0.48 to 1 multiplier only up to the reference height above local ground. Pressure heights remain relative to the airport. The vector stays constant above the highest available wind until another profile or a control offset changes it. This affects imported profiles wherever used, including outside Bjorli. Presets are unchanged. The sub-10 m curve and endpoint hold are modeling assumptions.

   QA used the 090° 6 kt vector from the [rolling NOAA ENML report](https://tgftp.nws.noaa.gov/data/observations/metar/stations/ENML.TXT), ENML 180720Z read for 18 July 2026, as the 10 m input. The script pins that value with an optional synthetic 12 kt northerly at 80 m. It tests the decoded vector on flat ground at one column, without terrain flow, regional weighting, slider rounding or turbulence. The test does not validate a Bjorli forecast.

   | Absolute vector error in m/s | M0 | M1 | M2 | M3 |
   |---|---:|---:|---:|---:|
   | Surface only at 10 m | 1.779477 | 1.779477 | 1.779477 | 0.000003 |
   | Two levels at 10 m | 1.536100 | 1.536100 | 1.536100 | 0.000003 |
   | Two levels at 45 m | 0.729902 | 0.729902 | 0.729902 | 0.000003 |
   | Two levels at 80 m | 0.000005 | 0.000005 | 0.000005 | 0.000005 |

   Over six out-and-back traversals covering 122.08 km, 36,001 finite fair-weather samples at 10 Hz covered one simulated hour. The complete air vector hash matched M2 twice. Absolute ridge velocity p95 was 0.25869 m/s at M0 and M1, 0.26342 at M2 and M3. The 580 terrain crossings also matched M2. A separate 36,000-step 120 Hz WASM glide at 30 and 144 Hz render schedules matched M2 at 60 Hz exactly. Minimum clearance was 202.64 m versus 199.69 m for M0 and M1 under the same contact sampler. These are regression checks for unchanged preset weather.

2. **Photo detail** (`7717813`). The standard, high and ultra Bjorli paths in src/rendering/babylon/{bjorli-ground,flight-shaders}.js reuse the cinematic luminance residual. One conditional coarser mip lookup raises local detail without another texture binding. Gain is limited to ±14.96% before lighting, gated by natural surface coverage, blend edges, close scan contribution, distance and pixel footprint. The cinematic path retains its existing pass.

   QA fixed rectangles on M2 before measuring M3. RMS of pixel luma minus its 3 × 3 mean increased in all nine comparisons. Mean luma changed by at most 0.141 out of 255. Each measured frame had zero active loads, zero fallback tiles and 192 cached tiles.

   | Local contrast change | vs M0 | vs M1 | vs M2 |
   |---|---:|---:|---:|
   | Valley | +1.00% | +2.62% | +2.47% |
   | Ridge | +10.04% | +8.87% | +10.18% |
   | High | +5.83% | +5.77% | +4.03% |

   The valley crop contains trees and the high view has faint canopy reflections. The M2 and M3 ridge captures show consistent panel and skyline registration at preview scale. The paused display still reads POSITION LOST. Contrast alone cannot establish added geographic resolution, motion stability or subjective realism.

3. **Tile lifetime** (`e33b2bb`). src/scenery/terrain/terrain-stream.js tracks active readers through eviction, oversize loads and disposal. src/app/game.js and terrain-departure.js scope elevation reads, ordinary draws and parent fallback draws to the reader lifetime. Legacy load callers can keep references and do not get early disposal. The decoded budget remains 48 MiB. The same commit updates the surface-only weather status.

   Under 2,048 distinct 256 px requests all revisions evicted 1,856 bitmaps. M0–M2 explicitly closed none of the evictions and closed 192 resident images at disposal. M3 closed 1,855 while a reader held the first, 1,856 after release and 2,048 after disposal. A separate 10,000-tile test closed all 9,808 evictions. In the three stationary browser crops M3 recorded 681 closes for 681 evictions in each view. M1 and M2 reported zero closes. M0 did not expose this counter.

## WebGPU comparisons

Apple M5 MacBook Air, 16 GiB, macOS 26.6.2, headless Chrome 159.0.8154.108, device scale 1. [Foundation plan](../benchmarks/foundation.json) with standard rendering, high trees, low clouds, soaring preset, 21 June at 14:00, 12 kt from 260°. Production 1920 × 1080 runs used four stationary views and a 30-second live cross-country segment. Values are in M0 / M1 / M2 / M3 order. Frame p99 was 16.8 ms throughout. The M3 median was 16.7 ms. The valley CPU sample rose 0.58 ms over M2. Single capped runs cannot establish a speedup or isolate shader cost.

| Scenario | FPS | Simulator CPU ms/frame |
|---|---|---|
| Valley | 59.80 / 60 / 60 / 60 | 10.36 / 8.76 / 8.88 / 9.46 |
| Apron | 59.80 / 60 / 60 / 60 | 4.32 / 3.72 / 3.91 / 3.95 |
| Ridge | 60 / 60 / 60 / 60 | 7.54 / 7.39 / 7.48 / 7.10 |
| High | 60 / 60 / 60 / 60 | 7.29 / 7.23 / 7.26 / 7.13 |
| Cross-country | 59.67 / 60 / 60 / 60 | 8.73 / 8.53 / 8.48 / 8.43 |

### Repeated route with normal imagery

[Regional route](../benchmarks/regional.json), same machine, browser and weather, standard cockpit, 1280 × 720. Three rapid round trips, 420 frames per leg and 3.5 seconds to settle. Scripted camera movement is separate from the flight model. Per-leg collection and screenshots are outside the timed windows. Some outbound points still had active requests. The M0 and M1 bundles used a single entry. M2 and M3 used the normal production build. Imagery timing and work per run varied.

| Build | FPS | p99 ms | Page heap MiB on three returns | Evictions |
|---|---:|---:|---|---:|
| M0 | 59.04 | 33.3 | 243.43 / 245.59 / 247.66 | 7,926 |
| M1 | 56.48 | 33.4 | 243.92 / 245.55 / 247.38 | 8,799 |
| M2 | 58.54 | 33.3 | 227.19 / 229.74 / 231.25 | 8,810 |
| M3 | 58.54 | 33.3 | 225.82 / 229.14 / 230.21 | 9,089 |

M3 closed all 9,089 evictions, finished with seven atlases (170 MiB base), 48 MiB of decoded tiles, 41.25 MiB of detail heights and zero active loads. Its page heap rose 4.39 MiB between returns one and three. Backing storage rose from 450.44 to 454.19 MiB. Frame pacing matched M2. The abrupt tonal boundary visible across trees and hillside on the rapid return persists. Its source remains unresolved.

### Controlled tile replay

The new `--offline` option builds on the regional runner. All four single-entry bundles use archived source with the same current unmodified assets. The replay builder redirects the two Bjorli tile endpoints to local test URLs while retaining per-tile keys. The preview serves a single SHA-256 checked Terrarium PNG from the existing M2 cache at every key for both imagery and external elevations. This deliberately artificial workload removes provider variance and cannot assess geographic fidelity, JPEG cost or network behavior. Local DTM assets are unchanged. External HTTP requests are blocked for this replay.

Six accelerated round trips cover the same horizontal distance as the hour of weather probes. At 120 frames per leg they do not simulate an hour of flight or measure an hour of wall time. After 1.5 s at each end, four consecutive observations 100 ms apart must show no reported active, pending or height work. Page and dedicated worker V8 heap statistics follow explicit garbage collection via Chrome DevTools. The runner discards samples if the stream restarted during collection. Browser storage uses navigator.storage.estimate(). The status updates on ring completion. Several polls may read the same snapshot. M0 exposes only active jobs and M1 omits height counters. A zero reading cannot prove complete quiescence. These measurements exclude native GPU allocation.

The M0 pilot overlapped other checks and reported 12 active requests at its first collection. It failed the idle gate and was excluded. The harness now rechecks after collection. M1, M2, M3 and a fresh M0 ran sequentially using that check. The table shows first and sixth returns in MiB. The worker column sums used V8 heap across four workers and excludes their separate backing storage. Browser origin storage here was entirely Cache Storage.

| Build | FPS | p99 ms | Page heap | Page backing | Worker heap | Cache Storage | Evictions |
|---|---:|---:|---|---|---|---|---:|
| M0 | 56.84 | 33.4 | 249.33 → 254.73 | 431.33 → 445.72 | 9.04 → 9.05 | 200.19 → 360.42 | 8,002 |
| M1 | 56.88 | 33.4 | 248.64 → 254.69 | 440.12 → 443.75 | 9.04 → 9.06 | 200.42 → 362.79 | 7,994 |
| M2 | 56.77 | 33.4 | 249.19 → 255.61 | 434.44 → 441.39 | 9.03 → 9.05 | 214.14 → 364.80 | 8,094 |
| M3 | 57.22 | 33.4 | 249.80 → 255.80 | 437.26 → 444.54 | 9.03 → 9.06 | 210.35 → 346.23 | 7,500 |

QA independently recomputed each result from 1,440 frame intervals. M3 closed all 7,500 evictions. Its final worker backing storage was 27.69 MiB. It also processed fewer tiles than M2. The same camera path does not force identical tile requests because ring selection is time dependent. A single 0.45 FPS difference does not demonstrate higher throughput. M3 page heap rose 6.00 MiB and browser cache storage grew 135.88 MiB. Explicit disposal improves bitmap lifetime. These results do not demonstrate lower total memory use.

## Verification and limits

| Gate | Result | Evidence |
|---|---|---|
| Reference wind transfer and repeatable preset flight | PASS | Four input cases, pinned terrain hour and fixed-step glide |
| Me freeze | PASS | Git comparison to M0, AS 33 Es and Me flight checks and WebGPU cockpit smoke |
| Local image contrast | PASS | Three fixed terrain crops compared independently with each baseline |
| Laptop target | PASS | All five 1080p scenarios exceeded 30 FPS in both browser and simulator timing |
| Bitmap release and bounded decoded cache | PASS | Mock held-reader test, on-route counters, 48 MiB ceiling |
| Production and regression | PASS | Node 22.23.5. Vite production build with large chunk warning. 1,285 npm tests and 252 focused checks passed with zero skips, plus water type check. Chrome smoke covered unsupported WebGPU handling, exterior, cockpit and controls. Atlas versus full canvas had zero changed bytes. |
| Clean rapid-return image | FAIL | Existing tonal boundary persists. No assertion about its cause. |
| Long-session memory plateau, native GPU memory, RTX 5070 Ti at 1440p | NOT VERIFIED | Accelerated tests on one laptop. No driver-level memory capture or desktop reference GPU. |
| Forecast accuracy, sub-10 m wind, motion stability and regional crack freedom | NOT VERIFIED | Input conformance and selected captures cannot establish those properties. |

## Reproduction

From the repository root with Node 22.12+ on the 22 line and Chrome installed, use npm ci on a fresh checkout. Launch with npm run dev and open [Bjorli with the Me](http://127.0.0.1:4173/?location=bjorli&aircraft=as33me). Use a fresh build directory. Keep generated artifacts under ignored tmp. On this machine a temporary preload redirected writes to the Arcus CG, Arcus spin and Discus 2b import reports into tmp during npm test. Use a disposable checkout for the broad suite if preserving existing reports.

```sh
npm run test:foundation
npm test
node scripts/m3-verify.mjs
node scripts/m2-verify-terrain.mjs --fetch --hour --flight
npm run build -- --outDir tmp/m3-final
FLIGHTLINE_BUILD_DIR=tmp/m3-final FLIGHTLINE_SMOKE_DIR=tmp/m3-smoke npm run test:flight-webgpu
node scripts/foundation-benchmark.mjs tmp/m3-final
node scripts/regional-endurance.mjs tmp/m3-final
node scripts/m3-replay-build.mjs
```

The first terrain run needs network access to populate the pinned dataset. Omit --fetch once cached. The last command builds M0, M1, M2 and committed HEAD and prints a fresh base directory. Assign that path to BASE. Run each without concurrent benchmarking. Pass the four printed result directories to regional-compare in milestone order. Avoid mixing online and offline inputs.

```sh
for rev in m0 m1 m2 m3
do
  node scripts/regional-endurance.mjs "$BASE/$rev/dist" standard --offline
done
```

Local evidence for this run follows. The foundation comparator labels its two columns M0 and M1 regardless of input. They mean baseline and candidate respectively. Capture directories contain local evidence only. No provider imagery is committed.

```sh
for run in 83IUj8 kGIQk3 OCujTN
do
  node scripts/foundation-compare.mjs tmp/foundation-run-$run tmp/foundation-run-V2cwyI
done
node scripts/m3-verify-visual.mjs tmp/foundation-run-{83IUj8,kGIQk3,OCujTN,V2cwyI}
node scripts/regional-compare.mjs tmp/regional-{lclsZw,P4Yzd2,99ZbEm,P1D5Ej}
node scripts/regional-compare.mjs tmp/regional-{mzEpuE,euFpzU,LC8qo8,LhDpia}
```

The three new regression files are tests/m3-air-wind.test.mjs, tests/m3-perf-stream.test.mjs and tests/m3-visual-ground.test.mjs. scripts/foundation-check.mjs includes them. scripts/m2-verify-terrain.mjs adds the archived M2 comparison and hour option. scripts/m3-replay-build.mjs pairs with scripts/regional-endurance.mjs and scripts/regional-compare.mjs. AGENTS.md links this report.

**Recommended M4** • Investigate retention with a wall-clock soak, matched request traces and heap snapshots. Separate Cache Storage policy and provider rights from native bitmap lifetime. Isolate the rapid-return boundary with controlled canopy and terrain passes. Validate the wind profile against colocated soundings before tuning shear or sub-10 m behavior.

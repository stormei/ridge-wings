# M130 — Adaptive scheduling and M125 comparison

The frozen reference is [M125 with thermal indicators off](https://github.com/stormei/ridge-wings/commit/42fb067de201235ad455a02cd4485348aaaa7a85). Both builds used the same public assets, AS 33 Me, simulation settings and startup path. Changes span [vegetation](m126-vegetation.md), [terrain](m127-terrain-pages.md), [target scheduling](m128-render-graph.md), [parallel elevation sampling](m129-grid.md) and the scheduler below.

## Scheduling decisions

The flight renderer measures wall time from world scheduling through simulation and rendering submission. This CPU-side interval includes any browser waits during that work. It is distinct from both the animation callback interval and GPU execution. The controller clips spikes at twice the soft limit and smooths increases faster than recovery. Unsupported or stale GPU readings are ignored. Babylon's asynchronous render pass counter is sampled every 105 submissions on supported adapters, away from other profilers. The sample has eight submissions to arrive and expires after 120 frames. It is a pressure signal that may omit compute, uploads and separately timed targets.

The controller uses the larger of smoothed CPU time and the available GPU sample, compared with the existing 14 ms soft limit. Four consecutive requests advance one level, eight frames below the lower recovery threshold release one. Moderate demand starts at 98% of the limit and critical demand at 112% or sustained pacing misses. Critical and moderate recovery thresholds are 106% and 93%. Suspension resets the history.

| Level | Soft world budget | Speculative upload ceiling |
|---|---:|---:|
| Normal | 4.6 ms | 8 MiB |
| Moderate | 3.8 ms | 4 MiB |
| Critical | 3.1 ms | 0 |

Existing stricter gates remain. Critical pressure also influences optional probes and warmup. Urgent terrain, first captures, local traffic, terrain contact and bounded waits keep their existing priority. The controller changes no image quality settings, physics parameters, draw distances, material variants or vegetation density. Use `?adaptive=0` to return to the previous scheduler or `?gputiming=0` to disable GPU sampling. The controller publishes its current state in `canvas.dataset.frameBudget` under `adaptive`.

## Reproduction

Node 22.23.5, macOS arm64, Apple M5, Chrome 159.0.8154.113 WebGPU, default Bjorli AS 33 Me airborne free flight at 1280 × 800 with DPR 1. Power and lid state unrecorded. Run the build at each revision in its own output directory. The local APFS clone avoids duplicating the large public tree. Use a normal public asset copy elsewhere.

```sh
# Set BUILD to baseline-build at M125, then verified at M130.
export BUILD=verified
node --input-type=module -e "import {build} from 'vite'; await build({build:{outDir:'tmp/m130/'+process.env.BUILD,copyPublicDir:false}})"
cp -cR public/ tmp/m130/$BUILD/
export FLIGHT_REPORT_DIR=tmp/m130
node scripts/m121-vegetation.mjs tmp/m130/baseline-build base1
node scripts/m121-vegetation.mjs tmp/m130/baseline-build base2
node scripts/m121-vegetation.mjs tmp/m130/verified tuned1
node scripts/m121-vegetation.mjs tmp/m130/verified tuned2
node scripts/m122-compare.mjs tmp/m130/{base1,base2,tuned1,tuned2}-bjorli
node --test --test-concurrency=6 tests/*forest*.test.mjs tests/*vegetation*.test.mjs tests/*terrain*.test.mjs tests/babylon-*.test.mjs tests/m{7-schedule,15-mirror,76-rendering,85-rendering}.test.mjs tests/m12[2-9]-*.test.mjs tests/m130-load.test.mjs tests/lift-*.test.mjs tests/thermal-vision.test.mjs
npm run test:foundation
node scripts/m130-acceptance.mjs tmp/m130/verified
FLIGHT_ISOLATED=1 node scripts/m130-acceptance.mjs tmp/m130/verified
node scripts/m114-flight.mjs tmp/m130/verified m130 molde
```

## Bjorli timing

Two 16-second flights per build, about 600 m each, fresh browser instances. Both M125 runs preceded the final M130 runs. Two exploratory flights between the baseline runs led to a correction. Initially moderate pressure accumulated into critical pressure even after frame cost fell. Both exploratory flights spent all sampled world frames under a limited budget. The final runs limited 281 and 491 of 931 world frames respectively. The exploratory runs are excluded from the comparison. Timing used the ordinary nonisolated browser path and includes M130's default adaptive GPU samples (11 per run). The separate visual and isolated worker checks are excluded.

| Callback intervals | M125 | M130 |
|---|---:|---:|
| Samples | 1,878 | 1,876 |
| Median | 16.7 ms | 16.7 ms |
| p95 | 16.8 ms | 16.8 ms |
| p99 | 33.3 ms | 33.3 ms |
| Over 25 ms | 5 + 35 | 25 + 18 |
| Over 50 ms | 0 + 0 | 1 + 0 |

No demonstrated frame rate improvement. The longer intervals varied substantially between runs. No browser errors were reported in the four timed flights. End captures showed comparable aircraft, forest, settlement, cloud and ridge coverage. This comparison measures the combined default configuration. It cannot establish a gain for individual modules or predict cross-country stability. No endurance run or full GPU memory profile was performed.

## Validation

The production Vite build succeeded. The focused suite passed 449 tests. The foundation command passed its 653 checks and the water type check. Suites overlap. Production runs used the measured build directly in place of rebuilding through the optional foundation WebGPU wrapper.

The isolated Bjorli runway check processed 501,672 terrain vertices in parallel across 11 jobs with no reported errors. The ordinary candidate processed 548,618 WASM vertices across 13 jobs on the serial path. These are separate launches and different job mixes. The parity fixture in M129 used identical inputs. Cross-origin isolation is opt-in because remote imagery support must be checked before enabling the headers for a deployment.

An initial untimed A/B check overlapped the isolated run and headless tests. Its resolution assertion failed. The existing dynamic landscape scaler selected a smaller internal size in the candidate. The comparison was repeated serially with the same resolution assertion and the same output settings.

The serial check passed at 1280 × 800 for both the cockpit and exterior with the new paths enabled and disabled. Runway captures showed comparable aircraft, treeline and terrain coverage. Streaming counts and camera pitch varied slightly between launches. No pixel identity is claimed. In the enabled exterior sample, the distant pass received 72,380 candidate instances over six pages. The graph reused the compiled order on 532 of 721 submissions. Terrain layout sharing avoided an estimated 6,385,640 bytes across 76 shared views. These counters do not measure total GPU memory or the number of surviving trees. The far forest pass itself reserves about 14 MiB plus scratch. Sparse imagery repairs were exercised using controlled queue tests.

The Molde production smoke check passed for chase, cockpit, gear, motor travel, flaps, resize and return to exterior.

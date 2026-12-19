# M6 • Memory retention, WebGPU uploads and continuous endurance

The AS 33 Me cockpit at Bjorli completed an uninterrupted 61-minute WebGPU camera replay. We eliminated a reproducible shadow mesh retention path. The atlas now uses fewer copy commands and spends spare reservations on hidden updates. **The paired short test did not show a frame rate gain.**

## Scope and ownership

The branch is `feature/m0-m1-simulator-foundation`. Controls are [M0](simulator-foundation.md) `6643ec5`, [M1](foundation-engineering.md) `ff52a29`, [M2](m2-regional.md) `dbe41e0`, [M3](m3-realism.md) `0cf061e`, [M4](m4-validation.md) `2dca4e0` and [M5](m5-validation.md) `47449b1`. The aircraft and public/jsbsim-data trees match M0. The changes are in shared rendering code and diagnostics. Aircraft presets, the Me drive, models and flight dynamics are unchanged.

| Commit | Work |
|---|---|
| `3d9f426` | memory_m6 traced retained meshes and changed scenery-shadows.js, regional-heap.mjs and tests/m6-memory.test.mjs |
| `de7fa8b` | upload_m6 changed terrain-atlas.js, flight-frame-budget.js, materials.js and renderer.js under src/rendering/babylon, with tests/m6-upload.test.mjs |
| `5439fb3` | qa_m6 independently exercised each archived implementation in scripts/m6-verify-{retention,uploads,hidden}.mjs. Includes the [memory](m6-memory.md) and [upload](m6-upload.md) notes |
| `9d9acca` | endurance_m6 wrote scripts/m6-endurance.mjs, tests/m6-endurance*.test.mjs and the [protocol](m6-endurance.md). The lead wrote regional-continuous.mjs and updated regional-endurance, regional-compare, m2-verify-terrain, m3-replay-build, m3-verify-visual, m5-captured and foundation-check in scripts |

The lead ran the browser sessions, repeated the archived comparisons and integrated the work. Isolated replay builds used the complete M6 runtime at `de7fa8b`. Subsequent commits cover diagnostics, tests and documentation.

## Conditions

Apple M5 MacBook Air, 16 GiB, macOS 26.6.2, headless Chrome 159.0.8154.108, Babylon 9.40.0 WebGPU, device scale 1, Node 22.23.5. Standard settings, high trees, low clouds, soaring preset, 21 June at 14:00, 12 kt from 260°, lift guide off. See the [flight plan](../benchmarks/foundation.json). Regional runs use the [1280 × 720 route](../benchmarks/regional.json) between the runway and a point 10.17 km away. Offline runs serve the same pinned PNG at every image and elevation address, isolating cache and update behavior. The inspector moves the camera with JSBSim paused. Offline imagery cannot establish scenery fidelity.

## 1. Continuous endurance

The M5 runner stopped for collection at turns. Its largest leg had 991.95 s beyond its recorded motion. M6 switches legs inside the same browser callback, with asynchronous checkpoints, a visibility guard and three clocks. The rejection limits were set before the run at one second for a single gap and 500 ms for clock disagreement. We used macOS caffeinate -i for the lifetime of the process. No trace instrumentation, forced collection, screenshots or idle waits occurred during motion. The one-round-trip pilot passed partial checks and correctly failed full-duration acceptance.

| Measure | M6 |
|---|---:|
| Complete round trips / moving frames | 60 / 216,000 |
| Animation / monotonic / wall seconds | 3,661.970 / 3,661.947 / 3,662.032 |
| Maximum clock disagreement / wall gap | 85.1 / 142 ms |
| Mean / slowest 1% equivalent FPS | 58.98 / 28.95 |
| p95 / p99 / longest interval | 16.8 / 33.3 / 133.4 ms |
| Gaps over 50 ms | 37 |
| Evictions / image closes | 309,754 / 309,754 |
| Full / partial atlas updates | 107 / 8,396 |
| Updates in spare reservations | 2,309 |

The four complete 15-minute periods averaged 59.39, 59.58, 59.36 and 57.69 FPS with 2, 3, 7 and 24 stalls over 50 ms respectively. The remaining 62 seconds had one more stall. Late-session pacing weakened. There was no direct temperature measurement. Only M6 has the continuous run. Differences from the M5 paused results cannot establish a speedup.

The seven atlases accounted for 170 MiB of base texels. Staging used 6 MiB and decoded images stayed within 48 MiB at checkpoints. Ten bind-cache resets occurred. The final drain reported no pending, failed or fallback tiles. Browser process RSS does not establish device memory use.

| MiB after forced collection | Before motion | After motion |
|---|---:|---:|
| Main V8 used | 258.93 | 245.29 |
| Main backing storage | 432.44 | 457.45 |
| Four worker heaps | 9.13 | 6.72 |
| Worker backing storage | 28.55 | 28.83 |
| Origin storage | 103.14 | 473.25 |

These readings include startup and cache warmup. Main backing grew by 25.02 MiB and origin storage reached the same endpoint as M5. Intermediate V8 samples include transient allocations. Their slope cannot be compared to M5's +13.60 MiB per hour after forced collection. Two collected endpoints cannot prove indefinite stability.

## 2. Retained objects

Independent tests of 120 shadow rebuilds found 119 disposed structures reachable through the far material at each M0–M5 revision. M6 retained none. Both material maps now have one live key instead of 120 keys. The headless control verified the active assignments on every rebuild.

The 18-round-trip Chrome diagnostic corroborated this finding. We took heap snapshots after the first and last returns and grouped shortest strong paths. M5 had 19 then 325 structures reached through material mesh maps. M6 had zero at both checkpoints, with one structure and one crown still on active paths. Other retainers, including Babylon active mesh arrays, remain visible. This test isolates a reference chain. It does not assign the full M5 heap slope to those objects.

| Paused diagnostic | M5 | M6 |
|---|---:|---:|
| Main heap MiB after collection | 248.53 → 248.20 | 248.88 → 248.74 |
| Main backing MiB | 406.24 → 446.86 | 433.32 → 444.79 |
| Worker heap MiB | 9.25 → 9.39 | 9.23 → 9.38 |
| Evictions and closes | 27,363 | 26,731 |

The diagnostic used 120 frames per leg with explicit collection at each end. An overlapping redundant M5 run was stopped to conserve disk space. Headless tests and builds also overlapped some diagnostic intervals. No timing comparison uses these sessions. The separate uninterrupted session ran alone.

## 3. Upload work

The independent texel oracle replayed 60 shifts per revision. Batching two adjacent tile rows in one staging band cut WebGPU copy commands from 984 to 528 against **each** M0–M5 baseline. Texture contents, 60 submissions, 168 incoming strips and the 6 MiB staging budget matched. Fewer commands do not imply fewer bytes.

After visible synchronization, M6 can use one spare reservation to update a dirty resident atlas behind the viewer. In the five-atlas test, the largest burst dropped from five to one. A counterexample with five successive replacements of a single hidden image cost 80 MiB at M6 versus 16 MiB in every control. Earlier versions skipped the intermediate replacements. This tradeoff matters when the same region changes repeatedly before reveal.

### Paired six-lap captures

Each timing window contains 1,440 moving frames. M0–M4 reference FPS were 56.84, 56.88, 56.77, 57.22 and 56.77 using the [M5 comparison set](m5-validation.md). Their p99 was 33.4 ms. Two new pairs used identical instrumentation, with M5 first in A and M6 first in B.

| Metric | A M5 | A M6 | B M5 | B M6 |
|---|---:|---:|---:|---:|
| FPS | 56.40 | 55.71 | 55.42 | 56.51 |
| p95 ms | 33.3 | 33.3 | 33.3 | 33.3 |
| p99 ms | 33.4 | 33.4 | 50.0 | 33.4 |
| Gaps over 50 ms | 2 | 1 | 4 | 2 |
| Total incoming base MiB | 2,213.60 | 2,136.29 | 2,228.59 | 2,058.25 |
| Hidden uploads | 0 | 15 | 0 | 10 |
| Upload draws without a reservation | 28 | 26 | 34 | 24 |
| Median CPU ms on upload draws | 12.9 | 14.1 | 13.7 | 12.6 |
| p95 CPU ms on upload draws | 28.5 | 39.8 | 27.4 | 32.0 |

The last three rows come from cumulative counter differences across submissions, excluding the initial draw and including setup and idle work. CPU time includes the rest of each draw. Totals include startup. M6 moved 3.49% and 7.64% fewer bytes in these runs. Individual worker completions vary. Running first predicted higher FPS in both pairs. Upload-frame CPU p95 worsened both times. We retained the batching and scheduling changes for the verified reduction in commands and controlled burst size. They provide no basis for claiming lower latency.

## 4. Production checks

The [five-scenario plan](../benchmarks/foundation.json) uses 1920 × 1080 and live imagery. The first four views are stationary. Cross-country includes 30 seconds of live flight. Every M6 view exceeded the 30 FPS laptop threshold in both simulator and browser measurements.

| FPS | M0 | M1 | M2 | M3 | M4 | M5 | M6 | M6 p99 ms |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Valley | 59.80 | 60.00 | 60.00 | 60.00 | 59.80 | 60.00 | 59.41 | 33.3 |
| Apron | 59.80 | 60.00 | 60.00 | 60.00 | 60.00 | 60.00 | 60.00 | 16.8 |
| Ridge | 60.00 | 60.00 | 60.00 | 60.00 | 60.00 | 60.00 | 60.00 | 16.8 |
| High | 60.00 | 60.00 | 60.00 | 60.00 | 60.00 | 60.00 | 60.00 | 16.8 |
| Cross-country | 59.67 | 60.00 | 60.00 | 60.00 | 59.64 | 59.60 | 58.17 | 33.4 |

The separate live imagery regional route averaged 59.04 / 56.48 / 58.54 / 58.54 / 57.87 / 56.95 / 55.51 FPS from M0 through M6. All p99 values were between 33.3 and 33.4 ms. M6 had the lowest average in this set. Provider timing varies.

M5 and M6 valley previews showed consistent cockpit and skyline alignment. The paused instrument still reads POSITION LOST. The fixed valley, ridge and high crops changed local contrast by +1.46%, +0.02% and +0.04% versus M5, with a maximum absolute mean luma difference of 0.14 on a 255-point scale. These views cannot rule out transient artifacts. The WebGPU smoke test compared an updated 2048² atlas with a full upload and found zero differing bytes. A deliberately missing z18 tile recovered on request two.

### Repeat of slower scenarios

M5's historical p99 was 16.8 ms in all five views. To check the two slower scenarios again, we rebuilt the M5 control using the same Vite configuration with all five changed runtime modules supplied by git show from `47449b1` and identical public assets. We ran M5 then M6 for each scenario separately using the optional scenario argument of foundation-benchmark.mjs. Both were 1920 × 1080 with no recorded browser errors.

| Repeat | M5 FPS | M6 FPS | M5 p99 ms | M6 p99 ms | M5 → M6 gaps above 20 ms |
|---|---:|---:|---:|---:|---:|
| Valley | 57.61 | 59.80 | 33.4 | 16.8 | 12 → 1 |
| Cross-country | 59.70 | 59.00 | 16.8 | 33.3 | 8 → 29 |

The valley regression did not reproduce. The cross-country regression did. The repeats are in tmp/foundation-run-{NtYWWM,b5yD8v,twmEjx,43zLqh} in table order. They do not isolate a single cause. The cross-country M6 run had 13 hidden uploads. Compare the same worker completion sequence with and without hidden preparation before attributing the regression.

## Acceptance

| Criterion | Outcome | Scope |
|---|---|---|
| Uninterrupted WebGPU motion | PASS | One standard cockpit session on the laptop with independent clock and renderer checks |
| Shadow proxy lifetime | PASS | All archived controls reproduced retention. M6 cleared both maps |
| Fewer shift commands and lower controlled burst peak | PASS | Exact texel checks, fixed staging budget and separate scheduling workload |
| Consistent frame pacing improvement | FAIL | Higher upload draw CPU p95 in both pairs and lower mean on the live regional route |
| Build and regressions | PASS | Vite build with large chunk warnings, 1,316 full tests, 283 focused checks, zero skips or failures, water type check, Chrome smoke and tile recovery |
| AS 33 Me freeze and fixed timestep | PASS | Unchanged protected trees and 36,000-step WASM glide at 120 Hz, identical M2–M5 digest at 30 and 144 Hz rendering |
| Driver memory, indefinite plateau, hour of live flight, thermal equilibrium, 1440p RTX 5070 Ti | NOT VERIFIED | Limited instrumentation, fixture replay and laptop hardware |
| Universal crack freedom and absence of all streaming-related state corruption | NOT VERIFIED | Selected captures and regression scenarios only |

**Recommended M7** • Measure the GPU cost of each shift, incoming strip and mip update. Test a per-atlas byte budget with cancellation of superseded hidden updates. Use repeatable worker arrivals, both benchmark orders and an independent live crossing to gate tail latency. Preserve the new retention and continuity checks.

## Reproduction

Use Node 22.12+ on the 22 line and npm ci. Launch with npm run dev and open [Flightline](http://127.0.0.1:4173/?location=bjorli&aircraft=as33me). Run the broad suite in a disposable checkout because it writes aircraft reports. This run used a local preload redirecting those three writes to ignored tmp. The final additional renderer-count assertion was rechecked against the actual hour and all 12 M6 tests.

```sh
npm test
npm run test:foundation
node scripts/m6-verify-retention.mjs
node scripts/m6-verify-uploads.mjs
node scripts/m6-verify-hidden.mjs
node scripts/m5-trace.mjs
node scripts/m5-verify-pacing.mjs
node scripts/m5-verify-field.mjs --fetch
node scripts/m2-verify-terrain.mjs --fetch --hour --flight
npm run build -- --outDir tmp/m6-production
FLIGHTLINE_BUILD_DIR=tmp/m6-production FLIGHTLINE_SMOKE_DIR=tmp/m6-smoke npm run test:flight-webgpu
node scripts/babylon-terrain-recovery.mjs tmp/m6-production
node scripts/foundation-benchmark.mjs tmp/m6-production
node scripts/regional-endurance.mjs tmp/m6-production
git diff --exit-code 6643ec5 HEAD -- aircraft public/jsbsim-data
```

Omit --fetch after the initial archive and tile downloads. Follow the [memory](m6-memory.md) and [continuous](m6-endurance.md) protocols separately. On macOS prefix the hour command with caffeinate -i to prevent idle sleep while that process runs. Keep the machine awake and the display context available. For paired scheduling tests use node scripts/m3-replay-build.mjs m5 m6 --capture and the printed BASE. Run node scripts/regional-endurance.mjs "$BASE/m5/dist" standard --offline and the corresponding m6 command, then repeat in reverse order. Never use the --capture build for continuous acceptance.

### Local evidence

Raw browser output, archives and screenshots remain in ignored storage. Substitute the corresponding new directories on another machine. The historical two-input comparison labels the inputs M0 and M1 for every pair.

```sh
node scripts/m6-endurance.mjs tmp/regional-48D20g --baseline tmp/regional-xBeg1w
node scripts/regional-compare.mjs tmp/regional-{oDomfi,yTxvDf}
grep 'Mesh retainers' tmp/m6-{roots,new-roots}.log
for run in S94HrU KOAshC bOa4mq bpzPwL
do
  node scripts/m5-captured.mjs tmp/regional-$run
done
node scripts/regional-compare.mjs tmp/regional-{mzEpuE,euFpzU,LC8qo8,LhDpia,LLreq0,S94HrU,KOAshC}
node scripts/regional-compare.mjs tmp/regional-{mzEpuE,euFpzU,LC8qo8,LhDpia,LLreq0,bpzPwL,bOa4mq}
node scripts/regional-compare.mjs tmp/regional-{lclsZw,P4Yzd2,99ZbEm,P1D5Ej,tHuSyE,fAVv1d,cpRPeU}
node scripts/m3-verify-visual.mjs tmp/foundation-run-{83IUj8,kGIQk3,OCujTN,V2cwyI,ce8yPS,iZTRkI,PLg0PJ}
for run in 83IUj8 kGIQk3 OCujTN V2cwyI ce8yPS iZTRkI
do
  node scripts/foundation-compare.mjs tmp/foundation-run-$run tmp/foundation-run-PLg0PJ
done
```

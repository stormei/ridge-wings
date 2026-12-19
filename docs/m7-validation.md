# M7 • GPU latency attribution, adaptive uploads and sustained pacing

The scheduler limits speculative work while preserving immediate visible updates. It eliminated four redundant full replacements in a controlled workload. **A consistent pacing improvement was not demonstrated.** The repeated live crossings are more informative than the single favorable capture in the production suite.

## Scope and workflow

Branch `feature/m0-m1-simulator-foundation`. The historical controls are [M0](simulator-foundation.md) `6643ec5`, [M1](foundation-engineering.md) `ff52a29`, [M2](m2-regional.md) `dbe41e0`, [M3](m3-realism.md) `0cf061e`, [M4](m4-validation.md) `2dca4e0`, [M5](m5-validation.md) `47449b1` and [M6](m6-validation.md) `83494d8`. No aircraft assets, presets, Me drive or JSBSim data changed.

- gpu_m7 implemented [opt-in timing](m7-gpu.md) in terrain-latency.js and terrain-atlas.js. schedule_m7 implemented [adaptive scheduling](m7-schedule.md) in terrain-atlas.js, flight-frame-budget.js, renderer.js and materials.js. Runtime commit `fbaa55c` includes tests/m7-gpu.test.mjs and tests/m7-schedule.test.mjs, and supplies the new dependency to the M6 archived checks.
- qa_m7 independently checked the scheduler, raw timestamps and failure paths. pace_m7 built the [crossing comparator](m7-comparison.md) and independently recalculated all eight paired runs. The lead reviewed and integrated the work, built the controls, ran Chrome and repeated the tests. Commit `4ce9569` includes scripts/m7-{comparison,control,latency,verify-latency,verify-schedule}.mjs, tests/m7-comparison.test.mjs, the three method notes and updates to the existing foundation and regional tools. The final report adds per-second gap counts and an AGENTS.md link.

Apple M5 MacBook Air with 16 GiB, macOS 26.6.2, Chrome 159.0.8154.108 headless WebGPU, device scale 1, Babylon 9.40.0 and Node 22.23.5. All runs use the existing AS 33 Me at Bjorli. The [plan](../benchmarks/foundation.json) uses 21 June at 14:00, soaring, wind from 260° at 12 kt, low clouds, high trees and lift guide off. The production suite uses 1920 × 1080 and live imagery. The [regional route](../benchmarks/regional.json) uses 1280 × 720 standard cockpit inspection with JSBSim paused. Its offline mode uses a single pinned PNG for every terrain and image address. These offline views cannot establish scenery accuracy.

## 1. GPU measurements

The first two diagnostic flights used empty compute passes. All intervals in the first were unresolved, despite Chrome exposing timestamp-query. An isolated copy test reproduced all-zero timestamps with empty markers and returned nonzero readings with a one-workgroup dispatch. The final probe uses dispatches. The initial one-shift scheduler trial also increased the mixed trace from 44.25 to 69.19 MiB. A cumulative allowance restored 44.25 MiB. The preliminary RR8nUu and b30o7j crossings (57.50 and 57.77 FPS) and q3nVW1 and SwrwO6 empty-marker profiles are excluded from the final comparisons.

Three instrumented 30-second flights compared the final adaptive default with eager M6 behavior and visible-only work. For each partial-update stage the table gives **median / p95 ms (valid count)**. Each queue figure covers all updates in the window.

| Policy | Active / hidden | Shift GPU | Exposed strips GPU interval | Mips GPU | Queue completion |
|---|---:|---:|---:|---:|---:|
| Adaptive | 20 / 8 | 0.131 / 0.393 (14) | 0.131 / 2.687 (17) | 0.262 / 1.835 (19) | 9.0 / 37.0 |
| Eager | 20 / 14 | 0.131 / 0.590 (12) | 0.197 / 0.459 (17) | 0.197 / 0.328 (19) | 8.7 / 43.5 |
| Visible only | 21 / 0 | 0.131 / 0.328 (11) | 0.197 / 0.328 (20) | 0.131 / 0.328 (20) | 12.1 / 33.2 |

The analyzer verifies the nanosecond strings before conversion. Raw readings were multiples of 65,536 ns. We excluded one nonmonotonic series in each of the first two flights and omitted zero-length spans. Medians therefore describe resolvable positive spans. Below 20 samples p95 is the maximum. The queue includes earlier work and callback delay. Strip markers cross queue submissions. The diagnostic adds passes and isolates mip encoding. These times overlap and cannot be added together. Older milestones lack these probes. The policy controls are experiments in one build.

Of 10, 11 and 3 intervals over 20 ms respectively, only one in each flight contained an update start. Delayed work can affect later frames. These results do not establish the dominant cause of stalls. No profiled run enters the production comparison.

## 2. Scheduling checks

Under low pressure, one unused reservation can prepare one small partial update. The incoming byte allowance falls from 8 to 4 MiB as CPU work increases, then to zero under pressure. Each resident can receive at most one base image of speculative bytes between material lookups. Timing readbacks are asynchronous and disabled in the ordinary measurements. CPU pressure drove adaptation in those flights.

| Controlled demand | M0–M5 each | M6 | M7 |
|---|---:|---:|---:|
| Five replacements of one full image, MiB | 16 | 80 | 16 |
| Four distinct partial updates, peak writes | 4 | 1 | 1 |
| Same updates under 17 ms pressure, peak writes | 4 | 1 | 4 |
| Four distinct full replacements, peak writes | 4 | 1 | 4 |
| Seven repeated partial shifts, MiB | 16 | 21.875 | 31.625 |
| Eleven repeated partial shifts, MiB | 16 | 34.375 | 31.625 |

Skipping a revision can require a full replacement on reveal. The seven-shift case shows this cost. We retained the cumulative cap because it bounds speculative traffic during long hidden sequences and preserves cheap consecutive shifts in the mixed and five-update traces. The eager and off overrides remain available for controlled comparisons.

## 3. Paired crossings

Fresh M6 production control followed by M7 in pairs A and C, reverse order in B and D. Only A's M6 capture started with seven resident atlases. The other seven started with six. All runs used the original 30-second window, including startup effects.

| Pair | M6 → M7 FPS | M6 → M7 p99 ms | M6 → M7 gaps over 20 ms | M6 → M7 hidden updates |
|---|---:|---:|---:|---:|
| A | 59.90 → 59.27 | 16.8 → 33.3 | 3 → 21 | 13 → 6 |
| B | 59.30 → 59.57 | 33.2 → 16.8 | 19 → 13 | 13 → 7 |
| C | 59.67 → 58.67 | 16.8 → 33.3 | 10 → 40 | 14 → 4 |
| D | 58.90 → 59.27 | 33.3 → 33.3 | 31 → 22 | 12 → 6 |

The first run in each pair had fewer gaps over 20 ms. No gap exceeded 50 ms. The median within-pair FPS change was −0.18. Total hidden updates fell from 52 to 23. The median paired change in timed incoming MiB was zero. Fewer preparations need not reduce total traffic.

M6 → M7 gaps above 20 ms rose from 63 to 96. Removing the first five seconds still leaves 25 → 48. The 18–23 second interval accounts for 20 → 45, with 21 concentrated in M7 pair C. This interval was identified after looking at the data. Nine of ten recorded CPU draws above 30 ms occurred early with one synchronous pipeline creation. All ten spent more than 20 ms in object synchronization. That stage includes work beyond terrain. These observations motivate separate cold and warm tests. They do not isolate a scheduler effect.

## 4. Production and regional controls

The separate production suite passed the 30 FPS laptop target in both browser and simulator readings. The single cross-country view had 14 intervals over 20 ms and none over 50 ms. Use the paired results above to assess reproducibility.

| FPS | M0 | M1 | M2 | M3 | M4 | M5 | M6 | M7 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Valley | 59.80 | 60.00 | 60.00 | 60.00 | 59.80 | 60.00 | 59.41 | 60.00 |
| Apron | 59.80 | 60.00 | 60.00 | 60.00 | 60.00 | 60.00 | 60.00 | 60.00 |
| Ridge | 60.00 | 60.00 | 60.00 | 60.00 | 60.00 | 60.00 | 60.00 | 60.00 |
| High | 60.00 | 60.00 | 60.00 | 60.00 | 60.00 | 60.00 | 60.00 | 60.00 |
| Cross-country | 59.67 | 60.00 | 60.00 | 60.00 | 59.64 | 59.60 | 58.17 | 59.54 |
| Regional, live imagery | 59.04 | 56.48 | 58.54 | 58.54 | 57.87 | 56.95 | 55.51 | 56.82 |
| Regional, short offline | 56.84 | 56.88 | 56.77 | 57.22 | 56.77 | 56.40 | 55.71 | 56.77 |

The five 1080p M7 p99 values were 16.8 ms. The regional runs use 720p, with three round trips for live imagery and six for offline. Their p99 was 33.4 ms in both M6 and M7. Historical snapshots differ in worker and network timing. The offline trace captured 127 arrivals in 3,650 submissions. Replay reproduced the observed reservation count on every frame.

At preview scale the M6 and M7 valley cockpit and terrain remained aligned. POSITION LOST persists on the paused instrument. The M7 fixed luma crops changed local contrast by −1.60%, −0.02% and less than 0.01% in the valley, ridge and high views respectively versus M6. Mean luma differed by less than 0.09 on a 255-point scale. The Chrome smoke test found zero differing bytes in a 2048² atlas comparison. The injected missing tile recovered on the second request.

## 5. Uninterrupted replay

The [M6 protocol](m6-endurance.md) passed on M7. The uninstrumented replay completed 59 round trips, advancing 1,800 renderer frames per leg. Animation, monotonic and wall time were 3,601.673, 3,601.644 and 3,601.693 seconds. Maximum clock disagreement was 49.5 ms. Maximum wall gap was 158 ms. All 304,615 evictions closed their images. The final idle checkpoint had no failures or fallback tiles. Seven atlases occupied 170 MiB of base texels and decoded imagery stayed within 48 MiB at checkpoints. Main V8 usage after forced collection changed from 259.31 to 245.10 MiB, with backing storage increasing from 431.26 to 458.88 MiB.

Only M6 and M7 have uninterrupted hour evidence. M6 completed one extra round trip. The comparison below stops both at leg 118, before final drain. M6 still had 12 active requests there, M7 had none. This limits the interpretation of small differences in bytes.

| First 212,400 moving frames | M6 | M7 |
|---|---:|---:|
| Mean FPS | 59.01 | 58.97 |
| p95 / p99 ms | 16.8 / 33.3 | 16.8 / 33.3 |
| Worst interval ms | 133.4 | 150.1 |
| Intervals over 20 / 50 ms | 3,438 / 36 | 3,520 / 42 |
| Slowest 1% equivalent FPS | 28.99 | 28.70 |
| Hidden / full / partial updates | 2,266 / 107 / 8,243 | 12 / 184 / 8,093 |
| Incoming base GiB | 88.47 | 87.94 |

The complete M6 run averaged 58.98 FPS with 37 stalls over 50 ms across 216,000 intervals. M6 recorded 2, 3, 7 and 24 such stalls in the four full quarters compared with 27, 10, 3 and 2 in M7. Thermal and system load history were not controlled. M7's final quarter averaged 59.56 FPS with a 16.8 ms p99. The opposite trends across runs do not establish a sustained gain. Suppressing almost all speculative shifts coincided with more full replacements and only 0.60% fewer bytes. Keep this tradeoff under review.

## Acceptance

| Criterion | Outcome | Evidence |
|---|---|---|
| Stage attribution | PASS | Positive timestamp samples for shifts, exposed strips and mips, independently recomputed. CPU and queue delay separate |
| Adaptive scheduling and bounded preparation | PASS | M0–M6 archived controls, pressure and repeat cases, immediate visible recovery |
| Consistent live or sustained pacing gain | FAIL | More slow intervals in both the paired and equal-length comparisons |
| Uninterrupted camera motion and residency | PASS | Three clocks, renderer counts, idle drain and balanced closures |
| Laptop target, build and checks | PASS | Vite build with large chunk warnings, 1,328 full tests, 295 focused checks, zero skips or failures, water type check, smoke and recovery |
| Frozen AS 33 Me and 120 Hz simulation | PASS | Protected trees unchanged. 36,000-step glide at 30 and 144 Hz rendering matched M2–M6 at 60 Hz with 202.64 m minimum clearance |
| Single cause of long frames, continuous live flight, driver memory, universal crack freedom and 1440p RTX 5070 Ti | NOT VERIFIED | Instrumented timings, selected views and laptop camera replay only |

**Recommended M8** • Isolate object synchronization and pipeline creation during cold arrivals and the 18–23 second cluster. Compare full replacement cost against contiguous partial shifts under identical recorded demand. Randomize run order and control temperature before adjusting the speculative limits further.

## Reproduction

Use Node 22.12+ on the 22 line and npm ci from a clean checkout. Start with npm run dev and open [Flightline](http://127.0.0.1:4173/?location=bjorli&aircraft=as33me). The broad tests write aircraft reports. Use a disposable checkout or isolate the writes. This run used a local preload redirecting three writes into ignored tmp. The matched-prefix reporting addition was subsequently checked against the completed captures and 18 endurance and M7 tests.

```sh
npm test
npm run test:foundation
node scripts/m7-verify-schedule.mjs
node scripts/m7-verify-latency.mjs
node scripts/m6-verify-retention.mjs
node scripts/m6-verify-hidden.mjs
node scripts/m6-verify-uploads.mjs
node scripts/m5-trace.mjs
node scripts/m5-verify-pacing.mjs
node scripts/m5-verify-field.mjs --fetch
node scripts/m4-verify-bind.mjs
node scripts/m2-verify-terrain.mjs --fetch --hour --flight
git diff --exit-code 6643ec5 HEAD -- aircraft public/jsbsim-data
npm run build -- --outDir tmp/m7-production
node scripts/m7-control.mjs
node scripts/foundation-benchmark.mjs tmp/m7-production
node scripts/regional-endurance.mjs tmp/m7-production
FLIGHTLINE_BUILD_DIR=tmp/m7-production FLIGHTLINE_SMOKE_DIR=tmp/m7-smoke npm run test:flight-webgpu
node scripts/babylon-terrain-recovery.mjs tmp/m7-production
```

Omit --fetch after the initial downloads. The control builder prints the M6 output directory and supplies M6 sources to Vite with shared public assets. Follow the [pair procedure](m7-comparison.md) twice. For diagnostic runs append --atlas-latency to the cross-country command for M7 and repeat with --uploads=eager and --uploads=off separately. For continuous motion use node scripts/m3-replay-build.mjs m7, set BASE to the printed directory, then run the following on macOS. The process prevents idle sleep for the lifetime of this command.

```sh
caffeinate -i node scripts/regional-endurance.mjs "$BASE/m7/dist" standard --offline --continuous
```

For short trace replay build with m7 --capture and run standard --offline without --continuous. Keep captures and tiles local. These commands use this machine's evidence directories. Substitute the printed run paths elsewhere.

```sh
node scripts/m7-latency.mjs tmp/foundation-run-{fGKtSo,B7a18r,OVwXI3}
node scripts/m7-comparison.mjs --history tmp/foundation-run-{83IUj8,kGIQk3,OCujTN,V2cwyI,ce8yPS,iZTRkI,PLg0PJ} --pairs tmp/foundation-run-{1rD8hJ,Yh6rPi,ys4AKX,rkDEG4,IqpsWX,aO2nf6,dOTkyX,KcVNPW}
node scripts/m6-endurance.mjs tmp/regional-w5gJec --baseline tmp/regional-48D20g
node scripts/m5-captured.mjs tmp/regional-qS6y8m
node scripts/regional-compare.mjs tmp/regional-{mzEpuE,euFpzU,LC8qo8,LhDpia,LLreq0,S94HrU,KOAshC,qS6y8m}
node scripts/regional-compare.mjs tmp/regional-{lclsZw,P4Yzd2,99ZbEm,P1D5Ej,tHuSyE,fAVv1d,cpRPeU,eTJLXq}
node scripts/m3-verify-visual.mjs tmp/foundation-run-{83IUj8,kGIQk3,OCujTN,V2cwyI,ce8yPS,iZTRkI,PLg0PJ,Bg9Icb}
for run in 83IUj8 kGIQk3 OCujTN V2cwyI ce8yPS iZTRkI PLg0PJ
do
  node scripts/foundation-compare.mjs tmp/foundation-run-$run tmp/foundation-run-Bg9Icb
done
```

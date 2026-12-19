# M5 • Frame pacing, endurance and atmospheric field validation

On `feature/m0-m1-simulator-foundation`, the controls are [M0](simulator-foundation.md) `6643ec5`, [M1](foundation-engineering.md) `ff52a29`, [M2](m2-regional.md) `dbe41e0`, [M3](m3-realism.md) `0cf061e` and [M4](m4-validation.md) `2dca4e0`. The AS 33 Me at Bjorli remained frozen. The aircraft and public/jsbsim-data trees match M0.

## Decisions and evidence

1. **Pacing** • pacing_m5 changed [flight-frame-budget.js](../src/rendering/babylon/flight-frame-budget.js) and added tests/m5-pacing.test.mjs in `5e8a7e3`. An early design that advanced two grants increased the peak in 1,020 windows. Limiting advance to one fixed that regression. qa_m5 independently enumerated 15,552 arrival and pressure windows against the shared M0–M4 scheduler. The peak decreased in 2,730, held in 12,822 and increased in none. Simultaneous pairs fell from 29,243 to 24,810. The 75 ms watchdog can still bunch work at 10 Hz. trace_m5 produced a separate [4,096-frame replay](m5-pacing.md). Frames with multiple distant grants fell from 231 to 101. All revisions retained a maximum three-frame wait.
2. **Atmosphere** • air_m5 updated [atmosphere-profile.js](../src/atmosphere/atmosphere-profile.js) and tests/m5-air-field.test.mjs. An initial nearest-first implementation could skip a farther 700 hPa level. The revised model selects donors per pressure, combining wind and shear above a truncated column. qa_m5 tested the frozen parameters on four distinct Norwegian stations through 2025. Across 4,304 masked vectors RMS error was 10.147 m/s at M0–M3, 11.275 at M4 and 8.963 at M5. Errors rose against M0–M3 for Andøya and July. The [field report](m5-air.md) covers the separate 2,656-vector time test, assumptions and NOAA archive provenance. Commit `f343b9b` includes that report, ATTRIBUTION.md and scripts/m5-verify-field.mjs.
3. **Endurance** • The lead integrated the work, extended the regional runner, captured scheduler inputs, repeated comparisons and reviewed browser output. Commit `a200065` includes benchmarks/m5-pacing.json, scripts/m5-{trace,trace-replay,verify-pacing,captured,endurance}.mjs, docs/m5-pacing.md and updates to scripts/{foundation-check,m2-verify-terrain,m3-replay-build,regional-compare,regional-endurance}.mjs. Capture instrumentation runs only in isolated replay builds.

## Browser conditions

MacBook Air, Apple M5, 16 GiB, macOS 26.6.2, Chrome 159.0.8154.108 headless WebGPU, scale 1, Node 22.23.5. The [flight plan](../benchmarks/foundation.json) uses 21 June at 14:00, soaring, wind from 260° at 12 kt, high trees, low clouds, lift guide off. The [regional route](../benchmarks/regional.json) uses the standard cockpit at 1280 × 720. The camera moves between the runway and a point 10.17 km away. JSBSim is paused during the camera tests. The offline server uses the same pinned PNG at every image and height URL. This tests cache and upload behavior with controlled input. It cannot measure scenery quality.

### Extended replay

The M5 pacing build `5e8a7e3` ran the preset before the independent imported-wind change. The preset does not use that model. The session completed 59 round trips of 1,800 frames per leg, **212,400 moving frames over 3,656.52 s** of animation timestamps. The runner measured 6,787.33 s including collection and eight unusually long leg intervals. The largest interval took 1,026.63 s. The browser frame clock excluded most of those delays. The cause was not established. The start also overlapped a short M4 diagnostic run. This measures accumulated motion in one session with interruptions. Continuous thermal stability remains unverified.

| Motion minutes | FPS | p99 ms | Gaps over 50 ms |
|---|---:|---:|---:|
| 0–15 | 58.52 | 33.3 | 30 |
| 15–30 | 58.57 | 33.3 | 36 |
| 30–45 | 58.52 | 33.3 | 26 |
| 45–60 | 56.63 | 33.4 | 124 |
| Last 56.52 s | 59.81 | 16.8 | 0 |
| Overall | 58.09 | 33.4 | 216 |

Median 16.7 ms, p95 16.8 ms, worst 233.4 ms. The slowest 1% of intervals averaged the equivalent of 24.87 FPS. The trace includes setup and idle draws as well as motion. Replaying 9,484 arrivals across 229,131 submissions yielded identical ordered reservations on M0 through M5. There were 297 deferrals and zero early grants from the new pressure rule. The CPU-only model differed from observed reservation counts on ten frames. It omits wall timers, GPU feedback and subsequent worker timing. No ordinary-flight speedup is established.

### Retention

Each of 118 samples followed 1.5 s settling, four idle checks 100 ms apart, explicit main and worker collection and a fresh activity check. The runner found zero pending loads, unfinished blends, failed tiles or fallbacks at those checkpoints. All 315,251 evictions closed their images, leaving 192 decoded images within 48 MiB. Seven atlases peaked at 170 MiB of base texels, with 8,617 partial updates and 15 bind-cache resets.

| MiB | First return | First return after 15 min | Last return | Peak checkpoint |
|---|---:|---:|---:|---:|
| Main V8 used | 246.62 | 246.47 | 256.38 | 260.55 |
| Main backing | 449.10 | 456.47 | 460.32 | 460.41 |
| Four workers used | 9.34 | 6.71 | 6.72 | 9.36 |
| Worker backing | 28.81 | 28.83 | 28.83 | 28.83 |
| Origin storage | 443.47 | 471.83 | 473.25 | 473.25 |
| Renderer RSS | 1663.58 | 1095.89 | 1696.31 | 1819.41 |
| GPU process RSS | 315.06 | 213.53 | 291.08 | 352.14 |
| Browser RSS | 610.39 | 206.13 | 552.80 | 696.64 |

RSS uses Chrome process IDs and ps. It includes CPU allocations and shared pages. These measures overlap and cannot be summed or read as VRAM. The main heap still grew after warmup. Only M5 had the extended run. The shorter matched replays below supply the cross-version comparison.

Independent QA compared zero-based returns 2 and 58. At 2,201 and 2,195 bind creations since reset, used heap rose from 243.17 to 256.38 MiB. Grouping by 100-creation intervals and fitting heap against motion hours after subtracting each group's means gave **+13.60 MiB per motion hour** across 56 matched returns. Using 500-wide bins gave +13.72. The rate describes this run only. The retained objects could include measurement overhead. A full heap plateau was not observed.

### Physics and terrain

The separate hour of simulated fair-weather traversal produced the M2–M4 wind hash. At 580 crossings, p95 relief discontinuity remained 0.338 m versus 6.573 m at M0/M1. The 36,000-step unpowered WASM glide ran at 120 Hz. M5 at 30 and 144 Hz render schedules matched the 60 Hz M2–M4 digest exactly. Minimum clearance was 202.64 m versus 199.69 m under M0/M1 weather with the same contact surface. These are regression controls. The wind change affects imports only.

### Matched regional runs

The 6-lap offline runs have 1,440 moving intervals each. Historical M0–M3 means were 56.84 / 56.88 / 56.77 / 57.22 FPS, all p99 33.4 ms. The first historical M4 was 55.89 FPS at p99 49.9 ms. With matching trace probes on this rerun, M4 → M5 measured **56.77 → 56.73 FPS**, both p99 33.4 ms. Instrumentation affects timing. This small difference offers no evidence of faster rendering.

The additional probes in scripts/m3-replay-build.mjs and scripts/m5-captured.mjs sample cumulative base-level atlas bytes, Babylon creations and resets after budget.finish(). Differences exclude the initial draw. These samples include startup and idle draws. A reservation and a texture upload need not occur on the same frame.

| Submission class | M4 count | M4 median CPU ms | M5 count | M5 median CPU ms |
|---|---:|---:|---:|---:|
| No atlas upload or reset | 3,599 | 7.2 | 3,594 | 7.3 |
| Atlas upload | 103 | 12.6 | 107 | 12.1 |
| Reset only | 1 | 12.6 | 1 | 18.4 |

31 of 107 M5 atlas frames exceeded 14 ms, compared with 134 of 3,594 ordinary frames. Co-occurring work can also affect these timings. One reset per run is insufficient to estimate its cost. The hour trace predates this extra probe. It contains CPU pressure, arrivals and reservations, with bind counters sampled per leg.

### Production timing and visual checks

Four stationary views and one 30-second live segment used the same 1920 × 1080 plan on M0 through M5. All M5 p99 gaps were 16.8 ms. Both simulator and browser means exceeded the laptop target. The display cap limits comparisons. The ready times include provider latency.

| View | M0 FPS | M1 | M2 | M3 | M4 | M5 | M5 CPU ms | M5 ready s |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Valley | 59.80 | 60.00 | 60.00 | 60.00 | 59.80 | 60.00 | 9.34 | 8.81 |
| Apron | 59.80 | 60.00 | 60.00 | 60.00 | 60.00 | 60.00 | 3.75 | 6.71 |
| Ridge | 60.00 | 60.00 | 60.00 | 60.00 | 60.00 | 60.00 | 7.44 | 8.50 |
| High | 60.00 | 60.00 | 60.00 | 60.00 | 60.00 | 60.00 | 7.17 | 10.20 |
| Cross-country | 59.67 | 60.00 | 60.00 | 60.00 | 59.64 | 59.60 | 8.26 | 8.79 |

The lead compared the M4 and M5 valley previews. The cockpit and skyline alignment were consistent. POSITION LOST remains on the paused instrument. The fixed crops in scripts/m3-verify-visual.mjs showed M5 versus M4 local contrast changes of +0.52% in the valley, less than 0.01% at the ridge and −1.71% at altitude. Mean luma changed by at most 0.41 on a 255-point scale. These samples cannot exclude transient seams. No aircraft rendering change was made. Commit `7860883` adds the six-way visual comparison, cache-phase trend and per-draw probes.

Independent QA reviewed 30 production and 10 paired fixture screenshots and recomputed timing from the raw intervals. No obvious new visual break appeared at overview scale. The paired offline p95 rose **16.8 → 33.2 ms** as 71 → 77 of 1,440 intervals crossed 20 ms. Gaps over 50 ms fell from two to one. This sensitivity around the fifth percentile of slow frames warrants replication. The three-round-trip live imagery route averaged 59.04 / 56.48 / 58.54 / 58.54 / 57.87 / 56.95 FPS at M0–M5, with p99 between 33.3 and 33.4 ms. Six requests were still active at the first M5 checkpoint. The final checkpoint had zero active requests and 9,020 evictions. Live arrivals vary. The captured schedules give no basis for attributing the timing differences to the pressure rule.

## Acceptance

| Check | Outcome | Evidence |
|---|---|---|
| Deterministic reservation stress cases | PASS | Repeatable order, lower clustering and unchanged maximum frame wait |
| Measurable ordinary-flight pacing gain | FAIL | No changed grants in the hour trace, paired p95 worsened and live mean fell |
| Extended timed motion and terrain residency | PASS | 3,656.52 motion seconds, 118 idle checkpoints, balanced closures |
| Post-warmup main heap plateau | FAIL | Positive trend at comparable cache phases |
| Missing upper wind reconstruction | PASS | Lower aggregate spatial and temporal error than each baseline, subgroup exceptions above |
| Frozen aircraft, fixed timestep and preset regression | PASS | Unchanged trees, WASM digest and automated flight checks |
| Build, regression and recovery | PASS | Vite 8.2.2 with large chunk warnings, 1,304 full tests and 271 focused checks with zero skips or failures, water type check, Chrome smoke, identical 2048² atlas comparison, injected z18 miss recovered on request two |
| Laptop 30 FPS target | PASS | All five 1080p scenarios |
| Continuous thermal soak, driver memory, indefinite stability, 1440p RTX 5070 Ti target | NOT VERIFIED | Wall-clock gaps, process-level sampling and laptop hardware |
| Crack-free transitions everywhere, absence of all state corruption and local forecast accuracy | NOT VERIFIED | Selected views, a limited route and distant stations |

**Recommended M6** • Compare retained object graphs at matching cache phases with and without trace capture. Repeat the hour with explicit wall-clock discontinuity detection and GPU allocation instrumentation. Test upload scheduling under controlled completion bursts on real WebGPU and validate wind with closer, independent stations before further tuning.

## Reproduction and evidence

Use Node 22.12+ on the 22 line and npm ci on a clean install. Run npm run dev and open [Flightline](http://127.0.0.1:4173/?location=bjorli&aircraft=as33me) for interactive use. The broad suite writes reports. This run redirected three existing aircraft report writes into ignored tmp using a local preload. Use a clean disposable checkout for that suite.

```sh
npm test
npm run test:foundation
node scripts/m5-trace.mjs
node scripts/m5-verify-pacing.mjs
node scripts/m5-verify-field.mjs --fetch
node scripts/m2-verify-terrain.mjs --fetch --hour --flight
node scripts/m3-verify.mjs
node scripts/m4-verify.mjs
node scripts/m4-verify-bind.mjs
npm run build -- --outDir tmp/m5-production
FLIGHTLINE_BUILD_DIR=tmp/m5-production FLIGHTLINE_SMOKE_DIR=tmp/m5-smoke npm run test:flight-webgpu
node scripts/babylon-terrain-recovery.mjs tmp/m5-production
node scripts/foundation-benchmark.mjs tmp/m5-production
node scripts/regional-endurance.mjs tmp/m5-production
node scripts/m3-replay-build.mjs m4 m5 --capture
```

The first field and elevation runs need network access. Omit --fetch on subsequent runs. The build helper uses committed HEAD and local history. Set BASE to the printed build directory. Set HOUR to the replay directory printed by the last regional command below. The extra renderer probes now also run on new hour captures.

```sh
node scripts/regional-endurance.mjs "$BASE/m4/dist" standard --offline
node scripts/regional-endurance.mjs "$BASE/m5/dist" standard --offline
node scripts/regional-endurance.mjs "$BASE/m5/dist" standard --offline --hour
node scripts/m5-endurance.mjs "$HOUR"
node scripts/m5-captured.mjs "$HOUR"
```

Local evidence paths follow. Substitute corresponding new paths on another machine. The historical two-input comparator always labels its inputs M0 and M1. The outputs, screenshots and original tiles are intentionally untracked.

```sh
node scripts/m5-endurance.mjs tmp/regional-xBeg1w
for run in xBeg1w LLreq0 sXfJNU
do
  node scripts/m5-captured.mjs tmp/regional-$run
done
node scripts/regional-compare.mjs tmp/regional-{mzEpuE,euFpzU,LC8qo8,LhDpia,LLreq0,sXfJNU}
node scripts/regional-compare.mjs tmp/regional-{lclsZw,P4Yzd2,99ZbEm,P1D5Ej,tHuSyE,fAVv1d}
node scripts/m3-verify-visual.mjs tmp/foundation-run-{83IUj8,kGIQk3,OCujTN,V2cwyI,ce8yPS,iZTRkI}
for run in 83IUj8 kGIQk3 OCujTN V2cwyI ce8yPS
do
  node scripts/foundation-compare.mjs tmp/foundation-run-$run tmp/foundation-run-iZTRkI
done
git diff --exit-code 6643ec5 HEAD -- aircraft public/jsbsim-data
```

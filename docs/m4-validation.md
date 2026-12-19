# M4 • Long-duration resource stability, terrain transitions and atmospheric validation

M4 continues on `feature/m0-m1-simulator-foundation`. M0 is `6643ec5`, M1 is `ff52a29`, M2 is `dbe41e0`, and M3 is `0cf061e`. M4 runtime commits are `9e98ec8` (persistent storage), `eb82379` (transition coverage), `d7cd912` (profile integration and live terrain activity), `5aa03cc` (bind-group retention) and `8ad9519` (pooled storage). The AS 33 Me was the Bjorli test aircraft throughout. No files under aircraft or public/jsbsim-data changed since M0.

The lead integrated the changes, ran browser and headless comparisons, measured V8 retention and implemented the WebGPU cache correction. Independent agents resources_m4, terrain_m4 and air_m4 owned persistent storage, transitions and wind respectively. qa_m4 separately exercised the archived modules, tested the installed Babylon implementation, checked the pane isolation and identified an interpolation error in the first regional wind patch. The lead repeated the QA scripts. The [M3 report](m3-realism.md) records the prior measurements.

## Findings by iteration

### 1. Bound persistent tile writes

The previous 48 MiB limit applies to decoded images. The persistent Cache Storage backing store kept adding a key for every newly visited tile. [Streamed Bjorli demand](../src/scenery/terrain/terrain-tile-decode.js) now reads a dedicated [fixed slot cache](../src/scenery/terrain/terrain-tile-cache.js), with read-through to the previous shared cache. On first use each context reconstructs a directory from request tags using Cache.keys(). All image and height levels share slots with local least-recently-used replacement. Other tabs can make an index stale. The URL tag and blob share one response. A collision triggers a miss, even if another tab wins a concurrent write. Concurrent saves are limited to 32 per context. Predictions, oversized or empty bodies, no-store and wildcard Vary responses bypass new writes. Storage failures remain non-fatal. Other regions and legacy entries were left intact.

The limit is **4,096 entries, up to 128 KiB each**, or 512 MiB of new response payloads. Browser metadata, existing shared data, HTTP caching, in-flight work, GPU memory and user-disabled streaming are outside this bound. No persistent cache was purged. There is a cost on routes that repeatedly collide.

| Probe | M0 | M1 | M2 | M3 | M4 |
|---|---:|---:|---:|---:|---:|
| Mock entries after 8,192 distinct demands | 8,192 | 8,192 | 8,192 | 8,192 | 4,096 |
| Mock fetches including revisit and failure probes | 8,258 | 8,258 | 8,258 | 8,258 | 8,514 |
| Chrome entries after 6,144 distinct demands and 3,072 revisits | 6,144 | 6,144 | 6,144 | 6,144 | 4,096 |
| Chrome requests for that trace | 6,144 | 6,144 | 6,144 | 6,144 | 9,216 |

The [independent decoder check](../scripts/m4-verify.mjs) used address-specific payloads. The [Chrome pressure test](../scripts/m4-storage.mjs) loaded the actual decoder of each revision in a fresh context. Two disjoint 3,072-address windows exceed the 4,096-address budget. A third sweep repeats the first window. Alternating black and white local PNGs distinguish old and new data. Every returned pixel probe passed. Counting entries immediately after decode proved premature, so the runner observes actual Cache.put completions after each batch of 16. This keeps the cold-reopen test within the 32-write limit. Under overload, skipped writes can result in additional future fetches. Two checks after reloading the page hit the cache. Independent QA reopened all 4,096 mock entries and recovered an incorrect URL tag and an unreadable image with one fresh request apiece. The 50% fetch increase is for this adversarial trace. It is not a forecast of regional bandwidth. Provider terms and offline rights still require review before distribution.

An earlier design reserved 16 × 16 slots per zoom. On the 18-round-trip corridor that reduced storage to 228.90 MiB but caused 16,144 local photo responses versus 3,523 for the M3 control. We rejected that allocation in favor of the pooled directory. Neither policy changes the decoded image budget or deletes the user's previous cache.

### 2. Separate canopy appearance from terrain coverage

[Transition diagnosis and tests](m4-transition.md) describe the pane isolation at a fixed pose and the independent coverage checks. Temporarily suppressing panes in an archived diagnostic build reduced the vertical luma step from 9.67 to 1.90 out of 255. The production canopy remains frozen. An independent transition fault was corrected in terrain-transition.js and flight-shaders.js. The parent now maximizes overlap when a child arrives or its selected parent moves. A feather avoids sampling beyond the edge of a partially covering parent. The time base and terrain geometry are unchanged. Both synthetic scenarios improved from **7,500 uncovered sample centres out of 10,000 in each baseline to zero**. This is imagery coverage, not a count of geometry holes.

### 3. Restore truncated upper wind profiles

The [wind validation](m4-air.md) uses a measured Norwegian profile with controlled omissions in a duplicate column. The first implementation filled missing winds too late. QA reproduced a 9.447 m/s error at the first 15 s update. The final implementation completes hourly endpoints before interpolating. It uses pressure and geopotential height to identify genuinely higher levels. The maximum vector error in 36 probes was 9.487 m/s at M0–M2, 11.975 m/s at M3 and below **0.000011 m/s** at M4. This measures data handling under specified conditions. The donor assumption needs validation with simultaneous distinct observations.

A separate hour of simulated fair-weather traversal covered 122.08 km and 36,001 samples. Full vector hashes matched M2 and M3 exactly on both M4 runs. M0 and M1 retained their pre-coupling hash. The 580 terrain crossings matched M2 and M3. The 36,000-step unpowered WASM glide at 120 Hz with 30 and 144 Hz render schedules matched the M2 and M3 glides at 60 Hz. Minimum clearance was 202.64 m compared with 199.69 m in the M0 and M1 weather controls using identical contact terrain.

### 4. Release obsolete WebGPU binding lookups

The M3 replay retained 69,199 then 249,255 instances of the minified class Zd, identified in the archived environment bundle as Babylon's WebGPUBindGroupCacheNode. Babylon 9.40.0 caches combinations of buffer IDs, sampler hashes and texture IDs even after a source object leaves the scene. [The budget](../src/rendering/babylon/bind-group-budget.js) checks the creation counter before each streamed Bjorli render. With a single live WebGPU engine, 8,192 creation events trigger a lookup reset before the next frame. Existing draw contexts retain their current groups. The engine counter restarts on reset. Foundation diagnostics expose resets, retired creation counts and the current count. The count includes bypasses, can overshoot within a frame and does not represent bytes or the number of live groups.

The [independent bind-group test](../scripts/m4-verify-bind.mjs) verified identical package locks and absence of a reset in all four baselines. It used one untreated Babylon control with simulated device calls. Across 528 frames with 32 distinct binding sets each, the control retained 135,169 lookup nodes. M4 reset twice, peaked at 65,537 and finished with 4,097. Clean draws survived a reset and a second WebGPU engine prevented one. The budget depends on an internal Babylon API. Recheck the counter, engine registry and reset semantics on upgrades.

## Browser measurements

Hardware was an Apple M5 MacBook Air with 16 GiB, macOS 26.6.2 and headless Chrome 159.0.8154.108 at device scale 1. All camera runs used the existing AS 33 Me at Bjorli with standard WebGPU settings, high trees, low clouds and the [foundation plan](../benchmarks/foundation.json). The plan sets 21 June at 14:00, the soaring preset and wind from 260° at 12 kt.

### Retained memory

The [regional replay](../scripts/regional-endurance.mjs) moves the camera, independently of JSBSim, on a 10.17 km outbound leg and a return. For --soak it repeats 18 times, approximately 366 km at 1280 × 720 with 120 camera frames per leg. The [isolated build](../scripts/m3-replay-build.mjs) redirects imagery and external elevations to the same local PNG under distinct tile addresses. This removes provider variability but has very different compressibility and decoding cost from real imagery. All builds use identical local DTM assets. Request counts can still vary as ring checks use wall time.

Each end-of-leg sample follows 1.5 s of settling, four idle checks 100 ms apart and explicit page and dedicated worker garbage collection. The new foundation-only activity reader samples live stream counters, loading rings and blend activity. M3 and earlier rely on potentially stale ring completion snapshots. The runner rejects resumed requests during collection. Background Cache Storage writes can finish later. The elapsed time is wall time from starting the first leg to the last memory sample. It includes pauses and the first heap census. Some checks and other browser work overlapped these diagnostic runs, so their frame rates are excluded from performance claims. This is shorter than a one-hour wall-clock soak.

[Heap census](../scripts/regional-heap.mjs) aggregates shallow sizes and type counts from two DevTools heap snapshots at the first and last return. Raw object contents are never written. V8 backing storage and origin storage are separate measures. Neither is driver VRAM. M3's earlier 6-lap runs remain the reference for the shorter test. The extra 18-lap M3 run isolates the period of growth missed in those shorter windows.

| Measurement from first to eighteenth return | M3 | M4 initial slots, no bind reset | M4 final |
|---|---:|---:|---:|
| Wall seconds to final sample | 233 | 229 | 246 |
| Page V8 heap MiB | 244.50 → 268.20 | 249.12 → 273.05 | 246.84 → 247.10 |
| Page backing MiB | 421.52 → 427.84 | 425.99 → 442.03 | 430.38 → 448.08 |
| Worker heap MiB | 9.04 → 9.07 | 9.12 → 9.18 | 9.21 → 9.38 |
| Origin Cache Storage MiB | 243.23 → 445.10 | 182.39 → 228.90 | 225.32 → 448.20 |
| Local photo responses | 3,523 | 16,144 | 3,552 |
| Lookup nodes | 69,199 → 249,255 | 69,418 → 305,329 | 69,800 → 10,896 |
| Explicit bitmap closes / evictions | 27,908 / 27,908 | 26,403 / 26,403 | 27,008 / 27,008 |

QA checked 108 samples. Every sample reported seven live atlases, no failed or fallback tiles and no active or pending requests. Height responses were 241 in each run. Pooled allocation reduced photo fetches 78% from the rejected design and finished 29 above M3. The origin cache ended slightly larger than M3. This route did not fill the 4,096-entry pool. The separate pressure probe reached capacity.

M4 retired 8,222, 8,252, 8,368 and 8,283 creation events. The first observations following resets were on legs 6, 16, 25 and 36. The last census happened shortly after a reset, with 1,115 new creations already recorded. The minified constructor was tl in the final bundle. M4's 18 return heaps ranged from 244.2 to 253.0 MiB. These observations support lower page heap retention during the measured interval. The timing of the last reset matters. Page backing grew 17.70 MiB, more than the M3 increase of 6.32 MiB. No claim of lower total browser memory, sustained throughput gain or indefinite stability follows from these endpoints.

### Performance and visual regression

The production comparison used the same 1920 × 1080 plan across all five milestones, with four stationary scenarios and a 30-second live cross-country segment. All p99 frame intervals were 16.8 ms. Every M4 view exceeded the 30 FPS laptop target in both the simulator and the browser sampling loop. A capped run cannot measure spare GPU capacity.

| Scenario | M0 FPS | M1 FPS | M2 FPS | M3 FPS | M4 FPS | M3 → M4 CPU ms/frame |
|---|---:|---:|---:|---:|---:|---:|
| Valley | 59.80 | 60.00 | 60.00 | 60.00 | 59.80 | 9.46 → 9.30 |
| Apron | 59.80 | 60.00 | 60.00 | 60.00 | 60.00 | 3.95 → 3.90 |
| Ridge | 60.00 | 60.00 | 60.00 | 60.00 | 60.00 | 7.10 → 7.42 |
| High | 60.00 | 60.00 | 60.00 | 60.00 | 60.00 | 7.13 → 7.22 |
| Cross-country | 59.67 | 60.00 | 60.00 | 60.00 | 59.64 | 8.43 → 8.13 |

Ready times depend on live imagery. In seconds, M3 → M4 was 8.75 → 10.34 in the valley, 6.39 → 10.24 on the apron, 8.52 → 8.85 at the ridge, 8.64 → 8.42 at altitude and 8.27 → 10.14 cross-country. The apron startup difference merits a repeat with fixed provider latency. No causal attribution follows from one capture per view.

M3 and M4 valley captures at preview scale show consistent cockpit and skyline alignment. M4 relative to M3 in the [fixed luma crops](../scripts/m3-verify-visual.mjs) measured −1.96% local contrast in the valley, −1.57% at the ridge and less than 0.01% change at altitude. The absolute mean brightness change was at most 0.28 on a 255-point scale. Temporal history, trees and canopy reflections complicate attribution. No change was made to the M3 contrast filter. The paused instrument still shows POSITION LOST.

The separate offline timing run used six round trips at 1280 × 720, without heap snapshots. Across M0 / M1 / M2 / M3 / M4, mean FPS was 56.84 / 56.88 / 56.77 / 57.22 / 55.89. The corresponding p99 was 33.4 / 33.4 / 33.4 / 33.4 / 49.9 ms. M4 had 15 intervals longer than 40 ms out of 1,440. Seven occurred before the first reset, so attributing the entire change to cache resets would be unwarranted.

A back-to-back rerun used a freshly archived M3 build followed by M4 on the same machine. M3 averaged 55.18 FPS with p99 50.0 ms, M4 averaged 55.10 with p99 33.4 ms. Gaps over 40 ms were 20 and 14 respectively, versus 3 and 15 in the first comparison. With only 1,440 intervals in each run, the change around the 99th percentile is sensitive to a few frames. The first comparison's slower p99 did not reproduce. These runs do not establish a consistent timing improvement or regression.

With ordinary imagery, three round trips of 420 frames per leg gave 59.04 / 56.48 / 58.54 / 58.54 / 57.87 FPS in the same order. P99 was 33.3 / 33.4 / 33.3 / 33.3 / 33.4 ms. These runs include provider timing and different request counts. During the first outbound sample 12 jobs were active, and a ring was still loading at the second return. The final M4 sample had seven live atlases, zero active or failed jobs, no remaining fallbacks, and 8,949 closes for 8,949 evictions. Page heap at the three returns was 227.95 / 230.64 / 224.60 MiB, with one bind-group reset. The measured canopy edge step on the final return was 9.12 out of 255.

## Acceptance and remaining work

| Check | Outcome | Scope |
|---|---|---|
| AS 33 Me freeze and flight regression | PASS | Git comparison to M0 for aircraft and public/jsbsim-data, Es and Me headless checks, repeatable fixed-step glide |
| Tile lifetime and new persistent payload bound | PASS | Chrome pressure, reload, synthetic cross-tab, corruption, saturation and cancellation tests |
| Reduced page-heap retention over 18 returns | PASS | Four observed resets and independent review of 108 samples |
| Parent coverage and retry | PASS | Both controlled overlap cases and a live z18 failure that recovered on request two with zero remaining fallback tiles |
| Regional wind dropout and time interpolation | PASS | Four archived controls, recorded vectors and synthetic omissions |
| Production build and tests | PASS | Vite build with large-chunk warning, 1,297 repository tests plus 264 focused checks, zero failures or skips, water type check. Chrome smoke included unsupported-browser handling, cockpit and exterior, and zero changed bytes in the atlas comparison. |
| M5 target | PASS | All five short 1080p scenarios above 30 FPS |
| No observed pacing regression | FAIL | The first six-lap M4 replay had a slower p99. No speedup is claimed. |
| Rapid-return tonal boundary eliminated | FAIL | Pane isolation explains the artifact. Changing the frozen aircraft composite was outside this milestone. |
| Hour-long wall time, complete memory plateau, GPU allocation, 1440p desktop target | NOT VERIFIED | Shorter laptop measurements. No RTX 5070 Ti or driver-level memory measurement. |
| Regional crack freedom and real-world wind prediction | NOT VERIFIED | Selected views and synthetic dropout checks cannot establish either. |

**Recommended M5** • Record a deterministic stream of tile completions and per-frame WebGPU counter deltas to separate upload stalls from cache rebuild cost. Repeat on a thermally stable machine for at least one wall-clock hour with matched imagery and driver memory tracking. Compare against concurrent Norwegian sounding stations before tuning shear. Keep aircraft changes out of that investigation.

## Reproduce

From repository root with Node 22.12+ on the 22 line, Chrome and local history for all milestones, use npm ci on fresh installations. Launch with npm run dev and open [Bjorli in the Me](http://127.0.0.1:4173/?location=bjorli&aircraft=as33me). Use a fresh output directory for production. The run here used Node 22.23.5. Run the broad suite in a disposable checkout if existing reports need preserving. For this run a local preload redirected the Arcus CG, Arcus spin and Discus 2b report files into ignored tmp.

```sh
npm test
npm run test:foundation
node scripts/m4-verify.mjs
node scripts/m4-verify-bind.mjs
node scripts/m4-storage.mjs
node scripts/m3-verify.mjs
node scripts/m2-verify-terrain.mjs --fetch --hour --flight
npm run build -- --outDir tmp/m4-production
FLIGHTLINE_BUILD_DIR=tmp/m4-production FLIGHTLINE_SMOKE_DIR=tmp/m4-smoke npm run test:flight-webgpu
node scripts/babylon-terrain-recovery.mjs tmp/m4-production
node scripts/foundation-benchmark.mjs tmp/m4-production
node scripts/regional-endurance.mjs tmp/m4-production
node scripts/m3-replay-build.mjs m3 m4
```

The first terrain audit requires network access. Omit --fetch once the 73 pinned elevation tiles are present. The build helper uses local history and committed HEAD. Assign its first output line to BASE. To regenerate the shorter M0–M3 controls, omit both revision arguments and repeat the last command below with each milestone instead of m4.

```sh
node scripts/regional-endurance.mjs "$BASE/m3/dist" standard --offline --soak
node scripts/regional-endurance.mjs "$BASE/m4/dist" standard --offline --soak
node scripts/regional-endurance.mjs "$BASE/m4/dist" standard --offline
```

Each prints a new directory. Compare the two 18-lap directories as a pair and the five 6-lap directories in milestone order. Keep live imagery runs and artificial fixture runs separate. The [transition note](m4-transition.md) gives the optional pane isolation procedure. Keep screenshots, provider data, logs and builds in ignored local storage.

### Local evidence

```sh
node scripts/regional-compare.mjs tmp/regional-{ggv18S,4Ai5jR}
node scripts/regional-compare.mjs tmp/regional-{mzEpuE,euFpzU,LC8qo8,LhDpia,jbaiaD}
node scripts/regional-compare.mjs tmp/regional-{mzEpuE,euFpzU,LC8qo8,XavBgt,rFpWbk}
node scripts/regional-compare.mjs tmp/regional-{lclsZw,P4Yzd2,99ZbEm,P1D5Ej,tHuSyE}
for run in 83IUj8 kGIQk3 OCujTN V2cwyI
do
  node scripts/foundation-compare.mjs tmp/foundation-run-$run tmp/foundation-run-ce8yPS
done
```

The historical foundation comparator labels the two inputs M0 and M1 regardless of the actual revisions. Read them as baseline and candidate in these comparisons. The temporary production build passed before two unused non-Bjorli terrain directories were replaced by symlinks to their identical source directories to conserve local storage. All Bjorli assets remained in place.

The test additions are tests/m4-air-profile.test.mjs, tests/m4-cache-tiles.test.mjs, tests/m4-bind-group.test.mjs and tests/m4-transition-coverage.test.mjs. scripts/foundation-check.mjs includes them. scripts/regional-compare.mjs verifies inputs and checks residency and releases. The lead also updated AGENTS.md and ATTRIBUTION.md. See commits `d69a707` and `fc3cc22` for the comparison and endurance tools.

# M8 • Object synchronization, pipeline preparation and frame pacing

The worker already knows the terrain extent. Reusing it eliminated repeated scans and reduced observed slow probe calls. The M7 control ran smoothly too, so the repeated tests **cannot establish that M8 fixed the 18–23 second stall cluster**.

## Scope and evidence

Branch `feature/m0-m1-simulator-foundation`. At `50a96fb`, sync_m8 implemented [worker bounds and profiling](m8-sync.md) in geometry.js, terrain-vertices.js, terrain-morph.js, renderer.js and flight-pass-profile.js. pipeline_m8 implemented [asynchronous preparation](m8-pipeline.md) in flight-pipelines.js. The lead supplied the offsets in game.js and integrated the changes. Each path has an M8 test file. No aircraft, drive, presets or flight data changed.

At `9dc01f7`, pace_m8 supplied the [pair analysis](m8-comparison.md) and tests. qa_m8 independently exercised the geometry and cache paths, recalculated raw browser intervals in Python and checked screenshots. The lead ran the builds, Chrome tests and archived checks and added the profile analyzer, cache priming and M8 support to the foundation and regional tools. Use `git diff --name-only f1b2437 HEAD` for the full file list.

Apple M5 MacBook Air, 16 GiB, macOS 26.6.2, Chrome 159.0.8154.108 headless WebGPU, Node 22.23.5, Babylon 9.40.0. [Flight plan](../benchmarks/foundation.json) at Bjorli with AS 33 Me, June 21 at 14:00, soaring, wind 260° at 12 kt, high trees, low clouds, lift guide off, device scale 1. Production uses 1920 × 1080. [Regional replay](../benchmarks/regional.json) uses the 1280 × 720 cockpit and a moving camera with JSBSim paused. Offline replays serve a pinned PNG at each address, so they test streaming and rendering only.

## What changed

1. **Probe cost.** A 103,041-vertex grid took up to 5.5 ms during outdoor probe synchronization. The bridge can now use the final stitched float32 bounds when the position version matches. The independent 128 and 256 grid replays compared all nine versions. Each had the same hashes of the drawn geometry, 41 visible draws, four empty cases, five partial writes and one full write. Four geometry extent refreshes and eight submesh scans fell to zero per grid. Cases where the parent box narrowed to a subset fell from 11 and 24 to zero. This depends on untransformed grids and Babylon internals. Recheck on engine upgrades.
2. **Pipeline preparation.** For two resident rings, the installed engine and a stub cache verified four new matching reverse-depth bias requests, zero when disabled and full state restoration. Earlier revisions requested zero. The extra async jobs succeeded in Chrome. The benefit depends on when a ring becomes visible. No reduction in synchronous creations during measured paired motion was established.

### Separate diagnostic runs

The M7 diagnostic control used the M8 timing hooks only. The table covers terrain probe calls lasting at least 1 ms starting inside the 30-second sample. Wall times include interruptions. They exclude short calls, so sums cannot measure total cost. No rows were lost.

| Build and capture | Calls | Sum ms | Peak ms | Sum at 18–23 s | Sync creations |
|---|---:|---:|---:|---:|---:|
| M7 fresh 3KRNLt | 21 | 66.5 | 5.5 | 11.4 | 3 |
| M8 fresh zqfGfz | 18 | 23.5 | 1.6 | 4.3 | 2 |
| M8 primed xlfrNV | 17 | 21.9 | 1.5 | 4.1 | 2 |

The synchronous WebGPU calls took 0–0.1 ms at the JavaScript boundary. No timed slow draws explained M7's original 20–36 ms sync stalls. GPU execution can continue after these calls. The first primed attempt iPvu1v had a sessionStorage error on the blank transition page and was excluded. The harness now skips launch storage on that page.

### Paired production builds

Unprofiled Vite builds used shared public files. The launch sequence was M7 d8ASlL, M8 nZOU6r, M8 M4vsNr, M7 97pfxl fresh and M8 awo8cX, M7 evi0t0, M7 99eZcp, M8 WygUUn primed. Each run started with seven atlases. Each averaged 60.00 FPS, with slowest 1% at 59.52 FPS, p99 and maximum 16.8 ms, zero gaps above 20 ms and two synchronous pipeline creations during motion. M8 completed four terrain jobs with zero failures per run. The full-page asynchronous creation count rose from 81 to 85. Median setup ready time in ms was 8,425 → 8,393 fresh and 6,217 → 5,968 primed. Two runs per build per condition cannot distinguish setup gains from variation.

## Historical comparison

Each row uses a single full production suite, live regional run and controlled short replay. Crossings are 30 seconds. The last two columns are FPS. The [M7 report](m7-validation.md) describes earlier evidence. Baselines here are archived observations on the same hardware, separate from the new interleaved tests.

| Revision | Crossing FPS | p99 ms | Gaps >20 ms | Of those at 18–23 s | Live | Offline |
|---|---:|---:|---:|---:|---:|---:|
| M0 6643ec5 | 59.67 | 16.8 | 8 | 0 | 59.04 | 56.84 |
| M1 ff52a29 | 60.00 | 16.8 | 0 | 0 | 56.48 | 56.88 |
| M2 dbe41e0 | 60.00 | 16.8 | 0 | 0 | 58.54 | 56.77 |
| M3 0cf061e | 60.00 | 16.8 | 0 | 0 | 58.54 | 57.22 |
| M4 2dca4e0 | 59.64 | 16.8 | 11 | 0 | 57.87 | 56.77 |
| M5 47449b1 | 59.60 | 16.8 | 12 | 8 | 56.95 | 56.40 |
| M6 83494d8 | 58.17 | 33.4 | 52 | 11 | 55.51 | 55.71 |
| M7 f1b2437 | 59.54 | 16.8 | 14 | 14 | 56.82 | 56.77 |
| M8 50a96fb | 60.00 | 16.8 | 0 | 0 | 59.04 | 57.11 |

The M8 suite WFQv5x also recorded 60 FPS and 16.8 ms p99 for valley, ground, ridge and high. Inspection found no obvious cracks or cockpit regression in the five captures. Valley, ridge and high crop RMS contrast changed by −0.004%, +1.325% and −0.042% from M7. Screenshots cannot exclude transient seams. Live KhttGR had 33.3 ms p99, 9,021 closures for 9,021 evictions and 40.25 MiB of decoded detail at finish. The short offline vEz9aw replay had 33.4 ms p99. Its trace included 105 upload draws with a 47.1 ms peak CPU interval. Rare stalls remain a concern.

## Uninterrupted motion

The [continuous protocol](m6-endurance.md) ran for 3,645.454 seconds of animation time and 3,645.475 seconds of wall time. No hidden legs, forced collections during motion or frame counter breaks occurred. Maximum clock divergence was 33 ms. The renderer completed 60 round trips and 216,000 frames at 59.25 FPS. The slowest 1% averaged 29.03 FPS, p95 was 16.8 ms and p99 was 33.3 ms. There were 2,594 gaps over 20 ms and 37 over 50 ms.

M7 finished one fewer round trip. This table uses the first 118 legs, or 212,400 intervals, for all three. Earlier milestones lack an equivalent uninterrupted hour.

| Capture | FPS | >20 ms | >50 ms | Worst ms |
|---|---:|---:|---:|---:|
| M6 48D20g | 59.01 | 3,438 | 36 | 133.4 |
| M7 w5gJec | 58.97 | 3,520 | 42 | 150.1 |
| M8 q0Qk3w | 59.26 | 2,536 | 35 | 149.9 |

M8 recorded 28% fewer intervals above 20 ms than M7. A single replay per revision cannot isolate code effects from system load or thermal conditions. Independent Python recalculation confirmed the counts and 33.3 ms p99 in all three. The peak remains worse than M6. M8 sent 94.59 GB of atlas data versus M7's 94.43 GB over this distance.

All 310,400 evictions had matching closures after drain. The bind-group cache reset ten times. Initial and final post-collection JavaScript heap were 258.30 and 245.17 MiB, backing storage 436.95 and 458.31 MiB, worker heap 9.13 and 6.72 MiB and browser origin storage 103.14 and 471.36 MiB. M7 ended at 245.10 MiB heap and 458.88 MiB backing. Live return heap trends adjusted for cache phase were positive at +11.32 and +11.27 MiB/hour for 100 and 500 creation bins. Live samples include garbage. Endpoints and one hour of observation cannot rule out longer-term retention.

## Acceptance

| Check | Result |
|---|---|
| M5 laptop target of 30 FPS mean at 1080p | PASS across five production scenarios |
| Geometry equivalence, bounds reuse and asynchronous bias requests | PASS within documented assumptions |
| Sustained motion and resource accounting | PASS for the measured hour |
| Consistently smooth pacing | FAIL with 37 stalls over 50 ms |
| Eliminating the M7 cluster or reducing sync creation counts | NOT VERIFIED in paired runs |
| Frozen AS 33 Me and fixed-step simulation | PASS. Protected trees unchanged from M0. The 36,000-step glide matched M2–M7 with 202.64 m minimum clearance across render rates |
| Visual checks and tile recovery | PASS in sampled views. No guarantee across every transition |
| RTX 5070 Ti 1440p60 and indefinite memory stability | NOT VERIFIED |

## Reproduction

Use Node 22.12+ on the 22 line, npm ci on a fresh checkout, then npm run dev and open [Bjorli](http://127.0.0.1:4173/?location=bjorli&aircraft=as33me). Run browser jobs sequentially. Use a disposable checkout for npm test or isolate the three aircraft reports it writes. The broad suite passed 1,339/1,339 with report writes redirected locally. The focused run passed 96 foundation, 160 Babylon, 42 water and eight LS8 checks, water type checking, production build and WebGPU smoke. The 2560 × 2560 atlas comparison had zero changed pixels. The injected tile recovered on request two.

```sh
npm run test:foundation -- --webgpu
node scripts/m8-verify-geometry.mjs
node scripts/m8-verify-pipeline.mjs
node scripts/m2-verify-terrain.mjs --hour --flight
npm run build -- --outDir tmp/m8-production
node scripts/babylon-terrain-recovery.mjs tmp/m8-production
node scripts/foundation-benchmark.mjs tmp/m8-production
node scripts/regional-endurance.mjs tmp/m8-production
node scripts/m7-control.mjs --m7
node scripts/m7-control.mjs --sync-profile
node scripts/m3-replay-build.mjs m8 --capture
node scripts/m3-replay-build.mjs m8
```

Use --fetch on first terrain audit if the pinned bytes are missing. Follow [the pair procedure](m8-comparison.md) with the first control, then [the diagnostic procedure](m8-sync.md) with the second control and M8. Run `node scripts/m8-sync-profile.mjs DIR...` on diagnostic directories only. The M4 bind, M5 trace, pacing and field, M6 retention, hidden and upload, and M7 latency and scheduling checks also passed.

For each replay builder use the printed directory with /m8/dist appended. Run `node scripts/regional-endurance.mjs BUILD standard --offline` on the capture build and add --continuous on the plain build. Run `node scripts/m5-captured.mjs SHORT` and `node scripts/m6-endurance.mjs HOUR --baseline PRIOR`. Use regional-compare.mjs separately for live and offline directories in milestone order, m3-verify-visual.mjs for production captures in that order and foundation-compare.mjs for each production pair. Raw measurements and screenshots remain local in tmp.

**M9 recommendation.** Trace the longest intervals against worker completions, JavaScript collection, GPU queue completion and bind-group resets. Repeat the sustained comparison in alternating order and test whether live heap growth survives collection in a separate diagnostic run.

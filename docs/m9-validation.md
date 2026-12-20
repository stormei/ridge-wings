# M9 • Bjorli return stalls and memory retention

**The M8 stalls clustered at a specific point on approach.** Keeping preflight meshes available reduced severe delays there. Overall sustained pacing failed on the completed M9 hour. The laptop lid closed during the first attempt and remained closed for the retry. We lack an M8 control in that power state. The evidence cannot separate software, power and thermal effects.

## Changes and scope

Branch `feature/m0-m1-simulator-foundation`. The AS 33 Me, aircraft assets, drive, presets, game.js and JSBSim data remain unchanged from M8. The aircraft and flight data trees also match M0.

* pacing_m9 implemented [airfield residency](m9-pacing.md) in airfield-sample.js, renderer.js and foundation-diagnostics.js at `ff743a1`. The renderer keeps only eligible hidden preflight meshes from the attached Bjorli club group beyond the normal 180-frame eviction delay. They stay invisible. This also preserves the existing subpixel coverage check on return. Use `&airfieldRetention=0` for the previous hidden policy. Ordinary cleanup still applies to detached assets. The benefit requires preflight at the field.
* traces_m9 built [latency correlation](m9-trace.md), and memory_m9 built [memory analysis](m9-memory.md). The lead integrated both into the replay workflow, added m9-returns.mjs, built the controls and ran Chrome and the regression suite. Commit `fef6852` includes the new scripts, three method notes, tests and archive support. Run `git diff --name-only 5279051 HEAD` for the full file list.
* qa_m9 independently localized stalls in raw M6–M8 frame arrays, checked the live runs and inspected paired images. The test window was selected from historical data before M9 measurement. It covers zero-based return gaps 948 through 953 on the 1,800-frame trajectory. The first inside pose is 948 at the 4,500 m club visibility boundary. Nine of ten historical gaps above 100 ms occurred on legs without a bind-group reset.

Apple M5 MacBook Air, 16 GiB, macOS 26.6.2, Chrome 159.0.8154.108 headless WebGPU, device scale 1, Node 22.23.5, Babylon 9.40.0. [Bjorli plan](../benchmarks/foundation.json) with AS 33 Me, June 21 at 14:00, soaring, wind 260° at 12 kt, low clouds, high trees, lift guide off. Production uses 1920 × 1080. [Regional replays](../benchmarks/regional.json) move the 1280 × 720 cockpit camera with JSBSim paused. Offline replays reuse one pinned PNG across tile URLs. They exercise rendering and streaming only.

## Measurements

### Archived comparisons

Production crossings last 30 seconds. Other columns give live and short offline regional FPS. Historical captures are from [M8 and its controls](m8-validation.md). These are single observations on the same hardware. They do not control background load.

| Revision | Crossing FPS | Crossing p99 ms | Live regional | Offline short |
|---|---:|---:|---:|---:|
| M0 6643ec5 | 59.67 | 16.8 | 59.04 | 56.84 |
| M1 ff52a29 | 60.00 | 16.8 | 56.48 | 56.88 |
| M2 dbe41e0 | 60.00 | 16.8 | 58.54 | 56.77 |
| M3 0cf061e | 60.00 | 16.8 | 58.54 | 57.22 |
| M4 2dca4e0 | 59.64 | 16.8 | 57.87 | 56.77 |
| M5 47449b1 | 59.60 | 16.8 | 56.95 | 56.40 |
| M6 83494d8 | 58.17 | 33.4 | 55.51 | 55.71 |
| M7 f1b2437 | 59.54 | 16.8 | 56.82 | 56.77 |
| M8 5279051 | 60.00 | 16.8 | 59.04 | 57.11 |
| M9 ff743a1 | 59.87 | 16.8 | 59.06 | 56.44 |

Production 6JcMAP had four gaps above 20 ms, all within the first five seconds, maximum 33.4 ms. Valley, ground, ridge and high each recorded 60.00 FPS and 16.8 ms p99. Live kLTi8V versus M8 KhttGR recorded 36 versus 28 gaps above 20 ms, two versus five above 50 ms and 739 versus 2,749 mesh removals. All 8,721 evictions closed. The short budget capture y29XnK had 33.4 ms p99. Inspection of the five views and the live return found no obvious terrain cracks or cockpit changes. Valley, ridge and high crop RMS contrast changed +1.63%, +0.001% and +1.70% from M8. These views cannot rule out transient seams.

### Latency probes

The opt-in replay injects a bind reset marker and samples queue completion, worker deliveries, renderer stalls, long tasks and main-thread V8 collection. Two separate three-trip runs had 10,800 intervals each. M8 H8wlo7 recorded 62 gaps above 20 ms and one above 50. M9 bZpsqn recorded 78 and two. In the approach window the counts were six and one for M8 and one and one for M9. Diagnostics add work and are excluded from the hour comparison.

Both severe approach gaps occurred at index 952. M8's 66.7 ms and M9's 83.3 ms overlapped queue completion samples up to 139.1 and 141.1 ms, CPU draw intervals of 11.6 and 9.1 ms and collection intervals of 1.51 and 0.66 ms respectively. Neither overlapped a worker delivery or bind reset. Queue latency includes prior work and callback scheduling. All gaps above 20 ms overlapped a slow queue sample, as did many normal frames. This does not establish GPU causation. No reported trace loss. M9 ended with two probes outstanding. The initial M8 capture retained counts and slow details only. The final tool also saves bounded events.

### Endurance

The first M9 run GkiVwc completed 112 legs in 3,395.764 seconds before a 298,246 ms wall gap. macOS recorded clamshell sleep. **Partial only.** Over the first 201,600 intervals M8 → M9 averaged 59.27 → 59.37 FPS. Returns with a window delay above 20 ms fell from 56/56 to 6/56. Inside the window gaps above 50 ms fell from 15 to two. Elsewhere they rose from 16 to 21. The largest M9 gap was 133.4 ms.

A fresh process WXqJEc ran on AC with the lid closed and a temporary system sleep assertion. It completed 49 round trips, 3,687.986 s animation time and 3,688.008 s wall time, max clock divergence 42.8 ms and max wall gap 137 ms. No forced collections during motion, hidden legs or missing renderer steps. The four full 15-minute periods averaged 59.35, 52.19, 43.18 and 37.78 FPS. macOS did not supply a thermal reading. No equivalent uninterrupted protocol exists before M6.

| First 98 legs, 176,400 frames | Delayed returns >20 ms | Window gaps >20 / >50 ms | Other gaps >50 ms | Mesh removals between checkpoints |
|---|---:|---:|---:|---:|
| M6 48D20g | 49/49 | 69 / 6 | 16 | 28,591 |
| M7 w5gJec | 49/49 | 84 / 13 | 29 | 28,570 |
| M8 q0Qk3w | 49/49 | 76 / 13 | 13 | 28,589 |
| M9 WXqJEc | 30/49 | 84 / 4 | 86 | 11,761 |

M8 → M9 averaged 59.28 → 47.83 FPS, with 2,040 → 44,369 gaps above 20 ms, 26 → 90 above 50 ms, p99 33.3 → 33.4 ms and maxima 149.9 → 133.3 ms. M9's slowest 1% averaged 26.11 FPS. The new policy remains enabled because the targeted severe return stalls and mesh churn decreased in both runs. It adds memory and traversal work. A sustained speedup is unproven.

### Retention

The hidden count was exactly 336 at all 49 outbound checkpoints. Seven atlases used 170 MiB. All 260,452 evictions closed, zero fallbacks, three bind-group resets. Initial → final collected MiB were 258.25 → 263.64 page heap, 436.45 → 462.21 backing storage, 9.15 → 6.72 worker heap and 103.14 → 470.89 origin storage. M8 ended at 245.17 MiB page heap. Cache phase and different distances limit attribution of the 18.47 MiB difference.

M8 live return trends of +11.32 and +11.27 MiB per motion hour in 100 and 500 creation bins became −11.61 and −13.99 in the completed M9 run. These include garbage. The separate paused cpbyJj run collected after each leg over 20 trips and 1,207.7 seconds of motion. First and last return heap were 262.82 and 264.26 MiB. Heap dropped from 266.2 to 259.5 MiB across a cache reset. The 100-wide bins had no repeated observations. With 500-wide bins the adjusted slope was −4.86 MiB/hour over 12 supported samples. No persistent positive trend was established. Longer-term stability remains open.

## Acceptance and reproduction

Independent Python checks reproduced both matched M8 comparisons, the clock checks and memory figures.

| Criterion | Result |
|---|---|
| Frozen Me, fixed-step simulation | PASS. Unchanged aircraft trees. The 36,000-tick glide at 30 and 144 Hz rendering matched M2–M8, minimum clearance 202.64 m |
| Automated regression | PASS. 1,355/1,355 broad tests, including 16 M9 checks. Focused 112 foundation, 160 Babylon, 42 water and eight LS8 tests plus water type check |
| Production build, WebGPU smoke and tile recovery | PASS. Zero changed pixels in the 2048 × 2048 atlas comparison |
| M5 laptop 1080p 30 FPS average | PASS in five production scenarios |
| Uninterrupted motion and resource accounting | PASS on retry, first attempt incomplete |
| Consistent sustained pacing | FAIL. Route-wide delays increased on retry |
| RTX 5070 Ti 1440p60, indefinite stability, source of the sustained slowdown | NOT VERIFIED |

Use Node 22.12+ on the 22 line, npm ci for a fresh checkout and npm run dev for [Bjorli](http://127.0.0.1:4173/?location=bjorli&aircraft=as33me). Run browser jobs serially. The broad npm test writes three aircraft reports. Use a clean disposable checkout or redirect the reports as done here.

```sh
npm run test:foundation -- --webgpu
node scripts/m2-verify-terrain.mjs --hour --flight
npm run build -- --outDir tmp/m9-production
node scripts/babylon-terrain-recovery.mjs tmp/m9-production
node scripts/foundation-benchmark.mjs tmp/m9-production
node scripts/regional-endurance.mjs tmp/m9-production
node scripts/m3-replay-build.mjs m9 --capture
node scripts/regional-endurance.mjs "$CAPTURE/m9/dist" standard --offline
node scripts/m5-captured.mjs "$SHORT"
node scripts/m9-returns.mjs "$M6" "$M7" "$M8" "$M9"
node scripts/m6-endurance.mjs "$M9" --baseline "$M8"
```

Use --fetch for the first pinned terrain audit. CAPTURE is the printed build directory, SHORT is the short replay output, and M6 through M9 are completed hour directories. Follow [trace](m9-trace.md) and [memory](m9-memory.md) procedures separately. Use foundation-compare.mjs for each production pair, m3-verify-visual.mjs for the ten production runs, and regional-compare.mjs separately on live and short offline runs in order. M4 bind, M5 trace, pacing and field, M6 retention, hidden and upload, M7 latency and scheduling, and M8 geometry and pipeline checks also passed. Generated evidence remains in ignored local storage.

**Proposed M10.** Repeat M8 and M9 on the same open-lid AC setup with a cooldown between runs and reverse the launch order. Compare retention enabled and disabled, recording power state and quarterly FPS. Isolate the remaining return queue delays and the cost of traversing the 336 hidden wrappers.

# P0.1 · Bjorli frame pacing and attribution

**31 December 2026 · Experimental.** [Backlog](BACKLOG.md) · [Decision](adr/0002-frame-attribution.md) · [Performance gates](PERFORMANCE_BUDGET.md) · [Regional inventory](regional/README.md)

## What the tests measure

- The live AS 33 Me flight uses JSBSim, exterior → cockpit → exterior, 21 seconds per leg. No startup grace interval is removed after flight speed exceeds 20. The 63-second sample includes both camera changes. Screenshots follow the sample.
- The runway camera crosses 660 m at approximately 33 m/s, descending from 41 m to 5 m above the 583 m field before climbing. The alpine camera traverses about 506 m near the southern slope at a nominal 10–26 m above smoothed DTM10. Each 80-second sequence traverses the same 601 poses forward, backward, forward and backward. Reversals keep the same look direction. This is a scenery stress test with paused physics. It tests a different workload from live flight.
- Each scenery replay waits for initial vegetation and terrain activity to settle, then five seconds. It advances by elapsed time and includes the full gap through the first callback at or after 80 seconds. Report browser animation intervals. The harness cannot measure monitor scanout. Runs use separate Chrome launches. Power samples bracket the workload outside the page. Timing runs avoid video, screenshots and pass profiling during motion.
- Apply the native gate to each whole session. The 80-second replay substitutes its actual route duration for the 63-second minimum. Require ≥59.5 FPS, P99 ≤17.5 ms, ≤0.5% above 25 ms, maximum ≤50 ms, ≥58 FPS in every complete 10-second window and native resolution throughout. Report rates even on failure. Reject software adapters, backgrounded or incomplete captures and inconsistent conditions. Compare the two controls to estimate drift. This first A/B/B/A screen alone cannot qualify a release.

## Reproduction

Use the [standard setup](PERFORMANCE_BUDGET.md) with the same local assets. The recorded control used M2–3 from the working tree based on `b4cfc8c4`, frozen before the P0 code. The candidate adds the probe hooks and optional crown trial. To isolate only the crown treatment on a fresh checkout, build the current tree into two distinct paths and enable it solely for B. Give each session a unique label. On macOS the trial used `caffeinate -s` before each browser command. Run sequentially. A pacing failure exits nonzero after preserving JSON. Inspect errors before continuing. Repeat for `alpine` with fresh labels.

```sh
node scripts/regional-manifest.mjs --check
npm run build -- --outDir tmp/pacing/A
npm run build -- --outDir tmp/pacing/B
node scripts/bjorli10-lowpass.mjs tmp/pacing/A rA1 runway --takram --sustained
node scripts/bjorli10-lowpass.mjs tmp/pacing/B rB1 runway --takram --sustained --shadowpack
node scripts/bjorli10-lowpass.mjs tmp/pacing/B rB2 runway --takram --sustained --shadowpack
node scripts/bjorli10-lowpass.mjs tmp/pacing/A rA2 runway --takram --sustained
node scripts/lowpass-comparison.mjs rA1 rB1 rB2 rA2
node scripts/m140-validation.mjs tmp/pacing/A liveA --native
node scripts/m140-validation.mjs tmp/pacing/B liveB --native --shadowpack
```

Separate diagnostic and visual sessions use the same candidate build. Leave the crown switch off for the control diagnostic. The initial local probe build preceded the crown trial. The older single-pass movie harness uses the scenery viewer with full foundation telemetry. Do not use its encoder timing for acceptance.

```sh
node scripts/bjorli10-lowpass.mjs tmp/pacing/B profileRunway runway --takram --stalls
node scripts/m140-validation.mjs tmp/pacing/B profileFlight --native --stalls
node scripts/rendering-reference.mjs tmp/pacing/A dense-forest forestA
node scripts/rendering-reference.mjs tmp/pacing/B dense-forest forestB --shadowpack
node scripts/bjorli10-lowpass.mjs tmp/pacing/B movie runway --takram --shadowpack
node --test tests/lowpass-pacing.test.mjs tests/stall-profile.test.mjs tests/crown-packing.test.mjs tests/babylon-scenery-shadows.test.mjs
```

See `tmp/bjorli10/<label>/lowpass.json`, `tmp/m140/<label>/report.json` and `tmp/visual/<label>/dense-forest/`. Raw results, profiles and captured imagery are local only.

## Diagnostic evidence

The [trace](../../src/rendering/babylon/stall-profile.js) pairs work submitted at the start of a callback interval with the next callback. CPU elapsed time includes scheduling and any waits between entry and renderer submission. It excludes later browser work. Group membership overlaps. Pipeline deltas count synchronous creations. Published tile deltas reflect periodic counter publication. They cannot identify exact network completion or first draw. Uploaded bytes reflect the terrain atlas counter. A scheduled target can reuse prior work. GPU durations are asynchronous pass samples. Never assign them to a particular missed callback without a submission ID.

| Diagnostic measure | Runway p0s1 | Live p0sflight |
| --- | ---: | ---: |
| Matched intervals | 2,979 | 2,466 |
| Above 25 ms | 1,656 | 1,264 |
| Above 25 ms after CPU elapsed >16.67 ms | 725 | 76 |
| Remaining unexplained gaps above 25 ms | 931 | 1,188 |
| Slow / all intervals with synchronous pipeline creation | 25 / 31 | 7 / 9 |
| Slow / all with published tile deltas | 36 / 71 | 33 / 64 |
| Slow / all with atlas uploads | 42 / 46 | 23 / 43 |
| Slow / all with terrain admissions | 49 / 53 | 20 / 43 |
| Slow / all with water mirror scheduled | 414 / 680 | 38 / 80 |
| CPU elapsed median / P95 in ms | 14.8 / 33.5 | 11.7 / 16.6 |
| Landscape GPU median / P95 in ms | 12.45 / 14.75 | 11.08 / 14.16 |
| Lake mirror GPU median / P95 in ms | 6.88 / 8.85 | 5.70 / 7.67 |

The GPU values use the existing recent sample windows. Pass medians cannot be summed to obtain frame time. The diagnostic runs fell to 37.23 and 39.13 FPS. Profiling materially perturbs the workloads. Neither run qualifies as timing evidence. The slow-detail ring retained up to 512 records per run. It dropped 1,145 and 753 details respectively including any extra callbacks during snapshot collection. Full aggregate counts cover the requested interval. In the retained runway records the scenery-shadow stage exceeded 4 ms 23 times and peaked at 43 ms. In the live tail it peaked at 1.9 ms. A crown-only change was unlikely to resolve the full problem.

## Production measurements

Apple M5, 16 GiB, Darwin 25.6.0, Node 22.23.5, headless Chrome 159.0.8154.113, hardware WebGPU, Apple metal-3 adapter, AC and lid open. Production Vite builds, same local public assets, 1280 × 800 at DPR 1. Runway replay uses 12 kt wind, Takram cinematic clouds at 38% cover, instanced forest and ASTC. The replay driver follows default scenery review settings for the other controls. The fixed reference capture separately applies the [visual scenario](visual-scenarios.json). No measured monitor cadence, direct temperature, driver build, room temperature or fixed network cache state. OS thermal categories are observations only.

### Repeated runway pass

| Run | Thermal start → end | Frames | FPS | Median / P95 / P99 / max ms | >25 / >33.33 ms | Worst 10 s FPS | Successive 20 s legs in FPS |
| --- | --- | ---: | ---: | --- | ---: | ---: | --- |
| p0a1 | fair → fair | 4,323 | 54.03 | 16.7 / 33.3 / 50.0 / 66.7 | 402 / 172 | 47.8 | 56.9 / 55.6 / 54.3 / 49.4 |
| p0b1 | nominal → fair | 4,554 | 56.90 | 16.7 / 16.8 / 33.4 / 83.3 | 216 / 98 | 52.4 | 58.9 / 58.2 / 56.9 / 53.6 |
| p0b2 | fair → fair | 3,240 | 40.48 | 16.7 / 50.0 / 66.7 / 100.0 | 1,277 / 604 | 36.3 | 40.5 / 40.3 / 38.8 / 42.4 |
| p0a2 | fair → fair | 3,523 | 44.03 | 16.7 / 33.4 / 66.6 / 116.5 | 1,051 / 470 | 38.2 | 42.6 / 41.8 / 46.2 / 45.6 |

**All four failed.** Every frame used native resolution. Sampled cloud history was 640 × 400 and march 160 × 100. Reflection dimensions were added to the harness after these four sessions. Both controls were local production builds with the original packer. The first control preceded separate diagnostic runs and candidate preparation. Initial OS thermal categories differed. The two B−A changes were +2.88 and −3.55 FPS. The paired average of −0.34 FPS is small relative to the 10.00 FPS control spread and 16.42 FPS candidate spread. A hotter processor, increased host load or different streaming latency could contribute. No cause was isolated.

### Live AS 33 Me

| Run | Distance | Frames | FPS | Median / P95 / P99 / max ms | >25 / >33.33 ms | Worst 10 s FPS | Exterior / cockpit / exterior FPS |
| --- | ---: | ---: | ---: | --- | ---: | ---: | --- |
| p0a | 2,324 m | 3,747 | 59.46 | 16.7 / 16.8 / 16.8 / 83.4 | 26 / 11 | 57.4 | 58.67 / 59.81 / 59.91 |
| p0blive | 2,324 m | 3,573 | 56.70 | 16.7 / 33.3 / 33.4 / 83.4 | 192 / 83 | 50.7 | 53.82 / 59.76 / 56.53 |

**Both failed.** Native throughout with 640 × 400 cloud history and 160 × 100 marching. The candidate reported an 832 × 520 mirror, foreground visibility, fair OS thermal state at both ends and no page or shader errors. The earlier control used the original live harness before power, mirror and visibility fields were added. Its elapsed intervals were saved to two decimals. Its gate used the original unrounded stream. These separate flights do not establish a causal effect size. The aircraft was high above the valley on the live route. Only the paused-physics scenery camera tested the 5 m runway crossing.

### Image checks and coverage

The two `dense-forest` captures (`p0before` and `p0after`) used identical controls, 69° horizontal FOV, high trees, 21 June at 14:00 and the same 1280 × 800 WebGPU viewport. Both reported 1,393 crown casters, two 1024-pixel shadow maps and an 832 × 520 water mirror. The candidate confirmed the single-pass mode. Both images retain the same clearings, trunks, ridge silhouette and dark contact areas under the nearest crowns. No obvious missing casters or new tile holes. The vertex and index fixtures provide exact geometry comparisons. Browser clocks, histories and network content were not fully pinned, so image comparison is qualitative.

An independent relaunch of the same control (`p0repeat`) also reported 1,393 crowns. Across decoded full-resolution PNG channel values, the mean absolute difference from the first control was 4.38 of 255 for the second control and 4.02 for the candidate. One repeat is only a noise check. Local defects could be hidden by this whole-image statistic.

The separate `p0movie` recording and its five inspection poses cover the runway approach, descent, low segment, climb and departure. Gravel, vegetation, white markings, the roadside depression and trees remain present. Evenly spaced trees near the runway and relatively flat ground beneath them remain visible. The recording targets 30 FPS. It cannot demonstrate 60 FPS. The two post-flight exterior views show the aircraft, river, distant water and both sides of the valley. They are taken after the timing sample and differ slightly in position.

### Repeated alpine pass

| Run | Frames | FPS | Median / P95 / P99 / max ms | >25 / >33.33 ms | Worst 10 s FPS | Native gate |
| --- | ---: | ---: | --- | ---: | ---: | --- |
| p0ha1 | 4,759 | 59.48 | 16.7 / 16.8 / 16.8 / 50.0 | 40 / 12 | 57.6 | Fail |
| p0hb1 | 4,721 | 59.00 | 16.7 / 16.8 / 33.3 / 66.6 | 75 / 26 | 54.5 | Fail |
| p0hb2 | 4,786 | 59.81 | 16.7 / 16.8 / 16.8 / 50.0 | 13 / 7 | 58.6 | Pass |
| p0ha2 | 4,801 | 60.00 | 16.7 / 16.7 / 16.8 / 16.8 | 0 / 0 | 60.0 | Pass |

Fair OS thermal state at both ends of every run. Native throughout, cloud history 640 × 400, march 160 × 100, mirror 832 × 520. All four runs reported zero near shadow crowns at each one-second checkpoint. This route controls for performance drift when there is little work for the new packer. The paired difference was −0.33 FPS against 0.52 FPS control spread and 0.81 FPS candidate spread. Passing the final hillside trial on each build does not establish repeatability or qualify the runway or live flight.

## Decision and open checks

**Keep the existing renderer default.** The experiment preserves crown buffers on the fixtures but failed to demonstrate repeatable frame-time improvement. Recheck the runway after cooldown with pinned streamed assets and comparable initial conditions. Isolate terrain page preparation, first draw, resource creation and disposal using submission IDs. Reconcile the long gaps with actual GPU completions and host scheduling before choosing the next optimization. Keep the existing terrain detail, clouds, shadows and flight model.

Production builds and 232 focused tests passed. The [regional check](regional/README.md) reproduced the recorded digest. The first headless group of `npm run test:foundation` passed 426 of 428. The existing shader expression in `m2-render.test.mjs` and forest checksum in `m35-region.test.mjs` still failed as [previously recorded](../next-generation-scenery/materials.md). The runner stopped before subsequent groups. No test expectations were relaxed. The initial live diagnostic launch had a missing script variable. The corrected run is `p0sflight`. No full one-hour retention run, independent RTX measurement, fixed thermal state, elevated browser refresh rate or full visual scenario sweep. Separate browser checks here used production builds and hardware WebGPU. These tests leave native acceptance open.

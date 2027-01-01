# Terrain transfer, reflections and near ground

**31 December 2026 · Opt-in trial** · [Decision](adr/0004-terrain-flow.md) · [Frame budget](PERFORMANCE_BUDGET.md) · [Previous diagnostic](p0-frame-pacing.md) · [Backlog](BACKLOG.md)

## What changed

Use `?location=bjorli&aircraft=as33me&terrainFlow=1&gpuFlow=1&terrainDetail=1` to fly the combination. Omit the flags for the existing renderer. Each switch also works independently. There is no change to the AS 33 Me, JSBSim contact surface, weather simulation or source packs.

| URL flag | Script flag | Scope and limits |
| --- | --- | --- |
| `terrainFlow=1` | `--stream-flow` | Prepare shifted 2048² colour atlases ahead of publication on the shared streamed terrain path. One 16 MiB scratch texture. In the revised build, cache permanent survey samples for Bjorli vegetation only. |
| `gpuFlow=1` | `--gpu-flow` | Schedule sparse water reflection reuse on the detailed mirror path. Exact landscape review poses can use the existing aircraft-free scenery path. Live flight keeps the aircraft passes. |
| `terrainDetail=1` | `--terrain-detail` | Mix mineral, grass, moss and litter using the existing scans in both substrate shader layouts. Revise the mown verge and near clutter where those layers are active. No new imagery or texture bindings. |
| All three | `--terrain-flight` | Run all experiments together. Preserve cloud history, native rendering, vegetation range and shadow resolution. |

The transfer prepares overlap and new strips once the worker returns. A publication mismatch reverts to normal transfer. Final publication still copies a full level on the GPU and generates mips. In the two-tile one-axis fixture the copy count falls from eight to two at the cost of 5.125 MiB more internal traffic. No guarantee of fewer bytes or lower latency follows. `externalBytes` includes speculative external writes even when abandoned.

Small visible water regions can reuse their previous projection while the sampled fraction is at most 1.5%, nearest sample at least 180 m and translation under 6 m. The test also bounds projection error, pitch, lens, plane, time and lighting. A capture competing with an upload or shadow job can yield once under the wider motion allowance. Sampling can miss narrow channels. The existing nearby and wide water policies remain in use. A separate synthetic runway schedule gave 198 → 157 captures and 18 → 13 conflicts. This fixture measures decisions only.

The surface trial uses a 14 m patch field and about 2 m fine fields to displace material transitions using correlated height, roughness and shade. Keep larger mapped variations and local road and water masks. Grass follows field mowing and drainage. Cut wood has fractured ends. A flat surrogate with local placement masks gave 75 → 152 herb patches at the runway and 6,907 → 7,826 total clutter triangles. The meadow retained 1,579 objects with 114,630 → 75,282 triangles. These geometry counts exclude browser culling, fragment cost and other vegetation. [Material references](research/TERRAIN_MATERIALS.md) and [the existing imagery review](../next-generation-scenery/reference-research.md) guide the targets. Surface properties are estimates. There is no calibrated MSFS comparison.

## Native measurements

Control A was the working M2–3 and P0 tree based on `b4cfc8c4`. B enabled all three switches before the survey cache and pale surface revision. Each launch used the same local assets, a separate production preview and Chrome process. macOS Darwin 25.6.0, Apple M5, 16 GiB, lid open, AC, Node 22.23.5, Chrome 159.0.8154.113 headless WebGPU, Apple metal-3, ASTC 4×4. Driver version unavailable. No external scanout measurement. 1280 × 800 DPR 1, Takram, cloud history 640 × 400, march 160 × 100, mirror 832 × 520, instanced forest. No frame capture, performance probe or CPU profiler during timing. Browser cache and OS load can vary.

The [runway route](p0-frame-pacing.md) moves a camera 660 m per leg from 41 m down to 5 m and back up, four continuous traversals in 80 s with physics paused. Every gap counts. The native gate requires at least 59.5 FPS, P99 at most 17.5 ms, at most 0.5% above 25 ms, maximum 50 ms, worst rolling ten seconds at least 58 FPS and native resolution throughout.

| Run | Thermal | Frames | FPS | Median / P95 / P99 / max ms | >25 / >33.33 ms | Worst 10 s FPS | Mirror passes | Gate |
| --- | --- | ---: | ---: | --- | ---: | ---: | ---: | --- |
| f1a1 | nominal → fair | 4733 | 59.15 | 16.7 / 16.8 / 33.3 / 66.7 | 60 / 29 | 58.3 | 760 | Fail |
| f1b1 | fair | 4431 | 55.38 | 16.7 / 33.3 / 49.9 / 216.8 | 307 / 139 | 50.1 | 626 | Fail |
| f1b2 | fair | 4453 | 55.65 | 16.7 / 33.3 / 50.0 / 83.4 | 276 / 147 | 50.4 | 630 | Fail |
| f1a2 | fair | 3740 | 46.74 | 16.7 / 33.4 / 50.1 / 149.9 | 891 / 413 | 37.1 | 702 | Fail |

The paired differences of −3.77 and +8.91 FPS average +2.57. Control spread was 12.41 FPS and candidate spread 0.27 FPS. No reliable speedup follows. The average mirror count fell 14.1% between the first and last motion samples. The two B runs committed 36 of 36 and 37 of 37 atlas preparations including setup. Neither recorded a stage failure. These counters do not establish GPU completion times.

## Revised build

A separate 20 s Chrome CPU profile (`f2cpu`) attributed about 3.51 s of inclusive sampled time to vegetation updates including about 1.81 s in packing and 1.35 s in preparation. Sampling perturbs motion. Use it to prioritize work only. The revised [visual height cache](../../src/scenery/bjorli/tree-survey.js) stores exact X, Z and survey Y in 65,536 direct-mapped slots (1.5 MiB). Collisions evict values. Missing grids and out-of-bounds points use normal sampling. A new fine grid invalidates all slots. Visual displacement is applied live. On a repeated synthetic set of 20,000 positions using the local grids, median time fell from 7.14 to 2.93 ms with matching checksums. The diagnostic recorded 1,944,023 hits and 5,283,736 misses including setup. The real workload has much less reuse than the microbenchmark. The revised material retains some fine grain inside bright areas.

| Run | Thermal | Frames | FPS | Median / P95 / P99 / max ms | >25 / >33.33 ms | Worst 10 s FPS | Legs in FPS | Gate |
| --- | --- | ---: | ---: | --- | ---: | ---: | --- | --- |
| f2b1 | nominal → fair | 4755 | 59.43 | 16.7 / 16.8 / 16.8 / 66.7 | 41 / 21 | 58.3 | 59.35 / 59.70 / 59.70 / 58.95 | Fail |
| f2live | fair → fair | 3472 | 55.10 | 16.7 / 33.3 / 33.4 / 83.4 | 297 / 126 | 50.7 | 53.35 / 59.53 / 52.43 | Fail |
| f2b2 | fair → fair | 4107 | 51.32 | 16.7 / 33.4 / 50.0 / 83.3 | 596 / 256 | 41.6 | 52.56 / 44.85 / 52.50 / 55.36 | Fail |

The live run covered 2,324 m with JSBSim enabled over 63 seconds, exterior → cockpit → exterior. It uses a different route and altitude. The two 80 s runway replays bracket that flight. There were 35/36, 27/31 and 37/37 committed/prepared atlases respectively. The uncommitted traffic cost 5.125 MiB, 20.5 MiB and zero. No recorded stage failure, fallback or browser error. At 59.43 FPS the first run met the percentile and rolling requirements but exceeded the maximum and missed-frame limits and missed the mean requirement. The repeat ran substantially slower. These sessions lack interleaved contemporary controls. They cannot isolate the effect of the height cache.

## Direct strip trial

The final build keeps the same visual parameters. It transfers matching worker ImageBitmaps before their owner closes them. This avoids reading back from a display canvas with outstanding draws. A rectangle or size mismatch uses the original canvas crop. The displayed mosaic continues to support cancellation and fallback. The survey can also carry populated vegetation cells across an imagery revision if their full bounds and slope probes lie strictly inside the fixed survey and outside both displacement footprints. The previous revision, habitat epoch, immutable overlay and local grids must match. A nearby site's override, unknown bounds or a terrain change in either footprint prevents the shortcut. Empty cells on changed rings retry the habitat masks. No additional page or texture is retained.

| Run | Thermal | Frames | FPS | Median / P95 / P99 / max ms | >25 / >33.33 ms | Worst 10 s FPS | Legs in FPS | Gate |
| --- | --- | ---: | ---: | --- | ---: | ---: | --- | --- |
| f3b1 runway | fair → fair | 4572 | 57.14 | 16.7 / 16.8 / 33.4 / 66.7 | 204 / 92 | 55.0 | 57.40 / 57.95 / 56.75 / 56.45 | Fail |
| f3live JSBSim | fair → fair | 3481 | 55.23 | 16.7 / 33.3 / 33.4 / 133.4 | 274 / 103 | 49.7 | 52.58 / 59.62 / 53.48 | Fail |

All sampled frames ran at native resolution in both runs. Cloud history, march and mirror dimensions matched the initial series. Neither run recorded a browser, stage or fallback error. The runway recorded 37/37 commits, 209,794,048 direct bitmap bytes with zero excess external traffic, 3,272 stand reuses and 629 mirror captures during movement. The live 2,325 m flight recorded 29/33 commits, 183,991,296 direct bitmap bytes, 20.5 MiB of excess external traffic and 4,047 stand reuses. Counts for terrain and vegetation include setup. Short uncollected runway heap samples at the endpoints and turns were 1408 / 1283 / 1493 / 1317 / 1255 MiB.

The 21-second legs recorded 140, 2 and 132 intervals above 25 ms. Exterior legs account for 272/274 by interval start. The largest gap ended 4.017 seconds into flight. Both camera transitions coincided with additional long gaps. The result points to the exterior workload and state changes as priorities for a controlled follow-up. It does not identify the responsible pass. No new paired control was taken after F1.

**Decision.** Keep the experiment opt-in. No tested combination demonstrated sustained 60 FPS. A successful transfer or fewer reflected views cannot establish stall elimination. Further tests should match camera pose and streaming state across exterior and cockpit, trace terrain and reflection submission through GPU completion and compare frame intervals after a cooldown. The one-hour test, secondary RTX adapter, isolated feature timings, full regional visual matrix and measured MSFS parity remain unverified.

## Reproduction and checks

Use the [standard setup](PERFORMANCE_BUDGET.md) and a separate production directory for each version. Keep reports, local imagery, profiles and captures under ignored `tmp/`. The local builds used Vite's production API with `copyPublicDir:false` and a copy-on-write clone of the same public assets. The following ordinary build commands produce the asset copies directly. Run jobs sequentially on AC with the lid open. Supply fresh labels and use `caffeinate -s` on this Mac. A failed native gate sets a nonzero exit after writing its report. Inspect each report even on failure.

```sh
npm run build -- --outDir tmp/flow/A
npm run build -- --outDir tmp/flow/B
node scripts/bjorli10-lowpass.mjs tmp/flow/A control1 runway --takram --sustained
node scripts/bjorli10-lowpass.mjs tmp/flow/B trial1 runway --takram --terrain-flight --sustained
node scripts/bjorli10-lowpass.mjs tmp/flow/B trial2 runway --takram --terrain-flight --sustained
node scripts/bjorli10-lowpass.mjs tmp/flow/A control2 runway --takram --sustained
node scripts/lowpass-comparison.mjs control1 trial1 trial2 control2
node scripts/m140-validation.mjs tmp/flow/B flight --native --terrain-flight
node scripts/bjorli10-lowpass.mjs tmp/flow/B visual runway --takram --terrain-flight
node scripts/bjorli10-lowpass.mjs tmp/flow/B slope alpine --takram --terrain-flight
node scripts/bjorli10-lowpass.mjs tmp/flow/B shore river --takram --terrain-flight
node scripts/bjorli10-lowpass.mjs tmp/flow/B cpu runway --takram --terrain-flight --cpu-profile
node --test --test-concurrency=3 tests/{tree-survey,gpu-flow,lowpass-pacing,stall-profile,babylon-frame-budget,m15-mirror,m75-rendering,m132-rendering,m139-lighting,m13-depth,as33-flight,as33me-flight}.test.mjs tests/*terrain*.test.mjs tests/*ground*.test.mjs tests/*forest*.test.mjs tests/*vegetation*.test.mjs tests/bjorli10*.test.mjs
npm run test:foundation
```

The two builds above compare the final switches against the same revision with switches off. The initial A/B/B/A used an earlier frozen control. For source-level profiling use a separate build with hidden source maps. `--cpu-profile` writes a sampling trace and marks the run diagnostic. `--stalls` enables the separate detailed frame probe. The comparison rejects unreported trial switches, altered settings, unmatched poses, missing samples or diagnostic runs.

All 355 focused tests passed. The first foundation group passed 426/428 with the same two failures as [P0](p0-frame-pacing.md). The old shader test in `m2-render.test.mjs` expects a fixed soil blend. The current control already varies that blend with coarse ground structure. The regional inventory checksum in `m35-region.test.mjs` also differed. No baseline or threshold changed. The suite stopped before its later groups.

## Visual and memory review

The first comparison uses `f1before` / `f1after` and `f1rock` / `f1scree` at matched runway and alpine poses. The 20-second recordings target 30 FPS and the five PNG positions for each flight are captured separately after the moving pass. The runway verge shows more grass heads, mottling and a less uniform shoulder. The difference is easiest to see near the ground. The apparent small aircraft shadow in the middle of the control runway disappears in the landscape viewer. This makes the viewer change visible even though no aircraft geometry should be on screen. The exterior glider and cockpit are present in live flight. A straight-sided break in a pale hillside patch is visible in both builds. Its cause remains unverified. The revised `f2scree` view adds grain without solving that boundary. The recording overlapped unrelated CPU tests and dropped many frames. Use its stills only. The `f2river` pass shows the reflected trees and clouds along the channel, gravel, grass and occasional smooth banks. The near river recorded no sparse reuses and retained the usual capture path. This check alone cannot rule out a temporal artifact on distant water.

Peak recorded resident atlas base levels were 170 MiB on both revised runway runs. Add up to 16 MiB for incoming imagery, 6 MiB for row staging and 1.5 MiB of CPU survey arrays. These figures exclude other textures, mip levels, driver allocations and transient CPU buffers. Uncollected Chrome heap samples in MiB at the five runway reversals or endpoints were 1382 / 2059 / 1417 / 1796 / 1391 and 1415 / 1414 / 1518 / 1304 / 1496. These short runs do not establish long-term retention.

The separate final `f3film` runway recording shows continuous turf, shoulder gravel, paint, the drainage depression and apron throughout the sampled descent and climb. No blank tile was evident in those frames. The line of trees and sections of the shoulder still look regular. The [local review](http://127.0.0.1:4198/terrain-flow/) is available only while the ignored preview server and captures are present. Both comparison routes, 20 images, four comparison movies, the two additional recordings and the production launch link were checked in Chrome.

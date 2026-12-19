# M0 baseline and M1 validation

See [engineering decisions and specifications](foundation-engineering.md) and [the focused M0 suite](simulator-foundation.md). Run from repository root on Node 22.12+ in the 22 series. Use npm ci for a fresh installation.

## Reproduce

```sh
npm run dev
# Separate terminal for automated checks
npm run test:foundation
node --test tests/foundation*.test.mjs tests/terrain*.test.mjs tests/cinematic-focus.test.mjs
npm run build -- --outDir tmp/candidate-build
node scripts/foundation-benchmark.mjs tmp/candidate-build
node scripts/foundation-compare.mjs tmp/foundation-run-83IUj8 tmp/foundation-run-kGIQk3
node scripts/babylon-terrain-recovery.mjs tmp/candidate-build --endurance
```

Use an unused build directory. Replace comparison arguments with the two run directories printed by the benchmark. Build 6643ec5 separately for the reference and pass that directory to the same runner from this branch. Optional second benchmark argument selects one scenario. Chrome with WebGPU and network access is required. npm test includes three Arcus and Discus report writers. Isolate reports when preserving existing runs.

Open [Free Flight](http://127.0.0.1:4173/?location=bjorli&aircraft=as33me) and press C for cockpit. Append `&perf=1&foundation=overlay` for diagnostics or `&perf=1&foundation=1` for extra JSON without the resource panel. The game canvas dataset exposes foundation, terrainStream, terrainAtlas, flightPerformance, flightPasses and physicsGround. Resource counters refresh every 30 renders. Use an uninstrumented run for throughput decisions.

## Method

- Hardware verified by system_profiler, MacBook Air Mac17,4, Apple M5, 16 GB. macOS 26.6.2, Chrome 159.0.8154.108 headless, WebGPU, 1920 × 1080 canvas, DPR 1, standard atmosphere, low cloud quality, high trees. No separate desktop run.
- [Fixture definitions](../benchmarks/foundation.json) use June 21 at 14:00, soaring preset, requested wind 260° at 12 kt, default soaring seed 731. Aircraft starts at the preset speed and runway heading, about 122.22° true. Ground uses the native apron inspection camera. Valley, ridge and high use the paused pilot station at 700, 850 and 5000 ft AGL. Cross-country starts at 4500 ft AGL with no pilot commands. No runtime substitutions.
- Fresh context per scene, 2.5 s settling then 5 s of requestAnimationFrame intervals, 30 s live for cross-country. Median and tails use nearest rank. CPU and physics are final simulator window means in milliseconds per frame. Readiness and seven visible levels are measured from navigation. Cache state, network timing and weather progression during live flight can differ. Measurements include profiling overhead. Near-60 Hz cadence limits conclusions about spare capacity.
- Raw local JSON and PNG files remain ignored under tmp. Reference 83IUj8 used the original production runtime. First integration sUBGbh used 58d0704 and overlapped headless tests. Its ridge CPU increase from 7.54 to 10.39 ms did not repeat at 7.44 ms in TUqgxM. The final comparison uses kGIQk3 built after 079ba97 with no concurrent test suite.

## Iteration record

| Stage | Evidence and decision |
|---|---|
| M0.1 | Inventory found existing headless physics, worker queues and WebGPU pipeline profiling. Preserve these and isolate build outputs. All 1,245 baseline tests passed. |
| M0.2 | Existing smoke covered one departure. QA added five fixtures, module and pipeline observations and screenshot capture. Rendering added opt-in resource telemetry. Baseline lacks the new renderer fields. |
| M1.1 | Visible triangles supplied contact and a 50 ms cap lost half the ticks at 10 FPS. Simulation isolated raster queries and tick admission. Exact powered WASM results matched at 10, 24, 59, 120 and 144 FPS for 2,160 ticks. |
| M1.2 | A synthetic 1.5 m bend at 4.2 km and 65° FOV previously used 25,088 triangles. Terrain now selects 8,192 at 1080p and 25,088 at 2160p. This is a patch test. The standard cockpit run does not exercise Cinematic focus. |
| M1.3 | Terrain tests reproduced a pending replacement retaining an invalidated sibling. The release guard prevents republication. Four stream lifetimes each loaded 1,600 synthetic tiles, evicted 1,592 at eight-tile capacity and retained zero decoded bytes after teardown. |
| M1.4 | Rendering found abrupt roughness and occlusion cutoff and repeating two-metre UVs. Shared fade and phase variation passed shader construction and Chrome pipeline checks. Visual evidence below. |
| M1.5 | Independent review reproduced a negative launch AGL with only z13 available at 11 km east and misclassified the west threshold. Recomputed launch Y from contact elevation and tested both offset ends. A 1,024 m sample now yields the requested 304.8 m clearance. |

## Measurements

Each pair is M0 / final M1. Times in milliseconds except navigation times in seconds. A dash means unavailable or paused. Heap is Chromium's reported used JS heap. Modules count WebGPU createShaderModule calls since navigation.

| Scene | FPS | Median | p95 | p99 | CPU | Physics + weather | Ready s | Seven levels s | Heap MiB | Modules |
|---|---|---|---|---|---|---|---|---|---|---|
| ground | 59.8 / 60 | 16.7 / 16.7 | 16.8 / 16.7 | 16.8 / 16.8 | 4.32 / 3.72 | — / — | 6.75 / 6.53 | 11.65 / 8.97 | 528.21 / 531.3 | 106 / 106 |
| valley | 59.8 / 60 | 16.7 / 16.7 | 16.7 / 16.8 | 16.8 / 16.8 | 10.36 / 8.76 | — / — | 12.35 / 8.43 | 18.21 / 10.82 | 821.39 / 676.38 | 380 / 332 |
| ridge | 60 / 60 | 16.7 / 16.7 | 16.7 / 16.7 | 16.8 / 16.8 | 7.54 / 7.39 | — / — | 9.33 / 8.32 | 13.04 / 10.7 | 684.42 / 675.21 | 328 / 324 |
| high | 60 / 60 | 16.7 / 16.7 | 16.7 / 16.7 | 16.8 / 16.8 | 7.29 / 7.23 | — / — | 8.83 / 8.32 | 11.48 / 10.67 | 687.2 / 690.99 | 318 / 318 |
| cross-country | 59.67 / 60 | 16.7 / 16.7 | 16.8 / 16.7 | 16.8 / 16.8 | 8.73 / 8.53 | 0.21 / 0.21 | 8.7 / 8.46 | 13.42 / 11.32 | 726.37 / 792.61 | 326 / 324 |

Final M1 resource snapshots. The Babylon active list can describe the last pass alone. Triangle equivalents divide indices by three. Cache MiB estimates assume RGBA8 including mips, layers and faces. Mesh and texture removals count scene events. Mean tile latency covers successful loading and decoding, excluding queue delay and decoded hits. GPU times and measured VRAM are unavailable.

| Scene | Draws | Active meshes | Triangle equiv. | Textures | Cached | Cache MiB | Photo slots | Babylon shader starts | Tile ms | Evictions | Mesh removals | Texture removals |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| ground | 193 | 188 | 2824956 | 120 | 126 | 934.96 | 680 | 51 | 133.48 | 741 | 57 | 0 |
| valley | 765 | 4 | 3146680 | 225 | 233 | 1600.95 | 680 | 164 | 177.4 | 681 | 46 | 0 |
| ridge | 428 | 4 | 1862797 | 225 | 233 | 1600.95 | 680 | 160 | 165.03 | 681 | 31 | 0 |
| high | 580 | 4 | 2123381 | 224 | 232 | 1600.62 | 680 | 157 | 164.08 | 681 | 34 | 1 |
| cross-country | 420 | 4 | 1645860 | 224 | 232 | 1600.62 | 680 | 160 | 132.66 | 1112 | 46 | 1 |

During the live M1 sample the stream reported 1,304 successful loads, zero failures, 33 explicit closes, 21 partial atlas updates and 48 MiB of decoded tiles. Detail heights occupied 29.25 MiB. Ending JSBSim elevation and raster elevation agreed within 0.01 m at 580.335 m MSL. The live heap snapshot rose by 66.24 MiB against M0. GC and flight timing differ, so neither a leak nor a memory improvement can be inferred. Navigation times likewise include variable remote service latency.

## Visual review

Compared ground, valley, ridge, high and cross-country PNG pairs from the reference and final run at preview scale. No conspicuous open seams, missing cockpit parts or broken silhouettes in those views. Soft mountain imagery persists. Ground shows pavement and hangars, with little coverage of soil or grassy shoulders. The paused LX display reads POSITION LOST in both builds and the moving flight shows a map. The live end frame looks mostly at sky in both runs. The high fixture changed from 2107.2 to 2107.0 m MSL because the launch now measures 5000 ft above the flattened strip. The other two paused cockpit heights matched. These checks cannot establish visual parity at every LOD or prove a subjective quality gain.

## Acceptance and open issues

| Criterion | Status | Scope |
|---|---|---|
| M0 branch, roles, audit, prioritized work, builds and baseline | PASS | Native rendering, terrain, simulation and independent QA agents. Lead owned game integration. Separate session owned role definitions, runner and independent review. |
| M0 scenario repeatability and instrumentation | PASS | Fixed launch fixtures, measured frame windows, archived screenshots and raw JSON. Exact wall-clock flight paths and remote responses vary. |
| M1.1 regional coordinates | PASS | East/south signs, inverse projection, MSL conversion and relative position tested. No dynamic origin required within this fixed regional frame. |
| M1.2 and M1.6 terrain queries | PASS | Mesh-independent contact, explicit missing data, class and derivatives. Atmospheric integration is an API only. |
| M1.3 and M1.4 streaming and LOD mechanisms | PASS | Bounded queue and caches, cancellation, fallback, projected thresholds, staged disposal, retained horizon geometry. |
| M1.5 close material implementation and cockpit review | PASS | WGSL construction and Chrome rendering. No aircraft files changed. |
| M1.5 perceptual improvement at all distances | NOT VERIFIED | Need matched close soil, grass, gravel and moving transition views. |
| M1.7 failed imagery | PASS | Injected one z18 HTTP 404 with workers and partial uploads off. One fallback at ready, zero after retry, two requests, eight full uploads. |
| M1.7 short reload and quality cycles | PASS | Two 30 s live runs at 4× with normal workers, 960 × 600 Chrome WebGPU, default weather, low → high → low trees and clouds. Partial atlas updates reached 48 and 51. Decoded cache held at 48 MiB. Cached textures ended at 233 in both runs. |
| Fixed ticks and validated aircraft regressions | PASS | JSBSim and drive repeatability, original AS 33 suites and unchanged aircraft assets. |
| Laptop 30 FPS | PASS | All five short 1080p scenarios on the specified laptop and profile. |
| Desktop 60 FPS | NOT VERIFIED | No RTX 5070 Ti available. |
| Long-distance seam and memory stability, continuous GPU lifetime and runtime origin shifts | NOT VERIFIED | Short flights and synthetic churn are insufficient. No real origin shift in this architecture. |

## Change and verification index

The baseline predated all runtime edits. Native specialists were launched as render, terrain, sim and qa. Only the lead edited game.js. The session running alongside this work supplied the acceptance runner, project role files, separate powered replay and comparison checks. The repository now includes the roles under .codex/agents with one level of delegation. Keep work packages disjoint and use path-specific commits.

| Commits | Files and responsibility |
|---|---|
| 4c5ce7e, ad580d2, 1de9c0a | AGENTS.md, .codex/, package script, smoke output overrides, foundation checks, comparison script, WASM replay and simulator-foundation.md |
| 1466a09, 760368e | Babylon renderer.js, foundation-diagnostics.js, render tests, benchmark script and JSON |
| 1ff191d, 079ba97 | src/simulation/local-frame.js and bjorli-terrain.js, pure apron math, airfield surfaces, terrain-grid-source.js, launch integration and simulation tests |
| 6b6df99, 38743b8 | terrain-focus.js, terrain-departure.js, terrain-stream.js, flight-clock.js, game.js and terrain and clock tests |
| 58d0704 | bjorli-ground.js, flight-shaders.js and WGSL regression test |

The final npm test run passed all 1,262 tests with zero skips and failures. The focused foundation runner, water type check and production build passed. Vite retained its large chunk warning. The extended babylon-terrain-recovery.mjs check sampled six ground pairs within 0.01 m across the two flights. Heap samples in decimal MB were 952, 1249, 797 and 967, 1309, 762. Other validation workloads overlapped these functional checks. No timing conclusions are drawn from them. Logs remain under tmp/m1-suite-final.log and tmp/m1-recovery.log.

The production smoke check displayed the WebGPU requirement on an unsupported browser, exercised cockpit and controls, and measured zero changed bytes between the incremental 2560 × 2560 atlas and full upload. The final smoke captures are local in tmp/m1-qa/captures. This comparison tests the upload algorithm only.

## Roadmap and decision limits

M2 should measure a repeatable full valley task with recorded tick inputs and pinned, licensed elevation fixtures. Fly repeated outbound and return legs beyond the DTM10 boundary. Compare the same positions after warmup for texture counts, heap after collection, stream queues and device allocations. Gate on sustained frame tails on both target machines. Record low passes over mapped surfaces, zoom changes and cinematic focus transitions. Independently compare runway contact, lake margins and DEM seams with surveyed controls before deriving heating, roughness or ridge-flow coefficients.

Remaining debt includes the game coordinator's mixed UI and simulation responsibilities, distinct showcase stepping, multiple projection call sites, network-dependent DEM fallback resolution, uncalibrated supplier datums, no hard VRAM cap and an unverified commercial imagery license. Keep aircraft development frozen through this validation. Further quality claims need the missing hardware, longer controlled captures and source data.

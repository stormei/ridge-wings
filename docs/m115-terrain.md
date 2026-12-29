# M115 — Rust terrain worker

The frozen M114 source is [878ffdbd](https://github.com/stormei/ridge-wings/commit/878ffdbddedbe7d07649aa1ef39d43907ca39174). Its clean production build was generated before editing. Both builds use the same scenery, LOD, camera, shaders, flight model and aircraft assets.

## Implementation

The existing terrain morph worker lazily instantiates one local WASM module for regular grids. Rust expands the original Float32 axes, stitches edge elevations to parent triangles, applies the treeline transition, accumulates normals in M114 triangle order and computes the box, sphere and guarded visibility blocks. The two metre guard and shared block edges are unchanged. Double precision intermediates and explicit Float32 stores retain the reference rounding behavior. This work leaves initial DEM sampling, GPU uploads, contact elevation, atmosphere and the 120 Hz JSBSim loop unchanged.

Each worker owns a reusable Rust workspace. Each grid copies axes, heights and optional parent positions in, and copies final typed arrays out for transferable publication. No view survives memory growth. Completed surfaces remain independent of later jobs. All surfaces in one chain still travel in one worker message. The existing publisher checks staleness and parent revisions before touching live geometry.

The JavaScript kernel handles custom topology, unsupported layouts and grids over 1,024 segments. Failed module loading or execution switches that worker to JavaScript. Use `terrainwasm=0` to force JavaScript in the worker or `terrainworker=0` for the existing main-thread fallback. With `perf=1`, inspect the game canvas dataset entry `terrainPreparation` for WASM surface and failure counts, linear memory bytes and cumulative worker time. These counters exclude main-thread delivery.

## Reproduction

The small module in `src/scenery/terrain/terrain.wasm` is a runtime asset. Ordinary Vite installs need no Rust tools. Rebuild it from the repository root after modifying `rust/terrain.rs`. The measured build used Rust 1.88.0 and the wasm32-unknown-unknown target without third-party crates. The commands assume rustup and Node 22. Place the M114 build in `tmp/m115/m114` using a separate clean checkout of the baseline.

```sh
rustup target add --toolchain 1.88.0 wasm32-unknown-unknown
RUSTUP_TOOLCHAIN=1.88.0 npm run build:terrain
npm run build -- --outDir tmp/m115/candidate
node --test --test-concurrency=6 tests/*.test.mjs
npm run test:foundation
node scripts/m115-terrain.mjs
node scripts/m114-flight.mjs tmp/m115/m114 base bjorli --terrain --runway
node scripts/m114-flight.mjs tmp/m115/candidate rust bjorli --terrain --runway --expect-wasm
node scripts/m114-flight.mjs tmp/m115/candidate rust bjorli --terrain --expect-wasm
node scripts/m114-flight.mjs tmp/m115/m114 base bjorli --terrain
```

## Worker results

Apple M5, macOS arm64, Node 22.23.5, headless Chrome 159.0.8154.113. The production build and all 2,142 Node tests passed, with zero skips. The foundation suite including water type checking also passed. Production WASM size was 22,706 bytes. Production and source tree WASM SHA-256 matched at `55112ac1ad542487e42de52e24ac35946d4ab990821d6e577257d2f9dd0b2ad1`.

The isolated test loads both production workers in the same Chrome page and alternates their order. Each case has five warm-ups followed by 40 measured iterations per worker. The timer starts immediately before posting transferable buffers and ends after delivery. It includes both message transfers, all JS/WASM copies, normal generation and block bounds. It excludes fixture creation, main-thread publication, rendering and GPU work. Synthetic heights exercise Bjorli grid sizes. The 320 and 160 cases have an external 448-segment parent. The six-grid case chains 448, 384, 320, 144, 160 and 320 segments. Times are milliseconds.

| Job | M114 median | M115 median | Median reduction | M114 p95 | M115 p95 |
|---|---:|---:|---:|---:|---:|
| 448 | 3.5 | 2.9 | 17% | 3.8 | 3.0 |
| 320 | 2.2 | 1.7 | 23% | 2.4 | 1.8 |
| 160 | 0.6 | 0.5 | 17% | 0.7 | 0.6 |
| Six grids | 12.9 | 9.3 | 28% | 13.9 | 9.8 |

The 160 result differs by one 0.1 ms clock tick. The isolated six-grid run reached 14.69 MiB of WASM linear memory. This is a retained workspace including allocator overhead. It does not measure total browser memory or the difference in memory use relative to JavaScript.

The browser test compared the M114 output with both M115 paths on every fixture before collecting timings. Positions, normals and visibility boxes matched byte for byte. Bounding boxes and spheres matched numerically. Further Node checks cover treeline blending, partial blocks, out-of-range samples, mixed custom topology, retained outputs after reuse, flat grids and missing WASM. No tolerances were relaxed.

## AS 33 Me at Bjorli

Two production runs per build and start mode used the M114 WebGPU script with terrain worker timing enabled. The second set reversed build order using fresh labels. The first M115 build preceded Rust formatting and a JS options refactor. Its WASM code section matched the final build exactly. Only static data in the WASM differed. Both sets used the default aircraft and scenery settings, pass profiling and DPR 1. Runway used the cold cockpit and exterior at 1280 × 800. Free flight sampled chase, cockpit and controls at 1280 × 800, then resized cockpit and exterior at 1152 × 720. Each checkpoint waited 700 ms and sampled 120 requestAnimationFrame intervals.

| Pooled measurement | M114 | M115 |
|---|---:|---:|
| Airborne worker round trip, median | 15.30 ms | 11.20 ms |
| Runway worker round trip, median | 17.80 ms | 17.75 ms |
| Airborne frame interval, median / p95 | 16.7 / 16.8 ms | 16.7 / 16.8 ms |
| Runway frame interval, median / p95 | 16.7 / 33.3 ms | 16.7 / 33.3 ms |
| Airborne intervals over 25 ms | 22 / 1,200 | 24 / 1,200 |
| Runway intervals over 25 ms | 34 / 480 | 40 / 480 |

Worker timing spans postMessage to the response event, including main-thread scheduling. It covers loading and the whole scenario. The first request from each session is reported separately because it includes initialization. In milliseconds, M114 recorded 1,951.4 and 11.6 on the runway, 9.7 and 11.3 airborne. M115 recorded 9.9 and 11.0 on the runway, 13.2 and 14.0 airborne. The single long M114 wait has no established cause. The remaining sample counts were 24 per build on the runway and 37 versus 36 airborne. Job mixes varied. The production M115 runs used WASM on all 159 observed surfaces across 64 worker messages with 14.25 MiB peak reported linear memory per session.

All eight runs finished without reported browser errors. Paired visual checks of the runway, cockpit, aircraft and valley showed no obvious terrain seams, missing detail or shading regression. Flight images are time-dependent. Exact parity was checked on the deterministic grid fixtures. No other region, endurance test, GPU timestamp trace or whole-process memory profile was included. Power and lid state were unrecorded.

Keep the WASM path for its repeatable terrain processing savings. There is no demonstrated frame-rate gain. Intervals over 25 ms rose from 56 to 64 across 1,680 samples per build, and the direction varied between repeats. Attribute no cold-start or sustained frame pacing improvement to this change.

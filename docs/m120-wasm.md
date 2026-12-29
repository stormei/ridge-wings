# M116–M120 — Rust/WASM in the browser

The comparison build is M115 at [d220849e](https://github.com/stormei/ridge-wings/commit/d220849e0773a9288df5756bd4c609c1545c7fa0). Its terrain morph worker is unchanged. Vite includes five additional local modules, 72,721 bytes combined before compression. They use the existing worker and browser threads. There is no shared memory, separate application installation or runtime Rust toolchain requirement.

## Paths and limits

| Milestone | Rust path | JavaScript responsibilities |
|---|---|---|
| M116 | Local Bjorli DTM10/DTM1 bilinear samples, high-resolution edge blend and grid X/Z generation | Geographic axes, partial grid reuse, regional fallback, survey overrides, shoreline and runway shaping, biomes, slope textures |
| M117 | Seeded 64 × 64 cell permutation, jittered candidate generation, height-weighted canopy raster | Habitat rules, exclusion geometry, species, placement acceptance, tile scheduling and GPU submission |
| M118 | Initial 900 s heat, packet release, wind drift, rise, dilution, decay and cloud supply on scalar wind presets | Profile selection, imported wind layers, Frya winds, live ten-second updates and flight sampling |
| M119 | Lake position expansion and winding for rings with at least 64 vertices after triangulation input cleanup, coarse and one-metre shoreline distance transforms | Earcut triangulation, small polygons, river geometry, wet raster coverage, slope proxy and material shading |
| M120 | Terrain block queries against clipping holes and lateral frustum planes, six outdoor reflection face intersections | Camera matrices, index packing and upload, draw ranges, non-affine transforms, other scenery classes |

The grid worker packs the immutable 1,601² and 2,000² RGBA rasters as 16-bit values once. This adds about 12.5 MiB of raster storage plus scratch without detaching the original rasters. Contact elevation and JSBSim are unaffected. The accelerated grid path requires the whole grid to fit in the 8 km half extent, up to 1,024 segments, and no reusable overlap. Existing height offsets and terrain admission still apply. A vegetation generator copies its candidate batch before yielding so another tile cannot overwrite it.

The thermal implementation uses the host's sin, cos, exp and expm1 to retain host rounding. The first prototype called JavaScript for each packet's wind and was slower. Only the supported preset formula now runs inside the module. New sites created during asynchronous module loading still use the reference model. Aged sites re-equilibrate after the same 1,200 s inactivity threshold. The physics step remains 120 Hz. The visibility module uses the sign of each affine matrix coefficient to select extremal corners, in Babylon operation order. It preserves the 2 cm face margin, 2 m terrain guard and camera-specific ranges. More than 1,024 boxes use the reference implementation.

A failed fetch, invalid module or kernel exception disables just that instance for the rest of its lifetime. Synchronous paths have immediate JavaScript fallbacks. The terrain grid and hydro workers wait for their first module load. Downloads time out after three seconds and fall back to JavaScript. The measured WASM byte counts are file sizes, not whole-process memory estimates.

## Reproduction

Use Node 22.23.5, Chrome with WebGPU and a separate M115 production build under `tmp/m115/candidate`. The five Rust sources have no external crates. Only rebuilding the precompiled assets requires Rust. Run the timing commands serially, with other tests idle.

```sh
rustup target add --toolchain 1.88.0 wasm32-unknown-unknown
RUSTUP_TOOLCHAIN=1.88.0 npm run build:kernels
npm run build -- --outDir tmp/m120/build
node --test --test-concurrency=6 tests/*.test.mjs
npm run test:foundation
node scripts/m120-kernels.mjs
node scripts/m114-flight.mjs tmp/m120/build m120 bjorli --kernels --runway
node scripts/m114-flight.mjs tmp/m115/candidate m115 bjorli --kernels --runway
node scripts/m114-flight.mjs tmp/m115/candidate m115 bjorli --kernels
node scripts/m114-flight.mjs tmp/m120/build m120 bjorli --kernels
```

## CPU measurements

Apple M5, macOS arm64. The table gives median milliseconds over 31 iterations after 20 warm-ups per process, in execution order. The JavaScript measurements use the reference branches in the current tree. They include shared integration changes. These are synthetic CPU workloads with typed array copies, excluding module startup, worker messaging, rendering and GPU work.

| Workload | JS 1 | WASM 1 | WASM 2 | JS 2 |
|---|---:|---:|---:|---:|
| Full 320-segment local grid, no texture baking | 23.892 | 21.592 | 21.677 | 23.908 |
| Four tiles of 4,096 forest candidates with canopy | 2.797 | 2.507 | 2.527 | 2.795 |
| 64 preset thermal site initializations | 0.909 | 0.649 | 0.648 | 0.917 |
| Coarse and fine Lesjaskogsvatnet shore window | 36.816 | 30.834 | 30.845 | 37.140 |
| 100 reflection range queries over 196 blocks | 1.291 | 0.631 | 0.628 | 1.231 |

The shoreline timing covers the distance fields. Mesh expansion was checked for correctness separately. The reflection timing covers the cube probe. It does not quantify the main camera cost.

## Bjorli production flight

The AS 33 Me used default settings, headless Chrome 159.0.8154.113 WebGPU, pass profiling, DPR 1 and 1280 × 800 until the free-flight resize to 1152 × 720. Each build ran one cold runway start and one airborne start. Each checkpoint waited 700 ms before 120 animation callback intervals. The table reports milliseconds, with M115 first and M120 second. Both builds had a 16.7 ms median at every checkpoint.

| Checkpoint | p95 | p99 | Intervals over 25 ms |
|---|---:|---:|---:|
| Cold cockpit | 33.3 → 33.4 | 50.0 → 33.4 | 13 → 16 |
| Runway exterior | 16.7 → 16.7 | 16.8 → 16.8 | 1 → 0 |
| Airborne chase | 33.3 → 33.3 | 50.0 → 33.4 | 9 → 13 |
| Cockpit | 16.7 → 16.7 | 16.8 → 16.8 | 0 → 0 |
| Gear, drive and flaps | 16.7 → 16.7 | 16.8 → 16.8 | 0 → 0 |
| Resized cockpit | 16.7 → 16.7 | 16.8 → 16.8 | 0 → 0 |
| Return to exterior | 16.8 → 16.7 | 33.4 → 16.8 | 3 → 0 |

All four runs passed the browser checks without logged errors. Chrome fetched all five additional modules in both M120 runs. Grid worker responses reported 548,618 Rust vertices in 10 of 13 runway jobs and 668,300 in 12 of 19 airborne jobs. Fetches alone do not measure the other modules' call counts. Paired runway, chase and cockpit images showed no obvious loss of visual detail. The captures are time-dependent. Deterministic checks compared grid buffers, exclusion counts and canopy cells, thermal packets and integrated weather samples, island and shoreline bytes, face ranges and camera draw indices. Loader checks included missing files, invalid bytes and runtime exceptions.

The faster CPU workloads did not produce a measurable median frame improvement. Across 840 intervals per build, 26 exceeded 25 ms on M115 and 29 on M120. These samples are too short for a sustained performance conclusion. No endurance route, GPU timestamps, full process memory profile or other hardware was tested. Power and lid state were unrecorded. Reports and captures stay in ignored local storage.

The release build, 2,148 Node tests with zero skips and the foundation suite including the water type check passed.

Independent review reproduced the timing table from the raw intervals and matched 15,842 additional elevation samples, 28 canopy fields, 600 thermal site comparisons and 1,000 reflection queries against JavaScript. After adding the download timeout, the final build and 2,149 tests passed with zero skips. A separate final runway check loaded all five modules and passed without browser errors. This last check is excluded from the paired timings. Recompiling each Rust module produced byte-identical assets to those in the final bundle.

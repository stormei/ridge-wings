# M123 — Persistent GPU instance streams

The M122 baseline is `4b90f7c509480c4603df12ec90b05f234545ea76`. The production reference was built from a clean detached worktree before source edits. Reports and browser captures stay under ignored local output paths.

## Changes

- Airfields, buildings, transport and general instanced meshes keep an updatable Babylon buffer for each matrix and colour stream. Capacity grows on demand and survives count decreases and producer array swaps. The bound Float32Array doubles as the previous publication for exact word comparison. This costs CPU memory for the live capacity alongside the producer array. Changes separated by up to eight rows share a transfer, with at most four writes per stream per update. Unchanged versions and sources skip comparison unless a draw grows. Bounds still follow matrix and count changes.
- Forest pages track up to four dirty spans during packing. Dense changes fall back to a contiguous suffix. Interrupted packs and unacknowledged repairs invalidate reuse conservatively. Geographic placement, density, rank, selection order, fading, draw distance and shaders are unchanged.
- Near and middle compute pages keep 64-byte rows. A resident storage slot receives incremental uploads only from its known predecessor on the same GPU resource. Reassignment, skipped versions or an incomplete tail trigger a live-prefix copy. The slot allocator reserves the current visible set before replacing the least recently used inactive page. Direct fallback restores the uncompacted rows.
- Direct WebGPU pages for LOD 2, LOD 3 and shadows bind three vec4 attributes and one vec2 with a 56-byte stride. This removes two unused words per row and preserves all 14 float32 inputs. Babylon owns the four vertex views and draw count. Other backends retain the original stride.
- After packing advances to a new page, a completed hidden direct page may update its existing GPU buffer early. At most one page per unfinished packing slice is staged when the shared budget reports no pressure. The active bank, visible meshes and new allocations are excluded. The normal swap still publishes the complete bank and any later terrain contact repairs.

## Verification

Use Node 22.23.5, an M122 checkout for the reference, and the candidate checkout for the other commands. Use a common absolute path for the baseline build if working in separate directories. For the candidate the measured build used Vite's build API with copyPublicDir disabled followed by a local copy-on-write clone of public assets on APFS to save temporary disk space.

```sh
npm run build -- --outDir tmp/m123/m122
# From the candidate checkout
node --input-type=module -e "import {build} from 'vite'; await build({build:{outDir:'tmp/m123/release',copyPublicDir:false}})"
cp -cR public/ tmp/m123/release/
node --test --test-concurrency=6 tests/*forest*.test.mjs tests/*vegetation*.test.mjs tests/m{76,85}-rendering.test.mjs tests/m9[2-7]-*.test.mjs tests/babylon-geometry.test.mjs tests/m122-world.test.mjs tests/m123-instances.test.mjs
npm run test:foundation
# With the local Vite development server on port 4177
node scripts/m123-webgpu.mjs http://127.0.0.1:4177/
node scripts/m76-visibility.mjs http://127.0.0.1:4177/
# Run timings serially with checks idle
export FLIGHT_REPORT_DIR=tmp/m123
node scripts/m121-vegetation.mjs tmp/m123/m122 base2
node scripts/m121-vegetation.mjs tmp/m123/release release1
node scripts/m121-vegetation.mjs tmp/m123/release release2
node scripts/m121-vegetation.mjs tmp/m123/m122 base3
node scripts/m122-compare.mjs tmp/m123/base2-bjorli tmp/m123/base3-bjorli tmp/m123/release1-bjorli tmp/m123/release2-bjorli
node scripts/m114-flight.mjs tmp/m123/release m123 bjorli --runway
```

## Results

The production builds, 142 focused checks and 653 foundation checks passed. The independent WebGPU readback compared every word of a 2,048-row storage page after initial upload, two separated row edits, unchanged reuse and a missed version. Transfers were 131,072, 128, 0 and 131,072 bytes respectively. All eight visibility and draw-order checks passed, including mirror-only instances. The Bjorli runway cockpit and exterior checks passed with 12 and 14 indirect pages respectively. These checks were separate from the timed free flights.

Apple M5, macOS arm64, Chrome 159.0.8154.113 headless WebGPU, AS 33 Me, Bjorli default free flight, 1280 × 800, DPR 1. Lid and power state unrecorded. Two 16-second moving flights per build covered approximately 600 m each. The reference runs immediately preceding and following the final pair were used. Each had its own browser. No browser errors were reported. Intervals below are browser animation callback gaps. Percentiles use pooled intervals.

| Measurement | M122 | M123 |
|---|---:|---:|
| Intervals | 1,884 | 1,888 |
| Median / p95 / p99 (ms) | 16.7 / 16.8 / 33.3 | 16.7 / 16.8 / 33.3 |
| Over 25 ms | 18 + 17 | 15 + 15 |
| Over 50 ms | 0 + 0 | 1 + 1 |
| Direct forest uploads (decimal MB) | 440.63 / 443.41 | 381.36 / 391.38 |
| Of which staged early (MB) | 0 / 0 | 165.12 / 166.99 |
| CPU estimate in view at 4 seconds | 62,556 / 62,988 | 63,809 / 63,742 |
| CPU estimate in view at 16 seconds | 69,239 / 69,155 | 69,140 / 69,154 |

The mean reported direct upload volume fell from 442.02 MB to 386.37 MB (12.6%). The cumulative counters include initial page allocation and stop at the most recent periodic report. They exclude compute input, indirect copies, fallback restores, other scenery and textures. Reported world frames were 931 and 915 for M122, 931 and 954 for M123. Staging accounts for about 43% of the M123 total. The two M123 gaps above 50 ms were 66.7 and 66.6 ms within the first second. An earlier exploratory M122 flight also had a 66.7 ms gap. A compact intermediate build before staging recorded 53 intervals above 25 ms in two flights. The samples are too short to attribute rare stalls or establish a sustained FPS benefit.

Visual inspection of airborne comparisons and cold runway views showed comparable vegetation coverage, ground detail and aircraft appearance. Exact data checks covered local and translated site coordinates, all five page levels, terrain contact, buffer growth and reuse, and hidden bank swaps. Full-route endurance, overall GPU memory and other hardware were not measured.

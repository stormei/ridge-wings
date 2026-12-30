# M133 — Visibility, reflection scheduling and temporal stability

The frozen reference is [M132 dff38c0e](https://github.com/stormei/ridge-wings/commit/dff38c0e47a8bd7f9ece3061f3aea5a6e548cf78), including corrected offscreen depth orientation and centred distant crowns. The secondary reference is [M131 dc632a64](https://github.com/stormei/ridge-wings/commit/dc632a642b9713e3acf5002a9a4606f6c821070e). M131 sometimes hid visible trees. Use M132 for visual acceptance. The older M132 timing table predates the vegetation correction.

## Changes

- Four WebGPU depth gathers replace sixteen scalar loads per 4 × 4 cell. Each gather addresses the intersection of four texels. A zero minimum or any sample at or beyond the near-field threshold invalidates the whole cell. Padded cells, the coarser reduction, reverse depth and offscreen Y orientation retain M132 semantics.
- Only LOD 3 uses the tighter billboard bounds. For height h and maximum widened diameter D, the quad half diagonal is bounded by sqrt(h² + 2D²) / 1.64. The largest current widening is 1.12 × 1.21 × 1.55 times the original diameter. The linear bound includes another two metres. Recheck these factors if tree geometry changes. LOD 2 retains the displaced fan bound. Both cameras still contribute to visibility, with previous depth used only for the primary view.
- A water refresh can defer each warm aircraft GGX filter stage by one granted slot. The next grant runs even if another refresh occurs. The whole prior atlas remains available until packing. Cold capture, tap counts, shadow quality, reflection size and water refresh rules are unchanged. Water also reserves the frame against speculative preparation while preserving the arrival deadline.
- Landscape reconstruction now rejects a discontinuity in effective FOV, aspect, off-axis projection, projection type or far plane. The lens comparison uses the source projection before raster jitter. The existing four phases and crown compensation are retained.
- GPU profiling distinguishes near meshes (LOD 0–1) from billboards (LOD 2–3) in controlled omissions. The new workload groups count scheduled water and filter targets and CPU intervals between submission points. These can include browser waits. GPU results arrive asynchronously and cannot be paired with an individual CPU interval by arrival order.

## Protocol

Apple M5, macOS arm64, AC power, lid open at start, Node 22.23.5, Chrome 159.0.8154.113 headless WebGPU, 1280 × 800 at DPR 1. Serial browser runs using production Vite bundles, the same public assets, AS 33 Me and unchanged flight physics. M131 used `tmp/m131/release`, M132 used the post-fix `tmp/m132/stable` and M133 used `tmp/m133/release`. Local reports and screenshots remain ignored.

The ordinary Bjorli samples cover 16 seconds starting above 20 m/s. GPU profiling runs separately with fixed primary scale, adaptive clouds and asynchronous timestamps. After 180 callbacks of warmup the moving windows last 300 callbacks. The runway comparison uses the last 100 callbacks after restoring all groups. The profiler retains up to 240 recent observations per pass. Durations below the observed 0.065536 ms timestamp increment can read as zero. The landscape includes terrain, vegetation, sky and other scenery. The water pass is intermittent. Do not sum pass percentiles.

## Ordinary flight

Bjorli free flight, approximately 601 m per launch. First round order M132, M131, M133. Second round M133, M131, M132. Each was a separate process. Other diagnostics ran between rounds. All six ended at full landscape resolution. FPS is the number of intervals divided by their summed duration.

| Revision | First FPS | Second FPS | Pooled FPS | Median / p95 / p99 ms | Over 25 ms | Over 50 ms |
|---|---:|---:|---:|---:|---:|---:|
| M131 | 59.38 | 55.26 | 57.32 | 16.7 / 16.8 / 33.4 | 79 of 1,836 (4.30%) | 1 |
| M132 | 59.50 | 56.19 | 57.85 | 16.7 / 16.8 / 33.4 | 65 of 1,853 (3.51%) | 1 |
| M133 | 58.82 | 55.69 | 57.26 | 16.7 / 16.8 / 33.4 | 81 of 1,834 (4.42%) | 2 |

M133 was 1.0% slower than M132 in this sample. Every build slowed by more than 3 FPS on the second run. With two runs, variable streaming and no thermal measurements we cannot establish causality. The earlier 48 FPS M132 correctness run at reduced scale did not reproduce. M133 finished with 69,367 and 69,192 reported visible trees. The targets of sustained 60 FPS, less than 2% above 25 ms and less than 0.1% above 50 ms were missed. Keep M132 as the performance reference.

## GPU results

Each cell gives median / p95 in milliseconds, from one launch per scene per build. Only the M133 profiler groups submissions by water and filter activity.

| View and pass | M131 | M132 | M133 |
|---|---:|---:|---:|
| Bjorli landscape | 9.76 / 14.35 | 10.35 / 13.57 | 10.81 / 13.57 |
| Bjorli water | 7.27 / 10.55 | 7.41 / 11.01 | 7.86 / 10.42 |
| Molde landscape | 9.04 / 11.67 | 7.27 / 11.40 | 8.26 / 10.55 |
| Molde water | 6.62 / 8.65 | 5.64 / 8.65 | 6.03 / 8.06 |
| Thermalling cockpit landscape | 5.44 / 7.80 | 4.98 / 8.06 | 5.96 / 7.34 |
| Thermalling cockpit water | 8.13 / 11.53 | 6.62 / 9.96 | 8.98 / 9.70 |
| Runway landscape | 10.49 / 13.11 | 11.14 / 12.98 | 10.29 / 11.86 |
| Runway water | 13.11 / 18.02 | 12.78 / 14.88 | 11.27 / 12.39 |

Depth reduction p95 fell from 0.262 ms on both references to 0.066 ms across all four scenes. M133 median depth time was below timestamp precision. Bjorli billboard visibility p95 matched M132 at 0.131 ms. The M133 scheduler deferred 3, 11, 1 and 11 filter stages respectively including warmup and runway diagnostics. The measured windows included no simultaneous water and filter submissions. This counts scheduled work, not GPU execution overlap.

M133 had lower measured water p95 in all four cases, though only 26, 58, 14 and 11 water observations respectively were available. The runway improved on both passes. All three airborne landscape medians increased relative to M132. The Bjorli 9 ms median and 12 ms p95 landscape targets remain unmet. The timestamp results support a cheaper depth reduction, not a general throughput gain.

## Motion and diagnostic controls

Terrain Explorer drove a six-second forward traverse from Rånåkollen at 570 m AGL and a separate six-second turn near the Bjorli ski lifts, 67 m AGL, heading 20° to approximately 92°. These were camera exercises, separate from JSBSim flight. Movement is time-based with capped deltas. Paths, resident content and end positions vary slightly. All ended at 1280 × 800.

| Build | Ridge to forest FPS | Longest forest interval | Low turn FPS | Turn intervals over 25 ms |
|---|---:|---:|---:|---:|
| M131 | 60.00 | 16.8 ms | 60.00 | 0 |
| M132 | 60.00 | 16.8 ms | 60.00 | 0 |
| M133 | 58.17 | 166.7 ms | 60.00 | 0 |
| M133 repeat | 60.00 | 16.8 ms | 60.00 | 0 |

The first M133 forest run had three long intervals near the start. The 166.7 ms pause did not recur, and its cause remains unknown. The two M133 forest runs ended with 25,295 and 19,607 reported visible trees. Treat this as a streaming and temporal smoke test, not a fixed-workload comparison.

A separate runway launch produced landscape medians of 10.03 ms, 10.62 ms without near trees, 11.21 ms without billboards and 9.24 ms after restoration. Omissions removed 2,500 and 500 submissions respectively over 100 callbacks each. These sequential samples do not isolate overdraw or indicate that drawing trees saves time. They provide no evidence to justify reducing vegetation. The diagnostic does not count shaded fragments or measure exact per-draw GPU time.

## Visual controls

In the fixed Bjorli debug view the renderer submitted 63,179 LOD 3 instances. Resolved magenta coverage averaged 68,030 pixels with culling, 68,030 with depth bypassed and 68,029.8 with direct rendering. The centred mask changed by 349 pixels per frame versus 4,473 with crown centring disabled. This reproduces the M132 correction. It is not an additional 92% gain over M132. During 40 moving samples the largest adjacent coverage change was 3,229 pixels, or 4.1% of mean coverage, below the 20% flash threshold. This check detects abrupt whole-patch loss and does not measure individual leaves in motion.

M132 and M133 views were inspected at Bjorli in chase, cockpit and runway views, plus Molde coastline and fjord. The M133 forest, low turn and culling controls were also inspected. No obvious missing vegetation, terrain holes, shoreline discontinuities or loss of aircraft detail appeared. Lighting, adaptive cloud resolution and streaming can differ. The short tests cannot establish identical images, long-session behaviour or results on other adapters.

## Reproduction

Use the revision-specific production directories above. To prepare a build in its own checkout, run `npm run build` and use the resulting dist directory. The local comparison used the same Vite production settings with `copyPublicDir:false` followed by a filesystem clone of public assets. Run browser tests serially. Use the M133 scripts for all releases. The split diagnostic and extended moving foliage probe require M133. The isolated shader checks below use the Vite development server at port 4178.

```sh
export FLIGHT_REPORT_DIR=tmp/m133
for id in m131 m132 m133
do
  case $id in
    m131) build=tmp/m131/release ;;
    m132) build=tmp/m132/stable ;;
    m133) build=tmp/m133/release ;;
  esac
  node scripts/m121-vegetation.mjs "$build" "${id}a" bjorli
  node scripts/m121-vegetation.mjs "$build" "${id}b" bjorli
  FLIGHT_REPORT_DIR=tmp/m133/"${id}gpu" node scripts/m131-profile.mjs "$build" bjorli-shared molde-shared thermal-shared runway-shared
  node scripts/m133-motion.mjs "$build" "$id"
done
node scripts/m133-compare.mjs m{131,132,133}{a,b}-bjorli m{131,132,133}gpu m{131,132,133}-motion
node scripts/m133-motion.mjs tmp/m133/release repeat
FLIGHT_FOREST_SPLIT=1 FLIGHT_REPORT_DIR=tmp/m133/split node scripts/m131-profile.mjs tmp/m133/release runway-shared
FLIGHT_REPORT_DIR=tmp/m133/foliage node scripts/m132-foliage.mjs
node scripts/m125-webgpu.mjs http://127.0.0.1:4178/
node scripts/m126-webgpu.mjs http://127.0.0.1:4178/
node scripts/m131-webgpu.mjs http://127.0.0.1:4178/
node --test tests/babylon-*.test.mjs tests/m125-depth.test.mjs tests/m131-forest-output.test.mjs tests/m132-rendering.test.mjs
npm run test:foundation
```

## Verification outcome

The Vite production build passed with its large chunk warning. All 502 focused tests passed. The foundation command passed with no skips. The suites overlap. Standalone Chrome WebGPU checks passed for all sixteen positions in a depth cell, opposite image rows, LOD 2 and LOD 3 compaction with and without mirror and depth, and shared indirect buffers. The optional foundation WebGPU rebuild was skipped because the three production directories were exercised directly. No new cross-country endurance test was run.

## Development server startup correction

After running the foliage probe alongside the regular Vite server, the regular server served different WebGPUEngine chunks to the engine and the multi-render extension. The extension registered on a different prototype and cloud target creation failed. The probe now uses its own dependency cache. Vite also prebundles the multi-render and compute extensions with the engine. This is a development server change. The production measurements above predate it.

To verify, start Vite on port 4178 and open `/?aircraft=as33me&location=bjorli`. Confirm setup finishes, start free flight and check that the game canvas reports WebGPU with advancing telemetry. The original URL reproduced the failure before the fix and reached a moving flight in Chrome after the change.

# M107–M114 WebGPU rendering

Baseline M106 is `3dedd45493256a16fa74d8eb953de1e9ecbc4691`. The browser comparisons use its retained production build. Aircraft geometry, flight controls, physics and scene detail settings are unchanged.

## Rendering changes

- **M107** extends GPU visibility compaction to up to eight close vegetation pages within a 24-page workspace. The two 64-byte instance buffers grow by 2 MiB combined on supported devices. Near foliage keeps the full silhouette until the padded dissolve ends. Ground cover uses the longest fade. The main and reflection views share the stable union of visible instances. Overflow and unsupported draws retain direct submission.
- **M108** schedules one arrival preparation step through the existing frame budget alongside uploads, shadows and captures. After three deferrals the next step can proceed even under pressure. Visible rendering does not wait on prewarming.
- **M109** checks worker results before reserving an upload and releases obsolete queued requests without charging a slot. The publisher rechecks after waking. Demanded imagery evicts unused predictions first. Predictions retain the existing LRU and byte limits so a full cache can keep an incoming strip. A synthetic full-cache test observed 16 reads over five identical predictions after fixing an intermediate implementation that made 76. This measures cache behavior, not network throughput.
- **M110** uses the extinction-weighted depth within each cloud integration interval for atmospheric attenuation and history positioning, including reflections. The thin optical depth expansion avoids cancellation. Density, light sampling and ray budgets are unchanged.
- **M111** invalidates cloud and shadow history across changes in sunlight direction, lighting state and clear skies. Water capture checks include roll, zoom and lens shift. Large changes bypass the refresh delay. Small lens changes respect the 80 ms minimum but invalidate extended reuse.
- **M112** clips reprojected scenery and aircraft history along the current-to-history RGB segment inside local color bounds, using existing samples. This preserves the direction of the color correction.
- **M113** tracks repeated render start gaps above 1.6 times the soft budget. Pressure decays over good frames and resets on hidden or suspended frames (150 ms or longer). It affects probe and arrival scheduling and caps speculative atlas work at 4 MiB under pressure. The existing adaptive resolution policy remains in place.
- **M114** adds short production flight checks and numerical WebGPU shader checks. Captures, builds and reports stay under ignored local storage.

## Reproduction

Use Node 22, Chrome with WebGPU and a local Vite server on port 4177 for the standalone GPU tests. Build M106 separately at the reference path or supply its equivalent directory. Run the flight commands serially with other suites idle.

```sh
npm run build -- --outDir tmp/m114/final
node --test --test-concurrency=6 tests/*.test.mjs
npm run test:foundation
npm run typecheck:water
npm run test:water
npm run dev -- --port 4177
# From a second shell
node scripts/m76-visibility.mjs http://127.0.0.1:4177/
node scripts/m114-shaders.mjs http://127.0.0.1:4177/
node scripts/m114-flight.mjs tmp/m106/final ref bjorli
node scripts/m114-flight.mjs tmp/m114/final final bjorli
node scripts/m114-flight.mjs tmp/m106/final ref bjorli --runway
node scripts/m114-flight.mjs tmp/m114/final final bjorli --runway
node scripts/m114-flight.mjs tmp/m106/final ref molde
node scripts/m114-flight.mjs tmp/m114/final final molde
```

## Measurement protocol

Apple M5, macOS arm64, Node 22.23.5, headless Chrome 159.0.8154.113, Babylon.js 9.40, WebGPU, default AS 33 Me settings with pass profiling enabled. DPR 1, 1280 × 800, resized to 1152 × 720 during free flight. Power and lid state were not recorded. Each checkpoint waits 700 ms then measures 120 animation callback intervals before taking a screenshot. The script checks WebGPU, 84 rigid groups, 65 controls, camera station, gear, flap, electric drive movement, resize response and browser errors as applicable. Runway mode starts cold and waits for indirect vegetation.

Eight GPU draw and instance-order comparisons passed including mirror-only and ground-cover boundary cases. Eleven shader samples passed with maximum normalized cloud depth error below 7.67e-8. The water type check, 42 water tests and all four foundation groups (422, 181, 42 and 8 tests) passed during development.

## Final production results

The production build and 2,139 Node tests passed with zero skips. Each cell shows M106 → M114 in milliseconds. The last column counts callback intervals over 25 ms per 120.

| Scenario | Median | p95 | p99 | Over 25 ms |
|---|---:|---:|---:|---:|
| Bjorli chase | 16.7 → 16.7 | 33.2 → 33.3 | 49.9 → 33.4 | 7 → 11 |
| Bjorli cockpit | 16.7 → 16.7 | 16.8 → 16.7 | 16.8 → 16.8 | 1 → 0 |
| Bjorli controls | 16.7 → 16.7 | 16.8 → 16.8 | 16.8 → 16.8 | 0 → 0 |
| Bjorli resize | 16.7 → 16.7 | 16.8 → 16.7 | 16.8 → 16.8 | 0 → 0 |
| Bjorli return | 16.7 → 16.7 | 16.8 → 16.8 | 33.3 → 33.4 | 5 → 5 |
| Bjorli runway | 16.7 → 16.7 | 33.3 → 33.4 | 33.4 → 50.0 | 12 → 26 |
| Bjorli outside | 16.7 → 16.7 | 16.7 → 16.8 | 16.8 → 33.3 | 1 → 3 |
| Molde chase | 16.7 → 16.7 | 16.7 → 16.8 | 33.3 → 33.3 | 3 → 3 |
| Molde cockpit | 16.7 → 16.7 | 16.8 → 16.8 | 16.8 → 33.4 | 1 → 4 |
| Molde controls | 16.7 → 16.7 | 16.7 → 16.7 | 16.8 → 16.8 | 0 → 0 |
| Molde resize | 16.7 → 16.7 | 16.8 → 16.8 | 33.3 → 16.8 | 2 → 0 |
| Molde return | 16.7 → 16.7 | 16.8 → 16.7 | 16.8 → 16.8 | 1 → 1 |

All six compared runs completed without logged browser or shader errors. Visual inspection of sampled cockpit, exterior, runway, terrain, clouds and water views showed no obvious loss of detail. The final Bjorli runway check recorded four near pages in the cockpit and eight outside. The airborne checks alone did not exercise this path. No pixel-equivalence claim is made.

The median stayed at 16.7 ms. Intervals above 25 ms increased from 33 to 53 across 1,440 intervals per build. Bjorli cold cockpit accounted for 14 of the 20 additional slow intervals. Runway exterior cumulative mean scene submission also increased from 9.86 to 10.89 ms over 600 profiler frames. These means include startup and update every 60 frames. Other checkpoints can have different profiler frame counts. Earlier development runs varied with concurrent load and one runway sample downscaled. The table uses only the final candidate and the M106 reference at matching resolutions.

Treat cold-start pacing as an open issue. These short checks do not isolate the cause or establish a sustained speedup. No GPU timestamps, memory profiling, endurance flight, other hardware or full aircraft matrix were measured in this comparison.

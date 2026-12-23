# M35 frame pacing at Bjorli

## Investigation

The [frozen M35 comparison](m35-vegetation.md) samples 240 animation frame intervals with adaptive vegetation disabled. The frame limit applies to the whole browser, including work outside the forest update. The previous [sea horizon check](sea-horizon.md) missed this limit even when the old shaders were substituted.

The initial diagnostic used the M35 pose with `passprofile=gpu` for separate WebGPU target timestamps and a separate Chrome CPU sampling window. Over 360 settled frames per view, the vegetation update took at most 0.1 ms at p95. The outdoor cube and the planar water reflection were expensive intermittent draws. Median target timestamps were 42.01 and 13.76 ms in Explorer and 31.56 and 11.80 ms in the cockpit. The timestamps are delayed, the passes have different frequencies and profiling itself added substantial overhead. They cannot be added to estimate a frame interval.

Explorer used the cockpit rendering path even though its landscape pose puts the aircraft behind the camera. The trace included 22 outdoor captures, 37 interior captures and 360 aircraft composites. In flight the two reflection cameras also competed for the same packed terrain index range. Alternating between them invalidated otherwise reusable selections even when the eye was stationary.

## Changes and tradeoffs

- The Bjorli AS 33 Me Explorer retains its camera, exposure, world-space projection, temporal landscape history and output dimensions. It uses the existing scenery background pass directly. The aircraft-only colour, eye depth, transmission, shadow casters, motor mirror and reflection captures have no visible receivers in this mode. Cockpit inspection and normal flight retain them.
- In the Bjorli flight renderer the main view, water reflection and outdoor cube each get a separate range in the existing terrain index buffer. The cost is one additional full index range per compacted grid on the CPU and GPU. Explorer retains two ranges. Terrain morphs, grid changes and clip holes still invalidate affected selections. The source grid remains available to picking and physics.
- Bjorli warm outdoor captures use the existing staging cube. Standard, high and ultra update two faces per scheduled frame. Cinematic keeps its single-face schedule. Cold captures still render all faces together. The previous complete cube remains visible while the six new 512 px faces are generated. The capture position and wind are held for the group. The request interval stays the same, though a complete update can reach the mirror several frames later. Staging uses an additional cube texture on the newly split profiles.
- The water mirror draws opaque terrain before sky so the depth test can skip covered sky pixels. Reflected clouds remain transparent. Bjorli forest draws use the existing conservative offscreen crown test on the middle and distant levels. The instance lists, placement, LOD distances, fades, shadow density and atlas resolution are unchanged.

## Reproduction

Use a fresh candidate label and the same installed regional packs and reference captures. Run the browser measurements sequentially. The cross-country scripts write to local route directories, so isolate the outputs when retaining earlier evidence.

```sh
node --test tests/terrain-visibility.test.mjs tests/babylon-as33-performance.test.mjs tests/babylon-pmrem.test.mjs tests/m15-mirror.test.mjs tests/terrain-explorer.test.mjs tests/vegetation-motion.test.mjs
npm run test:foundation
npm run build -- --outDir tmp/pace35/production
node scripts/m35-forest.mjs pace-repeat
node scripts/m35-compare.mjs pace-repeat
node scripts/m27-visual.mjs tmp/pace35/production pace-resolve
node scripts/m27-compare.mjs pace-resolve
node scripts/m31-cross-country.mjs --circle --msl=2300 --m36
node scripts/m36-route.mjs --m37
FLIGHTLINE_BUILD_DIR=tmp/pace35/production FLIGHTLINE_SMOKE_DIR=tmp/pace35/flight npm run test:flight-webgpu
```

## Local measurements

Apple M5 MacBook Air, AC, lid open, Chrome 159.0.8154.113 with WebGPU. The frozen capture used Chrome 159.0.8154.108. M35 used the AS 33 Me at 1100 × 700, default scale, standard atmosphere and fixed forest quality, 300 m above Bjorli. The earlier checks coincided with another active Chrome renderer consuming about one CPU core. That renderer no longer appeared among the busiest processes in the later controls. This is an observed difference in load. It does not establish the cause of each dropped frame.

### Where work was saved

A separate Vite diagnostic loaded the original source files from a local snapshot, then repeated with the changed files. It recorded 360 settled frames per camera with `passprofile=1`, without the GPU timestamp probe. The CPU times below measure elapsed wall time from renderer entry through submission, including any blocking. The diagnostic counted terrain index update ranges in bytes at the compactor. Those numbers exclude initial buffer allocation, other geometry, textures and device alignment. All four samples retained 142,692 tree instances and 24 water captures. The cockpit completed six filtered outdoor captures in each version.

| Metric | Explorer before | Explorer after | Cockpit before | Cockpit after |
| --- | ---: | ---: | ---: | ---: |
| Renderer median / p95, ms | 5.0 / 7.1 | 2.9 / 3.6 | 8.9 / 11.8 | 8.6 / 10.6 |
| Median draw calls | 294 | 174 | 612 | 612 |
| Terrain indices queued for update, bytes | 87,607,296 | 0 | 87,607,296 | 0 |
| Frames with outdoor capture work | 6 | 0 | 6 | 18 |
| Median renderer time on those frames, ms | 10.6 | — | 14.7 | 9.1 |
| Browser interval median / p95, ms | 16.7 / 16.8 | 16.7 / 16.7 | 16.7 / 16.8 | 16.7 / 16.8 |

In the cockpit the same faces were distributed over more submissions. The reduction in peak work does not imply a higher display refresh rate. Both original and revised views held the display cadence in these lighter-load controls. A moving camera still invalidates terrain indices as it crosses block boundaries.

### Frozen comparison

The unmodified M35 script first measured 16.7 / 49.9 ms median / p95 in Explorer and 16.7 / 50.0 ms in the cockpit. The first optimization pass returned 16.7 / 33.4 ms in both. With the direct scenery backdrop and offscreen crown rejection the next run returned 16.7 / 33.4 ms in Explorer and 33.3 / 50.0 ms in the cockpit. All of those runs failed the frame gate, with the other five checks passing in each view. The fixed limits are 20.04 ms and 20.16 ms at p95. The frame results under contention remain a limitation.

A repeat under lighter load passed all six checks in each view. Both measured 16.7 ms median and p95 and 3.1 / 3.7 ms median / p95 refresh work. Each retained 142,692 instances and 845,498 tree triangles across all three refreshes. The largest single-frame loss over 180 moving frames was 0.44% in Explorer and 0.42% in the cockpit. The mean / p95 patch differences were 0.88 / 2 and 1.60 / 4 respectively.

### Production and cross-country checks

All 589 foundation tests and the water type check passed. The separate focused run passed 50 tests, with some overlap. Regression tests exercise the three index ranges through a mirror turn and a clip-hole change, check all six face bits for each schedule and render an Explorer → cockpit → Explorer sequence with a Babylon null engine.

A separate production smoke test with active flight physics passed. The 2048 × 2048 atlas comparison had zero differing pixels. The production build passed the six frozen M27 image checks. Mean patch differences ranged from 2.01 to 4.61 and detail ratios from 1.031 to 1.113. The comparison verified the local reference files. M27 and M35 manifests retained their original SHA-256 hashes.

The 120 Hz JSBSim run used the 11 June 2026 MET and Frost archive and a 2,300 m MSL airborne start. The AS 33 Me flew 80.305 km in 287,398 steps (39 min 55 s), climbed 121.55 m in three thermal turns and maintained at least 695.5 m terrain clearance. It ended airborne near Molde at 1,066 m MSL. The track and weather fields matched the earlier horizon run byte for byte.

The WebGPU test used 2,396 poses with 160 weather updates at 1440 × 900. Each display frame represents about one recorded second. This exercises rapid scenery streaming with a level inspection camera. The aircraft instruments are paused in this replay, so the navigation panel can show POSITION LOST. The first run measured 16.7 / 33.3 ms median / p95. All seven terrain levels remained available and there were no reported graphics or tile errors.

A sequential control and repeat used the same recorded track, weather fields and Chrome build, substituting the saved original rendering modules in the control via Vite. Both recorded 16.7 / 33.4 ms median / p95. Neither had failed tiles, failed prefetches or browser errors. The matched comparison showed no change in these two route percentiles. A real-time end-to-end browser flight would be needed to characterize sustained cockpit pacing at normal speed.

Both `node scripts/horizon-check.mjs` and `node scripts/horizon-check.mjs --hidpi` passed the stationary and moving checks in Explorer and cockpit. The high-DPI check exercised EASU and RCAS. Readback runs were kept separate from frame timing.

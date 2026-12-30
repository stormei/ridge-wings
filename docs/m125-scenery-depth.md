# M125 — Hierarchical depth for scenery

The reference is the uncommitted M124 source on M122 (4b90f7c509480c4603df12ec90b05f234545ea76). The tracked patch and additional sources are saved locally under tmp/m125. The reference flights used the existing tmp/m124/release build.

## Scope and safeguards

The AS 33 Me landscape pass reuses its single-sample reverse-depth attachment before rendering the next frame. One compute dispatch reduces it to 4 × 4 and 16 × 16 pixel minima. The levels share one grow-only storage buffer with 68 bytes per 16 × 16 tile, or 272,000 bytes at 1280 × 800. No depth readback occurs in normal flight.

M124 still performs the current camera frustum test. Surviving building and transport bounds are projected into the previous jittered camera. The shader expands the rectangle by three pixels plus a translation allowance at 150 m. Rejection requires every covered cell to be closer than the nearest bound with an 8% reverse-depth margin. A sky pixel, cockpit mask, incomplete cell or occluder within 150 m prevents that cell from hiding scenery. Near bounds within 300 m, partially offscreen rectangles and footprints exceeding eight cells per axis remain visible.

A camera cut, frame gap, pass or depth view change, terrain upload revision, unsupported projection or missing depth uses the frustum path. Shader startup retains M124 fallback behavior. Use `?hiz=0` to disable the new pass. The `sceneryProbe=1` diagnostic periodically dispatches the frustum-only shader against the same inputs and reads both argument sets. No changes to detail settings, vegetation, aircraft, flight parameters, reflections or shadows.

Prior depth is a temporal estimate. Moving occluders and disappearing streamed geometry can invalidate it before the next frame. The guards reduce this risk. The short checks cannot rule out all transient artifacts.

## Reproduction

Run from the project root with Node 22 and Vite on port 4177 for standalone checks. The production build uses an APFS clone of public assets to conserve local space.

```sh
node --input-type=module -e "import {build} from 'vite'; await build({build:{outDir:'tmp/m125/release',copyPublicDir:false}})"
cp -cR public/ tmp/m125/release/
node --test --test-concurrency=6 tests/*forest*.test.mjs tests/*vegetation*.test.mjs tests/m{76,85}-rendering.test.mjs tests/m9[2-7]-*.test.mjs tests/babylon-geometry.test.mjs tests/m122-world.test.mjs tests/m123-instances.test.mjs tests/m124-visibility.test.mjs tests/m125-depth.test.mjs
npm run test:foundation
node scripts/m124-webgpu.mjs http://127.0.0.1:4177/
node scripts/m125-webgpu.mjs http://127.0.0.1:4177/
export FLIGHT_REPORT_DIR=tmp/m125
node scripts/m121-vegetation.mjs tmp/m124/release base1
node scripts/m121-vegetation.mjs tmp/m125/release probe bjorli --scenery-probe
node scripts/m121-vegetation.mjs tmp/m125/release final1
node scripts/m121-vegetation.mjs tmp/m125/release final2
node scripts/m121-vegetation.mjs tmp/m124/release base2
node scripts/m122-compare.mjs tmp/m125/{base1,base2,final1,final2}-bjorli
node scripts/m114-flight.mjs tmp/m125/release m125 molde
node scripts/m114-flight.mjs tmp/m125/release m125 bjorli --runway
```

## Results

Apple M5, macOS arm64, Node 22.23.5, headless Chrome 159.0.8154.113 WebGPU at 1280 × 800, DPR 1. Power and lid state unrecorded. Two 16-second Bjorli free flights per build with the default AS 33 Me covered about 600 m each. The table pools browser callback intervals, excluding readback probes and screenshots.

| Metric | M124 | M125 |
|---|---:|---:|
| Intervals | 1,883 | 1,878 |
| Median | 16.7 ms | 16.7 ms |
| p95 | 16.8 ms | 16.8 ms |
| p99 | 33.3 ms | 33.3 ms |
| Over 25 ms | 10 + 25 | 18 + 24 |
| Over 50 ms | 1 + 1 | 1 + 0 |

No measurable improvement in frame pacing. There were more intervals over 25 ms in aggregate with M125, within substantial run-to-run variation. At the last published counters, the depth pass had run on 1,177 of 1,201 and 1,114 of 1,141 scenery submissions respectively, including startup.

The separate Bjorli probe sampled 17 distinct frames. Of 4,223,460 eligible indices weighted by instance count, M124 frustum tests retained 2,435,664 and M125 retained 2,377,548. This saves 58,116 indices (2.39% of the M124 result). The full-depth reduction adds GPU work. Index counts alone cannot establish a net GPU benefit. No GPU timestamps, endurance or memory profile were collected.

All four timed flights completed without reported browser errors. The end views showed comparable settlement and vegetation coverage. The 149 focused and 653 foundation checks passed, along with water type checking. The M124 WebGPU draw fixture passed. The M125 WebGPU fixture confirmed both levels on an odd-sized depth attachment and retained geometry for sky, near occluders, cockpit mask, self-depth, foreground objects, a partial viewport and a camera cut.

A single sky pixel inside an otherwise solid occluder preserved the full draw at both levels. Separate production WebGPU checks passed for Molde chase, cockpit, controls, resize and exterior return, and Bjorli runway cockpit and exterior. Inspection showed no obvious missing scenery. The foundation wrapper's optional --webgpu rebuild was skipped in favor of testing the measured production build directly.

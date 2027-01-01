# Textured secondary conifer branches · te48

[Decision](adr/0021-secondary-needles.md) · [te47 baseline](conifer-sprays.md) · [Provenance and species limits](enlb-norway.md)

## Model and materials

The eight shared middle-distance spruce and Scots pine meshes now contain 98 primary boughs with 196 secondary shoots. Each shoot is a closed four-face volume with its own texture coordinates. The 100 spruce shoots include rising and hanging tips. The 96 pine shoots rise from the shoulders. Neither species uses location-specific shader code. The nearest trees and far projection atlases retain their existing geometry and imagery.

The same Norwegian point clouds constrain the main crown. Shoot positions and dimensions are inferred. Both species share two different crops of a Poly Haven fir photograph, a visual proxy for the individual needles. The material tags 3 and 3.046875 select the frame and the matching shoulder position. Parent and child use the same local deformation at the joint. A narrow woody centreline bridges gaps at the bottom of the photograph. Filtering uses screen-space derivatives taken before coverage rejection. Uncovered pixels skip the colour lookup. No extra images or draw batches are required.

## Checks and tradeoffs

Independent tests on the packed mesh checked 196 coincident roots and 784 outward triangles with valid geometry and texture coordinates. Across 64 fixed offline projections, the average conifer rose from 135.5 to 189.5 triangles including wood. Estimated raster hits per covered pixel rose from 3.201 to 3.312 before cutouts. The separate secondary mask estimate rejected 46.25% of shoot samples on a 64-pixel tree. It excludes overlap with other trees, wind and depth testing.

| Crown silhouette mismatch | te47 | te48 |
|---|---:|---:|
| Spruce | 21.81% | 23.36% |
| Scots pine | 22.84% | 22.42% |

The metric is symmetric difference divided by union over 54 angles used for candidate comparison. It measures geometry before alpha testing. Two thinner alternatives gave larger errors for both species. The right side of the clearing in frame 585 has finer gaps and more irregular tips. The changes are subtle at flight scale. Large central lobes remain visible and the spruce fit regressed.

The depth test now projects the support of a vertical cylinder for fitted meshes and a sphere for distant fans and quads. This reduces the empty corners tested against previous depth without changing the minimum depth, motion guard, or mirror independence. Chrome on hardware WebGPU passed eight middle-distance readbacks, including a diagonal camera and independent mirror, and eight distant cases.

## Reproduction

Use the [te41 scan extraction](enlb-norway.md), retain the te47 control build and its te47final recording, then run the following. After baking, build tmp/p1/te48 with the same Vite settings and local field1 terrain binaries as the control. Use fresh report labels on reruns. The optional inspection viewer builds into the ignored preview only.

```bash
node scripts/bake-botanical.mjs
node scripts/bake-botanical.mjs --check
node scripts/conifer-fit.mjs tmp/p1/te47 public
node scripts/forest-overdraw.mjs --fixed tmp/p1/te47 public
build=tmp/p1/te48
flags=( --terrain-flight --probe-bands --exterior-queue --terrain-v2 --terrain-m2 --terrain-m3 --terrain-m4 --terrain-m5 --terrain-m6 --botanical )
node scripts/bjorli10-lowpass.mjs "$build" te48final forest --takram "${flags[@]}"
node scripts/forest-review.mjs te47final te48final --geometry
node scripts/bjorli10-lowpass.mjs "$build" te48five runway --takram "${flags[@]}" --sustained --runway-five
node scripts/bjorli10-lowpass.mjs "$build" te48grove forest --takram "${flags[@]}" --sustained
node scripts/forest-sites.mjs "$build" default48 molde bjorli schanis
```

```bash
node --test --test-concurrency=3 tests/{te[23456]-*,vegetation-*,bjorli-forest,m76-rendering,m92-forest,m123-instances,bjorli10-trial,m126-forest,m131-forest-output,tree-survey,as33-flight,as33me-flight}.test.mjs $(rg -l 'createFlightFrameBudget|lake-mirror.js' tests --glob '*.mjs') tests/babylon-cinematic-land.test.mjs $(rg -l 'scenery-depth.js' tests --glob '*.mjs')
node scripts/conifer-depth.mjs http://127.0.0.1:4288/
node scripts/m126-webgpu.mjs http://127.0.0.1:4288/
node scripts/bjorli10-lowpass.mjs "$build" te48repeat runway --takram "${flags[@]}" --sustained --runway-five
```

The deterministic bake and 302 focused checks passed. The production build completed with a large-chunk warning. The standard launches at Molde, Bjorli and Schänis passed. Those launches check high-altitude scenery and asset delivery. They do not exercise the same geometry as the Bjorli low pass.

The comparison viewer can isolate individual bough groups. The two fits may assign different branches to the same group number. It displays the actual packed vertices and photographic shoot cutouts with a fixed close-up threshold. The primary volume is deliberately plain for inspection. Use the recordings for the flight shader including primary relief, wind, atmosphere and distance filtering.

## Frame pacing

Apple M5 MacBook Air, 16 GiB, AC, lid open, Darwin 25.6.0, Chrome 159.0.8154.113, Metal WebGPU, native 1280 × 800, Node 22.23.5. Each AS 33 Me camera replay covers four uninterrupted 20 s legs with physics paused and recording off. The runway follows the 660 m centreline at 5 m above the flat runway. The 96 m forest replay follows the grove at 5 m above DTM10. The existing gate requires mean ≥59.5 fps, worst 10 s ≥58 fps, p99 ≤17.5 ms, maximum ≤50 ms and ≤0.5% of intervals above 25 ms.

| Route | Mean fps | Worst 10 s fps | p99 ms | Max ms | Over 25 ms | Gate |
|---|---:|---:|---:|---:|---:|---|
| Runway | 59.88 | 59.6 | 16.8 | 50.1 | 9 / 4791 | Fail |
| Grove | 60.00 | 60.0 | 16.8 | 16.8 | 0 / 4801 | Pass |
| Runway repeat | 59.03 | 57.4 | 33.3 | 50.1 | 70 / 4723 | Fail |

The runway started nominal and ended fair on the first attempt. The other runs started and ended fair. All three recorded zero browser errors. The previous te47b runway had 49 long intervals. The repeat shows the initial improvement was inconsistent. Presentation timing alone cannot attribute individual spikes to GPU work. Sustained runway performance remains open.

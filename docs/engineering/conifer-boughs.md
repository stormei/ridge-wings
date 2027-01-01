# Middle-distance Norway spruce and Scots pine · te44

[Decision](adr/0018-conifer-boughs.md) · [te43 control](forest-projection.md) · [Tree sources and limits](enlb-norway.md)

## Geometry and rendering

The shared botanical pack now contains 108 tapered boughs across eight middle-distance conifers. Four spruce variants use 13–17 boughs and four Scots pine variants use 11–15. These are foliage-bearing branch volumes, not individual scanned branches. The stem, broadleaf forms, close foliage and distant projections remain in place. The explicit procedural fallback still uses its original meshes.

The offline fitter connects each branch root to the interpolated trunk centreline. Its width and tilt follow the covariance of the laser returns. It evaluates axial length, width and thickness independently at scales from 0.78 to 1.22. The cost combines silhouette error with a penalty for diverging from 97% of the initial projected area. This empirical target counters excess coverage at overlapping roots. The search discards fittings whose averaged vertex normals face inward. The runtime shader keeps a branch attached as wind and crown twist vary, emphasizes geometry near the stem and lets more light through the tips. Both standard and cinematic materials use the same branch progress, without another texture or vertex stream.

The visibility pass computes support coefficients for an upright cylinder enclosing the existing growth and wind bounds. The CPU derives horizontal and vertical contributions from both signs of each lateral clip plane. The GPU tests the trunk midpoint with these margins in both main and water views. This applies to botanical near and middle mesh pages. The legacy fallback and distant atlas paths retain their previous bounds.

## Independent checks

The comparison against te43 found all 32 unaffected meshes and all three projection banks identical. The conifer mean dropped from 118 to 99 triangles including wood. The eight foliage meshes dropped from 800 to 648 triangles. All 648 faces passed orientation checks. The offline single-tree raster test estimated 3.53 hits per covered middle-distance conifer pixel, up from 3.30. It ignores the view-dependent cutouts, adjacent trees and GPU depth rejection. Do not infer lower fragment cost from the triangle count.

At the matched exit frame, the trees along the right edge of the clearing have more angular, overlapping lateral branches and different light on their undersides. Individual clusters still look solid from some angles. The 3D inspection viewer compares actual packed meshes at fixed scale under neutral lighting and omits wind, flight materials, LOD blending and the atmospheric pass. The recorded slider is the in-simulator comparison.

## Reproduction

Use the [te41 scan extraction](enlb-norway.md), retain the te43 control build and its te43forest recording, then run the following. After baking, build tmp/p1/te44 with the same Vite settings and local field1 terrain binaries as the control. Use fresh report labels on reruns. The optional inspection viewer builds into the ignored preview only.

```bash
node scripts/bake-botanical.mjs
node scripts/bake-botanical.mjs --check
node scripts/conifer-fit.mjs tmp/p1/te43 public
node scripts/forest-overdraw.mjs --fixed tmp/p1/te43 public
node --test --test-concurrency=3 tests/{te[23456]-*,vegetation-*,bjorli-forest,m76-rendering,m92-forest,m123-instances,bjorli10-trial,m126-forest,m131-forest-output,tree-survey,as33-flight,as33me-flight}.test.mjs $(rg -l 'createFlightFrameBudget|lake-mirror.js' tests --glob '*.mjs')
build=tmp/p1/te44
flags=( --terrain-flight --probe-bands --exterior-queue --terrain-v2 --terrain-m2 --terrain-m3 --terrain-m4 --terrain-m5 --terrain-m6 --botanical )
node scripts/bjorli10-lowpass.mjs "$build" te44final forest --takram "${flags[@]}"
node scripts/forest-review.mjs te43forest te44final --geometry
node scripts/bjorli10-lowpass.mjs "$build" te44five runway --takram "${flags[@]}" --sustained --runway-five
node scripts/bjorli10-lowpass.mjs "$build" te44grove forest --takram "${flags[@]}" --sustained
node scripts/bjorli10-lowpass.mjs "$build" te44run runway --takram "${flags[@]}" --sustained
node scripts/forest-sites.mjs "$build" default44 molde bjorli schanis
```

## Silhouettes and limits

The fit script compares the symmetric difference of projected canopy masks divided by their union, averaged across the four forms of each species. A lower value means a closer match. The six views used to choose branch dimensions gave 22.32% → 20.94% for spruce and 20.58% → 18.93% for pine. The separate 16 views sample eight intermediate azimuths at each of two tilts. Error was 23.34% → 23.33% for spruce and 23.93% → 23.62% for pine. The average hides variation. In an independent eight-view subset the pine error increased from 23.57% to 24.23%. Pine projected area increased by about 8.5% across the 16 views. These are geometric masks without fragment cutouts.

## Frame pacing

Apple M5 MacBook Air, 16 GiB, AC, lid open, Darwin 25.6.0, Chrome 159.0.8154.113, Metal WebGPU, 1280 × 800 native, Node 22.23.5. All five runs used four uninterrupted 20 s legs with the AS 33 Me and scripted camera, physics paused. Timings exclude recording and profiling. The te43 descending control started nominal and ended fair. All other thermal samples were fair at both endpoints.

The new runway-five route follows the paved centreline for 660 m at 5 m above the flat runway reference. All sampled camera heights were 5 m. It is separate from the historic verge path descending from 41 m to 5 m and climbing away. The forest route follows 96 m of the grove at 5 m above DTM10. For same-session controls, run the runway commands with tmp/p1/te43 and labels te43five44 and te43control44 respectively.

| Route | Mean fps | Lowest 10 s fps | p99 ms | Maximum ms | Frames over 25 ms | Gate |
|---|---:|---:|---:|---:|---:|---|
| te44 grove | 59.81 | 59.2 | 16.8 | 50.0 | 14 / 4786 | Pass |
| te43 centreline | 57.85 | 56.5 | 33.4 | 66.6 | 148 / 4630 | Fail |
| te44 centreline | 57.33 | 55.2 | 33.4 | 66.7 | 184 / 4587 | Fail |
| te43 descending | 59.50 | 59.0 | 16.8 | 50.1 | 37 / 4761 | Fail |
| te44 descending | 56.73 | 54.4 | 33.4 | 116.6 | 204 / 4539 | Fail |

The gate requires mean ≥59.5 fps, slowest ten seconds ≥58 fps, p99 ≤17.5 ms, maximum ≤50 ms and ≤0.5% above 25 ms. The previous [te43 forest tests](forest-projection.md) averaged 60.00 and 59.81 fps. The new build passed the grove gate and missed both runway gates. Changes in thermal state and visible scene content limit attribution. Runway performance remains open. The deterministic asset check and 275 focused tests passed.

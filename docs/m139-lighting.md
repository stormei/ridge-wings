# M139 — Stable scenery shadows

Baseline [M133](https://github.com/stormei/ridge-wings/commit/026d532f3750677de04d5437e3b3706d4696f61a).

The near scenery map now applies separable cubic B-spline filtering to reverse-depth comparisons. Each pair of one-dimensional weights is combined into a weighted bilinear coordinate. Four hardware comparison lookups cover the full 4 × 4 footprint. In ideal bilinear arithmetic the kernel preserves total energy and receiver centre, with constant variance of one third of a squared texel along each axis. The former fixed offsets varied in effective width as the receiver moved across a light texel.

This changes the intended near-shadow edge profile. The 1024² maps, sun snapping, normal offsets, receiver depth bias, far filtering, 115–150 m cascade blend, diffuse sky light and aircraft shadowing are unchanged. Hardware interpolation precision can produce small differences from the analytic kernel.

Tree shadows now track the packed geometry ID, upload version, instance count, growth and density per page. This catches stationary settings changes that previously left stale silhouettes until the camera or light moved. The snapshots hold numbers only. The existing 450 ms recheck interval bounds update frequency while adaptive density changes. Ordinary movement, sunlight and scenery invalidations still force updates as before.

## Verification

```sh
node --test tests/m139-lighting.test.mjs tests/babylon-scenery-shadows.test.mjs tests/babylon-pipelines.test.mjs tests/m6-memory.test.mjs tests/babylon-{aerial-perspective,ridge-light,sky}.test.mjs
```

All 42 focused checks passed, including 257 subtexel phases, growth and density invalidation, retirement of old caster meshes, far-map reuse and sun direction changes. Headless tests use a mocked depth attachment. Use the integrated M140 browser checks for WebGPU rendering and timing evidence.

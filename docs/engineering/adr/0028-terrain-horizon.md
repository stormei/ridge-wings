# ADR 0028 · Terrain skyline and photographic detail

**Experimental**, 2027-01-01. Extends [regional materials](0027-regional-landscape.md). See [lighting research](../research/LIGHTING_AND_SHADOWS.md) and [terrain rendering](../research/TERRAIN_RENDERING.md).

## Decision

The previous close-range material work had little influence at 500–1,500 m. Use resident outer and far elevation grids for a moving horizon, and existing aerial mip levels to recover detail at two physical scales. No additional imagery rights or higher-resolution source coverage are assumed.

A worker sweeps eight directions and merges the distant horizon into the local grid. Two vertex texture reads supply solar visibility and a horizontal estimate of sky access. This adds a 3.125 MiB GPU atlas and about 2.32 MiB of worker skyline storage. A per-fragment ray march would compete with an already full terrain texture budget. Combine overlapping ridge occlusion by minimum visibility. Integrate directional skylight over the inclined surface and estimate reflected light from the hemisphere ground colour. The secondary return coefficient is approximate. No change to tree shaders or contact heights in M9.

The photographic stage uses two filtered mip samples with limits on dark pixels, water, mapped stands and tile borders. It cannot restore missing photographic information. Angular interpolation can miss narrow peaks. Compare against the prior path with terrainM9=0 or disable m9Photo, m9Lighting or m9Shadows individually with value 0.

## Verification and remaining work

Node 22.23.5 and Vite production bundling with copyPublicDir disabled passed. The following selection passed 82 tests including skyline comparisons with brute-force rays, numerical sky integration and shader binding checks.

```bash
node --test --test-concurrency=2 tests/m9-*.test.mjs tests/{babylon-sky,babylon-ridge-light,babylon-aerial-perspective,babylon-cinematic-land,m3-visual-ground,m83-ground,terrain-flight,m84-landscape,as33-flight,as33me-flight}.test.mjs
```

M9 browser verification was interrupted during capture. The M8 control at Molde reported two failed elevation requests. Repeat serial WebGPU comparisons over Bjorli, Molde and Schänis at 100, 300, 500 and 1,500 m in afternoon and low sun. Check canvas.dataset.m9Horizon and imagery coverage. Run the [performance gates](../PERFORMANCE_BUDGET.md) separately. No M9 frame-rate or visual quality pass is established.

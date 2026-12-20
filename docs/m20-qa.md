# M20 independent checks against M19

## Repeatable checks

Run from the repository root with the M19 commit `f27b6fc` available locally. The focused suite uses Bash or Zsh brace expansion.

```sh
node scripts/m20-verify.mjs
node --experimental-strip-types --test tests/{as33-flight,as33me-flight,babylon-cinematic-land,babylon-ridge-light,babylon-scenery-textures,bjorli-ground-material,terrain-physics,terrain-grid,terrain-morph,terrain-elevation-normals}.test.mjs tests/m{17,18,19,20}-*.test.mjs
```

The verifier compares the AS 33 presets, aircraft directories, JSBSim data, contact terrain modules and survey assets with M19. It also expands the standard ground shaders with `scenery20=0` and compares them byte for byte with the archived M19 generator using the same shared dependencies. The active shaders differ and use the same sampler list. Both AS 33 flight suites passed.

The independent survey check decodes the existing Kartverket rasters and verifies 3 crest and 90 valley cell centres plus 5 boundary or exterior locations. The two decoded arrays total 11,464,000 bytes per copy. The worker receives its own copy. The survey affects the visual mesh and tree placement. Contact heights can differ from the visible cliff, especially close to steep faces. The survey checks establish geographic sampling and units. Actual mesh resolution depends on the selected terrain grid.

A separate Basis Universal 1.16.3 unpack of `cliff-normal.ktx2` to ASTC RGBA succeeded for all 11 mip levels from 1024 × 1024 to 1 × 1. This checks the asset independently of runtime GPU upload.

A 10 m grid probe in the central 1.8 km square compares 32,761 crest samples with their four-neighbour mean. Filtering lowered the 99th percentile absolute deviation from 37.83 m to 20.30 m and the maximum from 229.21 m to 84.51 m. This measures smoothing and does not establish accuracy against additional survey data.

## Paused inspection

```sh
node scripts/m20-views.mjs 19
node scripts/m20-views.mjs 20
node scripts/m20-verify.mjs tmp/m20
```

The capture tool serves M19 app, rendering and scenery JavaScript directly from Git while sharing the review UI, assets and camera presets. Both runs explicitly select the AS 33 Me at Bjorli. The verifier checks matched metadata and settled queues, checks the cliff survey load at Bruraskaret and Trollveggen, and compares PNG pixels. It reports whole-frame mean absolute luma change and mean absolute four-neighbour Laplacian over the central half of the width and height in 8-bit display values. Edge response also changes with geometry, aliasing and shadows. It cannot establish visual quality by itself. This inspection excludes continuous flight, frame timing and endurance.

The five pairs used Chrome 159.0.8154.108 WebGPU on Apple M5 at 1280 × 800, standard atmosphere, wind setting 12 and six ASTC 4×4 scans. All pairs settled with zero reported terrain failures and no captured shader or page errors. Both cliff survey arrays loaded for the close and overview views.

| View | Hour | Mean absolute luma change | Central edge response M19 → M20 |
|---|---:|---:|---:|
| Bruraskaret | 08 | 16.369 | 5.197 → 6.070 |
| Trollveggen | 08 | 9.483 | 7.385 → 6.536 |
| Romsdalen | 17 | 6.236 | 9.101 → 7.968 |
| Eikesdal | 14 | 2.728 | 6.125 → 5.521 |
| Bjorli valley | 14 | 2.469 | 19.393 → 18.998 |

The closest shot shows deeper gullies and visible sloping joints. At the central notch the silhouette is angular and the nearly vertical face still shows some vertical stretching after grid filtering. The wider Trollveggen view shows more ridge structure. Several broad walls in Romsdalen and Eikesdal look greyer and softer, particularly where the darker photographic texture was strong. The Eikesdal shoreline and Bjorli runway and river remain visually stable. Distant hillside imagery differs in the valley control even with settled queues. The captures use streamed imagery and do not isolate every pixel change to the new material.

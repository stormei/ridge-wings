# Terrain Engine 2.0 M6 · Bjorli regional appearance

## Trial scope

Use the AS 33 Me at Bjorli and enable `terrainDetail=1&terrainV2=1&terrainM2=1&terrainM3=1&terrainM4=1&terrainM5=1&terrainM6=1`. For the flight scripts use `--terrain-flight --terrain-v2 --terrain-m2 --terrain-m3 --terrain-m4 --terrain-m5 --terrain-m6`. Omit only M6 to compare the same material and clutter work within the original square. This is an opt-in departure-site trial. The existing flight renderer remains in use at other origins and on separate arrival tiles.

The [shared gate](../../src/scenery/bjorli/te3-trial.js) requires the Bjorli origin and all preceding terrain flags. The appearance envelope uses local metres east and south of ENLB. At the maximum of the two absolute coordinates, the edge moves from 500 m to 5,000 m. The moving detail window and existing camera-distance filters still apply. The renderer never populates an entire 100 km² square at once.

- [Surface classification](../../src/rendering/babylon/te3-ground.js) crossfades the inner survey to interpolated forest, shrub, grass and farm coverage during the final 35 m of the kilometre square. The local road, yard, wetland and agricultural mask fades near its 1,600 m half-width. Regional crop coverage uses the mapped biome beyond that mask. A classified meadow or forest uses the existing world-space warp for broad detail. Missing regional plant classifications supply no extra bed weight beyond the local coverage. The new regional ground contribution fades over 96 m at the outer edge. The material path requires terrain detail and the relevant maps.
- [Forest selection](../../src/scenery/vegetation/habitat.js) and [conifer lighting](../../src/rendering/babylon/bjorli-forest.js) share a 48 m margin, while [clutter](../../src/scenery/terrain/ground-clutter.js) retains its 62 m deterministic transition. Existing species and placement vetoes still apply.
- [Rauma materials](../../src/rendering/babylon/rauma-banks.js) retain the channel mask and a 35 m edge. [Fractured rock and riparian groups](../../src/scenery/bjorli/te2-rocks.js) thin between 52 and 16 m from the boundary. Lake deposits retain their previous selection. [Shore placement](../../src/scenery/bjorli/shore-details.js) now rejects non-finite or missing heights at every bisection step so a gap in the moving mesh cannot masquerade as a waterline.

The approved one-metre survey and its displacement remain within ±500 m. No survey samples are extrapolated to the larger area. No new provider data is distributed. The contact elevation and atmospheric relief still use their existing independent sources and the 120 Hz JSBSim boundary is unchanged. Outside the surveyed core the material response is inferred from available masks. Classification accuracy, riparian geometry and obstacle clearance remain limited by those inputs.

## Headless checks

```sh
node --test tests/te6-regional.test.mjs tests/m2-terrain.test.mjs \
  tests/te2-{rocks,bank-material,ground,geometry}.test.mjs \
  tests/te3-{forest-light,forest,ground,gravel}.test.mjs \
  tests/as33-flight.test.mjs tests/as33me-flight.test.mjs
```

Node 22.23.5 passed 37 of 37 checks. The regional test builds the Babylon material plugin in a NullEngine, inspects the generated shader and verifies the arrival exclusion. It checks a constant DTM10 fixture at 608 m MSL through independent contact and atmospheric queries, alongside the visual displacement boundary. The Es polar and Me drive tests remain separate WASM checks.

The mapped shoreline audit counted 19,697 non-lake points between the 500 m and 5,000 m boundaries. Of those, 13,867 passed the deterministic deposit edge and 65 m channel proximity tests across 244 cells. Their east coordinates spanned −4,971 m to +4,979 m. These are eligibility counts before height rejection, streaming and culling. The headless results establish neither GPU frame pacing nor visual acceptance of the wider valley. Five-metre airfield and river routes confined to the original square cannot demonstrate coverage at the outer boundary.

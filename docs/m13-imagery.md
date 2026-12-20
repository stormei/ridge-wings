# M13 · Bjorli photographic reconstruction

The [reconstruction filter](../src/scenery/terrain/terrain-photo-reconstruction.js) runs after the existing Bjorli ground and photo blends in the [Babylon terrain material](../src/rendering/babylon/flight-shaders.js). Reload with `scenery13=0` for the M12 treatment. Disabling M12 or terrain realism also omits the filter.

## Resolution and sources

The flight uses the existing [Esri World Imagery source and credits](../ATTRIBUTION.md). A point check at the ENLB origin, 62.235° N and 8.245278° E, gave the following results with `?blankTile=false`. No tile was retained.

| XYZ level | Column | Row | HTTP result |
| --- | ---: | ---: | --- |
| 18 | 137076 | 72755 | 200, JPEG |
| 19 | 274152 | 145510 | 404 |

This single point does not establish coverage elsewhere. The nearest mosaic keeps its 8 × 8 tiles at z18, approximately 0.278 m per texel at ENLB using the simulator's local east/south projection. That is grid spacing. The underlying image may resolve less. [Kartverket](https://kartverket.no/til-lands/flyfoto) describes free viewing and partner access for orthophoto downloads and WMS/WMTS, with [service credentials documented by Geonorge](https://www.geonorge.no/nib). No new imagery was imported or licensed.

## Method and limits

Four axis-aligned samples around the original photo coordinate estimate local brightness curvature. The filter uses linear RGB luminance and preserves the blended material hue. It damps weak contrasts, sharp discontinuities and clipped highlights. Where close surface scans cover the photograph, a second bounded correction recovers variations in source brightness while retaining the scan grain.

Texel offsets are relative to the assembled atlas, including the neighbouring tile at internal edges. The effect fades inside the outer 12 pixels of the mosaic, follows incoming parent weights, excludes runway verges and falls off with distance, world footprint and the longer projected texel axis. The shader issues up to four additional reads of the existing albedo texture. There are no extra samplers, image requests, canvas copies or tile slots. The filter can accentuate photographic noise and old shadows. It cannot recover details absent from the source.

The terrain mesh, source coverage, Web Mercator tile coordinates, Kartverket DTM1 and DTM10, wheel contact, atmospheric sampling and aircraft remain unchanged. This is a fragment shader treatment only.

## Checks

```sh
node --test tests/m13-imagery.test.mjs tests/m3-visual-ground.test.mjs tests/terrain-{atlas,stream,cover-shift,tile-loader,grid,departure}.test.mjs tests/{foundation-terrain,m2-terrain,babylon-cinematic-land}.test.mjs
```

48 checks passed, including shader generation with Babylon NullEngine, alignment, transfer limits, fallback, cancellation, eviction and disposal. These tests do not measure render time or prove visual quality. The M13 comparison uses independent static WebGPU views. Extended performance tests remain paused.

For close views of the valley floor the material also samples the existing grass and gravel scans. A continuous green colour weight selects the mix. The shader softens dark photographic imprints around excluded surfaces, fades by slope and screen footprint, and protects the runway verge and airfield apron. This adds up to two filtered material reads to the four luminance neighbours. Fine grain is synthetic at these scales. The technique can also lift shadows that belong in the photograph.

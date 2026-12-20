# M21 Norwegian alpine terrain

Start at Bjorli on the regional flight path. In scenery review, **M21 · Alpine** switches both the terrain and the cliff treatment. Reload with `scenery21=0` for M20 or `scenery21=0&scenery20=0` for M19. The local survey relies on M18 regional streaming and M20 terrain. Cliff shading also uses the M12 ground materials.

## Geographic coverage

The [pack](../public/terrain/alpine/manifest.json) contains 38 Kartverket sheets of 8 × 8 km each, 2,432 km² in the simulator frame including 128 km² at Eikesdal separate from the main corridor. The corridor follows Bjorli, Romsdalen, Åndalsnes, Romsdalsfjord and Molde. The 10 m spacing describes the resampled elevation grid. Imagery, underlying survey accuracy and mesh resolution vary independently. The [QA report](m21-qa.md) covers the actual route and border measurements.

To rebuild, use Python with [terrain dependencies](../scripts/requirements-terrain.txt) and curl, then run `python3 scripts/m21-pack.py`. The exporter caches provider TIFFs in ignored `tmp/m21-nhm/`. It rejects unexpected dimensions, voids or shared heights differing by over one decimetre. A provider update may change the results. Check the terrain and manifest together before replacing the distributed files. See [attribution](../ATTRIBUTION.md#m21-alpine-elevation-sheets).

## Streaming and geometry

- Rings at z14 and finer request intersecting sheets and a 360 m margin. Two decodes may run at once. Each request has an eight-second timeout. A failed sheet falls through to the existing terrain and can be requested again on the next ring rebuild. A failed manifest leaves the base terrain for the session.
- The 12-sheet cache holds at most 15,398,424 decoded bytes per thread. Worker updates carry new sheets and eviction keys. These limits exclude in-flight images, grid buffers and the separate Trollveggen pair. Inspect `#game.dataset.alpineDetail` in the foundation diagnostics. Worker bytes are cumulative.
- The central Bjorli DTM retains priority. Four fully covered sheets stay on disk. Missing sheet boundaries and the local DTM boundary blend over 240 m. The last 800 m of z14 blends to the original source. The finer Trollveggen overlay remains on top. Vegetation queries the visual elevation. Flight contact and atmospheric relief still use their established sources, so contact can differ from the visible terrain.
- A 15 × 15 probe grid checks incoming rings for steep terrain. Seven probes over a 65% grade promote a whole ring. Fixed topology within each ring keeps morphing and visibility compatible. Replacement geometry is prepared before publication. The z18 grid and photographic focus inset keep their original densities.

| Ring | Base intervals per side | Steep intervals | Approximate steep grid spacing |
|---|---:|---:|---:|
| z17 | 128 | 224 | 5 m |
| z16 | 160 | 288 | 10 m |
| z15 | 144 | 256 | 18 m |
| z14 | 320 | 384 | 36 m |

A 5 m mesh interpolates the regional 10 m data where finer local surveys are unavailable. Terrain remains a height field with no overhangs. Mesh refinement costs extra vertices and worker time. No performance improvement is inferred.

## Cliff rendering

The shader compares the projected area of a terrain triangle with its surface area. On collapsing overhead projections it suppresses the horizontal texture axis, residual photo detail and the photographic contribution to emissive lighting. The remaining projections use the same packed M20 texture. Steep stone combines irregular warm and cool mineral variation, seams, cavities and surface roughness inferred from simulated weathering. These are illustrative materials. They do not identify surveyed rock types or actual wetness. Moderate slopes retain photographic colour. Early testing exposed overly continuous bands across multiple peaks. The final blend reduces the contribution from bedding and breaks up colour at a second scale.

## Verification

```sh
npm run test:foundation
node --input-type=module -e "import {build} from 'vite'; await build({build:{copyPublicDir:false,write:false}})"
node scripts/m21-views.mjs 19
node scripts/m21-views.mjs 20
node scripts/m21-views.mjs 21
node scripts/m21-verify.mjs tmp/m21
```

The production bundle check uses memory and omits the public directory copy to conserve disk space. The comparison uses archived M19 and M20 modules and shared camera definitions. The five existing M20 comparison pairs were reused and three coastal views added for both baselines. M21 was captured after tuning. Chrome 159.0.8154.108 on Apple M5 used WebGPU ASTC, standard atmosphere, 1280 × 800, device scale 1 and 12 kt wind. Short paused scenery inspections and offline sampling do not verify continuous flight, throughput or frame pacing. Extended benchmarks remained paused.

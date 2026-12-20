# M20 Norwegian mountains and cliff detail

In the Bjorli scenery review, choose Bruraskaret or Trollveggen and toggle **M20 · Mountains**. Flight enables M20 by default. Reload with `scenery20=0` to restore M19 ground shading, scans and visual heights. The additional shader depends on terrain realism and M12 materials. The survey depends on regional coastal streaming.

## Terrain

On first intersection, the Bjorli visual rings request the two existing [Kartverket rasters](../public/terrain/trollveggen/source.txt). Valley samples are roughly 7.8 m apart and crest samples roughly 1 m. Grid spacing still determines the rendered resolution. Margin blends span 220 m and 120 m respectively. The mesh and its elevation normals use a weighted nine-point filter on the crest with a radius of 0.72 grid intervals capped at 24 m. This reduces isolated spikes while softening genuine narrow features. Tree placement uses the local survey at the tree coordinate.

Each request has an eight-second timeout. Missing layers fall through to underlying data for that flight. The decoded arrays occupy 11,464,000 bytes on the main thread plus one copy in the grid worker, excluding transient decoder allocations. No new survey extends beyond these sheets. Ground contact, thermal relief, aircraft and JSBSim are unchanged. Visual terrain can therefore diverge from collision heights, particularly at the cliff. A height field cannot represent an overhang.

## Material

Exposed walls and scree use two warped, world-aligned projections across three axes. The shader blends with the smooth terrain normal, fades the crop borders, and reduces fine detail with pixel footprint. Fractures and bedding are illustrative. Steep walls can still show streaks from stretched aerial pixels, especially at Bruraskaret. Distant faces sometimes lose contrast. See [credits and licensing](../ATTRIBUTION.md#m20-mountain-terrain-and-packed-cliff-material).

The shader adds up to six texture reads per affected fragment. The replacement normal texture retains ground XY and puts stone brightness and joint detail in ZW. This keeps six compressed scans and the existing sampler count. Recompression can slightly change ground normals. With `ktx2=0` or unsupported compression the loader packs the original images in memory. To regenerate with macOS sips and Basis Universal 1.16.3 on PATH, run

```sh
mkdir -p tmp
sips -s format png public/textures/terrain/bjorli/ground-normal.jpg --out tmp/m20-normal.png
node scripts/m20-pack.mjs tmp/m20-normal.png
```

## Checks

```sh
npm run test:foundation
node --test tests/babylon-scenery-textures.test.mjs tests/m20-*.test.mjs
node --input-type=module -e "import {build} from 'vite'; await build({build:{copyPublicDir:false,write:false}})"
node scripts/m20-views.mjs 19
node scripts/m20-views.mjs 20
node scripts/m20-verify.mjs tmp/m20
```

Foundation checks and Vite production bundling passed on Node 22.23.5. The in-memory build omits copying public assets to conserve disk. Short paused Vite inspections used the AS 33 Me, Chrome 159.0.8154.108 on Apple M5, WebGPU ASTC, standard atmosphere, 1280 × 800 at device scale 1 and 12 kt wind. The reference uses M19 revision `f27b6fc` with the same review cameras. See [independent comparison](m20-qa.md) for findings. Extended browser benchmarks remain paused. These checks establish no frame rate or endurance result.

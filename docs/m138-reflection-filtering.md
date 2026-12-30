# M138 — Filter projected water reflections

Detailed lakes and the local river now measure how far their distorted reflection coordinates travel across a screen pixel. The footprint uses the area of the projected pixel in reflection texels and a floor of half the longer derivative length. This reduces aliasing on steep or stretched ripples while limiting softness in the perpendicular direction. Existing wind, range and river roughness values provide the minimum mip. The maximum increase is one mip. The change only affects the projected image. Surface normals, waves, shore masks, sunlight, Fresnel, fallback colour, capture cadence and mirror dimensions stay unchanged. The fjord already uses its own footprint-aware reflection sampling.

The river computes derivatives before pixel-dependent early exits. An inactive or flat capture skips the whole river lookup. Both paths use the existing mip chain and still fetch colour only when it contributes. The single isotropic sample approximates a stretched footprint. It cannot reconstruct objects outside the planar capture.

Run the checks with separate production builds of M133 and M140. The water script visits Lesjaskogsvatnet and the Rauma rapids, waits for a new capture and settled terrain, verifies the winning water type and stores local screenshots for inspection.

```sh
node --test tests/m138-reflections.test.mjs tests/m1{5,6,7,8}-*.test.mjs tests/m132-rendering.test.mjs
node scripts/m138-water.mjs tmp/m133/release m133
node scripts/m138-water.mjs tmp/m140/release m140
```

Both production builds passed these camera checks in Chrome WebGPU. The 832 × 520 capture selected a flat plane at 28.04 m for the lake and a river plane near −258.63 m for the rapids in local coordinates. Both views retained their shoreline, wave and reflected scenery detail in the stills. The animation phase differed, so no flicker or speed improvement is inferred from those images.

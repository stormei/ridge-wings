# Bjorli ground materials in M12

The [WebGPU ground shader](../src/rendering/babylon/bjorli-ground.js) selects [three material treatments](../src/rendering/babylon/bjorli-ground-detail.js) once at startup. Append `&scenery12=0` and reload to compare against M11. The older `&terrainRealism=0` also bypasses the M12 ground treatment. Keep time, camera and atmosphere profile fixed.

- **Ground cover.** The existing grass photograph supplies fine fibre detail at a repeat of approximately 3 m and broader clumps at 43 m. Different orientations and smoothly varying weights break up the repeats. Colour variation suggests cooler moss and drier heath based on the woodland and meadow mask, land class, local green tone and a patch field. The effect respects the existing apron, verge and local exclusions. It fades by slope, snow brightness, distance (420–1,320 m) and projected pixel size. The local map covers the central 3.2 km square. Outside it the classification is approximate.
- **Mapped wetland.** The [flight texture loader](../src/scenery/bjorli/bjorli-ground-material.js) reuses the existing cinematic wetland channel in the standard WebGPU path. Its blue mask distinguishes wetland from roads, structures and field rows. A soft minimum reflectance reduces dark photographic imprints in the western approach bog while retaining their variation. Cinematic retains its existing neighbourhood filter. The standalone Three.js showcase uses the default loader and original mask.
- **Exposed rock.** A continuous field interpolated between two horizontal slices follows steep faces and modulates gravel and mineral colour, with the strongest effect on dark rock. This reduces reliance on the long oblique patterns from M11. All edits affect reflectance before lighting, so shadow direction and intensity still follow the scene.

These visual interpretations use the existing scans and map data in [attribution](../ATTRIBUTION.md). They do not identify individual plants, reconstruct missing photographic information or alter the terrain mesh, wheel contact, atmosphere or aircraft. The shader adds up to two filtered grass lookups for eligible nearby pixels and additional arithmetic. Generating the enhanced standard mask also requires one extra blurred raster read at startup. No additional GPU texture, sampler, pass or per-frame CPU update is required. Runtime cost is unmeasured.

## Verification

```sh
node --test tests/m12-ground.test.mjs tests/m11-terrain.test.mjs tests/m11-verge.test.mjs tests/babylon-cinematic-land.test.mjs tests/foundation-render-ground.test.mjs tests/m2-render.test.mjs tests/m3-visual-ground.test.mjs tests/bjorli-ground*.test.mjs
```

All 21 checks passed. An additional local comparison against commit 6f51f93 confirmed that generated ground shader strings with `scenery12=0` match both M11 atmosphere variants (standard and cinematic) after whitespace normalization. Those checks cover generation and shader integration in the Babylon NullEngine. Use short WebGPU inspections at the approach, meadow and ridge for the actual output.

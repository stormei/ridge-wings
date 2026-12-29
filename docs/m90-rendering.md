# M90 native water surfaces

The baseline is M89 at `605d4ce`. The Babylon scene owns the lake, coastal grid, streamed lake batches and optional Bjorli lake catalog. The main water and marine materials are the existing WGSL shaders bound directly to Babylon meshes. Water no longer uses source scene mesh proxies or material overrides.

## Geometry and lifetime

- [Water geometry](../src/rendering/babylon/water-geometry.js) uses indexed Babylon vertex data. [Earcut 3.0.2](../public/assets/earcut-license.txt) matches the triangulator version in the former source geometry builder. Polygon rings retain islands, winding and closure handling. The marine grid retains 128 subdivisions along each axis and the same triangle diagonals.
- The authored water surface sits 4 cm above the specified level. Streamed NVE triangles already include 6 cm of clearance. Horizontal placement uses the ENLB frame when present. Vertical placement subtracts the departure elevation once. The one-metre shoreline field reads original tile positions and indices before any scene transform.
- The hydro stream shares one mesh per key and disposes it on the final tile release. The water system owns the shared shader and mirror. Native meshes are removed from the scene's water set on disposal. Visibility uses the absolute view frustum before cockpit compositing. The marine shader expands its small grid to the horizon, so it bypasses the grid bounds test.
- The optional regional catalog uses a separate opaque Babylon PBR material at each lake's own elevation. The former WebGL compile callback did not run on Babylon. The catalog retains the existing 35 km selection distance and quarter-second batch visibility interval.
- [Spectrum generation](../src/scenery/water/wave-spectrum.js) is shared by Babylon compute and the WebGL water lab. The renderer no longer imports the lab's raster FFT implementation. Wave domains, seed choices and spectral weights are unchanged.

## Dependency boundary

Static traversal started at all 101 JavaScript files in `src/rendering/babylon` and reached 143 local files including workers. It found zero Three.js, Takram JavaScript or postprocessing package imports. M89 had two direct Three.js imports in this directory. This is a source audit, with no bundle-size measurement.

The application still uses Three.js outside this renderer for CPU scene data, aircraft loading, controls, terrain and river authoring, and separate viewers. The renderer still accepts CPU scene descriptors. The Takram atmosphere binaries and the existing baked lighting assets remain in use.

## Verification

Node 22.23.5 syntax checks and Git whitespace checks passed. Static comparisons against M89 found unchanged shader template literals in the water, marine and FFT modules. The extracted spectrum functions matched the prior source after replacing the clamp helper with equivalent numeric operations.

Runtime testing remains paused. The new and updated checks below have not been run.

```sh
node --test tests/m90-water.test.mjs tests/scenery-polish.test.mjs tests/m12-banks.test.mjs tests/m15-shore.test.mjs tests/m17-shore.test.mjs
node --test tests/m18-spectral.test.mjs tests/fjord-material.test.mjs tests/m37-sea-horizon.test.mjs tests/regional-lakes.test.mjs tests/m87-cloud-rendering.test.mjs
npm run typecheck:water
npm run test:water
npm run build
```

Visual parity and performance remain unverified. A matched comparison should cover Molde's sea horizon, waves and reflections, Bjorli's shorelines and islands, and a Molde departure approaching the Bjorli water region. Compare cockpit and exterior views at the same weather, resolution, camera pose and wave time.

# M91 native flight terrain

The local annotated tag `m90-baseline` points to [M90 f9b413e](https://github.com/stormei/ridge-wings/commit/f9b413eb8c9abe66a342a6e14b9acc9c569182e9). The comparison used the frozen source with the same local scenery assets and a separate Vite cache.

## Ownership

- The [terrain layer](../src/rendering/babylon/terrain.js) submits flight terrain directly before the remaining CPU scene walk. It owns Babylon meshes and geometry for the permanent DEM, fallback ground, moving photo rings and cinematic focus patches. Terrain styles use the existing Babylon PBR and WGSL bindings. The permanent tiles share styles. Each streamed style releases its atlas and elevation map when replaced.
- The main view, lake mirror and AS 33 Me outdoor probe share a GPU geometry per tile. Separate ranges retain the original block compaction and projection rules. The full CPU index remains available for height sampling and vegetation editor picking. Resident updates reuse the immutable topology and existing partial upload path.
- The grid and morph workers exchange typed arrays, including irregular coast cuts. Normals retain triangle order and Float32 accumulation. The horizon skirt copies slope normals from the rim. Focus patches and imagery fades retain the M90 selection rules. Terrain uses metres east, up and south. Atmospheric relief, flight contact elevations, aircraft assets and JSBSim parameters are unchanged.
- [Standalone UTIF](../public/assets/utif-license.txt) decodes Molde and Åndalsnes elevation TIFFs. A synthetic float raster checks both byte orders, negative heights and missing data. Vite prebundles UTIF to avoid a dependency discovery reload on first flight.

## Dependency boundary

The [M91 test](../tests/m91-terrain.test.mjs) traces local imports and worker URLs from flight terrain geometry, streaming, focus, visibility, terrain drawing and elevation loaders. These paths have zero Three.js imports. A static traversal of literal imports, dynamic imports and worker URLs from `src/app/game.js` counted 206 directly importing modules in M90 and 197 in M91. These counts include optional paths.

Five reachable modules under `src/scenery/terrain` still use Three.js for photographic grading, the lighting trial, shoreline blending, place labels and Molde urban blocks. The separate showcase and planner preview still use their original terrain path. The application camera and other scene builders still use Three.js.

## Verification

Node 22.23.5 passed 108 focused checks. The production build succeeded with chunk size and plugin timing warnings. The build and captures are in ignored local storage.

```sh
node --test tests/{m91-terrain,foundation-terrain,babylon-geometry,m8-sync,gameplay-coast-mask,m18-coast,molde-city,m90-water,bjorli-horizon,cinematic-focus,terrain-{atlas,clipmap,cover-shift,departure,elevation-normals,grid,morph,stream,tile-loader,vertices,visibility},molde-terrain-detail,norway-terrain}.test.mjs
npm run build -- --outDir tmp/m91/production
git diff --check
```

Short cockpit inspections used Chrome 159.0.8154.113 on Apple Metal 3 WebGPU, 1280 × 800 at DPR 1 with default daylight settings. Use `/?location=bjorli&aircraft=as33me&preview=cockpit&cockpitinspect=1&foundation=1` and repeat with `location=molde`. The first Vite loads briefly reported a dynamic import failure before reloading. The final M91 checks reached the cockpit without that error.

The M90 and M91 captures showed consistent ridge profiles, valley imagery, shorelines and fjord coverage. Molde displayed z17 through z12. The production Bjorli check progressed from z16, z15 and z12 to all seven levels z18 through z12. Diagnostics reported eight grid worker jobs, zero grid fallbacks and eight stitching jobs. These were visual spot checks with live imagery. Pixel equality, every location and flight mode, uninterrupted endurance and performance remain unverified.

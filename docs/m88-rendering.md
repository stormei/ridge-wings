# M88 camera transforms and temporal reconstruction

The reference is M87 at `292b9a6`. The simulator still owns camera controls, picking and the CPU scene. After the scene updates, [FlightView](../src/rendering/babylon/camera.js) imports the world transform and lens matrices once per main view. This keeps the source camera's scale handling, off-axis lens, zoom and layer mask. Babylon uses high precision CPU matrices for the flight engine. Water updates before rendering read the current world eye separately.

## Rendering

- The main view, motor mirror and lake reflection use Babylon frusta in the original symmetric depth interval. Terrain compaction tests only the four side planes and preserves separate index ranges for the main camera, water and cube captures.
- The mirrored view reflects world Y and flips camera X to preserve winding. The oblique plane keeps the 3 cm shoreline bias. Reverse depth conversion follows clipping. The reflection image and its projection stay paired when a capture is reused.
- The cockpit keeps an aircraft-relative origin. Probe positions, rigid depth geometry, billboard orientation and shadow selection use native math. Aircraft assets and flight dynamics are unchanged.
- [Reprojection](../src/rendering/babylon/reprojection.js) maps current clip coordinates into the previous frame. Landscape and cockpit have independent histories. Landscape uses the centered reverse-depth projection before raster jitter. Cockpit includes the aircraft anchor and the jittered source lens. The shader code, sampling phases, resolution settings and history thresholds are unchanged.

## Dependency boundary

Static inspection of local imports from camera, lake mirror, AS 33 Me pass and both temporal resolves found no path to the Three.js package. The number of files directly importing Three.js in `src/rendering/babylon` fell from 15 to 7. Geometry, materials, DFG data, scenery textures, shoreline, water and Moldefjord still use source scene types. The count excludes the wider application and does not measure bundle size.

## Verification

Node 22 syntax checks and Git whitespace checks were performed. An exploratory TypeScript scan with module resolution disabled reported unresolved types and dynamically assigned properties in the JavaScript sources and fixtures. It did not establish type safety.

Runtime checks remain paused. The new [reference cases](../tests/m88-camera.test.mjs) exercise two simultaneous histories on a moving, banked parent and compare off-axis visibility with the source camera. The commands below remain pending.

```sh
node --test tests/m88-camera.test.mjs tests/babylon-camera.test.mjs tests/babylon-scenery-resolve.test.mjs tests/babylon-temporal.test.mjs tests/m87-cloud-rendering.test.mjs tests/babylon-sky.test.mjs
node --test tests/babylon-as33-contact.test.mjs tests/babylon-as33-performance.test.mjs tests/babylon-pmrem.test.mjs tests/m80-rendering.test.mjs
node --test tests/m15-mirror.test.mjs tests/m15-qa.test.mjs tests/m75-rendering.test.mjs tests/m83-streaming.test.mjs tests/terrain-visibility.test.mjs tests/babylon-airfield-sample.test.mjs
npm run build
```

Visual parity remains unverified. Compare matched M87 and M88 WebGPU flights at Bjorli and Molde with the same viewport and quality settings. Check panel stability during head motion, terrain edges during banking, camera cuts, motor mirror alignment and shoreline clipping. No performance measurement was made.

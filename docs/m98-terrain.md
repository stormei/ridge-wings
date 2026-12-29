# M98 terrain materials and helpers

Flight now uses Babylon scenery-loader maps for the Voss samples, a mipmapped linear Bjorli land-cover field and bilinear rock field, and native 3D and array texture descriptors for the photography and terrain-lighting trials. The active cloud-shadow receiver remains in `src/rendering/babylon/cloud-shadow.js`. The trial's optional GLSL path receives the directional-light hook without importing shader chunks.

The geographic place labels use the native ground layer. The lower-centre pin stays attached to terrain and each label reads the current camera basis and view depth every submission. Candidate selection retains the 250 ms interval and 24-label limit. This still reads the application camera's world and projection matrices.

The standalone cinematic WebGL path in `src/showcase/showcase-terrain.js` still supplies its own textures, including uncompressed JPEGs, canvas imagery and mask uploads. Its renderer migration is separate. The shared imagery builders use Babylon vectors and accept the host's texture factories. The landing and approach footprints, loading order, and transparent fallback are unchanged.

## Verification

```sh
node --test tests/{terrain-lighting-trial,vegetation-lod,photographic-terrain,bjorli-approach-imagery,landing-terrain-imagery,m76-airfield,m98-terrain}.test.mjs
```

All 22 tests passed. The 65³ RGBA16F lookup matched every one of the 1,098,500 half-float words captured from M95. The comparison includes values near rounding boundaries. The M98 tests also exercise camera-relative label size and orientation, release of maps, Voss loading, shadow cascade state and direct import checks. These are headless checks. Browser verification and the production build are coordinated separately.

## Lift visualization

Lift Flow and Thermal Vision share one Babylon thin-instance draw. The flight samples and pointer probe keep CPU-readable start, end, tint, width and trail progress arrays. Each publication packs only the live prefix into the four WGSL input slots. The airflow colour calculation, weather sampling cadence, streak advection, terrain occlusion checks and the depth-tested shader remain shared. Lift rings and rising points publish the active index count so retired lift sources do not linger. The probe projects streak endpoints using Babylon matrices and renders its authored 11 m dashes with 8 m gaps as a line list.

```sh
node --test tests/{lift-flow,lift-guide,lift-flow-probe,thermal-vision,babylon-geometry,babylon-materials}.test.mjs
```

All 37 checks passed, including the Babylon NullEngine stream and shader checks, signed ridge and thermal currents, changes in visible source counts, perspective-correct picking and cleanup. This verifies rendering inputs and resource management. It does not measure GPU frame times.

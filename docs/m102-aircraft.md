# M102 aircraft rendering

## Cockpit detail and instruments

Arcus and ASK21 use the Babylon texture library for the vinyl, powder coat, carbon, interior and crew tiles. Packed channels use linear RGBA with the previous repeat or clamp settings and anisotropy. The cropped Arcus face and Discus 2b displays use unflipped sRGB canvases. A display redraw updates its existing texture at the original 4 Hz cadence. Each library owns its GPU resources and releases them when the source or library is disposed.

Babylon math now handles Arcus garment colours, pilot fit, grip and rim normals, ASK21 pointer interpolation and rotation, Discus 2b gauge axes and gear rotations, and the LS8 bezel profile points. Discus gauge transforms cancel scene offsets before conversion to local matrices. The Arcus wingtip camera borrows the host camera's vector type. Model files, tuning and dynamics are unchanged.

This is a partial migration. Direct Three.js imports in the Arcus, ASK21, Discus and LS8 folders fell from 40 files to 28. The imported scene graph, materials, some geometry, animation tracks, reflection and shader hooks still depend on Three.js. The legacy shader hooks do not establish Babylon visual parity.

## Verification

Run `node --test tests/{arcus-*,ask21-*,discus*,ls8-airspeed-finish,m102-aircraft}.test.mjs` in a shell supporting brace expansion. Node 22.23.5 passed 168 of 169 tests. The existing Discus 2c routing assertion expects a public selection that bootstrap.js and index.html do not offer. The launch list remains unchanged. All five generated tile arrays matched f4009e24 byte for byte, including all 1,114,112 packed bytes.

A separate local Vite smoke check used Chrome WebGPU with a 768 × 384 canvas. The 224 × 384 face crop, 256 × 256 carbon tile and 512 × 256 traffic display uploaded, the display reused its texture and all three resources released. The WebGPU validation scope returned no errors. This checks texture behavior only. The public launcher restricts aircraft choice to the AS 33 family, so no in-flight visual comparison of these secondary aircraft was made.

## Powered aircraft and aerotow

The live towline uses a Babylon unlit line strip, one reusable vertex buffer and the flight image processing configuration. Each draw updates bounds from all 21 physical rope nodes. Reset hides the mesh and teardown releases its geometry and material. Runway staging and landing-film hook interpolation use Babylon vectors. The landing-film velocity reset now uses the native rope vector API. The staged landing rig still owns a Three.js source line and light.

Eurofox surface detail uses a packed linear tile and Babylon vectors for weighted normal reconstruction. The PA-18 and P-51 share instrument interpolation, translation and axis rotation math. Their mask placeholders use PixelField. Both keep the existing propeller speed conversions. Tug loading, aircraft transform hierarchies, custom materials and shader hooks still use Three.js. The JSBSim integration and rope solver are unchanged.

Run `node --test tests/{aerotow,eurofox-*,pa18-*,m68-launch,p51-*,authored-transmission,m102-powered}.test.mjs`. All 42 checks passed across the two focused runs. The Chrome WebGPU fixture also rendered a straight 60 m cable against a black background. The browser screenshot showed the gold line and the validation scope returned no errors. A direct swap-chain readback did not capture it reliably. No timed flight, endurance run or aircraft appearance comparison was performed.

## Ballast and cockpit controls

The LS8 ballast grip and mount use native Babylon meshes and the shared cockpit ray. The five outlets follow the model pose and wing bend. Each active droplet occupies a thin instance, with velocity relative to the camera. The WGSL shader expands a quad from one to 48 pixels and preserves the original breakup, streak, lighting and mist calculations. Disabled aircraft allocate no particle pool. Eurofox uses the same cockpit ray and retains the material slot of the closest face for transparent panel handling.

Run `node --test tests/{water-ballast,ballast-settings,m99-picking,eurofox-aircraft}.test.mjs` and inspect `/tests/water-spray-preview.html` on Vite. The 1000 × 650 Chrome WebGPU fixture displayed all three seeded streams. A local integration fixture using an identity aircraft pose and zero wind opened a 100 + 5 litre load for 100 steps at 120 Hz, observed 1,310 live instances, closed the valve by pointer, reset to zero visible instances and verified mesh disposal. This does not cover an in-flight LS8 cockpit comparison.

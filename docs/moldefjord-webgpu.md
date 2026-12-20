# Moldefjord water in flight

Babylon uses the Moldefjord material for the existing unbounded sea plane at low coastal sites. The mesh follows the camera from the fjord into open water. Wave coordinates stay fixed to the world. Explicit lake levels and mapped polygons continue through the inland renderer. The landing showcase hides its environment plane and uses its own water.

The project default **My fjord water** selects Photo reference through the same preset resolution as WebGL. It uses the shared 16 m and 60 m spectra, two 128 × 128 inverse FFTs, phase blending, wind patches, optical absorption and scattering, and a distorted reflection of the sky and landscape. Selecting Summer fjord adds near-field geometric crests and a 64 × 64 short-wave spectrum for sun glitter. Babylon computes rows and columns in WGSL and stores slope moments in mipmapped half-float textures.

Molde terrain reads the existing coast overview and nine detail tiles packed into a single 6150 × 6150 single-channel texture. The extra two texture bindings fit the WebGPU terrain sampler budget. Coverage follows the existing coast dataset. No new hydrography or offshore swell model is included.

The two renderers share spectrum inputs and presets. Reflections, lighting and fog use Babylon's rendering pipeline. The WebGL shoreline imagery overlay and every editor control are not reproduced. Other marine modes use the reference shading path with their selected tuning.

## Verification

- Run `npm run test:foundation` and `node --experimental-strip-types --test tests/fjord-material.test.mjs tests/summer-water.test.mjs tests/m{15,16,17}-*.test.mjs`. The latter repeats some foundation checks. Both passed on Node 22.23.5. Vite production bundling passed in memory with public directory copying disabled.
- Run `npm run dev` and open `/?location=molde&aircraft=as33me&preview=cockpit&cockpitinspect=1&clean=1`. Inspect the game canvas dataset for waterRenderer and waterWaves. With the shared preset loaded expect reference and two 128² transforms. Append `&water=summer` to check the third transform.
- Short local Chrome WebGPU checks on Apple M5 at 1280 × 800 exercised both modes at Molde, including temporary inspection cameras at 9 and 180 m above the airport datum looking south. A separate west-facing camera 105 km west and 19 km north of the origin checked the sea surface while the briefing was still visible. These were static inspections only. They establish neither continuous flight coverage nor performance or pixel equivalence to WebGL.

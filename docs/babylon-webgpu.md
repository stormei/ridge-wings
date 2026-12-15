# Bjorli and the AS 33 Me on Babylon.js

The first flight covered by this port is [Bjorli, AS 33 Me](http://127.0.0.1:4173/?location=bjorli&aircraft=as33me). A new flight planner profile starts with that pair. Saved selections and explicit URLs take precedence. Choose **Free Flight**, then press **C** for the cockpit, **G** for the landing gear and **E** for the electric drive. The first load can take time to decode the aircraft, compile pipelines and stream the local map.

Run via localhost or HTTPS with an available WebGPU adapter. The flight page displays an error and retry options if WebGPU cannot start. The only 3D backend is Babylon's WebGPUEngine. Instrument canvases and map preparation still use 2D canvas contexts.

## What runs each frame

- The existing JSBSim integration advances at 120 Hz. The AS 33 Me uses its original GLB, visibility atlas, control bindings, avionics and electric drive. Three.js still parses the assets and supplies CPU transforms, skinning, control picking and scene data for the existing streamers.
- [The renderer](../src/rendering/babylon/renderer.js) synchronizes that data into a right-handed Babylon scene. The camera uses metres east, up and south relative to the selected airfield. Reversed depth preserves cockpit detail against the distant mountains. Babylon owns the geometry buffers, PBR materials, textures, local aircraft shadows and rear-facing motor mirror.
- Bjorli uses the existing DTM1 airfield patch and DTM10 heights. Aerial imagery and distant terrain use the existing network services and caches. Availability affects detail and load time. Forest and terrain visibility still come from the original scenery modules.
- [The sky](../src/rendering/babylon/sky.js) uses the Takram atmosphere, light probe and volumetric cloud models described below.
- [The materials](../src/rendering/babylon/materials.js) upload live instrument textures on revision changes. Rigid parts with compatible transforms can share a draw. Parts with moving vertices, including flexing wings, retain independent buffers.

## Takram lighting and clouds

[The asset loader](../src/rendering/babylon/takram.js) reads the installed atmosphere lookup tables and [reference fields](../src/rendering/babylon/fields/). The fields are raw outputs from Takram’s procedural LocalWeather, Turbulence, CloudShape and CloudShapeDetail generators. The 512² and 128² maps retain RGBA8 channels. The 128³ and 32³ volumes store R8. This preserves the reference distribution and erosion patterns without running a generator in the simulator. Vite fingerprints the files for production. See the [notices](../public/assets/takram-notices.txt).

The [sky shader](../src/rendering/babylon/atmosphere-wgsl.js) looks up combined Rayleigh and Mie scattering. Takram’s SkyLightProbe and getSunLightColor sample diffuse sky irradiance and solar transmittance at the aircraft. Airfield elevation converts local coordinates to mean sea level. The Babylon sun and hemispheric fill use these samples with a white balance and ground bounce calibrated for the scenery.

The [cloud shader](../src/rendering/babylon/clouds-wgsl.js) marches through Takram’s red and green cumulus layers and independently controlled middle and high decks. At Bjorli the cinematic camera ray starts at a 35 m minimum step, grows by 1.004 and is bounded by 320 m, 300 samples and 45 km. Two secondary sun samples and four scattering octaves follow the Bjorli budget. The gameplay profile uses phase anisotropies of 0.7 and −0.2 with equal weights, 0.95 sky fill and a powder term of 0.8 with exponent 150 on direct light. Flight weather integrates the same delta as the render loop, capped at 50 ms. The march carries residual transmittance directly through dense cloud bases. Solar transmittance and sky irradiance are evaluated in the cloud. The direct term has an RGB calibration of (0.795, 0.847, 0.935) for the precomputed atmosphere tables. The march estimates the weather footprint from screen derivatives at entry, scales it for interleaving and takes longer steps through empty weather. Detail erosion and the sun-ray budget use that same footprint. The weather map stays at mip zero for consistency with shadows. The 128-pixel turbulence field uses mipmaps, with a footprint estimated from neighbouring rays before the divergent march. The shadow cascades use the footprint of their own projected texels. The transmittance-weighted front depth and light-shaft length determine how much Rayleigh and Mie scattering reaches the camera. Reflections use a separate 160-step ceiling. In **Soaring weather**, the thermal simulation biases local coverage by up to 10%. **Weather profile** disables that bias. The same low cloud field controls terrain shadows. Clouds follow wind and do not change JSBSim or the lift model.

[Cloud reconstruction](../src/rendering/babylon/cloud-temporal.js) uses Takram’s 16-phase Bayer pattern. Flight samples one ray per 4×4 block at the selected output scale. Bjorli limits the output scale to 0.5 outside showcase mode. At 1056 × 660 the cinematic march covers 132 × 83 samples and reconstructs 528 × 330 pixels. Only the march rounds up to complete Bayer blocks. The history buffer and its lookup coordinates use the actual output dimensions. The resolve selects the closest velocity in a 3×3 neighbourhood and clips reprojected colour and shaft length to local variance. Distance is premultiplied by cloud opacity for the reverse-depth composite. Non-interleaved views use ordinary TAA. Camera jumps, large wind discontinuities, viewport and weather changes restart the history.

[Cloud shadows](../src/rendering/babylon/cloud-shadow.js) use the two Bjorli cascades with a 30 km far limit and practical split factor of 0.65. A 512×256 atlas holds two 256×256 maps. Both the view and shadow rays intersect spherical cloud shells. The sampling planes are anchored at the Earth’s centre. Structured sampling stores front distance, extinction, optical depth and tail. The shadow history uses nine neighbours and a 0.01 current-frame weight. Each filter clamps samples within its own cascade. Terrain and trees use four transmission taps per cascade, blending in the near map across its outer 6%. The resulting shade applies to direct sunlight in the main view. The volume reads the same atlas beyond the secondary march.

The [flight output pass](../src/rendering/babylon/flight-output.js) keeps the scene in half-float linear HDR through cloud compositing, reflections, cockpit history and refraction. Exposure, the Three.js AgX curve and the sRGB transfer function run once at presentation. The [Bjorli ground shader](../src/rendering/babylon/bjorli-ground.js) uses the original woodland and meadow masks, Poly Haven scans, elevation normals, crown relief and biome tints. Tile shader keys distinguish the elevation, shoreline and ground texture layouts. Distance grading and exponential fog operate on linear terrain colour. The lake mask leaves an 8 m bank along the mapped boundaries and islands. The forest shader samples local imagery at each stem and blends small crowns towards the surrounding woodland colour. Nearby trees use the original branch map, species-dependent bark, clump shading and seeded shoulder deformation. The LOD transition follows each projected stem midpoint. The ground uses sRGB imagery, the source biome roughness curves and cached ground scans. For the Me, the terrain, trees and clouds render into a single-sample HDR texture. The aircraft pass reads this texture at the pixel centre. Tree coverage uses separate view and projection transforms and stem-relative dithering, with camera depth for fog. Draped road shoulders fade across 16% of each side of the strip. The distance fade uses camera depth from 1.8 to 4.5 km.

## AS 33 Me

The [aircraft shaders](../src/rendering/babylon/as33-shaders.js) use Babylon PBR and WGSL. The aircraft builder passes through the measured lens bounds, control centres, live needle rotations and wing transforms. The shaders handle carbon twill, matte grain, leather, turned metal, fluted knobs, dial print, the seven optical covers, vent mouldings and formed acrylic. The [display and cabin shaders](../src/rendering/babylon/flight-shaders.js) consume the live canvas textures and baked daylight data. The motor mirror has its own camera. The [aircraft lighting bridge](../src/rendering/babylon/as33-lighting.js) uses the original panel skylight and canopy bounce, with a local skylight shadow map. The sky fill and ground bounce are separate directional sources for both opaque and optical aircraft surfaces. The hemisphere carries ambient light. The Me sun shadow uses the original aircraft-relative orthographic bounds, bias and strength even when the pilot looks sideways. glTF colour maps and live display canvases use sRGB hardware decoding before mip filtering. The optical covers apply the coating to the sky reflection and replace occluded rays with the depth-corrected cockpit reflection. Solid polished trim keeps its authored depth and roughness. The display shaders have their own contrast uniform so the global colour settings cannot replace the per-instrument values.

A 256-pixel outdoor cubemap captures the atmosphere, volumetric clouds and terrain every second in the cockpit and every 1.5 seconds outside. Its history blends up to 55% of the previous capture, rejecting large changes in luminance. The mirror and optical covers share this capture with opaque finishes. The [terrain compactor](../src/scenery/terrain/terrain-visibility.js) uses its secondary index range for the cube, preserving the flight camera’s culling. The material shaders sample the reference RG16F GGX table and account for multiple scattering, carbon anisotropy and clearcoat. The [WebGPU reflection filter](../src/rendering/babylon/as33-pmrem.js) projects six padded faces and filters ten successive roughness levels using 256 weighted GGX samples per texel. The split-sum lighting shader interpolates these levels in a 768 × 1024 half-float atlas. Instrument covers use the cockpit sample offset before the resolve. The optical material uses the normal derivatives and the reflected ray footprint, while the interior lookup retains the original lens roughness. Leather sheen comes from indirect irradiance. The renderer scales the outdoor specular term by 0.86 on the two full-strength gauge covers and uses a calibrated indirect RGB gain of (1.64, 1.37, 1.16) on the recessed panel. These are fitted values for this lighting setup. The Blender master, GLB and flight dynamics are unchanged by this calibration.

The [cockpit pass](../src/rendering/babylon/as33-pass.js) alternates two 512-pixel cubemaps with depth in alpha. The [panel resolve](../src/rendering/babylon/as33-temporal.js) uses four rotating offsets, 4× MSAA colour, aircraft-relative reprojection and depth rejection inside 2.05 m. Append `&metaa=0` to disable cockpit history. The canopy uses four bilinear fetches for cubic reconstruction of the resolved image along a refracted ray through 3 mm of acrylic. UI picking retains the original projection.

### Cockpit lighting and shadow timing

The moving-flight trace showed the cockpit colour target reading the previous sun and skylight maps. It also showed glass taking only the sun and terrain hemisphere. Both aircraft shadow targets now run before the cockpit probes and colour pass, with a single scheduled update per active map. The panel map stops contributing outside the cockpit. The gauge covers, canopy and vent share the aircraft's six light slots with the opaque panel. Only the instrument covers receive shadows among these transparent surfaces. They stay out of the opaque depth and interior capture lists.

The sun and panel each cull against their own orthographic camera, including small hands and switches. Rigid solids use the original PCF shadow face selection, including double-sided panel parts. Cutouts and flexing wings retain their own depth shaders. The WGSL offsets the receiver along its geometric normal, accounts for the half-range depth bias and rotates five bilinear comparison samples per pixel. The sun radius follows the view and the panel radius follows the weather. The direct clearcoat and optical highlights use the aircraft sun intensity. The optical pass uses the source material's index of refraction for direct highlights.

The interior capture list now separates reflective and excluded siblings before batching. Radial reprojection uses the latest capture's depth. The canopy evaluates three ray steps and blends five radiance and coverage samples across the two probe poses. The instrument covers retain their ellipsoid model and mip filter. These changes affect the rendering translation only. They leave the Blender master, GLB and flight dynamics unchanged.

## Scope and limits

This flight path targets Bjorli and the AS 33 Me. Other aircraft, the water renderer and standalone inspection pages have not had equivalent coverage. Weather UVs use the positive Y cube-sphere face. Cloud layers are spherical shells on a 6,360 km Earth. The ray intersections use factored radius differences to retain precision near the ground. The measured captures differ at pixel level. Babylon PBR, shadow filtering and the filtered outdoor cube can differ from the reference material and environment filters. The reflected cloud rays have a smaller step budget and independent face directions. The cabin contact lighting, vegetation edges, distant haze and cloud undersides show differences in matched views. Camera motion, streamed imagery and the temporal sample phase can also change individual pixels. The source GLSL remains available for reference and legacy tools.

## Verification

Use Node 22.12 or later on the Node 22 line. From a clean checkout run `npm ci`, then `npm run dev` for interactive flight. The browser check requires installed Google Chrome with WebGPU, map access and a production build.

```sh
npm run test:babylon
node --test tests/*cloud*.test.mjs tests/*atmosphere*.test.mjs
node --test tests/as33-flight.test.mjs tests/as33me-flight.test.mjs tests/as33me-v1*.test.mjs tests/bjorli*.test.mjs tests/terrain*.test.mjs tests/soaring-weather.test.mjs tests/wing-flex.test.mjs
npm run typecheck:water
npm run test:water
npm run build
npm run test:flight-webgpu
```

The browser check serves the build, exercises the missing-WebGPU screen, starts free flight and checks the loaded terrain, cloud history, cascade configuration, cockpit history, reflection captures, aircraft state, view switch, gear, motor travel and resize. It records canvas contexts, fails on a WebGL request during flight, and saves the exterior, upward sky, cockpit and control views under `tmp/babylon/`. The Babylon unit tests use a headless test engine and run without a GPU.

## Matched captures

Start the unmodified WebGL project's Vite server on 4186 and this project's on 4185. The second argument selects the capture port. Run the following from this repository.

```sh
node scripts/babylon-parity.mjs gl 4186
node scripts/babylon-parity.mjs repeat 4186
node scripts/babylon-parity.mjs gpu 4185
```

Open [the comparison viewer](http://127.0.0.1:4185/scripts/babylon-parity.html). It reads captures under the ignored `tmp/parity/` directory. The five 1056 × 660 views use inspection mode, a device scale factor of one, cinematic clouds, high tree detail and the lift guide disabled. The viewer reports the mean absolute channel difference over every RGB pixel, including the UI. Zero indicates a byte match. The viewer also reports how many pixels match exactly in all three channels. Use [the repeat comparison](http://127.0.0.1:4185/scripts/babylon-parity.html?candidate=repeat) to measure how much the reference changes across runs. The detail selector zooms into the original capture and recalculates both metrics over that rectangle. The difference overlay magnifies errors by four. These captures are a visual regression aid and do not measure performance.

The capture script holds the game clock during asset loading and advances it by 120 steps at 60 Hz for each view, followed by 16 frames at the same timestamp. This prevents a long loading screen from moving the cloud field by hundreds of metres. The script selects High for trees so adaptive quality cannot change the scene in response to GPU load. Flight still defaults to Adaptive. Asset streaming, reflection refresh and temporal jitter can still vary. Append `--live` after the port for normal timing.

Only when refreshing the source data, run `node scripts/bake-takram-fields.mjs` with the reference Vite server on 4186 and `node scripts/bake-aircraft-dfg.mjs` with the pinned Three.js dependency installed. The first script uses WebGL on the reference server for offline extraction. Neither script is part of flight startup.

### Initial calibration record

On 2026-12-15 in Chrome, the mean absolute RGB error across the five views fell from 2.3533 to 1.9071 on a 0–255 scale, a 19.0% reduction. The previous renderer was recaptured using the same clock and scene as the current renderer. Earlier live-clock measurements, including the initial 17.65 and the 2026-12-14 result of 2.37, used different weather timing.

| Inspection view | Previous WebGPU | Current WebGPU | WebGL repeat |
| --- | ---: | ---: | ---: |
| Cockpit | 2.704 | 2.272 | 0.503 |
| Panel | 3.041 | 2.022 | 0.610 |
| Sky | 1.041 | 1.032 | 0.143 |
| Sill | 2.586 | 2.058 | 0.001 |
| Exterior | 2.395 | 2.151 | 0.222 |

Across 3,484,800 pixels, 19.50% matched the reference exactly in all three channels, up from 15.89%. Repeating WebGL against itself gave 81.49% identical pixels and 0.2957 mean error. Changes of one level in one channel count as mismatches. These measurements cover one lighting setup at Bjorli. They do not establish pixel parity.

The following regions use pixel coordinates from the top left of each 1056 × 660 capture.

| Region | View | x, y | Width × height | Previous error | Current error |
| --- | --- | --- | --- | ---: | ---: |
| Cloud underside | Cockpit | 455, 220 | 106 × 29 | 4.34 | 4.20 |
| Vent and canopy | Cockpit | 0, 270 | 117 × 129 | 4.97 | 4.14 |
| Footwell | Cockpit | 358, 497 | 98 × 105 | 4.44 | 1.02 |
| Speed dial | Panel | 228, 38 | 146 × 133 | 4.73 | 4.02 |
| Variometer | Panel | 246, 200 | 126 × 124 | 3.57 | 2.70 |
| Carbon surround | Panel | 656, 133 | 149 × 66 | 3.30 | 2.97 |
| Red knob | Panel | 842, 218 | 110 × 84 | 4.20 | 2.40 |
| Nearby trees | Sill | 414, 1 | 452 × 120 | 1.81 | 1.68 |
| Central cloud | Exterior | 380, 76 | 317 × 85 | 3.61 | 3.63 |
| Forest | Exterior | 500, 455 | 382 × 180 | 1.09 | 0.99 |

At high-contrast edges in the forest crop, error changed from 0.96 to 0.85. For the nearby trees it changed from 2.02 to 1.88. The mask selects interior pixels where opposite horizontal or vertical neighbours differ by at least 12 in reference luma (0.2126 R + 0.7152 G + 0.0722 B on the captured bytes). It includes terrain edges within the crop.

The calibration passed 214 focused Node tests, 39 water tests, the water type check and the Vite production build. Vite reports large production chunks. The browser check verifies WebGPU-only operation, reflection filtering, cloud history, cascades, view changes and flight controls. A cruise view can contain only distant tree sprites. The test also looks down with Ultra tree detail to exercise close branches before restoring Adaptive.


### Interior lighting follow-up

A Chrome trace in moving Bjorli free flight showed the sun and panel maps updating after cockpit colour. After the scheduling fix, each sampled frame ran both once before colour. The trace also checked light assignments and exercised the time control at 09:00, 14:00 and 18:00. The final production check used the default daylight setting. The build completed with a large-chunk warning, the focused Node commands above passed 218 tests, and `npm run test:flight-webgpu` passed with only WebGPU and 2D contexts. The browser check looks for both receiver offsets, the comparison filter, optical sun gain and current probe depth in submitted WGSL.

The five single captures averaged 1.8784 absolute RGB levels against the existing WebGL reference, down from 1.9071. The panel alone went from 2.0224 to 2.2116. To separate lighting changes from subpixel jitter, a second comparison stepped through all four cockpit offsets at fixed simulation time for each renderer revision. It compared each of the four WebGPU images with the same WebGL frame and averaged the four errors. The range for the updated panel was 1.984 to 2.316. Four offsets against the second WebGL capture gave the same direction of change for each region below.

| View or crop | Before | After |
| --- | ---: | ---: |
| Cockpit | 2.388 | 2.281 |
| Panel | 2.199 | 2.160 |
| ACD57 cover and bezel (677, 58, 126 × 139) | 4.520 | 3.207 |
| Variometer | 3.165 | 2.807 |
| Carbon surround | 3.177 | 3.075 |
| Speed dial | 4.419 | 4.529 |
| Red knob | 2.824 | 2.956 |
| Sill | 1.972 | 1.893 |

For another four-frame check, run `node scripts/babylon-parity.mjs cycle 4185 --cycle`. The capture loop holds each frame during the screenshot and steps the renderer without moving the flight clock. It writes `cycle0` through `cycle3` under the ignored capture directory. Open [the first panel sample](http://127.0.0.1:4185/scripts/babylon-parity.html?candidate=cycle0&view=panel) and change the suffix to inspect the other offsets. A cycle includes time for the station change before the cockpit views, so compare like runs. Streamed terrain, the probe refresh cadence and temporal phase still affect the results. The speed dial and red knob need further matching.

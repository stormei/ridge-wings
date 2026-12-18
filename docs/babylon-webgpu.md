# Bjorli and the AS 33 Me on Babylon.js

The first flight covered by this port is [Bjorli, AS 33 Me](http://127.0.0.1:4173/?location=bjorli&aircraft=as33me). A new flight planner profile starts with that pair. Saved selections and explicit URLs take precedence. Choose **Free Flight**, then press **C** for the cockpit, **G** for the landing gear and **E** for the electric drive. The first load can take time to decode the aircraft, compile pipelines and stream the local map.

Run via localhost or HTTPS with an available WebGPU adapter. The flight page displays an error and retry options if WebGPU cannot start. The only 3D backend is Babylon's WebGPUEngine. Instrument canvases and map preparation still use 2D canvas contexts.

## What runs each frame

- The existing JSBSim integration advances at 120 Hz. The AS 33 Me uses its original GLB, visibility atlas, control bindings, avionics and electric drive. Three.js still parses the assets and supplies CPU transforms, skinning, control picking and scene data for the existing streamers.
- [The renderer](../src/rendering/babylon/renderer.js) synchronizes that data into a right-handed Babylon scene. The camera uses metres east, up and south relative to the selected airfield. Reversed depth preserves cockpit detail against the distant mountains. Babylon owns the geometry buffers, PBR materials, textures, local aircraft shadows and rear-facing motor mirror.
- [Bjorli terrain streaming](bjorli-terrain-streaming.md) uses the existing DTM1 airfield patch and DTM10 heights. Three imagery layers cover departure and four more load in the background. Airborne starts prioritize the wider valley. [Incremental image preparation](terrain-cover-updates.md) reuses unchanged terrain, and [local ground checks](babylon-scenery-shadows.md#local-terrain-changes-at-bjorli) limit airfield and forest updates.
- [Frame scheduling and profiling](babylon-frame-pacing.md) separate nearby ground updates from optional reflection and scenery work. A recorded cockpit path can be replayed in the inspector to compare CPU timings.
- [Cockpit skylight rendering](babylon-frame-pacing.md#cockpit-skylight-optimization) uses tighter bounds in the cockpit shadow volume and one wing deformation shader for both aircraft shadow maps. Use `&skylightdepth=0` to compare the original path.
- [The sky](../src/rendering/babylon/sky.js) uses the Takram atmosphere, light probe and volumetric cloud models described below.
- [The materials](../src/rendering/babylon/materials.js) upload live instrument textures on revision changes. Rigid parts with compatible transforms can share a draw. Parts with moving vertices, including flexing wings, retain independent buffers.

## Takram lighting and clouds

The opt-in [atmosphere profiles](babylon-atmosphere-profiles.md) build on this model. The settings below describe the standard profile.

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

### AS 33 Me cockpit daylight and contact shadows

The [receiver-plane filter](../src/rendering/babylon/as33-shadow-filter.js) estimates the depth slope of each surface in the sun and skylight maps. Each of the five rotated taps compares four neighbouring texels at their own expected depths before interpolating visibility. The correction is bounded at grazing angles and fades at the map border. This prevents an unobstructed sloping carbon panel from shadowing itself while retaining small caster offsets.

The [panel lighting profile](../aircraft/as33-me/panel-lighting.js) shifts the directional canopy light into diffuse fill as the weather obscures the sun. Between clear and full low overcast the skylight shadow strength falls from 86% to 10% and the filter radius grows from 2.85 to 7.2 texels. The direct sun uses the [landscape cloud atlas](../src/rendering/babylon/as33-cloud.js) at the aircraft origin, shared across the cabin and its reflections. The lookup replaces the regional low and middle cloud estimate in proportion to cascade coverage and retains high-cloud attenuation. Outside the atlas, above the cloud tops or with the atlas disabled, the weather estimate remains in use. The cockpit no longer adds a 21% sun gain. One AgX exposure covers the panel and exterior. Eye compensation uses gaze, vertical field of view, sun alignment and exterior light intensity, with a range of −0.15 to +0.22 EV. This is a relative exposure model.

The [visibility loader](../aircraft/as33-me/master-visibility.js) keeps both original baked channels and derives a third transfer weight from rest-pose position and normal for the footwell and sill returns. It contributes only diffuse return and shares the baked bounce limit. The [contact pass](../src/rendering/babylon/as33-contact.js) marks the pilot and moving controls using signed eye depth. Six pairs of depth samples detect nearby surfaces before the canopy composite. A pair of static surfaces is excluded, and the contact contribution fades out at 45 mm. This estimate depends on visible surfaces and cannot account for hidden or offscreen contacts. The existing AO, GLB and aircraft controls are unchanged.

Run `npm test`, `npm run build` and `npm run test:flight-webgpu`. The last command runs a moving Chrome flight at Bjorli and checks that the new WGSL reached the GPU. In Vite, [the WebGPU plane test](../tests/as33me-shadow-filter.html) exercises both filter radii at the Bjorli panel slope, retaining a fixed 9% light floor for the blocker check. On the test adapter, the original flat patch averaged 60.89% visibility, the corrected patch reached 100% at both radii and a blocker 2.8 mm closer to the light returned 9.02% after 8-bit conversion. These are isolated shadow factors.

For a stationary inspection use `/?location=bjorli&aircraft=as33me&preview=cockpit&cockpitinspect=1`. Append `&meacceptance=midday`, `&meacceptance=overcast` or `&meacceptance=lowSun` for the June 19 render fixtures. These leave saved weather and flight physics alone. The browser checks included the pilot view, hands, airspeed dial, switches, both consoles and pedals with the pilot shown and hidden. In paused inspection the navigation display may remain without a position fix until flight advances. Use the normal flight URL for live navigation.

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

The Chrome check waits up to three minutes for the simulator to finish loading departure imagery before clicking Free Flight. It inspects compiled WGSL for the lens depth lookup `currentCapture(hint,0.).a`. The cube sampler uses the direction of the hint vector. Its length remains available for the distance comparison.

### Full regression suite

Run `npm test` with Node 22.12 or later on the Node 22 line. The suite uses Node's TypeScript support for water modules. The Arcus and Discus checks create their own `reports/` directory. The tests cover the Arcus switch inset and LOD0 triangle count, the AS 33 Me [cockpit-fit overlay](as33me-airframe.md#canopy-surround-revision), and cleanup of the Discus pointer and wheel listeners. The PA-18 checks cover its exported meshes and the return to flight setup from legacy links.

The exterior acrylic and water checks instantiate Babylon materials with the headless engine. The water test also raycasts the mapped shore and island. The Molde showcase test checks the shared weather and cloud wiring in the browser modules. These checks do not measure GPU performance.

The Molde material register test builds the register in memory from the bundled OSM data and current model geometry. The September 2026 roof review follows the original 50 footprint IDs. Re-ranking the current city would exclude 16 buildings that subsequently received authored models. Run `node scripts/build-molde-material-register.mjs` to write JSON and Markdown. Local Street View notes are optional and leave the corresponding observations empty when absent.

### Regional imagery audits

The Node suite checks the archived IGN catalogues, WMS capabilities, regional tile routes, and both cache handlers using isolated temporary directories. To verify the live sources and the downloaded imagery, run the following from the repository root with Python, Pillow, NumPy, pyproj, Shapely and curl available. The two download scripts populate the ignored regional caches. The full audit checks the IGN archive headers, every overview tile, 25 French and six German native detail samples, and missing pixels inside the German coverage circle.

```sh
mkdir -p reports
.venv-terrain/bin/python scripts/audit-aubenasson-imagery.py
.venv-terrain/bin/python scripts/cache-aubenasson-imagery.py
.venv-terrain/bin/python scripts/wasserkuppe-imagery.py audit
.venv-terrain/bin/python scripts/check-wasserkuppe-coverage.py
npm run audit:imagery
```

The first command after directory creation also refreshes the Aubenasson flight boundary in `source-data/`. The audit covers a coarse overview of each 120 km region and selected detail locations. It does not establish continuous coverage at native resolution.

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

### AS 33 Me cockpit performance

The cockpit renders to transparent linear HDR at four samples per pixel. Fully covered pixels mask landscape shading using reverse depth. The temporal filter composites the remaining scenery under each premultiplied colour sample, including the neighbours used for clamping. The exterior camera keeps its single-sample background. Glass transmission still reads the resolved image.

Each of the two shadow maps and the eye-depth pass independently packs rigid indexed parts with identical transforms. Only positions and indices are duplicated. The lists retain per-pass culling, shadow winding and a fallback for moved or edited geometry. Pilot deformation, wing flex, cutouts and custom depth shaders stay on their original paths. Probe face selection uses conservative bounding spheres with seam overlap. Probe size, filtering and update intervals are unchanged.

An early WebGPU submission before cockpit colour lets the GPU start work on lighting and clouds while the CPU prepares aircraft draws. The opaque sort prioritizes the fitted pilot over the obscured seat. No resolution, MSAA, weather or animation settings were changed.

To verify, run `node --test tests/as33me-pilot.test.mjs tests/babylon-*.test.mjs` and `npm run build`. Use `/?location=bjorli&aircraft=as33me&perf=1&cockpitinspect=1` for the fixed camera comparison. Select free flight, enter the cockpit and check Hands and Pilot with the pilot visible. Remove `cockpitinspect` to exercise moving flight. Timings below are from 240 animation-frame intervals per view in Chrome at 1100 × 680, device scale 1. These are short local measurements. Terrain streaming, six-face captures, hardware and display resolution all affect frame pacing.

| Bjorli, pilot visible | Hands FPS | Pilot FPS |
| --- | ---: | ---: |
| Fixed, original with GPU timing | 39.2 | 38.6 |
| Fixed, revised without GPU timing | 50.2 | 55.2 |
| Moving, revised with live instruments | 49.5 | 51.6 |

Both fixed runs used 550 × 340 clouds. Pass timestamps add overhead, so treat the gain as approximate. An independent original run with CPU profiling was near 40 FPS. With timestamps enabled, the landscape pass fell from 5.87 to 3.76 ms after coverage masking and batching. The existing adaptive cloud controller selected 374 × 231 in motion. The moving run had a 33.4 ms 95th-percentile frame time in both views. Sustained 58 FPS and Retina performance remain unverified.

### Native AS 33 Me dashboard and reflection scheduling

The cockpit uses the display pixel ratio up to 2×, independent of the existing adaptive scenery and cloud budgets. Fixed-size inspection and chase cameras retain their configured dimensions. On the game canvas, `data-me-resolution` reports cockpit / landscape pixels. The coverage mask checks the entire bilinear footprint before skipping a scenery pixel. The aircraft and HDR glass targets retain four samples. Only the final full-screen tone-map presentation skips redundant multisampling.

The outdoor capture supplies level zero to the mirror and GGX projection. Its unused automatic mips are disabled. Cold start builds the full atlas immediately. Subsequent captures project the cube, run the largest convolution, then complete and publish the remaining levels on successive frames. This adds two frames of latency to filtered outdoor lighting while keeping the capture cadence and sample count. Interior ray traversal shares its centre tap with the depth test. Terrain noise with zero blend weight is skipped.

For verification, use Chrome at 1100 × 680 CSS pixels with device scale factor 2, Bjorli free flight, visible pilot, performance overlay and no inspection pause. After warm-up, 480 animation-frame intervals per view gave 44.4 FPS in Hands and 45.7 FPS in Pilot. The 95th-percentile frame times were 33.4 and 33.4 ms. The cockpit stayed at 2200 × 1360. The target of 58 sustained FPS was not met. Use the checks above plus `node --test tests/{bjorli-ground-material,bjorli-cloud-budget,gameplay-cloud-budget,terrain-grade,terrain-visibility,render-scale,aircraft-cloud-probe,native-cloud-atmosphere}.test.mjs`.

### Cockpit precision in moving flight

The AS 33 Me composes its per-mesh world and view matrices on the CPU in double precision. The vertex shader projects the resulting eye-space position before applying cockpit jitter. This keeps closely spaced parts separate far from the scenery origin. The pilot and wing use the deformed vertex. Shadow passes retain their light projection. The acrylic path uses interpolated local geometry transformed into eye space. LCD polarizers use the display surface normal because world-space pixel derivatives can collapse to zero.

Run `node --test tests/babylon-as33-precision.test.mjs` for the 40 km translation case with a shared material and a 0.25 mm gap. For the browser check, start Bjorli free flight at device scale 2, keep the pilot visible and alternate Hands and LX9070 over at least a minute. Inspect successive captures of the map for moving dark flecks and check the screen edges, knobs and panel against the canopy. The numerical test covers layer projection. It does not simulate an entire cross-country flight or test shadow-map precision.

### AS 33 Me close-range lighting precision

In cockpit mode Babylon subtracts the aircraft origin before uploading mesh positions, the sun, skylight, bounce light, eye camera, mirror camera and interior reflection probes. Both caster and receiver transforms stay close to zero, so the panel shadow's 0.10 mm normal offset survives conversion to 32-bit floats. This also stabilizes normal-map derivatives and specular lighting. The CPU flight model, culling frusta and outdoor reflection probe retain world coordinates. A separate landscape camera keeps the same viewing direction and projection. Chase view restores the absolute frame.

Run `node --test tests/babylon-*.test.mjs tests/as33me-pilot.test.mjs` and `npm run build`. Camera and lighting tests exercise translated and rotated views, local illumination and world-space caster selection. For the visual check, compare successive frames in the Hands view in Bjorli free flight and with the flight clock held still. Watch the side rails, instrument surrounds and pilot. Check the mirror and landscape after switching out of the cockpit and back. Normal motion through changing illumination and subpixel antialiasing still cause small pixel differences.

The four-phase temporal resolve estimates the centre colour using the existing horizontal and vertical taps. It keeps more history on stationary high-contrast edges. Depth rejection, neighbourhood clamping, motion and colour changes limit history on moving controls. The pilot, native cockpit resolution, shadow filters and reflection update cadence remain enabled.

### Cloud camera in the AS 33 Me cockpit

The cockpit uses aircraft-relative coordinates. Cloud motion vectors and the previous view-projection matrix use world coordinates. In cockpit view the cloud march, cloud shadow cascades, both pairs of history targets and the outdoor reflection capture now use the landscape camera. Chase view returns those targets to the scene camera. Both alternating buffers need the same camera when Babylon binds shader uniforms. The cloud sampling pattern, adaptive resolution and cockpit lighting settings are unchanged.

Run `node --test tests/babylon-*.test.mjs tests/as33me-pilot.test.mjs tests/{gameplay-cloud-*,native-cloud-atmosphere,cloud-*,bjorli-cloud-budget,aircraft-cloud-probe}.test.mjs` and `npm run build`. In Chrome WebGPU at device scale 2, start Bjorli free flight with the pilot visible. Pause motion, inspect 32 successive frames over the clouds, switch to chase and back, then resume flight. Look for a repeating bright grid across the 16 sampling phases. In the paused same-view comparison at 524 × 324 cloud resolution, mean absolute frame-to-frame luminance change in the sampled sky region fell from 2.36 to 0.035 on an 8-bit scale. This measurement isolates a stationary view. Weather, motion and adaptive resolution can change the values in flight.

### AS 33 Me in-flight performance after the cloud camera fix

The eye-depth pass stores its single distance channel at the original half-float precision. The canopy shader reuses the selected reflection sample and compiles a separate path for the formed acrylic. Camera and mirror culling also test a rigid part's oriented bounds with 20 mm of extra clearance. Flexible wings and animated geometry retain their existing bounds.

Depth and shadow lists admit new groups after switching views. The opaque pass combines rigid parts sharing a transform, material, vertex layout and lighting flags. Batches copy the decoded attributes including baked illumination. Moving or changed members fall back to separate draws. Picking, mirror and reflection captures still use the individual parts. The pilot, native dashboard, MSAA, shadow filtering, probe updates and adaptive scenery and weather settings are unchanged.

Run `node --test tests/babylon-*.test.mjs tests/as33me-pilot.test.mjs tests/{gameplay-cloud-*,native-cloud-atmosphere,cloud-*,bjorli-cloud-budget,aircraft-cloud-probe,bjorli-ground-material,terrain-grade,terrain-visibility,render-scale}.test.mjs` and `npm run build`. For a browser comparison use Chrome WebGPU at 1100 × 680 CSS pixels, device scale 2, Bjorli free flight with the pilot visible, performance overlay and no inspection pause. Sample requestAnimationFrame intervals after warm-up, with GPU timing disabled. Check `data-me-resolution` for the native 2200 × 1360 cockpit. Both runs used 480 intervals per view. The comparison loaded the previous four renderer modules in an isolated browser session. The adaptive controller can select different landscape and cloud resolutions as load changes.

| View | Original FPS | Revised FPS | Revised p95 interval |
| --- | ---: | ---: | ---: |
| Hands | 43.0 | 48.2 | 33.4 ms |
| Pilot | 46.5 | 44.4 | 33.4 ms |

These are short local runs. They do not establish sustained 58 FPS. Check the LX9070, panel lighting, pilot and the cloud camera in motion, with the flight clock held still and after returning from chase view. Use the 32-frame cloud check above to detect periodic grid flicker. Locate an actual cloud in the captured image as the horizon moves. A stationary patch on the left cloud in the Hands view varied by 0.29 brightness levels on average across 30 frames on an 8-bit scale. The cockpit panel varied by 0.21 and the map by 0.08. No checkerboard flashing or black map triangles were visible during these checks.

In the adaptive Pilot run, the original renderer used 411 × 254 to 486 × 301 clouds. The revised renderer used 660 × 408 to 715 × 442 clouds. A separate benchmark held the scenery at 1430 × 884 and the clouds at 715 × 442 in both isolated browser sessions. For this comparison only, force the cockpit scenery scale to 1.30 in flightSize and the cloud scale to 0.5 in temporalSize. These overrides are absent from the simulator. Both sessions used 480 intervals per view, a visible pilot and a 2200 × 1360 dashboard.

| Fixed workload | Original FPS | Revised FPS | Revised p95 interval |
| --- | ---: | ---: | ---: |
| Hands | 39.0 | 45.9 | 33.4 ms |
| Pilot | 43.6 | 47.4 | 33.4 ms |

### AS 33 Me material and reflection costs at Retina 2×

The motor mirror and cabin probe now batch opaque rigid parts independently of each other and of the main camera. Each has its own visibility selection and index buffer. Picking still uses the original parts. The pilot, flexible geometry and transmissive surfaces keep their separate paths. Reflection directions reuse one cube face and UV across adjacent roughness levels. The shader skips an unused neighbouring level at integer LOD and skips grain noise when its weight is zero. The reflection sizes, filter widths, temporal blend and refresh intervals are unchanged.

For the scenery mask, four unfiltered alpha gathers cover a rectangular footprint measuring two to four texels per side. Larger or narrower footprints still use scalar loads. The ground shader skips the far cloud shadow only where the near cascade has full weight. The separate camera origins for cockpit lighting and landscape cloud reprojection remain in effect.

The flight performance overlay requests one GPU reading every 15 frames. Babylon enables intermediate pass timestamps as well as whole-frame timing. Release capture between samples when no other observer needs it. Readings are asynchronous and can take longer than 15 frames to arrive. This Chrome setup reported 0.00 ms even before the change, so use elapsed animation-frame timestamps for throughput.

For a matched comparison, follow the fixed-workload procedure above with the pilot visible. Measure 480 frame intervals in each view after warm-up. The native cockpit is 2200 × 1360, scenery 1430 × 884 and clouds 715 × 442. Each cell is a single run before the final terrain and shared shadow rotation changes. The profiling overhead is separate from the renderer gains.

| Bjorli free flight | Hands FPS | Pilot FPS |
| --- | ---: | ---: |
| Before, normal flight | 56.25 | 56.81 |
| After, normal flight | 57.03 | 58.42 |
| Before, performance overlay | 44.04 | 45.43 |
| After, performance overlay | 59.14 | 59.88 |

For the final terrain pass, only compute Bjorli parcel and scanned surface shading where they have weight. Keep the runway verge at any altitude and evaluate texture gradients before branching. Retain the original distant forest relief, aerial grade and cloud blending. Both cockpit lights now share the screen-space rotation of their five shadow taps.

To verify, run `node --test tests/babylon-*.test.mjs tests/as33me-pilot.test.mjs tests/{water-gpu-timer,gameplay-cloud-*,native-cloud-atmosphere,cloud-*,bjorli-cloud-budget,aircraft-cloud-probe,bjorli-ground-material,terrain-grade,terrain-visibility,render-scale}.test.mjs` and `npm run build`. In Chrome WebGPU, return to the normal automatic scenery and cloud settings. Use Bjorli AS 33 Me free flight without the overlay at 1100 × 680 CSS pixels, DPR 2. Warm up each view before measuring 960 intervals. Inspect the LX9070 close-up, compare panel lighting across 30 frames and check 32 frames of clouds before and after a chase view switch.

The 960-interval run at 1650 × 1020 scenery and 825 × 510 clouds averaged 56.81 FPS in Hands and 57.49 FPS in Pilot. The respective 95th percentile intervals were 33.3 ms and 16.8 ms. A separate experiment reusing render lists and comparing transforms at GPU precision produced 52.56 and 56.42 FPS with adaptive scenery. That experiment was removed. In the held Hands view the mean absolute change on the panel was 0.19 of 255 per frame and 0.001 across the four-frame sampling period. The LX9070 close-up showed an unobstructed map.

Longer verification with the retained shaders used a six-second warm-up and 1,800 moving intervals per view after the camera checks. Hands averaged 51.31 FPS with a 33.4 ms p95 and Pilot averaged 55.85 FPS with a 33.3 ms p95. The existing automatic controller chose scenery scales from 1.40 to 1.20 and cloud targets from 770 × 476 to 660 × 408. The dashboard stayed at 2200 × 1360 throughout the sampled intervals. These traces include different terrain and show that sustained 58 FPS remains unverified. Avoid comparing different routes or resolutions as a controlled measurement.

Before that run, hold flight motion while the clouds are above the horizon. At 825 × 510 cloud resolution, the left cloud edge in the 550 × 340 analysis image (x 2–79, y 36–89) changed by an average of 0.396 and 0.371 grayscale levels out of 255 across 32 frames before and after returning from chase. Both histories remained in reprojection. These short sequences cannot exclude intermittent flicker in other weather or longer flights.

### AS 33 Me sustained flight and terrain lifetime

The renderer used the last successful **draw** to retire meshes after 180 unseen frames. A terrain ring can pass the broad visibility check with no visible index blocks in the active camera. After the grace period, that ring could create GPU buffers, return an empty draw and lose the entire mesh on the same frame, repeating on every subsequent visit. A rear probe can still need its own selection from the ring.

Record the renderer visit independently of draw success and hide any skipped main-camera draw. Skip geometry upload on empty draw ranges and empty shader instance banks. Preserve pending updates, the original CPU grid, the probe range and the existing expiry for unseen or detached objects. A 720-frame NullEngine check with a 128 × 128 ring visible on the first and last frames reduced geometry creation from 539 to one. All 98,304 indices returned. The terrain geometry regression also exercises 200 empty frames and a camera leaving and re-entering the grid.

The cockpit passes keep per-mesh visibility and batch membership in weakly held records with a separate counter per pass. This avoids allocating new set storage for each selection. Keep the four-part batching threshold. Combining pairs reduced draws but increased the number of scene meshes and did not improve flight time. Bjorli height queries bypass the fallback tile lookup only where the loaded 10 m grid supplies the height. Keep the original coordinate conversion and 1 m blend.

Run `node --test tests/babylon-*.test.mjs tests/as33me-pilot.test.mjs tests/bjorli-airfield.test.mjs tests/{bjorli-dtm1,terrain-physics,terrain-clipmap,terrain-morph,terrain-elevation-normals,soaring-weather,lift-flow*,water-gpu-timer,gameplay-cloud-*,native-cloud-atmosphere,cloud-*,bjorli-cloud-budget,aircraft-cloud-probe,bjorli-ground-material,terrain-grade,terrain-visibility,render-scale}.test.mjs` and `npm run build`.

In Chrome WebGPU, start Bjorli AS 33 Me free flight at 1100 × 680 CSS pixels and device scale 2, with the pilot in the Pilot view, the overlay off and the normal adaptive landscape controller. Hold flight motion for the initial warm-up. Release it for 120 seconds, logging animation frames, mesh counts and the time from renderer entry to scene submission every eight seconds. Hold motion again without stopping rendering. Compare the first held window separately from flight. Inspect the empty terrain draws and geometry uploads during the hold. Take heap samples separately, because the profiler adds overhead. Resume flight and check the panel, LX9070 and cloud history on switching views.

Before the lifecycle fix, the instrumented run averaged 54.43 FPS in motion and 30.38 FPS in the first held window. Scene preparation took 24.75 ms per held frame. A separate eight-second allocation sample at that viewpoint attributed approximately 5.14 GB to Babylon geometry bounds reconstruction. The sample measures cumulative allocation rather than retained heap size. The CPU sample showed buffer writes dominating frame time. The earlier 96-second baseline started at 59.81 FPS for the first 48 seconds and averaged 57.36 for the next 48. Terrain visibility and the duration of the run matter.

With the fix, the 120-second run averaged 59.66 FPS. The first 48 seconds averaged 59.77, the second 48 averaged 59.42 and the last 24 averaged 59.92. The slowest eight-second interval averaged 57.38 FPS. Each measured flight interval had a 95th percentile frame time of 16.8 ms or better. All samples retained the 2200 × 1360 cockpit, 1650 × 1020 landscape and 825 × 510 clouds. Before the fix, automatic scenery scale had fallen to 1.20 by the end of the run. No quality settings or refresh rates were changed.

All three subsequent eight-second holds measured 60 FPS. Scene preparation took 1.90 ms per frame in the first hold. Through the end of the separate allocation check, 26,202 empty terrain selections created zero geometries. The eight-second heap sample was about 505 MB total, down from about 5,552 MB. The updated test also switched to chase and back during warm-up and counted skipped terrain uploads. The flights used the same starting location and approximately the same final position, with small timing and trajectory variations. These measurements apply to this route, hardware and viewport.

After 32 seconds of held rendering, including the heap sample, the next three eight-second flight windows measured 59.88, 60.00 and 39.10 FPS. The third included a 2,181 ms renderer stall during a turn. The renderer entry count went from 640 to 1,022, with 119 additional scene materials, 49 additional scene textures and 76 pipeline creations over that interval. Treat first-use stalls separately from the progressive terrain churn. The 95th percentile alone hides isolated long frames.

The Pilot to chase to Pilot test showed no visible cloud flashing. The 30-frame held panel sample and LX9070 close-up showed no obvious instrument flicker or black triangles. These are limited spot checks. The production build and 156 affected checks passed. The frozen AS 33 Me v1.0 manifest verified all 223 files.

An uninterrupted 176-second repeat without heap profiling confirmed that the second stall happened as the glider banked back toward Bjorli, about 140 seconds into the flight. Newly visible objects included 195 meshes on the parked Eurofox and 76 on two parked Discus gliders. In the eight-second window containing the turn, Babylon added 119 materials and 49 textures and created 76 pipelines. The longest renderer call took 667 ms. The interval averaged 52.21 FPS, with the next at 55.75. The whole flight averaged 59.23.

For the AS 33 Me, request a single submission of the visible authored airfield at the end of departure imagery loading. The renderer allows those meshes past CPU frustum rejection for that submission only. Hardware clipping, camera matrices, shadow selection, the cloud history and the 180-frame eviction policy stay unchanged. Material and texture caches are shared with subsequent views. This moves first-use work into loading and can increase startup cost and initial memory usage. It does not preload arbitrary scenery along the route. If the airfield is unavailable during setup, normal on-demand rendering still applies.

After the airfield change, the 176-second run averaged 59.20 FPS, with 59.80 for the first 120 seconds and 57.91 over the remaining 56. The eight-second windows ranged from 54.26 to 60 FPS, each with a 95th percentile frame time of 16.8 ms or better. The turn added one material and zero textures, though 76 pipelines still had to be created. The longest renderer call in flight dropped from 667 to 272 ms and the two windows around the turn averaged 55.76 FPS. The whole-run average was nearly unchanged from the uninterrupted run before airfield preparation. First use of other views, including the initial chase camera switch before timed motion, can also cause stalls. This is not a locked 58 FPS.

All 22 intervals kept the same native dashboard, landscape and cloud resolutions. Of 25,551 empty terrain selections, zero created geometry. The held cloud samples before and after the camera switch retained reprojection with no visible flashing. The representative flight was under three minutes on one machine. Longer sessions, higher pixel counts and other airports will have different workloads.

## Bjorli rendering and frame pacing

The AS 33 Me uses six additional WebGPU rendering features. Each can be switched independently for comparisons. Start with `/?location=bjorli&aircraft=as33me&perf=1`. The game canvas dataset records the current settings and counters.

| Feature | Default behaviour | Comparison query |
|---|---|---|
| [Preflight pipelines](babylon-flight-pipelines.md) | Compile missing PBR pipelines asynchronously and keep prepared airfield draws in the active area | `&prewarm=0` |
| Render bundles | Reuse Babylon draw commands inside the two aircraft shadow passes | `&bundles=0` disables them and `&bundles=all` enables them for the entire scene |
| [Landscape history](../src/rendering/babylon/scenery-resolve.js) | Reproject outdoor geometry in chase and cockpit views using the reverse depth buffer | `&scenerytaa=0` |
| FSR 1 | Use the Quality ratio on high-DPI screens, with Babylon's EASU and RCAS kernels | `&fsr=0` uses the original bilinear path and `&fsr=full` keeps FSR with the original scenery scale |
| [Outdoor shadows](babylon-scenery-shadows.md) | Project sunlight past nearby structures, parked aircraft and simplified tree crowns | `&sceneryshadows=0` |
| [KTX2 scans](bjorli-ktx2.md) | Load six compressed static textures on BC7 or ASTC adapters via local workers | `&ktx2=0` uses JPEG |

### Render passes and limits

The [renderer](../src/rendering/babylon/renderer.js) scopes Babylon's non-compatibility mode to complete shadow render passes. It restores the engine mode after each target unbinds. The camera, active meshes, depth selection and terrain indices remain dynamic. The canvas exposes `renderBundles`, `bundlesReused` and `bundlesCreated`. The latter two sample the preceding frame once every 60 renderer calls. In a held pilot view at 2200 × 1360, the two shadow passes averaged 125 reused and 77 newly recorded bundles per sampled frame. The changing cockpit colour pass averaged one reused and 230 new bundles. The diagnostic used 182 frames per setting after 30 settling frames. All settings reached the 60 Hz display limit, so these counters measure command reuse only.

The separate landscape camera takes a four-position subpixel raster sequence. The previous centred projection times the current inverse is computed at CPU precision, including the WebGPU reverse-Z conversion. The shader uses that transform and the existing depth texture to find the same world point one frame earlier. It rejects invalid or occluded history, clips colour to a cross of adjacent samples and reduces history weight with screen travel. Sky and cockpit cover pixels bypass accumulation. Wind, moving vehicles and other independent movement lack per-object velocity and can still leave a short trail. The cloud reconstruction, instrument depth and local cockpit history remain independent. A cut, large zoom step, loss of visibility, seat change or resize invalidates the outdoor history.

At a lower scenery resolution, the temporal pass stores a bounded, perceptual encoding of HDR radiance. The history tap returns to linear light before clipping and blending. The edge-adaptive upsampler skips covered samples marked by negative depth. The native cockpit shader runs contrast-adaptive sharpening only on exposed scenery and converts it back to linear radiance for coverage, transmission and final AgX presentation. The coverage test keeps a border around the canopy for neighbouring filter taps. On screens with at least 1.5 output pixels per CSS pixel and a smaller landscape, the FSR Quality limit is two thirds of the native width and height. The original adaptive scale can still lower resolution further. Cloud resolution follows the original adaptive budget. At 2200 × 1360 the landscape cap is 1467 × 907 instead of 1650 × 1020, a reduction of about 21% in source pixels. FSR is bypassed at matching resolutions. Native cockpit pixels, lettering, LCDs and gauges never enter the upscaler. The canvas reports `sceneryTaa`, `sceneryFsr` and `meResolution`.

Two half-float RGBA history buffers at 1467 × 907 and an upscaled buffer at 2200 × 1360 cost about 43.1 MiB of additional image data. This excludes shadow maps, depth buffers, driver overhead and other allocations. The smaller compressed texture payload partially offsets that cost. The six compressed files add about 2.41 MB of transfer data.

The opt-in [Cinematic atmosphere](babylon-atmosphere-profiles.md#second-cinematic-pass-at-bjorli) can raise that landscape to 1730 × 1069 at the highest adaptive scale. This adds about 7.9 MiB across the two history buffers. The extra pixels fall away as the flight lowers its rendering scale.

### Repeatable browser check

Use Node 22 and Chrome with a hardware WebGPU adapter. Run `npm test`, `npm run build` and `npm run test:flight-webgpu`. For a comparison, build the baseline into `tmp/compare-base-dist` using `npm run build -- --outDir tmp/compare-base-dist` before changing the source. Keep the browser runs separate and leave other heavy workloads idle.

```sh
node scripts/babylon-bjorli-compare.mjs before tmp/compare-base-dist 176
node scripts/babylon-bjorli-compare.mjs after dist 176
```

The [comparison script](../scripts/babylon-bjorli-compare.mjs) stores frame intervals, per-second samples, canvas metadata and unedited PNGs under `tmp/bjorli-comparison/`. The fourth argument accepts additional URL parameters. Pass zero seconds for pictures alone. Use an empty fourth argument before a flag when no extra parameters are needed. The two optional flags `--timing-only` and `--airfield-only` skip the other stages. The flight starts in chase view, switches to the cockpit, allows six seconds to settle, then times requestAnimationFrame gaps. The browser counts synchronous and asynchronous pipeline requests separately. Frame intervals include work beyond GPU rendering. Loading and the initial seat switch are outside the timed interval. After timing, a paused flight with high tree density supplies matching camera poses. Clouds and traffic continue to move. The three airfield inspections wait for local imagery and grounded models. These views hide the player aircraft and exercise outdoor lighting independently of the cockpit upscaler.

The baseline at `10fabbb` threw a stale `as33Optics` reference on page close, after collecting measurements. The current cleanup releases the AS 33 resources through their owners and the renderer.

### AS 33 Me flight comparison, 15 December 2026

Chrome WebGPU, 1100 × 680 CSS, device scale factor 2, pilot visible at Bjorli. Each column is one 176-second run. The original renderer was built from `10fabbb`. Every one-second sample in the baseline and final run reported a 2200 × 1360 cockpit and 825 × 510 clouds. Landscape samples were 1650 × 1020 before and 1467 × 907 after. The intermediate run used the full original landscape budget initially, then the adaptive controller reduced it to 1540 × 952.

| Metric | Baseline | First integration | Final |
|---|---:|---:|---:|
| Average FPS | 59.24 | 56.79 | 58.70 |
| 1% low FPS | 26.24 | 21.48 | 25.24 |
| 95th percentile frame time | 16.8 ms | 16.8 ms | 16.8 ms |
| 99th percentile frame time | 16.8 ms | 33.4 ms | 33.3 ms |
| Frames over 50 ms | 9 | 18 | 9 |
| Longest frame | 266.7 ms | 316.7 ms | 200.0 ms |
| Synchronous pipeline creations during flight | 255 | 230 | 230 |
| Longest frame between seconds 132 and 144 | 266.7 ms | 316.7 ms | 133.4 ms |
| Synchronous pipeline creations between seconds 132 and 144 | 58 | 34 | 34 |

The final changes moved the FSR colour conversion into temporal reconstruction, skipped upscaling under the opaque panel, capped the scenery input at the Quality ratio, kept the nearby preflight meshes, and reduced tree proxy allocations and refresh frequency. Chrome completed 52 async preflight pipelines with zero failures, retained 51 programs, and loaded all six ASTC maps. The longest interruption in the final run occurred around 14 seconds. The turn back toward Bjorli improved, but the number of gaps over 25 ms rose from 93 to 191, with a small decrease in average FPS. Frame pacing still varies. The first seat switch can still block. These measurements do not isolate individual GPU costs and the natural flight paths can diverge.

The final build passed 1,060 automated tests and the production Chrome WebGPU smoke test. The smoke test used a device scale factor of 1.75 to exercise both FSR kernels, switched trees and cloud quality, moved from chase to cockpit, operated the landing gear and electric drive and resized the viewport. There were no reported WebGPU, shader or page errors in the final comparison. All seven pairs used the same camera settings. At the apron the parked gliders, Eurofox, trailers and hangar frontage gained projected shadows. The cockpit gauges stayed at native resolution. The differences in valley detail are more subtle. Still views cannot establish motion stability, and fast independent movement can still leave a trail.

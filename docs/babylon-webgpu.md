# Bjorli and the AS 33 Me on Babylon.js

See [M95 roads, bridges and traffic](m95-rendering.md) for native transport, regional tile lifetimes and the M94 comparison.

See [M94 buildings and settlements](m94-rendering.md) for native batches, architectural materials and the M93 comparison.

See [M93 airfield surfaces and ground detail](m93-rendering.md) for runway rendering, regional preparation and visual checks.

See [M92 native flight vegetation](m92-rendering.md) for forest ownership, GPU instancing and the visual comparison with M91.

Start the local server with `npm run dev`. Opening the project’s `index.html` from disk forwards to [RidgeWings](http://127.0.0.1:4173/) with the same query and fragment. This shortcut assumes the default port and a running server. If Vite selects a different port, open the address printed in Terminal. HTTP and HTTPS launches keep their original host and port.

To verify the shortcut, open the file in Chrome and check that Flight setup appears on the landing page. Add `?location=bjorli&aircraft=as33me` to the file URL to verify the Bjorli flight briefing reaches 100%.

The first flight covered by this port is [Bjorli, AS 33 Me](http://127.0.0.1:4173/?location=bjorli&aircraft=as33me). A new flight planner profile starts with that pair. Saved selections and explicit URLs take precedence. Choose **Free Flight**, then press **C** for the cockpit, **G** for the landing gear and **E** for the electric drive. The first load can take time to decode the aircraft, compile pipelines and stream the local map.

Run via localhost or HTTPS with an available WebGPU adapter. The flight page displays an error and retry options if WebGPU cannot start. The only 3D backend is Babylon's WebGPUEngine. Instrument canvases and map preparation still use 2D canvas contexts.

## What runs each frame

- The existing JSBSim integration advances at 120 Hz. The AS 33 Me uses its original GLB, visibility atlas, control bindings, avionics and electric drive. The [M104 flight hierarchy](m104-dependencies.md) uses Babylon transform nodes, native pose tracks and the shared aircraft glTF reader. Picking and streaming use Babylon coordinates.
- [The renderer](../src/rendering/babylon/renderer.js) synchronizes that data into a right-handed Babylon scene. The camera uses metres east, up and south relative to the selected airfield. Reversed depth preserves cockpit detail against the distant mountains. Babylon owns the geometry buffers, PBR materials, textures, local aircraft shadows and rear-facing motor mirror.
- [Native water surfaces](m90-rendering.md) cover the camera-centered marine grid, mapped lake polygons and streamed hydrography. The Babylon renderer has no remaining Three.js package imports.
- [Native flight terrain](m91-rendering.md) owns the moving photo rings, focus patches and distant DEM directly in Babylon. Grid and morph workers exchange typed arrays.
- [Bjorli terrain streaming](bjorli-terrain-streaming.md) uses the existing DTM1 airfield patch and DTM10 heights. Three imagery layers cover departure and four more load in the background. Airborne starts prioritize the wider valley. [Incremental image preparation](terrain-cover-updates.md) reuses unchanged terrain, and [local ground checks](babylon-scenery-shadows.md#local-terrain-changes-at-bjorli) limit airfield and forest updates.
- [Frame scheduling and profiling](babylon-frame-pacing.md) separate nearby ground updates from optional reflection and scenery work. A recorded cockpit path can be replayed in the inspector to compare CPU timings.
- [Cockpit skylight rendering](babylon-frame-pacing.md#cockpit-skylight-optimization) uses tighter bounds in the cockpit shadow volume and one wing deformation shader for both aircraft shadow maps. Use `&skylightdepth=0` to compare the original path.
- [The sky](../src/rendering/babylon/sky.js) uses the Takram atmosphere, light probe and volumetric cloud models described below.
- [The M89 resource library](m89-rendering.md) converts geometry, applies CPU skinning with Babylon matrices, binds materials and uploads live instrument textures on revision changes. Rigid parts with compatible transforms can share a draw. Parts with moving vertices, including flexing wings, retain independent buffers.

## Takram lighting and clouds

The opt-in [atmosphere profiles](babylon-atmosphere-profiles.md) build on this model. The settings below describe the standard profile.

[The asset loader](../src/rendering/babylon/takram.js) reads the installed atmosphere lookup tables and [reference fields](../src/rendering/babylon/fields/). The fields are raw outputs from Takram’s procedural LocalWeather, Turbulence, CloudShape and CloudShapeDetail generators. The 512² and 128² maps retain RGBA8 channels. The 128³ and 32³ volumes store R8. This preserves the reference distribution and erosion patterns without running a generator in the simulator. Vite fingerprints the files for production. See the [notices](../public/assets/takram-notices.txt).

The [sky shader](../src/rendering/babylon/atmosphere-wgsl.js) looks up combined Rayleigh and Mie scattering. Takram’s SkyLightProbe and getSunLightColor sample diffuse sky irradiance and solar transmittance at the aircraft. Airfield elevation converts local coordinates to mean sea level. The Babylon sun and hemispheric fill use these samples with a white balance and ground bounce calibrated for the scenery.

The [cloud shader](../src/rendering/babylon/clouds-wgsl.js) marches through Takram’s red and green cumulus layers and independently controlled middle and high decks. At Bjorli the cinematic camera ray starts at a 35 m minimum step, grows by 1.004 and is bounded by 320 m, 300 samples and 45 km. Two secondary sun samples and four scattering octaves follow the Bjorli budget. The gameplay profile uses phase anisotropies of 0.7 and −0.2 with equal weights, 0.95 sky fill and a powder term of 0.8 with exponent 150 on direct light. Flight weather integrates the same delta as the render loop, capped at 50 ms. The march carries residual transmittance directly through dense cloud bases. Solar transmittance and sky irradiance are evaluated in the cloud. The direct term has an RGB calibration of (0.795, 0.847, 0.935) for the precomputed atmosphere tables. The march estimates the weather footprint from screen derivatives at entry, scales it for interleaving and takes longer steps through empty weather. Detail erosion and the sun-ray budget use that same footprint. The weather map stays at mip zero for consistency with shadows. The 128-pixel turbulence field uses mipmaps, with a footprint estimated from neighbouring rays before the divergent march. The shadow cascades use the footprint of their own projected texels. The transmittance-weighted front depth and light-shaft length determine how much Rayleigh and Mie scattering reaches the camera. Reflections use a separate 160-step ceiling. In **Soaring weather**, the thermal simulation biases local coverage by up to 10%. **Weather profile** disables that bias. The same low cloud field controls terrain shadows. Clouds follow wind and do not change JSBSim or the lift model.

[Cloud reconstruction](../src/rendering/babylon/cloud-temporal.js) uses Takram’s 16-phase Bayer pattern. Flight samples one ray per 4×4 block at the selected output scale. Bjorli limits the output scale to 0.5 outside showcase mode. At 1056 × 660 the cinematic march covers 132 × 83 samples and reconstructs 528 × 330 pixels. Only the march rounds up to complete Bayer blocks. The history buffer and its lookup coordinates use the actual output dimensions. The resolve selects the closest velocity in a 3×3 neighbourhood and clips reprojected colour and shaft length to local variance. Distance is premultiplied by cloud opacity for the reverse-depth composite. Non-interleaved views use ordinary TAA. Camera jumps, large wind discontinuities, viewport and weather changes restart the history.

### Cloud shadows on the ground

[Cloud shadows](../src/rendering/babylon/cloud-shadow.js) use two cascades across the simulator with a 30 km far limit and practical split factor of 0.71. A 640 × 320 atlas holds two 320 × 320 maps in the standard profile. Both the view and shadow rays intersect spherical cloud shells. The sampling planes are anchored at the Earth’s centre. Structured sampling stores front distance, extinction, optical depth and tail. The shadow history uses nine neighbours and a 0.01 current-frame weight. Each filter clamps samples within its own cascade. Terrain and trees use four transmission taps per cascade, blending in the near map across its outer 6%. The resulting shade applies to direct sunlight in the main view. The volume reads the same atlas beyond the secondary march.

The sky, reflection, cloud shadow and thermal weather texture use the same wind displacement in metres east and south. Each sample traces back to the parcel position before projection onto the cube face. The shadow history also accounts for motion between frames. Terrain, weather fronts and lift sources stay in world coordinates. Around a sampled feeder, background thinning reaches up to four additional weather texels to prevent unrelated peaks from travelling with the feeder. The flight model and thermal simulation are unchanged.

All profiles use a four-tap cubic B-spline filter for direct light. The finer standard atlas has 56% more texels. In the Bjorli Explorer home view, near and far light-space sampling changed from 34.3 and 219.3 m to 22.6 and 175.4 m. This increases GPU work and does not guarantee the same frame rate. A dense deck attenuates both direct and diffuse light, with diffuse light dominant under overcast. The sun and sky use warmer and cooler tints at constant linear luminance. Colour separation fades in twilight and under thick cloud. These are relative lighting adjustments.

For a repeatable visual check use Bjorli Terrain Explorer at 850 m AGL, 14:00 local on 19 June 2026, Takram clouds, cinematic cloud quality and the standard atmosphere. In an isolated Chrome WebGPU preview on an M5 MacBook Air at 1280 × 800, hold the wind displacement at zero. Average displayed RGB luma (0.2126 R + 0.7152 G + 0.0722 B) over x = 32–1247 and y = 352–767, using two normal frames. This measures the rendered image, without estimating physical irradiance.

| Low cloud setting | Earlier luma | Revised luma |
|---|---:|---:|
| 0% | 92.1 | 92.0 |
| 38% | 90.2 | 90.4 |
| 60% | 75.3 | 74.9 |
| 75% | 80.6 | 74.2 |
| 90% | 86.6 | 70.8 |
| 100% | 87.7 | 68.1 |

#### Daylight and shadow colour

The table above predates the diffuse colour and exposure changes. The shared flight environment now limits the combined sky tint after regional grading. In full daylight the maximum RGB channel spread ranges from 6% to 36% of linear luminance as the direct beam returns. The sky keeps its luminance and hue direction. The overcast compensation reaches +0.18 EV in daytime and fades to zero with increasing direct transmission. Camera motion across a local shadow cannot drive this adjustment.

The world material plugin reuses scenery visibility and surface orientation for a warm diffuse return on the second light. The first light remains the sun. Branches receive a separate ground return weighted by crown height, normal and daylight. These are local approximations with the existing occlusion, without tracing secondary rays. Terrain adds one filtered sample of the same photo to recover signed local contrast in shade, limited to ±6.48% of diffuse light. It fades across photo blends and larger pixel footprints, stays off the airfield photo comparison and adds no texture bindings.

For comparison, use the AS 33 Me at Bjorli with the standard atmosphere, Takram, cinematic cloud quality and 21 June at 14:00. In the hotel view set 165 m AGL, heading 143°, pitch −46° and 38% low cover. Hold wind displacement at zero. In a 1280 × 800 Chrome WebGPU capture on an M5 MacBook Air, sample the verge at x = 656–719, y = 96–303. Compare two normal frames bracketing a frame with only local cloud transmission set to one. The mean pre-display linear luminance ratio went from 0.376 to 0.383. With the beam fully screened by the atlas it went from 0.350 to 0.359. After converting the screenshots from sRGB to linear RGB, the shaded-to-lit change in blue/red went from 2.29× to 1.41×. Shaded local contrast went from 0.143 to 0.153, using the mean absolute difference from the average of pixels three places left and above divided by mean luminance. Sunlit contrast remained about 0.127.

The [Finnish Meteorological Institute](https://en.ilmatieteenlaitos.fi/guidance-to-observations) June 2026 observations for Jokioinen Ilmala (101104) give a high-latitude daylight reference. Filter for dry conditions, visibility ≥15 km, 2–6 oktas, solar elevation 50.82° ±3° and direct normal irradiance changing between ≥700 and ≤20 W/m² within five minutes. Across 23 pairs the median shade/sun ratio was 0.250 for global horizontal radiation and 0.262 for radiation reflected from cut grass, with reflected quartiles of 0.212 and 0.347. The simulator verge is on the bright side of that distribution. Broadband flux and image luminance have different spectral and angular weighting. The station and cloud fields also differ.

The [June station photo](https://commons.wikimedia.org/wiki/File:Bjorli_stasjon.jpg) and [local airfield photographs](bjorli-photo-review.md) guide relative exposure. At 100% low cover the station forecourt rose from 0.117 to 0.130 in linearized display luminance. The platform reached 0.241. The photographed paving measured 0.201. Before the roof pass the simulated roof was darker (0.062 versus 0.166), while the dark timber was closer (0.028 versus 0.026). Different materials, camera processing and cloud conditions limit the comparison. Raising the entire frame to match the roof would overexpose the paving. No photos are bundled.

Run `node --test tests/m44-dynamic-sun.test.mjs tests/babylon-sky.test.mjs tests/m3-visual-ground.test.mjs` for the sky colour, exposure, light order and terrain blend guards.

#### Local cloud shade on dark surfaces

Flight terrain, world material receivers and visible vegetation now use
the difference between ridge visibility and the cloud-attenuated beam.
This isolates the cloud term before building and tree shadows are applied.
The shared shader scales RGB together. The gain tapers with scene luminance
and solar elevation. The original ceiling was half a stop, with half of the extra
gain at linear luminance 0.048. The M3 revision below supersedes those values. These are artistic settings to make dark
materials easier to read. The correction acts on the diffuse material
result or shaded foliage before atmospheric blending. It leaves the
incoming irradiance, specular term, emissive light, cloud atlas and exposure
unchanged. The dedicated water and aircraft shaders keep their own lighting.

The hotel-view experiment above was repeated after the 2K terrain update.
For each build an isolated test harness froze the weather displacement,
read the linear landscape buffer and captured the displayed frame with
normal cloud transmission, full local transmission, full local screening
and normal transmission again. The two normal readings bracket the
controls. The sun direction and light settings were held fixed within
each cover level. The table gives ratios of mean linearized sRGB
luminance to the same area with local cloud transmission set to one.
The tree sample spans x = 864–927 and y = 160–367. These are image
measurements. They are not field measurements of reflected radiation.

| Low cover | Verge before | Verge after | Trees before | Trees after |
| --- | ---: | ---: | ---: | ---: |
| 38% | 0.358 | 0.450 | 0.380 | 0.457 |
| 60% | 0.493 | 0.595 | 0.451 | 0.539 |

The pre-display verge ratio at 38% increased from 0.385 to 0.466.
Mean pre-display luminance of the full view changed by less than 0.1%
at both 0% and 100% low cover and in the local transmission controls.
The shaded areas are intentionally brighter than the earlier photographic
treatment. The Finnish broadband observations above are a separate reference.
No new shadow texture samples are required. No frame rate comparison was run
for this adjustment.

Run `node --test tests/babylon-sky.test.mjs tests/babylon-cinematic-land.test.mjs tests/m44-dynamic-sun.test.mjs`
to check the receiver ordering, forest levels and mountain beam.

#### M3 cloud shade revision

The shared daylight response now multiplies diffuse RGB by
`1 + weight × 0.8 × 0.08 / (0.08 + Y)` before aerial perspective.
At full weight and linear luminance 0.08 this changes the gain from
1.155 to 1.4. Clear sky, full ridge screening and sun elevations with
a vertical component at or below 0.05 have zero weight. Blacks remain
black. This is a visibility preference for the displayed image. The
Jokioinen measurements above do not establish a target display curve.

For the M3 comparison run
`node scripts/rendering-reference.mjs <build> bjorli-rauma <label> --terrain-flight --probe-bands --exterior-queue --terrain-v2 --terrain-m2 --terrain-m3`.
In disposable build copies replace only the second argument of the final
`mix` in `groundCloudTransmission` with zero for both shaded captures
and one for the original clear control. Preserve the sun weight and weather.
Chrome 159 WebGPU on Apple M5, 1280 × 800, 38% low cover. Mean linearized
sRGB luminance over half-open pixel rectangles from the top left follows.

| Region (x, y, right, bottom) | Original clear | Original shaded | Revised shaded |
| --- | ---: | ---: | ---: |
| Grass (130, 240, 410, 500) | 0.08282 | 0.02938 | 0.03877 |
| Forest (900, 149, 967, 229) | 0.02002 | 0.00828 | 0.01155 |
| Crown (1056, 54, 1120, 118) | 0.15987 | 0.02902 | 0.03894 |

These are mixed image regions in fixed views. The control isolates the
receiver response without reproducing a specific moving cloud or measuring
flight performance. The three test files above plus
`tests/te3-forest-light.test.mjs` passed 33 checks.

#### Forest interiors and roof reflections

The forest shader retains the textured branch colour before the regional grading steps. Lower branches and bark receive a second diffuse contribution through gaps in the crown, weighted by orientation, relative height, incident daylight and direct illumination. This avoids applying the same stand attenuation to every light path. Projected shadows, grass and the open ground receive no extra light from this term.

[Majasalmi and Rautiainen, Table 2](https://acris.aalto.fi/ws/portalfiles/portal/42189703/1_s2.0_S0378112720300372_main.pdf#page=3) report mean diffuse canopy openness of 0.09, 0.23, 0.32 and 0.39 for four forest site classes near Hyytiälä, Finland. The shader uses the range of those means and interpolates by the simulated stand density. The observations use blue-light transmittance. Density is a proxy and this is a single scattering approximation. Individual Bjorli trees were not measured.

The roof pass adds a broad reflection of the existing hemispheric light to upward-facing roof surfaces when no reflection environment is bound. It uses the material's normal-incidence reflectance, roughness, viewing angle, visible sky and ambient occlusion. It preserves the directional highlight, low-level cloud shadow and camera exposure. The common shader covers regional and urban buildings, mapped gables, Schänis, projected landmark roofs and tagged zinc or slate facility materials. Timber walls, windows, Norwegian turf finishes and untagged meshes are excluded. The initial reflection used a uniform sky. The directional version below replaces that approximation.

Use the standard flight profile and the `station`, `hotel`, `grove`, `forest` and `canopy` scenery review presets. Hold 21 June at 14:00, wind 0 kt, Takram cinematic clouds and 1280 × 800 output. Compare 0% and 100% low cover after terrain and vegetation settle. At 100% low cover the median linearized sRGB luminance of the left crown in the grove (x = 120–339, y = 22–141) rose from 0.0036 to 0.0117. The ground control (x = 564–739, y = 485–553) stayed within 0.0002 of 0.051. These are display values. The measured cloud transitions above provide a separate reference for the daylight rig.

The station roof (x = 588–747, y = 245–294) rose from 0.062 to 0.157 under the overcast preset and from 0.091 to 0.133 with 0% low cover. The overcast forecourt stayed at 0.130. In the 510 × 339 station reference, x = 214–303 and y = 51–65 measured 0.166. At the [hotel](bjorli-buildings.md) the first reflection pass exaggerated the contrast between raised metal seams and the sheet. Folded zinc now includes the sides of the ribs in the reflection, with a broader sky response between 20 and 65 m. The roughness of the finish limits grazing highlights.

For an independent check on the direction of the diffuse response, match June 2026 Jokioinen radiation and weather by UTC minute. Use the same dry, visibility and solar elevation filters above. At 0 oktas with direct normal irradiance ≥700 W/m², 109 observations had median diffuse horizontal irradiance 72.3 W/m². At 8 oktas with direct normal irradiance ≤20 W/m², 46 observations had median diffuse irradiance 195.1 W/m². Reject records where global horizontal irradiance differs from diffuse plus projected beam by more than the larger of 20 W/m² and 6% of global. The brighter reflection of diffuse sky on a particular roof plane can coexist with lower total light. These samples describe the sky component and do not determine an RGB calibration.

#### Conifers and directional roof light

In the shared forest shader, several colour adjustments were darkening the same diffuse light on top of the needle texture. The shader now splits that light before grading and recombines it afterwards. Up to 79% for spruce and 53% for pine bypass the extra colour adjustments. This share decreases in direct sunlight, fades with daylight and follows the existing transition to the distant stand colour. Texture variation, ambient occlusion and the active sky visibility still apply. The split excludes bark on close meshes, deciduous foliage and projected shadows. [Hovi et al.](https://www.silvafennica.fi/pdf/7753) measured reflectance and transmission by species and needle age. The split values are visual adjustments specific to the simulator’s existing textures and grades. They are separate from the optical measurements.

Each sky profile fits a broad directional reflection to the 60 samples in the atmospheric scattering integral. The clear-sky fit rotates with the sun. As beam transmission falls it approaches the [CIE overcast distribution](https://store.accuristech.com/cie/products/preview/1888531#page=10), normalized to a cosine-weighted mean of one. The reflected view direction, surface normal and roughness control how much of the gradient appears. A smooth limit on grazing reflectance avoids a sharp highlight transition during flybys. Where the material already receives cloud shadows, intersect the reflected ray with a plane 40% above the base of the low deck and sample the existing far shadow map there. This provides a blurred cloud response without another render pass. A solar projection at one height cannot reproduce individual cloud outlines, nearby trees, buildings or multiple cloud decks accurately.

Repeat the still comparisons above on the standard atmosphere, including 55% low cover at the station. For a species mask, use a separate diagnostic render at the same pose with spruce (kind 0) red, pine (kind 1) blue and other tree fragments black in the forest debug output. Keep pixels with red minus green or blue minus green above 65 on the 8-bit reference capture. Reuse the same mask for both normal renders, taking rows 340–799 in the forest and canopy views. Linearize sRGB before calculating relative luminance with weights 0.2126, 0.7152 and 0.0722. The cutoff 0.004 is an image diagnostic, independent of measured irradiance.

| Bjorli sample | Previous | Revised |
| --- | ---: | ---: |
| Overcast forest, median spruce luminance (83,263 pixels) | 0.0079 | 0.0133 |
| Overcast forest, spruce fraction below 0.004 | 9.3% | 0.3% |
| Overcast forest, median pine luminance | 0.0189 | 0.0233 |
| Clear low layer, median canopy pine luminance | 0.0800 | 0.0800 |
| Overcast grove, ground control median | 0.0509 | 0.0507 |
| Overcast station roof, mean luminance | 0.1574 | 0.1550 |
| Overcast station roof, blue/red | 1.108 | 1.085 |
| 55% low cover station roof, mean luminance | 0.0883 | 0.0842 |
| Clear low layer station roof, mean luminance | 0.1334 | 0.1295 |

The June station photo gave a blue/red ratio of 1.015 and mean luminance of 0.1661. The revised roof is closer in colour and slightly farther in brightness. The photo and the [hotel reference](https://paturnorge.no/overnatting/bjorliheimen-fjellhotell) have uncontrolled exposure and white balance. Neither photo provides an absolute radiometric target. The Jokioinen observations above constrain the relative behaviour of the sky component.

Run `npm run build` and `node --test tests/babylon-directional-sky.test.mjs tests/babylon-sky.test.mjs tests/babylon-cinematic-land.test.mjs tests/bjorli-airfield.test.mjs tests/bjorli-yards.test.mjs tests/m94-buildings.test.mjs tests/babylon-scenery-shadows.test.mjs`.

#### Motion checks

For the roof review repeat the village route below and add an overcast station pass. In both captures use the AS 33 Me scenery review camera, 12 kt wind, 21 June at 14:00, Takram, cinematic cloud quality and the standard atmosphere. The station camera follows a 720 m track heading 134° centred on (−2300, −2594), descending from 48 to 24 m above the smoothed terrain, turning left to look at the station and climbing back. Check the roof panels near the midpoint and the riverside trees on exit. The four forest stills preceded the last roof-only adjustment. The station and hotel stills and both low passes use the final roof shader. The 30 Hz video captures are for visual inspection only.

In the overcast station pass, track a 13 × 9 pixel patch of the front roof between 9.17 and 10.83 s after resampling the video to 448 × 280 at 30 Hz. Interpolate the centre through (316, 61), (301, 67), (273, 80), (243, 86), (188, 87) and (133, 86) every ten frames. Median linearized image luminance rose from 0.117 to 0.181 and fell back to 0.117 through the turn. The largest adjacent change was 0.0081 or less. These compressed frames show a broad highlight. The station still lacks the small-scale roof detail visible in the photograph.

The directional reflection revision was checked on an M5 MacBook Air with 16 GB RAM, Chrome WebGPU at 1280 × 800 and two 320 px cloud shadow cascades. The station, the village shadow crossing and a separate exterior launch over Schänis at 1,600 ft AGL all used the production shaders with no reported WebGPU validation errors. The Schänis view checks compatibility outside Bjorli at a distance. The species masks were confined to the still comparison. These checks do not measure sustained frame rate.

For wind checks, compare the resolved near map with the zero-displacement map after 40 or more frames, using normalized cross-correlation of opacity and the inverse horizontal light projection. Separate 370.4 m east and north input displacements moved the dominant pattern about 375 m east and 377 m north. The previous motion was 611 m east and 599 m south. These are estimates from the sampled pattern. The cloud shape can evolve while it moves.

Two 20 s scripted AS 33 Me passes at 1280 × 800 with 12 kt wind exercised the production build. The runway pass used the path from `scripts/bjorli10-lowpass.mjs` with cinematic clouds, Soaring mode and 55% low cover at 5–41 m AGL. The Takram pass used 38% cover on a 1,020 m path heading 144° through local (−1210, −1450), descending from 140 to 80 m AGL and climbing back. The second route crossed from shade into sun over buildings, roads and trees. The existing straight ground colour change at the runway end remains visible with local cloud shadows disabled. A separate AS 33 Me launch at Schänis at 1,600 ft AGL verified the standard two 320-pixel cascades outside Bjorli. Both sites rendered without reported WebGPU validation errors. The captures are visual checks only.

Run `npm run build` and `node --test tests/babylon-cloud-*.test.mjs tests/babylon-sky.test.mjs tests/babylon-cinematic-land.test.mjs tests/flight-atmosphere.test.mjs tests/m44-dynamic-sun.test.mjs tests/m62-thermal-weather-map.test.mjs tests/m65-advected-moisture.test.mjs tests/m87-cloud-rendering.test.mjs`.

The [flight output pass](../src/rendering/babylon/flight-output.js) keeps the scene in half-float linear HDR through cloud compositing, reflections, cockpit history and refraction. Exposure, the Three.js AgX curve and the sRGB transfer function run once at presentation. The [Bjorli ground shader](../src/rendering/babylon/bjorli-ground.js) uses the original woodland and meadow masks, Poly Haven scans, elevation normals, crown relief and biome tints. Tile shader keys distinguish the elevation, shoreline and ground texture layouts. Distance grading and exponential fog operate on linear terrain colour. The lake mask leaves an 8 m bank along the mapped boundaries and islands. The forest shader samples local imagery at each stem and blends small crowns towards the surrounding woodland colour. Nearby trees use the original branch map, species-dependent bark, clump shading and seeded shoulder deformation. The LOD transition follows each projected stem midpoint. The ground uses sRGB imagery, the source biome roughness curves and cached ground scans. For the Me, the terrain, trees and clouds render into a single-sample HDR texture. The aircraft pass reads this texture at the pixel centre. Tree coverage uses separate view and projection transforms and stem-relative dithering, with camera depth for fog. Draped road shoulders fade across 16% of each side of the strip. The distance fade uses camera depth from 1.8 to 4.5 km.

## AS 33 Me

The [aircraft shaders](../src/rendering/babylon/as33-shaders.js) use Babylon PBR and WGSL. The aircraft builder passes through the measured lens bounds, control centres, live needle rotations and wing transforms. The shaders handle carbon twill, matte grain, leather, turned metal, fluted knobs, dial print, the seven optical covers, vent mouldings and formed acrylic. The [display and cabin shaders](../src/rendering/babylon/flight-shaders.js) consume the live canvas textures and baked daylight data. The motor mirror has its own camera. The [aircraft lighting bridge](../src/rendering/babylon/as33-lighting.js) uses the original panel skylight and canopy bounce, with a local skylight shadow map. The sky fill and ground bounce are separate directional sources for both opaque and optical aircraft surfaces. The hemisphere carries ambient light. The Me sun shadow uses the original aircraft-relative orthographic bounds, bias and strength even when the pilot looks sideways. glTF colour maps and live display canvases use sRGB hardware decoding before mip filtering. The optical covers apply the coating to the sky reflection and replace occluded rays with the depth-corrected cockpit reflection. Solid polished trim keeps its authored depth and roughness. The display shaders have their own contrast uniform so the global colour settings cannot replace the per-instrument values.

A 512-pixel outdoor cubemap captures the atmosphere, volumetric clouds and terrain every second in the cockpit and every 1.5 seconds outside. Its history blends up to 55% of the previous capture, rejecting large changes in luminance. The mirror and optical covers share this capture with opaque finishes. The [terrain compactor](../src/scenery/terrain/terrain-visibility.js) uses its secondary index range for the cube, preserving the flight camera’s culling. The material shaders sample the reference RG16F GGX table and account for multiple scattering, carbon anisotropy and clearcoat. The [WebGPU reflection filter](../src/rendering/babylon/as33-pmrem.js) projects six padded faces and filters ten successive roughness levels using 256 weighted GGX samples per texel. The split-sum lighting shader interpolates these levels in a 1536 × 1536 half-float atlas. Instrument covers use the cockpit sample offset before the resolve. The optical material uses the normal derivatives and the reflected ray footprint, while the interior lookup retains the original lens roughness. Leather sheen comes from indirect irradiance. The renderer scales the outdoor specular term by 0.86 on the two full-strength gauge covers and uses a calibrated indirect RGB gain of (1.64, 1.37, 1.16) on the recessed panel. These are fitted values for this lighting setup. The Blender master, GLB and flight dynamics are unchanged by this calibration.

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

Run `node scripts/bake-takram-fields.mjs` to verify the four frozen cloud fields. Supply a directory of archived binary files to restore the same fields after digest verification. `node scripts/bake-aircraft-dfg.mjs` rebuilds the DFG table from the preserved half-float coefficients. Neither script runs during flight startup.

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

### Native AS 33 Me rendering and reflection scheduling

The AS 33 Me renders both exterior and cockpit views at the display pixel ratio up to 2×. Fixed-size inspections retain their configured dimensions. On the game canvas, `data-me-resolution` reports aircraft / landscape pixels in both views. The chase view keeps its existing adaptive landscape and cloud budgets. The backdrop now uses the same FSR reconstruction and HDR decoding as the cockpit, with normalized texture coordinates during warm-up or when FSR is disabled. The exterior airframe draws directly over it with four-sample MSAA. Cockpit-only temporal history stays off outside the aircraft.

In Chrome at 1100 × 680 CSS pixels and 2× display scale, the held Bjorli Cinematic chase view changed from 1650 × 1020 to 2200 × 1360. Landscape and clouds stayed at 1650 × 1020 and 1518 × 938 respectively. Five seconds of animation-frame timing with flight motion held gave 41.5 FPS before and 42.3 FPS after, with a 33.4 ms 95th percentile for both. These short observations demonstrate the resolution change and cannot establish sustained performance. Higher output resolution and upscaling add GPU work on high-DPI displays.

Check with `node --test tests/babylon-*.test.mjs tests/render-scale.test.mjs`, `npm run build` and `node scripts/babylon-flight-smoke.mjs --atmosphere=cinematic`. For a matched visual check use `/?location=bjorli&aircraft=as33me&atmosphere=cinematic&cockpitinspect=1`, then switch with **C**, switch back and resize. Repeat with `&fsr=0&scenerytaa=0` to inspect the unfiltered backdrop.

In the cockpit, the coverage mask checks the entire bilinear footprint before skipping a scenery pixel. The aircraft and HDR glass targets retain four samples. Only the final full-screen tone-map presentation skips redundant multisampling.

The outdoor capture supplies level zero to the mirror and GGX projection. Its unused automatic mips are disabled. Cold start builds the full atlas immediately. Cinematic captures with the local scheduler update one face per scheduled frame in a staging cube, keeping the previous capture live until all six faces are complete. Subsequent captures project the cube, run the largest convolution, then complete and publish the remaining levels on successive frames. This adds two frames of latency to filtered outdoor lighting while keeping the capture cadence and sample count. Interior ray traversal shares its centre tap with the depth test. Terrain noise with zero blend weight is skipped.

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
| [Preflight pipelines](babylon-flight-pipelines.md) | Prepare the pilot station and retain active aircraft and nearby airfield draws | `&prewarm=0` |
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


The AS 33 Me mirror band uses 512-pixel faces. The first filtered band stays at 128 pixels per face, preserving the convolution budget. The larger staging cubes and atlas increase GPU memory and the cost of the first capture. The exterior canopy uses an angle-dependent secondary sky return through 3 mm of acrylic with a subtle tinted rim. This is an approximation of two optical interfaces. The interior still resolves transmission against the cockpit background.

### AS 33 Me exterior reflection cost

The outdoor reflection filter now projects the tangent basis onto the output cube face once per pixel when all the reflected directions stay on that face. Each level derives its margin from the largest tangent slope in the uploaded GGX kernel. Rays near an edge, broad lobes and any kernel containing a nonpositive normal component use the original per-direction cube lookup. Both paths use the same directions, weights and bilinear source. Floating-point evaluation order can change the last bits of a sample. The 512 px mirror faces, ten filtered levels, 256-sample kernel, history and capture schedule are unchanged. This filter also supplies the cockpit.

The chase camera now evaluates the aircraft and scenery backdrop directly, after the other passes have received their own draw lists. It shares the cockpit's rigid colour batches across the two mutually exclusive views. Only opaque parts with matching poses, vertex layouts and materials can share a draw. Glass, wing flex and moving controls retain their own draws. The camera mask and candidate list are restored at the end of the frame.

For regression checks, run `node --test tests/babylon-pmrem.test.mjs tests/babylon-as33-performance.test.mjs`, `npm run build` and `node scripts/babylon-flight-smoke.mjs --atmosphere=cinematic --finish=used`. For GPU timestamps add `&passprofile=gpu` to `/?location=bjorli&aircraft=as33me&atmosphere=cinematic`, enter free flight and inspect `#game`'s `data-flight-passes` in Chrome WebGPU. The GGX medians apply only to frames running each filter. The outdoor cube capture, landscape and main aircraft draws are separate costs.

In local production Chrome WebGPU, the pilot-free AS 33 Me flew at Bjorli in Cinematic free flight with the lift guide off and a 2200 × 1360 aircraft image. Each build had two ordinary runs and two diagnostic runs with landscape held at 1650 × 1020 and clouds at 1518 × 938. Frame intervals came from 16 seconds of moving chase view after five seconds of warm-up. The diagnostic override was confined to the browser benchmark.

| Mean across runs unless noted | Before | After |
| --- | ---: | ---: |
| Navigation to ready, ordinary runs | 8.46 s | 8.36 s |
| Navigation through entry into flight, ordinary runs | 9.55 s | 9.44 s |
| Adaptive scenery | 37.3 FPS | 39.7 FPS |
| Fixed scenery | 36.8 FPS | 39.0 FPS |
| 95th percentile frame interval, each run | 33.4 ms | 33.4 ms |
| First GGX filter, median GPU time | 9.57 ms | 4.72 ms |
| Second GGX filter, median GPU time | 1.25 ms | 0.85 ms |
| Outdoor capture, median GPU time | 4.06 ms | 4.65 ms |

Separate timestamp runs sampled 19 and 18 first-filter updates, respectively. The outdoor capture varied in the opposite direction across 52 and 46 samples. The more expensive capture still warrants profiling. The small loading differences fall within run variation. Short measurements do not establish sustained performance or a stable 60 FPS.

For a visual cross-check, the browser held the Bjorli camera pose and captured nine views per build, including a cockpit round trip. No new seam or softening was visible in the canopy, wing roots or white wing highlights. In a separate WebGPU readback, the same level-zero capture was filtered twice, first normally and then with every seam margin set to 512 to force the general path. The input stayed identical. Across ten filtered levels, 782 of 419,328 RGB components differed. The maximum absolute difference was 0.0009765625 in linear HDR units. That comparison covers one lighting condition. The build, 242 targeted Node tests and the production Cinematic flight smoke check passed.

### AS 33 Me chase lighting and first cockpit entry

The exterior composite now uses the existing aircraft lighting layer and an explicit list of visible draws. In a six-second CPU profile of the previous build, 1,603 of 3,661 samples were in or below Babylon's material readiness checks. Toggling the composite bit on every part used to invalidate the light selection twice per frame. The [preflight notes](babylon-flight-pipelines.md) describe how the briefing also prepares the seat-only passes and keeps hidden cockpit draws available for first entry.

The comparison used local production Chrome WebGPU at Bjorli in Cinematic free flight, AS 33 Me Revision 15, pristine finish, lift guide off. Each build had two adaptive and two fixed runs at 1100 × 680 CSS pixels and 2× display scale. After five seconds of flight, each run recorded 16 seconds of moving chase view. Fixed runs held landscape at 1650 × 1020 and clouds at 1518 × 938. All runs kept the aircraft at 2200 × 1360.

| Mean unless noted | Before | After |
| --- | ---: | ---: |
| Ready from navigation, four runs | 8.78 s | 9.45 s |
| In flight from navigation, four runs | 9.97 s | 10.46 s |
| Adaptive chase | 32.86 FPS | 48.45 FPS |
| Fixed chase | 37.82 FPS | 50.64 FPS |
| Fixed 95th percentile frame interval, both runs | 33.4 ms | 33.4 ms |
| First cockpit switch, four runs | 1128 ms | 243 ms |
| Longest frame gap around first switch, four runs | 752 ms | 120 ms |
| Second cockpit switch, four runs | 144 ms | 168 ms |

Switch timing runs from immediately before the automated C keypress through the next animation frame after the station changes. It includes browser automation overhead. The frame-gap measurement continues for 1.6 seconds after each switch. Repeat switches varied, with one particularly uneven final adaptive run. The baseline adaptive runs lowered scenery resolution, while both updated runs held the starting resolutions. The fixed pair is the better estimate of throughput at equal settings. These short tests do not establish sustained 60 FPS.

Separate instrumented flights with GPU timestamps counted 74 versus 3 synchronous WebGPU render pipelines and 98 versus 4 shader modules in the first switch window. The extra preparation shifts work and allocations to startup. The shader code, material maps, reflection cadence, shadow maps, sample counts and adaptive quality settings are unchanged by this optimization.

The production smoke flight passed at 2520 × 1575, with the cockpit depth target already allocated in chase, zero initial cabin captures, both probes active after entry and no reported pipeline failures. A separate held-camera comparison covered nine views including the cockpit and return to chase. Sampled white wing and belly areas differed by less than one 8-bit level on average per channel. Cloud motion, illumination and streamed terrain varied between captures.

### Bjorli loading and aircraft draw costs

A startup CPU profile had 4,955 of 7,433 samples in or under the environment render call. During Cinematic departure tile construction at Bjorli, the AS 33 Me now refreshes the scene behind the loading panel at most every 100 ms. Dragging the camera bypasses the limit. The final terrain update, ready state and free flight run at the regular cadence. The cockpit still prepares its passes before flight.

Rigid AS 33 Me geometry shares one interleaved vertex buffer per geometry, keeping the original float precision, UVs, normals and baked lighting. A changed attribute gets its own buffer. Skinning, morph targets and instanced meshes retain their independent paths. In the sun shadow pass, small groups of opaque fittings with different origins can share a draw in aircraft space. The renderer checks each fitting against its original relative transform every capture. Moving parts fall back to individual draws and mirrored transforms stay out of this grouping. The wing flex shader still handles flexing parts.

A separate draw capture counted 299 sun shadow draws before and 166 after, with 332,964 shadow triangles and 554 main draws in both captures. The changes preserve the aircraft model, textures, shader features, shadow sizes, reflections, sample counts and adaptive resolution policy.

Verification uses `npm run build`, `node --test tests/wing-flex.test.mjs tests/as33-triangle-budget.test.mjs tests/as33me-*.test.mjs tests/babylon-*.test.mjs tests/as33-flight.test.mjs` and `node scripts/babylon-flight-smoke.mjs --atmosphere=cinematic`. For the timing comparison, repeat the preceding Chrome WebGPU test with the same viewport, five seconds of warmup and 16 seconds of moving chase per run. Use two adaptive flights and two with the scenery scale held fixed per build. Start timing at navigation, record when the progress panel completes and enter Free Flight with the lift guide off. Measure frame intervals with animation frame timestamps. The baseline here is a fresh run of the preceding build.

| Metric | Before | After |
| --- | ---: | ---: |
| Ready, four-run mean | 9.75 s | 9.01 s |
| In flight, four-run mean | 10.83 s | 9.90 s |
| Adaptive chase | 48.51 FPS | 49.27 FPS |
| Fixed chase | 45.33 FPS | 48.40 FPS |
| Fixed intervals over 20 ms | 462 / 1452 (31.8%) | 365 / 1552 (23.5%) |
| Fixed 95th percentile interval | 33.4 ms | 33.4 ms |
| First cockpit switch, four-run mean | 222 ms | 240 ms |
| Longest gap during first switch, four-run mean | 115 ms | 132 ms |
| Repeat cockpit switch, four-run mean | 130 ms | 153 ms |

Free flight entry recovered the earlier 9.97 s timing. The ready panel was still 0.23 s behind the earlier 8.78 s result. One adaptive flight in each build used 1122 × 694 clouds for at least part of the sample. Both fixed pairs maintained 1650 × 1020 landscape, 1518 × 938 clouds and 2200 × 1360 aircraft. Fixed results ranged from 45.14 to 45.52 FPS before and 46.59 to 50.21 FPS after. The higher mean still falls short of sustained 60 FPS. Switch times varied by run and include automation overhead. The first switch was faster in the fixed pair (249 to 228 ms), slower in the adaptive pair (196 to 252 ms).

The production smoke flight passed with a 2520 × 1575 aircraft target. All 246 selected tests passed. In a separate visual comparison with fixed scenery settings, nine camera positions covered the exterior, cockpit and return to chase. The sampled wings and underside differed by 0.12–0.39 levels on average per 8-bit colour channel. The canopy differed by 1.01–1.47 levels. Cloud movement and tile arrival are independent between captures.

For a longer cockpit check, run `node scripts/babylon-bjorli-compare.mjs pilot dist 45 atmosphere=cinematic --timing-only --normal` once per build, changing the output label. In 45 seconds, adaptive cockpit throughput changed from 44.54 to 45.36 FPS. The 95th percentile remained 33.4 ms. Gaps over 50 ms rose from two to four, the longest from 50.1 to 66.8 ms. Both builds created seven synchronous pipelines during measurement, with 197 before and 255 after already created at the start of timing. Neither reported failed pipelines. The previous run held landscape at 1730 × 1069 and clouds at 1122 × 694. In the updated flight the existing controller moved the landscape to 1598 × 988 and later raised clouds to 1518 × 938. This comparison includes those adaptive changes.

A second cockpit comparison held the aircraft at 2200 × 1360, landscape at 1730 × 1069 and clouds at 1518 × 938. Each run timed 30 seconds after six seconds of settling in the seat. The first pair measured 45.78 FPS before and 43.51 after. Reversing the order gave 45.14 after and 42.62 before. The means of 44.20 and 44.33 FPS are within run-to-run variation. The 95th percentile remained 33.4 ms. Intervals over 34 ms increased from 23 of 2654 to 31 of 2661. There is no clear sustained cockpit gain.

### Cockpit depth and atmospheric filtering

The AS 33 Me skylight map and eye-depth target now use the aircraft-relative rigid fitting groups already used for sunlight. Each pass selects its own indices. Moving controls retain separate depth draws, including the negative depth tags used for contact lighting. The cockpit colour pass, four coverage samples, reflection schedule and shadow resolutions are unchanged.

A cloud ray can jitter past the exit of a thin interval. The shader advances the step size, snaps the distance to that exit and skips the zero-length density evaluation. This preserves the old clamped distance for both clear and cloudy samples. The Bayer history filter selects the shifted bilinear colour tap directly, keeping diagonal motion checks and unscaled shadow taps. The final composite discards transparent pixels before requesting cloud range. March limits, cloud histories, density profiles, atmospheric lookup tables and adaptive settings are unchanged.

Use `npm run build`, `node --test tests/wing-flex.test.mjs tests/as33-triangle-budget.test.mjs tests/as33me-*.test.mjs tests/babylon-*.test.mjs tests/as33-flight.test.mjs` and `node scripts/babylon-flight-smoke.mjs --atmosphere=cinematic`. For a moving cockpit run with normal adaptation use `node scripts/babylon-bjorli-compare.mjs pilot dist 65 atmosphere=cinematic --timing-only --normal`. Use `&passprofile=gpu` in a separate flight for per-pass diagnostics. Continuous timestamp readbacks affect frame pacing, so measure ordinary animation frame intervals independently.

The comparison used local production Chrome WebGPU with the lift guide off. In the fixed runs the browser harness bypassed the adaptive scale update, verified the render sizes and allowed six seconds after switching to the cockpit. Navigation through entry includes the automated Free Flight click. The initial GPU profile put cloud marching at 5.18 ms and opaque aircraft colour at 3.47 ms. Timing every pass slowed that flight to 37 FPS. Timings from separate WebGPU passes can overlap and cannot be summed into a frame time.

The final back-to-back free flights ran during a period of much lower system throughput. The host clock jumped forward by several minutes twice, even with an idle-sleep assertion. An earlier unchanged build reached 60 FPS over 24 seconds and averaged 54.96 FPS over 65 seconds at 2200 × 1360. Avoid attributing the difference between those runs and the final pair to the patch. Each row below uses one run per build under the later conditions.

| Fixed cockpit comparison | Before | After |
| --- | ---: | ---: |
| 2200 × 1360, 65 s, ready | 8.99 s | 12.40 s |
| 2200 × 1360, in flight | 10.65 s | 14.22 s |
| 2200 × 1360, average FPS | 32.42 | 34.10 |
| 2200 × 1360, intervals over 34 ms | 260 / 2108 | 137 / 2217 |
| 2520 × 1575, 24 s, ready | 9.99 s | 10.03 s |
| 2520 × 1575, in flight | 12.10 s | 12.07 s |
| 2520 × 1575, average FPS | 29.90 | 29.00 |
| 2520 × 1575, intervals over 34 ms | 108 / 718 | 145 / 697 |
| 95th percentile interval, both sizes | 50 ms | 50 ms |

The smaller pair kept 1730 × 1069 scenery with 1518 × 938 clouds. The larger pair used 1720 × 1075 scenery with 1987 × 1242 clouds, with the revised build tested first. Separate 12.5-second flights at the smaller size sampled GPU pass timestamps every thirteenth frame. Median cloud march time was 6.65 ms before and 6.36 ms after, landscape plus cloud composition 4.78 and 4.65 ms, cockpit depth 3.31 and 3.21 ms, opaque cockpit colour 3.93 ms in both. There were only 32 and 33 measurements. The results show no reliable overall FPS or loading improvement and do not demonstrate sustained 60 FPS.

An experimental shell intersection cache and unrolled coverage test slowed the larger flight and were removed. A temporary WebGPU attachment discard experiment ran under unstable conditions and was also excluded. The final code uses Babylon's normal attachment lifetime.

The final production flight passed at 2520 × 1575 and all 249 selected tests passed. The fixed-camera inspection covered chase, cockpit, clouds, valley, instrument panel, canopy rim and seat. In the forward view, the skylight pass submitted 91 bundles before and 33 after. The eye-depth pass submitted 103 then 94 draws with 754,215 indices in both. The opaque pass retained all 770,043 indices. The central instrument crop differed by 0.17 levels per 8-bit colour channel on average. Clouds and scenery continued moving and streaming between captures.

### Cirrus sampling and AS 33 Me surface shaders

The shared cloud density shader takes a shorter path when cirrus is the only contributing weather channel and its detail erosion coefficient is zero. It keeps the original shape, curl, motion, height weighting and doubled upper-deck density response. The noise sample would be multiplied by zero. Overlaps and nonzero erosion use the full density calculation. Camera, reflections and shadow maps still share the density function.

Each cockpit finish uses its own shader code and cache key. Only fluted knobs need both local axes. On printed surfaces, matte trim, leather and turned parts the freed space carries a flat sun transmission value from the vertex shader. The aircraft already projects both cloud shadow maps at a single origin, so all vertices of the draw use the same UV and the same four bilinear samples per active cascade. Other receivers keep their existing calculation. This trades fragment sampling for vertex sampling, which can cost more on small, highly tessellated parts.

The fixed-size comparison used the same local Chrome WebGPU setup and six-second cockpit warm-up as above, with the AS 33 Me at Bjorli in Cinematic free flight. The benchmark held the scenery and cloud resolutions listed above. The game retains its normal adaptive settings. Times include navigation and the Free Flight click.

| Cockpit run | Ready, before → after | In flight, before → after | FPS, before → after | 95th percentile frame, before → after |
| --- | ---: | ---: | ---: | ---: |
| 2200 × 1360, 45 s | 17.00 → 53.48 s | 19.38 → 57.27 s | 22.07 → 16.22 | 66.7 → 83.4 ms |
| 2200 × 1360, 30 s, updated build first | 17.95 → 17.79 s | 20.26 → 20.26 s | 23.25 → 23.75 | 66.6 → 50.1 ms |
| 2520 × 1575, 18 s | 18.59 → 21.72 s | 20.43 → 24.13 s | 20.83 → 22.57 | 66.7 → 66.7 ms |

System load varied substantially. The first updated run immediately followed the build. The repeat used the same public asset files for both builds. In that repeat the count of intervals over 34 ms changed from 369 of 698 to 344 of 713. In separate 14-second windows after timing, median GPU timestamps from 25 samples each changed from 6.42 to 7.34 ms for the cloud march and 4.00 to 4.92 ms for opaque aircraft colour. The unchanged final colour pass also rose from 11.40 to 16.78 ms. These timings do not establish a repeatable improvement in loading or sustained throughput. Both builds missed the 16.67 ms budget.

A same-flight check alternated the two cloud march pipelines at the same resolution for 23 seconds. The browser test compiled the original cloud fragment by removing the isolated cirrus branch from the updated module. It alternated pipelines every third frame when the GPU timestamp buffer was available. Median march time changed from 6.68 ms (71 samples) to 6.52 ms (70 samples), with a 95th percentile of 14.75 and 13.57 ms respectively. The spread exceeds the median difference. The aircraft shader measurements above are from separate flights.

Verification used the build, Node checks and production browser smoke command above, with Node test concurrency limited to two. All 251 tests and the Cinematic flight passed. The browser compiled the cirrus branch into three modules and the flat transfer into 30 vertex and 30 fragment modules. The forward view retained 770,043 opaque indices, 754,215 eye-depth indices and 33 skylight bundles. In the held camera comparison the mean absolute difference was 0.18 per 8-bit channel on the central instrument crop and 0.33 over the sky view. Camera checks also covered the valley, seat, canopy rim and chase view.

The early chase image differed by 5.10 levels per channel while scenery was still streaming. Repeating both views 14.5 seconds after entry with all seven terrain levels (z12 through z18) present reduced that difference to 2.11. Cloud motion and temporal history were not synchronized between captures.

### Aircraft cloud transmission, landscape shadows and final colour

The AS 33 Me uses the same world-space cloud projection for all aircraft surfaces. The prior version filtered both shadow cascades per vertex on some finishes and glass and per fragment on the remaining opaque surfaces. The new pass filters once into a 1 × 1 R32F target immediately after the current shadow history. The camera, glass, mirror and reflection probes read the same float with an unfiltered load. The sky and ground retain their spatially varying shadows. Both cascades, edge weights, high-cloud correction and the full four-tap Beer filter are retained.

For landscape shadows, clamp and pack the two coordinates on each axis once, then evaluate the same four transmissions in row order. A receiver inside the near cascade still skips the far cascade. At a seam the far contribution is still applied first. A canopy ray with zero confidence skips the remaining filter samples and an invalid panel depth skips parallax refinement. The final AgX shader uses an oriented, one-to-one HDR pixel load and a constant input matrix. The exposure, contrast polynomial, display transform, four aircraft coverage samples, terrain detail, cloud resolution policy and reflection schedule are unchanged.

Use `npm run build`, `node --test --test-concurrency=2 tests/wing-flex.test.mjs tests/as33-triangle-budget.test.mjs tests/as33me-*.test.mjs tests/babylon-*.test.mjs tests/as33-flight.test.mjs` and `node scripts/babylon-flight-smoke.mjs --atmosphere=cinematic`. The production smoke test checks the R32F allocation and the order of current shadow history, aircraft transmission and cockpit colour. The browser route is `/?location=bjorli&aircraft=as33me&atmosphere=cinematic`.

For the matched comparison, Chrome WebGPU ran the updated build first, then the previous production snapshot. The local benchmark held the same initial scales in both versions, turned off the lift guide, entered Free Flight, selected the cockpit, waited six seconds and measured moving frames. A separate 14-second window sampled GPU timestamps every thirteenth frame. The smaller view used 1730 × 1069 landscape and 1518 × 938 clouds. The larger used 1720 × 1075 landscape and 1987 × 1242 clouds. The normal game still adapts both.

| Matched run | Ready before → after | Flight entry before → after | FPS before → after | 95th percentile before → after |
| --- | ---: | ---: | ---: | ---: |
| 2200 × 1360, 35 s | 10.09 → 8.74 s | 11.03 → 10.18 s | 44.01 → 44.98 | 33.4 → 33.4 ms |
| 2520 × 1575, 30 s | 9.33 → 9.92 s | 10.38 → 10.63 s | 40.72 → 37.76 | 33.4 → 33.4 ms |

| Median GPU pass time | 2200 × 1360 before → after | 2520 × 1575 before → after |
| --- | ---: | ---: |
| Opaque cockpit and instruments | 3.41 → 3.02 ms | 5.24 → 4.65 ms |
| Landscape and clouds | 4.03 → 3.64 ms | 7.67 → 7.34 ms |
| Canopy composite feeding AgX | 5.57 → 5.08 ms | 10.06 → 9.77 ms |
| Final AgX output | 5.73 → 5.28 ms | 10.39 → 10.09 ms |
| New single-pixel transmission pass | 1.11 ms after | 1.25 ms after |

The browser identified the AgX pipeline on the second main render pass. The postprocess target named Flight AgX holds the preceding HDR composite. WebGPU timestamps can overlap, including the interval reported for the single-pixel pass. These medians cannot be summed or treated as net frame savings. At the smaller size there were 48 samples before and 50 after, and at the larger size 42 before and 45 after. The smaller repeat had 9 then 19 intervals longer than 34 ms. The larger repeat had 26 then 47. Both pairs missed sustained 60 FPS.

An initial unpaired 30-second baseline reached 59.97 FPS at 2200 × 1360 and 43.71 FPS at 2520 × 1575, with entry times of 10.00 and 10.16 seconds. The first updated launch after building took 40.01 seconds and a separate startup diagnostic overlapped the first measurements, which recorded 31.98 and 36.53 FPS. The diagnostic ended around the start of the larger timed window. Only the isolated repeats are used in the tables.

A separate minute-long test at 2520 × 1575 ran the previous build first and omitted all timestamp instrumentation. The final build included the guard for isolated scenes without a shadow atlas. Ready time changed from 9.92 to 10.38 seconds, flight entry from 11.61 to 11.97 seconds, and throughput from 35.05 to 33.83 FPS (down 3.5%). The 95th percentile stayed at 50 ms. Intervals longer than 34 ms rose from 164 of 2104 to 212 of 2030. The larger view regressed overall in both test orders despite lower times for individual shaders. The measurements do not isolate the new pass as the cause.

The production build, all 253 selected tests and the Cinematic WebGPU smoke test passed. Held views covered the cockpit, panel, seat, canopy rim, clouds, valley and chase camera. The forward view retained 770,043 opaque indices and 754,215 depth indices. A separate readback during visual inspection confirmed a changing shared transmission value. The central instrument crop differed by 0.03 levels per 8-bit channel, the cloud view by 0.16, and the chase frame by 2.88. The screenshots did not synchronize streaming or temporal history.

### Aircraft shadow and WebGPU submission follow-up

The separate 1 × 1 transmission draw and its per-frame render list insertion are gone. The first pixel in the pilot's cloud march reads the current, fully resolved shadow atlas and writes the shared R32F texture before any empty-ray exit. The march uses the same atlas binding as the rest of the shader. The reflected march never writes it. When cloud rendering becomes invisible a single upload resets the gain to one. Opaque aircraft surfaces and glass still use the same four filtered Beer samples per active Cinematic cascade, the same high cloud correction and a single nearest read. The cloud pass owns the texture, initializes it to neutral light and releases it on disposal. The storage binding follows the sampled textures to preserve Babylon's sampler type indexing. No GPU data is read back for aircraft shading.

A launch-time experiment alternated the two explicit early submissions in twelve short moving cockpit intervals at 2520 × 1575. Keeping both averaged 41.45 FPS, keeping only the one before cockpit colour 40.37, only the one before a probe 39.37 and neither 39.35. These noisy intervals favour retaining the main submission. The 512 px cabin cube still gets its own early submission, while the 256 px panel capture shares weather work. The experiment did not isolate the panel alone. The submission changes leave capture deadlines and all six faces intact.

For a matched workload the benchmark held the initial scenery and cloud sizes constant in the browser harness only. Each production preview started AS 33 Me Free Flight at Bjorli, disabled the lift guide, switched to the cockpit, waited six seconds and then recorded animation frame intervals during flight. The normal adaptive controller remains enabled in game. No screenshot capture or additional timestamp queries ran during those intervals. The separate smoke check runs the regular controller.

An initial experiment computed the value in full-resolution cloud reconstruction and adjusted submissions. In two 60-second pairs, the initial baseline ran at 48.64 FPS and the first iteration at 36.36. The repeat measured 36.06 → 34.63 FPS. The 12.58 FPS spread between baseline runs alone was larger than the earlier 3.5% loss. Adding the shadow bandwidth and caster changes below while still writing from reconstruction gave 38.90 → 34.83 FPS updated first, then 41.06 → 41.04 in reverse order. The final version moves the write to the smaller cloud march. At 4 × 4 temporal upsampling this avoids adding the branch to nearly sixteen times as many fragments. A separate alternating test of discarding temporary attachments changed FPS by less than 1% and doubled the count of frames over 34 ms, so normal Babylon attachment storage is retained.

The cloud march wrote the same half-float front distance twice. The first shadow attachment retains front distance, average extinction, optical depth and tail. The second now stores just the original two half-float velocity components in RG16F. Across the two 512² cascades this saves 2 MiB of attachment storage. Reconstruction uses the same nine front values in the same order with strict less-than comparisons, then loads one velocity instead of nine. This leaves the history filter and bounds at the packed cascade seam intact. For the AS 33 Me cockpit, the direct light now also checks the flex envelope of rigid wing parts, including both bend directions and the existing 2 cm margin. Skinned, displaced, alpha-tested and dynamic geometry retain their conservative bounds. Both aircraft maps remain 2048².

Verification passed with Node 22, `npm run build`, `node --test --test-concurrency=2 tests/wing-flex.test.mjs tests/as33-triangle-budget.test.mjs tests/as33me-*.test.mjs tests/babylon-*.test.mjs tests/as33-flight.test.mjs` (256 checks) and `node scripts/babylon-flight-smoke.mjs --atmosphere=cinematic`. The smoke test checks RG16F velocity dimensions, the R32F write and read usages, atlas order and absence of the separate draw.

Separate 14-second GPU windows after the first 2520 × 1575 pair returned the following medians in milliseconds (38 baseline and 42 updated frames). The intervals can overlap and must not be added. The unchanged final colour stage also measured faster, suggesting that some of the difference reflects overall machine load.

| Pass | Before | After |
| --- | ---: | ---: |
| Direct sun | 0.39 | 0.33 |
| Skylight | 0.39 | 0.33 |
| Cloud shadow march | 1.11 | 0.98 |
| Cloud shadow reconstruction | 1.21 | 1.05 |
| Aircraft transmission | 1.25 | included in cloud march |
| Cloud march | 6.09 | 5.41 |
| Cloud reconstruction | 6.82 | 6.16 |
| Opaque cockpit | 3.87 | 3.60 |
| Cockpit depth | 3.41 | 3.05 |
| Final AgX | 8.91 | 7.60 |

| Output, duration and run order | Time to flight (s) | Average FPS | p95 interval (ms) | Frames over 34 ms |
| --- | ---: | ---: | ---: | ---: |
| 2520 × 1575, 60 s, updated first | 10.84 → 11.86 | 35.86 → 53.14 | 33.4 → 33.3 | 82 → 32 |
| 2520 × 1575, 60 s, baseline first | 11.32 → 11.24 | 39.25 → 40.94 | 33.4 → 33.4 | 45 → 47 |
| 2200 × 1360, 35 s, updated first | 11.06 → 11.86 | 43.12 → 42.52 | 33.4 → 33.4 | 16 → 22 |

Averaging the two minute-long flights per build gives 37.55 → 47.04 FPS (+25.3%). Mean time to flight was 11.08 → 11.55 s. Frames over 34 ms changed from 127 of 4508 to 79 of 5649. The 2520 × 1575 runs used 1720 × 1075 scenery and 1987 × 1242 clouds. The 2200 × 1360 pair used 1730 × 1069 scenery and 1518 × 938 clouds. The smaller size was 1.4% slower. These short local runs vary too much to establish a general speedup or stable 60 FPS.

Chrome recorded 86 → 42 sun shadow bundles for the held forward cockpit view, 33 → 33 for the skylight and 164 → 164 for the chase sun map. The forward view retained 770,043 opaque and 754,215 depth indices. All seven held views gave matching direct-light gains, including 1.006719 forward, 1.001967 on the instruments and 1.0 in chase. Mean absolute changes per 8-bit channel were 0.360 for the forward instrument crop, 0.047 for the panel crop, 0.178 for the cloud frame and 2.605 for chase. Streaming and history phases were not synchronized. No visible loss was apparent in the cockpit, panel, seat, canopy rim, clouds, valley or chase captures.

### AS 33 Me cabin lighting and finishes, Revision 15

In cockpit view, the local lamp keeps 40% of its previous canopy return. The existing hemisphere, diffuse and ground lights share the remaining coefficient in a 42/26/32 split. This is an artistic redistribution of weights across different light types, not a radiometric calibration. Cinematic blends the world-space sky irradiance direction with the aircraft's canopy opening. The skylight and its shadow camera use the same vector and stay independent of head movement.

The pedal well and sills receive a warmer return shaped by the baked transfer, sky access, lateral position and cloud-attenuated sun. Pixels with no baked return skip the ground lookup. The first two shadow taps estimate separation, with a narrower contact footprint and a gradual approach to the existing maximum radius. The two shadow maps, five primary samples and four conditional edge samples are unchanged. Grazing canopy rays with a resolved interior hit get a stronger second interface. Instrument glass keeps its previous response.

The Blender master and flight GLB share the revised roughness of nine finishes. The panel's resin roughness is 0.208 plus 0.164 times the blue mask's deviation from 0.5. The viewer and Babylon read that variation from the export. The polished stick and more matte seat use the original leather masks. Only leather evaluates the extra sheen term. No new pass, texture or reflection capture was added. The lighting model still approximates indirect bounce using the existing two-bounce visibility atlas.

The material export preserved the GLB binary payload, all 1,497 nodes and 24 animations. Geometry, UVs and diffuse colours were unchanged. The baked sample bytes are identical. The visibility header now references the new GLB digest, and the Blender copy contains the matching packed atlas. The standalone viewer uses inspection lighting. Use Cinematic Free Flight to judge the sky, shadows and glass.

Verification uses Node 22, `npm run build`, `node --test --test-concurrency=2 tests/wing-flex.test.mjs tests/as33-triangle-budget.test.mjs tests/as33me-*.test.mjs tests/babylon-*.test.mjs` and `node scripts/babylon-flight-smoke.mjs --atmosphere=cinematic`. For direct comparison, open Bjorli with the AS 33 Me, enter Free Flight, disable the lift guide, press C and wait six seconds. Measure moving flight separately from the held inspection views. In the timing browser only, hold scenery and cloud resolution fixed so the adaptive controller cannot trade pixels for frame rate. The production game retains automatic scaling.

Chrome WebGPU on this machine, two runs per build at each size. Entry is measured from navigation until the aircraft appears in Free Flight. FPS counts animation frames during moving cockpit flight. The final runs used the revised fill split and material-specific sheen. The earlier tuning build is excluded.

| Display, scenery and clouds | Before FPS | After FPS | Mean FPS before → after | Frames over 34 ms before → after |
| --- | --- | --- | --- | --- |
| 2520 × 1575, 1720 × 1075, 1987 × 1242, 60 s each | 59.40, 42.51 | 58.74, 44.11 | 50.95 → 51.42 | 43/6116 → 74/6173 |
| 2200 × 1360, 1730 × 1069, 1518 × 938, 35 s each | 55.63, 51.49 | 51.12, 57.80 | 53.56 → 54.46 | 12/3751 → 7/3815 |

Median time to enter across the four launches was 9.81 → 10.36 s. The first launch of the rebuilt version took 24.29 s, followed by 9.64, 11.07 and 9.56 s. The previous build was already in use. Cache state was not controlled, so this is not a matched comparison of cold starts. Two separate 14-second timestamp samples following one large run per build showed median opaque cockpit and instrument cost of 3.87 → 3.87 ms and skylight shadow cost of 0.33 → 0.33 ms. These GPU samples are pass timings, not additive frame costs. The small differences in average FPS are within run-to-run variation. Steady 60 FPS and unchanged long-frame frequency were not demonstrated.

All 258 affected tests and the Cinematic WebGPU smoke flight passed. Fifteen matched 2200 × 1360 held views per build covered the pilot view, instruments, footwell, side rails, a 6 cm head offset, 09:00, 14:00 and 19:00 clear weather, a 96% low / 35% high cloud deck and return to clear sky. At 35° FOV and −19° pitch, the default panel's highlight above the radio averaged 163.2 → 110.3 out of 255 over x = 1680–1719, y = 58–95. Adjacent carbon averaged 91.1 → 83.8, the left panel 70.3 → 68.3 and the shadowed footwell 27.2 → 28.8. These are weighted screenshot RGB values, not scene-linear irradiance. The held inspection display can show POSITION LOST and terrain streaming may differ between captures.

With ordinary automatic resolution enabled, two additional 60-second 2520 × 1575 cockpit flights per build in opposite orders averaged 43.56 → 43.84 FPS. Each recorded a 33.4 ms 95th-percentile interval. Frames above 34 ms went from 111/5228 to 88/5262. Mean navigation to flight was 10.12 → 10.15 s. The first pair ran at 43.62 → 40.72 FPS, the second at 43.49 → 46.96 FPS. Cloud buffers ranged from 1469 × 918 to 1987 × 1242. These comparisons show similar average performance under the automatic controller, with different per-flight workloads.

#### Upper-right dashboard hotspot correction

The local 40% share described above still lit the panel directly beneath the rim above the radio. In a held Bjorli cockpit view, disabling only the point light's specular term changed that area from 118.0 to 117.9. Disabling the whole point light brought it to 31.7. The AS 33 Me now sends this share to the existing shadowed skylight and omits the point source from the active Babylon lights. The remaining 60% stays distributed across the broad fills. Other cockpit profiles keep their point light. No material, visibility atlas or exposure change was needed.

The comparison used the Cinematic Free Flight inspection camera at 1466 × 840, yaw 0°, pitch −14° and 39° field of view. In the rectangle x = 1064–1089, y = 236–258, mean screenshot luma changed from 117.4 to 31.5 at default settings, 119.3 to 37.6 in low sun and 90.0 to 18.3 under heavy cloud. Left-side carbon at x = 493–537 and y = 235–255 changed from 67.5 to 66.3 in the default view. These readings describe the held pose only. The performance table above predates this correction.

Check with `npm run build`, `node --test tests/as33me-panel-lighting.test.mjs tests/as33me-discus-finish.test.mjs tests/babylon-{lighting,cinematic-daylight,materials,sky,as33-contact,as33-performance}.test.mjs` and `node scripts/babylon-flight-smoke.mjs --atmosphere=cinematic`.

See [the native scenery, water and aircraft changes after M95](m96-m100-native.md).

### External orbit and foliage stability

The chase camera samples nine points around the eye on the finest visible imagery ring, including visual relief. It falls back to the site terrain when no ring covers a point. The footprint radius is the distance from the eye to a near-plane corner. The camera clears the highest sample by that radius plus 25 cm, with immediate lift and a 100 ms release time constant. This assumes a locally continuous surface. A narrow peak between samples can still be missed. This does not change wheel contact, cockpit placement or object collision.

Forest LOD fades use a shared stem-centred plane perpendicular to the eye ray. Scaling by stem distance avoids sliding the pattern when only camera orientation changes. During a chase pan the landscape jitter amplitude falls to zero at 0.002 radians of smoothed orbit change per frame. Full sampling returns over 200 ms at rest when permitted by the existing ground-speed rule. Tree density, mesh detail and range are unchanged.

Verified with `npm run build -- --outDir tmp/p1/te50` and `node --test tests/chase-camera.test.mjs tests/babylon-scenery-resolve.test.mjs tests/te6-*.test.mjs` (74 passed). Chrome WebGPU, 1280 × 800 viewport, AS 33 Me at Bjorli with terrain V2 through M6 and exterior queue enabled. From Electric runway start, drag vertically by −180 px and orbit horizontally by 14 px per frame for 85 frames. The prior build showed the underside of the field. The revised orbit kept the camera above the runway and the tree line remained present in the inspected consecutive frames. Frame readback disrupts pacing. This is a visual check only, without a measured flicker frequency, sustained FPS result or secondary GPU run.

### Stationary external view at Bjorli

The runway check showed continued heading drift even at zero raster jitter. With weight on wheels, the chase camera now holds the world bearing below 0.15 m/s and releases at 0.30 m/s or when airborne. A 25 mm pivot deadband isolates small wheel excursions. Intentional orbit and zoom remain live. A first attempt with a bounded yaw deadband let cumulative drift through. The revised bearing hold affects the camera only. Wind, forest detail, flight dynamics and cockpit motion are unchanged.

Chrome WebGPU at 1280 × 800, AS 33 Me electric runway start, same M6 settings as above. Drag from (480,360) to (780,305), release, wait 5.5 seconds and sample the canvas for 55 animation frames. For frames 8–12 and 50–54 (zero based), compare green values to the preceding frame in the 420 × 160 forest crop at (40,230). Mean absolute change on the 0–255 scale was 0.918 before, 1.485 with the rejected yaw deadband and 0.201 with bearing hold. Distinct logged camera poses fell from ten to one. These short samples include wind and lighting changes. They cannot establish a flicker frequency or frame rate. This was a parked runway test, without flying a landing or testing another GPU.

Verified with a production Vite build and `node --test tests/chase-camera.test.mjs tests/babylon-scenery-resolve.test.mjs tests/te6-*.test.mjs` (77 passed).

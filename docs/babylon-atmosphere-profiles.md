# Atmosphere profiles for Babylon WebGPU

The initial experiment branches from `b97972e`. It keeps Takram's atmospheric tables, irradiance probe, cloud layers, noise volumes and the AS 33 Me's baked light map. No flight, wind, thermal, humidity, cloud base or JSBSim calculations change. The extra calculations are visual approximations. This is a rendering comparison without a claim of improved physical accuracy.

## Try the AS 33 Me at Bjorli

Append `&atmosphere=high`, `&atmosphere=ultra` or `&atmosphere=cinematic` to `/?location=bjorli&aircraft=as33me&preview=cockpit`. Omit the parameter to restore the standard profile. The profile is fixed for a page load so the sky, ground, cockpit, reflections and two cloud shadow maps agree on their dimensions and shader variants.

| Profile | Bjorli cloud scale cap | Cloud history | Fresh ray grid per frame | Shadow maps | Maximum local sun samples |
|---|---:|---:|---:|---:|---:|
| Standard | 50% | 825 × 510 | 207 × 128 | 2 × 320² | 2 |
| High | 60% | 990 × 612 | 248 × 153 | 2 × 384² | 3 |
| Ultra | 72% | 1188 × 734 | 297 × 184 | 2 × 448² | 4 |
| Cinematic | 92% | 1518 × 938 | 380 × 235 | 2 × 576² | 5 |

The shadow dimensions reflect the [current cloud shadow settings](babylon-webgpu.md#cloud-shadows-on-the-ground). Earlier profile measurements used 256, 320, 384 and 512 pixels per side respectively.

These are grids for a 1650 × 1020 cloud input at the weather panel's Cinematic setting. The cockpit output is 2200 × 1360. The weather panel sets the existing cloud budget independently of the startup profile. Adaptive quality can reduce the ray grid and sun samples in live flight. A lower sampling rate leaves the shadow map dimensions fixed. Outside Bjorli, the existing cloud scale limits apply. The other enhanced shader features follow the selected profile.

## What changes

1. [Aerial perspective](../src/rendering/babylon/aerial-perspective.js) integrates two exponential density profiles along the local line of sight in kilometres. The model uses Takram scattering coefficients, visibility, altitude, view angle and a bounded approximation to light scattered toward the camera. It replaces the old fog on eligible terrain, trees and airfield materials. Water and independent materials retain their own shading. The 5% nominal green contrast at the visibility distance is a design choice.
2. [Cloud reconstruction](../src/rendering/babylon/cloud-temporal.js) uses the actual jittered ray positions at camera cuts and newly exposed pixels. It interpolates premultiplied colour and opacity-weighted range when the previous frame has no usable sample. It retains the 16-phase Bayer pattern.
3. [Sunlight inside clouds](../src/rendering/babylon/clouds-wgsl.js) samples disjoint intervals more densely near the shaded position before handing off to the shadow atlas. A fifth approximate scattering term adds indirect light in dense media. Reflections keep a two-sample ceiling.
4. [Directional sky lighting](../src/rendering/babylon/sky-irradiance.js) integrates a 6 × 10 half-dome grid from the same clear-air scattering table as the sky, using symmetry about the solar plane. It projects the brightness distribution onto one broad direction. Cloud cover reduces the tilt and colour towards neutral. The integral is cached within 25 m of altitude and 0.0005 of the vertical sun component. The direct sun, instrument shadows and flight weather remain independent. This approximates diffuse lighting without tracing local cloud occlusion across the whole dome.
5. [Cloud shadow cascades](../src/rendering/babylon/cloud-shadow.js) use profile-sized grids throughout projection, history and sampling. Four weighted bilinear samples filter light transmission while clamping each lookup to its own half of the atlas.
6. [Cumulus density](../src/rendering/babylon/clouds-wgsl.js) uses an additional wind-driven sample of the existing shape volume. It adds relief above the base and erodes edges. The original thermal guide, coverage thresholds and altitude bounds still constrain cloud formation.

## Second Cinematic pass at Bjorli

For a comparison build, keep a copy of the first experiment's production output before applying this pass. The two builds include the same terrain data and aircraft. Standard remains the default. High and Ultra share the cloud changes below.

1. [Ridge shadows](../src/rendering/babylon/ridge-light.js) project sunlight over the published outer and far Bjorli height grids. A sweep from the sunward boundary stores the incoming shadow height in the first two channels of a shared 512 × 1024 texture. Terrain vertices and trees compare their world height against it. The field updates on terrain or sun changes. The grids and the edge fade limit shadow length and precision. The local cockpit and scenery shadow passes remain independent.
2. [Forest lighting](../src/rendering/babylon/flight-shaders.js) varies colour by stand and tree type. Crown position and gaps approximate ambient occlusion, and the direct light responds to cloud and mountain cover. The distant canopy uses the existing relief map. There is no new tree geometry or occlusion bake.
3. [Ground shading](../src/rendering/babylon/bjorli-ground.js) adds two world-space scales of relief, filtered by screen footprint. Slope, colour and relative elevation estimate rock, turf, forest and snow. This affects apparent roughness and shading between 220 m and 25 km. The orthophotos, elevations, collision surfaces and streaming budgets stay the same.
4. [Daylight balance](../src/rendering/babylon/daylight-balance.js) adapts the white point of diffuse light, redistributes part of the horizontal daylight into direct sun and adds a warmer ground return to the cockpit. The incident-light exposure correction stays between −0.10 and +0.09 EV. Nearby haze is less saturated while distant air retains more blue. This is a relative light budget in linear HDR without absolute lux calibration or a global colour filter.
5. [Cloud lighting](../src/rendering/babylon/clouds-wgsl.js) gives the lower layers an uneven base, a more neutral underside and a gradual extinction fade towards the end of the viewing range. It uses the existing weather and noise fields. The visual base variation leaves the simulated condensation height unchanged.
6. [Scenery reconstruction](../src/rendering/babylon/scenery-resolve.js) reduces stale history during motion and restores contrast within the four existing neighbour samples. On high-DPI cockpit views the [renderer](../src/rendering/babylon/renderer.js) allows up to 1.85 million landscape pixels when there is headroom, or native size if smaller. This extra allowance never reduces the original quality floor. It fades out as adaptive scale falls from 1.5 to 1.3. Cockpit and cloud resolutions remain separate.

## Verification

Use Node 22 and Chrome with a WebGPU adapter. Run these commands from the Babylon repository.

```sh
npm test
npm run build
node scripts/babylon-atmosphere-check.mjs
npm run test:flight-webgpu -- --atmosphere=ultra
```

The camera check pauses flight physics and holds tree and cloud quality while checking the forward cockpit, clouds and valley at every tier. Captures and measurements are in `tmp/atmosphere-branch/<profile>/`. The live test checks shader compilation, flight, cockpit switching, resizing and streaming. Enhanced profiles write live captures under the separate `flight/` directory. Increased resolution and extra volume samples cost GPU work, especially in dense cloud.

On 16 December 2026, all 1,124 Node tests, the production build and the live Ultra flight passed. All 12 held views reached the grids in the table and loaded seven terrain levels from z12 through z18. Compared with Standard, Ultra showed bluer, more distinct distant ridges and smoother cloud edges. Darker cloud undersides also looked softer. Weather time and streaming can differ between captures, so use these views for visual comparison only. The live flight reduced cloud quality under load.

### Repeating the Cinematic comparison

Run each browser test separately. The example assumes the first experiment has already been built in `tmp/cinematic-light/before-build` and the updated version is in `dist`.

```sh
node scripts/babylon-atmosphere-check.mjs cinematic --lighting --build=tmp/cinematic-light/before-build --output=tmp/cinematic-light/before
node scripts/babylon-atmosphere-check.mjs cinematic --lighting --build=dist --output=tmp/cinematic-light/after
npm run test:flight-webgpu -- --atmosphere=cinematic
node scripts/babylon-bjorli-compare.mjs original tmp/cinematic-light/before-build 40 atmosphere=cinematic --normal --terrain --timing-only
node scripts/babylon-bjorli-compare.mjs updated dist 40 atmosphere=cinematic --normal --terrain --timing-only
```

The lighting check captures four views at 14:00, two at 20:00 and one at 14:00 with 98% cover. It waits for all seven terrain layers and checks the WebGPU renderer, temporal reprojection, expected cloud grids and absence of fallback tiles. Use `--quick` with `--lighting` and a separate output directory to repeat only the 160-frame forward view. The active flight benchmark records real-time frame intervals with adaptive settings over 40 seconds after six seconds of settling. Startup ends when flying becomes available. All terrain measures elapsed time from navigation to publication of all seven layers, even if the pilot has already launched.

### Results on 16 December 2026

The baseline was the working tree on this branch with the first atmosphere experiment already present. All 1,137 Node tests, the production build and the live Cinematic Chrome WebGPU test passed. The seven view pairs each used a 2200 × 1360 cockpit, the Cinematic cloud grids above and high trees. No tiles fell back to substitutes.

| AS 33 Me cockpit at Bjorli | Previous Cinematic | Updated Cinematic |
|---|---:|---:|
| New browser to ready | 15.19–19.58 s | 15.63–19.11 s |
| New browser to all terrain | 21.83–39.93 s | 26.99–40.85 s |
| Reload to ready | 4.20–10.29 s | 8.57–9.21 s |
| Reload to all terrain | 16.80–27.82 s | 23.96–26.26 s |
| Live adaptive FPS | 40.7–60.0 | 42.1–50.4 |
| Live slowest 1% FPS | 15.0–57.2 | 15.0–25.7 |
| Held forward FPS, original first | 49.7 | 34.3 |
| Held forward FPS, updated first | 37.9 | 46.8 |
| Held landscape dimensions | 1467 × 907 | 1730 × 1069 |

These are ranges from two flights per build. A third original flight overlapped a build and is excluded. One original flight kept the full 1518 × 938 cloud history. The updated flights used a maximum of 524 × 324 and 1417 × 876 respectively, with a minimum of 374 × 231 under load. Consistent gains in startup or frame rate cannot be inferred.

In the 14:00 valley view the mean blue channel minus red in 8-bit screenshot values fell from 26.0 to 2.8 over rock and 29.0 to 6.7 over forest. The corresponding clear sky in the forward view changed from 57.0 to 56.8. Relative brightness contrast over the trees rose from 9.6% to 13.1%. The biggest adjacent-row brightness change above the overcast horizon fell from 11.6 to 2.1. These observations depend on the selected regions, exposure and weather. Far silhouettes still depend on terrain mesh resolution.

## Cinematic scenery and canopy review

The next comparison starts with the second pass above. The [MSFS 2024 Lake Tahoe glider flight](https://forums.flightsimulator.com/t/post-your-glider-screenshots/657695/8) and [Norwegian mountain flight](https://forums.flightsimulator.com/t/mountain-peak-landings-summit-climbs/681275/7) provided visual references for how the water, forest, exposed faces and sky separate in daylight. The locations, season and weather differ. All seven matched pairs come from RidgeWings.

- The [permanent terrain](../src/scenery/bjorli/bjorli-horizon.js) now receives directional light and atmospheric scattering. Elevation sets an approximate colour above the tree line. Edge strips close gaps between adjacent elevation grids. The [scenery pass](../src/rendering/babylon/scenery-resolve.js) resolves mixed sky and terrain coverage without using the previous sky as landscape history. Cockpit coverage is excluded.
- The ridge atlas now uses RGBA8, adding 1 MiB. Its last two channels encode height every 12 m and an estimate of shelter from opposing slopes at two distances. The [lake](../src/rendering/babylon/water.js) checks up to 12 points in the far height field along each reflection direction. The visible sky fraction, cloud shadows, wind, solar direction and atmospheric path determine the colour. Reflected slopes use an approximate colour. Fine shoreline geometry, cloud images and individual buildings are outside the reflection model.
- Tree crowns and distant canopy share spatial variations in stand colour and density. Rock detail uses two bands of procedural relief and greater contrast between dark rock and snow. These remain appearance estimates based on the existing data. No new imagery or terrain elevation samples are downloaded.
- The visible upper sky has a deeper gradient away from the sun. More of the clear-day light comes from direct sun at the same incident light budget. Forward haze remains brighter than haze away from the sun. Cumulus lighting reuses the existing sunward optical depth to vary the brightness of cloud flanks. This adds no extra cloud rays.
- The AS 33 Me canopy now receives sharp direct highlights from the sun only. The indirect lights previously produced a fixed bright disc in both the 14:00 and 20:00 side views. The existing probe provides broader reflections. One bilinear lookup transmits the already resolved scenery instead of filtering it again with four taps. The aircraft model, shadow maps, flight dynamics and weather simulation are unchanged.

On 16 December 2026 the production build, all 1,145 Node tests and the Cinematic WebGPU smoke test passed. Both versions rendered the seven views above at 1730 × 1069 scenery resolution with a 2200 × 1360 cockpit, full Cinematic cloud history and zero fallback tiles. The held views preceded the final adaptive controller adjustment and used fixed quality. Compare the held frames from the previous and current builds with `node scripts/babylon-atmosphere-check.mjs cinematic --lighting --build=dist --output=tmp/cinematic-light/optics` after substituting the build and output paths for each version.

| 14:00 screenshot region, pixels from upper left | Previous | Updated |
|---|---:|---:|
| Valley rock contrast, (1150,452) to (1970,565) | 16.0% | 20.1% |
| Valley forest contrast, (900,715) to (1900,850) | 13.1% | 18.2% |
| Forward clouds and sky contrast, (815,231) to (1560,505) | 9.2% | 12.1% |
| Valley rock blue minus red | 2.8 | 1.9 |
| Forward lake brightness, (493,728) to (516,754) | 171.8 | 94.5 |

Contrast is the standard deviation of screenshot luma divided by its mean. Luma uses 0.2126 R + 0.7152 G + 0.0722 B on 8-bit display values. These measurements describe local changes in the images. They do not measure photographic accuracy.

### Detail during motion

For Cinematic at Bjorli the [adaptive controller](../src/rendering/babylon/atmosphere-profile.js) now uses 42 FPS as the threshold for sustained scenery reductions. This leaves the frame rate uncapped by the controller. Cloud detail drops after two consecutive observations below 32 FPS and recovers after three above 48 FPS, up to the selected weather quality. Each observation spans about one second. A single slow interval during streaming used to trigger a resize and invalidate cloud history. The other profiles and sites retain their existing thresholds.

Build and test with `npm run build`, `npm test` and `node scripts/babylon-flight-smoke.mjs --atmosphere=cinematic`. Save the previous production build before editing. Run the two moving flights separately to avoid GPU contention.

```sh
node scripts/babylon-bjorli-compare.mjs cinematic-light-v2Reference tmp/cinematic-light/second-build 35 atmosphere=cinematic --terrain --timing-only --normal
node scripts/babylon-bjorli-compare.mjs cinematic-light-v3Quality dist 35 atmosphere=cinematic --terrain --timing-only --normal
```

| Moving AS 33 Me, Chrome WebGPU | Previous | Updated |
|---|---:|---:|
| New browser to ready | 15.10 s | 16.01 s |
| New browser to seven terrain layers | 20.91 s | 22.73 s |
| Reload to ready | 7.32 s | 7.04 s |
| Reload to seven terrain layers | 18.67 s | 18.43 s |
| Average FPS | 59.3 | 59.7 |
| Slowest 1% FPS | 28.6 | 38.1 |
| 95th percentile frame time | 16.8 ms | 16.7 ms |

The two flights used a 1100 × 680 viewport at device scale 2. After six seconds of settling, both retained 1730 × 1069 scenery and 1518 × 938 cloud history at every one-second sample for 35 seconds. These are single observations with variable system load. An intermediate flight before the controller change averaged 46.4 FPS and reduced scenery to 1100 × 680. The final measurements alone cannot establish a speedup or isolate the effect of the controller.

## Cinematic forest and terrain at Bjorli

This pass targets the valley around ENLB (62.235° N, 8.245278° E, WGS84) in summer daylight. It uses the existing terrain and vegetation data. X is east, Z is south and Y is height relative to the airfield, in metres. The 2 km square DTM1 patch blends into the 16 km square DTM10 region. The underlying elevation queries, mesh, aircraft ground contact, seven photo layers and tile requests are unchanged. See [terrain streaming](bjorli-terrain-streaming.md) and [source credits](../ATTRIBUTION.md#bjorli-terrain-and-vegetation).

The [tree generator](../src/scenery/vegetation/species.js) bends nearby sprays and uses five offset layers for spruce and five separate crown clusters for pine and broadleaf trees. The middle mesh uses 88 triangles for these species, down from 92. At the next distance the [instance geometry](../src/scenery/vegetation/forest-batches.js) uses four triangles around a raised centre. The [vertex shader](../src/rendering/babylon/flight-shaders.js) varies width and lean by stem and fades the depth and silhouette changes between 1.9 and 2.85 km. Regional trees remain two triangles. These are procedural shapes. Individual branches and tree placement have not been surveyed. The editor and other profiles retain the earlier geometry.

The [slope fields](../src/scenery/terrain/terrain-elevation-normals.js) use the same finite differences, border halo and elevation sampling in the grid worker and the main-thread fallback. Up to 4× anisotropic filtering preserves more detail at grazing angles. Together they cost 10.5 MiB at the base mip, up from 2 MiB. The extra storage including mipmaps is about 11.3 MiB on the GPU. More height samples also cost worker time when a ring moves.

| Ring | Previous shading grid | Updated shading grid | Approximate updated sample spacing |
|---|---:|---:|---:|
| z18 | 512² | 512² | 1.1 m |
| z17 | Mesh only | 768² | 1.5 m |
| z16 | 512² | 768² | 3.7 m |
| z15 | Mesh only | 512² | 8.9 m |
| z14 | Mesh only | 1024² | 13.4 m |

Sample spacing describes the normal maps. It does not imply survey accuracy or additional aerial image resolution. The [ground shader](../src/rendering/babylon/bjorli-ground.js) preserves more of the photograph through woodland and meadow blends. It restores bounded luminance detail relative to a coarser mip and limits the adjustment at transition edges. Existing gravel and grass scans supply finer variation on exposed faces and meadows. These are visual approximations, especially when zoomed in on a distant slope. No new imagery, third-party models or texture assets were imported.

### Repeating the comparison

Keep a copy of the preceding production build in `tmp/cinematic-land/baseline` before editing. The comparison uses two local builds of the working tree on `codex/atmosphere-and-clouds` at `b97972e`. Both include earlier uncommitted rendering changes. Run the browser checks separately.

```sh
npm run build
npm test
node scripts/babylon-flight-smoke.mjs --atmosphere=cinematic
node scripts/babylon-land-detail-check.mjs --build=tmp/cinematic-land/baseline --output=tmp/cinematic-land/before
node scripts/babylon-land-detail-check.mjs --build=dist --output=tmp/cinematic-land/after
for i in 1 2; do
  node scripts/babylon-bjorli-compare.mjs "cinematic-light-v4Base$i" tmp/cinematic-land/baseline 35 atmosphere=cinematic --terrain --timing-only --normal
done
for i in 1 2; do
  node scripts/babylon-bjorli-compare.mjs "cinematic-light-v4Land$i" dist 35 atmosphere=cinematic --terrain --timing-only --normal
done
```

### Moving flights on 16 December 2026

Production Chrome WebGPU, macOS 26.6.2, Node 22.23.5, 1100 × 680 viewport, device scale 2. Each flight used the normal adaptive controller with six seconds to settle before the 35-second sample. Cold and reload timings start at navigation. The ranges below show two observations per build. The previous build ran first. This is a small sample subject to tile delivery, cache state and system load.

| Measurement | Previous Cinematic | Updated Cinematic |
|---|---:|---:|
| New browser to ready | 17.44–20.12 s | 16.85–16.88 s |
| New browser to seven layers | 33.58–35.48 s | 31.55–35.48 s |
| Reload to ready | 7.70–8.46 s | 8.08–8.09 s |
| Reload to seven layers | 20.78–23.64 s | 21.76–23.15 s |
| Average FPS | 45.3–48.2 | 44.2–46.0 |
| Slowest 1% FPS | 17.8–18.5 | 17.8–18.2 |
| 95th percentile frame | 33.4 ms | 33.4 ms |
| Frames over 50 ms | 4–6 | 3–5 |

All four flights maintained 1730 × 1069 scenery with a 2200 × 1360 cockpit. Earlier flights used 1518 × 938 cloud history at every one-second sample. The first updated flight started at 1122 × 694 and returned to 1518 × 938 after 10 seconds. The second stayed at 1122 × 694 throughout the sample. The mean of the two FPS readings fell about 3.6% even with these reductions. This comparison measures the delivered experience under adaptive load. It cannot isolate the cost of a particular shader or establish a consistent startup gain.

### Fixed views and checks

The [camera check](../scripts/babylon-land-detail-check.mjs) used the 14:00 fixture on 19 June 2026 with High trees. The three cockpit pairs have 78°, 24° and 20° horizontal fields of view. The three airfield pairs use Forest edge, Woodland canopy and Approach at 1.7, 125 and 65 metres above terrain. All retained frames have seven layers, no active tile requests, no fallback tiles or grid jobs, and a published forest. Two initial airfield captures still had tile requests in progress. The check now waits for streaming and blending to finish. The earlier build's airfield views were recaptured. Small differences in distant visibility counts and cloud positions are possible.

In the valley view, 154,586 tree instances in 11 batches went from 320,134 to 579,942 submitted triangles. The woodland camera went from 2,455,878 to 2,701,170 triangles in 41 batches. The differences are easiest to see on the nearby tree outlines. Some distant stands still look uniform.

For the 2200 × 1360 screenshots, average absolute differences in 8-bit luma between adjacent pixels, averaged over both axes, changed from 2.85 to 3.20 on rock (slope, x 430–1880, y 680–1120), 2.38 to 2.43 on grass (forest edge, x 330–1750, y 990–1310) and 4.65 to 4.62 on forest (canopy, x 600–1650, y 570–890). Coordinates start at the upper left and exclude the far end. These values describe local contrast and can include noise. They do not measure geographic accuracy.

The production build, 1,149 Node tests and Cinematic WebGPU flight check passed. The smoke test checked the five live slope sizes and new shader paths and reported zero pixel differences between the shifted atlas and a full upload.

## Cinematic crowns, forest floor and camera detail at Bjorli

The next Bjorli comparison starts from the preceding Cinematic forest and terrain build on `codex/atmosphere-and-clouds`. It includes the branch's earlier uncommitted work. The aircraft model, flight dynamics, elevation sources and seven aircraft-centred imagery levels remain unchanged.

1. [Crown images](../src/scenery/vegetation/crown-atlas.js) now use the Cinematic meshes. Six growth forms, six species and four viewing elevations give 144 projections in a 1152 × 1152 atlas. Each projection carries a view normal, an estimate of ambient occlusion from neighbouring branches and a coverage mask. A filtered cutoff preserves leaf area through the tested mip levels. The two Cinematic downloads replace the original crown download and add 848,507 compressed bytes. Standard trees retain their existing maps.
2. [Stand lighting](../src/scenery/vegetation/canopy-field.js) uses tree positions, diameters and heights with the current tree density. A 512 × 512 texture stores canopy height in the existing relief map's alpha channel. Sample spacing is 4 m near the ground and 8 m higher up. The shader samples towards the sun to shade neighbouring crowns and the ground, and dampens contrast in the underlying photograph below stands. Existing close shadows remain. This field approximates density per tile, can clip a footprint at a tile boundary, and cannot resolve individual branch shadows.
3. [Camera detail](../src/scenery/terrain/terrain-focus.js) samples the viewing ray against loaded terrain and uses the camera projection to choose a finer image level. After a steady look for at least 530 ms, one patch inside a resident z13–z15 ring can request 4 or 16 tiles, two at a time. It waits for the seven full layers. The patch blends at its boundary and discards late or incomplete requests. Aiming across a ring boundary can leave the regular imagery in place. The denser mesh uses the existing elevation source. Its vertices follow parent triangles below the 1,080 m treeline and progressively use finer elevations over 160 vertical metres. Small residual differences can occur across triangle edges. Ground contact continues to use the base rings. Use `terrainfocus=0` to isolate this feature.
4. The [habitat generator](../src/scenery/vegetation/habitat.js) groups younger trees and scrub into patches. At a forest edge the models favour low branches. In a closed stand they favour a higher crown base. Both near meshes and distant images use the same choice. The models use different lower branch shapes and a dedicated bark and branch texture. Short ground plants can continue above the tree limit, tapering towards 1,400 m. Species, age and stem positions remain estimates based on local land cover and inventory.
5. The [alpine material](../src/rendering/babylon/bjorli-ground.js) uses the elevation normal field's alpha for a local curvature estimate. It projects the existing gravel scan across steep faces and changes roughness for bedrock, scree, heath and snow. The surface classes are inferred from terrain and imagery. Snow still requires a light photographic surface.
6. [Grass, gravel and fallen leaves](../src/scenery/vegetation/forest-floor.js) use small instanced meshes along verges and on suitable land cover. Grass fades from 58 to 104 m. Loose stones and fallen leaves fade from 29 to 62 m. Existing masks keep the runway clear. These details add no physical obstacles.

### Verification

The local comparison viewer and captures are under the ignored `tmp/cinematic-forest/` directory. Preserve the preceding production bundle as `tmp/cinematic-forest/baseline` before rebuilding. The six matched views use the same midday preset, High trees and camera coordinates as the preceding comparison. The camera check waits for the terrain target, blends, vegetation and canopy scan to settle. A moving run uses the regular adaptive settings. Each starts a fresh Chrome context on the local preview server and measures navigation to simulator readiness and to all seven terrain layers. Neither timing requires the optional camera patch. After six seconds of settling, the moving WebGPU cockpit flight samples frame intervals for 35 seconds. A same-page reload follows.

```sh
node scripts/bake-vegetation.mjs --cinematic --check
npm test
npm run build
node scripts/babylon-flight-smoke.mjs --atmosphere=cinematic
node scripts/babylon-land-detail-check.mjs --build=tmp/cinematic-forest/baseline --output=tmp/cinematic-forest/before
node scripts/babylon-land-detail-check.mjs --build=dist --output=tmp/cinematic-forest/after
for i in 3 4
do
  node scripts/babylon-bjorli-compare.mjs "forest-v5-base$i" tmp/cinematic-forest/baseline 35 atmosphere=cinematic --terrain --timing-only --normal
  node scripts/babylon-bjorli-compare.mjs "forest-v5-new$i" dist 35 atmosphere=cinematic --terrain --timing-only --normal
done
```

The Node suite passed all 1,169 tests. The asset reproducibility check, production build and Chrome WebGPU flight smoke check passed. During the smoke flight, the 2,560 × 2,560 partial atlas upload matched the complete canvas byte for byte. The six matched pairs had the same camera settings, output resolution and weather, with zero fallback tiles or grid jobs. Cockpit output was 2,200 × 1,360 with scenery at 1,730 × 1,069. Airfield cameras rendered at 1,650 × 1,020. All cloud buffers were 1,518 × 938 for these stills.

| Fixed camera | Previous | Updated |
| --- | ---: | ---: |
| Valley, submitted tree instances | 154,586 | 154,409 |
| Valley, tree triangles | 579,942 | 579,088 |
| Woodland, tree triangles | 2,701,170 | 2,535,852 |
| Woodland, tree batches | 41 | 40 |
| Forest edge, ground cover groups | 394 | 3,420 |
| Forest edge, gravel groups | 0 | 756 |
| Approach, ground cover groups | 305 | 1,142 |
| Ridge, aerial source level at focus | z14 | z16 |

The valley and zoomed ridge views requested 16 tiles apiece. The ridge inset spanned about 1.14 km at 128 mesh segments per side. The intermediate forest view correctly retired the previous inset. The ridge has four times the nominal source resolution in each direction, though the full aircraft view still includes lower-resolution areas. Average absolute adjacent-pixel luminance differences in the same broad rock crop dropped from 3.20 to 2.88 on a 0–255 scale, and the zoomed forest crop went from 4.62 to 3.70. This measure is sensitive to contrast, aliasing and shading. The crowns look less pointed and the gaps darker. Similar silhouettes remain visible. Grass and gravel break up the verge, while the cleared foreground still looks sparse. Counts include groups submitted outside the visible portion of a tile. The six cameras showed no submitted leaf litter. The generation and mesh tests exercise it on suitable forest cells.

### Moving flights on Chrome WebGPU

| Metric | Previous 1 | Previous 2 | Updated 1 | Updated 2 |
| --- | ---: | ---: | ---: | ---: |
| First load (s) | 14.79 | 20.25 | 16.09 | 21.13 |
| All seven terrain layers (s) | 21.10 | 30.43 | 27.47 | 26.93 |
| Reload (s) | 8.51 | 7.05 | 7.27 | 9.11 |
| All layers on reload (s) | 20.84 | 19.04 | 23.16 | 16.39 |
| Average FPS | 48.5 | 59.9 | 49.6 | 59.5 |
| Slowest 1% FPS | 5.7 | 54.4 | 17.4 | 33.9 |
| 95th percentile frame (ms) | 49.9 | 16.7 | 33.4 | 16.8 |
| Frames over 50 ms | 44 | 0 | 3 | 1 |
| Longest frame (ms) | 750.0 | 33.4 | 283.3 | 250.0 |
| Minimum scenery width (px) | 1730 | 1730 | 1730 | 1730 |
| Minimum cloud width (px) | 561 | 1518 | 1518 | 1518 |

The table uses the last two runs of the preceding build and the two runs after the final change to crown selection. The two earlier baseline runs during development gave 32.3 and 40.8 FPS. The first two runs of the intermediate build gave 47.2 and 33.0 FPS. The local tile service, other machine activity and adaptive resolution all affect these short samples. Averages describe the observations and do not establish an isolated cost for any single feature.

In these two pairs, mean first load took 17.52 s before and 18.61 s after. All seven levels appeared after 25.77 s and 27.20 s. Average FPS was similar at 54.2 and 54.6. Mean 1% lows fell from 30.0 to 25.7 FPS despite fewer stalls over 50 ms. The two updated runs still contained pauses of 250 and 283 ms. Scenery held 1,730 × 1,069 throughout. Updated clouds held 1,518 × 938 in all 72 one-second samples, compared with 65 of 72 previously.

## Bjorli terrain and vegetation, second forest review

The comparison starts from the preceding six-form Cinematic build, including its single photographic inset, 144 projected crowns and procedural ground cover. It uses local airport metres with X east and Z south. All six changes below are visual. The seven resident rings still determine ground contact, vegetation heights and flight physics.

1. **Approach imagery.** Compare dark pixels with a roughly 23 m photographic neighbourhood and reduce the detail residual where the correction is strong. The Cinematic mask reserves the low end of blue for wetland away from roads and buildings, keeping the alpha exclusion active. Only the western approach can correct these marsh pixels. The two verge scans now crossfade across the runway end. This estimates unshadowed colour from nearby pixels. It cannot distinguish every tree shadow from a genuinely dark patch of wet soil.
2. **Crown lighting.** The generated 2,304 × 1,152 atlas contains two orthogonal projections of each of six forms, six species and four elevations. Projected trees blend the second azimuth from 8 to 18 pixels in height. Direct sun reaches more of the upper crown while the baked occlusion still shades recessed branches. The compressed file grew from about 1.2 to 2.4 MiB and the complete RGBA mip chain adds about 6.75 MiB. Distant trees still use projections.
3. **Ridge shadows.** At publication, copy the final stitched patch heights into the unused columns of the existing 512 × 1,024 shadow atlas. One 129 × 129 or up to four 65 × 65 vertex grids contribute local cast shadows and shelter alongside the valley and far grids. The receiver keeps the strongest occluder and fades the patch edges. It cannot resolve features absent from the elevation data.
4. **Forest structure.** More deterministic juvenile groups share the original stand positions. Open-grown trees spread their lower branches. Up to 960 qualifying tall trees per packing pass can retain the middle branch mesh 38% farther out. Both sides of the dissolve share the per-instance decision. SR16 inventory vetoes and mapped exclusions still apply.
5. **Detail in motion and wide views.** A bounded temporal residual favours coherent local edges. Steady wide views sample the centre and four off-axis rays, choose up to four disjoint 2 × 2 insets and reuse matching ones. A narrow view keeps the large central inset where it fits. A complete plan uses at most 16 source tiles. Old imagery remains visible during staging and a failed child never punches a hole in the parent. The optional insets are separate from the seven-layer load time.
6. **Ground cover.** Below 30 m above ground, world-aligned 16 m cells seed extra short grass with sparse warm and pale flowers. The second layer fades from 12 to 23 m and never duplicates gravel or litter. Its density is inferred from the same cover and height inputs as the other plants. This adds geometry near the ground and leaves gaps in sparse sites.

### Reproduction

The baseline folder is a local snapshot of the preceding production build. The six saved baseline views come from that build. Re-run the capture command with the archived build and a different output directory to regenerate them. Captures use High trees, Cinematic clouds, 19 June at 14:00, fixed airfield cameras and paused cockpit views at 78°, 24° and 20°. The moving tests use adaptive settings, a fresh Chrome context for each first load, a local tile service, six seconds to settle and then 35 seconds of frame intervals. The same page is reloaded for warm timing.

```sh
node scripts/bake-vegetation.mjs --check
node scripts/bake-vegetation.mjs --cinematic --check
npm test
npm run build
node scripts/babylon-land-detail-check.mjs --build=dist --output=tmp/cinematic-relief/after
node scripts/babylon-flight-smoke.mjs --atmosphere=cinematic
for i in 1 2; do
  node scripts/babylon-bjorli-compare.mjs "relief-base$i" tmp/cinematic-relief/baseline 35 atmosphere=cinematic --terrain --timing-only --normal
done
for i in 3 4; do
  node scripts/babylon-bjorli-compare.mjs "relief-new$i" dist 35 atmosphere=cinematic --terrain --timing-only --normal
done
```

### Results from six matched cameras

The production build, both deterministic vegetation bake checks and all 1,172 Node tests passed. The moving Chrome WebGPU smoke test before the last adjustment to the wetland brightness curve found zero differing pixels in a 2,560 × 2,560 atlas comparison. The final six Chrome views had seven resident layers, no fallback tiles or fallback grid jobs, and the expected shadow slots. In order from valley to canopy to rock, the active fine grids were three at 64 segments, none, and one at 128 segments. Airfield inspection runs separately with the focus stream disabled.

| Matched observation | Previous | Updated |
| --- | ---: | ---: |
| Wide valley imagery patches / tiles | 1 / 16 | 3 / 12 |
| Valley middle branch meshes | 0 | 113 |
| Valley tree triangles | 579,088 | 588,740 |
| Woodland tree triangles | 2,535,852 | 2,483,224 |
| Forest edge ground cover groups | 3,420 | 13,522 |
| Forest edge total submitted triangles | 2,451,468 | 2,728,186 |
| Canopy brightness spread | 32.8 | 36.7 |
| Rock centre local edge strength | 3.94 | 4.09 |
| Approach verge brightness step | 22.4 | 1.3 |
| Approach left foreground brightness spread | 67.8 | 36.6 |

Pixel metrics use the original 2,200 × 1,360 screenshots and display luma with weights 0.2126, 0.7152 and 0.0722 on a 0–255 scale. Spread is the 90th minus the 10th percentile inside the canopy (600,570 to 1650,890) or approach (215,1080 to 640,1240). The verge step is the largest absolute difference between adjacent row means (918,880 to 990,955). Edge strength averages the absolute horizontal and vertical neighbour differences (810,520 to 1380,810). Higher edge strength can also indicate aliasing. Both rock views used z16 imagery. The canopy has more distinct lit tips but still shows repeated forms. Foreground marks are softer and the hard verge cutoff has largely disappeared. The grass remains patchy and costs about 11% more submitted triangles in the ground-level view.

### Moving flights on Chrome WebGPU

| Metric | Previous 1 | Previous 2 | Updated 1 | Updated 2 |
| --- | ---: | ---: | ---: | ---: |
| First load (s) | 16.85 | 14.78 | 19.36 | 21.39 |
| All seven terrain layers (s) | 22.81 | 20.95 | 40.08 | 49.60 |
| Reload (s) | 7.21 | 6.30 | 10.07 | 9.17 |
| All layers on reload (s) | 18.83 | 17.88 | 28.27 | 27.97 |
| Average FPS | 59.4 | 58.9 | 38.4 | 36.0 |
| Slowest 1% FPS | 29.3 | 29.3 | 14.5 | 12.8 |
| 95th percentile frame (ms) | 16.8 | 16.8 | 33.5 | 50.0 |
| Frames over 50 ms | 0 | 1 | 17 | 33 |
| Longest frame (ms) | 50.0 | 50.1 | 99.9 | 133.4 |
| Minimum scenery width (px) | 1730 | 1730 | 1320 | 1210 |
| Minimum cloud width (px) | 1518 | 1518 | 660 | 411 |

Each column is a separate flight. Tile delivery, system load and adaptive cloud resolution can change between runs.

The two original flights averaged 59.2 FPS. The two updated flights averaged 37.2 FPS. A separate repeat of the original build immediately afterwards averaged 35.9 FPS with a 13.2 FPS low, 20.06 s to ready, 45.18 s to seven layers, 10.67 s to reload and 29.11 s to seven layers on reload. It held 1,730 px scenery width while the update dropped as low as 1,210 px. Both reduced cloud resolution. The large change on the same build prevents a reliable estimate of the update’s isolated frame cost. The archived control used the same command with label `relief-control`. None of the sampled moving flights reported fallback imagery. The two fixed-camera sets held matching render resolutions independently of these adaptive runs.

## Bjorli tree depth and terrain refinement

This comparison starts at the previous Cinematic relief build on `codex/atmosphere-and-clouds`. The earlier working tree included uncommitted assets and shaders. Comparing with HEAD would include unrelated work.

1. **Tree silhouettes.** Each of five closed clusters carries an index in its otherwise unused U coordinate. The middle mesh adjusts reach, twist and height per cluster and instance. Two lower limbs take four faces. The result stays within 92 triangles per tree. The existing alpha test lets more light through gaps.
2. **Western wetland.** A camera-independent estimate compares 5 m and 23 m footprints in the photograph. The mapped marsh bounds local colour variation, dark-patch correction and roughness. Roads, buildings, open water and the runway remain excluded by the existing mask. The estimate is computed from the resident mip chain. It is neither a survey of moisture nor a new shadow map.
3. **Terrain.** A 5 × 5 set of sample points tests deviations from linear interpolation over one coarse cell of a compact central inset. A measured deviation greater than 1.25 m permits up to 112 segments, subject to 10 m source spacing. Peripheral insets keep 64. The 128-segment zoom patch already samples about every 9 m at z16. The four light atlas slots fit the larger grids. The 16-tile ceiling and aircraft contact surface are unchanged. The shader uses a local drainage estimate from grade and concavity, tilted rock strata, and photographic brightness for snow. This is a shading approximation with no new elevation observations.
4. **Distant trees.** The existing 288 projections now also output 48 × 48 front-depth samples each, packed into a 1,152 × 576 single-channel texture. The deflated file adds about 220 KiB and the mipmapped texture about 0.84 MiB. Only local projected trees above 14 pixels tall in less dense stands sample it. A lateral offset follows the viewing angle. This cannot expose hidden geometry. Grouped heights and companion species vary during regeneration while mature SR16 stems keep the same inventory values.
5. **Ground cover.** The tallest three blades in each five-blade knot bend at mid-height. Thinner blades take colour from their surroundings at the roots and transmit a fraction of backlight. Short projected grass shadows fade out between 8 and 16 m. The supplementary meadow sample fraction falls from 0.54 to 0.43. A flower-bearing group uses at most 45 faces.
6. **Moving view.** Beyond 3 km, skip trees below 0.68 projected pixels in height. Skip additional atlas reads when a projection has negligible weight. During initial terrain streaming at 24 FPS or better, hold off reducing scenery scale. The high-DPI cockpit uses separate cloud resolution steps with an overload escape below 1.15. A manual fixed inspection still uses the selected dimensions. Pass profiling reports delayed Babylon render-target timestamps separately from CPU submission spans where supported. A single render target can include both terrain and vegetation. It cannot isolate their individual GPU costs.

### Reproduction

Use the archived production bundle and its six original views under the ignored `tmp/cinematic-depth/` directory for this comparison. To reproduce from new revisions, save a fresh baseline before rebuilding. Run browser checks one at a time. The fixed test selects the flight-test drop point and Low clouds, and the adaptive runs use normal gameplay. Compare versions within each mode. The initial load starts on navigation and ends at the briefing's ready signal. The seven-layer time includes further streaming. Reload uses the same browser context. Imagery and terrain requests depend on external services.

```sh
node scripts/bake-vegetation.mjs --check
node scripts/bake-vegetation.mjs --cinematic --check
npm test
npm run build
node scripts/babylon-land-detail-check.mjs --build=dist --output=tmp/cinematic-depth/after
node scripts/babylon-flight-smoke.mjs --atmosphere=cinematic
node scripts/babylon-bjorli-compare.mjs depth-base1 tmp/cinematic-depth/baseline 35 atmosphere=cinematic --terrain --timing-only --normal
node scripts/babylon-bjorli-compare.mjs depth-new1 dist 35 atmosphere=cinematic --terrain --timing-only --normal --trace-tiles
node scripts/babylon-bjorli-compare.mjs depth-base2 tmp/cinematic-depth/baseline 35 atmosphere=cinematic --terrain --timing-only --normal
node scripts/babylon-bjorli-compare.mjs depth-new2 dist 35 atmosphere=cinematic --terrain --timing-only --normal
node scripts/babylon-bjorli-compare.mjs depth-fixed-base tmp/cinematic-depth/baseline 18 atmosphere=cinematic --terrain --timing-only --fixed
node scripts/babylon-bjorli-compare.mjs depth-fixed-new dist 18 atmosphere=cinematic --terrain --timing-only --fixed
```

### Matched camera observations

All six views had seven resident imagery levels, no fallback tiles, matching output and cloud sizes, and settled vegetation. The comparison uses the same crop coordinates as the preceding review. Marsh detail uses x = 1650–1969 and y = 1080–1279 in the approach view. Local edge strength is the average absolute difference in display luma between adjacent pixels along both axes. It responds to noise as well as detail.

| Observation | Previous | Updated |
| --- | ---: | ---: |
| Valley tree triangles | 588,740 | 586,292 |
| Woodland tree triangles | 2,483,224 | 2,545,892 |
| Woodland batches | 39 | 38 |
| Forest edge ground groups | 13,522 | 11,466 |
| Forest edge total vegetation triangles | 2,728,186 | 2,798,034 |
| Marsh edge strength | 1.04 | 1.13 |
| Approach verge brightness step | 1.3 | 1.3 |
| Canopy brightness spread | 36.7 | 36.7 |
| Ridge centre edge strength | 4.09 | 4.11 |

In the valley view all three patches still used 64 segments, and the zoomed ridge used 128 in both versions. That camera pair shows changes to shading only. The 1,601 × 1,601 DTM10 raster spans 16 km. Maximum sampled deviations at the three visible insets were 0.19, 0.24 and 1.11 m. Of 169 candidate insets at z15 with odd x indices 17123–17147 and odd y indices 9083–9107, seven exceeded the 1.25 m criterion. Only eligible central patches can actually refine.

### Moving flights on Chrome WebGPU

| Metric | Previous 1 | Previous 2 | Updated 1 | Updated 2 |
| --- | ---: | ---: | ---: | ---: |
| First load (s) | 16.51 | 24.53 | 24.91 | 23.96 |
| All seven terrain layers (s) | 27.79 | 52.99 | 51.80 | 52.56 |
| Reload (s) | 8.98 | 10.79 | 10.87 | 11.59 |
| All layers on reload (s) | 23.90 | 32.73 | 32.37 | 33.42 |
| Average FPS | 44.2 | 32.6 | 33.4 | 32.3 |
| Slowest 1% FPS | 16.3 | 13.3 | 12.9 | 11.2 |
| 95th percentile frame (ms) | 33.4 | 50.0 | 50.0 | 50.0 |
| Frames over 50 ms | 13 | 48 | 41 | 48 |
| Longest frame (ms) | 133.3 | 100.0 | 100.0 | 183.2 |
| Minimum scenery width (px) | 1598 | 1100 | 1320 | 1320 |
| Minimum cloud width (px) | 1417 | 374 | 494 | 494 |

Each column is a separate flight. Tile delivery, system load and adaptive cloud resolution can change between runs.

The adaptive order was previous 1, updated 1, previous 2, updated 2. Updated 1 logged HTTP response counts during troubleshooting. Both versions completed two 35-second cockpit samples after settling for six seconds. The first baseline was much faster than its repeat. Across the two runs per version, mean FPS was 38.4 versus 32.9 and first load was 20.52 versus 24.43 seconds. In the consecutive untraced second pair, the new build completed all layers 0.44 seconds earlier and delivered 0.3 fewer FPS. On that pair the minimum scenery width increased from 1,100 to 1,320 pixels. Neither updated run reached the still camera's 1,730 pixel scenery width. There is no demonstrated speedup. The measurements include scheduling, adaptive quality and live network delivery.

### Fixed-size flight check

The 18-second diagnostic used High trees, Low cloud quality, 1,920 × 1,080 scenery and 653 × 367 clouds with profiling on. The first baseline averaged 29.9 FPS versus 27.2 updated, with 10.9 versus 10.7 FPS for the slowest 1% and 25 versus 51 frames over 50 ms. The 95th percentile rose from 50.0 to 66.6 ms. Approximate CPU time inside the combined landscape and cloud target went from 2.74 to 3.01 ms per frame, computed from the difference between cumulative profiler samples at the start and end. Other stages also slowed, including opaque cockpit rendering from 6.30 to 6.71 ms. The whole-frame GPU timer reported unavailable. Only some cloud render targets returned asynchronous samples on the new build. No isolated terrain or forest GPU time is asserted.

A later repeat of the archived build using the same fixed options (`depth-fixed-base2`) took 25.50 s to ready and 58.24 s to seven layers, close to 26.15 s and 58.65 s on the updated build. The repeat averaged 27.8 FPS, 10.6 FPS for the slowest 1%, a 50.1 ms 95th percentile and 40 frames over 50 ms. The updated flight still had more long frames. The original baseline was recorded earlier in the session, so attributing the full difference to this patch would overstate the evidence.

### Verification and limitations

The production build, both atlas checks, 1,174 Node tests and the Chrome WebGPU Cinematic flight smoke check passed. The four targeted land tests passed again after adding shader assertions. The incremental atlas upload matched all pixels of the 2,560 × 2,560 reference. One initial fixed run exhausted available disk space. Two smoke attempts failed at departure and one moving test timed out on imagery. The recorded results use completed flights only. All seven timed flights reported zero fallback tiles during sampling. Chrome timings use requestAnimationFrame intervals. They do not establish a reproducible performance gain.

Visual comparisons are limited to the six matched midday cameras. Nearby trees still have visible trunk repetition, distant stands retain a regular texture, and smooth snow margins remain limited by the source photograph and terrain. These checks do not measure shimmer, low-sun self-shadowing, or parity with another simulator.

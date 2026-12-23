# M37 · Norwegian mountain daylight

## Calibration

Flights and Terrain Explorer launched from Bjorli use the same daylight correction throughout the regional scenery. Append `&scenery37=0` before loading to review M36. The older `&scenery36=0` bypasses both passes. Other airfields and the vegetation and water editors retain their previous paths.

The [July Romsdalseggen photographs by Ivar Hagendoorn](https://www.ivarhagendoorn.com/photos/romsdalseggen/) show warm neutral rock, green fields and progressively cooler overlapping ridges. The [broken cloud view towards the fjord](https://stunningoutdoors.com/wp-content/uploads/2018/08/75A7418.jpg) shows bright local sunlight beside much darker sheltered slopes. These are visual guides. The existing Bjorli landing photograph samples in [sky-colour.js](../src/rendering/clouds/sky-colour.js) give three additional display colour guides, RGB (104,150,202), (134,175,218) and (170,197,221). Camera angles, exposure, image processing and weather differ. The goal is the direction and relative strength of the colour changes. Absolute radiance cannot be inferred from these photographs. No photo data is packaged.

- Above the low aerosol layer the clear sky becomes bluer away from the sun. The correction grows smoothly from sea level to 1,800 m MSL, retaining the shared horizon, solar disc and forward scattering.
- The existing ridge mask and sun incidence separate direct light from shade. Terrain and trees share a small visibility-dependent contrast gain. A stronger warm and cool separation follows the elevation of the receiving surface between 650 and 1,750 m MSL, fading as the sun lowers or cloud cover increases. These heights are visual approximations of a mixed layer. They do not change contact terrain or atmospheric relief.
- Cloud shadows use up to 92% of the existing atlas attenuation on world surfaces, previously 86%. Scattered light along clear elevated sightlines is reduced according to the molecular fraction, mean path height and sun angle. The change fades between 6 and 22 km and leaves the underlying extinction law intact.
- The changes reuse the existing samples, shadow maps and uniforms. There are no new passes or changes to cloud density, simulation weather, flight physics, aircraft materials, scenery assets, vegetation generation or quality budgets.

## Verification

Use unique build and capture labels for new comparisons. Keep browser runs sequential. The M37 flag isolates the survey and route images from the M36 archive.

```sh
npm run test:foundation
node scripts/m3-verify.mjs
npm run build -- --outDir tmp/m37/production
node scripts/m27-visual.mjs tmp/m37/production m37
node scripts/m27-compare.mjs m37
node scripts/m35-forest.mjs m37
node scripts/m35-compare.mjs m37
node scripts/m36-views.mjs control --m37
node scripts/m36-views.mjs candidate --m37
node scripts/m37-compare.mjs candidate
FLIGHTLINE_BUILD_DIR=tmp/m37/production FLIGHTLINE_SMOKE_DIR=tmp/m37/flight npm run test:flight-webgpu
node scripts/m36-route.mjs --m37
```

The survey uses the [M36 camera](m36-atmosphere.md) over Romsdalen at 2,000 m MSL, heading 331°, pitch −7°. It records 240 browser frame intervals after 30 warmup frames in each paused view. The comparison checks camera rows, browser, profile and cloud resolution. It averages two patches of open sky in display RGB and computes the ratio of mean linearised sRGB luminance on two neighbouring rock faces in Explorer. The two faces differ in material and angle. This ratio describes the rendered scene, not a physical measurement of the light sources. Moving clouds can affect these samples.

The separate accelerated route requires the existing M36 2,300 m start track and archived weather JSON. It drives a level inspection camera through one second of recorded motion per frame. The navigation display can show POSITION LOST during inspection. The production smoke check exercises the running flight model separately.

## First calibration results

The first uniform change made fjord reflections too dark and increased close forest contrast. Four M27 views exceeded the existing colour or detail tolerances. The final pass scales the changes with elevation, air density and viewing direction. All six production M27 views passed unchanged, with seven terrain levels, mean patch differences of 2.10–4.63, p95 of 6–14 and detail ratios of 1.038–1.112. The SHA-256 checks of the original M27 and M35 manifests passed.

The same local MacBook Air as M36 was on AC with the lid open. Chrome 159.0.8154.108 used WebGPU, 1440 × 900, standard atmosphere and a 720 × 450 cloud resolve. Frame intervals are median / p95 in ms. The refresh limit obscures small GPU execution time differences.

| View | M36 | M37 | Upper sky RGB, M36 → M37 | Lower sky RGB, M36 → M37 |
| --- | --- | --- | --- | --- |
| Explorer | 16.7 / 16.7 | 16.7 / 16.7 | 129,162,202 → 112,152,204 | 157,181,210 → 147,176,211 |
| AS 33 Me cockpit | 16.7 / 16.8 | 16.7 / 16.8 | 125,158,199 → 109,149,200 | 151,176,206 → 142,171,207 |

All four sky samples moved closer to the corresponding Bjorli guides. Explorer rock face luminance ratio increased from 4.25 to 5.07. The local slider at `tmp/m37/candidate/compare.html` displays the original capture pairs. The 584 foundation checks passed without skips, including the new daylight tests. The archived M3 wind and bitmap checks also passed.

Both M35 views kept 142,692 instances and 845,498 triangles at rest. The initial 1100 × 700 Explorer run exceeded the frame limit at 16.7 / 33.4 ms. All its other checks and every cockpit check passed. An isolated repeat with label `m37-repeat` passed all checks in both cameras at 16.7 / 16.8 ms. Refresh work was 3.6 / 3.7 ms in Explorer and 3.2 / 3.7 ms in the cockpit. The largest single-frame instance loss in the moving repeat was below 0.46%. The initial timing outlier remains unexplained. The development server also emitted the existing public-directory JSON import warnings.

The production AS 33 Me WebGPU flight passed with zero changed pixels in the atlas check. The accelerated Bjorli–Molde replay covered 80.31 km, all 2,396 positions and 160 historical weather updates with all seven terrain levels active, 5,744 loads, zero failed loads and no reported browser errors. Median / p95 was 16.7 / 33.3 ms, matching the M36 replay. These accelerated intervals do not measure real-time cross-country performance.

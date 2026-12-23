# M44 · Sunlight and shadow in Romsdalen

The first M44 pass targets the distinction between direct sunlight, cool sheltered slopes and moving patches of cloud shadow in a mountain landscape. MSFS 2024 is a qualitative visual reference. The renderer uses RidgeWings' own solar direction, irradiance probe, cloud transmission atlas and terrain height field. No assets were imported.

Both the Bjorli cockpit and Terrain Explorer select this profile at page load. Append `&scenery44=0` and reload for the completed M43 appearance. The older lighting comparisons retain their original settings.

## Lighting model

- After each probe update the lighting rig shifts some diffuse power to the direct beam. The maximum transfer coefficient is 0.52 for the standard rig and 0.17 for the cinematic rig, which already redistributes some light. Visibility, sun elevation and direct transmission taper the effect. The weighted sum of beam and sky on an unobstructed horizontal receiver is conserved. Inclined slopes, shadows and specular highlights will change. This is an artistic approximation to the angular light distribution.
- The standard forest shader now follows the weather's direct and diffuse factors, with the same gain as the ground. The cinematic canopy keeps its existing occlusion. The cabin weather input, tree instances, LOD settings, terrain data and exposure controls are unchanged.
- The two existing cloud cascades retain their filtering and borders. A monotonic quadratic response on filtered transmission increases contrast at intermediate optical depth. It preserves clear air. The elevation weight fades from 0.02 to 0.21 in the vertical component of the solar unit vector. Cloud shadows follow the wind-driven cloud field without extra samples.
- The ridge pass retains the DEM sweep and distance-dependent solar penumbra. The comparison centre uses 1.25 times the local height bias instead of 1.8. A fully blocked ridge transmits no direct light, so terrain and trees can skip the cloud lookup there. Diffuse illumination remains. The coarse height grid can still miss narrow outcrops. Time of day and cloud motion follow the existing simulator clocks.

## Verification

Use Node 22 and run `node --test tests/m{36,37,38,39,40,41,42,43,44}-*.test.mjs tests/babylon-{cloud*,sky,ridge-light,cinematic-*,scenery-shadows}.test.mjs tests/m19-ridge.test.mjs tests/daylight-lighting-trial.test.mjs` in zsh or Bash. Build with `npm run build -- --outDir tmp/m44/production`.

The local Vite diagnostic adapted from the M36 view protocol uses 62.2716° N, 8.1372° E, heading 331°, 409 m above the sampled terrain. Pitch is estimated at −7°. The supplied image does not establish weather or date. The comparison includes default conditions, 14:00 broken cloud and 20:00 evening light on 21 June. A separate higher viewpoint was excluded from the slider because the advanced cloud field enveloped the camera. The local slider is in `tmp/m44/compare.html`. Timing uses one Chrome WebGPU session at a time and a fixed cloud clock. Each interval consists of 30 warm-up and 126 measured frames. Moving views advance 0.26 m west and 0.48 m north per frame. The fixed and translating camera tests are short render checks, not full flight benchmarks.

### Isolated results

Chrome 159.0.8154.113, Apple M5, 1440 × 900, standard atmosphere, cinematic clouds, scale 1, 720 × 450 history, 180 × 113 march. GPU timestamps enabled. The local comparison used `node tmp/m44/inspect.mjs beam --crowns explorer` and `node tmp/m44/inspect.mjs beam --crowns flight` in separate sessions. Use label `before` for the M43 control. The slider includes two M44 images 120 simulated seconds apart at fixed sun and camera, captured outside timing. The cloud shadow visibly shifts across the right hillside.

| Camera | Median ms M43 → M44 | p95 ms M43 → M44 | Frames over 25 ms M43 → M44 |
| --- | --- | --- | --- |
| Explorer fixed | 16.7 → 16.7 | 33.4 → 16.8 | 24 → 0 |
| Explorer translating | 16.7 → 16.7 | 33.4 → 33.3 | 26 → 12 |
| Cockpit fixed | 16.7 → 16.7 | 33.4 → 33.4 | 56 → 29 |
| Cockpit translating | 16.7 → 16.7 | 33.4 → 33.4 | 50 → 44 |

An earlier cockpit trial before the fully occluded shortcut reached a 33.2 ms translating median. A repeat and the final version both measured 16.7 ms. Individual pass times vary between runs. For example, the Explorer outdoor pass median went from 4.39 to 5.57 ms and cockpit translating from 6.03 to 5.34 ms. These short samples establish no sustained speedup or universal performance guarantee. Both final browser checks completed without reported shader errors. All 115 focused tests passed. SHA-256 checks matched the starting M27 and M35 manifests.

## High-altitude light and the distant horizon

The completion pass starts from the M44 lighting above. Add `&valleyAir=0` to compare with opening M44. The older `&scenery44=0` switch still restores the preceding M43 lighting. The visual reference is the combination of grazing sunlight, layered mountain ranges and sky in MSFS 2024. This is a qualitative target. The simulator uses its own elevation and lighting data.

The original standard-profile outer DEM used a blue unlit material. Beyond the photographic rings, the Bjorli profile now uses the existing elevation and treeline tint, directional lighting, stitched edge strips and 72 m overlap allowance from the cinematic horizon. The near terrain budget and atmospheric tier stay independent. The DEM, flight contact surface, vegetation placement and source imagery are unchanged. The rock and snow colours are synthetic elevation bands, not seasonal observations.

The direct beam warms at low elevation, tapering under extensive cloud and disappearing at high sun or below the horizon. Diffuse and specular beam colours stay together and preserve linear luminance. Atmospheric scattering uses the existing aerosol column and forward direction to warm sunward valleys. From 14 to 68 km, optical depth governs a gradual blend toward the sky's horizon tint. The near-horizontal sky eases toward that same tint at grazing angles. This adds no atmospheric texture fetches or extra render passes. The lit terrain material can cost more on the outer ring.

For focused checks extend the command above with `tests/{babylon-aerial-perspective,babylon-sun-optics,bjorli-horizon,gameplay-cloud-horizon,terrain-clipmap}.test.mjs`. The M43 shader comparison pins `scenery44=0` to isolate the original feature. Use `npm run build -- --outDir tmp/m44finish/production` for the build.

The local browser comparison uses `tmp/m44finish/inspect.mjs` with labels `before` and `final`, then `--crowns explorer` or `--crowns flight`. The main view is over Romsdalen at approximately 3,124 m MSL, heading 331°, pitch −6°. This is a representative high-altitude view. The supplied external-camera screenshot has no exact pose. In the local slider `tmp/m44finish/compare.html`, the two cameras, day, evening and ridge views share the same pinned clock across versions. Terrain streaming may vary.

For the cross-country check the source scripts are `node scripts/m31-cross-country.mjs --circle --msl=2300 --m42` and `node scripts/m36-route.mjs --m42=final`. Copies in `tmp/m44finish/` isolate artifacts and use the control URL above. The M42 argument selects full terrain and leaves current lighting enabled. The AS 33 Me starts airborne over Bjorli at 2,300 m MSL, circles three times for a 122 m gain and finishes within 500 m of Molde at 1,066 m MSL. The 80.31 km track took 287,398 JSBSim steps at 120 Hz, or 39 minutes 55 seconds. It uses archived 11 June 2026 MET Norway and Frost weather. No landing is attempted. The accelerated WebGPU replay advances one simulated second per rendered pose. The five settled images are outside timing.

### Completion results

Chrome 159.0.8154.113 WebGPU, Apple M5, 1440 × 900, standard atmosphere, cinematic clouds and 720 × 450 history, single rendering window. Fixed and moving high-altitude checks in both cameras measured the same 16.7 ms median and 33.4 ms p95 before and after. The photos show improved shading of the far ridges. A pale haze line remains visible at some elevations. The horizon is still limited by DEM resolution.

| Accelerated cockpit replay | Median | p95 | p99 | Peak | Over 25 ms | Over 40 ms |
| --- | --- | --- | --- | --- | --- | --- |
| Opening M44 | 16.7 ms | 16.8 ms | 33.3 ms | 66.6 ms | 33 | 3 |
| Completed M44 | 16.7 ms | 16.8 ms | 33.4 ms | 50.1 ms | 63 | 5 |

Both replays completed 2,396 poses, applied all 160 weather fields and retained seven terrain levels. No reported browser errors or failed terrain loads. The revised replay had more late frames and a lower peak. These single runs with variable streaming load do not establish identical tail latency. The build and 129 focused checks passed. Both frozen manifest hashes matched the start of the task.

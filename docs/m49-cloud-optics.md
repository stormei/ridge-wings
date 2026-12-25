# M49 · Cumulus lighting and alpine terrain

On the Bjorli flight and Explorer pages, use **Soaring weather**. Append `&scenery49=0` to compare M48 lighting with the same terrain. The separate Takram Vanilla density and cloud lighting comparison is unchanged. All modes share the clear sky. The visual references were the [Norway flight](https://youtu.be/F-7i6U45bZQ?t=191) and the [Takram Vanilla sky](https://takram-design-engineering.github.io/three-geospatial/?path=/story/clouds-clouds--vanilla). The references informed the transition between illuminated towers and shaded interiors. No new artwork or third-party assets were added.

## Rendering

The visible cloud pass maps the existing signed billow detail through a smooth curve to separate creases from bright protrusions. Its weight follows solar transmission, with a small residual for shaded edges. The input already fades with distance, pixel footprint and cloud cover. The main and reflected views estimate light returning from adjacent droplets from the existing broad scattering order. With transmission T, the additional fill is strongest at intermediate optical depth and falls to zero at either end through T × (1 − T). This is an approximation. No extra volume lookup, sun ray, render pass or resolution change is used.

The density shader and the solar transmittance used for shadows are unchanged. The implementation does not move clouds, change condensation, steer lift or supply a new feedback signal to the atmospheric solver. The same thermal remains underneath the same simulated cap. The visible shape can read differently because of the lighting. Very close features still depend on the existing volume and reconstruction resolution.

The supplied Norwegian summer photograph was a visual reference for directional sky colour and the blue-grey shaded pockets on the distant cumulus. The clear daytime sky deepens away from the sun and brightens on the sunward side. The cloud colour approaches blue airlight over 3.6–16 km near the horizon, with less influence on sunlit whites. These are display adjustments. The shared solar irradiance and the air model remain unchanged. The photograph has no matching simulated exposure or weather data, so this is a qualitative comparison.

## Terrain rollback

Flight and Explorer now use the original photographic surface without the M45 procedural snow and ice treatment or the M46 seasonal snow, glacier atlas and crevasse overlays. The M45 rock scale and joint definition remain. The Explorer ice presets and seasonal date field were removed. The flight weather date and cloud selector are still available. The original aerial photographs can show real snow or glaciers. No source imagery has been painted over. The separate landing-page cinematic and the atmospheric land-cover classes are unchanged.

## Checks

Run `node --test tests/m49-cloud-optics.test.mjs tests/m48-parcel-clouds.test.mjs tests/m47-*.test.mjs tests/m45-alpine.test.mjs tests/thermal-*.test.mjs tests/soaring-weather.test.mjs` and `npm run build -- --outDir tmp/m49/build`. The M49 check compares generated WGSL across all four atmosphere tiers, including the unchanged density shader, solar sampling, opacity integration and the alternate Takram profile. The M45 checks retain the rock gradient and sample-count assertions and check that no snow pass is generated.

## Opening results before the summer photograph adjustment

The 197 focused checks and production build passed. File hashes matched the pre-edit atmosphere modules and thermal guide (23 files) and the frozen M27 and M35 benchmarks. No request for the retired ice raster was seen at the Bjorli valley, crown, dense-cloud or Galdhøpiggen views.

Local Chrome 159 WebGPU on Apple M5 used a 1440 × 900 viewport, standard atmosphere, cinematic cloud quality and 720 × 450 cloud buffer. Both variants used the restored terrain to isolate cloud lighting. The local Vite harness pinned cloud time and reused the same camera and weather settings. It ran the Explorer cloud clock in the paused cockpit view. Each timing window recorded 126 frame intervals after warm-up.

| View | Median before / after (ms) | p95 before / after (ms) |
| --- | --- | --- |
| Explorer valley | 16.7 / 16.7 | 16.8 / 16.8 |
| Explorer near cloud | 16.7 / 16.7 | 16.8 / 16.7 |
| Cockpit valley | 16.7 / 16.7 | 33.4 / 33.4 |
| Cockpit near cloud | 16.7 / 16.7 | 33.4 / 33.4 |

An earlier tuning run showed 33.4 ms p95 in the Explorer valley. The final revision did not reproduce it. These are short fixed-camera checks. They cannot establish sustained cross-country performance or pilot response. The brightest crowns retain some softness, especially when viewed up close.


Comparing the two cloud shaders on the same frames before the summer adjustment measured 1.70 ms for each in the cockpit valley and 2.23 ms for each near cloud. This paired run has an extra offscreen pass and is separate from the frame pacing samples.

## Norwegian summer sky check

The final comparison included a separate Moldefjord view looking southeast at 24 percent cover. The direction, viewpoint and weather were chosen for a visual comparison and do not reconstruct the location in the photograph. The six local comparisons cover valley, crown and dense-cloud views from both cameras.

After the photo adjustment the cockpit median / p95 remained 16.7 / 33.4 ms in both windows. Explorer held the 16.7 ms median, while the first run of this revision had 33.4 ms p95 in both windows compared with 16.8 ms in the control. Both the landscape and cloud passes were slower in that window.

The repeat Explorer windows measured 16.7 ms median with 16.7 / 16.8 ms p95 (valley / near). A separate same-frame Explorer comparison measured the M48 / M49 cloud pass at 1.77 / 1.90 ms in the valley and 2.03 / 2.10 ms near cloud. This is a small additional GPU cost despite unchanged sample counts. There was no sustained median frame-time change in these inspections. The paired run compares cloud shaders and shares the same sky and scene. It is not a frame-rate test.

## M49 summer sky finish

Append `&summerSky=0` to the Bjorli page for the opening M49 optics. The updated clear-sky gradient reaches blue lower in the sky, with stronger colour across the sun and a lighter cyan on the sunward side. The reference is the supplied Norwegian summer photograph. The image was neither imported nor used as a texture. This is a daylight appearance match with unknown camera exposure and different weather.

The colour resolve gives nearby cumulus rims more definition and keeps more translucent coverage on distant rims. It uses the existing four neighbours to recover light contrast within dense lobes. Both colour and coverage remain bounded by the local samples. The shadow resolve, parcel field, cloud march and thermal guide are unchanged. The valley shader uses the existing optical column and ridge mask to reduce airlight between intermediate ridges and lift it along longer paths. The correction fades near terrain, at low sun and in opaque haze. No extra texture reads, render passes or ray steps were added.

Run `node scripts/m48-visual-flight.mjs` for the accelerated 120 Hz AS 33 Me test. With strong convection, 48% coverage, 4 m/s wind from 140° and a nominal 2,333 m MSL cloud base, the flight began airborne at 2,280 m MSL and reached the 500 m Molde target radius at 434 m MSL. The sampled horizontal track covered 86.7 km in 2,375.85 simulated seconds. Minimum recorded clearance was 432 m. The pilot followed valley waypoints and picked targets using intermittent WebGPU sky images, estimated base and wind. The first attempt gained 58 m in two turns. Each of three later attempts lost 22 m before breaking off. Pixel-based choices can change with the optics even when the physics is identical. This run checks visual cue use and route completion. It does not establish reliable lift prediction, continuous frame pacing or landing performance.

### Matched preview results

Chrome 159.0.8154.113 on Apple M5, WebGPU, 1440 × 900, standard atmosphere, cinematic clouds at 720 × 450. Each fixed camera window measured 126 frame intervals after 30 warmup frames. Times in ms are opening M49 → updated M49.

| View | Median | p95 | Cumulus motion GPU median |
| --- | --- | --- | --- |
| Cockpit valley | 33.3 → 33.3 | 49.9 → 33.4 | 2.42 → 2.56 |
| Cockpit near cloud | 33.3 → 33.3 | 49.9 → 33.4 | 3.67 → 3.54 |
| Explorer valley | 16.7 → 16.7 | 33.4 → 33.4 | 2.62 → 2.62 |
| Explorer near cloud | 33.2 → 16.8 | 33.4 → 33.4 | 2.95 → 2.95 |

No median or p95 frame regression in these short windows. GPU pass timings varied in both directions. Refresh cadence and streaming affect the measurements, so the Explorer median shift is insufficient evidence of a speedup. The Moldefjord captures differ in foreground terrain residency. Compare the sky and distant layers there. The close crown view still has a pointed silhouette in both versions. The edge filter makes a small change to local contrast and leaves the volume geometry alone.

All 198 focused checks passed. SHA-256 matched the pre-finishing atmosphere and thermal guide files and the frozen M27 and M35 benchmark files.

# Mountain daylight in Bjorli

The visual goal is the separation of sunlit cloud towers, shaded valley walls and layers of distant ridges seen in mountain flight photography and MSFS 2024 imagery. This is a subjective rendering adjustment. No external textures, geometry, simulator assets or measured reference colours are used.

The page-load profile covers flight and Terrain Explorer. Append `&scenery43=0` to a Bjorli URL to compare the previous appearance. Earlier atmosphere and rock comparison switches also disable this pass. Reload between variants.

- The existing daylight, visibility and solar masks control a deeper blue away from the sun. The directional correction vanishes along the solar axis and at the horizon. It changes sky radiance only.
- Eye and reflection rays use a smooth contrast curve on the existing estimate of sunlight escaping the cloud. Broken clouds receive cooler occluded fill and warmer bright faces. The extra contrast fades under a closed deck or low sun. Cloud distribution, density, temporal filtering and ray counts stay fixed.
- Terrain and trees use the existing ridge visibility, local aspect and daylight contrast. The direct and shaded colours differ more when the sky is clear. Resolved rock joints receive 28% more local albedo modulation within the existing exposure and distance masks. Geometry, terrain data, forest placement and streaming are unchanged.

## Checks

Run `node --test tests/m{36,37,38,39,40,41,42,43}-*.test.mjs tests/babylon-cloud*.test.mjs tests/babylon-sky.test.mjs` and `npm run build -- --outDir tmp/ridge-light/production`. For visual checks use the six poses in `scripts/m36-views.mjs` with `--crowns`, pin the same camera and cloud clock, and allow the valley imagery to settle before comparing. The local Vite harness in `tmp/ridge-light/inspect.mjs` splits Chrome launches by camera and the local slider in `tmp/ridge-light/compare.html` compares captures. Ground streaming and individual cloud samples can vary between launches. Short inspection windows do not establish sustained performance or visual parity with a commercial simulator.

Chrome 159.0.8154.113 on Apple M5, WebGPU at 1440 × 900 and scale 1, cinematic clouds with 720 × 450 history and 180 × 113 march. Initial terrain readiness timeouts were retried with separate browser launches. Both successful camera checks rendered all six views without reported shader errors. In the 126-frame moving samples, original and revised medians were 16.7 ms. Both Explorer p95 values were 16.8 ms and both cockpit p95 values were 33.4 ms. These are local measurements with a pinned cloud clock. The shaded cliff lighting changed more visibly than the broad cloud bases, which can still appear level and repetitive.

## Completed M43

The visual reference is [Microsoft’s MSFS 2024 overview](https://www.flightsimulator.com/msfs2024-preorder-now-available/), particularly the combination of cloud lighting and terrain depth. This comparison is qualitative. The changes use RidgeWings’ existing data and shaders.

Append `&mountainStructure=0` to isolate the opening M43 daylight treatment. The full `&scenery43=0` comparison still disables both stages.

- Broken low clouds use a stronger but monotonic height remap. Stronger cores rise and weaker shoulders subside within the same layer. At standard quality the existing 3D cloud field raises weak pockets near the base. The higher tiers reuse their existing underside masks. The eye, reflections and sunlight use the same density function. No new noise samples or march steps were added. The visual shell does not adjust the simulated condensation altitude or lift.
- The haze adjustment uses the existing optical depth and mean ray height. Clear high paths retain more contrast while low sightlines across a thicker aerosol column pick up more scattered light. The correction fades out in opaque air and stays off the first 1.8 km.
- Alpine faces gain broad mineral contrast between 3.2 and 19 km, strongest from 8.1 to 12.5 km. This uses filtered stone and lithology with the existing projected footprint cutoff. It changes no elevations or silhouettes. Small cracks, vegetation placement and terrain admission are unchanged.

For the cross-country test use `node scripts/m31-cross-country.mjs --circle --msl=2300 --m42` followed by `node scripts/m36-route.mjs --m42=final`. The M42 argument selects full terrain and leaves M43 at its page default. The isolated runs under `tmp/m43finish/` redirect output and use `mountainStructure=0` for the control. Compare the same route with the same archived MET Norway and Frost fields from 11 June 2026. The AS 33 Me starts airborne at 2,300 m MSL, gains 122 m over three thermal turns and finishes within 500 m of Molde at 1,066 m MSL. JSBSim advances 287,398 steps at 120 Hz. The cockpit replay displays one pose per simulated second, accelerated, with five settled images outside the timing window. This is a streaming stress test, not a real-time endurance or landing test.

### Verification and timing limitation

The 84 focused checks passed. The production build used `npm run build -- --outDir tmp/m43finish/production`. Chrome 159.0.8154.113 on Apple M5 rendered the 1440 × 900 Explorer and cockpit views with cinematic clouds and 720 × 450 history. The comparison at `tmp/m43finish/compare.html` contains six views per camera in each version plus the five route stops. All four accelerated route runs completed 2,396 poses and 160 weather updates with seven terrain levels and no reported terrain failures or browser errors. SHA-256 checks of the M27 visual and M35 forest manifests matched their pre-edit values.

The user reported running the simulator concurrently during benchmarking. Discard these timings for performance acceptance. Original route medians ranged from 16.7 to 33.3 ms and revised medians were 33.3 ms. In the reverse-order repeat both runs had a 66.7 ms p95. These measurements cannot establish a regression or parity. A clean comparison requires a single rendering window, the same track and settings, both launch orders, and separate fixed and moving views. No performance baseline was updated.

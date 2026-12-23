# Sea and sky blending

## Rendering

The ocean used to stop at the camera's clipping plane with a different colour from the adjacent sky. This was visible even after the [four-frame shimmer fix](horizon-stability.md). In the first experiment the water sampled the full sky calculation. It removed the step but repeated the bright upper sky below horizontal, leaving a pale stripe.

The final shader shares the directional horizon tint, low-angle sky colour and solar disc and halo between the water and the sky. Only scenes with the marine surface enable the lower sky adjustment. The haze reaches its horizon colour with zero slope at horizontal and the original sky calculation resumes above about 2.3°. The upper sky, cloud composite, depth, geometry, lake and river shaders, and four-phase landscape sampling are unchanged.

The ocean's existing air and reflection calculation gives way to that shared colour over a short angular interval. The blend uses inverse distance because depression angle over a level plane is approximately proportional to inverse range. The end is 90% of the nearer of the far clip and an approximate geometric horizon, using a 6,371 km radius and a 2 m eye-height floor. At 2,000 m MSL with an 80 km far clip the transition starts around 37 km and ends at 72 km. The width is tuned to about 1.5° with a 100 m height floor for the width calculation to protect nearby wave detail at very low altitude. These are rendering approximations. The simulation's terrain and water surfaces remain in the same local coordinate frame.

Existing sky parameters feed the water shader. There are no additional texture fetches, passes or render targets. The extra work is uniform updates and arithmetic. The fade retains solid depth so that islands can still occlude the water and clouds can appear in front.

## Checks

The AS 33 Me survey uses Chrome 159.0.8154.108 on an Apple M5 MacBook Air with AC power and the lid open. Both Terrain Explorer and cockpit inspection use WebGPU, standard atmosphere, 1440 × 900 output and 720 × 450 clouds. The camera looks northwest at −7° pitch. The Molde pose matches the previous route endpoint to within one metre. Open water is sampled at three heights near the edge of the Bjorli region.

The metric is the largest brightness difference between adjacent rows of a clear strip at the horizon, in 8-bit display levels. Each row averages 450 pixels in two windows away from the panel and yaw string. A second check measures any rebound in brightness below a darker row to catch a bright band. The limits of 1.5 levels for the step and 2 for the rebound apply to these specific daylight views. They do not alter the M27 or M35 thresholds.

| View | Explorer before → after | Cockpit before → after |
| --- | ---: | ---: |
| Molde arrival, 1,066 m | 10.63 → 0.47 | 4.99 → 0.45 |
| Open sea, 300 m | 3.31 → 0.73 | 1.74 → 0.46 |
| Open sea, 2,000 m | 17.76 → 0.56 | 8.68 → 0.53 |
| Open sea, 3,700 m | 23.17 → 0.67 | 11.90 → 0.53 |

The initial corrected captures showed a maximum brightness rebound of 0.01 levels. The prototype that repeated the full sky below horizontal reached 17.04. The comparison slider in local `tmp/sea-blend/compare.html` pairs the original captures with the final shader. These images share camera poses. Clouds, streaming and vegetation can differ between runs.

All six production M27 views passed, with mean colour differences of 2.13–4.63 and detail ratios of 1.022–1.114. The build, water type check and all 587 foundation tests passed.

## Timing and stability

The Romsdalen survey returned 16.7 ms median and 16.7 ms p95 in both views with 720 × 450 clouds. The M37 colour check passed. The native flicker check found 3.0 / 6.4 large changes per frame in stationary / moving Explorer and 0.1 / 1.6 in the cockpit. All four passed. The running production WebGPU flight also passed with zero differing atlas pixels.

The first Molde camera jump had variable frame pacing. Cockpit p95 was 50 ms before and 66.7 ms after. Over the open sea at 2,000 m it was 50.1 ms before and 33.4 ms after. These are 240 browser frame intervals, sensitive to background load and streaming. They cannot isolate GPU shader cost.

The first M35 check missed the frame limit in both views. A control reran the same M35 script with a Vite transform substituting the three pre-change shader files. Median frame intervals stayed at 16.7 ms in all four cases. Explorer p95 was 49.9 ms on the original and 50.0 ms on the revised shaders. Cockpit p95 was 33.4 ms on each. Both retained 142,692 instances and 845,498 triangles at rest and passed the appearance, instance, triangle, motion and refresh checks. The slow frames also occurred without this change. The cause of the timing variability is unconfirmed.

The revised M35 repeat measured 16.7 / 33.4 ms median / p95 in each camera. Refresh p95 was 3.7 ms and the largest instance loss per frame stayed below 0.5%. The repeat passed all checks except frame timing, which exceeded the frozen 20.04 ms Explorer and 20.16 ms cockpit p95 limits. The control substituted the three original modules from ignored local storage using a copy of the M35 harness. No reference images, manifests or tolerances were changed. The dev server emitted the existing public-directory JSON import warnings.

The final coastal run waited for terrain and vegetation queues to settle. All eight views passed with a maximum step of 0.74 levels and a maximum rebound below 0.04. At Molde, Explorer measured 16.7 / 33.4 ms and cockpit measured 33.3 / 50.0 ms, matching the initial control cockpit timing. At 2,000 m over the sea, Explorer measured 16.7 / 16.7 ms and cockpit measured 16.7 / 33.4 ms. No browser or shader errors were reported.

## Reproduction

Use unique capture labels and build paths on repeat runs. Run the browser checks separately. The camera survey pauses flight physics. The production smoke test exercises the running flight model.

```sh
node --test tests/m37-sea-horizon.test.mjs tests/babylon-scenery-resolve.test.mjs tests/babylon-sky.test.mjs tests/fjord-material.test.mjs tests/inland-water-quality.test.mjs tests/river-water.test.mjs
npm run typecheck:water
npm run test:water
npm run test:foundation
npm run build -- --outDir tmp/sea-blend/production
node scripts/m27-visual.mjs tmp/sea-blend/production sea-blend
node scripts/m27-compare.mjs sea-blend
node scripts/m35-forest.mjs sea-blend
node scripts/m35-compare.mjs sea-blend
node scripts/m35-forest.mjs sea-repeat
node scripts/m35-compare.mjs sea-repeat
node scripts/m36-views.mjs sea-blend --m37
node scripts/m37-compare.mjs sea-blend
FLIGHTLINE_BUILD_DIR=tmp/sea-blend/production FLIGHTLINE_SMOKE_DIR=tmp/sea-blend/flight npm run test:flight-webgpu
node scripts/horizon-check.mjs
node scripts/sea-horizon-check.mjs settled
```

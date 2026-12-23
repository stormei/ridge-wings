# Stable distant terrain and water

## Cause and correction

The landscape samples four positions around each pixel centre. At a distant silhouette those samples sometimes alternate between sky and terrain, two ridges or sea and sky. The temporal resolve correctly rejects the incompatible depths. This exposes the four-frame pattern even with a stationary camera and no terrain loads. Holding the offset at zero removed the pattern. Re-enabling it brought the pattern back.

The landscape camera now records the actual projection offset in normalised device coordinates. Terrain, river, lake and sea vertices subtract its screen displacement using their clip-space W. The camera looks along negative Z, so removing the displacement adds the offset times W. This preserves the original off-axis projection and reverse depth. Independent cameras with no landscape offset receive zero correction.

Both Explorer and flight keep full jitter through 4.5 km of forward depth. A smooth transition reaches centred sampling at 10 km. These are visual tuning distances in the camera frame, independent of terrain rings, altitude and distance from Bjorli. The sea must match the terrain. With only the terrain corrected, a horizontal line still flashed at the water boundary.

The correction adds a two-component uniform and vertex arithmetic. It adds no render passes, targets, texture fetches or history buffers. Existing history rejection, near-field sampling, upscaling, cloud reconstruction, lighting and frozen M27 and M35 references are unchanged. Centred distant sampling trades some subpixel coverage for stability. A ridge moving across a pixel can still change that pixel. A visible, steady sea–sky boundary in clear air is a separate issue.

## Romsdalen check

Run `node scripts/horizon-check.mjs` in a separate Chrome WebGPU session. It uses the [M37 view](m37-daylight.md) at 2,000 m MSL with heading 331° and pitch −7°. After warmup, it captures 32 consecutive frames at rest and 32 advancing about 0.75 m per frame. Each frame samples 48,000 pixels in two windows between rows 330 and 409, clear of the central panel and yaw string. Readback stalls the GPU, so measure frame times separately.

The table shows the approximate number of pixels per frame whose 8-bit brightness changed by at least 8 levels. The original experiment rounded counts in the two height bands separately. Comparing consecutive frames with frames four apart distinguishes recurrent shimmer from real movement and cloud development. The regression check requires fewer than 35 changes per frame and fewer than 15 additional changes relative to the four-frame interval. These limits apply only to this view.

| View | Before | Terrain alone | Terrain and water | Four frames apart after correction |
| --- | ---: | ---: | ---: | ---: |
| Explorer, still | 742 | 202 | 5 | 8 |
| Explorer, moving | 719 | 192 | 10 | 27 |
| Cockpit, still | 101 | 6 | 1 | 2 |
| Cockpit, moving | 89 | 6 | <1 | 3 |

The automated repeat passed at both pixel ratios. At native resolution the still / moving counts were 4.4 / 8.2 in Explorer and 0 / 0.9 in the cockpit. With `--hidpi` the 720 × 450 CSS viewport at 2× kept the same 1440 × 900 output with FSR upscaling and sharpening active. Counts were 15.3 / 18.6 and 4.6 / 11.8 respectively. In all four upscaled cases the four-frame counts were higher than the consecutive counts.

## Route and performance

A fresh AS 33 Me JSBSim run at 120 Hz started at 2,300 m MSL over Bjorli with archived 11 June 2026 weather. It completed three turns in lift, gaining 122 m. The 80.31 km track took 39 min 55 s of simulated time and finished within 500 m of Molde at 1,066 m MSL. The minimum sampled clearance was 696 m. The test ends airborne.

The flight used [the M31 flight script](../scripts/m31-cross-country.mjs) with `--circle --msl=2300 --m36`, then [the route replay](../scripts/m36-route.mjs) with `--m37`. Local copies redirected the route directories to ignored `tmp/horizon-review/route-06-11-2300/` to protect previous runs. The new track and weather files matched their M36 counterparts byte for byte.

On an Apple M5 MacBook Air, lid open on AC, Chrome 159.0.8154.108 used WebGPU, standard atmosphere and 1440 × 900 output. The cockpit inspection replay advanced one recorded second per display frame. All 2,396 positions and 160 weather fields were replayed, with seven terrain levels, 5,938 loads, zero failed loads and zero reported browser errors. Median / p95 intervals were 16.7 / 16.8 ms compared with 16.7 / 33.3 ms in the prior M37 replay. Cache state, scheduling and the display refresh limit can influence these intervals. This is an accelerated graphics check. The independent production smoke test exercises the running flight model.

## Baseline checks

All six M27 production captures passed at 1280 × 800. Mean colour differences ranged from 2.08 to 4.60 and detail ratios from 1.035 to 1.116. The checks verified the local reference images and the original M27 and M35 manifest hashes were unchanged.

At 1100 × 700, both M35 views held 142,692 instances and 845,498 triangles at rest. The largest single-frame instance loss during movement was under 0.46%. Both views passed the existing refresh and frame budgets. The development server printed the existing public-directory JSON import warnings.

| Settled view | Prior M37 median / p95 | Corrected median / p95 |
| --- | ---: | ---: |
| Romsdalen Explorer | 16.7 / 16.7 ms | 16.7 / 16.8 ms |
| Romsdalen cockpit | 16.7 / 16.8 ms | 16.7 / 16.7 ms |
| M35 Explorer | 16.7 / 16.8 ms | 16.7 / 16.7 ms |
| M35 cockpit | 16.7 / 16.8 ms | 16.7 / 16.8 ms |

The prior M35 timings use the isolated M37 repeat. Both Romsdalen views used 720 × 450 clouds. The four sky RGB samples and the 5.07 sunlit-to-shaded rock luminance ratio matched the prior M37 survey. The production WebGPU flight passed with zero changed atlas pixels. All 585 foundation tests passed without skips.

## Verification commands

Use fresh candidate labels and isolated build directories on repeat runs. Keep browser jobs sequential.

```sh
node --test tests/babylon-scenery-resolve.test.mjs tests/fjord-material.test.mjs tests/inland-water-quality.test.mjs tests/river-water.test.mjs
npm run typecheck:water
npm run test:water
npm run test:foundation
npm run build -- --outDir tmp/horizon-review/production
node scripts/m27-visual.mjs tmp/horizon-review/production horizon
node scripts/m27-compare.mjs horizon
node scripts/m35-forest.mjs horizon
node scripts/m35-compare.mjs horizon
node scripts/m36-views.mjs horizon --m37
node scripts/m37-compare.mjs horizon
FLIGHTLINE_BUILD_DIR=tmp/horizon-review/production FLIGHTLINE_SMOKE_DIR=tmp/horizon-review/flight npm run test:flight-webgpu
node scripts/horizon-check.mjs
node scripts/horizon-check.mjs --hidpi
```

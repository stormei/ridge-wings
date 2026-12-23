# M36 · Romsdalen daylight and clouds

## Scope

Normal flights and Terrain Explorer launched with `location=bjorli` now share one shader variant throughout the 105 km region. The variant stays active across terrain cells and weather changes. Append `&scenery36=0` before loading the page to compare the prior rendering. Standalone editors and other launch sites keep their existing paths.

The atmospheric change is visual. It leaves flight forces, forecast sampling, weather fronts, thermal guidance, cloud street positions, solar ephemeris and the M27 and M35 references alone. It uses the existing Takram and Bruneton code and assets. No additional textures are required.

- **Cloud form** — In the standard profile, the existing volume sample now shapes the crown and the low layers fade in above a shared condensation level. Weather-dependent variation breaks up the underside. Fine erosion uses a larger spatial scale, with the advection rate adjusted in proportion. The camera, water reflections and cloud shadow map use the same density function. The higher profiles retain their existing billow generators.
- **Lighting** — The broad component of the existing sun transmission estimate modulates direct and diffuse lighting. Shaded bases receive less skylight than upper cloud. The standard march now weights depth by visible contributions instead of residual transmission and tapers contributions at its distant limit. Jitter is constrained to the interior of the entry step. Temporal clipping rejects stronger outliers. Partial Bayer blocks use the actual output dimensions.
- **Distance and colour** — In daylight the upper sky has a deeper blue away from the sun. The existing optical depth and visibility controls remain in effect. The ridge tint grows smoothly from 1.8 to 14.5 km and fades in low sun, forward glare and opaque haze. It is applied to the existing regional aerial perspective shared by landscape, forest and water. The visibility law and ground textures are unchanged.

## Reproduction

Run the browser jobs sequentially on the same machine. Use `node scripts/m36-views.mjs control` and `node scripts/m36-views.mjs candidate`. Captures and camera rows are under ignored `tmp/m36/<label>/`. The script pins the eye at −24,648 m east and −26,160 m south of Bjorli at **2,000 m MSL** (1,417 m above the airport datum), heading 331°, pitch −7°. It waits for settled terrain and vegetation, then measures 240 animation frame intervals after 30 warmup frames. Clouds can advect between runs. The inspection camera intentionally pauses the flight model.

Run `node --test tests/m36-light.test.mjs` for the variant, common cloud and shadow inputs, shader sampling budgets and aerial perspective. The M35 and M36 suites are also included in `npm run test:foundation -- --webgpu`. For frozen comparisons use [M35](m35-vegetation.md) and [M27](m27-validation.md), with separate candidate labels. Never regenerate their references during a comparison.

## Local measurements

Chrome 159.0.8154.108 on Apple M5, WebGPU at 1440 × 900 with a 720 × 450 cloud resolve, standard atmosphere profile. Values are median / p95 frame interval in milliseconds.

| Romsdalen camera | Previous | M36 |
| --- | --- | --- |
| Explorer | 16.7 / 16.7 | 16.7 / 16.7 |
| AS 33 Me cockpit | 16.7 / 16.8 | 16.7 / 16.7 |

These measurements are refresh-limited. They cannot establish equal GPU cost, performance in every weather state or long-flight frame pacing. The shader reuses the previous texture lookup and ray budgets with different arithmetic. The cloud lighting and colour curves are artistic approximations. The 2,000 m composition is a visual review target, without a matched real camera or calibrated exposure reference.

## Regression results

The production build passed all six M27 comparisons (airfield, fjord, village, inland, Sjoa and cockpit) against the original manifest. Mean patch change ranged from 1.09 to 4.38 and detail ratios from 1.025 to 1.092. All seven terrain levels loaded at each location.

Both M35 comparisons passed unmodified. Each settled view kept 142,692 submitted instances through three refreshes. The largest single-frame loss on each moving replay was under 0.45%. Median / p95 refresh work remained 3.1 / 3.7 ms. The focused checks passed 115 tests and the foundation suite passed 579 tests with zero skips. These suites overlap.

## Completion pass · cloud edges, relief and valley contrast

The Bjorli standard profile now centres cloud history clipping on the actual Bayer sample grid, including odd output dimensions. It limits history by changes in opacity as well as RGB. This keeps transparent boundaries from retaining the old outline of a dark cloud. A continuous density ramp suppresses very thin low-cloud fragments and strengthens coherent cores. This ramp precedes the shared camera, reflection and shadow extinction calculation. It has unit gain on both upper layers. A slightly stronger response to the existing third-order sun transmission separates lit cloud shoulders from sheltered cores. These changes add no ray steps, texture reads or render targets.

The terrain and tree slope tint now cools shaded faces and warms lit faces more distinctly while retaining the existing direct-light and low-sun controls. Direct cloud shadow strength on the standard path uses the same 0.86 factor as cinematic. Neither the forest instances nor the terrain materials' source textures changed. The opt-out URL still selects the pre-M36 renderer.

### Cross-country reproduction

Use the local 11 June 2026 archived forecast and historical Frost reports described in the M33 notes. The first two jobs run the automated AS 33 Me in JSBSim at 120 Hz. The pilot can see the simulated thermal core and uses normal elevator and aileron inputs. The last job replays the second flight through the cockpit renderer. Run separately from timings.

```sh
node scripts/m31-cross-country.mjs --circle --m36
node scripts/m31-cross-country.mjs --circle --msl=2300 --m36
node scripts/m36-route.mjs
```

The two diagnostic flights started at 12 UTC. Both finished inside the 500 m arrival radius of Molde Årø, with no landing attempted. Distance is accumulated horizontal travel from one-second positions.

| Start MSL | Track | Simulated time | Thermal climb over three turns | Minimum terrain clearance | Finish MSL |
| --- | --- | --- | --- | --- | --- |
| 2,100 m | 79.85 km | 39 min 59 s | 207 m | 632 m | 973 m |
| 2,300 m | 80.31 km | 39 min 55 s | 122 m | 696 m | 1,066 m |

Each flight sampled 160 observation-adjusted weather fields with zero flagged stale forecasts. Local low cloud was sparse, ranging from about 0.02% to 16.4%. The Romsdalen inspection views separately exercise broken cumulus. The browser test uses the recorded track and heading with a fixed −7° view pitch and level camera. It loads one position per animation frame and advances the sky clock and regional weather according to simulated time. This accelerated graphics test is separate from the JSBSim flight. It does not reproduce aircraft roll, real-time streaming or pilot inputs. Its timing is unsuitable for normal-flight FPS comparisons. Test data and screenshots are isolated under ignored `tmp/m36/route-06-11-<height>/`.

### Completion measurements

The WebGPU cockpit replay consumed 2,396 positions and all 160 weather updates from the 2,300 m start. All seven terrain levels remained active, with 5,227 terrain loads and no reported load failures or browser errors. The accelerated replay measured 16.7 / 33.3 ms median / p95. The paused inspection cockpit can display POSITION LOST on its navigation instrument because the visual replay does not write the track back into the FDM.

On the same local setup as the opening pass, `node scripts/m36-views.mjs isolated` recorded 16.7 / 16.7 ms in Explorer and 16.7 / 16.8 ms in the cockpit at 2,000 m MSL. The 720 × 450 cloud resolution was unchanged. An earlier pass overlapping other jobs had p95 values of 33.4 and 49.9 ms respectively. The isolated comparison is the relevant one for the frame budget.

Both frozen M35 comparisons passed, including the moving replay, with 142,692 submitted instances and 845,498 triangles at rest. Frame intervals were 16.7 / 16.7 ms in both views. Median vegetation refresh work measured 3.4 ms in Explorer and 3.6 ms in the cockpit versus 3.1 ms in the original reference. The p95 stayed at 3.7 ms. This is not a guarantee of identical CPU or GPU time. The completion suite passed 117 focused tests and 581 foundation checks with no skips, with some overlap between the suites.

All six production M27 views passed against the untouched reference, with mean patch differences from 2.10 to 4.61 and detail ratios from 1.030 to 1.100. The separate production Bjorli WebGPU flight smoke check also passed. The atlas and full canvas comparison had zero changed pixels.

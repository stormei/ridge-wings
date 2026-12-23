# M33 · Live mountain weather

Choose live weather at Bjorli and use the current time for fresh Frost reports. The same model runs on a time-matched replay. The [M32 publisher and credential setup](m32-commercial-weather.md) is unchanged. The new forcing is confined to the moving regional weather session. Aircraft parameters and preset atmospheres are unchanged.

## Model assumptions

- The regional atmospheric terrain surface supplies local elevation for weighting stations. It remains separate from JSBSim contact terrain. Wind and temperature weights halve at 260 and 450 m of vertical separation respectively. The temperature correction still uses a 6.5 K/km lapse rate to the forecast datum. Below a high forecast cell the unresolved valley reduces background surface wind with a 550 m exponential scale and 40% floor. This acts before observation correction. Strong through-flow weakens the daytime valley breeze. Near a measured wind, additional channel deflection fades out at 10 m and returns by 310 m AGL.
- Wave forcing samples a layer starting at the higher of 900 m above Bjorli and 350 m above the forecast surface. It uses up to 1,200 m of profile and requires at least 500 m. The dry buoyancy frequency uses the temperature gradient and mean absolute temperature. The wavelength estimate uses 2π times layer speed divided by frequency, bounded to 1.7–12 km. Unstable or reversing layers suppress the response. Incomplete profiles retain the earlier lapse approximation. Real wave propagation can depend on finer inversions, moisture and shear within the layer.
- The thermal reservoir now discounts surface heating for small dew-point spread, a shallow mixed layer and strong vector shear through the lowest 1,200 m of the mixed layer. These factors are proxies for plume coherence. Forecast radiation, terrain shadows, land cover and moist ascent still determine individual sources. The coefficients are simulation assumptions.

## Strong-weather replay

Run `node scripts/m31-cross-country.mjs --strong-frost` with the Frost client configured. Use `--low` for a second start at 2,200 m MSL. The first run can take several minutes to prepare the archived forecast. Results go to ignored `tmp/m33/strong-flight-<start altitude>/`. Run `node --test tests/m33-airflow.test.mjs`, `node scripts/m31-weather-smoke.mjs --frost` and `npm run test:foundation -- --webgpu` for regression checks.

The test uses MET Norway MEPS initialized 3 June 2026 at 21 UTC and historical Frost observations through 10:45 UTC on 4 June. This window was selected for strong measured daytime winds across four stations. The flight starts at 10:00 UTC. Reports become eligible at their measurement times. Publication delays are unknown. The AS 33 Me flies automatically at 120 Hz to within 500 m of Molde Årø and finishes airborne. The weather field updates every 15 simulated seconds. Component extrema are sampled at about 10 Hz before the aircraft wind filter. The 100 m AGL valley probe is a separate diagnostic along the ground track.

### Surface comparison

The same 2,600 m start and archived inputs were run with the previous M32 weather code and M33. For each station, the comparison excludes its reports from the simulator corrections and resamples at its location and observation time. The underlying forecast can still reflect earlier observations. Four stations on one selected day are a development comparison.

| Mean absolute error | M32 | M33 |
| --- | ---: | ---: |
| Temperature (°C) | 2.13 | 1.72 |
| Wind speed (m/s) | 2.80 | 2.17 |
| Wind vector magnitude of error (m/s) | 6.11 | 4.74 |

| Station | Frost speed m/s | M32 withheld | M33 withheld | Frost direction | M33 withheld direction |
| --- | ---: | ---: | ---: | ---: | ---: |
| Bjorli | 7.50 | 5.03 | 4.11 | 040° | 128° |
| Marstein | 4.30 | 10.11 | 5.92 | 129° | 145° |
| Mannen | 11.40 | 12.21 | 12.55 | 168° | 144° |
| Molde airport | 5.10 | 2.99 | 2.59 | 120° | 156° |

Most of the scalar wind improvement came from Marstein, where the grid elevation exceeds the valley floor by about 950 m. Withheld speed errors increased at the other three stations. Including the Bjorli observation gave 7.25 m/s from 041° at closest approach. The route passed about 2 km from Mannen above much lower terrain, so the surface directly beneath the glider was unrepresentative of that summit.

### Flight results

Both 75.7 km flights reached Molde. All 235 updates across the two runs included eligible observations. No forecast gaps were flagged in the archived window.

| Start MSL | Elapsed | Arrival MSL | Minimum clearance | Peak horizontal speed of air | Wave range m/s | Thermal range m/s | Valley correction peak at 100 m AGL |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 2,600 m | 29 min 38 s | 1,792 m | 1,334 m | 16.97 m/s | −4.37 to +4.50 | −0.66 to +0.01 | 1.13 m/s |
| 2,200 m | 28 min 51 s | 1,384 m | 955 m | 18.55 m/s | −4.50 to +4.50 | −1.33 to +1.18 | 1.14 m/s |

At flight altitude the direct valley correction peaked at only 0.032 m/s across both runs. Wave velocities reached the existing limiter. Surface observations cannot validate simulated vertical velocities. These automated direct glides included samples inside the modeled cloud layer and did not attempt cloud avoidance, thermal circling or landing.

A separate Chrome check at 1440 × 900 confirmed current Frost reports at Bjorli. The production WebGPU smoke test and 565 headless foundation checks passed with no skips.

## Final calibration and circling checks

The preceding June 4 results describe the initial M33 implementation. The following measurements use the final calibration. All weather files are local to the test machine. See [M32](m32-commercial-weather.md) for the server-side Frost setup. The calibration scripts fetch missing archives from [MET Norway THREDDS](https://thredds.met.no/thredds/catalog/meps25epsarchive/catalog.html) and [Frost](https://frost.met.no/) on first use. The March run uses the pressure-level analysis because the combined archive file was unavailable for that date.

### Valley surface winds

The live session now uses the [M29 Norwegian station regressions](m29-validation.md) when a time-eligible Juvvasshøe wind is available. The fit used 16,509 station-hours from 2022. The 10 m estimate fades by 90 minutes of age, 12 km from each supported site and 400 m of terrain height difference. Nearby local observations then correct the estimate. Upper wind layers are untouched.

The test withheld each valley station from corrections, drove the terrain wind solver with the remaining observations and the corresponding forecast, and scored 10 m horizontal wind against the withheld measurement. The three windows covered 24 May, 4 June and 11 June 2026. Each station had 49 matching reports with summit speed at least 5 m/s. These closely spaced samples are correlated.

| Wind vector RMSE in m/s | Initial M33 | Final |
| --- | ---: | ---: |
| Bjorli | 4.11 | 3.39 |
| Dombås | 3.98 | 3.83 |
| Oppdal | 3.23 | 2.92 |

The separate M29 regression check also reproduced the published 7,913 paired 2026 station-hours. These results constrain surface wind in three valleys. They do not establish accuracy along every slope or at glider height.

### Mountain waves

[Danewid's 14 March Vågå flight report](https://nordicgliding.com/the-extreme-altitude-challenge-vaagaa-levererade/) gives a 2–3 m/s climb west of Lom to 6,000 m MSL. The [12 UTC MEPS analysis](https://thredds.met.no/thredds/catalog/meps25epsarchive/2026/03/14/catalog.html) near the centre of the M29 grid gives an 11.45 m/s crest-layer wind and a dry buoyancy frequency of 0.01066 per second. The model now checks the along-flow wind component above the forcing layer up to 4,800 m above the airport datum. Aligned winds allow a vertical decay scale up to 13 km. A reversal reduces that scale to 2.6 km. The surface rotor and 4.5 m/s wave limit are unchanged.

At 5,210 and 6,000 m MSL, the spatial 99th percentile of wave lift minus the assumed 0.8 m/s sink rose from 1.08 and 0.71 to 2.26 and 2.08 m/s respectively. This fits a strong-lift envelope to one pilot account. We lack a synchronized flight trace and vertical air measurements for that wave. Phase, encounter probability and sustained climb remain uncertain.

### Thermals

The comparison reuses [Frya IGC extraction](m28-calibration.md) and the [June contest tracks](m29-validation.md). For each group, 24 regional sites use the corresponding day's 12 UTC MEPS forecast and Frost observations. Sample 16 points around a strong simulated core at the recorded median altitude and radius. Subtract 0.8 m/s estimated sink. Compare successful circles above 0.3 m/s with the same positive-climb selection in the recorded data. The model takes the cube root of the humidity, shear and mixing-depth factor before applying it to heating. The resolved core and return flow share a multiplier rising from 1.15 to 1.70 between 31% and 60% of mixed-layer depth above the forecast surface. The core also broadens. The cap and inversion taper still apply.

| Case and MSL | Observed median m/s | Initial M33 | Final | Successful sites / sites with cores / all | Final median including unsuccessful circles at available cores |
| --- | ---: | ---: | ---: | ---: | ---: |
| Frya 1,511 m | 1.70 | 1.20 | 1.69 | 11 / 16 / 24 | 1.12 |
| Frya 1,969 m | 1.88 | 1.01 | 1.99 | 9 / 17 / 24 | 0.41 |
| Elverum 1,712 m | 1.98 | 1.31 | 1.48 | 12 / 24 / 24 | 0.40 |

The two May groups informed the fit. The June check still underpredicts by about 0.50 m/s. The contest flights were largely outside the Bjorli region. The comparison measures transfer of circling behaviour to the simulated region. It cannot locate historic cores or validate their frequency.

### Bjorli to Molde with thermal circling

Both accelerated AS 33 Me runs began on 11 June 2026 at 12 UTC using the preceding 21 UTC MEPS run and historical Frost observations. The diagnostic pilot knows simulated core positions and steers through ordinary JSBSim control inputs at 120 Hz. It seeks a 135 m radius, follows the moving source, exits a sinking attempt early and returns to course after a successful climb. Success requires at least two net heading rotations, more than 20 m of height gain, positive gain including airspeed energy and over 1 m/s mean thermal contribution. The track distance includes circling. Contact clearance uses the survey grid. Both flights finished airborne inside 500 m of Molde Årø.

| Departure MSL | Track | Time | Turns | Time circling | Height gained | Net climb | Arrival MSL | Min clearance |
| --- | ---: | --- | ---: | --- | ---: | ---: | ---: | ---: |
| 2,100 m | 79.85 km | 39:59 | 3 | 2:03 | 207 m | 1.69 m/s | 973 m | 632 m |
| 2,300 m | 80.31 km | 39:55 | 3 | 2:10 | 122 m | 0.94 m/s | 1,066 m | 696 m |

Both flights had 160 eligible observation updates and zero flagged stale samples. The first climb gained 225 m including speed energy. Mean thermal air velocity was 2.75 m/s. Earlier multi-core attempts hit terrain while pursuing additional lift. A 24 May headwind experiment also struck terrain and a 4 June flight failed to sustain a thermal climb. The diagnostic pilot has no general terrain avoidance or landing logic. The two passing runs are reproducible integration checks.

### Reproduction

From the project root on Node 22.12+ run the following. Keep downloads and generated outputs under ignored local storage. The comparison files and one-second tracks are in `tmp/m33/circle-06-11-2100/` and `tmp/m33/circle-06-11-2300/`.

```sh
node scripts/m33-calibrate.mjs
node scripts/m33-valleys.mjs
node scripts/m31-cross-country.mjs --circle
node scripts/m31-cross-country.mjs --circle --msl=2300
node --test tests/m33-airflow.test.mjs
npm run test:foundation -- --webgpu
node scripts/m31-weather-smoke.mjs --frost
```

The final foundation run passed 568 headless checks with zero skips, production bundling and the Bjorli WebGPU smoke test. Browser checks are separate from the headless route tests.

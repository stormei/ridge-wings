# M29 · Norwegian soaring calibration

At Bjorli, leave **Terrain airflow** on. Select **Frya · 24 May 2026** for the thermal comparison. To try the wave case, select **Stable air / weak convection**, 217° at 27 kt and 32% turbulence. The preset turns the wind 8° and multiplies its speed by 1.15 aloft. This approximates a 225° upper wind of 16 m/s. The flight test also uses 12% cover. These are simulated conditions for Flightline.

## Thermal comparison

The Elverum Norges Cup provided six public IGC files from [1 May](https://www.soaringspot.com/en_gb/norges-cup-1-elverum-2026-elverum-starmoen-2026/results/club/task-1-on-2026-05-01/daily) and six from [3 May](https://www.soaringspot.com/en_gb/norges-cup-1-elverum-2026-elverum-starmoen-2026/results/club/task-3-on-2026-05-03/daily). All tracks stayed outside the Bjorli region. The [M28 circling filter](m28-calibration.md) yielded 410 positive 90-second windows below 2,400 m MSL, including 18 at 1,900–2,400 m. Several windows can belong to one climb. The sample describes successful circling, with no definitive labels for lift source.

The simulator uses the same 24-site [circle comparison](../scripts/m28-circles.mjs) with the Frya atmosphere for all groups. Each group supplies median altitude and radius. The estimated circling sink remains 0.8 m/s. The results test transfer of climb behaviour between locations and dates. They do not reconstruct historic cores. Both dates were inspected during tuning.

| Group | Windows | Median altitude | Radius | Observed net m/s | M28 | M29 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 May high | 13 | 2,030 m | 145 m | 1.82 | 1.20 | 2.00 |
| 3 May high | 5 | 1,964 m | 148 m | 1.83 | 0.78 | 1.74 |
| Frya comparison | 6 | 1,969 m | 143 m | 1.88 | 0.84 | 1.82 |
| Frya original fit | 25 | 1,511 m | 110 m | 1.70 | 1.71 | 1.71 |

## Intermediate thermals, 1,600 to 1,900 m MSL

The final fit adds 22 Norwegian Nationals Open class downloads from [11 June](https://www.soaringspot.com/en_gb/norwegian-nationals-2026-elverum-starmoen-2026/results/open/task-5-on-2026-06-11/daily) and [12 June](https://www.soaringspot.com/en_gb/norwegian-nationals-2026-elverum-starmoen-2026/results/open/task-6-on-2026-06-12/daily). Nine flights per day contributed. All four days informed the fit. We use pressure-altitude trends over contiguous one-second fixes, GPS altitude for grouping, a lower bound inclusive and upper bound exclusive, and the same 0.3 m/s selection threshold. The 180 qualifying windows are correlated within flights.

| Day | Windows | Median radius | Observed net m/s | Earlier M29 | Final |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1 May | 18 | 129 m | 1.650 | 0.857 | 1.958 |
| 3 May | 44 | 127 m | 1.766 | 1.041 | 2.080 |
| 11 June | 68 | 153 m | 1.977 | 0.483 | 1.498 |
| 12 June | 50 | 168 m | 2.099 | 0.313 | 1.454 |

Equal-weight mean absolute error across the four groups fell from 1.20 to 0.44 m/s. The model overestimates May and still underestimates June. [Rena GHCNh](https://www.ncei.noaa.gov/oa/global-historical-climatology-network/hourly/access/by-year/2026/psv/GHCNh_NOM00001389_2026.psv) at 12 UTC gives temperature/dew point in °C of 20.4/−1.49, 10.6/−3.44, 15.5/4.32 and 17.0/2.69 respectively. Weather differed substantially. These observations provide context only. The fixed Frya comparison uses the [M28 measured weather](m28-calibration.md). It cannot separate day strength, aircraft sink, pilot selection and core width.

In regional fair, strong and Frya conditions the mature-core adjustment now ramps between 49% and 58.5% of inversion height relative to ENLB. Near 60% the radius multiplier is 1.697 and velocity multiplier 1.3825. By 70% these ease to the existing upper fit of 1.255 and 1.85. The surrounding sink scales with the core. This changes convective variance while keeping the existing parcel supply, cloud ceiling and top taper. The original Frya fit gives 1.707 m/s.

## Valley winds

For strong summit flow, three two-component regressions estimate local surface wind from simultaneous Juvvasshøe observations. The [fit](../scripts/m29-observations.py) uses 16,509 matched 2022 station-hours with summit wind at least 5 m/s. The [check](../scripts/m29-valleys.mjs) uses 7,913 matched 2026 station-hours excluded from fitting. The generic stable profile is driven by each measured summit vector with turbulence off. Compare predicted 10 m wind including deflection and shelter to the local measurement, with and without the fitted channel correction. This tests the response to prescribed upper wind. Juvvasshøe is a distant summit proxy. The fixture also records a simpler vector-only comparison without simulator terrain effects.

| Site | 2026 pairs | Before, vector RMSE m/s | After |
| --- | ---: | ---: | ---: |
| Bjorli | 2,624 | 4.52 | 2.15 |
| Dombås | 2,644 | 4.00 | 2.95 |
| Oppdal | 2,645 | 4.14 | 3.11 |

Corrections blend into the terrain solver by 12 km from each station, 400 m of terrain height difference or 800 m AGL. They fade between 5 and 3 m/s summit wind. Weak-flow drainage remains terrain driven. The Frya and imported wind layers retain their existing station response. None of the corrections change ground contact or aircraft parameters.

## Mountain waves and rotor

[Robert Danewid's Vågå report](https://nordicgliding.com/the-extreme-altitude-challenge-vaagaa-levererade/) describes climbing west of Lom on 14 March 2026 at 2–3 m/s up to 6,000 m MSL. The [Ørland IGRA archive](https://www.ncei.noaa.gov/pub/data/igra/data/data-y2d/NOM00001241-data-beg2026.txt.zip) gives 225° at 16 m/s on the 500 hPa surface at 5,210 m at 12 UTC. Ørland is remote. The sounding supplies an approximate upper wind only. Stable stratification is assumed from the reported wave.

In strong stable flow the regional vertical decay length grows from 2.6 km to at most 9.5 km. The test samples a 300 m grid in a 20 × 15 km area around and west of Lom, with stability 0.97. The spatial 99th percentile minus 0.8 m/s estimated sink gives 2.68 m/s at 5,210 m and 2.40 m/s at 6,000 m. This is a strong-lift envelope selected for tuning, not a measured sustained climb or verification of the wave phase.

[The 2022 Bjorli camp report](https://nordicgliding.com/lentic-galore-i-norge/) documents rotor clouds under southerly to southeasterly flow. For a quantitative proxy, the [gust check](../scripts/m29-gusts.mjs) groups 2022 station reports by modeled lee exposure at 150 m AGL under assumed stable conditions, requiring summit wind at least 10 m/s. At Bjorli from January through August, the 90th percentile of horizontal gust speed minus mean speed was 2.8 m/s for strong exposure and 1.8 m/s for weak exposure. From September through December both values were 2.3 m/s. Oppdal also showed inconsistent separation. The model therefore uses 2.8 m/s only as a soft limit on the horizontal gust vector near the ground in strong rotor, fading by 300 m AGL. Vertical rotor velocity and turbulence intensity remain unverified. The station records do not identify individual rotor encounters.

### Vertical circulation

[Seiler’s Oppdal slide 11](https://www.pa.op.dlr.de/ostiv/Activities/2006Seiler.pdf#page=11) and [OSTIV meeting notes](https://www.pa.op.dlr.de/ostiv/Activities/berlin2006.htm) describe the same 9 October 2006 flight. The pilot reported windward lift reaching 10 m/s with little turbulence. The notes describe a 9 m/s climb. The pilot explicitly questioned whether the cloud was a rotor or roll cloud. This sets an approximate extreme scale only. A separate exploratory screen of the May 24 Frya logs with recorded airspeed yielded only one 30-second low-level window with at least 100 m of upstream relief within 3.6 km using [Kvitfjell wind](https://www.ncei.noaa.gov/oa/global-historical-climatology-network/hourly/access/by-year/2026/psv/GHCNh_NOM00001375_2026.psv) of at least 8 m/s. It cannot establish a rotor distribution.

The [Ørland IGRA sounding](https://www.ncei.noaa.gov/pub/data/igra/data/data-por/NOM00001241-data.txt.zip) at 12 UTC on the Oppdal date shows warming from 6.8 °C at 920 hPa to 9.6 °C at 901 hPa. Wind was 180° at 6 m/s at 1,430 m and 195° at 12 m/s at 3,001 m. The station is remote. We use these two winds separately under the stable preset. The test covers 61 × 61 points spaced 300 m around Oppdal at 150 m above atmospheric relief, turbulence off. The weaker case gives zero rotor. The stronger gives −1.81 to +1.89 m/s in the rotor component. This does not reproduce the exceptional reported climb.

The simulator uses [Etling, chapter 9](https://www.schwerewelle.de/literatur/dieter-etling-atmospheric-gravitywaves-and-soaring-flight#page=98) for a moderate ±3 m/s scale and a horizontal span near six relief heights. A signed sine over that span gives ascent then descent behind each lee slope. Exposure-weighted averaging suppresses conflicting phases. At default ridge strength the peak before exposure and stability weighting is min(9, U²/48) m/s for upper wind U in m/s. Pairing 3 m/s with 12 m/s upstream and using quadratic scaling are modeling choices. The existing low-level envelope falls to zero by 620 m AGL. The signed rotorUp term enters vertical air independently of random gusts. The total vertical clamp remains −7.5 to +8.5 m/s. Local vertical velocity observations are still needed for independent validation.

## Earlier coupled flights

Both headless JSBSim runs used the existing AS 33 Me, altitude starts over ENLB, 120 Hz physics and a diagnostic pilot with exact simulated air samples up to 1.1 km ahead. Both reached 104.9 km radial distance on the 112° corridor. Each survey stream check had 47 loads and no failures.

| Case | Time | Ground track | Start / finish MSL | Minimum terrain clearance |
| --- | ---: | ---: | ---: | ---: |
| Frya | 51 min 00 s | 114.0 km | 2,100 / 2,244 m | 564 m |
| Stable wave | 45 min 11 s | 109.6 km | 4,100 / 5,270 m | 3,087 m |

The wave case ran with zero thermal contribution. Sampled wave motion ranged from −2.20 to +3.93 m/s. These are capability tests with different starts and conditions. Neither flight establishes human pilot performance or tests low rotor penetration.

## Reproduction

Use Node 22. Run the numerical checks without downloading raw logs. The cross-country scripts write under ignored `tmp/m29/`.

```sh
node --test tests/m29-atmosphere.test.mjs
node scripts/m28-calibrate.mjs
node scripts/m28-cross-country.mjs --m29
node scripts/m28-cross-country.mjs --wave --msl=4100
npm run test:foundation -- --webgpu
```

To regenerate the aggregates, use Python with NumPy. Keep original downloads in ignored storage. For the two contest results above, use the Download IGC links with IDs 5378-10816061441 through 446 and 5378-10816061453 through 458, saving each full ID with an `.igc` extension under `tmp/m29/`. For [NOAA GHCNh](https://www.ncei.noaa.gov/products/global-historical-climatology-network-hourly) use the annual PSV files for 2022 and 2026. For example [2022 Bjorli](https://www.ncei.noaa.gov/oa/global-historical-climatology-network/hourly/access/by-year/2022/psv/GHCNh_NOM00001230_2022.psv). Replace both year fields and the final four station digits for 1230, 1233, 1245 and 1362. Use `1230-22.psv` for 2022 and `1230.psv` for 2026, likewise for the other codes. The 2026 Bjorli file is reused from `tmp/m28/`. Data revisions can change counts.

```sh
.venv-terrain/bin/python scripts/m29-observations.py
diff benchmarks/m29-observed.json tmp/m29/observed.json
node scripts/m29-valleys.mjs
node scripts/m29-gusts.mjs
```

## Final cross-country checks

Four AS 33 Me altitude starts over Bjorli reached 104.9 km radial on the 112° corridor. These were headless 120 Hz JSBSim runs with 0.1 s air sampling, 0.25 s filtering and the same diagnostic pilot as above. The track length includes detours. Terrain clearance comes from the contact grid. Rotor height uses the separate atmospheric relief surface. All four terrain stream replays completed with zero failed loads.

| Case | Start MSL | Time | Track | Finish MSL | Minimum clearance | Rotor component |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Frya | 1,700 m | 50:35 | 112.6 km | 2,307 m | 572 m | 0 |
| Stable | 2,100 m | 49:16 | 110.2 km | 4,204 m | 1,299 m | 0 |
| Stable | 1,250 m | 50:32 | 109.5 km | 3,888 m | 492 m | −0.16 to 0 m/s |
| Stable | 900 m | 52:34 | 110.3 km | 3,673 m | 89 m | −1.64 to 0 m/s |

The Frya track spent about 716 seconds in the intermediate band. The lowest start was a stress test. It encountered the descending side only, with 31 one-second samples stronger than 0.5 m/s in magnitude. The strongest rotor sink was near 10.8 km, where the other simulated lift components could offset the sink. The Oppdal grid exercises both signs. Guidance uses perfect lookahead and the clearance margin on the lowest run is small. These are simulator integration checks only.

Run from the project root. The final profiles under ignored `tmp/m29-final/` contain time in seconds, radial distance in metres, MSL altitude, contact terrain MSL, filtered total up and instantaneous rotor up in m/s. Use the two linked June contest pages for IDs 5377-10813964333 through 5377-10813964354. Save as full ID plus `.igc` in that directory for optional regeneration.

```sh
python3 scripts/m29-june.py
diff benchmarks/m29-june.json tmp/m29-final/june.json
node scripts/m28-cross-country.mjs --final --msl=1700
node scripts/m28-cross-country.mjs --final --wave --msl=2100
node scripts/m28-cross-country.mjs --final --wave --msl=1250
node scripts/m28-cross-country.mjs --final --wave --msl=900
```

Verification used Node 22.23.5. The focused atmosphere checks passed 87 tests. The foundation suites passed 535 tests with zero skips and production bundling succeeded. The first Chrome run timed out after the Free Flight click. A fresh production build and separate `npm run test:flight-webgpu` passed with the default standard profile, 1440 × 900 at 1.75 DPR initially. The WebGPU smoke test covers Bjorli startup, exterior and cockpit views and controls. The long flights ran separately without rendering.

# M28 · Frya weather case and coupled cross-country flight

Select **Bjorli → Weather → Soaring air mass → Frya · 24 May 2026** in the flight planner or select that air mass in the in-flight weather menu. It sets 14:00 local time, 293° at 8 kt, 25% turbulence and terrain flow. Subsequent wind control changes rotate and scale the reference field. This is one stationary afternoon scenario. Changing the date or clock changes solar forcing while the station observations stay fixed. Existing presets retain their previous coefficients.

## Evidence

[Soaring Spot's official daily results](https://www.soaringspot.com/en_gb/norges-cup-3-elverum-2026-ringebu-frya-2026/results/club/task-2-on-2026-05-24/daily) provided four IGC files. Keep the originals in ignored storage. Use the following names under `tmp/m28/` to rerun the extraction.

| File | Use | Closest approach to Bjorli | Qualifying windows |
| --- | --- | ---: | ---: |
| [777.igc](https://www.soaringspot.com/en_gb/download-contest-flight/5426-10924064777?dl=1) | Fit | 119.06 km | 6 |
| [778.igc](https://www.soaringspot.com/en_gb/download-contest-flight/5426-10924064778?dl=1) | Comparison | 119.06 km | 6 |
| [779.igc](https://www.soaringspot.com/en_gb/download-contest-flight/5426-10924064779?dl=1) | Fit | 119.43 km | 20 |
| [780.igc](https://www.soaringspot.com/en_gb/download-contest-flight/5426-10924064780?dl=1) | Comparison | 102.25 km | 2 |

The [extraction script](../scripts/m28-observations.py) selects valid northern/eastern fixes from these logs. It skips the first 600 and last 300 fixes and requires uninterrupted 1 Hz data in each 90 s window. At least two net rotations and 80% directional consistency are required. A least-squares circle in ground velocity space estimates wind from the centre, assuming approximately constant airspeed and wind. Reject speed scatter above 3 m/s or median speed outside 18–42 m/s. Median speed divided by mean angular rate estimates radius. A line fitted to pressure altitude estimates net climb. GNSS altitude estimates the representative MSL level. Climb comparisons use windows above 0.3 m/s. These filters cannot prove unpowered flight or separate thermal, wave and ridge lift.

The split is by flight, with both groups inspected during exploratory analysis. All four flew on the same day. Only one briefly entered the 105 km circle. Treat the comparison as a check of transfer from a nearby region. It cannot validate the position of an individual thermal at Bjorli.

[NOAA NCEI GHCNh](https://www.ncei.noaa.gov/products/global-historical-climatology-network-hourly) supplied the station files. Save the linked 2026 files under the names below. The script retains available 11–15 UTC reports with quality codes blank or 1. A blank flag provides no additional quality assurance.

| File | Station | Noon UTC temperature / dew point | Wind from |
| --- | --- | --- | --- |
| [1230.psv](https://www.ncei.noaa.gov/oa/global-historical-climatology-network/hourly/access/by-year/2026/psv/GHCNh_NOM00001230_2026.psv) | Bjorli | 12.5 / 4.73 °C | 293° at 3.9 m/s |
| [1238.psv](https://www.ncei.noaa.gov/oa/global-historical-climatology-network/hourly/access/by-year/2026/psv/GHCNh_NOM00001238_2026.psv) | Fokstua II | 9.5 / 2.38 °C | 232° at 6.9 m/s |
| [1380.psv](https://www.ncei.noaa.gov/oa/global-historical-climatology-network/hourly/access/by-year/2026/psv/GHCNh_NOM00001380_2026.psv) | Venabu | 11.5 / 3.55 °C | 322° at 3.1 m/s |

## Calibration and limits

- Interpolate the three 10 m vector components by inverse squared distance and blend to the fitted circling wind of 5.948 m/s east and 2.548 m/s north by 700 m AGL. This height is an assumption. The model continues that wind aloft. The imported sounding mode remains separate. Station matching refers to the background before terrain deflection, gusts and shelter. At nine other station-hours, the frozen noon vector had median error 2.25 m/s and maximum 3.32 m/s. The comparison flights gave an aloft vector error of 0.65 m/s.
- The temperature contrast between Bjorli and Fokstua supplies a 7.6 K/km spatial gradient as a proxy for lapse rate. The Bjorli surface spread gives a model cloud base 971 m above the airfield. The inversion at 1,900 m above the field, cloud cover, turbulence and parcel excess are estimates. Station temperature drives the soaring model. JSBSim retains its usual manual thermodynamic settings.
- [The circle comparison](../scripts/m28-calibrate.mjs) uses the strongest nearby eligible parcel at each of 24 locations in the southeastern sector, with 16 azimuth samples at the group's median altitude and radius. It subtracts an estimated 0.8 m/s circling sink. This is a pilot proxy with no claim to reconstruct individual flights. The new profile alone scales convective velocity, its shear and compensating sink by 1.33. The nominal fit is (1.702 + 0.8) / (1.085 + 0.8), rounded to two decimals. The unscaled case already includes the observed weather. The previous fair preset is included as a separate comparison.

| Group | Climbing windows | MSL / radius | Recorded net climb | Fair profile | Frya profile |
| --- | ---: | --- | ---: | ---: | ---: |
| Fit | 25 | 1,511 / 110 m | 1.702 m/s | −0.040 | 1.707 |
| Comparison | 6 | 1,969 / 143 m | 1.878 m/s | 0.063 | 0.841 |

The remaining 1.04 m/s shortfall at the higher, wider comparison circles is substantial. The fit does not establish general Norwegian performance. Wave amplitude, rotor, street spacing and valley drainage retain the [M28 engineering estimates](m28-validation.md). This case has no modeled mountain wave. Independent observations on other dates and in other wind regimes are still needed.

## Closed-loop flight

The existing AS 33 Me JSBSim model was trimmed at 58 kt over ENLB at 2,100 m MSL. The headless harness uses the M27 survey, with a local DTM10 atmospheric overlay and the M28 regional grid. It omits the airport DTM1 and local lake overrides. Air samples follow the actual simulated position at approximately 10 Hz, cloud sources update every 0.5 s, and filtered east, north and down wind feed JSBSim at 120 Hz. The engine receives no power command. There are no altitude resets. The ground check uses independent 10 m survey samples.

The diagnostic pilot chooses among seven headings every five seconds using exact simulated air at 300, 650 and 1,100 m ahead, with track and terrain penalties. It can exploit lift that a human would have to find. The control run uses crosswind correction without the lift search. Both target the 112° corridor.

| Result | Lift-seeking run | Fixed course |
| --- | ---: | ---: |
| Time | 50 min 34 s | 32 min 04 s |
| Distance from Bjorli | 104.9 km | 69.5 km |
| Outcome | 2,269 m MSL, minimum clearance 371 m | Terrain contact |

The lift-seeking flight traveled 113.0 km over the ground, with 364,039 physics steps, 30,107 air samples and 1,351 m cumulative positive altitude change. Upward air ranged from −3.49 to +4.35 m/s before filtering. The subsequent survey streaming check verified 1,380 positions with 47 loads, 35 evictions and zero failures. This was a headless dynamics test. Chrome WebGPU checks separately covered the planner, in-flight air mass selection, flight and Explorer at 1280 × 800 on an Apple M5, 16 GB, Chrome 159. No full-duration browser timing claim is made.

## Reproduction

Use Node 22 and Python 3.9+. The raw-data step is optional. The bundled [aggregate fixture](../benchmarks/m28-observed.json) is sufficient for the numerical comparison.

```sh
python3 scripts/m28-observations.py
diff benchmarks/m28-observed.json tmp/m28/observed.json
node scripts/m28-calibrate.mjs
node scripts/m28-cross-country.mjs
npm run build -- --outDir tmp/m28/calibrated
node scripts/m28-verify.mjs tmp/m28/calibrated
npm run test:foundation -- --webgpu
```

Run `node scripts/m28-cross-country.mjs --straight` separately. It intentionally retains the ground clearance assertion and exits with a failure on contact. Profiles are written in ignored storage under `tmp/m28/`, including on contact. Each row contains seconds, radial metres, altitude and survey elevation in metres MSL, then filtered upward wind in m/s.

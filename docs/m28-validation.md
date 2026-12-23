# M28 · Bjorli regional atmosphere

## Flying the model

At Bjorli leave **Terrain airflow** on and use **Soaring weather** for the cloud mode. Start with **Fair-weather soaring**. **Cumulus Streets** enables terrain flow with 18 kt wind and a fair profile. Look along the wind and compare the vario beneath a row and across a gap. **Stable Mountain Wave** uses 22 kt and weak surface forcing. Change the wind direction across a ridge and compare its windward face, the low lee and the higher wave train. Clouds give clues and individual cores can move away or decay.

The flight and Terrain Explorer paths use the same model. Explorer updates cloud sources at 1 Hz using its camera and elapsed time while the aircraft remains paused. In flight the existing weather sampler, wind filter and fixed-step JSBSim integration apply the forces. Scripted training can override lift. The aircraft model, contact surface and M27 terrain rendering settings are unchanged. Cloud shadows and reflections respond to the new sky.

Use `&m28=0` on a Bjorli flight URL for the preceding weather model, including M27 scenery comparisons. The historical `scripts/regional-flight.mjs` check uses that switch because it measures the M2 DTM10 to Terrarium transition. Disabling terrain flow or selecting the legacy air mass also bypasses the new field. Weather-profile cloud mode removes thermal and street coverage modulation while retaining the air model.

## Atmospheric relief

The [packer](../scripts/m28-pack.py) reads 608 local M25 survey tiles and M14 land cover. Each 100 m cell holds the mean of 100 ten-metre elevation nodes rounded to nonnegative metres MSL and one WorldCover class at the centre. The 2,240 by 2,240 grid uses a little-endian 12-bit height and 4-bit class in a deflated file of 5,962,163 bytes. It occupies 10,035,200 decoded bytes. The packer checks for missing height and land cover to 106 km. See [credits](../ATTRIBUTION.md#m28-regional-atmospheric-surface).

Atmospheric queries use bilinear relief in the airport east/south frame and nearest land class. The airport survey stays in use inside a 5.6 km half-width square and blends out by 7.4 km. Full regional weight continues to a radius of 105 km. The previous surface takes over through 107 km where available. Long upwind searches and cloud neighbourhoods can extend outside coverage. Missing samples are skipped, which can weaken the response near the rim. A failed load falls back to the previous model. On the game canvas, `dataset.airSurface` reports `nhm100-worldcover` or `fallback`. With `foundation=1`, compare `terrainAir.weather` and `terrainAir.contactMslM` in flight. They deliberately refer to different surfaces.

## Assumptions and limits

- Thermal sites use land heating, sunlight, slope exposure, horizon shade, stored heat and rising parcels. Open rock heats more than forest and snow. Water excludes ground triggers. A 100 m representation can miss a narrow river or an individual field. The stable preset uses 6% of ordinary surface forcing.
- Opposing walls over 1.6 km identify a valley. Grade along its axis over 4.8 km drives daytime up-valley wind or nighttime drainage. The crosswind reduction fades with height. The low-level deflection also affects parcel transport.
- Near slopes and shelter supply mechanical lift and sink. A 2.9 km terrain difference extends the response over broad ridges. Wave forcing samples up to three wavelengths upstream. Stable, strong cross-barrier flow can generate alternating lift and sink with rotor beneath the lee wave.
- A common roll phase aligns ground heating, mixed-layer motion and gaps in the low cloud decks, reflections and shadows. Organization depends on heating, speed, shear and turning. Spacing is 2.1 times the inversion height above the airport, bounded to 1.8–6.4 km. The regional direction uses the reference wind profile to keep bands coherent. Parcel winds can still vary locally. The volumetric renderer retains background cloud variability. See the [FAA Glider Flying Handbook, chapter 9](https://www.faa.gov/regulations_policies/handbooks_manuals/aviation/glider_handbook/gfh_chapter_9.pdf#page=11) for the qualitative street pattern.
- These scales and coefficients are simulation estimates. They have no site-specific calibration against measured Norwegian lift, wind or cloud tracks. The model does not solve a three-dimensional atmospheric flow field. It cannot provide a real flight forecast.

## Reproduction

Use Node 22 from the repository root. Repacking requires NumPy, Pillow and the full local input packs. The M27 script regenerates the still-air track in ignored storage. Run the browser jobs sequentially.

```sh
.venv-terrain/bin/python scripts/m28-pack.py
node --test tests/m28*.mjs tests/soaring-weather.test.mjs tests/thermal-*.test.mjs tests/terrain-airflow.test.mjs tests/atmosphere-profile.test.mjs tests/m2-atmosphere.test.mjs tests/babylon-sky.test.mjs
node scripts/m27-cross-country.mjs
node scripts/m28-audit.mjs
npm run build -- --outDir tmp/m28/build
node scripts/m28-verify.mjs tmp/m28/build
npm run test:foundation -- --webgpu
```

## Observations

- 69 focused tests passed. The relief sweep queried 360 bearings every kilometre from 0 to 105 km with no fallback. A second check sampled two air masses on 16 bearings at 15, 55, 90 and 105 km. Controlled cases checked reversed winds, weak winds, drainage, attenuation, condensation and shader inputs.
- The weather audit used 1,454 recorded positions out to 104.9 km, roughly two seconds apart, plus a parallel sample at 250 m above the atmospheric surface. It isolated the atlas, used wind from 260° and disabled random gusts. This replay did not feed wind back into the recorded flight. Both caches stayed within 1,024 entries each. The high track stayed above the thermal ceiling.
- Chrome 159 WebGPU on Apple M5 with 16 GB on AC, lid open, 1280 × 800. Short production checks exercised the AS 33 Me near Gudbrandsdalslågen and Explorer at Vinjefjorden (102.4 km) and above Bjorli. In the streets case the cloud guide accepted 122 sources in flight and 40 at the fjord. The stable preset cleared the street signal. The overhead capture showed distinct gaps. These are visual and integration checks. No sustained frame-rate comparison was made.

| Weather model output | Sample path | Minimum m/s | Maximum m/s |
| --- | --- | ---: | ---: |
| Streets, thermal and mixed-layer motion | 250 m AGL | −3.50 | 3.78 |
| Streets, mechanical ridge | 250 m AGL | −2.03 | 2.44 |
| Stable, wave | Recorded high track | −2.71 | 3.51 |
| Stable, mechanical ridge | 250 m AGL | −2.50 | 2.07 |

## Observed weather and flight integration

The [Frya calibration and coupled flight](m28-calibration.md) supplements the original replay with observed winds, circling statistics and an AS 33 Me flight responding to the simulated atmosphere at every step.

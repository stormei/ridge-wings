# M31 · Bjorli route weather

The original provider and deployment notes below describe M31 testing. See [M32 shared weather](m32-commercial-weather.md) for the current MET Norway service.

In the flight planner choose Bjorli, Weather and either **Live · Norway now** or **Today · Norwegian hour**. Use 12 for noon. In flight press **O**, choose **Import weather**, select a Bjorli route source and load. Switching to custom stops route updates. Home and scripted thermalling use authored lift. The planner preview remains a custom fallback. Custom and airport snapshots remain available offline if already loaded.

## Clock and observations

The start instant uses Europe/Oslo civil time, with daylight saving. A skipped spring hour is rejected. Elapsed simulation time advances the weather clock, including across midnight. Pause freezes both. Every 15 simulated seconds the aircraft position and time select an interpolated profile. Sun position uses that same location and instant. Source refresh deadlines use real elapsed time and are checked on those sampling ticks.

* **LIVE** means a model with nearby recent surface measurements. Report codes and ages appear in the import panel. 01230 is Bjorli, 01220 Mannen and ENML Molde Årø.
* **FORECAST** means model fields alone. The noon option uses today's hourly model, including earlier hours. It does not replay historical observations. Reports later than either clock are excluded. Weight decreases quadratically with distance to 40 km, fades between 90 and 180 minutes of age, and falls to zero at a 30-minute clock difference. Wind corrections exclude stations 600 m or more from the interpolated surface elevation.
* **CACHED** means expired columns are still usable. **HELD** retains the last applied sample when position or time falls outside available data. Failed initial imports leave existing conditions in place.

A moving 5 × 5 grid with 25 km spacing covers the aircraft within the 105 km regional soaring area. Missing rows are prefetched after half a cell. The client retains up to 64 columns, refreshes after 30 minutes and backs off two minutes on forecast failure. The forecast includes yesterday, today and tomorrow in UTC. Hourly vector interpolation precedes bilinear spatial interpolation. Wind and sounding heights use metres relative to the grid surface, translated to the Bjorli datum before sampling. This smooths narrow valleys. The field spans 100 km on each side. It moves in whole grid intervals. The previous complete map stays in use while new edge nodes load. Switching to a snapshot or custom weather disables the field.

Each node supplies low, middle and high cloud fractions, a condensation base, a low layer depth and shortwave radiation. WebGPU samples a 5 × 10 RGBA texture in world coordinates using the same chart as the flight model. The first half holds three coverage channels. The second half stores base and depth in paired bytes at metre precision. Ray bounds enclose the regional decks, including distant clouds when local coverage is zero. The main view, reflected sky and shadow passes share the field. The flight renderer still limits view distance according to visibility and quality, up to 45 km. The entire flight corridor is not visible from departure.

Front evolution comes from interpolation of successive forecast hours. Cloud detail drifts with the local wind. The glider samples temperature, pressure, wind aloft, precipitation and visibility at its own location. Nearby thermal triggers and ridge clouds additionally sample their own radiation or cloud fields. There is no independent precipitation volume or separate numerical weather simulation for each valley.

SYNOP supplies temperature, dew point and wind. METAR can also adjust pressure and low cloud amount. Surface temperature and dew point use estimated height corrections of 6.5 and 2 K/km. Upper winds, radiation, boundary-layer depth, precipitation and visibility come from the forecast. Thermal development uses terrain exposure, solar heating and moist ascent. Waves use terrain, wind aloft and stability. The visual low deck can persist in stable air with estimated thickness up to 350 m independent of convective depth. Middle and upper layer heights are approximate. Terrain airflow is enabled for route weather. Turbulence retains the pilot's intensity setting. Lift, rotor, individual clouds and local gusts are simulations. This is unsuitable for real flight planning.

## Services and verification

The Vite dev and preview plugin serves GET `/api/norway-observations` from two fixed sources with a shared ten-minute cache. A static build requires an equivalent server route for station corrections. Without it the browser still uses Open-Meteo forecasts. The provider receives forecast grid coordinates. No provider credentials or raw reports are bundled. See [attribution and commercial access](../ATTRIBUTION.md#m31-bjorli-route-weather).

- `node --test tests/m31-live-weather.test.mjs tests/*weather*.test.mjs` exercises clock changes, observation gating, spatial and vector interpolation, caching, outage recovery and a controlled 241-point noon to 13:00 traverse over the real regional air surface. The route prescribes position and altitude. It is not a piloted endurance flight.
- `node scripts/m31-weather-smoke.mjs` uses Chrome, Vite, WebGPU and external services. It starts an AS 33 Me at Bjorli, checks noon, switches to now, checks movement and clock progression, then returns to custom. Station availability varies. Add `--front` for a controlled clear departure and solid eastern cloud bank, with a capture in `tmp/m31-front.png`.
- `node scripts/m31-cross-country.mjs` runs a guided AS 33 Me glide toward Molde Årø in accelerated JSBSim with fresh public data. It starts airborne at 2,600 m MSL. Add `--high` for 4,300 m or `--low` for 2,200 m. The diagnostic pilot steers with the flight controls and wind correction. Only the test driver and weather inputs change. The test ends within 500 m of the airport in plan view. Track and weather files stay under ignored `tmp/`. The count of samples within the estimated low cloud layer measures geometry only, not optical density.
- `npm run test:foundation -- --webgpu` runs the broader simulator suite and 996499 browser checks.

On 21 December 2026 an online five-position probe from Bjorli to Molde gave noon, 12:30 and 13:00 forecast low cover of about 100%, 50% and 100%. The separate current-time samples included SYNOP 01230 near departure and METAR ENML near arrival. Chrome at 1440 × 900 showed the switch from the noon forecast to current station corrections and a subsequent moving update. These are observations of the integration, not accuracy calibration.


## Spatial flight verification

On 21 December 2026 at 08:56 UTC the 4,300 m AS 33 Me run travelled 75.67 km in 2,313.19 simulated seconds at 120 Hz. It finished near Molde at 2,780 m MSL. All 1,972 checked terrain samples matched the survey, with zero failed tile loads. Five forecast batches supplied 155 weather updates. No update was stale. The current reports included Bjorli, Mannen, Tafjord, Lebergsfjellet and Molde Årø. The accelerated clock moved beyond the station window on the final leg, leaving forecast conditions alone.

Local low cover stayed between 98% and 100%. Middle cover ranged from 20% to 98%. Modelled wind at flight altitude changed from about 273° at 12.5 kt to 226° at 13.3 kt. The largest simultaneous difference in regional low cover was 28 percentage points. The controlled Chrome run separately showed a visible cloud bank with 0% at departure and 100% to the east. These checks do not establish the exact position of a real meteorological front.


Two additional 75.67 km flights checked lower starting altitudes. At 2,600 m the run took 38 min 52 s with 774 m minimum terrain clearance. At 2,200 m the glider reached the Molde arrival radius in 40 min 7 s with 383 m minimum terrain clearance and 779 m MSL at the finish. In the latter run 36 consecutive 15-second intervals intersected the estimated low deck at about minutes 17–26, then the glider emerged above it. Each interval compares the forecast at the beginning of the interval with the final sampled aircraft altitude in that interval. No stale forecasts occurred. The test used automatic guidance, with no landing, and did not record cockpit visibility along the whole route.

The production foundation check passed 551 headless tests with zero skips and the WebGPU browser checks. The Vite Chrome test separately exercised live imports and a synthetic front at 1440 × 900.

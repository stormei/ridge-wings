# M32 · Shared regional weather

RidgeWings uses the deterministic [MET Norway MEPS catalogue](https://thredds.met.no/thredds/catalog/mepslatest/catalog.html) for the Bjorli area. The [THREDDS archive](https://api.met.no/product/THREDDS) is a separate service from the point forecast API. See the [data licence and credit requirements](https://www.met.no/en/free-meteorological-data/Licensing-and-crediting) and [project credits](../ATTRIBUTION.md). The game uses open data with attribution. Running the server, storage and bandwidth still have costs.

## Deployment

Node 22.12+ on the Node 22 line runs the service without extra packages. Vite dev and preview mount the same handler automatically. For static production builds run one shared publisher per deployment.

1. Set `RIDGE_WEATHER_DIR` to a persistent, writable directory outside the public web root. The development default is ignored `tmp/weather-cache`. Set `RIDGE_WEATHER_CONTACT` to a public operator contact for the server User-Agent. The default identifies the RidgeWings project repository.
2. Run `npm run weather:serve` under supervision. The listener binds loopback on `PORT` (4198 by default). Proxy HTTPS GET requests for `/api/weather/forecast` and `/api/norway-observations` to that process, retaining query parameters and compression. Use normal edge request limits and cache identical queries for the advertised 60 seconds. Route all game instances to that one publisher. The cache has no distributed lock.
3. Warm the server before accepting players. A successful GET of `/api/weather/forecast?cells=0,0` returns a run, freshness flag and one column. Allow several minutes on initial setup. If the publisher is unavailable the simulator keeps its prior conditions. A static-only deployment has custom weather.
4. Optionally configure [Frost](https://frost.met.no/authentication.html) after reviewing its service and data terms. Supply a free registered `FROST_CLIENT_ID` to the server process only, never as a Vite client variable. Restart the server after configuration. Only public observations are requested. No credential means forecast only. The endpoint reports `unconfigured`, `ok`, `unauthorized` or `unavailable`. Individual stations can report different elements at different times. Before enabling any separate api.met.no Weather API integration a human authorized by the operator must accept its [terms](https://api.met.no/doc/TermsOfService).
5. Use `npm run weather:archive -- 2026-06-19` to offer a particular historical day. The operator controls storage and retention. The game can only read prepared dates. The archive uses the previous 21 UTC cycle to include Norwegian midnight. Older datasets may have different variable layouts. A failed download leaves existing data intact.

The map has 169 fixed columns at 25 km spacing. The browser requests at most 25 cells at once. It never supplies an upstream URL, player coordinates or credentials to the archive. Players share the same timestamped regional generation. Overlapping requests join one in-flight download. The publisher checks the catalogue about every 30 minutes with jitter, downloads changed runs and backs off for five minutes after failure. It publishes a fully decoded field and atomically replaces the disk file. An earlier forecast can continue through its validity window with a cached indication. The last 26 hours are retained where available. A cold start can fetch a preceding cycle for earlier hours today. Out-of-range times are never extrapolated.

## Forecast and simulation

The server extracts a 29 × 29 subset of the 2.5 km Lambert grid at a stride of five, then takes the nearest sample within 10 km of each regional node. This is a 25 km gameplay grid, not a 2.5 km simulation. One forecast covers 31 hourly timestamps. The subset includes surface pressure, temperature, humidity, wind, visibility, rainfall, three cloud decks, boundary-layer depth and shortwave flux. Surface elevation comes from geopotential. Fifteen sampled hybrid levels provide specific humidity, temperature and wind. The model uses pressure from the hybrid coefficients, virtual temperature for hypsometric height, vapour pressure for dew point and Lambert convergence to rotate wind into the simulator's east/south frame. The first 30 m use the surface readings. Profiles with insufficient upper coverage are rejected.

The M31 flight clock, interpolation, independent fronts, shadows, thermal development, terrain flow, mountain waves and JSBSim inputs remain in use. The forecast changes with position every 15 flight seconds. The model does not observe individual thermals or rotors. Optional station corrections use the existing age and distance weighting. Different model inputs can produce different flying conditions. No equivalence in forecast accuracy is claimed.

Commercial builds disable legacy Open-Meteo requests. Snapshots use the nearest regional node. Sites outside the loaded region retain custom weather. The old external snapshot path is restricted to local non-commercial evaluation with `VITE_LEGACY_WEATHER=1` in development. OGIMET and NOAA are no longer contacted.

## Verification

- `node --test tests/*weather*.test.mjs` covers DAP2 decoding, wind rotation, vertical levels, hourly transitions, bad keys, station fixtures, cache reuse, failed refresh, expiry, restart and commercial endpoint selection.
- `node scripts/m31-cross-country.mjs` exercises the shared cache directly with the AS 33 Me in accelerated 120 Hz JSBSim. `node scripts/m31-weather-smoke.mjs` exercises the planner, flight clock, source changes and custom fallback in Chrome. The smoke test checks for direct upstream requests. `npm run test:foundation -- --webgpu` includes the production build and WebGPU regression checks.
- On 21 December 2026 the 06 UTC MEPS subset was 7,751,376 bytes and took about 70 seconds to acquire. The normalized initial regional disk file was about 3.7 MiB. One hundred concurrent loopback HTTP requests received the same forecast. A separate controlled cold-cache test counted one catalogue lookup and one download for 100 readers. A prepared midnight snapshot and all 24 Oslo hours were checked against that day's two model runs.
- The 2,600 m airborne run flew 75.67 km to within 500 m of Molde Årø in 38 min 22 s, finishing near 1,193 m MSL. Five grid reads served 154 weather updates with none stale. The minimum terrain clearance was 765 m. At Bjorli the 09 UTC profile had 14 usable upper wind levels plus the surface wind. Chrome at 1440 × 900 exercised noon and now. This was a forecast-only flight. No station credentials were used. No cloud service was deployed.

## Frost observations and station comparisons

Set the server environment variable `FROST_CLIENT_ID` from a [registered Frost account](https://frost.met.no/authentication.html). For local testing only, the server can also read a single `FROST_CLIENT_ID=...` line from ignored `tmp/m32/frost.env`. Vite denies access to this filename. Use the environment for production. Restart the publisher after changing the credential. Never add a client secret or use a Vite client variable.

The regional source search selects WMO stations with elevation and coordinates. The publisher requests the default levels and time offsets with quality codes 0–4 per the [Frost API guide](https://frost.met.no/howto.html). It keeps recent wind pairs together while accepting newer thermometers independently. Wind and temperature observations with explicit nonstandard sensor heights are excluded. The in-flight weather panel distinguishes missing configuration, failed authorization, unavailable service and lack of eligible observations. Last known reports age out after three hours. All measurement times must precede or equal the simulation and retrieval clocks.

Run `node scripts/m31-weather-smoke.mjs --frost` to require real observations in Chrome. The separate `--station-fixture` check injects a known wind and temperature at the browser service boundary. Run `node scripts/m31-cross-country.mjs --compare-frost` for a recent completed weather window. It requests three hours of observations once, starts 45 minutes before acquisition, and advances the observation clock with the simulated aircraft. This allows time matching during accelerated playback. Reports are gated by observation time, not by the actual publication delay. Output is in ignored `tmp/m32/frost-flight/`. Missing credentials or insufficient station coverage fail this check. The Frost comparison waits for any pending MEPS refresh and fails if any sample uses a stale forecast. Interactive clients can still use the previous forecast while the publisher refreshes.

### Independent reference replay

For this check only, the local files `tmp/m32/check-synop` and `tmp/m32/enml.json` held WMO block 012 SYNOP reports from [OGIMET](https://www.ogimet.com/) and ENML METAR reports from [NOAA Aviation Weather Center](https://aviationweather.gov/data/api/). These reports are not shipped in the game. With the matching 06 UTC MEPS run cached, the command was `node scripts/m31-cross-country.mjs --compare-reference --utc=2026-12-21T06:13:00Z`.

The automated AS 33 Me started airborne at 2,600 m MSL and reached the 500 m Molde Årø arrival radius in 39 min 46 s after 75.67 km, with minimum clearance 794 m. All 160 weather samples had eligible observations. No landing was attempted. The comparison selects stations within 10 km and the latest observation no more than 45 minutes before closest approach. It uses surface winds and adjusts temperatures to station elevation at 6.5 K/km. The flight column includes that station’s correction. The withheld column resamples the model at the exact report location and time with that station excluded from RidgeWings corrections. The underlying forecast may itself assimilate observations.

| Station | Report UTC | Closest pass UTC | Distance km | Observed / flight / withheld °C | Observed / flight / withheld m/s | Wind from degrees, same order |
| --- | --- | --- | ---: | --- | --- | --- |
| Bjorli 01230 | 06:00 | 06:15:15 | 0.60 | −2.90 / −2.72 / −1.08 | 1.00 / 1.00 / 0.91 | 020 / 019 / 241 |
| Mannen 01220 | 06:00 | 06:31:00 | 2.59 | −4.30 / −4.52 / −4.72 | 1.00 / 1.07 / 2.37 | 010 / 008 / 347 |
| Molde ENML | 06:50 | 06:52:45 | 0.68 | 3.00 / 3.00 / 3.96 | 1.54 / 1.70 / 1.49 | 020 / 016 / 310 |

The held-out mean absolute errors were 1.07 °C and 0.50 m/s for scalar speed. Mean wind vector error was 1.67 m/s. Light winds and a 25 km grid complicate local direction estimates. Three stations on one morning do not validate winds aloft, convection or wave strength.


### Authenticated Frost flight · 21 December 2026

The first accelerated flight finished while the publisher was refreshing its cached 06 UTC forecast. The repeat used the 09 UTC MEPS run and authenticated Frost observations. The AS 33 Me flew from Bjorli at 11:03:38 UTC to within 500 m of Molde Årø at 11:41 UTC. The 120 Hz automated JSBSim run covered 75.67 km in 37 min 23 s, starting at 2,600 m MSL and ending at 1,202 m MSL with 775 m minimum terrain clearance. It ended airborne. Nine stations contributed across 150 updates. All 150 included observations and none used a stale forecast.

The same comparison method as above gives the following surface values. Each triplet shows the Frost measurement, the corrected flight at closest approach, then the estimate with that station withheld. Temperature and wind report times are listed separately in UTC.

| Station | Temp / wind UTC | Distance km | Temperature °C | Speed m/s | Wind from degrees |
| --- | --- | ---: | --- | --- | --- |
| Bjorli 01230 | 11:00 / 11:00 | 0.07 | −1.50 / −1.49 / −1.01 | 1.00 / 0.94 / 0.71 | 063 / 066 / 211 |
| Marstein 01232 | 11:00 / 11:10 | 0.33 | 1.00 / 2.14 / 3.25 | 0.90 / 0.91 / 0.88 | 153 / 153 / 153 |
| Mannen 01220 | 11:00 / 11:00 | 2.06 | −4.50 / −5.71 / −6.79 | 1.10 / 1.00 / 1.99 | 167 / 158 / 060 |
| Molde lufthavn 01217 | 11:20 / 11:40 | 0.90 | 3.00 / 3.06 / 3.59 | 1.60 / 1.71 / 2.37 | 055 / 063 / 057 |

Held-out mean absolute errors were 1.41 °C and 0.49 m/s, with a mean wind vector error of 1.25 m/s. Marstein (67 m) and Mannen (1,294 m) retained opposite temperature biases of about 1.2 °C after correction. Wind direction without local reports was particularly uncertain at Bjorli and Mannen. This single light-wind case cannot establish accuracy aloft. The accelerated flight replayed a recent observation window. A separate Chrome check used the current clock and the live Frost latest-report endpoint.

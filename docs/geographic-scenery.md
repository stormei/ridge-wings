# Scenery along a flight

The interactive simulator uses the aircraft position and the visible terrain rings on every flight. The departure keeps its existing scene. All other entries in the airport catalogue are candidates for arrival, with no per-aircraft or launch-mode allowlist. No extra URL switch is required. The simulator preserves explicit scenery comparison flags, editor exclusions and tree and traffic settings.

| Condition | Arrival work |
| --- | --- |
| Within 14 km horizontally | Prepare the site behind a hidden root |
| Within 11 km with zoom 12 or finer covering the field | Show the runway and local scenery, update vegetation |
| Within 5 km with zoom 14 or finer | Allow detailed airfield objects, with their existing close-range visibility limits |
| Beyond 18 km | Abort pending work and release the arrival scene |

Terrain surveys are requested by tile bounds, independently of these object distances. Regional settlements and priority landmarks use their own spatial indices within the Bjorli region. A flight can therefore see features between airports. The game canvas reports arrival phases in `data-scenery-regions` and Bjorli building readiness in `data-arrival-airfield`.

## Adding scenery

* Register the airport in the existing catalogue in `src/app/game.js`. All entries share the runway builder, grading and vegetation path. Put site-specific objects and their update and disposal hooks in `src/scenery/arrival-scenery.js`. New assets still need a loader.
* Use `siteFrame` in `src/scenery/terrain/scenery-regions.js` to convert the simulator's east/south coordinates and relative altitude. The longitude scale changes by the ratio of the departure and site latitude cosines. The local terrain view shares the current meshes. A 580 m vertical offset separates Molde and Bjorli.
* Register elevation overrides in `src/scenery/terrain/site-terrain.js`. Preserve the distinction between local airfield contact data and visual alpine relief. No aircraft or JSBSim parameters change.
* Bjorli owns its field upgrades through M79, including the apron, clubhouse, parking, equipment, trees and grass. The field settings are independent of renderer milestone flags. The arrival also uses the mapped Rauma channel and local elevation surveys. Molde has buildings, bridge, road traffic and vessels. Vågå and Schänis have their mapped scenery. Voss and Starmoen have local elevation grids. Regional survey selection includes Alpine and Trollveggen terrain in Norway and Swiss terrain in Switzerland.

## Verification

Run `npm run dev` and then the following in a second terminal. Set `SCENERY_URL` for another local Vite dev port.

```sh
node --test tests/scenery-regions.test.mjs
node scripts/check-scenery-arrival.mjs
node scripts/check-scenery-arrival.mjs --reverse
npm run test:foundation
npm run build
```

The Chrome check intercepts the dev module in one Playwright page. It starts at the departure, then moves the aircraft position and camera through an inbound point, overhead view, low apron, runway and a point 20 km away. It checks terrain contact and retirement, and requires three grounded Bjorli buildings. Inspect the screenshots in the printed directory under ignored `tmp/`. This is a streaming and visual check. It does not simulate the intervening distance or measure frame pacing.

External imagery and elevation services can reject requests. In the Molde test some ArcGIS zoom 19 imagery used coarser parent tiles and the optional live Molde elevation service was unavailable. Packaged terrain and airfield assets remained available. Weather selection and the separate cinematic playback runtime retain their existing setup. The airport catalogue does not automatically migrate a new departure-only shader or provider.

## Local results

Chrome 159 on Apple M5, 16 GiB, WebGPU. The scripted 1280 × 800 approach from Molde reached the detail phase with 3/3 grounded buildings and zero model errors. The low view showed the clubhouse, hangar, apron equipment and windsock. The centre sample was 583.04 m MSL, including the 4 cm terrain mesh lift. At 20 km the arrival record and building status cleared.

A separate 1440 × 900 production check with M81 enabled completed cold start, climb, reset to final, rollout and parking with no page errors or failed pipelines. This run preceded the last outlying survey and land-cover additions. Use `M81=1 M74_URL=http://127.0.0.1:4286/ node scripts/m74-flight.mjs pace` against a running production preview. The final bundle built successfully. The focused scenery, terrain, vegetation, Babylon and milestone suites passed 527 tests. Foundation passed 651 checks. The suites overlap.

The reverse check from Bjorli reached Molde detail at 3.04 m MSL and cleared the arrival on exit. Both directions passed with default URL settings for the AS 33 Me. Other airports and launch modes have no individual browser verification in this run.

## Water and light along the route

All interactive departures prepare a compatible sky, shadow, terrain and reflection pipeline at startup. The flight position selects the active data. This avoids replacing shaders in the middle of a flight. Explicit comparison settings and isolated editor views remain available.

* The regional water adapter converts motion, visible terrain bounds, elevation samples, lake masks and river mouths between flight coordinates and the original NVE sheets. The sea and the mirror remain in flight coordinates. The local river meshes, the shore distance textures and the lake terrain cutout share a projected frame. The primary Lesjaskogsvatnet polygon is at 611 m MSL. Survey overlays retain submerged lake beds.
* The moving window requests the present and predicted neighbourhoods using the existing two-minute forecast. The coast overview and nine local slots use the flight origin's projection. A departure outside the surveyed region cannot create new hydrographic coverage. Water outside the regional pack still depends on available local data.
* The observer position updates the sun direction at 100 m intervals using the selected UTC instant. The regional daylight correction is strongest within 165 km of Bjorli and fades out over 45 km. The airfield lighting adjustment is strongest within 10 km and fades out by 20 km. These are visual blending choices. The weather and flight model are unchanged.
* Use the canvas attributes `data-flight-lighting`, `data-hydro`, `data-coast` and `data-lake-mirror` to inspect the observer, water tiles, active shoreline and reflected plane. Mirror heights are relative to the departure datum.

Run these additional checks on a local Vite dev server. The browser checks use scripted camera positions in one running session per route. They do not measure uninterrupted flight performance.

```sh
node --test tests/flight-region.test.mjs tests/scenery-regions.test.mjs tests/*water*test.mjs tests/*daylight*test.mjs tests/m3[6-9]*test* tests/m4*test* tests/babylon-*test*
npm run typecheck:water
npm run test:water
node scripts/check-scenery-arrival.mjs --water
node scripts/check-scenery-arrival.mjs --water --reverse
SCENERY_FROM=oppdal SCENERY_URL='http://127.0.0.1:4173/?aircraft=as33&sceneryreview=explorer' node scripts/check-scenery-arrival.mjs --water
```

Chrome 159 on Apple M5, 16 GiB, WebGPU, 1280 × 800. Molde to Bjorli loaded nine water sheets, 96 nearby channels, all three grounded buildings and the Lesjaskogsvatnet shoreline. Bjorli to Molde loaded nine coastal detail tiles and reflected at −582.96 m relative to the departure, or 0.04 m MSL. Inspected the lake islands and the fjord coastline visually. Neither run recorded shoreline failures. The water type check, 42 water tests, 331 focused tests, 651 foundation checks and production build passed. Suites overlap.

The AS 33 Es Explorer check from Oppdal reached the same three grounded buildings, nine water tiles and 96 channels at the lake. The final AS 33 Me checks assert the plane against the surface elevation within 1 cm. They measured 608.04 m relative to Molde at the lake and −582.96 m relative to Bjorli on the fjord. The renderer uses 4 cm of clearance for authored water and 6 cm for streamed NVE triangles.

For production verification run `FLIGHTLINE_BUILD_DIR=tmp/watergeo-final FLIGHTLINE_SMOKE_DIR=tmp/watergeo/smoke node scripts/babylon-flight-smoke.mjs` after building into that directory. The test requests native output for its fixed 1.75 DPR assertions. Normal flights retain adaptive output. It checks five compressed terrain scans on supported hardware plus both M79 asphalt images, which replaced the legacy sixth compressed scan.

The production smoke test passed at Bjorli using the regional conditions cloud mode for its plume and wisp shader checks. The smoke test also checks the combined mountain and cloud beam on trees and terrain. The 2048 × 2048 GPU atlas matched the full upload with zero differing pixels. The scripted AS 33 Me arrivals used the default user settings instead of these smoke-test overrides. The Oppdal check preceded the 2 cm lake mirror correction.

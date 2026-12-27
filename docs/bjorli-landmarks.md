# Bjorli scenery shortlist

[Sortable CSV](bjorli-landmarks.csv) · [GeoJSON map](bjorli-landmarks.geojson) · [Attribution](../ATTRIBUTION.md#bjorli-landmark-research)

The shortlist covers 240 sites within 50 km of Flightline’s ENLB origin. I chose this radius to include the Romsdalen–Åndalsnes corridor while concentrating on short flights. There are 45 sites within 5 km, 81 within 10 km and 118 within 20 km. The selection includes 57 transport sites, 57 buildings or settlements, 52 landforms, 40 water or wetland features, 23 waterfalls and 11 ice features.

## First 16 sites

Start with the Verma group. The arch, gorge and falls are close enough to review in one pass. A shared river profile should keep the rail deck, rock, foam and falling water aligned. Then work back toward the home field, where small errors are visible on every approach.

| Review area | Sites | What should read from the cockpit |
|---|---|---|
| [Verma](https://www.visitnorway.com/listings//kylling-bridge-and-vermafossen-waterfall/13781/) | Slettafossen, Øverdal church, Kyllingbrua, Vermafossen | A narrow white slot upstream, a steeple, light through the masonry arch and a separate waterfall on the valley wall |
| [Home circuit](https://www.visitnorway.com/plan-your-trip/getting-around/by-train/rauma-line/) | Einbubrue, Bjorli station, Bjorli ski area, Rånåkollen | A crossing east of the field, a railway curve below open ski runs and a distinct summit to the west |
| East toward Lesjaverk | Lesjaskog church, Lesjaskogsvatnet | A tower at the village and a continuous lake outline with both outlets intact |
| [Romsdalen](https://www.visitnorway.com/listings/trollveggen/13778/) to Åndalsnes | Trollveggen and Trollryggen, Romsdalshornet, Nesaksla and Romsdalsgondolen | Contrasting silhouettes across the valley and the gondola line above town |
| [Trollstigen](https://www.nasjonaleturistveger.no/en/routes/geiranger--trollstigen/trollstigen/) | Viewpoint and bends, Stigfossen | Switchbacks that sit on the slope and cross the waterfall at the correct height |
| [Eikesdal](https://www.visitnorway.com/listings/the-mardalsfossen-waterfall-20-06-20-08/13730/) | Mardalsfossen | Distinct upper and lower drops with seasonal flow |

## Additional sites

Filter the batch column to Expansion for the 110 additions. Start with Løskam and Lykkja, both within 1 km of the airfield. For longer flights, follow the railway to the Vermatunnelen portal area northwest or to [Dombås station](https://www.banenor.no/en/traffic-and-travel/railway-stations/-d-/dombas/) southeast. The [Lesjaverk ironworks](https://snl.no/Lesjaverk) and [Lesja museum](https://www.gudbrandsdalsmusea.no/lesja) suggestions use village pins. Survey the actual compounds before positioning assets.

## Using the list

Priority 1 (red) covers the 16 anchor sites above. Priority 2 (teal) adds 87 sites that help identify valleys, settlements and routes. Priority 3 (blue) adds 137 local details and more distant features. Each row counts one site, including grouped structures. Sort by km for work near the field. Open the GeoJSON in a GIS and label points by name. Each point links to its source and an OpenStreetMap inspection view.

These are proposals for additions or refinement. Check existing coverage from a Bjorli departure before building. Reuse the [lake work](m15-validation.md), [Trollveggen terrain](../src/scenery/terrain/troll-detail.js) and [Åndalsnes bridges and gondola](../src/scenery/andalsnes/andalsnes-transport.js) where available. The normal ENLB terrain stream includes [16 first-priority sites](#enlb-integration) and [87 second-priority sites](#priority-2-integration).

GeoNames provides 237 locators. Norwegian Scenic Routes provides the Trollstigen and [Gudbrandsjuvet](https://www.nasjonaleturistveger.no/en/routes/geiranger--trollstigen/gudbrandsjuvet/) viewpoints. [Vermafossen](https://en.wikipedia.org/wiki/Vermafossen) has a representative point along the cascade. Distances use a 6,371 km sphere from 62.235° N, 8.245278° E in game.js. Bearings are initial degrees clockwise from true north. These values describe the pins only. The ski area uses the village centre, the wall uses a ridge point and the gondola uses the summit area. Verify footprints, current structures, seasonal flow and ice boundaries before detailed modeling. No site survey or complete asset audit was performed.

Check the exports from the repository root with Node 22.

```sh
node --input-type=module <<'JS'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const {features} = JSON.parse(readFileSync('docs/bjorli-landmarks.geojson'))
assert.equal(features.length,240)
for (const key of ['source','name']) assert.equal(new Set(features.map(f=>f.properties[key])).size,240)
const rad = Math.PI/180
for (const {geometry,properties:p} of features) {
  const [lon,lat] = geometry.coordinates
  assert.deepEqual([lon,lat],[p.longitude,p.latitude])
  const d = 6371*Math.acos(Math.sin(lat*rad)*Math.sin(62.235*rad)+Math.cos(lat*rad)*Math.cos(62.235*rad)*Math.cos((lon-8.245278)*rad))
  assert.ok(d<=50 && Math.abs(d-p.km)<0.0051)
}
JS
```

## ENLB integration

Run `npm run dev` and open [Kyllingbrua in Terrain Explorer](http://127.0.0.1:4173/?location=bjorli&aircraft=as33me&preview=cockpit&cockpitinspect=1&viewtrack=replay&foundation=1&sceneryreview=explorer&viewpoint=kylling). Substitute the actual Vite port if occupied. Select another viewpoint in the menu. Allow the ground textures and terrain rings to settle after jumps. Append `&landmarks=0` and reload for the previous scenery.

The [landmark layer](../src/scenery/bjorli/priority-landmarks.js) batches static components by site. It checks distance every 300 ms with a 450 m exit margin and rebuilds at most one procedural model per check. It retains the bridge asset after first use. The three mountain sites are surveyed terrain. Ground detail uses the same triangle sampler as the regional roads. Tree exclusion corridors follow the mapped pistes, lifts, falls and tracks.

| Viewpoint | Integrated detail | Limits |
|---|---|---|
| kylling, rail | Curved stone bridge, rail approaches and east tunnel mouth | Short local railway sections |
| einbu | Einbubrue bank seats and curved fascia under the M25 deck | Uses the existing road profile |
| station | Bjorli station, roof, canopy, platform and track | Simplified façade, one through track |
| ski | Bjorliexpressen and five other lift lines, towers, chairs and piste clearings | Summer, static equipment |
| lesjaChurch, overdal | Lesjaskog and Øverdalen timber churches with different tower positions | Approximate massing, roof colours and window bays |
| lake | Lesjaskogsvatnet island margins, outlet rocks and reeds on the original water mask | Inferred shoreline details |
| slettafossen, vermafossen, mardalsfossen, trollstigen | Four mapped watercourses with moving foam | Fixed flow. No operating schedule or fluid simulation |
| trollstigen | Road retaining walls, viewing platform and walkways around Stigfossen | Steep curves still depend on road and ground resolution |
| nesaksla | Summit terminal, walkways and existing animated Romsdalsgondolen | Cable anchor ground elevations sampled from the 10 m grid |
| ranakollen, horn, trollveggen | Rånåkollen, Romsdalshornet and Trollveggen relief | Height fields cannot represent overhangs |

These visual changes leave the flight model, ground contact and atmospheric terrain unchanged. Terrain can intersect small details during streaming. The sites are visual references without dedicated collision geometry.

### Kyllingbrua

[Blender master](../assets/source/bjorli/kyllingbrua.blend) · [GLB](../assets/source/bjorli/kyllingbrua.glb) · [Generator](../assets/source/bjorli/build_kyllingbrua.py)

The [published length and main span](https://www.broer.no/bro/index.php?ID=60) are 76 m and 42 m. The generator maps the nominal bridge onto all eight points of [OSM way 468146099](https://www.openstreetmap.org/way/468146099). This stretches its longitudinal dimensions by about 1.4% to follow 77.09 simulator metres. The GLB anchor is east −9630 m, south −11476 m, 258.74 m MSL. Adjacent ways 114582631, 1389116184 and 1389116186 supply approach geometry. The east approach ends at the entrance of mapped tunnel 61378994. Portal architecture is estimated and the tunnel interior is closed.

Rail heads descend from 258.98 to 258.50 m MSL, estimated from the approaching embankments with 0.46 m allowance for track. The terrain adjustment blends out across 7 m on the approaches. At the fourth mapped bridge vertex the terrain is about 200.6 m MSL, giving 58.2 m of clearance to the modeled rail head. Side arches, pier shape, gauge details and masonry colours are approximations. Measurements describe the simulator data. They have no engineering or navigation use.

Rebuild both generated assets with `blender -b --factory-startup -t 4 --python-exit-code 1 -P assets/source/bjorli/build_kyllingbrua.py` using Blender 5.2.1. The script also renders a local preview in /private/tmp.

### Visual terrain

The [survey bounds](../src/scenery/terrain/bjorli-surveys.json) describe north-first pixel edges in EPSG:4326. Samples are little-endian unsigned 16-bit decimetres MSL. Each patch blends into the underlying terrain at the edges. The original crest sheet takes precedence over the additional north-face survey. The grid worker and fallback share the same sampler.

The [Kartverket export service](https://hoydedata.no/arcgis/rest/services/NHM_DTM_25833/ImageServer/exportImage) used F32 TIFF, bilinear interpolation and EPSG:4326 input and output. The table records each requested box and the crop from the returned GeoTIFF. Use the actual TIFF geotransform since the service expands some boxes to keep equal angular pixel spacing. Round the selected heights times ten to the nearest integer.

| File suffix | West, south, east, north | Request pixels | Crop left, top, width, height |
|---|---|---|---|
| bridge | 8.055, 62.335, 8.064, 62.341 | 1080 × 720 | 235, 180, 620, 360 |
| rana | 8.156, 62.242, 8.174, 62.250 | 460 × 445 | 70, 118, 320, 260 |
| horn | 7.777, 62.487, 7.795, 62.495 | 460 × 445 | 80, 120, 300, 240 |
| wall | 7.715, 62.492, 7.733, 62.501 | 960 × 480 | 0, 0, 960, 480 |
| sletta | 8.0735, 62.322, 8.0825, 62.3265 | 960 × 480 | 280, 120, 400, 240 |

### Checks

```sh
node --test tests/bjorli-landmarks.test.mjs tests/m20-*.test.mjs tests/m21-*.test.mjs tests/m23-settlement.test.mjs tests/m25-roads.test.mjs tests/terrain-grid.test.mjs tests/terrain-explorer.test.mjs tests/as33-flight.test.mjs tests/as33me-flight.test.mjs
npm run build -- --outDir tmp/p1/dist
```

The focused suite passed 37 tests, including the two AS 33 flight checks. The landmark checks read the exported GLB, compare the steel at both joins with the approach mesh, verify the inner footings against the terrain, and check model attributes, vegetation corridors and unloading. The production Vite build included the GLB and all five elevation files.

Chrome WebGPU inspection used the AS 33 Me Terrain Explorer at 1152 × 720. The 15 original views covered all 16 sites, with Trollstigen and Stigfossen in one view. A second Kyllingbrua view follows the track from the west. During long jumps partial terrain temporarily obscured the cascades. In production, the Trollstigen and Mardalsfossen views showed the complete drops when all seven rings were visible and the terrain activity counters for loading, blending and pending work were zero. These are static scenery inspections. Continuous flight performance, seasonal discharge and collision behavior were outside the checks.

## Priority 2 integration

All 87 Priority 2 records are available from the Terrain Explorer menu under **P2**. The [site data](../src/scenery/bjorli/secondary-sites.json) uses keys p16 through p102 from the zero-based inventory order. Run `npm run dev` and open [Lom stavkyrkje](http://127.0.0.1:4173/?location=bjorli&aircraft=as33me&preview=cockpit&cockpitinspect=1&viewtrack=replay&foundation=1&sceneryreview=explorer&viewpoint=p98). Change the port to match Vite when necessary. The same objects load during regular ENLB flights. The existing `landmarks=0` switch disables both priority layers and restores the original settlement models.

| Sites | Scenery | What is approximate |
|---|---|---|
| 16 terrain features | Local elevation patches for all ridges, summits, saddles and valleys | Final resolution depends on terrain ring spacing. The existing metre-scale Trollveggen crest takes precedence. |
| 15 crossings | M25 deck sections with shared road joins, girders, end seats and Dambrue supports | The closest mapped road spans are used for Hammerbrue and Mongebrua, about 250 and 620 m from the respective pins. Those historical identifications remain uncertain. |
| 12 falls and rapids | Animated water on local river sections including Svarthølfallet and Nilsspranget | Widths, selected reach lengths and discharge are estimates. Mongefossen has no seasonal cutoff. |
| 9 lakes and 4 wetland or island sites | NVE shore sections, boulders, gravel and sedge around selected banks and channels | Existing water planes and masks supply the wider basins. Reservoir levels are static. |
| 7 farms | Fencing and bale stacks alongside the existing mapped local roof groups and drives | Yard equipment and fence layouts are illustrative. |
| 5 churches | Individual footprint orientations, roof arrangements, towers, windows and entrances, including [Lom’s raised nave and ridge ornaments](https://www.lomstavechurch.no/en/about) | Roof pitch, spires, ornament and colours are simplified. |
| 4 stations and 1 tunnel | Local sections of rail, mapped platforms where available, Dombås branches and both mouths of Vermatunnelen | Only short approaches are exposed at tunnel way 61378991. Tunnel interiors are closed. |
| 3 lodges, 4 villages, school and museum | Selected mapped compounds including Lesja bygdetun, Aursjøhytta, Pyttbua and Vakkerstøylen | Representative roofs, with simplified façades and heights. Village models replace selected buildings in the regional settlement. |
| 5 other structures and sites | Lesjaverk furnace ruin, Gudbrandsjuvet walkway and Valldøla, Åndalsnes piers and rails, Brunshaugen pad and hangar, glacier surface | The furnace position is estimated east of the [historic farm](https://snl.no/Lesjaverk). Pier levels, rail grades, walkway supports and pad paint are visual estimates. NVE calls the glacier containing the Skridulaupbreen pin Sandåbreen. Its 2019 survey does not capture subsequent retreat. |

The 71 object groups use terrain-conforming procedural geometry, sharing materials and a round-robin budget of one build per 300 ms with Priority 1. The glacier follows its outer and interior margins in 24 m strips. Nearby ground mesh replacements, position updates and ring moves trigger refitting. Rapid jumps may show temporary clipping or delayed structures. Allow the destination and all seven rings to load. Surface details can intersect the terrain on steep slopes. Models have no dedicated collisions and do not modify the JSBSim contact surface, flight dynamics or atmospheric relief.

The [27 survey rectangles](../src/scenery/terrain/secondary-surveys.json) include 16 landforms, 10 waterfall sites and Gudbrandsjuvet. Export each box from the Kartverket service described above at 281 × 281, EPSG:4326, bilinear F32 with adjustAspectRatio=false. Each spans 840 m in ENLB coordinates except the 360 m gorge sheet. Round elevations to unsigned little-endian decimetres and concatenate north-first rasters at the listed sample offsets. The 4,263,894-byte file is decoded once with the other visual surveys and shared with the grid worker. Missing coverage falls back to the existing terrain.

### Priority 2 verification

```sh
node --test tests/bjorli-*.test.mjs tests/m20-*.test.mjs tests/m21-*.test.mjs tests/m23-settlement.test.mjs tests/m24-architecture.test.mjs tests/m25-roads.test.mjs tests/terrain-grid.test.mjs tests/terrain-explorer.test.mjs tests/thermal-vision.test.mjs tests/as33-flight.test.mjs tests/as33me-flight.test.mjs
npm run build
```

The regression checks compare inventory names, all survey offsets, bridge endpoints and road chainage, generated attributes, site residency, in-place refitting and unloading. Chrome WebGPU checks used the local Vite Terrain Explorer with the AS 33 Me at 960 × 600. Representative views included Dambrue, Sogge bru, Lesja museum, Dombås station, Brunshaugen, Lom, Motjønnet, Gudbrandsjuvet, Mongefossen, the glacier and Åndalsnes. These are static inspections. No continuous flight timing or complete visual audit of all 87 sites was performed.

## Mardalsfossen before regulation

Open the [valley view](http://127.0.0.1:4186/?location=bjorli&aircraft=as33me&preview=cockpit&cockpitinspect=1&viewtrack=replay&foundation=1&sceneryreview=explorer&viewpoint=mardalsfossen) and press H to hide the panel. This interpretation represents a strong natural snowmelt day. [NVE’s historical discussion of flow](https://publikasjoner.nve.no/fossekallen/1988/fossekallen1988_05.pdf#page=19) notes that natural discharge varied. [Store norske leksikon](https://snl.no/Mardalsfossen) describes the regulated falls. The scene uses a constant high-flow treatment, with no reconstruction of daily discharge or hydropower operation.

The Mardal visual survey uses the same Kartverket export and encoding as the other P1 sheets. Request 561 × 561 pixels centred on east −6420 m and south −26520 m, extending 420 m each way with adjustAspectRatio=false. Use the pixel-edge bounds from bjorli-surveys.json. This terrain affects the visible surface only.

The [geometry](../src/scenery/bjorli/mardalsfossen.js) joins the mapped river on the terraces. The selected launch and impact points differ in elevation by approximately 257 and 190 m on this sheet. These are modeled airborne sections within the full cascade. Water leaves each lip on a gravity curve with lateral spread and an estimated forward throw. The shader uses travel time for streaks and foam. Crossed translucent layers around the two impacts approximate mist. Curtain widths, spray and colour are artistic estimates. Other waterfalls retain their original shader. Check the terrain profile and both plumes with `node --test tests/bjorli-landmarks.test.mjs` and inspect the fully loaded valley view in Chrome WebGPU.

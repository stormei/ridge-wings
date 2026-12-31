# Bjorli village buildings

The default Bjorli scenery uses the [ENLB survey](../src/scenery/bjorli/village-survey.json),
[Blender village models](../assets/source/bjorli/bjorli-village.blend) and
[procedural site models](../src/scenery/bjorli/village-models.js).
Custom sites follow terrain ring rebuilds.
No online image or elevation requests are needed for these models in flight.

## Visual references and assumptions

* The [station photograph](https://commons.wikimedia.org/wiki/File:Bjorli_Station_2009.jpg)
  informed the dark siding, cream joinery, paired chimneys, nameboard, clock
  and lower freight wing. The existing platform and railway retain their alignment.
* [Bjorliheimen](https://paturnorge.no/overnatting/bjorliheimen-fjellhotell)
  and [Street View near the hotel](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=62.2522,8.2156&heading=50)
  informed the offset wings, projecting entry and flagpoles.
* [Street View near YX](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=62.2584,8.2057&heading=350)
  informed the timber shop, blue supports, red fascia and open pump islands.
* The two chairlift machinery houses use the ENLB building dimensions and
  existing cable directions. Supports, glazing, heights and finishes are estimates.
  Larger regional cabins have procedural timber entry decks, handrails and posts.

Dimensions and placement come from the ENLB map and elevation data. Photos and
Street View were visual references only. No imagery, panoramas or extracted
Google geometry are included. Window spacing, colours, canopy details and
unseen elevations are approximations. The references span different years.
Roof intersections, sloping foundations and differences between the underlying
aerial imagery and newer outlines may be noticeable at ground level.

## Reproduce the survey

From the repository root, prepare the M23 ways cache used by
[scripts/m24-local.py](../scripts/m24-local.py), then run
`.venv-terrain/bin/python scripts/bjorli-village-survey.py` with NumPy, Pillow,
Shapely 2, Node and curl installed. The script caches eight pairs of NHM surface
and terrain sheets in the ignored tmp/bjorli-roofs directory. The provider
may update the rasters. The checked-in JSON pins the resulting measurements.

Keys are indices in BJORLI_VEGETATION_EXCLUSIONS.structures. Each value holds
an optional [peak above ground, rise, ridge axis] and an optional open polygon
in ENLB east/south metres. Axis 0 follows local width and 1 follows depth.
Regenerate after changing the structure order. M23 polygons are matched by
centre, area and containment, then simplified at 22 cm. The original local
airfield joinery layer retains its rectangular plans and detailed GLB facilities.

The fit subtracts bare ground from the 1 m surface and excludes the outer
80 cm of each plan. It compares two symmetric gables, rejects outliers and
requires enough roof returns and a plausible eave and slope. Trees, stepped
roofs and old imagery can still bias results. Missing fits use existing profiles.
The data contains 992 roof fits and 1,323 detailed outlines across 1,711 distinct
entries, including fallback records superseded by custom sites. Of the roof
fits, 74 apply to the instanced layer and 918 to regional records before
landmark replacement. The building survey is visual only.

## Checks

Run `node --test tests/bjorli-*.test.mjs tests/m23-settlement.test.mjs tests/m24-architecture.test.mjs tests/m25-roads.test.mjs tests/terrain-explorer.test.mjs`.
The 68 checks passed. The isolated production bundle also passed using
`node --input-type=module -e "import {build} from 'vite'; await build({logLevel:'error',build:{copyPublicDir:false,outDir:'/private/tmp/enlb-buildings/dist'}})"`.

With Vite running, open
[Terrain Explorer](http://127.0.0.1:4186/?location=bjorli&aircraft=as33me&preview=cockpit&cockpitinspect=1&viewtrack=replay&foundation=1&sceneryreview=explorer&viewpoint=station).
Select Bjorli station, Bjorliheimen, YX Bjorli and Bjorli ski lifts.
Checked those four views in headless Chrome at 1152 × 720 after seven terrain
rings loaded. These were static visual checks. Flight frame times were not measured.

## Bjorli 10 km building review

The local rectangular buildings now derive the ridge, gable trim, gutters
and chimney from the same transform as the roof instance. Its ridge runs
along local Z. The width and depth swap when the fitted axis turns by 90°.
The 74 local fits take precedence. Unfitted livestock halls above 550 m²
use an estimated sheet roof with a rise of 16% of the short span, capped at
3.4 m. The site models and replacement hangars keep their existing locations.

Within 1,550 m, the normal ENLB setup uses one layout for both facade panels
and solid trim. It suppresses the fallback grid of windows. Sheds have utility
doors, livestock buildings have high windows, homes get projecting sills and
entrance steps. The surrounding cabin layer adds timber rails and steps to
eligible frontages. These are estimates from building type and footprint.
Door orientation, window count and individual boards have no survey data.

* The [Bjorli station winter photograph](https://commons.wikimedia.org/wiki/File:Bjorli_Station_2009.jpg)
  shows the change from horizontal boards to vertical gable siding, pale corner
  boards, warm masonry chimney stacks and a peaked door surround. The review
  keeps the summer roof clear of snow.
* The [Paturnorge exterior photographs](https://paturnorge.no/overnatting/bjorliheimen-fjellhotell)
  and [Bjorliheimen's own gallery](https://www.bjorliheimen.no/overnatte/)
  informed the dark timber wings, white casements, glazed low wing, gabled
  porch and covered timber sign. The sign location, lettering, pennants
  and courtyard layout are approximate. Pane shading is baked into vertex
  colours. Ground contact follows the terrain under each wing.
* [Bjorli airfield aerial views](https://norskeflyplasser.no/flyplass/bjorli/)
  provided landscape context. The simulator uses its existing map data.
  All new geometry and facade masks are procedural. No photo pixels or
  external models were added to the project.

Use the Station and Hotel scenery review buttons or capture the fixed views
with the following commands. The local pass5 build predates the building
changes. Use the village comparison only when that reference is present.

```sh
npm run build -- --outDir tmp/b10/village7
node scripts/bjorli10-views.mjs tmp/b10/village7 landmarks7 station hotel
node scripts/bjorli10-gallery.mjs landmarks7
node scripts/bjorli10-views.mjs tmp/b10/village7 village7 village farm
node scripts/bjorli10-compare.mjs pass5 village7
```

The station and hotel were checked in Chrome WebGPU at 1280 × 800 across
the three summer lighting presets. Close views show the change in station
boarding, the canopy and the lettering on both sites. Flat porch surfaces,
unfurnished yards, simplified approach roads and low-detail ground imagery
remain apparent. No road alignment or flight dynamics were changed.

## Blender village and 10 km yards

The station and Bjorliheimen now load static Blender GLBs. Their original
procedural models cover loading and failed requests. The railway and platform
still follow ring elevation. Both GLBs retain local origins. The editable
[Blender master](../assets/source/bjorli/bjorli-village.blend) places the hotel
70 m to the right for inspection. Never add that offset to the in-game placement.

The station landing boards, bench, green door, planter and cream trim use the
[summer platform photo](https://commons.wikimedia.org/wiki/File:Bjorli_stasjon.jpg)
as a reference. The hotel entrance seating, beds and sign draw on the hotel
photos above. [Thøring Hyttefabrikk's site views](https://thoring-hytter.no/tomter/)
helped assess tree spacing and gaps between properties. Winter imagery was
used for layout only. These are estimates across several dates. No new elevation
survey, address inventory or photographic textures were imported.

The Blender script creates separate rough timber, zinc/slate, trim, masonry and
glazing materials. Twelve cosine-weighted rays per face corner bake visibility
out to 1.45 m into linear vertex colours. The runtime uses the existing ENLB
sky and treeline reflection approximation on low-roughness opaque glass.
There are no transparent interiors or ray-traced reflections. Nearby cabins
use shader-based shading under the eaves, behind trim and at the foundation.
They retain procedural meshes and receive no per-house Blender bake.

The configured MCP launcher was absent. Blender 5.2.1 ran in a separate
background process. The installed Blender MCP add-on handled get_object_info
inspections of both generated meshes in process. Rebuilding needs Blender
and Node, with no running server. Use the repository root. Regeneration
overwrites the generated master and both GLBs. Keep edits in the generator.

```sh
node scripts/bjorli-landmark-plans.mjs
blender -b --factory-startup --python-exit-code 1 -P assets/source/bjorli/build_village.py
node scripts/bjorli-yards.mjs
```

### Ground and planting

The yard generator works in ENLB east/south metres. It reads both the local
OSM extract and M25 roads across tile boundaries. Of 2,271 footprint records
in the square, 2,269 receive yard treatment. The airfield buildings keep
their own surfaces. The generator infers 1,857 short access connections,
including three-metre-scale gravel tracks, parking pockets and flared mouths.
Counts are model outputs. A connection can overlap an existing entrance or
approach an unobserved side of a building. The inferred links cannot
reproduce every turn or shared access. The ground layer has no effect on
traffic routing, terrain height or aircraft contact.

Each populated 128 m page has metre samples and a one-texel border. The
directory, gravel, lawn, contact shading and planting margin share a texture
with the existing land mask to stay within the 16-texture fragment budget.
The deflated file is about 7 MB. The expanded 4,810 × 4,810 RGBA data costs
about 88 MiB of CPU memory and about 118 MiB of GPU memory including mips.
The original mask remains usable if the download fails. Add
`bjorliYards=0` to omit the yard atlas, its planting exceptions and edge
props. The road and building materials remain enabled.

The garden mask substitutes wall and shoulder setbacks for broad forest
exclusion circles only where the mask permits planting. It removes local
paths, roads, mapped water along the Rauma and apron and runway reserves.
Live water, terrain, corridor, building and road vetoes still apply. A flat
height audit produces 404 groups of shrubs, stones and timber rails. The actual
count varies with slopes and tile residency. These follow the same terrain
updates and unload with their settlement tile. Aerial imagery, simplified
roads and coarse banks can still disagree with the model at low altitude.

### Verification

Run from the repository root. The preview writes to ignored local storage.

```sh
node --test --test-concurrency=2 \
  tests/bjorli-*.test.mjs tests/vegetation-*.test.mjs tests/m*forest*.test.mjs \
  tests/m11-vegetation.test.mjs tests/m11-verge.test.mjs tests/babylon-cinematic-*.test.mjs \
  tests/m12-ground.test.mjs tests/m93-ground.test.mjs tests/m117-vegetation.test.mjs \
  tests/babylon-ridge-light.test.mjs tests/m13-flora.test.mjs tests/m54-close-flora.test.mjs \
  tests/m79-airfield.test.mjs tests/building-finish.test.mjs tests/m12-settlement.test.mjs \
  tests/m13-depth.test.mjs tests/m23-settlement.test.mjs tests/m24-architecture.test.mjs \
  tests/m94-buildings.test.mjs tests/runway-surface.test.mjs tests/m11-viewer.test.mjs \
  tests/m12-viewer.test.mjs tests/m14-stream.test.mjs tests/m25-roads.test.mjs \
  tests/terrain-explorer.test.mjs tests/babylon-materials.test.mjs tests/m3-visual-ground.test.mjs \
  tests/m20-geology.test.mjs tests/m21-geology.test.mjs tests/m7[45678]-airfield.test.mjs
npm run build -- --outDir tmp/b10/village11
node scripts/bjorli10-views.mjs tmp/b10/village11 final11 cabins hotel station village farm eastfarm westfarm
node scripts/bjorli10-gallery.mjs final11
```

All 293 focused checks passed with no skips, including the sampled road
and building exclusions, both GLB material sets and terrain realignment.
The production build passed. The static review uses Chrome 159.0.8154.113
WebGPU on a 16 GB M5 MacBook Air, 1280 × 800, AS 33 Me, seven terrain
levels, high vegetation and cinematic clouds. The summer presets cover
14:00 and 20:30 with 38% cloud and 14:00 with 75% cloud. The review waits
for scenery to settle at each pose. It does not measure sustained frame rate.

All 21 frames completed without reported shader, asset or terrain errors.
The station, hotel, village and farm matched the earlier camera poses and
settings for all three lighting presets. The remaining views sample the
cabin area and farms about 4 km east and west of ENLB. Some forecourts
still look sparse and asphalt junctions retain angular edges. The station
landing and hotel entrance are most visible from the close review cameras.

## Settlement low passes and material refinement

The 10 × 10 km square uses 4,999 rounded bends on the M25 network.
Quadratic arcs share a centre and tangent at the original station. The cut
is bounded by both adjacent segment lengths and 1.1 m of lateral movement.
The existing lane evaluator samples the resulting shoulder pairs. Survey
chainage, road speed and bridge decks remain unchanged. Multi-way junctions
keep their original nodes, and narrower non-traffic accesses flare and dip
under the through road. Unpaired tile ends retain their mitres. Sharp
switchbacks can still have visible corners.

Main roads have two pairs of wheel paths, faded paint and darker repairs.
The narrow unmarked service class uses a dustier finish with one pair of
tracks. The driveway generator offsets the two tracks on longer approaches
and falls back to straight connections near conflicting footprints or
water. Of the 1,857 estimates, 719 have over 40 cm of lateral variation.
Parking pads follow the nearest wall. Worn grass, gravel and soil share a
broken edge. Compact willow and grass clumps break up some planting bands.
The extra beds near the station and hotel use local plan coordinates and
the planting mask. Species, surface wear and positions are visual estimates.

A separate shadow group tracks the village landmarks, including refits,
fallback replacement and unloading. Fences, stones and clumps share the
regional buildings' depth pass. The station, hotel, close joinery panels and
regional window shader use a reflected view ray against an estimated tree
belt, ridge and sky. The blend increases at grazing angles. These opaque
panes cannot show interiors, individual moving cars or a mirror image of
the actual scene. Ambient occlusion remains baked into the landmark meshes.

Repeat the test command above with `tests/babylon-scenery-shadows.test.mjs`
and `tests/m6-memory.test.mjs` appended. All 303 tests passed with zero
skips. The road check measured 135,028 upward-facing triangles over 6,981
adjusted segments, including the access flares. The caster checks exercise
registration, a four-metre terrain refit and retirement.

```sh
node scripts/bjorli-yards.mjs
npm run build -- --outDir tmp/b10/village16
node scripts/bjorli10-views.mjs tmp/b10/village16 yards16 hotel station cabins village farm eastfarm westfarm
node scripts/bjorli10-gallery.mjs yards16
node scripts/bjorli10-lowpass.mjs tmp/b10/village16 pass16 station
node scripts/bjorli10-lowpass.mjs tmp/b10/village16 hotel16 hotel
```

Omitting the last argument preserves the existing runway pass. The two
settlement routes each cover 470 m in 20 seconds with a camera offset of
23–38 m over the smoothed DTM10 elevation. The camera looks toward the
building at closest approach. The visual replay leaves JSBSim paused.
Video recording requests 30 fps and does not measure simulator frame rate.

The production build passed. Chrome WebGPU completed both passes at
1280 × 800 and all 21 stills without reported loading or shader errors.
The seven views matched the earlier camera, renderer, lighting settings,
terrain levels and resolution. The station pass showed a clearer separation
of the platform, gravel and planting. The hotel pass showed the shaded
entrance and curved access road. A few shallow road joins, sparse areas
of grass and a stepped ground boundary near the railway remain visible.
Moving vehicles, cloud shadows and vegetation residency can differ
between runs.

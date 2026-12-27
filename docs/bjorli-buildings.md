# Bjorli village buildings

The default Bjorli scenery uses the [ENLB survey](../src/scenery/bjorli/village-survey.json)
and [original procedural site models](../src/scenery/bjorli/village-models.js).
Each custom site uses one vertex-coloured mesh and follows terrain ring rebuilds.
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

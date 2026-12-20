# M17 · Norwegian shorelines and water depth

Start Vite with `npm run dev`. Open the [Lesjaskogsvatnet shore](http://127.0.0.1:4173/?location=bjorli&aircraft=as33me&preview=cockpit&cockpitinspect=1&viewtrack=replay&sceneryreview=shore) and use **M17 · Shorelines** to reload the same pose with the refinement disabled. The control requires M12 through M16 and regional streaming. Use Mirror for low reflections, Tarn for a small lake, Eikesdal for high-altitude water and Rapids or Chute for the Rauma. H hides the controls.

## Geometry and depth

The fine ENLB visual grids (height source zoom 13 or finer) fit their existing vertices to a five-metre strip on either side of the mapped shore. The [shelf fitter](../src/scenery/terrain/lake-shelf.js) uses the original Lesjaskogsvatnet rings and indexed NVE segments, including islands. For regional lakes it corrects the four-metre scanline classification by counting bank crossings between the reference row and each vertex. Dry ground grades back to the original terrain. The opaque bed slopes from 0.28 m below water level to the previous 2.25 m clearance. Both grid construction paths use the same fit. Flight contact elevation, atmospheric relief, water levels and aircraft parameters stay unchanged.

The [nested field](m17-shore.md) supplies one-metre shoreline samples close to the eye and four-metre samples farther away. The near contribution fades from 300 to 410 m horizontally. This uses the existing variable terrain resolution and vector lake surface. There is no blanket half-metre tessellation. A narrow inlet can still fall between grid vertices. The fine field needs a resident lake mesh or the primary lake outline.

The visible bottom is a refracted procedural material. The estimated slope ranges from 0.105 to 0.96 m per horizontal metre before local variation and user controls. The fine optical depth caps at 16 m and blends back to the regional approximation between 26 and 44 m offshore. It describes absorption and visibility, not surveyed depths or a navigable underwater mesh. Rock, silt, local waves and sun angle affect the result. The dry side uses the same signed distance for damp gravel, shade, roughness and moss. Existing imagery and scans retain their existing attribution.

## Rendering

The terrain material already used all 16 fragment texture slots on the test device's default WebGPU settings. The first separate detail sampler failed pipeline creation. The final implementation appends 1,024 rows to the existing RG8 lake and river mask and updates a 1,024 × 1,024 region there. The land and water passes share the resulting resource. The atlas allocation grows by twice its width times 1,024 bytes. Each fine update uploads 2 MiB. The [worker note](m17-shore.md) describes CPU transfers.

A single planar target is sized at startup to 640–1,024 pixels wide at 1.6 aspect. An incumbent lake gets a 16 percent score advantage when several planes compete. Wave distortion follows the capture projection. Other levels still use the sky and ridge fallback. The Rauma corridor reuses M16's mapped panels, grades and currents. Procedural stone groups perturb the local flow, foam, bank shading and visible gravel bed. The rest of the regional ELVIS network retains its earlier rendering. The flow model does not solve hydraulic equations.

## Checks

- Run `node --test tests/m17-*.test.mjs tests/terrain-grid.test.mjs` and `npm run test:foundation`. The latter includes water type checks and AS 33 flight regressions.
- The Eikesdalsvatnet shelf fixture samples both sides of mapped edge midpoints at 0.25, 1 and 3 m offsets on two tiles. With a controlled dry elevation 3 m above the lake, 584 of 4,830 coarse classifications disagree with the polygon test. The fitted samples have zero disagreements. This quantifies agreement with the source polygons at those points only.
- See [independent matched WebGPU views](m17-qa.md) for M15 and M16 comparisons. These checks do not measure sustained frame rate, device memory pressure or continuous cross-country streaming. Extended browser benchmarks remain paused.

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

## Rauma standing waves and exposed boulders

The mapped Rauma surface in Explorer and flight uses the [same 3D rapids](../src/scenery/bjorli/rapids.js). Open [the rapids](http://127.0.0.1:4173/?location=bjorli&aircraft=as33me&preview=cockpit&cockpitinspect=1&viewtrack=replay&sceneryreview=rapids) or [the chute](http://127.0.0.1:4173/?location=bjorli&aircraft=as33me&preview=cockpit&cockpitinspect=1&viewtrack=replay&sceneryreview=chute). Append `&rapids=0` to compare the previous surface. Earlier water modes, lakes and fjords keep their original geometry. See [regional rapids](regional-rapids.md) for the extension to ELVIS rivers.

* The worker subdivides existing wet triangles on a 1 m lattice. It preserves the original surveyed heights at 4 m grid vertices. Detail is prepared on demand within 365 m of a steep panel's bounding box. One job runs at a time. The base mesh stays visible while waiting or if the worker fails. A completed panel is drawn within 275 m and switches back beyond 295 m. Detail retires beyond 535 m. Vertex displacement and boulders fade out between 155 and 265 m from the eye.
* The profile supplies downstream station, grade and mean water height. Wave amplitude rises between 1.2% and 3.8% grade and tapers at the banks. Crests use a standing component and two moving phases. Foam and reflection tilt respond to the crests. The worker places procedural boulders inside mapped banks on grades above 1.2%. Placement is repeatable and illustrative. The map does not locate individual rocks.
* Each boulder produces an upstream pressure rise, faster diverted flow at the sides, a slower central wake and two trailing shear zones. A halo continues the field across panel boundaries. One opaque mesh per occupied detail panel draws wet and dry facets. The same field steers the existing advected water tracers. This is an approximation for visual use. There is no time-stepped hydraulic solver or change to aircraft physics, collision heights or atmospheric terrain.
* The browser comparison pins both cameras at the same survey coordinates, 15 m above the rapids and 5 m above the chute. The timed pass moves 0.25 m upstream per animation frame, discards 30 frames and measures 240. These are short rendering checks, with no full flight simulation or guarantee for other hardware. Local files stay under `tmp/rapids/`.

```sh
node --test tests/m17-rapids.test.mjs tests/m16-surface.test.mjs tests/m16-rapids.test.mjs
node scripts/rapids-views.mjs final
node scripts/rapids-views.mjs control-last
node scripts/m15-current-check.mjs --m17
npm run test:foundation
npm run typecheck:water
npm run test:water
npm run build -- --outDir tmp/rapids/production
```

### Results on the Apple M5

Chrome 159.0.8154.113 WebGPU at 1440 × 900, render scale 1, cinematic clouds. The local comparison slider is `tmp/rapids/compare.html`. In the separate original and revised runs, Explorer median / p95 changed from 16.7 / 33.4 to 16.8 / 33.4 ms. Cockpit was 50 / 66.6 ms in both. Explorer intervals above 25 ms varied from 37 to 119 across original runs and were 116 on the final wet-rock pass. Separate launches are noisy.

The six frozen M27 comparisons passed before tightening admission from bounding spheres to boxes. M35 at 1100 × 700 then passed all checks in Explorer (16.7 / 16.8 ms). Flight passed appearance, instance count, triangles, movement and refresh, but missed the frozen frame target (33.3 / 50.1 ms). A separate control with `rapids=0` also missed the flight timing gate at 33.4 / 50.1 ms and Explorer at 16.7 / 33.3 ms. Both frozen manifest hashes stayed unchanged. The production build, water type check, 42 water tests and 633 foundation checks passed. The M17 WebGPU tracer fixture retained ±7 pixel travel and zero movement for stagnant water. That fixture exercises the underlying current, independently of the obstacle field.

Run `node scripts/rapids-views.mjs paired` for a second comparison alternating original, detailed, detailed and original geometry without reloading the page. This test-only Vite hook keeps the detailed buffers resident in both arms, so it measures the cost of drawing the detail separately from streaming. The captures precede the timed sweeps.

In the paired run every Explorer block measured 33.3 / 50.0 ms median / p95. Intervals over 25 ms across the two 240-frame blocks totaled 314 original and 317 revised. In the cockpit the two original medians were 49.9 and 33.4 ms and the two revised medians were 33.4 ms. Both arms measured 50.0–50.1 ms p95 with 463 original and 461 revised intervals over 25 ms. These measurements show no consistent slowdown in the sampled views. They do not establish sustained performance on long flights.

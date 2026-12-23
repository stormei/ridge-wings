# M25 · Bjorli roads, traffic and 105 km scenery

Bjorli flight and Terrain Explorer use the same regional pack. Explorer adds **Rånåvegen bridge**, **E136 · Rauma bru** and **E39 · Valsøybrua**. Use `scenery25=0` for the earlier M23 road network and M24 buildings. The expanded terrain remains available. The M21 switch still controls fine elevation.

## Terrain

The 105 km disk uses the simulator's local east/south frame. The visual elevation layer now covers every 8 km square touching the 106 km disk, leaving one kilometre for blending. The 608 PNGs total 343,946,172 bytes. All 168 previous PNG hashes are unchanged. The same 12-sheet cache, terrain rings, finer local elevation layers and mesh adaptation remain active. Grid samples are spaced 10 m apart. Contact elevations, atmospheric relief, water coverage, photography and flight physics are unchanged.

Independent Kartverket exports at (12, −6) and (12, −5) initially disagreed at 98 shared nodes by up to 3 m. Both now come from one 1601 × 1601 export. The generator retains the 0.1 m rejection threshold. The offline audit checks each PNG, its decoded range and hash, 1,160 common edges, the Molde corridor and moving windows every kilometre out to 105 km on 16 bearings.

## Transport and settlements

The [M23 source](m23-validation.md) is clipped again with wider bounds. The new 2 km tiles include a 4 km margin, the M24 building attributes and the local Bjorli road network. A single renderer replaces the old Bjorli strips and short local car routes. Airfield apron exclusions remain active. Åndalsnes retains its dedicated railway and pedestrian bridges, landmarks and gondola. The 5 × 5 window still admits three concurrent requests. The complete pack contains 5,255 nonempty tiles, 44,891,430 compressed bytes plus manifest, 280,978 building footprints and 1,506,528 road segments.

Inside 105 km the audit measured 22,840 km of mapped ways including local tracks, service roads and cycleways. Of these, 4,405 km have inferred paint and 8,811 km are eligible for traffic. There are 3,346 distinct bridge way spans and 254,623 regional buildings. A single crossing may use several ways. Road membership uses segment midpoints and building membership uses the first footprint vertex. The original local and town building inventories remain separate.

* The shader uses metres along a route for dashed yellow centrelines on wider two-way main roads, white edge lines on major roads, broken edges on narrow roads, wheel wear and gravel shoulders. Minor roads generally have no lines. Paint, widths and surface types are inferred from map tags. Junctions can have overlapping paint.
* A mapped bridge way carries its abutments and distance along the span across tiles. The renderer estimates a shallow arch from the terrain, adds fascia, rails and supports, and uses the same road vertices for vehicle placement. Real engineering profiles and surveyed clearance are unavailable. Steep banks may still intersect roads, and the base photography can show a displaced bridge image.
* Traffic follows right-hand lanes and respects mapped one-way direction. Compatible ways join across unambiguous endpoints. Cars use class-based speeds, deterministic spacing and a 2.4 km local window with up to 192 cars updated at 30 Hz. Traffic is visual. Cars can appear or disappear at route ends, pass through one another at junctions or pause between frames under heavy load. There is no intersection controller, vehicle collision model or tunnel interior.

## Reproduction

Use the existing M23 Norway PBF in `tmp/m23/norway.osm.pbf`, the M23 Python dependencies and the M21 terrain environment. Keep raw TIFFs, the JSONL cache and browser captures under ignored `tmp/`. Reuse the cache only for the same snapshot. The terrain exporter fetches missing sheets from Kartverket.

```sh
python3 scripts/m21-pack.py
python3 scripts/m25-pack.py
node --test tests/m21-qa.test.mjs tests/m23-settlement.test.mjs tests/m24-architecture.test.mjs tests/m25-roads.test.mjs
npm run test:foundation -- --webgpu
# With npm run dev running separately
node scripts/m23-verify.mjs --m25
```

Read `JSON.parse(document.querySelector('#game').dataset.regionalSettlement)` for the active cell, car, bridge segment and building counts. Inspect `tmp/m25/checks/rana.png` and `moving.png` together to check motion.

## Observations

Chrome 159.0.8154.108 WebGPU on Apple M5 at 1280 × 800, device scale 1. The Vite Explorer run loaded 86 cells and evicted 70. Vehicle totals include the local window outside the camera view.

| View | Ready cells | Cars | Bridge segments |
| --- | ---: | ---: | ---: |
| Rånåvegen | 19 | 120 | 28 |
| Rauma bru | 22 | 155 | 51 |
| Valsøybrua, 102.6 km | 25 | 108 | 65 |
| Bjorli airfield | 16 | 78 | 32 |

The first inspection showed the Rånåvegen bank cutting through the approach. Sampling the centre and both shoulders and tightening approach spacing cleared this in the repeat captures. Successive views showed cars moving across the span. Valsøybrua still has a pale displaced strip in the photography. A preview reload interrupted one intermediate verification. The final run checked the selected viewpoint at each stop.

A separate unpaused AS 33 Me flight starting 7.4 km east of Bjorli reported 111 cars, 30 bridge segments and 7,173 road segments in 14 ready cells. Neither final run reported failed tile requests, page errors or WebGPU validation errors. The captures measure short visits and provide no sustained frame rate estimate.

The initial production shader inventory expected the previous road feathering shader. The M25 smoke test now requires the carriageway coordinates and divider code. The full rerun passed 505 tests with zero skipped, water type checking, production bundling and the Bjorli WebGPU flight including exterior and cockpit checks.

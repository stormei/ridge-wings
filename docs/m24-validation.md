# M24 · Norwegian houses, cabins and farms

Bjorli flight and Terrain Explorer use the same footprint geometry and Babylon WebGPU material. Explorer adds **Lesja farm**, **Lesjaverk cabins** and **Dombås houses**. Append `&scenery24=0` to compare with M23 after reloading. Regional streaming must be enabled. No aircraft, collision, atmospheric or flight parameters changed.

## Model assumptions

The building tag and a stable hash of its ID select the paint and roof. The generator retains mapped corners and honours supported explicit colours and roof forms. Pitched roofs are clipped at their ridges. Narrow or highly irregular footprints can fall back to flat roofs. Houses and farmhouses use painted boarding, framed glazing, corner boards, a stone base, and a step and rain canopy where space permits. Cabins use darker timber and lower eaves, sometimes with turf-coloured roofing. Barns and farm outbuildings use oxblood and timber finishes, sparser glazing and wide braced doors. Farmhouses and barns remain separate classes. Doors are inferred on the longest wall. The shader filters detail with screen derivatives and distance. Windows, boards, braces, stone and roof panels are surface detail. Eaves, roofs, thresholds, awnings and chimneys use geometry.

The M23 tiles and vegetation exclusions are reused. The original Bjorli rectangles outside the 1,550 m village joinery area enter the same tile window. Their orientations and centres come from the local extract. The 181 central structures retain the M12/M13 joinery and contacts with revised colours, including the existing bespoke hangar and clubhouse replacement path. The matcher found building types for 2,564 of 2,566 local records within four metres. The two unmatched structures use generic styling. Åndalsnes retains its authored models, measured roof colours and separate cell loader. Generic buildings there use M24 in Bjorli mode.

Individual building appearances are estimates. Old roof images and shadows can remain visible in the base photography. Nearby vegetation, mismatches on steep lots and repeated procedural layouts remain visible at low altitude. Coverage follows the available M23 and local map data.

## Reproduce

```sh
# Only to regenerate the type list, after the M23 extractor has cached ways.json
.venv-terrain/bin/python scripts/m24-local.py
node scripts/m24-audit.mjs
node --test tests/m24-architecture.test.mjs tests/m23-settlement.test.mjs
npm run test:foundation -- --webgpu
# With npm run dev running separately
node scripts/m23-verify.mjs --m24
```

The offline audit built 31,770 streaming footprints, including the M23 apron and 2,385 local rectangles. All produced complete triangles and finite attributes (7,068,042 vertices generated cumulatively). The 20,927 regional records within 50 km, using the mean vertex position, comprise 5,156 houses and farmhouses, 4,050 cabins, 4,350 barns and farm outbuildings, 4,664 garages and other small outbuildings, and 2,707 other structures. The counts exclude the separate local and Åndalsnes inventories. Only nearby cells are resident at once.

## Verification

Chrome 159.0.8154.108 on Apple M5, WebGPU, 1280 × 800 at device scale 1, default scenery. The Vite inspection waited for the requested cells to finish loading after each Explorer jump. The regional counter excludes the separately rendered airfield, village core and Åndalsnes models.

| Explorer view | Streamed buildings | Ready cells |
| --- | ---: | ---: |
| Lesja farm | 1,144 | 19 |
| Lesjaverk cabins | 822 | 16 |
| Dombås houses | 2,506 | 24 |
| Åndalsnes | 598 | 22 |
| Bjorli airfield | 2,171 | 16 |

Explorer loaded 113 cells and evicted 97. A separate unpaused AS 33 Me flight started 7.4 km east of the field and showed 1,053 streamed buildings in 14 ready cells after 20 loads and six evictions. Neither run reported failed tile requests, page errors or WebGPU validation errors. A tree partially obscures one side of the cabin in the Lesjaverk view. These short inspections do not measure sustained frame rate.

The foundation run passed 502 tests (291 simulator, 161 Babylon, 42 water and eight LS8), with zero skipped, plus the water type check.
The fresh Vite production build and Bjorli WebGPU flight smoke test also passed.

# M23 · Bjorli roads and settlements

Bjorli flights and Terrain Explorer share an OpenStreetMap scenery layer. It follows the current scene position, independently of the elevation and imagery requests. Use `scenery23=0` on a Bjorli URL for a comparison with the original local scenery. The normal regional terrain stream is required. Aircraft parameters, contact elevation and atmospheric relief are unchanged.

## Data and delivery

The [extractor](../scripts/m23-pack.py) uses the Geofabrik Norway snapshot credited in [ATTRIBUTION.md](../ATTRIBUTION.md). Coordinates are decimetres rounded in the ENLB east/south metre frame. A building belongs to the 2 km tile containing its centroid. Road pieces up to 80 m long belong to the tile containing their midpoint. A 4 km margin surrounds the 50 km disk. Empty tiles require no downloads. Serve the manifest and compressed JSON files together from /scenery/m23/. Browsers accept either gzip bytes or HTTP-decoded JSON.

The extractor keeps valid closed building ways of at least 4 m², and surface roads including service roads and tracks. It skips tunnel interiors, road areas, hiking trails, multipolygon-only buildings and construction sites. It avoids duplicate Åndalsnes building and bridge IDs. Near Bjorli, building centres within 4 m of existing structures and road midpoints within 1.5 m of existing road segments are omitted. Changed survey positions and nearby parallel ways can defeat these approximations.

Height and width tags take precedence where usable. Missing dimensions, roof forms and colours are estimated. Regional roads follow the ground, including bridge approaches. This release does not reconstruct elevated bridge decks, junction topology, individual facades or traffic outside the existing local scenes. Visible road strips may intersect the mesh on steep grades. Vegetation generation uses resident footprints and road clearance masks. Existing authored trees and ground imagery can still overlap structures.

## Streaming

Up to three requests run together. The current 5 × 5 tile window extends 4–6 km on each axis. Moving beyond it cancels stale requests and releases geometry. A failed tile is eligible for retry after five seconds. Each frame prepares up to 24 buildings in one tile or realigns a completed tile to the visible terrain triangles. The final merged meshes and road strips are per tile. Read `JSON.parse(document.querySelector('#game').dataset.regionalSettlement)` for cumulative loads, failures and evictions plus current tile and geometry counts.

## Reproduction

Use Python 3.9+ with osmium 4.4.0 and Shapely 2.0.7. Keep raw input, the node index, cached ways and browser captures outside the distributed pack. Use a fresh tmp/m23 cache if changing source versions. The browser tests use the local Vite server, Chrome WebGPU and AS 33 Me at Bjorli.

```sh
mkdir -p tmp/m23
curl -fL https://download.geofabrik.de/europe/norway/norway-261219.osm.pbf -o tmp/m23/norway.osm.pbf
python3 scripts/m23-pack.py
node --test tests/m23-settlement.test.mjs
npm run test:foundation
npm run build
# With npm run dev running separately
node scripts/m23-verify.mjs
```

## Pack audit and observations

The 925 nonempty tiles contain 29,385 buildings and 215,086 segments totalling 3,719 km with the margin included. Compressed payloads total 3,461,104 bytes plus a 140,523-byte manifest. Within 50 km the new layer has 20,927 building centroids and 2,943 km of roads counted by segment midpoint. These counts exclude the pre-existing scene. They measure the selected OSM features, not surveyed completeness. The audit decompresses each tile, verifies its byte count and SHA-256, checks IDs and geometry, and exercises cancellation, eviction, terrain realignment and vegetation vetoes with controlled data.

Chrome 159.0.8154.108 WebGPU on Apple M5 at 1280 × 800, device scale 1. Explorer settled at Lesja with 19 tiles, Dombås with 24 and Åndalsnes with 22. The return to Lesja reached 97 loads and 78 evictions with zero failed tile requests. Counts refer to the full requested tile window including objects outside the camera frustum. Road materials use the Bjorli cross sections. The building shader receives inferred wall bays and floor spacing through a shared texture. Short scenery jumps and flight checks do not measure sustained frame rate or prove continuous visual coverage at every point.

The unpaused AS 33 Me check used a planned drop at (7,400 m east, 150 m south), 2,000 ft AGL. The chase view over Lesjaskogsvatnet reported 636 additional buildings and 4,220 road segments in 12 resident tiles, with no failed requests. The headless foundation suites passed 499 tests with no skips, including the water type check as a separate command. The Vite production build passed.

The separate production regression (`npm run test:foundation -- --webgpu`) passed the WebGPU requirement screen, Bjorli exterior and cockpit, controls and streaming checks.

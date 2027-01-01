# ADR 0026 · Independent imagery and mesh trials at ENLB

Experimental. [M8 measurements](../m8-enlb.md) · [Terrain research](../research/TERRAIN_RENDERING.md) · [Norwegian sources](../research/NORWEGIAN_DATA.md)

## Decision

Change imagery and mesh density independently in the Bjorli stream. Keep both switches off by default while local survey rights and frame pacing are being checked. Keep the M7 forest system unchanged.

- With m8ortho=1, load a north-up, square-cell RGBA survey once in the terrain decode worker. Apply it to XYZ levels 16 through 18 before admission to the session cache. Retain provider imagery in the persistent cache and through transparent cells. A common ENLB metre transform gives adjacent tiles the same sampling boundary. Feather 32 m on all sides. A 4096² upper limit bounds decoded source storage at 64 MiB. The trial uses 4000², about 61 MiB plus temporary decode and compositing storage. Disposing the worker releases the source. The non-worker path closes the bitmap explicitly. Missing or invalid packs revert to ordinary imagery.
- With terrainM8=1, use one-metre target geometry on the near ring centred in the measured DTM1 core. Round up to the existing 32-cell block and cap at 576 segments. Restore base density outside the core. Keep the 120 m DTM feather. Decouple the existing M2 relief mask from its old 448-segment count. Only simplify complete regular topology, keeping shoreline holes intact. Use the same height source and normal, morph, stitching and contact paths. Photographic surface returns never substitute for bare earth.
- The local point-colour conversion is for evaluation. A properly licensed official orthophoto can replace the raster without changing the renderer. Do not bundle raw provider data with the source tree. No new flight dependencies.

## Tradeoffs

The local raster adds load time and worker memory. Rendering remains limited by the existing atlas resolution. An opaque RGB PNG can supply interior tiles by itself. Only skip the underlay when the PNG header identifies truecolour without a transparency key and the entire tile lies inside the unfaded core. An unrecognized or incomplete header conservatively retains the underlay. Boundary and incomplete tiles still require the provider. Photographic tree crowns, shadows and roofs can disagree with rendered objects. The finer grid increases worker cost and triangle count. A national release would need independently streamable pages, geographic coverage metadata and explicit rights. Disable either switch independently for rollback.

## Projected detail

After te58, use a one-pixel projected metre as a selection guide within the survey core. Separate entry and exit thresholds by 16 percent of vertical focal length. Preserve the ordinary grid at altitude and keep the same atlas, M2 controls and imagery. The single-level decision runs when preparing a near ring. It does not alter physical survey sampling. Keep the optional briefing wait bounded to prevent network or visibility delays from stranding the flight.

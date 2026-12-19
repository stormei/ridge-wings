# Flightline foundation engineering

For current Bjorli weather, height reservations and resource checks see [M2 regional engineering](m2-regional.md). The audit below records M0 and M1.

Reference flight [AS 33 Me at Bjorli](http://127.0.0.1:4173/?location=bjorli&aircraft=as33me). See the [M0 and M1 results](foundation-results.md) and [original acceptance checks](simulator-foundation.md). Node 22.23.5, Codex CLI 0.145.0, stable multi_agent enabled. The requested feature branch was already active at 6643ec5 against origin (stormei/ridge-wings). The existing runner, smoke overrides, package script and local agent files were under concurrent development. They stayed with their author. No branch reset or merge.

## M0 audit and ownership

Status describes the audited Bjorli path at 6643ec5. Commercial release readiness is unverified.

| Boundary | Status | Ownership and evidence |
|---|---|---|
| Input and session | Functional but requiring improvement | bootstrap routes planner or interactive flight. game.js polls keys and gamepad, manages restart, pause, aircraft state, instruments and frame submission. Device events are frame sampled. |
| Simulation | Functional but requiring improvement | game.js used a 120 Hz accumulator, discarding elapsed time beyond 50 ms per frame. Separate showcase dynamics duplicate launch and stepping concerns. |
| Dynamics | Functional but requiring improvement | JSBSim WASM loads shared Es XML, Me tanks, drive and tow adjustments. Headless tests cover flaps, polar, thrust, drag and charge. The visible triangle sampler previously fed ground contact. |
| Geospatial and elevation | Functional but requiring improvement | Regional metre projection repeated in weather, IC and tile code. Local rasters and remote fallback exist. A unified query with provenance and derivatives was missing. |
| Terrain rendering | Functional but requiring improvement | Seven moving photo grids, fixed distant meshes, worker grids, normal halos, edge morphs and incremental GPU atlas. Cinematic focus used a fixed 1.25 m relief threshold independent of pixels. |
| Atmospheric physics | Experimental | soaring-weather.js samples terrain, wind and solar conditions, with ridge worker, filtered wind and training overrides. No independent Bjorli atmospheric calibration in this run. |
| Atmospheric rendering | Functional but requiring improvement | environment.js and Babylon sky, volumetric clouds and light probes consume flight state. Quality profiles change rendering cost. |
| Aircraft rendering | Functional but requiring improvement | CPU Three.js GLB parsing, transforms, animation, visibility atlas, instrument canvases and aircraft shadows feed Babylon. Aircraft master, animation, model, instruments and XML unchanged. |
| Backend | Functional but requiring improvement | Babylon core and KTX2 9.40.0, right-handed scene, reversed depth, adapter and feature checks, pipeline warmup. WebGL flight fallback missing. WebGPU startup failure shows recovery UI. |
| Diagnostics | Functional but requiring improvement | Existing perf and pass profiles, GPU timing where supported, stalls and atlas counters. Missing comparable fixtures, integrated cache estimate and disposal observations. |
| Release rights | Unknown | See [attribution](../ATTRIBUTION.md). Confirm commercial tile access, cache, imagery redistribution and aircraft rights before shipping. No new datasets or asset licenses introduced. |

## Architecture decisions

1. Keep the [Babylon bridge](babylon-webgpu.md). A renderer replacement would disrupt asset parsing, control picking and cockpit detail. The browser owns scene and input lifetime. The simulation modules import neither engine. A future headless host still needs to extract orchestration from game.js.
2. Use the flight clock for integer JSBSim ticks. At 10 FPS the former 50 ms cap admitted only six ticks per frame. Bjorli now admits up to 250 ms before rate scaling. Longer stalls lose time deliberately. Other locations retain the 50 ms admission limit. Pause freezes fractional phase, restart clears it. Visual updates retain their own delta. Identical tick inputs are required for replay. Browser event timing, worker readiness and live terrain arrivals are not deterministic inputs.
3. Resolve launch elevation and contact against the same CPU data. Missing initial elevation waits for departure loading during startup and errors explicitly if still absent. Later missing samples skip the JSBSim write, retaining the last known ground. The legacy raw scenery sampler remains for weather and visual placement. It can fall back to airfield elevation. Do not use it for new terrain physics.
4. Preserve the clipmap skyline and fixed atlas allocation. Spend variable geometry only on bounded focus patches. Retain existing worker and synchronous fallback paths. No comparable evidence justified a second worker pool.
5. Apply a shared UV phase field to existing grass, gravel and soil scans. Fade near AO and roughness with the normal map over 45–75 m to remove a 75 m discontinuity. Keep source photography, slope and rock masks, lighting, atmosphere and colour grading unchanged. Evaluate distant ridge sharpness separately.

## Coordinate and terrain API

[Local frame](../src/simulation/local-frame.js) accepts WGS84 geographic degrees around ENLB (62.235 N, 8.245278 E, 583 m simulation MSL). The regional raster convention uses x east = longitude difference × 111320 × cos(origin latitude), z south = negative latitude difference × 111320, y up = MSL minus 583, all metres. Divide by the same factors to invert. This linearization preserves baked registration within the region. It is unsuitable for global navigation. Tile lookup alone uses Web Mercator. JSBSim receives feet via 0.3048 m/ft and north velocity decreases z. Legacy JSBSim lat-gc initialization approximates geographic latitude. This does not perform a geocentric conversion.

Airfield-relative doubles retain the authoritative position. At 60 km a float32 coordinate has about 3.9 mm spacing. Keep this fixed origin for regional rendering. relativePosition subtracts an optional view origin before float conversion, tested across two origins. No runtime world rebasing is installed. Raster heights are taken as nominal orthometric MSL. No ellipsoidal input is accepted and no geoid transform is inferred. Datum offsets between suppliers remain unknown.

[createBjorliTerrain](../src/simulation/bjorli-terrain.js) holds live raster accessors and the DEM tile map. elevationMsl(x,z) returns metres or null without I/O. sample(x,z,spacingM) exposes available, source, resolutionM, elevationMslM, surface, upward normal, slopeDeg and downhill aspectDeg clockwise from north. Central differences require four valid neighbours. Missing derivatives and level aspect are null. Resolution is nominal source spacing, not accuracy. Use larger stencils for valley flow, windward normals for ridge forcing, surface and aspect for heating, and repeated profiles for wave and rotor studies. Surface classes are proxies. Roughness lengths, soil moisture, heating coefficients and turbulence calibration remain open.

Kartverket DTM1 covers about 2 km square with a 120 m blend into DTM10 over a 16 km square. Outside, use resident Terrarium z13 through z10 in descending order. Availability can change at cache boundaries. The mapped lake uses 611 m water level. Runway shoulders and apron share the visual height convention without mesh lift. The painted strip is offset from the airport datum. Cross-provider gradients and wheel-to-mesh discrepancies need field validation.

## Rendering pipeline and budgets

[Streaming details](bjorli-terrain-streaming.md) and [profiling](babylon-frame-pacing.md) cover the base pipeline. Esri World Imagery supplies 256 px XYZ tiles at z18 through z12. Nominal local spacing ranges from 0.28 to 17.8 m per texel, roughly 0.57 km to 45.6 km across the inner and outer mosaics. Native imagery quality and service availability vary. No guaranteed offline coverage. A parent crop up to three levels away can fill gaps. Retain old surfaces during failed replacement.

- Normal concurrency 12, including at most two speculative requests. Worker departure allows 20. Changed forecasts cancel stale predictions. Decoded LRU 48 MiB including up to 6 MiB speculative. Detail DEM soft limit 48 MiB excludes protected residency from eviction. Idle raw canvas pool 48 MiB. These limits do not bound browser storage or all heap usage.
- Seven full rings total 680 tile positions. RGBA8 base photographs imply 170 MiB, approximately 227 MiB with mipmaps, plus 6 MiB atlas scratch. This excludes transitions, normal maps, focus patches, render targets and driver allocations. Up to four focus patches. Track growth across repeat visits. No hard device-wide VRAM enforcement.
- Project z17 texel size through vertical focal length and AGL. Sort due work near-first above 0.95 px and retain to 0.75 px. This affects priority during filling, with little effect on already ordered resident rings. Cinematic central two-tile patches test DEM midpoint residuals projected at ray distance. Enter refinement above 0.50 px and exit below 0.35 px. Keep parent clipping, border stitching, normal halos and 360 ms photographic transitions. Invalidate released siblings before pending publication.
- Renderer syncs CPU state, updates shadows, reflections, aircraft and landscape passes, then submits. disposeRuntime cancels frames, releases workers, textures, scene, FDM and observers. Mesh removals and explicit bitmap closes are observable. GPU driver reclamation is not.
- Laptop budget 33.33 ms at 1920×1080 on MacBook Air M5 16 GB. Desktop 16.67 ms at 2560×1440 on RTX 5070 Ti 16 GB. Inspect p95 and p99 alongside average FPS. Compare identical profiles and separate cold startup from steady flight.

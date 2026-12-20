# M18 · Bjorli to the Norwegian Sea

A standard Bjorli departure now loads marine scenery from the same regional coast survey as Molde. The original ENLB east / up / south coordinate frame remains in place throughout. Mean sea level renders at −582.96 m relative to the airport, including 4 cm of visual clearance. The M17 shelf, lake beds and Rauma channel keep their own heights. Both terrain builders raise remaining coastal ground to at least 1.5 m MSL for depth clearance. None of these visual adjustments feed JSBSim contact, weather relief or aircraft parameters.

## Inspection

Start Vite with `npm run dev`. Use the [Romsdalsfjord view](http://127.0.0.1:4173/?location=bjorli&aircraft=as33me&preview=cockpit&cockpitinspect=1&viewtrack=replay&sceneryreview=romsdal&waterdebug=1&foundation=1&clean=1). Change locations with Åndalsnes, Romsdalsfjord, Moldefjord, Open sea, Eikesdal and Lake. Press H to hide controls. The M18 switch reloads the selected pose. For a Bjorli M17 comparison use `scenery18=0`. Turning off earlier dependencies also disables the combined sea and lake path. Use normal regional streaming with the legacy regional lake catalogue off.

Inspect the game canvas datasets `coast`, `marineWater` (with `waterdebug=1`), `lakeMirror`, `hydro`, `regionalElevation` and `terrainStream`. Allow terrain, vegetation and imagery to settle after a large camera jump. The horizon now clips under the widest resident photograph covering the eye while the outer rings catch up.

## Data and resource limits

- Elevation prediction uses horizontal velocity for up to 120 seconds, capped to one additional row and column of the regional z10 grid. At most 21 private forecast entries occupy 5.25 MiB of decoded pixels. The [independent audit](m18-qa.md) records the additional loads and measured reuse. Fine elevation and aerial imagery still depend on online providers.
- The [Moldefjord survey](moldefjord-webgpu.md) covers 5.11–8.79° E and 61.55–62.99° N. Nine 2050² tiles with a one-pixel gutter follow the aircraft. Three detail requests can run concurrently. Failed reads retry after 15 seconds. The overview fills missing detail. CPU vegetation rejection and estuary detection sample the same north-to-south rows. The marine surface extends past the north and west edges without additional coastline data.
- The ENLB terrain shader stays within the existing 16 fragment texture slots. Its shared 4610 × 7401 RG8 atlas holds coastal pairs, overview, primary lake and near shore. Estimated storage is 65 MiB on the GPU plus 10 MiB of upload staging, in addition to source images and the water shader's own textures. These figures describe allocation sizes only.
- The selected Moldefjord preset supplies two 128² FFT wave fields to both marine and lake materials. Summer fjord adds its 64² glitter field at sea. The existing planar reflection target serves the dominant visible level. Other elevations use a fallback. Lakes retain freshwater depth, wet banks and fine ripples. Open-water influence follows distance to shore and seven upwind probes out to 780 m. Marine shelter uses nine probes out to 8.5 km. Exposed seas add filtered 54, 83 and 117 m gravity-wave slopes. These are visual estimates driven by wind and mapped water extent. They do not predict sea state.
- ELVIS strips fade over one estimated channel width on entering mapped sea. Up to four broad outlets feed a directional plume into the marine material. Real sediment, tides, discharge and bathymetry are unavailable. Buildings and piers retain their existing footprints, including some apparent overhang near Åndalsnes.

## Checks

Run `npm run test:foundation`, `node scripts/m18-verify.mjs` and the focused suite in [M18 QA](m18-qa.md). Production bundle verification used the Vite API with `build.copyPublicDir=false` and output in ignored storage to avoid duplicating scenery files.

Short paused Chrome WebGPU checks on Apple M5 at 1280 × 800, 14:00 and 12 kt used the shared Photo reference preset. The 832 × 520 mirror selected the sea at Åndalsnes and Moldefjord and switched to −560.94 m at Eikesdalsvatnet. A repeat Moldefjord to Eikesdalsvatnet camera jump checked coverage during handoff. These inspections and the settled 163.51 km offline replay do not measure sustained frame pacing or establish uninterrupted flight. Extended browser benchmarks remained paused.

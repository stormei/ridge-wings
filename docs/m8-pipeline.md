# M8 terrain pipeline preparation

[M7 traces](m7-validation.md) showed a synchronous pipeline creation in nine of ten CPU draws above 30 ms. Those frames also included expensive object synchronization. The counters alone cannot assign those stalls to pipeline compilation.

## What changes

The Bjorli AS 33 Me [briefing pass](babylon-flight-pipelines.md) now prepares depth bias variants for missing terrain rings. The game shares the fine rings’ polygon offsets and slope texture flags with the renderer. No tile, geometry or material is generated just for preparation. The shader, mesh layout, target formats, shadow bindings, winding and sample count come from a visible resident ring in the landscape pass. The z12 base lacks the transition variant used on finer rings, so it cannot supply a matching shader. A missing effect, a different slope texture configuration or an unsupported material leaves compilation to normal drawing.

Babylon 9.40 reads bias from engine state while building the asynchronous request. The engine's public setters apply the reversed depth sign. Units use the same rounding as the material bridge. The pass and both offsets are restored synchronously before awaiting any GPU jobs. The renderer neither holds additional effect references nor enables asynchronous skipping of ordinary draws. The existing two-second briefing timeout still applies.

For example, a wide departure with z18, z16 and z15 resident can prepare z17, z14 and z13 using the standard z15 effect. With cinematic slopes, z13 has no matching departure shader and only z17 and z14 are eligible. A low standard departure with just z18 and z16 above the base has no matching effect for the remaining rings. Later changes in shader or layout can also require a synchronous draw.

## Verification

Run `node --test tests/m8-pipeline.test.mjs tests/babylon-pipelines.test.mjs tests/babylon-pmrem.test.mjs`. The focused tests exercise Babylon’s installed engine and bias cache up to the GPU compilation boundary. Rerun after any Babylon upgrade.

For a production comparison use the same Bjorli route, aircraft, atmosphere and cold launch conditions with and without `&terrainPrewarm=0`. Keep general prewarming on. The older `&prewarm=0` switch disables both paths. Read the game canvas dataset after setup.

- `pipelinesTerrainWarm` counts distinct successful asynchronous terrain jobs. Cache hits return no job. A completed request does not establish that a later draw reused it.
- `pipelinesTerrainFailed` includes rejected terrain jobs and synchronous preparation errors. The existing cockpit and airfield counts remain separate.
- Compare changes in `pipelinesSync` over the same arrival interval, including the terrain zoom sequence and frame gaps. This counter covers all Babylon draw pipelines. Report briefing duration separately from flight timing.

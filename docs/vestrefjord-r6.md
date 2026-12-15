# MF Vestrefjord R6

The default Molde ferry now uses a metric, Y-up GLB with +Z along the vessel.
Keep the 50 cars out of the GLB. The game places five instanced batches on four
lanes at deck height 3.81 m. The model offset compensates for the route origin.

The three materials share two embedded 2048 px PNGs. Base color is sRGB.
The linear texture carries occlusion in R, roughness in G and metalness in B.
Use glTF UV0 unchanged. Only the original ferry needs finishVestrefjord and
the external volume AO. The waterline shadow and moving wake are separate.

| Geometry | Current | R6 |
| --- | ---: | ---: |
| Vessel | 53,256 | 52,592 |
| Including 50 cars | 69,856 | 69,192 |
| Vessel + car batches | 16 | 8 |

Counts exclude wake, waterline quad and extra render passes. Initial download
is larger at 9.32 MB versus 2.35 MB for the old GLB and volume together.

Run `node --test tests/showcase-vessels.test.mjs`. The Node test checks the
PNG headers and real loader bindings with a stub image decoder. Also check
the browser at low altitude and overhead. Pass legacyFerry true in the
options to createShowcaseVessels for the original model. Use the same camera,
weather, resolution, traffic and simulation time. After warmup compare mean FPS
and p95 frame time in A/B/B/A order. The isolated water benchmark excludes
terrain, aircraft and city rendering. Check full Molde separately.

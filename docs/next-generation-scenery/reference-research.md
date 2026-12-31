# Terrain references and low-pass checks

## Bjorli

The [Norske Flyplasser aerial photographs](https://norskeflyplasser.no/flyplass/bjorli/)
show a long clearing in woodland, fields with broad open interiors and pale
sediment on the inside of river bends. The [local parachute club](https://www.lesjafsk.no/308-2/)
describes a grass landing area of roughly 50 × 350 m beside the hangar.
Use the relative widths of grass, pavement and woodland to judge scale.
Preserve the long sight line over the cut grass. Concentrate relief along
the swales and rough margins. See the [field review](../bjorli-photo-review.md)
for apron geometry and the [Bjorliheimen gallery](https://www.bjorliheimen.no/overnatte/)
for local transitions between pavement, gravel and grass near buildings.

[Kartverket's laser terrain specification](https://register.geonorge.no/data/documents/Produktspesifikasjoner_FKB-Laser_v2_fkb-laser-v20-2013-02-01_.pdf#page=20)
distinguishes ground returns from surface data. A grid spacing describes
the sampling interval. It does not establish the depth of a particular
ditch. Keep inferred relief separate from surveyed elevations, aircraft
contact and the terrain profile used to plan the camera path. A dark patch
in an aerial photo can be a shadow.

## Technical comparison

[Microsoft's MSFS 2024 overview](https://www.flightsimulator.com/msfs2024-preorder-now-available/)
describes three-dimensional stones, gravel and grass as well as aircraft
wheel interaction. Use the [requested sequence at 0:47](https://youtu.be/T3rlTTTIGkQ?t=47)
as a qualitative target for depth and separation in motion. The earlier
[visual review](../bjorli-10km-validation.md) identifies a different landscape
and lighting. Neither source establishes Bjorli elevations or an FPS target.
The M1 check concerns rendered terrain. Clutter and wheel interaction require
separate evidence.

Asirvatham and Hoppe's [GPU geometry clipmaps, sections 2.1–2.3](https://developer.nvidia.com/gpugems/gpugems2/part-i-geometric-complexity/chapter-2-terrain-rendering-using-gpu-based-geometry)
explain why a moving fine grid should converge to the coarser surface near
its perimeter. Check both height and lighting during a grid shift. A perfectly
joined mesh can still show a moving seam if its normals disagree.

## Review protocol

| View | Evidence to look for | Reject if |
| --- | --- | --- |
| Low, oblique runway pass | A verge lip temporarily hides the ditch floor as the camera descends | Asphalt is buried, grass floats or mown ground forms repeated waves |
| Bank or cut across a slope | The near edge moves against the far edge with camera translation | A dark stripe substitutes for depth or a waterline floats above the bank |
| Field crossing a grid update | A fixed hollow retains its position relative to a road or tree | A square boundary, moving highlight or vertical jump appears |
| Second departure outside Bjorli | Relief follows the available survey and local image masks | Runway grading changes or an ENLB-specific pattern appears |

Use matched camera poses and lighting, then compare several successive
frames. Check rendered vertex heights against the base grid separately.
The table defines review criteria. Executed checks belong in the validation
record. No reference imagery is bundled.

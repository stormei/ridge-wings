# Front airspeed indicator — reference quality pass

The current default is now the [complete instrument rollout](arcus-instrument-rollout.md),
at 99,957 triangles. This document records the earlier single-instrument prototype.

This is a limited, default-on Arcus LOD0 prototype. The other instruments and
rear seat retain their existing geometry and finish. It is not a claim that
the complete cockpit matches MSFS 2020/2024 or a certified instrument model.

## Scope

1. **Mounting depth:** five-point, 40-segment case profile with a thin mounting
   gasket, satin casing, rolled lip and recessed inner wall. The dial sits
   1.5 mm farther behind the glass. This uses the same shared hardware batches,
   with per-vertex profile masks; the other six gauges retain their exact
   triangle positions, normals and UVs.
2. **Glass and pointer:** the selected lens has a restrained 0.35-mm centre
   curvature and analytic optical normals. Roughness changes from 0.027 at
   the polished centre to 0.065 at the perimeter. The existing, single-layer
   dielectric Fresnel reflection and depth test remain in charge. No artificial
   reflection card, opacity pulse, extra clearcoat or screen-space reflection.
   The pointer is a thin solid tapered needle rather than one flat triangle.
3. **Local finish:** a narrow protected/contact zone around the case mounting
   gives the panel a slight albedo/roughness difference. Gasket, case and inner
   well have distinct roughness, with low metalness appropriate to coated
   hardware. General panel lighting, source artwork and canopy are unchanged.
4. **Adjacent sidewall reference:** only the front right document pocket is
   adjusted. Its existing mouth welt pulls 1.2 mm inward away from the wall,
   with analytically transformed source normals. Source UVs, lower contacts and
   assembled AO remain intact. Slightly clearer cloth normals, upper-welt
   response and contact occlusion preserve the existing fabric colour.

Case profiles, lens curvature, pointer thickness and pocket-welt offset are
visual interpretations, not measurements of a particular installed instrument.
Existing airspeed scaling, pointer pivot, units and illumination remain unchanged.

## Budget and ownership

`arcus-asi-reference.js` operates once at aircraft preparation. It rebuilds only
the selected portions of existing meshes and clones only targeted materials.
No additional objects, draw calls, reflection captures or per-frame
geometry/texture updates are introduced. The subsequent local paint pass adds
one shared, generated 256² texture (approximately 0.33 MiB including mipmaps).
Detached source geometry and
materials remain owned by the normal aircraft lifecycle and are released once.

| Selected component | Previous triangles | Reference triangles |
| --- | ---: | ---: |
| Bezel | 256 | 320 |
| Dial silhouette, concealed by lip | 94 | 32 |
| Lens silhouette, concealed by lip | 48 | 32 |
| Pointer | 1 | 24 |
| Pocket | 420 | 420 |

Full LOD0 is **99,996 triangles**, a net increase of 9 from the preceding cockpit
pass. Source GLBs and the detailed master remain untouched. Lower LODs are unchanged.

For a controlled before/after comparison, append `asireference=0` to bypass this
prototype while retaining the preceding cockpit-refinement pass. This switch is
not a new gameplay menu or debug box.

## Validation

Automated tests check the full budget, unchanged batching, all other instrument
triangles, canopy/exterior buffers, pivots, needle calibration at 0/40/107/200/250/
300 km/h, illumination, physical surface separation, unchanged pocket UV2, bounded
welt displacement, single resource disposal and host reflection ownership.
Browser acceptance checks the front instrument in low sun/daylight/overcast and
the nearby pocket junction. The shader retains current physical illumination;
there is no general exposure or ambient-light increase. No FPS gain is claimed.

## Local panel and fastener finish

The reference area now uses a separate fine powder-coat tile, replacing the
coarser vinyl grain locally through a smooth 67–92 mm radial transition. The
non-colour 256² tile repeats over 24 mm and contains filtered random fine/broad
grain, roughness and height. The relief amplitude is interpreted at 45 µm,
with mipmapping, explicit gradients and the existing footprint fade suppressing
unresolved detail. Generation happens once per LOD0 aircraft preparation, and
the existing finish lifecycle disposes it once. Both selected panel materials
share it; other instruments, the canopy and global lighting are unchanged.

The source ASI mounting screws are centred at x = ±0.03608 m and y =
0.136 ±0.03608 m. Only these four heads receive a shallow, antialiased driver
slot, eased-rim shading and filtered machining roughness. They remain in the
original shared fastener mesh/material batch: vertex positions, normals, UVs,
triangle count and draw count are unchanged. Slot depth (0.12 mm), fixed driver
angles and wear are visual interpretations, not new verified hardware dimensions.

Narrow screw-seat and gasket contact masks attenuate **indirect diffuse light**
by at most 16%/11%, supplementing the assembled AO. Sparse handling variation
changes roughness by at most 0.045 with only 1.8% albedo variation. There is no
directional sunlight baked into these masks, dark painted rectangle, added decal
plane, animated noise or new reflection pass. LOD0 remains 99,996 triangles.

Tests additionally verify deterministic/filterable paint data, sharing and single
disposal, shader lighting scope, the four original 48-triangle screw heads, and
unchanged fastener buffers. Browser review covers daylight and overcast views.

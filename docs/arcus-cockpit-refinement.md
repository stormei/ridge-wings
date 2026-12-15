# Arcus cockpit asset refinement — November 2026

This pass is enabled by default for Arcus. Canopy geometry, glass shaders,
illumination, pilots and the original master/runtime GLBs are unchanged.

## Geometry

`public/models/arcus-s/cockpit-refinement-v1.glb` is a texture-free geometry
sidecar exported through Blender 5.2. It replaces selected LOD0 primitives by
stable simulator node and material identity. The original object hierarchy,
transforms, control pivots, material slots and control helper remain in charge.

- Eased mounting blocks: front/rear gear support and trim guide.
- Beveled, rounder gear gates and backrest stem collars.
- Rebuilt only the metal stem portion of the four flap/airbrake handles;
  authored grip bodies and touch surfaces remain intact.
- Gentle coaming corner fairing, bounded to 0.9 mm, with lower end points fixed.
- LOD0: **99,987 triangles**, versus 99,819 before (+168). Medium/distant
  LODs remain 85,829/40,651. No extra rendered overlay objects/draws are added.

These are visual refinements, not new control travel or verified factory dimensions.

## Assembled contact occlusion

The separate 1024² `cockpit-contact-v1.png` is a short-range (75 mm) AO bake
across the assembled tub, panel/coaming, seat and pocket receiver surfaces.
It uses a new third UV channel (Three.js `uv2`, glTF `TEXCOORD_2`), retaining
the original first two UV channels and source colour/normal/roughness maps.
Receiver materials are cloned so unrelated shared surfaces do not acquire the
new atlas. The map is non-colour data, with values bounded to 0.45–1.0; it
attenuates indirect illumination rather than painting directional sunlight.
Moving grips, needles, controls and transparent/decal surfaces are excluded
from fixed shadow casting. Dynamic cockpit shadows remain separate.

The tub alone receives a restrained charcoal lining finish using the existing
shared 256² material tile; pocket/seat normal detail and sheen are strengthened.
No lighting increase or screen-space AO pass is introduced.

## Instruments

Filtering was checked first: mipmaps, linear magnification and anisotropy capped
at the existing 8x/hardware limit. Four mechanical dial atlases are redrawn with
supersampling, then reduced to the **same 1024²** runtime resolution. Scale
positions, units, coloured bands and needle calibration are preserved; small
lettering is cleaner and the inherited Discus name is replaced with Arcus S.
Pointer ivory/roughness is refined without changing pointer geometry or axes.
The live LCD painter and its 10 Hz dirty-update scheduling remain unchanged.

The coloured bands reproduce the existing preview instrumentation; they are
not a newly verified Arcus operating-limit specification. Imported instrument
and flight-model calibration limitations in the integration documentation remain.

## Loading and ownership

`arcus-cockpit-assets.js` owns contact/artwork textures and unclaimed patch
resources. The aircraft owns transferred geometry, cloned materials and original
detached resources. LOD changes retain the shared artwork; final unload releases
the asset set once. The new AO adds one 1024² texture (about 5.3 MiB including
mips). The four dial images replace existing same-size dial maps in rendering.
The geometry sidecar is about 743 KiB; no per-frame baking or texture synthesis.

For controlled comparison only, append `cockpitfinish=0` to bypass the new
geometry/contact/artwork assets. This is not an end-user menu or full reversal of
the shared material finish. No debug boxes are added to gameplay.

## Reproduction

Use a separate Blender work scene named `RidgeWing cockpit refinement`, import
the original `arcus-s-lod0.glb`, and run these scripts in order through Blender:

1. `scripts/refine_arcus_cockpit.py` (asserts the original 99,819 baseline).
2. `scripts/bake_arcus_cockpit_contact.py` (Cycles CPU, EMIT of the AO node).
3. `scripts/export_arcus_cockpit_patch.py` (geometry with placeholder slot names).

`scripts/arcus-instrument-artwork.py` generates the same-size dial PNGs using
Pillow. The original authoring project is never overwritten or saved by this pass.

Tests cover the triangle budget, matching all 45 primitives/33 AO receivers,
sub-2-mm bounds changes, retained pivots, canopy/exterior position buffers,
full control travel, finite transforms, UV2, artwork dimensions/filtering and
single texture disposal. Browser acceptance uses both seats and the existing
midday, overcast and low-sun fixtures. No measured FPS improvement is claimed.

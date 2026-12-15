# Arcus panel hardware geometry rebuild

The close-up review identified a modelling problem: pin-like battery toggles, inflated knob shading and over-rounded instrument fronts. This pass rebuilds the affected runtime meshes; it does not add another all-over noise layer or change the aircraft's authoring master.

## Rebuilt parts, both seats

- Four battery toggles now have insulating seats, eased metal washers, actual hexagonal retaining nuts with an open centre, tapered levers and shaped ivory caps. Locations and lever directions follow the supplied `stick_switch17.py`; detailed manufactured profiles are interpreted, not verified switch part numbers.
- Twelve rotary knobs now have exposed shanks, eased shoulders, straight grip walls and flat recessed-looking front faces with the existing index artwork. Ten computer buttons retain their established arc and gain compact tapered caps.
- Sixty-eight screw heads now have shallow domed caps and eased edges. Slots use localized bump/roughness shading on the heads. The old flat slot overlays are hidden to avoid near-coplanar overlap. Screw centres/radii remain those in `panel_hardware16.py`.
- Fourteen instrument cases receive tighter mounting-foot/shoulder profiles and a consistent front-annulus normal. The previous normal interpolation crossed from outward to inward around a very narrow rolled face, producing an inflated, scalloped highlight. The new front face is closer to a manufactured shallow annulus. Original dial artwork, 48-segment lenses, pointers and display placement remain intact.

## Integration and performance

Geometry replaces existing split primitives in their original hierarchy. No new mesh batch, texture, light, reflection capture or render pass. Source positions, parent transforms and controls are retained. The two slot-overlay batches are no longer drawn. Conservative LOD0 count remains 99,941 triangles plus 36 for the yaw-string replacement (99,977 before deducting hidden source elements).

Panel capture includes the new geometry using the existing measured projection. Instruments retain their original data/calibration. Battery toggles and rotary knobs retain their existing presentation-only behaviour; this pass does not introduce an electrical system or new interaction bindings.

Cap normals follow their actual shallow curvature rather than borrowing steep side-wall normals, so knob and screw faces do not shade like inflated balls. The fastener shader now uses per-vertex mounting coordinates rather than repeatedly choosing the nearest gauge in the fragment shader.

## Checks

Relevant aircraft, canopy, cockpit and camera tests and production build pass. New geometry checks cover finite unit normals/UVs, toggle footprints and depth, both-seat placements, all 34 screw centres per seat, topology counts and overall budget. Existing tests verify needle calibration, LCD/lens ordering, source pivots and unchanged canopy/exterior buffers. Browser inspection covers both seats and close-up hardware views, with rendering errors checked separately.

This is a targeted geometry improvement, not photographic equivalence or a verified replica of particular instrument/switch manufacturers. The large dashboard and interior shell still retain their existing underlying construction.

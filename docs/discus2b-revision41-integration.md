# Discus-2b revision 41 integration

The selectable `discus2b` uses the supplied D-8382 AY revision 41 package.
The incorrect reference prototype is no longer loaded. Original source assets
are retained. All six supplied runtime files remain byte-for-byte unchanged in
`public/models/discus-2b/`; checksums are in
`reports/discus2b-rev41-checksums.json`. The adapter and control module are also
copied unchanged to `aircraft/discus-2b/` for Vite bundling. A test checks parity.

## Visuals and cameras

LOD0 (49,905 triangles) stays active for the player/cockpit. LOD1 (21,549) and
LOD2 (1,708) are included for future traffic use; there is no player LOD swap.
The dedicated loader bypasses generic geometry, normal, UV, scaling, AO-atlas,
structural-seam, panel-replacement and glider-control passes.

PHYSICS_CG is centred by the supplied adapter. COCKPIT_CAMERA supplies the eye,
approximately `(0, 0.185, -0.82)` in aircraft-parent coordinates. A parent-only
half-turn bridges the legacy +Z flight frame and the adapter's -Z frame. The
camera basis follows the bridge. The cockpit starts at 78 degrees horizontal
FOV, with wheel zoom and double-click recentering.

At the user's request, runtime material overrides reuse LS8 gelcoat and ASK 21
panel/coaming vinyl finishes. Seven rounded bezel lips use one instanced mesh (7,168 extra close-view triangles,
57,073 total including the unchanged base). The original artwork, geometry buffers, analytic
normals, liveries and UVs remain intact. Panel and coaming use separate warm
charcoal colours and the ASK 21 diffuse/sky/bounce lighting profile. Instrument
lenses use clear ASK 21 settings without alpha-to-coverage stippling. Thin dial
and glass planes do not cast opaque shadows; bezel/housing shadows remain.

The single authored GLASS mesh switches between the established interior
`createCanopyCues` shader (Fresnel, UV-fixed polishing wear/dust, filtered and
crossfaded sky reflections) and exterior thin-acrylic shader. No second canopy
mesh is added. The foreground compositor supplies its existing scene colour and
depth. Scene colour is not tone-mapped twice. The package's native physical
material is retained in the source asset and remains available in its preview.

## Instruments and controls

`discus2b-systems.js` reparents existing needle meshes under actual dial-centre
pivots without editing vertex buffers. The baked imported needle origins were
not their visible spindle centres. The artwork's UV basis establishes dial
right/up directions and each needle's original triangle establishes its tip.

- Airspeed: live indicated speed, knots converted to km/h; 0–300 km/h spans
  -150 to +150 degrees on the supplied artwork.
- Altimeter: live MSL altitude in metres; long hand turns once per 1,000 m,
  short hand once per 10,000 m. This is the simulator altitude datum, not a
  separately modelled adjustable-QNH pressure instrument.
- Main/backup variometers: existing filtered total-energy signals, signed m/s;
  zero at twelve o'clock, 30 degrees per m/s, bounded to the printed ±5 scale.
- Compass: live true-heading card, labelled TRUE HEADING rather than falsely
  claiming magnetic variation/deviation modelling.
- Electronic vario: live TE value and MSL altitude.
- Navigation screen: live heading, IAS, altitude, flight trail, airfield marker,
  home course and distance. It is a simple flight map, not terrain/obstacle data.
- Traffic head: actual simulated companion targets within 10 km, including
  nearest range; NO TARGETS when none. No fabricated warning distance.
- Radio: active/standby frequencies can be selected and swapped in Aircraft
  controls. This is frequency selection/display only, without ATC/audio service.

Dynamic display textures update at 4 Hz. Needle motion uses the live values each
frame. The radio and display textures are separately owned and cleaned up.

The original supplied adapter still owns ailerons, elevators, rudder, nested
speedbrakes, stick, canopy and wheel-brake lever. The runtime extension owns
only gear and instrument needles; there is no competing generic animation pass.

- G or Gear button: retract/extend. The LS8 preview FDM's actual gear actuator
  position drives the visual wheel/doors. Wheel travel is measured against this
  asset's closed door aperture; doors use their authored hinge axes/angles and
  open before extension/close after the wheel enters the fuselage.
- K or Canopy button: open/close the authored hinge (visual animation only).
- B / Space: wheel brakes. Configured controller wheel-brake/gear bindings work.
- A/Z or configured controller airbrake: actual speedbrake actuator position.
- C: cockpit/chase. Reset closes the canopy and restores gear down.
- Aircraft controls opens a compact, closable control panel.
- Soaring Explorer has a close button and a separate Show soaring map button;
  subsequent frame updates and reloads respect dismissal. Button actions restore flight focus.

**Flight dynamics remain explicitly labelled LS8 preview physics, not a validated
Discus-2b FDM.** Polar, loading/mass/CG, stall, airbrake drag, ground contacts and
canopy aerodynamic effects require a dedicated Discus model and validation.
Blue airbrake/trim handles and remaining switches are still unbound. Visual gear
travel is implemented and tested for fit; it is not a certified mechanism model.

## Verification

Tests cover package parity, all three LODs, unchanged geometry/normal/UV arrays,
CG/eye alignment, heading bridge, original controls, printed gauge scale values,
needle-tip alignment, finite transforms, measured gear travel, down-pose return,
resource cleanup, materials, canopy shader and soaring-map focus. Node geometry
tests use placeholder images; browser testing checks actual embedded textures.

Browser checks in Bjorli exercised live gauges/displays, active/standby swap,
canopy open/close, gear up/down through buttons and G, closed door fit from below,
and map/control-panel close/reopen. Screenshots include
`reports/discus2b-gear-up.png`, `reports/discus2b-gear-down.png` and
`reports/discus2b-systems-cockpit.png`.

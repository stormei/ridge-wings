# Arcus yaw-string repair

The screen-fixed slip overlay and the export's two rigid red demonstration strings are replaced for Arcus LOD0 by two canopy-mounted indicators, one for each seat. The exact static `BATCH | CANOPY_HINGE | Arcus | safety red` is hidden; no latches or airbrakes are changed. Source visibility is restored on disposal. The authoring GLB is untouched.

Each root and downstream profile is measured against the actual canopy at load time. The lightweight ribbons follow the canopy hinge, depth-test as physical objects, and disappear naturally from the view when the pilot looks away. Neither position nor rotation is a screen overlay. Profile sampling occurs once; flight updates reuse vertex buffers with no raycasts. Two ribbons plus tape pads add 36 triangles, for a conservative LOD0 upper bound of 99,993 before subtracting the hidden source batch. Four small opaque draws; no textures or additional render passes.

The response uses JSBSim `aero/beta-deg` and indicated airspeed, not bank, rudder command or heading. Positive aerodynamic beta displaces the free end toward pilot left, which is **positive X** in the Arcus left/up/forward visual frame. An exponential 0.11-second response at flying speed damps changes and is independent of normal frame rate. Below 4 kt the lateral target returns to centre; full tension is reached at 25 kt. Small travelling ripples follow turbulence. Pause/inspection stops response time.

Placement, local-flow transfer, flutter and response timing are visual estimates, not calibrated canopy CFD or an approved flight-training instrument. Strong deflections are limited to 40 degrees of input sideslip. This pass does not alter the flight model, the LS8's separate 3D string, or other aircraft's indicators.

Validation: signed sideslip/return to centre, speed gating, finite inputs, 30/144 Hz agreement, pause, fixed roots, finite reusable geometry, exact static-batch exclusion/restoration, triangle limit and actual source-helper canopy opening. Relevant Arcus and yaw-string tests pass; production build passes. Browser rudder and seat checks verify the runtime presentation.

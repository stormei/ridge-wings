# Bjorli daylight balance trial

2026-09-28: scene-relative lighting A/B, using the user's video reference at
1:15 as a visual direction, not a matched-weather photometric measurement.

Bjorli and Molde gameplay install the bottom-left Lighting button. Daylight is the
accepted default; `lightingtest=0` starts with Original instead. Selection is deliberately
not persisted or applied to other locations. Clicking Original recomputes the
original palette/intensities from the current date/time, without accumulating
adjustments. The current explicit time instant is preserved across toggles.

At high daylight the trial increases direct sunlight by 12%, reduces hemispheric
fill by 10%, reduces environment intensity by 6%, and raises shared exposure by
4.5%. The sky palette is paler and sky fill is less saturated. Changes taper out
at low sun/night. This is artistic calibration, not new atmospheric physics.

No changes to cloud density, shapes, coverage, thermals, shadow strength, source
imagery, terrain texture resolution, or ray marching settings. Shared exposure
and sky/reflection colours naturally affect water and aircraft appearance too;
their material parameters are untouched. No new render pass or per-frame shader
sampling is introduced. Existing sky PMREM refresh runs once after toggling;
no measured FPS claim is made.

Verification: five focused tests passed (daylight trial and terrain cloud
receiver), production build passed. Browser comparison used Bjorli with
`cloudinspect=1` to hold camera/cloud drift fixed, toggled both ways, and showed
no captured console errors. Trial visibly reduces cyan in the sky; terrain and
cloud brightness differences remain modest. It does not solve vegetation depth
or source imagery limitations. Swiss imagery is intentionally unchanged.

Screenshots: `/private/tmp/bjorli-lighting-original.png` and
`/private/tmp/bjorli-lighting-daylight.png`. Inspection panel is opt-in only;
normal Bjorli gameplay shows just the Lighting button.

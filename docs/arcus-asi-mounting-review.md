# Arcus front airspeed glass mounting review — 2026-11-10

## Evidence checked

- Schempp-Hirth Arcus factory cockpit/detail photos:
  https://www.schempp-hirth.com/flugzeuge/arcus
  https://www.schempp-hirth.com/fileadmin/schempp-hirth/Resources/Images/Arcus/Cockpit_neu_800x450.png
- Cockpit designer's project description:
  https://ottenwaelder.de/en/project/arcus/
- Manufacturer-authored Arcus sailplane manual (September 2013), section 7.2.1
  and following panel description; local reference manual-102.png and original
  PDF in the authoring project's references/footwell-dashboard folder. Older
  Arcus installation, not a dimensional specification for the 20 cockpit.
- Authoring project references/README.md and source/panel_hardware16.py.

The model is an interpreted cockpit using refitted original instrument components,
not a measured replica of a specific Arcus avionics installation. The factory
photographs establish recessed, flush-mounted gauges but do not establish a
numeric lens rake relative to the aircraft datum. The manual describes the
pivoting front panel and mounting, without specifying that angle. Perspective
and aircraft/camera attitude prevent reading a reliable installation angle from
these views alone.

## Runtime finding and decision

The ASI dial and mounting foot are parallel to the local panel plane. The curved
cover's centre normal is aligned with that assembly. Its edge-normal variation
comes from the shallow lens curvature, not an independent shader tilt. The
current normal pilot-eye reflection ray intersects the seat behind the pilot;
clear upward opening rays remain available to the sky source (covered by the
existing ray regression test).

No evidence-backed mounting error has been established. No geometry, normals,
material strength or camera position is changed in this review. In particular,
independently tilting only the glass to force sky into the normal view would
misalign it with its bezel and is not justified by these references. A whole-panel
rake adjustment would also require checking the shell, hardware, apertures,
needle pivots, panel-opening animation and source-authoring alignment together.
The earlier suggestion that rake might be wrong was a hypothesis, not a verified
fault. A measured side-profile reference/CAD would be needed to settle the angle.

Browser inspection covers the current closed-canopy assembly and an oblique
pilot-eye view. The dark head-on reflection remains; no claim of a new visual
improvement is made. No rendering cost is added.

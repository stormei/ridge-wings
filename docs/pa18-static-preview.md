# PA-18 static preview

Open `/pa18-preview.html` for the exterior or `/pa18-preview.html?view=cockpit`
for the pilot view. This page remains a static material inspection scene.
The Cub is now also flyable in the main game; see `pa18-integration.md` for
controls, verification and flight-model limitations.

## Rendering

- The FlightGear PA-18 150 hp bush-wheel variant is resolved from its XML
  selection rules, retaining shared J3 cabin parts but excluding the alternate
  J3 airframe, ordinary wheels, float/tri-gear kits, pilots and blurred propeller.
- Original 4K colour atlas and normal map; anisotropic filtering. Physical
  materials distinguish painted skin, metal, tyre rubber and cockpit upholstery.
- Same AgX tone mapper and shared exterior acrylic shader as the LS8. The
  standalone exterior uses that shader's alpha-compositing path (not the game's
  screen-space transmission target). Interior uses `createCanopyCues` plus an
  actual PA-18 static colour/depth cockpit capture. No LS8 reflection imagery is
  reused. One capture at load and whenever sunlight/view lighting changes.
- Six original cabin panes, not duplicated inner/outer shells. Source glass is
  drawn double-sided, single-pass; glass neither writes depth nor casts opaque
  shadows. No LS8-specific perimeter/roughness UV masks are applied to the Cub.
- 4096-pixel PCF sun shadows, with a tighter cockpit shadow camera. Opaque
  aircraft parts cast and receive shadows; the ground receives the aircraft's
  shadow. Exact mesh bounds place the tail-down aircraft on the apron.
- Exterior orbit/zoom, cockpit look/zoom, detail view, three sunlight positions,
  and a glass on/off comparison.

## Rebuild and provenance

`/Applications/Blender.app/Contents/MacOS/Blender --background --python scripts/build_flightgear_pa18.py`

The editable source subset is `assets/source/flightgear-pa18`. On first import,
pass `-- --source /path/to/J3Cub` to copy the used source files. Manifest:
`public/models/pa18/pa18-preview-manifest.json`.

Upstream: https://github.com/wlbragg/J3Cub
Revision: `7d9c8d34ffd24aaaab7f1448cd14573d16f3d26e`.
Licence and credit notices are retained with the source and generated model.
The source's individual notices still need a complete distribution audit before
a commercial release; this preview does not establish release compliance.

## Verification and limits

Targeted tests cover configuration selection, glazing, shared LS8 material code,
and backward-compatible static capture defaults. Vite builds both the game and
preview entry points. Visual QA checks the actual browser exterior and cockpit,
sun-angle changes, and shader errors. It is not a FlightGear reference-render
comparison or a performance benchmark. Low-resolution original gauge artwork
and legacy painted shading remain; there is no claim of newly authored geometry
or photorealistic flight-tested behaviour.

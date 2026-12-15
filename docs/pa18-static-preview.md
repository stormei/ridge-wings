# PA-18 static preview

This note describes the original static material inspection scene. The Babylon checkout retains the [preview module](../src/aircraft/powered/pa18-preview.js) and the bush-wheel export. It has no standalone PA-18 page or planner card. See [PA-18 integration](pa18-integration.md) for the model checks and the earlier flight controls.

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

Run `node --test tests/pa18-preview.test.mjs` to check the variant, glazing and Babylon lighting setup. The export check compares all 395 mesh instances against the source manifest, including repeated part names, source files and glass flags. It does not render the scene. The Cub retains the original low-resolution gauge artwork and painted shading.

# M104 AS 33 player and inspection tools

The Es and Me player loader reads the existing right-handed glTF assets. Babylon TransformNodes own the hierarchy and pose. The renderer receives the original typed vertex and index streams, UV channels, extras, joint palettes, animation targets and sparse morph deltas. Skinning for the fitted Me pilot stays in aircraft space. The editable pilot rig uses a separate profile and Babylon gizmos. The aircraft assets, control travel, flight presets and JSBSim configuration are unchanged.

The shared loader in `src/aircraft/flight-gltf.js` is scoped to the simulator's triangle assets. The AS 33 pose sampler expects independent LINEAR channels. It preserves the authored time intervals and the controller's normalized input. The current Me player requires the R2 deck. The earlier electric model remains available in the reference and pilot tools, with the Discus finish applied there. Image decoding may complete before a cancellation is observed. The loader releases decoded resources on failure or cancellation.

The cockpit temporal pass and headless tests now share the same Babylon projection jitter and reprojection implementation. The flight camera projection remains unchanged. The WebGPU print shader shares its mip bias calculation with the density checks. Obsolete standalone WebGL contact lighting and AS 33 canopy reflection helpers had no active callers and were removed.

## Reproduction

Use Node 22 and the locked dependencies.

```sh
node --test --test-concurrency=4 tests/as33*.test.mjs tests/{m77-deck,m78-panel,m79-submission,m80-rendering,m101-systems,m104-rigid,babylon-temporal,babylon-pmrem,babylon-as33-contact,pa18-effects,yaw-string-visual,cockpit-model-details,canopy-enclosure,hatch-grip}.test.mjs
node aircraft/as33/check-tail.mjs
```

The focused suite passed all 153 checks on Node 22.23.5. The native loader checks cover both aircraft, all 65 Me controls, 285 panel parts in 20 groups, 84 rigid groups, 656 baked surfaces, blade and wing motion, sparse seals, disposal, cancellation and decode failure. The tail check measured a 2.3000 m span and at least 6.2 mm continuous rudder to elevator separation. The control geometry checks use Babylon rays and point-to-triangle distances. Sub-millimetre parts use millimetres internally to avoid rejecting valid small triangles as degenerate. The M78 picking reference tests the original triangles independently of the cockpit picker.

Local Chrome WebGPU inspection used a 1280 × 800 viewport with the default quality settings. The Es Bjorli cockpit showed flight instruments and terrain. Both AS 33 viewers responded to exterior presets, wheel zoom and orbit. The pilot editor loaded the rig, accepted a right hand rotation and undo, and showed the rotation gizmo. The reference studio reported 104 interior surfaces. The pilot fit and yaw string previews rendered. These short visual checks do not establish frame timing or pixel equality. Headless checks substitute image decoding and canvas drawing.

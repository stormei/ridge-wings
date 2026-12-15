---
name: aircraft-visual-refinement
description: Refine Flightline aircraft geometry, cockpit controls and materials from real aircraft references, and verify the result in the viewer and simulator.
---

Start with the aircraft, variant, part and view the user identified. Pair a real photograph or video frame with the closest available viewer angle. Identify the specific discrepancy in silhouette, attachment, spacing, finish or movement. Use visible landmarks such as the canopy sill, panel edge or cable exit. Record a timestamp for video evidence when available. A single oblique view supports relative placement more readily than absolute depth. When the user requests confirmed details only, omit concealed or uncertain hardware.

Edit the variant’s Blender master first and keep every model fix there, including baked maps. For the Me, use `aircraft/as33-me/AS33-Me-electric.blend`. Its assembled aircraft scene shows the installed parts and its source scenes identify the runtime exports. Verify exported node names, animation targets, material slots and UV sets before replacing game assets.

Trace the part from its authoring source to the GLB, scene parent, animation pivot and runtime material overrides. Rebuild the smallest assembly that explains the discrepancy. For moving controls, distinguish fixed mounts from moving grips, labels and linkages. Check both sides against the reference before mirroring. Apply a change across variants when they share that detail and the requested scope includes them.

Inspect the result from the matched close-up and the pilot’s eye. Exercise moving parts through intermediate positions and endpoints, looking for intersections with nearby controls, the seat and the airframe. For material or decal artifacts, vary the view angle, lighting and distance. Put fine stitching and printed markings in textures where they remain readable at cockpit distance.

For the AS 33, start with the shared inspection page in `aircraft/as33/view.html`. The Me uses `?aircraft=as33me`. Useful views include `#port-console`, `#canopy-paddles` and `#tow-release`. Check the applicable authoring script before exporting. The current budget test covers both aircraft and includes runtime geometry. Run `node --test tests/as33-triangle-budget.test.mjs` and the relevant motion checks.

When integrating into gameplay, trace the selected aircraft's model URL from `game.js`, build with `npm run build`, and verify the emitted asset against the intended GLB. Check the affected detail in the flight cockpit or exterior camera. Report separately what was confirmed in the viewer, in the packaged asset and in a running flight. Give the user the relevant viewer link and identify any estimated dimension that materially affects the result.

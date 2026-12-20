# RidgeWings ASK 21 B build plan

Keep the B out of flight setup until both seats, the exterior and the flight model have passed review. The first review covers cockpit proportions and visibility.

## Reference and source audit

[Schleicher’s ASK 21 B page](https://www.alexander-schleicher.de/en/flugzeuge/ask-21-b/) supplies the three-view and dimensions. Use 17 m span, 8.35 m fuselage length, 17.95 m² wing area and a 380 mm fixed main wheel. The B has revised seat pans and belt anchors, a rear panel support farther aft, and both sticks farther forward. The manufacturer describes the direction of these changes. Measure the offsets from B references before freezing the layout.

Use one documented B airframe for panel fit and markings. Collect both pilot views, an open-canopy side view, console and pedal close-ups, and matching side, front and overhead views. Log source, aircraft identity, view and any estimated dimension. Keep reference imagery separate from shipped textures.

| Local export | Triangles | Intended use |
| --- | ---: | --- |
| aircraft/as33-me/AS33-Me-electric-v1.glb | 349,998 | Production quality and performance comparison |
| public/models/sailplane/ask21-trainer.glb | 28,200 | Check the original RidgeWings trainer against the three-view |
| public/models/sailplane/ask21-flightgear.glb | 103,459 | Legacy geometry comparison |
| public/models/sailplane/ask21-panel.glb | 88,248 | Legacy front panel and instrument behavior comparison |
| public/models/sailplane/ask21-mi-helijah.glb | 15,181 | Other variant, exclude from B geometry |

Counts sum each mesh node's primitive index count (or position count) divided by three, before runtime additions. Do not add the counts together as a target. See [asset provenance](../ATTRIBUTION.md). Prefer original geometry from scratch or verified sections of `assets/source/ask21-trainer.blend`. Record any reused third-party material and its license.

## Review sequence

1. **Cockpit layout.** Create a separate Blender master in metres. Block out the shell, canopy frames, seats, panel supports, sticks, pedals and wheel locations. Set front and rear eye markers. Match photo framing using the sill, panel top and horizon. Check the instructor's view with the front pilot seated. Compare open and closed canopies and the front panel swing. Record unresolved offsets before adding detail.
2. **Working assemblies.** Export named pivots and inspection views with orbit and zoom. Check both seats against one shared flight state. Exercise sticks, pedals, airbrakes, trim, release, wheel brake and canopy mechanisms at endpoints and mid travel. Verify panel readability and pointer interaction from each seat.
3. **Finish and performance.** Bake contact shading after geometry approval. Review gelcoat, glazing, fabric, hardware and placards in sun and shade. Compare frame times, draw calls and memory with the production Me at Bjorli under identical camera, weather, hardware and resolution settings. Record results for both seats.
4. **Flight verification.** Treat the existing ASK21 JSBSim XML marked ALPHA as a candidate only. Obtain B-specific loading and performance data. Run 120 Hz headless tests with solo and dual loading for trim, glide polar, stall behavior, airbrakes, tow and ground contact. Schleicher lists 34:1 best glide. Compare at documented conditions and record uncertainty. Verify the exported GLB in the viewer, production build and actual WebGPU flight.

Baseline checks use `node --test tests/ask21-*.test.mjs tests/aircraft-selection.test.mjs`. These cover legacy assets and selection only. Add B-specific checks as each assembly ships.

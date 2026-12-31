# RidgeWings scenery programme

Use [Bjorli reference imagery](reference-research.md) to assess scale and the
[baseline](visual-baseline.md) to measure change. A development milestone needs
a visible benefit in flight, an independent review and a separate pacing check.
Keep flight physics, surveyed contact heights and the aircraft assets fixed.

| Milestone | Owner and dependency | Acceptance evidence |
| --- | --- | --- |
| 0 · Baseline | QA and rendering | Reproducible builds, camera paths, settings, hardware and frame times |
| 1 · Terrain geometry | Terrain and rendering, after 0 | Visible parallax, exposed faces and stable margins, protected contact and no moving seams |
| 2–3 · Scans and surface detail | Materials and environment, after 1 | Physically scaled scans with continuous moisture and stone transitions, no clutter cutoffs |
| 4–6 · Tree geometry and distribution | Vegetation and asset production, after 0 | Botanical variants, mapped clearings and stable silhouettes across LOD |
| 7 · Forest floor | Vegetation, after 1–6 | Root contact, canopy penetration and grass transitions in movement |
| 8–10 · Settlements and roads | Blender and settlement, after 1 | Footprints, grading, driveways and road cuts fit the same terrain |
| 11–13 · Environmental light | Lighting, after 0 and integrated with 1–10 | Consistent diffuse and direct light in sun, broken cloud and shade |
| 14–15 · Flight acceptance | Performance and independent QA, every phase | Native-resolution cockpit, exterior, low pass and cross-country runs with frame-time distributions |

The programme targets 60 FPS at native resolution. See [performance](performance-budget.md),
[terrain decisions](terrain.md) and [validation](validation.md). Raw evidence stays
in ignored local storage. Carry unresolved defects into each review.

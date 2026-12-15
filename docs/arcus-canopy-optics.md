# Arcus canopy optical pass

The Arcus keeps the authored canopy geometry, UVs, normals and morphs. Instrument and panel materials, aircraft physics and the 99,957-triangle LOD0 are unchanged.

## Changes

- Capture both seats' complete panel detail, including hardware whose semantic glTF name belongs to a parent node, operating placards and the panel cover. The current seat now captures 27 meshes rather than 18; glazing, pilots and opposite-seat hardware remain excluded.
- Retain measured panel coordinates and depth projection. No enlargement of reflected gauges or arbitrary image placement.
- Use a bounded thin-sheet response for the unresolved inner/outer acrylic interfaces: `2R / (1 + R)`, capped at 0.60. Dashboard and sky share the same reflection weight. This approximates a locally parallel, nearly nonabsorbing sheet, rather than modelling separate refracted interfaces.
- Calculate wear normal perturbation from world-space derivatives of a 1.5-micrometre height signal, bounded to approximately 0.006 radians. Marks remain attached to the source UVs. Existing scratch/dirt strengths remain 0.35/0.5.
- Filter reflected panel detail with surface roughness and fade marginal depth matches over 2–8 mm to reduce hard rejection edges.
- Blend Arcus sky probes over their full 1.5-second interval, instead of a short transition followed by a held image.

The new optical options default off for other aircraft. Their existing settings are preserved.

## Cost and limits

One 512-pixel panel capture, at the existing maximum 12 Hz; 128-pixel sky cube captures remain at 1.5-second intervals. No additional capture pass, transparency layer or aircraft triangles. The nine additional source batches do increase work within each panel capture, and roughness filtering adds shader work. Browser CPU submission telemetry is not a GPU benchmark, so no claim of zero performance impact is made.

The panel reflection still uses a front depth capture and five bounded projection iterations. It cannot reproduce all hidden surfaces, multiple bounces, optical thickness, refraction or ray-traced cockpit reflections. Sky probes remain spatially approximate. No guarantee of MSFS parity or complete elimination of temporal artifacts.

## Validation

- 107 relevant aircraft, canopy, panel capture, cockpit and camera tests pass.
- Production build passes (existing large-bundle warning remains).
- Tests cover inherited mesh selection for both seats, measured projection invariance through translation/yaw/60-degree banks, shared-resource disposal and Arcus-only optical defaults.
- Browser: verified the complete capture image; looked around, banked in live flight, switched front/rear seats and checked console errors (none). Final-strength reflection is deliberately subtle; the temporary full-strength diagnostic and developer readback were removed.

## Superseding ghost correction

The later four-refinement pass replaces the Arcus panel coverage/sky split described above with a detail-radiance-only accent. Broad panel coverage no longer changes transmission or cuts a dashboard silhouette out of the sky. See `arcus-cockpit-final-four.md` for current behaviour and the deliberate optical approximation.

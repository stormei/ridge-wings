# Arcus cockpit shell geometry pass

This pass adds physical depth to the existing cockpit lining while preserving the authoring master, panel layout, controls and canopy treatment. It is a runtime refinement of the supplied asset, not a complete replacement interior or a verified factory upholstery layout.

## Geometry

- The 500-triangle tub becomes 800 triangles. A 12 mm wide lining join at local Y = -0.11 m has a 1.5 mm physical recess. This join is an artistic interpretation.
- Thirty-eight exposed upper boundary edges receive a 1.6 mm return toward the existing outer-shell cavity. The seated outline remains in place.
- Both fixed sill meshes are reduced from 700 to 652 triangles. Their bounding extents remain unchanged, and sampled surface deviation in either direction stays below 1.2 mm.
- Original texture and baked occlusion coordinates are interpolated through the new geometry. Source geometry, pivots, moving parts, glazing and exterior surfaces remain unchanged.
- The shader join is reduced to a subtle surface contribution because the recess now has geometry.

## Budget and lifecycle

The change adds 204 visible triangles: 300 at the lining, offset by 96 recovered from the sills. It adds no meshes, draw calls, reflection captures or per-frame geometry work. Construction and UV transfer occur once during loading and use the existing disposal lifecycle.

The obsolete invisible instrument-slot overlays (136 triangles) and original rigid yarn batch (80 triangles) are retired with empty geometry in the enhanced LOD0. The working yaw strings remain separate. The resulting conservative LOD0 count is 99,929, or 99,965 including the 36-triangle live yaw strings. Lower-detail assets and the authoring master are unchanged.

## Validation

- 116 relevant Arcus, canopy, cockpit and camera tests passed.
- Production build passed; the existing bundle-size warning remains.
- New geometry tests verify finite normals, retained UV/AO attributes, 800 lining triangles, 38 returns, lining deviation below 1.7 mm and sampled sill deviation below 1.2 mm.
- Browser inspection in overcast lighting covered both seats, sidewall joins and upper sills, with canopy open and closed. Runtime telemetry reports 99,929 LOD0 triangles.
- This is a modest geometry improvement. The large original shell contours and source asset detail still limit close-up realism; this pass does not establish photographic or MSFS parity.

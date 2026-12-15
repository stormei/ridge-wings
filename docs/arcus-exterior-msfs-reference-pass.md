# Arcus exterior: MSFS 2024 reference pass

## Reference and scope

The user supplied an MSFS 2024 exterior glider screenshot. It is a visual target, not evidence of that aircraft's exact material values or an accessible MSFS renderer implementation. Consulted official SDK pages:

- https://docs.flightsimulator.com/msfs2024/retail/models-and-textures/modeling/aircraft/airframe/clearcoat/
- https://docs.flightsimulator.com/msfs2024/retail/models-and-textures/modeling/aircraft/airframe/airframe-textures-and-materials/

The useful transferable principles are distinct base/coating roughness and normals, coating over underlying paint/decals, efficient detail textures, and clean normal/UV transitions. This implements those principles using Three.js, not MSFS shaders or copied assets. All coating values below are visual estimates, not measured Arcus factory specifications.

## Changes

- Broader dielectric paint-base roughness, bounded to 0.31–0.43, under the existing independent smoother coating (nominal roughness 0.095, using the existing atlas where mapped). Coating weight 0.85; standard dielectric specular intensity 1 and IOR 1.5.
- Printed livery now uses the same environment intensity as the paint (1.0, previously 0.55 on decal materials). Retains its source colour/UV/alpha. No extra decal layers or invented registration marks.
- The existing surface atlas retains relative polish variation within the broader base range. Contact AO still attenuates indirect light rather than being multiplied into the colour texture.
- Exterior acrylic roughness raised from 0.065 to 0.085, with bounded perimeter/grazing variation, retaining thin-sheet Fresnel, depth rejection and transmission. Interior canopy shader is unchanged.
- Low-sun inspection exposed wing self-shadow striping. A temporary shadow-free shader diagnostic confirmed the cause and was removed. The full-span exterior Arcus shadow normal offset is 24 mm, versus the previous 5 mm, at the existing 2048px / 22 m map coverage. This trades some sub-centimetre shadow-contact precision for less grazing-angle acne. Existing root contact AO remains. Cockpit bias and other aircraft are unchanged.

## Cost and validation

No new geometry, textures, lights, draw calls, reflection passes, capture resolution or capture cadence. Existing reflection capture remains 256px, clouds capped at 128px, updated at the existing interval. LOD and resource disposal paths unchanged. A GPU speed-up is not claimed; no new full performance benchmark was run.

69 relevant Arcus / exterior / cloud-probe tests pass. Production build passes with its existing bundle-size warning. Browser inspection uses Oppdal frozen daylight, low-sun and overcast fixtures, with side/underside and root/canopy views. No new cockpit material or lighting pass, no pilot changes, no cloud-generation changes.

Evidence: reports/arcus-exterior-msfs-baseline.png, reports/arcus-exterior-msfs-low-sun.png and reports/arcus-exterior-msfs-overcast.png. These are illustrative views, not pixel-aligned before/after measurements: orbit and probe/cloud timing differ.

This is a targeted exterior rendering improvement, not a claim of MSFS 2024 parity. Near-field reflection resolution, baked-contact coverage, source fairing/control-surface geometry and the surrounding scene's lighting/detail still constrain the comparison.

# Arcus assembled exterior ambient occlusion

The earlier 13 cm projected contact atlas was limited to fuselage and inboard wing regions. The new bake uses the assembled runtime fuselage, both main wings and root fairings, vertical stabilizer, both horizontal stabilizers and winglets. All three LODs receive their own bake in separate regions of one 1024² linear-data atlas.

## Bake

`scripts/bake_arcus_exterior_ao.py` runs in a separate background Blender process. It reads the three runtime GLBs without writing them or the authoring master. Cycles AO nodes use 128 hemisphere samples with 8 bake samples at each of two radii: 0.18 m for contact and 2.5 m for broader shelter. Direct sunlight, ground, pilots, glazing, cockpit and movable control/gear silhouettes are excluded. This is a finite-radius ambient-obstruction approximation, not a full global-illumination or dynamic shadow simulation.

Temporary bake copies have export seam vertices welded within 1 micrometre before UV charting. Barycentric UV transfer returns the charts to the original exported triangles; the runtime geometry is not welded or simplified. Measured bake-copy transfer deviations are recorded in `reports/arcus-exterior-ao-bake.json`. White background and chart padding prevent black mip halos. One contact-channel and two broader-channel five-tap offline smoothing passes reduce finite-sample speckle while retaining padded chart boundaries; they add no runtime filtering pass.

RGB stores short-range AO, broader AO and coverage respectively. Source colours, normal/roughness maps and the existing livery remain separate. The shader combines the two scales using the minimum rather than multiplying them. After the stronger contrast experiment exposed noise, the current response returns close to the first version: linear contact/broader weights of 0.80/0.95 and a 0.26 lower bound. The rejected powers of 1.8/2.2 are no longer applied. Open surfaces remain exactly unchanged at AO=1. This is a visual contrast adjustment, not a rebake or a measured lighting calibration, and attenuates indirect diffuse lighting only. It does not paint shadows into the colour texture or reduce direct sunlight. The old projected contact multiplication is disabled when this bake is active to avoid stacking the same contact darkening twice.

## Runtime and cost

One shared atlas (~340 KiB PNG / ~5.33 MiB RGBA texture with mipmaps), plus ~2.8 MiB of neutral triangle/UV binding data for all LODs. Bindings are resolved once during loading; temporary lookup maps are released after each LOD is prepared. New AO chart seams require duplicated vertex attributes but add no triangles, meshes or draw calls. Source attributes remain identical when expanded to triangle corners. One extra AO texture lookup is used on mapped exterior surfaces; no per-frame rays, screen-space AO, extra render pass or reflection capture. This is a modest GPU/memory/loading cost, not a zero-cost change; no cross-device FPS claim is made.

The existing aircraft resource disposal path owns the cloned geometry and atlas. Fuselage and winglet naming differences in lower LODs are handled through semantic names and ancestors. AO coordinates move with the existing wing flex. The shade is a neutral-assembly approximation; controls and gear retain dynamic cast shadows rather than baked moving silhouettes.

Default: enabled. For a developer comparison, append `exteriorao=0` to retain the previous contact-only surface pass. This adds no in-game menu or debug box. `data-arcus-exterior-ao` on the game canvas reports initial binding coverage.

## Validation

- 71 relevant Arcus/exterior/probe tests pass; production build passes with the existing bundle-size warning.
- Exact binding coverage: LOD0 18,899 triangles; LOD1 13,330; LOD2 16,616. Both roots and all three stabilizer receivers are explicitly checked.
- Tests verify original runtime GLB hashes, unchanged positions/normals/UVs/pivots/triangle count, finite AO coordinates, indirect-only integration, no duplicate legacy contact term and once-only texture disposal.
- Browser review in Oppdal checks shaded root/underside and tail junctions in daylight and overcast. The existing enhanced LOD0 remains 99,929 triangles, plus 36 live yaw-string triangles.

This supersedes the limited exterior-contact coverage described in earlier finish notes. Cockpit AO/materials, pilots, clouds, flight physics and collision geometry are unchanged.

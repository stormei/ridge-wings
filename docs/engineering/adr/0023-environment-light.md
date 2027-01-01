# ADR 0023 · Directional diffuse light and local contact

**Experimental · Rendering · M7 · 2027-01-01.** [Backlog item 4](../BACKLOG.md), following [0022](0022-primary-spruce.md). The control is te51b from the working tree based on b4cfc8c4. The integrated candidate is te52c. The base commit alone does not reproduce these uncommitted builds.

## Problem and decision

The runway and grove show dark lower branches, weak separation at the roots and relatively uniform diffuse light on differently oriented surfaces. The baseline multiplied both overhead cover and an offset solar estimate into ground pigment. This also dimmed indirect light when only the sun was hidden.

Reuse the [existing atmospheric integration and visibility fields](../research/LIGHTING_AND_SHADOWS.md). On scenery PBR materials, pass the existing sky fit to the diffuse calculation as one extra vec4. Approximate a cosine-weighted lobe by evaluating the first angular moment at two thirds of the receiver normal, relative to an upward plane. Bound the contribution and suppress directional contrast in cloud shade. Let upward faces see cool sky and downward faces see warmer reflected ground. This is relative HDR lighting. Neither the coefficients nor the incident energy have been calibrated against site measurements.

The terrain shader now separates overhead cover from solar visibility where the cinematic canopy map exists. Combine overlapping solar masks by their minimum visibility. Apply the filtered return to sky irradiance separately. On daylight-enabled tree meshes and impostors use the existing woodland colour, normal and closure to approximate diffuse return. For botanical foliage use the existing shoot transmission to redistribute some intercepted light.

The first te52 image mostly recovered dark detail. The second design adds crown-scale orientation on top of the fine spray normals, using the offset from the stem on meshes and the reconstructed normal on fans. It fades away over 2–14 projected pixels to protect distant stability. The cinematic-only draft te52b was superseded before evaluation. The standard and cinematic paths share the directional response in te52c.

The tree contact decal now combines a small root core and a broader weak skirt. The core fades over 40–112 m. This reuses the tangent-plane decal and does not trace through uneven ground. The near shadow comparison uses the sun direction already in the projection. Reduce receiver bias on upward surfaces facing the light and tighten fractional coverage around 50%. Keep the four existing comparisons and revert smoothly to the wider bias with distance and grazing incidence. Check roofs and sloping ground for self-shadow.

## Alternatives and validation

Keeping the previous shader preserves its cost and the darkening of diffuse light. A new screen-space AO pass would require depth reconstruction, filtering and a separate motion stability budget. The selected approach adds arithmetic and a material uniform with no new render targets, passes or texture lookups. It cannot compute offscreen light transport or infer true contact behind missing proxy geometry.

Use [matched captures and timing](../m7-environment.md) separately. Require the existing native pacing checks, no shader errors and no new obvious contact separation, canopy holes or flashing. The wider backlog item remains open until sun, shade and low-sun calibration and multi-site checks are complete. Roll back the terrain canopy variable, sky plugin and canopy code together. Forest return and near shadow bias can be reverted independently.

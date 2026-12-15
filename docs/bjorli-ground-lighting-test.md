# Bjorli ground lighting A/B test

Audit: the environment creates Takram Beer shadow maps, but its composer only
contains RenderPass + CloudsEffect. The terrain uses MeshStandardMaterial with
custom fog; it did not consume atmosphereShadow or AerialPerspectiveEffect.

This Bjorli-only test samples the existing completed atmosphereShadow map in
terrain materials. It uses its world-space matrices and optical-depth encoding,
four taps per cascade, edge blending, and the cloud sphere's top intersection.
Only the matching sun directional light is attenuated; sky fill remains.
Cloud attenuation is mixed at 70% strength (at least 30% direct sunlight remains)
to avoid excessively dark patches over imagery with baked photographic shadows.
This is a restrained artistic calibration, not full physical relighting. No
extra cloud render, shadow-map resolution change or density change is introduced.
The previous completed frame's map is used to avoid a second cloud pass.

Controls:
- Ground cloud shadows: ON by default, OFF restores original sun lighting.
- Ground sun / sky balance: OFF by default. ON reduces terrain ambient/hemi
  irradiance to 82% and its emissive contribution to 35%. This is an experimental
  balance, not a full Takram photometric lighting conversion.
- Both OFF restores the previous terrain lighting (terrain relief is separate).

Only lit photographic terrain materials participate. Unlit distant terrain,
trees, buildings, aircraft, water and cloud materials are untouched. Camera
matching excludes mirror/probe captures so this A/B test does not recolour water
reflections. Imagery data, albedo, global exposure and cloud profiles are unchanged.
Low/performance cloud modes without maps display an unavailable message.

Current limitations: two cascades, existing 256px shadow resolution, one-frame
latency and no cloud shadows on trees/buildings yet. No measured FPS claim.
Browser check: corrected a directional-loop unrolling compilation failure;
terrain renders again and both toggles update independently. Unit test covers
shader hook/switch isolation. Full fixed-camera visual and GPU timing acceptance
remains necessary before expanding to other scenery.

Reference: installed @takram/three-clouds 0.7.6 CloudsEffect atmosphereShadow and
@takram/three-atmosphere aerialPerspectiveEffect.frag Beer-shadow decoding.

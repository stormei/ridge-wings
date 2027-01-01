# ADR 0024 · Screen-space ambient occlusion at scenery contacts

**Experimental · Rendering · 2027-01-01 · te53**. Follows [0023](0023-environment-light.md) under [backlog item 4](../BACKLOG.md). The local te52c build is the pre-change control. Both builds include working-tree changes beyond b4cfc8c4.

## Problem and alternatives

The [first M7 pass](../m7-environment.md) improves solar shadow contact but cannot see small intersections missing from the proxy meshes. Retaining it alone leaves these gaps. A normal buffer, a separate AO target, a blur pass and another history would add scene bandwidth, storage and motion handling on the M5. Instead, estimate the local visible horizon in two existing passes, depending on which camera owns the depth. The [lighting research](../research/LIGHTING_AND_SHADOWS.md) calls for limiting depth tests to nearby visible scenery.

## Implementation and assumptions

The shared screen-occlusion module reads eight neighbours in four opposed pairs. For reverse depth z and projection coefficients a, b, linear eye depth is b/(z+a). A neighbour at pixel offset r and reverse depth q has signed axial slope (q-z) times focal length in pixels divided by r(z+a). On a planar receiver the opposed slopes cancel. The sine of each horizon angle bounds its influence. Both sides share one separation weight. A sky or cockpit sentinel cancels the pair. Approximate axial separation fades over 0.38–1.65 m. Stable 2 px axial and 7 px by 7 px diagonal steps avoid temporal noise and rounded radius changes. The contact response is capped at 24% and fades at screen edges and from 48 to 110 m eye depth. These are artistic limits. Fixed offsets have a smaller world footprint close up and do not estimate offscreen blockers.

The AS 33 Me uses the existing scenery resolve before mixing history, at both standard and cinematic quality. Its separate foreground stays outside the effect. Turning off scenery TAA bypasses this route. Other flight aircraft use a separate AgX variant before exposure and optics. Babylon resolves the existing four-sample WebGPU depth into R32Float and the shader suppresses contact closer than 3 m, fading in to 6 m. This uses one native depth resolve pass on those aircraft. No additional geometry pass, colour history or render target was introduced. Unsupported sample counts and formats skip the effect. Check the internal texture binding and format after Babylon upgrades. No quality controls are reduced.

Contact darkens the reconstructed linear scene, including any visible reflections. It approximates the portion of indirect light lost locally, without material classification or a full global illumination solution. Foreground foliage silhouettes, transparent water, screen boundaries and fine features below one pixel are limitations. The forest material also separates the floor contribution from individual crown orientation and recovers overlapping occlusion on shaded foliage.

## Validation and rollback

Use [the measurements and limitations](../m7-occlusion.md). Require no shader errors, unchanged sky/planar reference values, bounded contact, and the existing native pacing checks. Use ssao=0 to isolate the contact effect on reload. To revert the full experiment restore both shader consumers, renderer routing and forest coefficients together. There are no persistent data migrations.

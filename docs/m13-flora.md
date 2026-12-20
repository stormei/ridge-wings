# M13 · Bjorli vegetation templates

The streamed ENLB viewer and flight use original procedural geometry based on the existing [plant templates](../src/scenery/vegetation/species.js). The local tree atlas and cutout masks remain unchanged. No imported assets or new survey data. The change applies in both standard and cinematic rendering. Set `scenery13=0` for the M12 comparison. The earlier `scenery12=0` and `forestRealism=0` controls also disable these changes. The vegetation stats field `detailedFlora` records this selection.

- Near foliage twists along each stem, varying the normal from the shaded base to the sunlit tip. The articulated centre shifts sideways across its arc. The geometry uses the existing x and z crown diameters and y plant height, with a separate stable random sequence for twig shaping. Trunk and limb vertices remain in place.
- The middle distance crown has longer hanging tips on its outermost lobes and more upright inner shoots. Shared vertices keep the envelope closed. The same palette across mesh and atlas levels gives spruce a cooler green, pine a warmer green and birch lighter spring foliage. The colours are artistic summer estimates.
- Standard heather has six secondary shoots. Five of each tuft's fifteen blades bend above the base. These forms use 60 triangles per heather and 25 per grass tuft, up from 48 and 15. Cinematic keeps its dedicated grass geometry. The first spruce remains at 1,280 near triangles and 92 middle triangles. There are no new draw groups or texture lookups.
- Individual leaves still use cutout textures. Far trees retain their earlier impostor geometry and the close plant count depends on the existing placement and density settings. This work changes neither the sampler nor the validity checks for ground and vegetation. Contact elevation, units, axes, atmosphere, aircraft and 120 Hz flight integration remain unchanged.

## Verification

```sh
node --test tests/m13-flora.test.mjs tests/m12-floor.test.mjs tests/m11-vegetation.test.mjs tests/*vegetation*.test.mjs tests/as33-flight.test.mjs tests/as33me-flight.test.mjs
```

All 84 checks passed. The new checks cover template determinism, finite positions, unit normals, unchanged branch and trunk vertices, index budgets, site scope and opt-outs. See the Grove and Canopy presets for close inspection. No endurance or frame pacing measurements were performed.

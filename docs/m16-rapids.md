# M16 local river shading

The [reflected channel shader](../src/rendering/babylon/bjorli-river.js) uses downstream direction, surface grade and bank distance for the local Bjorli reach. The existing M15 current shader is retained for regional reaches and the previous local mode. Both use fractional elapsed seconds supplied by the renderer for animation. Rendering never writes to JSBSim or the terrain contact model.

## Motion and optics

- The river builder supplies bank distance in three-metre units. The shader estimates relative depth over the first 10.5 m and feathers the strip over approximately 1.25 m at its margins. Visibility fades between 3.2 km and 5.5 km from the eye.
- The [M15 speed estimate](m15-river.md) sets the base flow. A stationary patch field increases local speed in chutes by up to 43%. Near the edges a curl field bends and occasionally reverses the slower current. Neither the patches nor the recirculation zones are mapped features.
- Procedural bars in world metres anchor the crest positions. Upstream samples at 0.72, 2.15 and 4.35 m supply a declining foam envelope downstream. Filaments and fine broken highlights move through this field using two offset backtraces with cosine blending. Sharper details fade with increasing pixel footprint.
- The normal perturbs the [shared landscape reflection](../src/rendering/babylon/river-reflection.js). A Fresnel response increases the reflected contribution near grazing angles. Shallows show a refracted gravel approximation. Foam covers some of the underlying reflection. Surface displacement, measured flow rates, submerged geometry and whitewater physics are outside this shader.

## Checks

```sh
node --test tests/m16-rapids.test.mjs tests/m15-river*.test.mjs tests/m13-river.test.mjs
```

All 19 headless checks passed during shader development. The M16 cases cover material selection, phase continuity on a scalar tracer and placement of stationary foam sources. The original exported M15 channel code matched the previous shader byte for byte. The NullEngine material checks do not compile WGSL. WebGPU and visual verification are separate.

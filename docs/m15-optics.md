# M15 · Inland lake optics

The ENLB WebGPU [lake functions](../src/rendering/babylon/lake-optics.js) calculate a normal and linear radiance for the water pass before atmospheric attenuation. They use the existing world coordinate system with east along x and south along z. In that frame the negative meteorological bearing supplied by the renderer produces southward motion in a northerly wind. The lighting call receives a reflected colour and a directional light transmission factor.

Four directional bands of noise have different lengths, speeds and angular offsets. Wind strength controls the slope scale and damps the short bands in calm air. Broad moving patches vary the slope response across the lake. The slope of the distance-to-bank field identifies the upwind bank by projecting its world-space gradient onto the downwind vector. Banks damp both directions within 45 m, with additional shelter downwind of land out to 88 m. This is a local approximation to sheltered water. At zero wind the normal stays vertical. It does not resolve upwind fetch, gusts from the flight solver, terrain shelter or wave displacement. Screen-space derivatives attenuate subpixel bands and fine gravel to limit shimmer. The sun glint broadens with roughness and the pixel footprint. Changing wind direction reorients the field directly.

The bed is a procedural gravel layer sampled along the refracted ray, using water index 1.333 and Schlick reflection. At normal incidence the nominal surface reflection coefficient is about 2.04% before user tuning. Estimated depth starts at 0.08 m and increases towards about 13 m across a cove-dependent shelf. Width scales with the shore setting and stays within 5–126 m so the 128 m field reaches full depth. The nominal red, green and blue extinction coefficients are 0.46, 0.22 and 0.255 per metre. The downward optical path blends the vertical diffuse estimate with the refracted direct sunlight path. This path and the refracted return path attenuate the gravel colour exponentially. The footprint at the refracted bed controls gravel filtering. The asymptotic tint changes with lake elevation using Bjorli's 583 m MSL scene origin. The rendered depth, gravel, optical coefficients and tint are artistic estimates. There is no surveyed bathymetry, underwater scene capture, displacement or aircraft contact change.

The existing wave size, speed, fine and coarse strength, roughness, absorption, shore width, body brightness, reflection and sun strength settings feed these functions. The water material remains opaque. Apparent transparency comes from transmitted bed light.

## Checks

```sh
node --test tests/m15-optics*.test.mjs tests/m12-banks.test.mjs tests/inland-water-quality.test.mjs
```

Eleven headless tests passed. These include coefficient checks, shader source checks and prior water regression tests. The integrated WebGPU checks are separate. Extended browser benchmarks remain paused.

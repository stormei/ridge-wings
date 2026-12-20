# M15 · Inland lake optics

The ENLB WebGPU [lake functions](../src/rendering/babylon/lake-optics.js) calculate a normal and linear radiance for the water pass before atmospheric attenuation. They use the existing world coordinate system with east along x and south along z. In that frame the negative meteorological bearing supplied by the renderer produces southward motion in a northerly wind. The lighting call receives a reflected colour and a directional light transmission factor.

Four directional bands of noise have different lengths, speeds and angular offsets. Wind strength controls the slope scale and damps the short bands in calm air. Broad moving patches vary the slope response across the lake. Distance from land reduces wave strength in the first 45 metres. This is a local approximation to sheltered water. It does not resolve upwind fetch, gusts from the flight solver, terrain shelter or wave displacement. Screen-space derivatives attenuate subpixel bands and fine gravel to limit shimmer. The sun glint broadens with roughness and the pixel footprint. Changing wind direction reorients the field directly.

The bed is a procedural gravel layer sampled along the refracted ray, using water index 1.333 and Schlick reflection. At normal incidence the nominal surface reflection coefficient is about 2.04% before user tuning. Estimated depth starts at 0.15 m and increases towards about 13 m over the configured shore width, modulated by low-frequency noise. The nominal red, green and blue extinction coefficients are 0.46, 0.22 and 0.255 per metre. An approximate downward and refracted return path attenuates the gravel colour exponentially. The asymptotic tint changes with lake elevation using Bjorli's 583 m MSL scene origin. The rendered depth, gravel, optical coefficients and tint are artistic estimates. There is no surveyed bathymetry, underwater scene capture, displacement or aircraft contact change.

The existing wave size, speed, fine and coarse strength, roughness, absorption, shore width, body brightness, reflection and sun strength settings feed these functions. The water material remains opaque. Apparent transparency comes from transmitted bed light.

## Checks

```sh
node --test tests/m15-optics.test.mjs tests/m12-banks.test.mjs tests/inland-water-quality.test.mjs
```

Nine headless tests passed. These include coefficient checks, shader source checks and prior water regression tests. The integrated WebGPU checks are separate. Extended browser benchmarks remain paused.

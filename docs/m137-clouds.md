# M137 — Clear cloud rays and atmospheric scattering

Baseline [M133](https://github.com/stormei/ridge-wings/commit/026d532f3750677de04d5437e3b3706d4696f61a).

A volume ray whose first active deck begins at or beyond the distance limit has no visible cloud segment. For a descending ray, a second crossing can only start later than the first. A missed or disabled deck has the limit as its sentinel. The new shader path returns before phase functions, blue noise and the integration loop. It leaves the aircraft sunlight write and every derivative in uniform control flow before the branch.

The reflected ray returns transparent black. The pilot ray returns the normal clear motion sample with full limit distance, camera velocity and zero shaft length. When a gap can still contain solar shafts, the pilot shader runs the original integration. Density, detail, weather, sample positions, light attenuation and history resolution stay unchanged.

Sky shading evaluates the solar footprint before branching. Below the lower-sky cutoff the ground backdrop has full weight. Where the marine or atmospheric horizon reaches exactly one, the horizon tint has full weight. These regions skip the two 3D scattering lookups and spectral conversion. The sun and aureole remain additive in both regions.

## Verification

Run from the repository root with Node 22.

```sh
node --test --test-concurrency=4 tests/babylon-{cloud-*,sky,directional-sky,pmrem,aerial-perspective}.test.mjs tests/m{36,37,38,39,40,43,47,48,49,50,51,52,53,57,59,60,61,65,87}-*.test.mjs tests/flight-atmosphere.test.mjs tests/m137-clouds.test.mjs
```

All 191 focused checks passed, including shell ordering, clear motion, scattering variants, cascade transforms and light history. They validate the math and generated source. Actual savings depend on camera angle, cloud cover and GPU branch behaviour. Use the integrated M140 browser results for visual and timing evidence.

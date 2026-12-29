# M86 · Shared flight rendering

## Frozen reference

The local annotated tag `m85-baseline` points to `cfc22fc2eae72a67312a2b60d8add068d047beb1`.
The [M85 manifest](../benchmarks/m85.json) pins the complete tracked tree, source, aircraft, public assets, lockfile and historical flight settings. The [M85 report](m85-rendering.md) records the previous measurements and their limitations. Remote imagery, browser caches, drivers and weather services are outside the Git snapshot.

## Runtime

The game supplies the resolved aircraft to the [Babylon renderer](../src/rendering/babylon/renderer.js). The [flight policy](../src/rendering/babylon/flight-policy.js) is evaluated once per renderer. Neither departure nor launch mode selects a backend. Standalone tools that omit the aircraft argument retain their lightweight configuration.

- All flights use uniform write caching, a bind group budget, static prop and forest retention, camera transition scheduling and terrain visibility by view. Forest compute requires adapter support, a compatible page layout, matching LOD parameters and supported views. Other pages draw directly. A view change clears previous indirect draw bindings.
- The AS 33 Me uses native deck, panel, material and submission paths at every departure, including when the aircraft parameter is omitted. The actual aircraft rig still determines whether the Me pass can be installed. Runway and cockpit preparation can start without an authored club group. Other aircraft retain their own materials and passes.
- All departures use the terrain demand queue, a 48 MiB decoded image cache, shared elevation reads, cancellation, mosaic reuse and serialized publication through the frame budget. Molde parent tiles stay pinned through cropping. [Terrain residency](../src/scenery/terrain/terrain-residency.js) requires matching full grids, constant shore alpha, compatible slope textures and unchanged site bindings. Otherwise the complete replacement mesh takes over.
- Local DEMs, imagery endpoints, weather, masks, water and authored materials remain geographic. The ENLB worker, predictive ring loader and transition shader still depend on its data layout. Other providers retain their request limits and ring selection. Bjorli runway contact shadows use the ENLB coordinate frame even when the flight began elsewhere.

M81 pacing is now on by default. The M85 Bjorli profile enabled it explicitly. The M85 crossing used the default settings of that build. Keep that distinction when interpreting historical comparisons. The canvas exposes the requested policy in `data-flight-policy`. Actual Me installation and indirect dispatch are reported separately by `data-me-submission` and `data-forest-indirect`. Existing comparison switches include `m75=0` through `m81=0`, `indirect=0`, `prewarm=0` and `terrainstream=0`.

## Scope and verification

The change preserves aircraft assets, flight dynamics, shader quality settings, texture resolution, antialiasing, vegetation density and LOD thresholds. Three.js still provides CPU scene data. M86 does not complete the Three.js removal.

Static review used `git rev-parse 'm85-baseline^{commit}'`, `git diff --check` and Node 22 `node --check` on the changed JavaScript modules. The focused checks in `node --test tests/m86-rendering.test.mjs`, production build, browser flights and profiling were skipped at the user's request to stop testing. The policy checks cover configuration only. Visual parity, frame pacing and memory behaviour remain unverified, particularly for cockpit transitions, reflected forests, coastal LOD changes and arrival at ENLB from Molde.

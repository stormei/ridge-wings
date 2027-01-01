# Flightline simulator development

## Architecture

See [the repository map](README.md#where-to-find-the-code) for the current module layout.

- Flightline is a browser simulator using JavaScript ES modules, Vite, and Babylon.js on WebGPU. The [flight renderer](src/rendering/babylon) uses native Babylon resources and project-owned scene data. See the [migration notes](docs/babylon-webgpu.md) and [dependency audit](docs/m104-dependencies.md). `index.html` loads `src/app/bootstrap.js`, which routes to the landing page, flight planner, or `src/app/game.js`. The game coordinates input, flight state, rendering, and instruments. `src/app/environment.js` and the terrain, weather, and water modules own scenery and atmospheric rendering. `src/scenery/water/` includes TypeScript modules with a separate type check.
- `src/app/game.js` loads `@0x62/jsbsim-wasm`, fetches flight-model XML from `public/jsbsim-data/`, writes it into the WASM filesystem, and advances the flight model at 120 Hz. Cinematic flights have a separate integration in `src/showcase/showcase-flight-runtime.js` and `src/showcase/showcase-flight-dynamics.js`.
- Both AS 33 variants use `public/jsbsim-data/aircraft/as33/as33.xml` as their base flight model. `src/app/game.js` holds the aircraft presets. `aircraft/as33-me/drive.js` supplies the Me variant's XML adjustments and electric drive. Viewer and model code lives in `aircraft/as33/` and `aircraft/as33-me/`.

## Rendering engineering

- Follow the [rendering standards](docs/engineering/RENDERING_STANDARDS.md) as the source of truth for rendering work. Read the relevant [research](docs/engineering/research/REFERENCE_INDEX.md) before substantial changes. Prefer physically based, GPU-efficient designs and preserve established architecture unless evidence justifies a change.
- Measure the baseline before optimizing. Validate [visual quality](docs/engineering/VISUAL_QUALITY_CRITERIA.md) and [performance](docs/engineering/PERFORMANCE_BUDGET.md) on matched scenarios. The 16 GB MacBook Air M5 is the primary reference. Record untested hardware and missed targets. Avoid unsupported MSFS parity claims.
- Update the engineering notes, results and limitations before closing the task. Record significant architecture decisions in an ADR.

## Coding and documentation

- Reuse existing modules and keep changes focused. Preserve browser entry points, aircraft IDs, asset paths, and runtime behavior outside the requested scope. Use the existing Node and Vite tooling and keep dependencies minimal.
- Keep physics code testable without rendering. When crossing the JSBSim boundary, check property names, units, coordinate axes, control signs, and fixed timestep. Change aircraft assets or flight dynamics only when the task calls for it.
- Record changed behavior, verification commands, model assumptions, and known limits in the relevant `docs/` note. Keep source provenance and licenses current in `ATTRIBUTION.md` for imported or derived assets.

## Development and testing

- Use Node 22.12+ on the Node 22 line and `npm ci` for a fresh install from `package-lock.json`. Run `npm run dev` for Vite at `http://127.0.0.1:4173` and `npm run build` to verify production bundling.
- Run the affected checks in `tests/` with `node --test`. The headless WASM checks use the same SDK as the browser and run without a separate native JSBSim installation.
  - AS 33 Es and Me flight checks — `node --test tests/as33-flight.test.mjs tests/as33me-flight.test.mjs`.
  - AS 33 Es glide polar — `node scripts/as33-glide-polar.mjs`. See [the baseline](docs/as33-glide-baseline.md) for the configuration and manufacturer comparison.
  - LS8 regression tests and flight audit — `npm run test:ls8` and `npm run audit:ls8`.
  - Water type and regression checks — `npm run typecheck:water` and `npm run test:water`.
- Check script outputs before running broad suites or audits. Some write reports. For visual changes, use the relevant Vite preview and report what was exercised in the browser.

## Git safety

- Check the branch, status, and relevant diffs before and after editing. Preserve existing tracked and untracked work. Use path-specific staging when asked to commit, and review the staged diff first.
- Keep local reference previews, credentials, caches, and generated reports out of commits unless the task explicitly calls for the relevant artifact. Check ignore rules for new reference paths. Get explicit authorization before destructive Git operations, pushes, or history rewrites.

## Aircraft model evaluation preference

After updating an aircraft model, refresh its interactive local evaluation viewer and open it in the Codex webview for the user. Include orbit, zoom, and useful exterior/detail views. Use the webview as the primary evaluation surface; still images may supplement it.

For the current Discus reconstruction, use `/aircraft/discus2c-rebuild/view.html` on the local Vite server. The viewer loads `aircraft/discus2c-rebuild/discus2c-rebuilt.glb`; export the latest Blender model before evaluation.

For imported-versus-rebuilt Discus comparisons, open `/aircraft/discus2c-rebuild/compare.html`. Keep both models at native scale with a shared coordinate origin, synchronized orbit/zoom/pan, and identical lighting. The imported preview stays under the ignored `reference-only/` directory.

For photo-guided aircraft geometry, cockpit hardware, or material refinement, use [the aircraft visual refinement workflow](skills/aircraft-visual-refinement/SKILL.md).

Make aircraft geometry, material, UV, texture and animation fixes in the variant’s Blender master first. For the AS 33 Me use `aircraft/as33-me/AS33-Me-electric.blend`. Export the affected game assets from the master and verify the viewer and simulator. A runtime patch or standalone detail file alone is incomplete.

## Simulator foundation

- For multi-agent foundation work, give each implementer a bounded file set and assign verification to a separate agent. Check the live agent roster and collect actual results before reporting completion.
- The lead architect owns cross-module contracts and decisions. Rendering owns Babylon and GPU resources, terrain owns streaming and LOD, simulation owns fixed-step and geospatial queries, and QA/performance owns independent measurements. See `.codex/agents/` for specialist definitions. Assign one editor for shared files such as `game.js`.
- Use the existing AS 33 Me at Bjorli for foundation work. Freeze aircraft visuals and validated flight parameters. Record hardware, resolution, settings, browser and measured versus estimated values. See the [engineering report](docs/foundation-engineering.md).
- Compare changes with the [M0 baseline](docs/simulator-foundation.md). Run `npm run test:foundation` for the focused headless checks and add `-- --webgpu` for production flight verification. Report skipped checks separately.
- For Bjorli terrain and soaring changes, distinguish contact elevation from atmospheric relief. See [M2 verification](docs/m2-regional.md) for the pinned offline audit, JSBSim glide, live crossing and cockpit replay. Keep raw provider tiles, builds and captures in ignored local storage.
- For imported wind, terrain contrast or tile lifetime changes, see [M3 verification](docs/m3-realism.md). Use `node scripts/m3-verify.mjs` for the archived comparisons. Keep controlled fixture measurements separate from live imagery runs.
- See [M4 endurance and validation](docs/m4-validation.md) for controlled cache pressure, canopy isolation, bind-group retention and regional wind dropout checks. Rerun the Babylon cache verification when upgrading the engine.
- See [M5 validation](docs/m5-validation.md) for deterministic terrain admission, the timed cockpit replay and the withheld Norwegian soundings. Keep simulated scheduling results separate from observed browser timing.
- See [M6 validation](docs/m6-validation.md) for the shadow mesh retention check, atlas scheduling tradeoffs and uninterrupted WebGPU protocol. Keep heap snapshot runs separate from continuous motion.
- See [M7 validation](docs/m7-validation.md) for opt-in GPU timestamps and adaptive terrain preparation. Keep latency probes separate from normal frame-rate comparisons.
- See [M8 validation](docs/m8-validation.md) for terrain bounds reuse, pipeline preparation and cache-controlled crossings. Keep object profiles out of normal timing comparisons.
- See [M9 validation](docs/m9-validation.md) for the fixed Bjorli return window and memory checks. Keep latency traces, paused collection and uninterrupted timing separate. Record laptop lid and power state.
- See [M11 terrain and vegetation](docs/m11-validation.md) for the Bjorli geography audit, scenery viewer and short matched WebGPU captures. Keep visual comparisons separate from endurance and frame-rate measurements.
- See [M12 landscape integration](docs/m12-validation.md) for local ground scans, settlement detail, water masks and the M11 comparison switch. Keep the AS 33 Me frozen and report short scenery inspections separately from performance runs.
- See [M13 photographic fidelity](docs/m13-validation.md) for matched Bjorli views, standard ridge lighting, vegetation templates and channel geometry. Inspect image content as well as idle counters after large camera jumps.
- See [M14 cross-country scenery](docs/m14-validation.md) for the moving ENLB elevation, NVE water and land-cover packs. Use the headless route audit for coverage and the Upland inspection for remote water. Distinguish settled replay from uninterrupted browser flight.
- See [M15 lake and river rendering](docs/m15-validation.md) for the reflection camera, ELVIS currents, shoreline field, wind controls and matched M14 comparisons. Keep static water checks separate from flight timing.

# M104 native flight and dependency audit

The flight scene, aircraft hierarchy, launch pages, inspection tools and tests now run without installing Three.js, its types, the Takram packages or postprocessing. The reference for this final migration is `e33ba1fc`. The earlier M95 measurement is from `c45bc2c9`.

| Direct Three.js importers | M95 | Before final migration | M104 |
| --- | ---: | ---: | ---: |
| Reachable from `src/app/game.js` | 155 | 54 | 0 |
| JavaScript and TypeScript modules under src and aircraft | 226 | 113 | 0 |
| Babylon renderer | 0 | 0 | 0 |

The strict check scans tracked and untracked source files, HTML and Vite configuration, manifest entries, the lockfile graph and Vite's production module IDs. It follows static and lazy chunks for each entry. The clean production build had zero matching packages, edges or chunks across 11 entry points. The source graph checks literal imports, re-exports, worker URLs and lazy imports. It cannot analyze arbitrary URLs assembled at runtime.

## Ownership and compatibility

- [Aircraft](m104-as33-native.md) use Babylon TransformNodes for their local and world poses. The glTF reader retains indexed streams, normalized attributes, material and image ownership, rig bindings, morphs and the selected animation channels. It targets the assets in this simulator. The Me submits rigid fittings and panel batches while preserving the original interactive parts.
- [Secondary aircraft](m104-secondary.md) and inspection pages use the same right-handed coordinate convention. Aircraft IDs, authored GLBs, flight-model XML, control calibration and the 120 Hz JSBSim integration are unchanged.
- The flight world keeps absolute geographic coordinates. Babylon cameras, light inputs and task guides feed the renderer, which rebases the cockpit pass. The weather configuration copies the public sun coordinates explicitly because spreading a Babylon vector loses its x, y and z accessors. The unchanged M66 reference checks the resulting air, moisture and cloud field digests.
- [Regional scenery and previews](m104-scenery.md) share native transforms and resources. The standalone FFT comparison lab uses Babylon WebGL2 for its GLSL variants. Gameplay uses WebGPU.
- Archived DFG coefficients, atmosphere tables, field exports, shader excerpts and reference samples retain their [attribution and notices](../ATTRIBUTION.md). Tests compare native results to frozen data in place of executing the retired packages. The cloud field utility checks or restores archived bytes. Generating new weather fields would require a separate authoring implementation.

## Reproduction

Use Node 22.23.5 from the repository root.

```sh
npm ci
node scripts/audit-three.mjs --require-zero
npm run build
node --test --test-concurrency=6 tests/*.test.mjs
npm run test:foundation
npm run typecheck:water
npm run test:water
```

The full Node suite passed 2,124 tests with zero skips. The 653 foundation checks and 42 water tests passed, as did the separate water type check. These groups overlap. The build used an ignored output directory. No generated captures or reports are required for the test suite.

The tests now inspect the extracted runway builder at Aubenasson, the existing private Discus route policy and the unified M51 switch at Molde. For older optics and atmospheric checks, archived reference vectors, shader anchors and geometric measurements replace the retired package implementations. The comparison tools and their limits are listed in the linked reports.

## Visual checks

Chrome WebGPU at 1280 × 800 loaded the AS 33 Me at Bjorli before and after migration. The chase, cockpit, resumed flight, flap and gear checks matched recorded telemetry with zero browser errors. This included 84 rigid groups, 285 panel parts, 65 controls and the same aircraft registration. The hangar, clubhouse and community assets loaded. Across the two clean-install captures, mean absolute RGB channel differences in frozen cockpit crops on a 0–255 scale were 0.02–0.09 for the panel, 0.03–0.18 for gauges, 0.41–0.44 for the radio, 0.12–0.91 for the canopy and 0.35–1.05 for the mirror. The final run after correcting the weather input measured 0.02 for the panel. Live frames differ in simulation time. Those views were inspected for motion and visible regressions.

The Es cockpit, Molde flight and additional viewers are covered in the linked reports. The private imported Discus comparison requires its local reference assets. The old M18 freeze still detects subsequent aircraft changes. Its coastal checks passed separately. These inspections do not establish pixel identity across every aircraft and lighting condition. No endurance or frame-rate comparison was run.

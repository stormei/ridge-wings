# M76 rendering review and Three.js retirement plan

**Decision proposed:** keep Babylon WebGPU and the custom WGSL passes. Give Babylon sole ownership of render objects and GPU resources. Keep simulation, geographic data and streaming independent of either scene graph. Remove Three.js throughout the repository, including development dependencies, tests and offline tools. This review changes no flight code.

## Evidence from production

The [flight renderer](../src/rendering/babylon/renderer.js) calls `root.updateMatrixWorld()`, synchronizes cameras, traverses visible Three objects and builds pass lists before `scene.render(false)`. Babylon already owns the GPU draws. The cost to target is repeatedly discovering changes and converting objects. Much of the current geometry is already resident. The renderer still needs visibility, animation, world transforms and pass membership after migration.

[The M76 measurements](m76-rendering.md) give context for final approach. Warm back-to-back M75 and M76 achieved 38.95 and 43.06 FPS. M76 averaged roughly 23.2 ms between frames against a 16.67 ms budget. In the separate CPU profile, median polled rolling means were 2.77 ms for object sync and 8.53 ms for Babylon scene rendering. These scopes include useful work and their timings cannot predict FPS after migration. All ten reflection samples in the graphics run exceeded budget. Reducing reflection and main-pass GPU work remains a separate task. There is no measured basis for attributing M76's memory increase to Three.js.

## Repository audit

The [audit](../scripts/audit-three.mjs) found **575 files** with literal imports, configured dependencies or package paths among 1,426 JS, TS and HTML files. Each file is counted once. Some tools and tests use package strings inside fixtures. This is a review inventory, not an estimate of rewrite effort.

| Area | Files | Main migration concern |
|---|---:|---|
| src/scenery | 100 | Terrain rings, forest pages, water, textures and builders |
| src/aircraft and aircraft | 57 + 50 | GLB loading, controls, materials, animation, inspection pages |
| src/rendering | 38 | Includes 23 inside the Babylon directory |
| src/flight | 17 | Camera, picking, visual systems and aerotow math |
| src/showcase | 17 | Cinematic cameras, animation and scenery |
| src/ui | 16 | Instruments, previews and tools |
| src/atmosphere and src/app | 4 + 2 | Weather inputs, scene and asset setup |
| scripts and Vite config | 20 + 1 | Asset preparation, analysis, benchmarks, prebundling |
| tests | 253 | Fixtures, reference loaders, behavioral assertions |

Five root packages need removal. The lockfile resolves `three@0.185.1`, `@types/three@0.186.0`, `@takram/three-atmosphere@0.19.1`, `@takram/three-clouds@0.7.6` and `postprocessing@6.39.4`, plus transitive `@takram/three-geospatial@0.9.1` and `@react-three/fiber@9.7.0`. The last is present in the install graph. Its presence there does not imply that React renders the flight.

The Vite production graph and local Chrome request list agreed on seven relevant chunks loaded in the AS 33 Me flight. Five contained only modules from this family (Three core, geometry utilities, GLTFLoader and skeleton helpers, OrbitControls and UTIF). Together they measured 853,483 bytes or 227,576 bytes compressed separately with Node gzip. The other two were mixed sky and Eurofox chunks. Their full sizes would overstate the dependency footprint. These figures describe emitted code, not measured transfer or achievable savings. Audit the lazy game module separately from the landing page. Check why controls and other aircraft helpers are loaded before selection-specific code needs them.

## Live object inventory

[The local diagnostic](../scripts/audit-three-flight.mjs) used Chrome 159.0.8154.113 at 1440 × 900 and the M76 Bjorli AS 33 Me production preview, M66 clouds, AC-powered Apple M5 with 16 GiB. It sampled startup and chase view about 6.8 seconds into assisted final. Counts varied slightly between runs. The diagnostic reset emitted a launch-trim nonconvergence warning at 58 kt. It completed without a page exception. This review did not change physics or evaluate trim.

| Snapshot | Startup | Final |
|---|---:|---:|
| Three nodes | 3,024 | 3,110 |
| Visible by hierarchy | 2,427 | 2,482 |
| With geometry and material | 2,063 | 2,120 |
| Of those, aircraft foreground | 1,421 | 1,455 |
| Bridge entries including retained resources | 1,287 | 1,216 |
| Visible bridge meshes | 837 | 987 |
| Babylon meshes including auxiliary passes | 1,448 | 1,384 |

In a separate 120-frame window after each snapshot the diagnostic wrapped the existing `syncObject` call for objects with geometry and material. The snapshots are taken between frames. Visibility changes during rendering, and the measured calls include early returns. None of the counts measures GPU draw calls.

| Group | Startup ms/frame | Final ms/frame | Final share of sampled calls by time |
|---|---:|---:|---:|
| Aircraft foreground | 1.43 | 1.75 | 63.8% |
| Forest LOD and shadow pages | 0.14 | 0.18 | 6.6% |
| Rigid airfield props | 0.11 | 0.13 | 4.6% |
| Compact terrain | 0.07 | 0.08 | 2.9% |
| Other | 0.58 | 0.60 | 22.0% |

These are rough CPU wall intervals. Timing each object introduces overhead and timer quantization. The probe omits traversal, transforms outside the function and GPU execution. Do not combine it with uninterrupted FPS measurements or assume all 1.75 ms will disappear.

## Proposed architecture

- **Simulation** owns JSBSim at 120 Hz and the airfield coordinate frame. Publish pose, control deflections and instrument values as plain data. Preserve double precision until subtraction of the local origin. Keep east/up/south, right-handed rotations, reverse depth and projection jitter explicit. Separate mutable vector conventions with parity tests before migrating aerotow and cameras.
- **Assets** use one Babylon-native loading path per asset. Evaluate a version-matched Babylon glTF loader against an offline conversion of the same rigid assembly. Prefer the loader if it preserves the project's custom attributes. Keep original GLBs and Blender masters unchanged. Map persistent part IDs to node handles, pivots, material slots, visibility groups and interaction targets at load time. Preserve extra UV sets, normalized attributes, material sides, transmission, color spaces and custom daylight fields.
- **Renderer** registers static geometry once and updates explicit transform, visibility, material and buffer revisions. Maintain independent camera and pass membership for landscape, cockpit depth and color, sun, water, canopy probe and motor mirror. Reuse the current batching, temporal reconstruction and WebGPU shaders. Retire each old owner on cutover. Avoid a permanent Object3D compatibility layer or recreating a second general-purpose scene graph.
- **Scenery** publishes page IDs, typed vertex/index arrays, bounds, revisions, dirty ranges and release events. Babylon owns GPU lifetimes. Reuse M76's stable indirect compaction, direct fallback and main/reflected view union. Isolate private encoder access and test it on engine upgrades. Keep contact heights and atmospheric relief independent from visible LOD.
- **Weather and water** retain the validated WGSL and legally reusable assets with attribution. Replace the [Takram CPU integration](../src/rendering/babylon/takram.js), cascades and cloud defaults with numeric tables and independent sampling. Verify LUT provenance and redistribution terms before moving or regenerating files under project control. Replace Three texture wrappers and WebGL-specific material hooks in the water tools. Compare sun, sky irradiance, horizon, wind, reflections and shoreline before removing the packages.

## Proposed milestones and exit checks

| Stage | Work | Evidence required to move on |
|---|---|---|
| M77 | Load one rigid AS 33 Me assembly directly into Babylon. Use a switch for comparisons and ensure only one path draws each part. Cache bindings and stop visiting the migrated leaves in the Three render tree. | Matching part inventory, transforms, shading, depth, shadows and cockpit/exterior images. Report bridge calls removed, startup time, CPU and memory deltas. |
| M78 | Complete the Me foreground, including animated controls, skins, morphs, wing flex, canopy and instrument picking. Replace Three camera math and raycasting. | Replay controls, switch targets, glass, mirror and camera changes. Compare deformed vertices, normals, picking hits and origin precision. Preserve the Es and Me flight tests and glide baseline. |
| M79 | Transfer airfield, terrain, forest, roads, buildings and water geometry to native resources. | No Three node creation for migrated pages. Exercise rebases, LOD crossings, buffer updates, reflection-only objects, eviction and return flights. Check memory plateaus and resource disposal. |
| M80 | Remove Three and Takram runtime dependencies from sky, lighting, clouds and water. Split aircraft and inspection imports so unrelated features cannot pull Three into Bjorli. | Zero Three-family modules loaded in a real Bjorli flight including camera changes, weather and restart. Verify lighting, water, motion and timed profiling against M76. |
| M81 | Migrate remaining aircraft, showcase routes, scenery locations, standalone viewers, inspectors and offline asset tools. Port tests alongside each subsystem and remove remaining reference loaders. | All Vite entries, lazy routes and workers checked. No legacy bridge, aliases, copied Three runtime, CDN imports or test-only install. Preserve licenses and independent reference fixtures. |
| M82 | Remove five root package declarations, Vite prebundling and remaining package asset paths. Regenerate lockfile and verify a clean installation. | Strict audit passes, npm dependency tree clean, production and development entry points work, headless and live validation pass. Repeat endurance and M74 performance series. |

**Measurement gates.** Freeze the M76 production bundle and record its asset and code revisions before migration. At each cutover run the affected headless tests and matched visual replay. Compare the same camera, weather, terrain readiness and quality tiers. Include moving sequences, reflection-only trees and animated cockpit details. Run paired warm production flights in alternating order with AC, lid and thermal state logged. Use at least three pairs for a performance decision. Report median FPS, p95/p99 gaps, frames over 50 ms, CPU stages, graphics timestamps, queue writes, post-GC heap and RSS. Investigate regressions beyond observed run variation before promoting a path. Keep fixed-quality visual checks separate from the adaptive eight-flight M74 series. Preserve the M73 and M75 reports for context.

## Reproduce

Use Node 22.12+ on the 22 line. From the repository root with dependencies installed, run the following. The audit builds in memory. The live probe expects a matching production server on loopback as described in [M76](m76-rendering.md). It instruments the local Playwright response only. Retire the temporary probe when the bridge disappears.

```sh
mkdir -p tmp
node scripts/audit-three.mjs > tmp/m76-three.json
npm ls three --all
node scripts/audit-three-flight.mjs http://127.0.0.1:4277/ > tmp/m76-three-groups.json
node scripts/audit-three.mjs --source-only
node scripts/audit-three.mjs --require-zero
```

The strict command intentionally exits 1 on M76. The audit scans literal module references, selected package paths, Vite configuration, manifest, lockfile and main Vite build output. Constructed imports, aliases, bundled worker internals, copied code and remote URLs need separate review. A clean source scan alone cannot establish a complete exit. The audit uses existing tools and adds no dependencies.

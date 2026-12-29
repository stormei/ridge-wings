# M104 dependency audit and AS 33 Me rigid submission

The zero-dependency exit check remains open. Removing Three.js from the manifest now breaks flight loading. The baseline is M95 at `c45bc2c9`.

## Changes

The active Me path no longer attaches temporary merged meshes, hides original parts or builds a second WebGL scene for cockpit lighting. Babylon owns the rigid buffers, colour submission, shadow and motor mirror draws. Rigid fittings use the same packed geometry builder as the instrument panel. A moving control, changed vertex stream, visibility, lighting flag or layer mismatch returns the group to individual draws. The detached native panel retains its own picking and pose updates. Original Three.js reference batches and PCF casters live in test fixtures.

The environment now uses Babylon vectors and linear colour interpolation for weather, aircraft sunlight and the glass viewport. The binary atmosphere tables are local with attribution. The older Takram sky pass is a reference fixture. No Takram JavaScript or postprocessing package was present in the Vite production chunks.

## Measured dependency boundary

| Direct Three.js importers | M95 | Current |
| --- | ---: | ---: |
| Reachable from src/app/game.js | 155 | 54 |
| JS and TS modules under src and aircraft | 226 | 113 |
| src/rendering/babylon | 0 | 0 |

The source audit follows literal relative imports, exports, lazy imports and worker URLs. It counts each file once and excludes type-only imports. The wider package audit separately checks HTML, scripts, tests, config and the lockfile. The production graph checks emitted modules, including static and lazy chunks. None of these counts measure bytes saved, frame time or live object count.

- The main flight graph still uses Three core, the module build, GLTFLoader, SkeletonUtils, BufferGeometryUtils, SimplifyModifier, ConvexHull and ConvexGeometry. Aircraft inspection also uses OrbitControls. No Three-family chunks were reachable from the analysis, vegetation or cloud entries, including their lazy imports.
- Of the 54 flight files, 41 are under aircraft directories. Eight are cockpit rendering helpers. The other five are game orchestration, aerotow, yaw string, arrival scenery and vessels. The active aircraft still depend on the imported object hierarchy, custom materials and control bindings.
- The next migration needs a native model hierarchy with stable node lookup, skinning and material ownership for the player aircraft. Finish the source camera and scene traversal in game.js and the remaining aircraft, cockpit, arrival and vessel consumers before removing the runtime package. Other viewers, labs, tools and comparison tests need replacement before removing development packages. The strict check includes those paths.

## Verification

Use Node 22.23.5. Generated builds, screenshots and reports stayed in ignored local storage.

```sh
node --test tests/{m104-*,m77-deck,m78-panel,m79-submission,as33me-v1-rendering}.test.mjs
npm run test:foundation
npm run build
node scripts/audit-three.mjs --source-only
node scripts/audit-three.mjs --require-zero
```

The 23 focused tests and all 653 foundation tests passed. The production build passed. The strict audit exited 1 because source, package and production dependencies remain. For baseline counts, apply the same sourceGraph and threeImporters functions to the M95 src and aircraft JS, MJS and TS trees.

The AS 33 Me at Bjorli in Chrome WebGPU at 1280 × 800 reported 84 rigid groups in chase and cockpit. The map, radio, mirror, canopy and airframe were visually compared with M95. Flaps changed from 4 to 5 and gear travel reached 0.993. No page or GPU errors occurred in this check. This was a short inspection. No endurance, performance or pixel-level parity claim is made. The separate Discus 2c launcher test still expects a selection unavailable at M95.

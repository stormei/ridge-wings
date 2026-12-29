# M106 Babylon draw submission and resource ownership

The frozen [M105](m105-scene.md) reference is `7e3c21850c0e41c25bb8e9542671a6c9cfdf19f2`. The comparison uses its retained production build. All generated builds and captures stay under ignored local storage.

## Scope and invariants

- Scene and aircraft submissions share a material slot resolver. It caches the first occurrence of each source in an authored material array, checks the layout on each draw, and resolves each distinct source once per object. This keeps overrides, video or canvas revisions, lighting and visibility live. Switching back to one material retires the Babylon MultiMaterial wrapper and keeps borrowed child materials alive.
- Optimized AS 33 Me rigid shadow and eye-depth batches compact identical float32 position triples after any aircraft-local transform. Remapping retains triangle order, winding, draw ranges and every indexed coordinate. A compacted stream can use 16-bit indices when it has at most 65,534 vertices. Colour passes retain all seams, normals, daylight channels and UVs. Skinning, wing bending, morphs and alpha cutouts keep their existing paths.
- Within a scene, identical final position buffers can share Babylon storage across passes. Each geometry owns its own vertex view. Babylon releases the underlying buffer on the last view. Only shadow batches with identical culling share a material. The eye shader remains the temporal pass's property.
- Each pass retains an independent mutable index buffer. A shortened draw can re-expand without a GPU upload when its original indices are still present. Overwritten spans still upload with WebGPU alignment.
- Compaction needs a temporary hash table and remap at batch creation. Changed index offsets require comparison against the current CPU selection. These are CPU costs. No changes were made to shaders, target sizes, scenery quality, aircraft assets or flight dynamics.

## Controlled checks

Run `node scripts/m106-submission.mjs` with Node 22.23.5 and Babylon 9.40.0. Copy this script to the same path in the M105 checkout to reproduce the baseline. The NullEngine workload uses 96 box fittings, two shadow lists and an eye list. Over 120 changes the lists alternate between full and shorter prefixes. A mock counts WebGPU upload calls and byte lengths. These counts describe this specific visibility pattern.

| Resource or event | M105 | M106 |
| --- | ---: | ---: |
| Position buffers | 3 | 1 |
| Rigid shadow materials | 2 | 1 |
| Independent index buffers | 3 | 3 |
| Index uploads after creation | 180 | 0 |
| Index bytes submitted after creation | 311,040 | 0 |

The regression suite also overwrites the middle of a selection before restoring it, checks reference counts and cross-scene isolation, and compares each indexed position bit for bit across a 70,000-vertex fixture and a batch crossing the 16-bit threshold.

```sh
node --test tests/m106-submission.test.mjs
node --test --test-concurrency=6 tests/*.test.mjs
npm run test:foundation
npm run build -- --outDir tmp/m106/final
```

The production build passed. The full suite passed 2,132 tests with zero skips. The overlapping foundation checks passed 653 tests.

## Short production flight comparison

Apple M5, macOS arm64, headless Chrome 159.0.8154.113 WebGPU, 1280 × 800 at DPR 1 and default quality. Use the [M105 protocol](m105-scene.md) at `/?location=bjorli&aircraft=as33me&passprofile=1`. Start free flight, switch to cockpit with C at frame 420, operate gear and propulsion with G and E at 660, and inspect at 900. The table uses cumulative CPU means in milliseconds from the final sequential pair with other tests idle. Draws are individual checkpoint samples.

| Checkpoint | Scene render M105 → M106 | Object sync | Lists and eviction | Draws |
| --- | ---: | ---: | ---: | ---: |
| Chase 420 | 10.54 → 10.44 | 2.22 → 2.26 | 0.21 → 0.24 | 822 → 826 |
| Cockpit 660 | 8.77 → 8.68 | 1.95 → 1.96 | 0.21 → 0.22 | 625 → 625 |
| Controls 900 | 7.84 → 7.78 | 1.79 → 1.79 | 0.20 → 0.21 | 727 → 726 |

The change in scene render time is small. Streaming and simulation timing vary. A separate M106 check overlapping foundation tests recorded 8.99 ms at 900 and is excluded from the idle pair. These runs do not establish an FPS gain, GPU time change or endurance behavior.

At frame 900, M106's optional `flightPasses.depthResources` counters recorded 32 packed depth bindings and two shadow material creations. The same submitted geometry would require 5,096,748 bytes of uncompressed position streams. Compaction removed 1,287,012 bytes, sharing avoided another 11,232 and the renderer created 3,798,504 bytes, a 25.5% reduction. This comparison uses the input and output of M106 for the same batches. It counts cumulative position bytes only and excludes indices, textures, driver overhead and resource retirement. M105 did not expose these counters.

The Bjorli captures showed consistent wings, panel, pilot, canopy and mirror in chase and cockpit. Both versions reported 84 groups and 65 controls, deployed the gear and extended the motor. Molde M106 also passed the camera and control sequence. No browser errors or visible regressions were observed in these checks. Live weather streaks and attitude vary between captures. No pixel equality claim or long endurance test.

# M105 native scene updates

The frozen M104 reference is `453a57b36873564e59894e7c19556e218d46cde4`. The reference production build and the first three benchmark runs used that clean source tree plus the standalone benchmark. Both production builds and captures live in ignored local storage. The [M104 aircraft](m104-as33-native.md) and [dependency](m104-dependencies.md) checks remain applicable.

## Scope

- FlightPart tracks the last unrounded position, rotation quaternion and scale, plus the parent's world revision. A change invalidates the descendant world poses. Reparenting and binding a skin explicitly invalidate the affected node. On-demand parent updates and the normal tree traversal both run parent first. Babylon computes each changed world matrix without forcing another walk up the tree. Manual pilot joints still use decomposed transforms. Local-only reads can change the cached local matrix, so its Babylon update flag is tracked separately.
- Rigid children keep their local transforms as the aircraft moves. Their absolute matrices still move for interaction, skinning, reflections and shadows. This costs ten double values per FlightPart plus the typed array and revision metadata. The code assumes the existing FlightPart contract of mutable TRS vectors, a fixed quaternion object, and hierarchy changes via attach and remove.
- Existing persistent Babylon draw records now compare the rebased matrix directly. A change of cockpit origin invalidates the draw even when the aircraft is still. The absolute pose stays intact. This removes a per-draw scratch array and avoids refreezing unchanged panel meshes.
- Rigid fittings validate pose and streams in one walk. Resident geometry still checks stream identity and version. Observed pass lists skip unchanged slots and maintain order across visibility changes. Dynamic material checks remain live for displays, lighting and animation.
- No changes to JSBSim, aircraft assets, scenery, LOD, render resolution, shaders or quality settings.

## Isolated CPU measurements

Apple M5, Node 22.23.5, Babylon 9.40.0 NullEngine with high precision matrices. Run `node scripts/m105-scene.mjs` three times in each tree, copying that script into the baseline tree. Each process loads the Me airframe, fitted pilot and wing flex with stub image decoding. The aircraft moves and banks with animated controls. After 200 warmup iterations the probe measures 1,000 traversals. The timed region excludes control animation, full renderer synchronization, culling, WebGPU and display timing. Both builds reported 84 fitting groups, 285 panel parts and 1,591,200 visits including warmup.

| Median of three run statistics, ms | M104 | M105 |
| --- | ---: | ---: |
| Transform p95 | 0.2929 | 0.1741 |
| Rigid preparation and panel traversal p95 | 0.0504 | 0.0588 |
| Combined p50 | 0.3225 | 0.1997 |
| Combined p95 | 0.3408 | 0.2346 |
| Combined p99 | 0.3557 | 0.3337 |

Combined p95 improved by 31%. The individual combined p95 values were 0.3408, 0.3407, 0.3942 ms and 0.2346, 0.2781, 0.2203 ms respectively. List preparation alone was slightly slower. The combined percentiles are computed from paired per-iteration timings.

## Reproduction

```sh
node --test tests/m105-scene.test.mjs tests/as33-native.test.mjs
npm run test:foundation
node --test --test-concurrency=6 tests/*.test.mjs
npm run build -- --outDir tmp/m105/final
```

The production build passed. The full Node suite passed 2,127 checks with zero skips. The overlapping foundation suite passed 653 checks during development. The native aircraft test snapshots both AS 33 hierarchies before comparing every world matrix against a forced Babylon recomputation before and after animation. Additional checks cover repeated updates within one render ID, reparenting, skin inversion, transient local poses, cockpit rebasing and stable list writes.

## Short production WebGPU checks

Chrome 159.0.8154.113 on Apple M5, macOS arm64, headless 1280 × 800, DPR 1, default quality. Preview each production build and open `/?location=bjorli&aircraft=as33me&passprofile=1`. Start free flight when setup completes. Capture chase at profiler frame 420, press C, capture cockpit at 660, press G and E, then capture at 900. Read the cumulative CPU stage means from `#game.dataset.flightPasses` at each checkpoint. The final paired run was sequential with the Node suite idle.

| Frame | Transforms ms M104 → M105 | Object sync ms | Lists and eviction ms | Scene render ms |
| --- | ---: | ---: | ---: | ---: |
| 420 | 0.36 → 0.13 | 2.23 → 2.17 | 0.21 → 0.21 | 10.36 → 10.43 |
| 660 | 0.35 → 0.16 | 1.97 → 1.92 | 0.20 → 0.20 | 8.58 → 8.73 |
| 900 | 0.35 → 0.16 | 1.82 → 1.75 | 0.20 → 0.19 | 7.68 → 7.80 |

Transform plus object sync averaged 2.17 → 1.91 ms at frame 900 (12% lower). The scene render stage increased by 0.12 ms. An earlier development run overlapping other checks showed object sync at 1.86 → 1.91 ms. Small differences may reflect scheduling, streaming or simulation timing. These are cumulative means including startup. The 20% full browser p95 target remains unverified. No GPU timestamps, sustained frame-rate claims or endurance measurements.

Both Bjorli builds reported 84 groups and 65 controls. Gear state changed from 0 to 1 and propulsion travel increased in both. Chase, cockpit and control captures showed consistent aircraft geometry, instruments, pilot, canopy and mirror. The live wind streaks and aircraft attitude vary between captures. M105 also loaded at Molde with the same camera and control sequence. No visible regression or browser errors were observed in these views. This does not establish pixel equality or cover all aircraft and locations.

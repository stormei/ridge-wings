# M0 simulator baseline

The starting revision was `6643ec58f66ec62ed24f21d7a8021d7ed96ce29e` on
`feature/m0-m1-simulator-foundation` with a clean worktree. The measurements below
precede simulator changes. They cover a focused subset of the repository. See the
[engineering report](foundation-engineering.md) for the scenario audit and milestone decisions.

## Reproduction and acceptance

Use Node 22.12 or later on the 22 line and the locked dependencies. The baseline host
used Node 22.23.5 and Vite 8.2.2. Each command fails on a nonzero child exit.

| Command | Required outcome | Observed |
| --- | --- | --- |
| `npm run test:foundation` | AS 33, Babylon, water and LS8 tests pass, water type check succeeds | 2 + 160 + 42 + 8 passed, zero skipped, type check passed |
| `npm run test:foundation -- --build` | Headless checks and a fresh production bundle succeed | Passed as part of the WebGPU run |
| `npm run test:foundation -- --webgpu` | Build, unsupported-browser message and Chrome WebGPU flight pass | Passed at Bjorli with AS 33 Me and standard atmosphere |
| `node scripts/as33-glide-polar.mjs` | Review the Es sweep against the [glide baseline](as33-glide-baseline.md) | Two runs produced identical output |

The full M0 suite separately passed 1,245 tests with report writes redirected to temporary files.
The WebGPU run requires Chrome, a WebGPU adapter and localhost access. The runner
removes its own temporary bundle and prints the unique `tmp/foundation-smoke-*`
directory containing the five PNGs. Preserve those files locally for comparison.
Existing `dist/` and direct smoke-test captures remain separate.

## Observed flight behavior

- The [interactive flight](../src/app/game.js) advances JSBSim at 120 Hz. Both AS 33
  variants share the base XML. The [Me drive](../aircraft/as33-me/drive.js) adapts it.
  The headless tests exercise Es flaps and glide, plus Me thrust, drag, charge, propeller
  indexing and stowage. Cinematic flight uses a separate integration.
- The Es sweep used JSBSim 1.2.4-beta.4, 18 m span and 400 kg. Across 131 points,
  minimum sink was 0.475461 m/s at 85 km/h CAS and best glide was 54.7922 to 1 at
  110 km/h CAS. Maximum deviation from approximate chart sink readings was
  0.03203 m/s. These measurements apply only to the Es configuration.
- The baseline production flight at `/?location=bjorli&aircraft=as33me` rendered
  the exterior, forest, sky, cockpit and controls. Review those views for missing
  geometry, instruments, lighting and terrain. Both baseline and integrated runs
  reported zero changed bytes for the 2560 × 2560 GPU atlas comparison. This checks
  strip uploads against a full upload within each run. Scene screenshots require
  visual review and can vary with frame timing.

## Independent checks

The acceptance engineer implemented the runner. A separate physics verifier ran
the AS 33 tests and polar. A regression verifier reviewed the changes and repeated
all 212 headless tests. The coordinator exercised the production flight twice.
The original captures are local under `tmp/m0-6643ec5/captures/`. The project
role definitions are available for subsequent sessions. See the
[Codex subagent guide](https://developers.openai.com/codex/subagents/).

## M1 regression checks

The focused runner now includes `tests/foundation-*.test.mjs`. Run
`npm run test:foundation` to check the terrain service, clock, streaming, rendering
and the earlier suites. The Me regression advances the same WASM model and drive
for 18 simulated seconds on constant 583 m MSL terrain. It compares altitude,
speed, ground elevation, motor RPM, remaining charge and 2,160 ticks at 10, 24,
59 and 144 presentation FPS against 120 FPS. This isolates the clock and drive.
It does not test the repeatability of inputs, weather or browser scheduling.

Run `node scripts/foundation-compare.mjs <baseline-dir> <candidate-dir>` on two
complete output directories from `scripts/foundation-benchmark.mjs`. The comparison
checks scenario and host metadata, capture presence, browser errors and sample
duration. The M5 check requires both average animation-frame cadence and final
simulator window FPS to reach 30 at 1920 × 1080 with 16 GiB. Confirm the machine
model separately. The script cannot establish visual equivalence or GPU headroom.
Inspect the five corresponding PNG pairs manually. Keep the production bundle
revision, run directory and any competing workloads with the results.

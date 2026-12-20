# M9 • Airfield return stalls

## Evidence and hypothesis

The [regional route](../benchmarks/regional.json) returns along a straight line from (9400, 3890) to (0, 0) in world XZ. On a 1,800-frame leg, the first sample inside the [club visibility radius](../src/scenery/bjorli/bjorli-airfield.js) is index 948. Horizontal distance from (245, 235) falls from 4,503.4 to 4,497.7 metres. The archived M8 continuous run had **all 13 intervals above 80 ms** at return indices 951–952. Many of those legs had no bind-group cache reset.

The following diagnostic uses return-leg gap indices 948 through 953 inclusive. This window was chosen after inspecting M8. Keep it fixed for subsequent runs of the same length and trajectory. RAF timestamps represent presentation cadence and do not directly time the club update. Async GPU work can affect later frames.

| Archived hour | Window intervals | Above 20 ms | Above 50 ms | Above 100 ms | Window p99 ms |
|---|---:|---:|---:|---:|---:|
| M6 48D20g | 360 | 92 | 8 | 2 | 100.0 |
| M7 w5gJec | 354 | 97 | 13 | 4 | 133.3 |
| M8 q0Qk3w | 360 | 93 | 18 | 4 | 116.7 |

M8 retained [preflight draw wrappers](babylon-flight-pipelines.md) while the club group was visible. Outside its radius the ordinary 180-frame eviction policy applied. Returning forced many previously warmed meshes to be created together. This is one candidate explanation for the localized stalls. It does not explain all long frames.

## Change and limits

M9 keeps Babylon wrappers for the finite set of Bjorli club descendants tagged by the AS 33 Me preflight while that group stays attached. The check uses the authored Three.js group name. A rename disables the exemption. No additional draws are requested. An unseen mesh is hidden immediately. Existing geometry, material, view, shadow, mirror and sample-coverage checks still run when the object returns. Hidden sibling runway meshes, unprepared objects, disposed wrappers and detached subtrees do not qualify for extra lifetime. Ordinary eviction and renderer disposal still apply. A launch outside the club area may skip this preflight.

The tradeoff is higher retained memory and traversal work between visits. The number of eligible objects is bounded by the departure set. The bind-group limit remains unchanged. Use `?airfieldRetention=0` to recover the M8 hidden-airfield policy while keeping other preflight work enabled. Foundation mode adds `hiddenAirfieldMeshes` to the existing snapshot. This counts unseen wrappers older than 180 frames retained while the group is hidden. Check outbound checkpoints for a repeatable plateau and compare `meshesRemoved` deltas and heap after collection.

## Verification

Run `node --test tests/m9-pacing.test.mjs tests/babylon-airfield-sample.test.mjs tests/foundation-render.test.mjs` for real Three.js groups and Babylon NullEngine meshes, detachment, disposal, sample coverage and diagnostics. Run the [uninterrupted regional protocol](m6-endurance.md) separately from diagnostic captures. Use `node scripts/m9-returns.mjs RUN1 RUN2` to compare two or more hour captures. The table above uses each full run. Compare the matched leg prefix separately.

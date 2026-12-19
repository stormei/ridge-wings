# M0 — Initial simulator foundation audit

Status: IN PROGRESS. Remote source/document inspection only. No runtime measurements or independent agent executions have been performed.

## Scope and invariants
Bjorli, AS 33 Me, Babylon WebGPU. Preserve aircraft assets and validated flight parameters. No changes to main. Existing JavaScript ES modules remain the default; no wholesale migration or new dependency is justified.

## Evidence reviewed
AGENTS.md, README.md, package.json, docs/babylon-webgpu.md, docs/bjorli-terrain-streaming.md, docs/babylon-frame-pacing.md, docs/terrain-cover-updates.md, src/app/environment.js and scripts/babylon-flight-smoke.mjs.

| Subsystem | Preliminary classification | Evidence / open issue |
|---|---|---|
| Rendering | Functional, verification required | Babylon ^9.40.0 declared; Three CPU scene bridge remains. No WebGL fallback. Exact lockfile version not checked. |
| Flight dynamics | Functional, verification required | JSBSim 120 Hz documented; fixed-step scheduling and reproducibility need code audit. |
| Terrain streaming | Functional, verification required | Existing predictive scheduler, worker processing, incremental atlas and vertex uploads, cancellation and parent fallback documented. |
| Terrain data | Functional, requiring improvement | DTM1/DTM10 and Terrarium fallback. Existing physics samples terrain triangle heights; audit ownership and decouple from render residency without changing collision surface. |
| Coordinates | Functional, requiring improvement | Right-handed east/up/south metres relative to airfield; vertical datum, geodetic accuracy and origin transitions unverified. |
| Atmosphere | Functional, verification required | Existing weather/lift modules and Takram cloud rendering; environment source contains adaptive quality and local altitude convention. |
| Diagnostics | Functional, requiring improvement | Existing perf overlay, pass profiling, GPU timestamps where supported, camera replay and terrain counters. Reuse instead of duplicating. |
| Test tooling | Functional, not executed | Node tests, Vite build, Chrome WebGPU smoke, terrain recovery and comparison scripts. |
| Asset provenance | Unknown | ATTRIBUTION.md and data licenses require review before commercial release. |

Existing documented budgets: 12 active imagery requests, two speculative slots, 48 MiB decoded imagery cache, 48 MiB soft detail elevation cache, 48 MiB idle raw canvas pool. These are distinct budgets, not a measured total memory footprint.

## Decisions
- ADR-001: Extend existing terrain and profiling systems rather than replace them. The documented implementation already contains substantial M1 functionality.
- ADR-002: Separate authoritative terrain queries from rendering residency. First establish equivalence with existing height queries; do not introduce a second inconsistent collision surface.
- ADR-003: Retain WebGPU-only runtime for this milestone; unsupported devices must receive the existing explicit error. A WebGL fallback is not a prerequisite.
- ADR-004: Do not change AS33 Me assets, aerodynamics, cockpit or control bindings.

## Specialist coordination
Sequential specialist review is the current fallback, not native multi-agent execution. Lead owns shared contracts and integration; rendering owns src/rendering; terrain owns src/scenery/terrain; simulation owns flight/geospatial integration; QA owns benchmark harness and evidence. Shared app files require lead coordination. Native Codex version and agent configuration must be verified in the local workspace.

## Next verification
Use Node 22.12+ on Node 22, npm ci, npm test, npm run build, npm run test:babylon, npm run test:flight-webgpu, node scripts/babylon-terrain-recovery.mjs. Inspect existing comparison scripts before executing. Capture cold/warm loading separately, actual browser/hardware/render dimensions, fixed camera paths and weather, frame-time distributions, CPU/GPU availability, resource counts and failure recovery. Store generated captures under existing ignored tmp paths.

Five required benchmark scenarios: airfield ground, low valley, ridge flight, high soaring, cross-country streaming. Reuse current replay and comparison mechanisms; exact initial states and seeds need validation against site and flight configuration before freezing scenario definitions.

## Gates
PASS: remote feature branch exists; user supplied clean local tracking status; initial root instructions inspected.
NOT VERIFIED: nested instructions, exact branch baseline SHA, local Codex configuration, full source audit, benchmark reproducibility, test/build results, AS33 Me launch, actual performance, visual quality, endurance and all M1 acceptance gates.

Do not mark M0 complete or claim M1 performance gains until evidence exists. Priority for further audit: authoritative elevation ownership, vertical datum, deterministic clock and existing benchmark coverage.

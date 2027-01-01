# Scenery progress

| Work | State | Evidence and remaining checks |
| --- | --- | --- |
| M0 reference baseline | Captured for M1 | [12 fixed Bjorli views](visual-baseline.md), two low passes and a separate timed runway replay. Additional seasons, lighting and altitude combinations remain open. |
| M0 engineering | Initial audit | [Architecture](architecture.md) and [frame budget](performance-budget.md). Per-pass GPU timing and endurance profiling remain open. |
| M1 moving terrain | Implemented | [Geometry and materials](terrain.md), protected surfaces, retained grids and separate contact sampling. Confirmed that the shared path operates at Schänis. |
| M1 visual review | Alpine improvement confirmed | [Independent review and limitations](validation.md). Surface detail is strongest on uplands. Snow transitions and dark speckles remain visible. |
| M1 performance | Open | Sustained native 60 FPS was not achieved in the continuous flight. Investigate exterior pacing separately from the geometry and low-pass measurements. |
| M2 scan materials | Experimental | [Material paths and live results](materials.md). Native pacing failed. |
| M3 ground clutter | Experimental | [Placement and exclusions](ground-clutter.md). Bjorli camera passes reviewed. Off-site close validation remains open. |
| M4 onward | Planned | [Programme](master-plan.md). Retain the original M0 reference and include the revised M1 geometry as a separate comparison for new materials. |

Use the [decision record](decisions.md) and [reference notes](reference-research.md)
when extending the terrain system. Keep browser outputs local.

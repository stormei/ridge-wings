# ADR 0002 · Separate pacing measurements from stall diagnosis

**Experimental · Rendering and QA · 31 December 2026.** [Backlog 1](../BACKLOG.md) follows [the surface trial](0001-regional-surfaces.md). The control is the local M2–3 work on `b4cfc8c4`. An archive of that commit alone omits the surface work.

## Problem and baseline

The [native live flight](../../next-generation-scenery/materials.md) previously missed the [budget](../PERFORMANCE_BUDGET.md). The first control here reached 59.46 FPS live and 54.03 FPS on the repeated runway replay. A peak FPS reading hides time lost during loading, camera changes and reversals.

## Evidence and assumptions

Browser animation timestamps measure callback cadence. They cannot prove physical display timing. The [GPU review](../research/GPU_OPTIMIZATION.md) describes the asynchronous timestamps and overlapping passes. The [first investigation](../p0-frame-pacing.md) shows that the measured diagnostics substantially change the workload. The scenery-shadow stage occasionally exceeded 4 ms on missed frames. This includes structures, validation, resource creation and shadow updates. Crown packing accounts for an unknown share.

## Alternatives and decision

- Keep the production path as the default. Comparing peak rates, averaging unrelated flights or turning off forest rendering would give inadequate evidence for a change at constant quality.
- Extend the existing [flight profile](../../../src/rendering/babylon/flight-pass-profile.js) with an opt-in [interval table](../../../src/rendering/babylon/stall-profile.js). The owner allocates 1,310,720 bytes for 16,384 numeric rows and keeps the latest 512 slow records. Snapshot and sort after motion. The trace drops excess intervals, reports the count and releases its public handle on teardown. No new render targets or readback in the normal path. Missing timestamps leave the CPU record usable.
- Test one CPU hypothesis behind `shadowpack=1` in [scenery shadows](../../../src/rendering/babylon/scenery-shadows.js). Select and emit each crown during one traversal. The scene owns 589,824 bytes of vertex scratch and a 786,432 byte immutable index table. Copy positions for each mesh and share a read-only index prefix. Keep the same density, 205 m selection radius, page order, growth, depth geometry, update cadence and GPU draw cost. Capacity is 8,192 selected crowns. On overflow rerun the original unlimited path, which may cost more time in dense stands. No data, contact or physics change.

## Acceptance and rollback

Require byte-identical geometry and indices through changing inputs and overflow, unchanged matched views, reproducible improvement beyond control variation and all native and retention gates. Inspect both flight and replay. Preserve every failed run. See the [measurements and open checks](../p0-frame-pacing.md). Leave the original path enabled unless all gates pass. Omit `--shadowpack` and `--stalls` to roll back each trial. Disposal releases the packer closure and retires the proxy meshes as before.

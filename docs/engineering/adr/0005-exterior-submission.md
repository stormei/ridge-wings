# ADR 0005 · Overlap exterior rendering with aircraft preparation

**Experimental · 31 December 2026** · [Backlog 1](../BACKLOG.md) · [Earlier trial](../terrain-flow.md) · [GPU findings](../../m141-scheduling.md)

The F3 live trial missed 272 refresh intervals longer than 25 ms in the nominal exterior legs. Only six misses across the flight fell within half a second of a scheduled camera change. The G1 repeat on the frozen F3 build averaged 58.07 FPS. A separate sampling profile on the earlier survey build attributed 6.12 s of 20.34 s to opaque main camera mesh rendering. The cockpit already issues work early. The existing warm GGX convolution also makes a large single submission.

Test one WebGPU flush after the landscape render target unbinds, only in an aircraft exterior view. This lets the GPU begin completed passes before the CPU encodes the main camera aircraft draws. Leave resolution, content, uniforms, aircraft transforms, flight physics and draw order intact. Cost is at most one extra queue submission per exterior frame, with no new persistent GPU allocation. A second switch divides only warm level-one filtering into two exact strips, preserving the level between submissions. Retry the full level if the submission marker was missed. Cold capture is unchanged. Risk includes command encoder overhead, changed scheduling and at least one extra frame before a filtered reflection is published.

Use native production previews, separate diagnostic and visual checks, the unchanged [frame criteria](../PERFORMANCE_BUDGET.md) and paired returns. Omit both switches for rollback. Keep defaults unchanged unless repeatable timing and visual checks qualify them. Reordering translucent materials, freezing view-dependent lights and reducing reflection samples were excluded because they could change the rendered result.

## Follow-up

The first two scheduling flights had 17/23 and 20/46 long frames in the first five seconds. Test `primeTerrain=1` independently on top of scheduling. Start the existing near and wide refinement lanes after the required departure rings are resident. Allow up to two seconds of overlap with shader preparation, subject to main-thread timer latency. The expense is earlier worker and tile use and potentially longer setup. Record both elapsed refinement and the part still outstanding after shader preparation. A stalled request cannot indefinitely hold the controls. Preserve parent coverage, normal motion-based cancellation and ordinary retry behavior.

See [the measured results](../exterior-submission.md).

The first scene-camera replay still submitted completed landscapes when there were no aircraft draws to overlap. The follow-up checks the actual aircraft foreground set before flushing. The briefing experiment hit its deadline with two of four requested levels resident and introduced 1.05 s of additional waiting after the other preparations. Keep it out of the recommended test configuration.

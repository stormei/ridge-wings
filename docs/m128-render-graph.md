# M128 — Flight render graph

The graph orders Babylon custom render targets. The current flight policy enables it by default. Use `?renderGraph=0` for the prior target list. Standalone tools keep their existing path.

- Target owners register the role of each texture by object identity. The two atmospheric pipelines declare distinct cloud shadow, shadow resolve, colour and colour resolve stages. The colour pass samples the newly resolved shadow atlas.
- Aircraft lighting, outdoor probes, filter stages, cabin capture, water reflection, aircraft colour, eye depth, landscape, reconstruction and cockpit composition have explicit dependencies. An unscheduled producer leaves the consumer with its cached texture. Feedback history uses the opposite buffer. Resource ownership, refresh decisions, depth sharing, resolution, sample counts and postprocessing shaders are unchanged.
- The aircraft and water passes enqueue transient targets. Before rendering, the graph merges them with the persistent scene targets, removes identical target references and schedules dependencies first. Independent passes retain registration order. Repeated mip slices, resolve and upscale retain producer order. A cycle fails compilation.
- The same sequence of roles reuses its order even as history texture identities change. The renderer restores the original Babylon list in its finally block and clears transient references. Counters in `canvas.dataset.renderGraph` count scheduled targets, dependency edges, compiled and reused orders, and duplicate references. A scheduled target may skip a draw due to Babylon refresh rules.
- Scope is the custom target sequence. Babylon still handles the final camera, light gathering and GPU synchronization. Compute dispatches precede the graph. There is no transient GPU texture aliasing.

Run `node --test tests/m128-graph.test.mjs tests/babylon-*.test.mjs tests/m15-mirror.test.mjs` and the [combined production checks](m130-adaptive.md).

# M129 — Parallel Bjorli elevation sampling

The dedicated terrain-grid worker can now split a local elevation grid with one nested module worker. Both instantiate the same compiled Rust module over a shared 36 MiB WebAssembly memory. The first 2 MiB are reserved for separate stacks. Both workers read immutable packed survey rasters and east/south axes. Each writes disjoint rows of double-precision elevation and float32 horizontal positions. The coordinator joins via an atomic flag, copies positions to a transferable buffer and consumes the heights before the next grid job. The main browser thread never waits on the flag.

Both Rust builds use the same bilinear interpolation and DTM1 edge blend. The M116 eligibility rules still apply, including the 8 km local limit, 1024-segment maximum, and reuse of overlapping static vertices. Splitting starts at 128 segments. Smaller eligible grids execute in one lane. Only the visible grid path changes. Shoreline shaping, apron and runway adjustments, surface normals, the independent ground-contact query, JSBSim units and 120 Hz integration are unchanged.

## Activation and fallback

The browser must report cross-origin isolation, at least four logical processors, nested workers, shared memory and atomic waits in the worker. On normal Vite launches the existing M116 module runs. Enable the optional headers locally with `FLIGHT_ISOLATED=1 npm run dev` or `FLIGHT_ISOLATED=1 npm exec -- vite preview` after a production build. In production set `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp` only after checking all remote imagery and asset providers for CORS or CORP compatibility.

A failed setup uses the existing serial module. A helper trap or a 75 ms join timeout terminates the helper and retires its entire shared arena. Remaining samples in that worker fall back to JavaScript. Termination of the parent worker also ends the nested worker. The grid client's `stats.parallelVertices` counts all vertices in jobs split between the two lanes. No other subsystem shares this memory.

## Checks

Node 22.23.5 and Rust 1.88.0 for wasm32-unknown-unknown. Both WASM assets are versioned. Only kernel rebuilds need Rust. Rust 1.88 warns that the atomics target feature is unstable.

```sh
node scripts/build-kernels.mjs grid grid_parallel
node --test tests/m129-grid.test.mjs tests/as33-flight.test.mjs tests/as33me-flight.test.mjs tests/terrain-grid.test.mjs tests/m115-terrain.test.mjs
node scripts/m129-grid.mjs
```

All 15 focused checks passed. The Chrome fixture ran the actual nested Vite worker modules with synthetic surveys on a host reporting ten logical processors. For both isolated and ordinary contexts, positions, heights, biomes and elevation-normal bytes exactly matched the JavaScript reference across five grids. Three isolated jobs used both lanes (149,987 vertices), one small grid used one lane (1,089 vertices) and one repeated grid reused 21,025 vertices. Ordinary mode reported zero parallel vertices. These are correctness checks. They give no estimate of end-to-end speedup or remote data availability.

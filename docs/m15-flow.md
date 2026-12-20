# Bjorli local flow and water level refinement

The local M15 mesh uses the existing WorldCover footprint and the four M14 ELVIS tiles touching the origin. This updates the nearest-line approximation in [M15 river rendering](m15-river.md). The flow builder deduplicates reaches at tile seams, blends nearby downstream tangents and weights the main stem more heavily than short lateral tributaries. Influence tapers from 24 to 48 m. The strongest adjacent direction can propagate through weakly supported wet triangles by up to eight edges with 10% attenuation per edge. Disconnected, unsupported water stays still. This approximation can still transfer motion between neighbouring channels when their source lines lie close together.

For each terrain refresh the builder samples the visible terrain along the centreline at intervals of 12 m or less. The lowest of three lateral samples is filtered along the reach to reduce bank contamination. A sliding baseline of up to 72 m estimates local downstream grade. Negative grades and reaches shorter than 16 m contribute zero to the slope signal. ELVIS defines the flow direction irrespective of terrain noise.

The fitted water level fades back to the old terrain drape where vector support is weak. A correction up to 18 cm limits small holes. The upward offset relative to terrain is capped at 30 cm plus the existing 21 cm rendering bias. High banks can emerge and occlude the draped mesh. This does not enforce monotonic water levels or hydraulic continuity. It affects no contact or flight state.

Run the following focused checks with Node 22.

```sh
node --test tests/m15-flow.test.mjs tests/m13-river.test.mjs tests/m15-river.test.mjs tests/m15-qa.test.mjs tests/m15-river-flow-qa.test.mjs
```

The fixtures exercise a right-angle bend, unequal confluence, disconnected pools, a descending plane, raised bank and terrain refresh. The QA checks additionally sample real ELVIS and the Bjorli grid. Preview River and Bend to inspect bank clipping after terrain settles.

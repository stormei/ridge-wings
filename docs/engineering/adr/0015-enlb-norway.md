# ADR 0015 · Norwegian crown scans and foliage coverage

Experimental follow-up to [0014](0014-enlb-botanical.md) for the Bjorli M6 path, 31 December 2026.

## Decision

Use individually segmented NIBIO trees to replace the fir, pine and shared broadleaf source geometry. Scanning supplies real stem curvature, crown start, gaps and asymmetry. Reconstruct leaf sprays offline since the aerial returns cannot resolve individual needles. Retain the existing instancing contract and project the same sources at distance.

Trim the transparent parts of near cards around their selected texture frame. Share frame selection with the atlas baker. Where a second texture lookup cannot change coverage, reject the fragment early. A global increase in alpha threshold would also remove visible tips. Reducing tree density would confound the comparison.

## Consequences

The scanned shapes require attribution. The converted models remain approximations. Middle meshes cost more triangles and less projected area. Both raster overlap and native timing must be checked since lower estimated fragment counts do not guarantee higher frame rates. Keep this in the experimental build pending the [flight gate](../enlb-norway.md). Use botanical=0 to return to procedural trees or retain the te39 build for a matched botanical control.

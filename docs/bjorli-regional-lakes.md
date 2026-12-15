# Bjorli regional lakes — 2026-09-25

**Disabled by default after reported performance regression.** Use
`&regionallakes=1` only for comparison/profiling. Normal flights do not fetch the
catalog, build its index, change terrain for these lakes, or draw this layer.
The detailed primary Lesjaskogsvatnet lake is unaffected. Data is retained.

121 additional complete mapped lake features over 50,000 square metres,
intersecting a 30 km radius around Bjorli, from the existing Geofabrik Vestlandet
extract. The source region does not cover all of Innlandet: this is not an
exhaustive inventory of every lake within that circle.

Only lakes with explicit numeric OSM elevation tags are included. Full rings
and islands are retained. The existing Lesjaskogsvatnet geometry is excluded
from this supplementary layer to avoid duplicate surfaces. Reservoir levels
may differ from the imagery date or actual seasonal water levels.

Terrain water classification uses a 2 km spatial lookup followed by exact
indexed polygon tests. Terrain samples within each lake use its own tagged
elevation, not the airport or Lesjaskogsvatnet elevation.

Rendering uses offline-triangulated geometry in 11 spatial batches (16 km cells),
instead of 121 per-lake draws and live triangulation. Visibility is checked four
times per second, with a conservative 35 km range plus batch bounds, alongside
normal frustum culling. Shared physical
material uses filtered ripples and the scene's sky environment. No additional
planar reflection captures are made. This avoids duplicating an expensive
terrain/cloud render for each lake, but means surrounding lakes do NOT yet
have local planar terrain reflections matching the main lake shader.

Known follow-up work: per-lake near-shore terrain mask/transition verification,
correct seasonal reservoir levels, coverage east of the source-region boundary,
and reflection LOD for close flybys. Large rivers are not part of this import.
Do not call this photorealistic or complete before visual flyby validation.

Rebuild using `scripts/extract-bjorli-lakes.py` (pyosmium) followed by
`scripts/build-bjorli-regional-lakes.mjs`. Dataset attribution is embedded in
the JSON. Tests cover island exclusion, elevation, culling and resource cleanup.

# Vegetation studio

Open [the Molde editor](http://127.0.0.1:4173/?location=molde&aircraft=ls8&vegetationeditor=1) or choose it in the Scenery menu. The selector includes all 12 departures. The [Bjorli evaluation viewer](http://127.0.0.1:4173/vegetation.html?view=100) is a separate tool for inspecting the automatic forest and its rendering settings.

Choose **New area** and drag with **Paint**. Radius controls each circular brush stamp. Overlapping stamps in a single area share the density. Select an area on the ground or in the list. Erase affects the selection and each stroke is one undo action. Set the mix, radius, density, seed and height variation. The editor supports spruce, pine, birch, mixed woodland, scrub and exclusions. Existing single-circle saves remain readable.

Storage is per airport in browser localStorage. Select **Use saved areas in gameplay** and save to enable the layer on that departure. Export JSON for backup. Import checks the airport. There is no server sync. Cinematics use the automatic forest and geographic masks independently of these local edits.

The studio shows just the authored candidates. In flight they join the automatic forest in the [shared renderer](vegetation-engine.md). An exclusion vetoes both sources when the saved layer is enabled. The editor generates at most 2,500 candidates across its areas, before terrain and map checks. Explicit positions override the procedural density test. Runway, water, slope, treeline, mapped structures, roads and unsuitable land classes can still exclude them. Some land classes have 10 m nominal resolution and local map coverage varies. A painted area can therefore have fewer trees than its density suggests.

Use the orbit, zoom, pan and top views to inspect the terrain after streaming settles. Changes to placement and terrain revisions trigger regeneration or regrounding. The renderer shares mesh variants, lighting, shadows and LOD transitions with the simulator.

```sh
node --test tests/vegetation-studio.test.mjs tests/vegetation-studio-layer.test.mjs
```

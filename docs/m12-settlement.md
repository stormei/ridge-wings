# M12 · Bjorli settlement and roads

The [mapped scene](../src/scenery/bjorli/bjorli-scenery.js) keeps the existing Bjorli structure transforms, road footprints, apron cutouts, traffic and vegetation exclusions. The [settlement finish](../src/scenery/bjorli/bjorli-settlement.js) adds shared procedural boarding and standing seam masks, a red ochre, timber and cream wall palette, and a darker roof palette. Existing OSM dimensions and angles orient the details. See [source attribution](../ATTRIBUTION.md). No new assets or datasets were imported.

Within 1,550 m of the ENLB origin a single mesh adds framed panes, entry doors, pale corner trim and a stone-coloured base. The trim uses the same initial centre ground sample and eave height as the walls. The two bespoke GLB sites are excluded. A short foundation skirt reduces visible gaps on uneven terrain. Steep slopes and subsequent terrain revisions can still expose gaps or bury a facade. The decorative faces do not cast extra shadows. Door locations, number of floors and colours are inferred, with no survey of individual buildings or land use.

The existing transverse road UV still controls feathering. The longitudinal UV selects one of three cross sections. The generator's 11 m class gets a yellow centreline, light edge stripes and aggregate shoulders. Local roads have tyre wear and unpaved tracks get two lighter wheel paths. These are illustrative continuous markings, including across junctions. The input route widths include safety margins and do not specify actual lane boundaries.

## Checks

```sh
node --test tests/m12-settlement.test.mjs tests/bjorli-*.test.mjs
```

All 43 checks passed locally. On the bundled Bjorli extract the added mesh has 20,072 vertices and 10,036 triangles. Four linear RGBA masks share 512 KiB of base texels before mipmaps. These are geometry and texture counts only. No frame timing or endurance runs were made. Review a landscape view at x −36 m, z −435 m, 22 m AGL, heading 37°, pitch −21°. Use `scenery12=0` and reload for the M11 control. The Bjorli viewer and capture protocol are documented separately.

Roads intersecting the 2 km square DTM1 patch use subdivisions of at most two metres along and across the strip. This follows the road crown instead of spanning the entire carriageway with one quad. Visual clearance rises from 12 cm to 17 cm over the 120 m edge blend. The original 20 m step and shoulder samples remain outside the patch. The full unfiltered road extract adds 35,310 vertices and 53,220 triangles in the existing mesh. Filtering at the runway and apron changes actual flight totals. The DTM1 patch and the rendered terrain can differ, so some clipping on steep banks or coarser grids is still possible.

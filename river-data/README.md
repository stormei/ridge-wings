# River extracts

Place imported `schanis.json` / `bjorli.json` here using
`node scripts/import-rivers.mjs schanis /path/to/overpass.json`.
The game discovers these local extracts at build time. No runtime Overpass calls.

Suggested Overpass query (Schänis):
```
[out:json][timeout:30];
way[waterway=river](around:18000,47.1717,9.03944);
out tags geom;
```

Sources: © OpenStreetMap contributors, https://www.openstreetmap.org/copyright
(ODbL). Retain attribution when distributing extracts.

No real extracts are included yet: public download attempts failed during
implementation. The synthetic test fixture is NOT geographic data.
Widths without OSM width tags are conservative 8 m estimates. River geometry
uses centre lines, not mapped bank polygons. DEM height errors and river/lake
joins need close-range inspection after an extract has been imported.

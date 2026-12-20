# M11 • Bjorli reference terrain and forest audit

The audit uses existing local survey and map extracts. See [attribution and licences](../ATTRIBUTION.md). No new imagery, model or external dataset enters the simulator.

## Reference points

Coordinates are metres east and south of ENLB (62.235° N, 8.245278° E). MSL below comes from the raw Kartverket DTM10 grid at the indicated location. Slopes use centred 100 m differences in each axis. They describe the local terrain envelope. The simulator uses finer terrain, runway grading and blends for contact. Do not substitute these raw elevations for wheel or weather sampling.

| Location | East, south (m) | Elevation MSL (m) | Slope | ESA WorldCover 2021 | NIBIO SR16R |
|---|---|---:|---:|---|---|
| ENLB origin | 0, 0 | 581.8 | 2° | Built-up | No stand |
| Forest west of runway | −1500, −100 | 579.8 | 0° | Tree cover | Pine group, 15 m, 87% canopy |
| Forest upslope | −1500, 100 | 596.4 | 9° | Tree cover | Spruce group, 21 m, 85% canopy |
| Alpine ground | −900, 5200 | 1312.4 | 19° | Bare or sparse | No stand |
| Valley wall | −3300, 1300 | 1078.2 | 47° | Grassland | No stand |

The alpine point tests exposed ground. The steep wall tests slope shading and the forest fringe. Its slope alone does not establish exposed rock. At the origin, the project's 583 m airfield reference differs from the coarse raw raster by 1.2 m. The [DTM1 source note](../public/terrain/bjorli-dtm1-source.md) describes the 2 km square inner patch and 120 m edge blend. DTM10 covers 16 km square. [WorldCover](../public/vegetation/worldcover/bjorli.json) extends from 7.98° to 8.58° E and 62.12° to 62.35° N. The [SR16R inventory](../public/vegetation/sr16/bjorli.json) uses 16 m cells, survey years 2013–2019 and harvest years 2014–2025. A stand record constrains dominant type and size. Individual stems, crown layers, treeline shaping and summer tones are interpretations.

## Reproduce

Run `node scripts/m11-geography.mjs` from the repository root. The script reads the bundled DTM10 PNG directly, bilinearly interpolates its encoded heights, decodes the Bjorli visual masks and compares the standard automatic habitat function with forest realism disabled and enabled. A deterministic 40 m grid starts 20 m inside the west and north edges. Each point uses the same seed in both variants. The test includes the local [OSM exclusion index](../src/scenery/bjorli/bjorli-vegetation-exclusions.js) and runway clearance. It omits optional runtime river, atmospheric land class, studio and photography callbacks.

Of 160,000 probes, 53,351 had WorldCover tree cover, 50,782 had a dominant inventory group, 6,648 were in mapped exclusions, 2,251 had water cover and 78,333 were at or above the 1,080 m site treeline. These sets overlap. Both variants accepted 29,943 candidates at identical XYZ positions. None were on mapped exclusions, protected runway points, harvested cells, water or above the site limit. Height changed for 29,780 candidates. All 114 changes of tree form were broadleaf to mountain birch. This checks sampled visual placement, not rendered density, fine shoreline accuracy, present-day stand condition or coverage beyond the local terrain square.

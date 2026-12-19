# M4 regional wind validation

A truncated regional forecast used to contribute its last available vector at every higher altitude. Because the nearest column carries most of the spatial weight, upper-level winds locally collapsed toward that last vector even where nearby columns had complete reports. M3 preserved surface-only columns and exposed this behavior for those columns too.

## Observation and experiment

The NOAA NCEI [IGRA archive](https://www.ncei.noaa.gov/pub/data/igra/data/data-y2d/NOM00001241-data-beg2026.txt.zip) contains the 1 January 2026 00 UTC sounding at [Ørland III, Norway](https://www.ncei.noaa.gov/pub/data/igra/igra2-station-list.txt), station NOM00001241 at 63.7045° N, 9.6105° E, elevation 10 m. [IGRA format](https://www.ncei.noaa.gov/pub/data/igra/data/igra2-data-format.txt) specifies pressure in Pa, geopotential height in metres MSL, wind from degrees north and speed in tenths of m/s. The tests pin four wind observations so a rolling archive update cannot silently change the input.

| Level | Height MSL, m | From | Speed, m/s |
|---|---:|---:|---:|
| Surface | Unreported | 125° | 10 |
| 850 hPa | 1164 | 160° | 9 |
| 700 hPa | 2666 | 175° | 2 |
| 500 hPa | 5120 | 250° | 3 |

The test treats the surface observation as a 10 m wind proxy. It converts speed to knots for the forecast decoder and subtracts station elevation from each geopotential height. For the independent comparison, the same observation supplies the airport column and a synthetic column 25 km east. Removing upper wind reports from the duplicate tests whether a spatially uniform field remains uniform. A second synthetic hour restores all levels. The horizontal components are east and south, with turbulence and terrain flow disabled. This checks wind data handling under controlled omissions. It cannot measure forecast skill, true gradients between sites, or the local wind over Bjorli.

## Implementation and results

The decoder retains the pressure of each wind level. At each hourly endpoint, the nearest other reporting column supplies levels above the final available wind if both height increases and pressure decreases. The source is always the original column. Ties follow input order. This preserves local measurements and prevents small altitude differences on the same pressure surface from injecting false shear. The model still interpolates internal gaps linearly in vector components and holds the highest supported vector aloft. With no upper data anywhere it keeps the surface vector. A donor is an estimate and can miss real regional gradients.

QA found that filling after temporal interpolation could introduce a large jump at the first 15 s weather update. A level reported at only one endpoint appeared present throughout the interval. The game now passes the complete regional timeline to weatherProfileAt. It fills both bounding profiles first, then interpolates their vectors at common heights. The prepared marker avoids repeating the operation at activation. There are no extra fetches or per-flight-step profile reconstructions. Aircraft, preset winds and sub-10 m taper are unchanged.

[Independent comparison](../scripts/m4-verify.mjs) measured the maximum horizontal vector error in m/s across the three pressure levels at the eastern point. M0–M2 discarded the surface-only neighbor entirely and therefore used the complete airport column in that case.

| Neighbor at first hour | Time, s | M0 | M1 | M2 | M3 | M4 |
|---|---:|---:|---:|---:|---:|---:|
| Through 850 hPa | 0 | 9.487 | 9.487 | 9.487 | 9.487 | <0.000011 |
| Through 850 hPa | 15 | 9.447 | 9.447 | 9.447 | 9.447 | <0.000011 |
| Surface only | 0 | <0.000011 | <0.000011 | <0.000011 | 11.975 | <0.000011 |
| Surface only | 15 | <0.000011 | <0.000011 | <0.000011 | 11.925 | <0.000011 |

All M4 probes at 0, 15, 1,800 and 3,600 seconds had errors below 0.000011 m/s, including the complete-column control. This residual includes the simulator's rounded knot conversion. Additional tests cover losing and recovering layers on either side, two donor distances, shifting pressure heights, endpoint hold and continuity across the last supplied level.

Run from the repository root with Node 22 and local Git history.

```sh
node --test tests/m4-air-profile.test.mjs tests/m3-air-wind.test.mjs tests/*weather*.test.mjs tests/m2-atmosphere.test.mjs tests/atmosphere-profile.test.mjs tests/flight-atmosphere.test.mjs tests/thermal-parcels.test.mjs
node scripts/m4-verify.mjs
```

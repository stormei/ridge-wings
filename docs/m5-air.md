# M5 regional wind field validation

## Wind completion

[The M4 experiment](m4-air.md) established that a complete profile could recover missing upper winds in an identical neighboring column. Distinct simultaneous soundings revealed that transferring the nearest upper wind alone could perform worse than holding the final local wind aloft.

[Regional wind completion](../src/atmosphere/atmosphere-profile.js) still fills only above a column's highest supplied wind. For each missing pressure, the nearest reporting column supplies the height and any time knots. Processing in descending pressure order lets a farther 700 hPa report survive even if a nearer donor has 500 hPa but no 700 hPa. Non-increasing heights are skipped. Internal gaps below the local top still use the original vector interpolation.

At pressure p, each reporting donor contributes its east and south wind vector. If the local top is a pressure level q also measured by the donor, the estimate averages two hypotheses with equal weight.

1. Transfer the donor's wind at p.
2. Add the donor's change in wind from q to p to the last measured local wind at q.

Thus the contribution is `donor(p) + 0.5 × (local(q) − donor(q))`. Surface-only columns and missing anchors use the uncorrected donor wind. Each contribution is weighted by inverse squared distance with the existing 100 m distance floor, then normalized. Only original reports supply donors. These assumptions are heuristic. The shear correction can exceed a donor's speed. As in M4, the simulator fills both hourly endpoints before interpolating, outside the per-frame weather query. Preset winds, daylight heating, JSBSim, aircraft and sub-10 m taper are unchanged.

## Data and method

The [NOAA NCEI Integrated Global Radiosonde Archive](https://www.ncei.noaa.gov/products/weather-balloon/integrated-global-radiosonde-archive) provides historical soundings. The [record specification](https://www.ncei.noaa.gov/pub/data/igra/data/igra2-data-format.txt) defines pressure in Pa, geopotential height in metres, meteorological wind direction from north and wind speed in tenths of m/s. The comparisons use Norwegian stations from the [station list](https://www.ncei.noaa.gov/pub/data/igra/igra2-station-list.txt).

| Station | IGRA ID and full archive | 2026 fixture source |
|---|---|---|
| Andøya | [NOM00001010](https://www.ncei.noaa.gov/pub/data/igra/data/data-por/NOM00001010-data.txt.zip) | [2026 archive](https://www.ncei.noaa.gov/pub/data/igra/data/data-y2d/NOM00001010-data-beg2026.txt.zip) |
| Ørland III | [NOM00001241](https://www.ncei.noaa.gov/pub/data/igra/data/data-por/NOM00001241-data.txt.zip) | [2026 archive](https://www.ncei.noaa.gov/pub/data/igra/data/data-y2d/NOM00001241-data-beg2026.txt.zip) |
| Ekofisk | [NOM00001400](https://www.ncei.noaa.gov/pub/data/igra/data/data-por/NOM00001400-data.txt.zip) | [2026 archive](https://www.ncei.noaa.gov/pub/data/igra/data/data-y2d/NOM00001400-data-beg2026.txt.zip) |
| Stavanger/Sola | [NOM00001415](https://www.ncei.noaa.gov/pub/data/igra/data/data-por/NOM00001415-data.txt.zip) | [2026 archive](https://www.ncei.noaa.gov/pub/data/igra/data/data-y2d/NOM00001415-data-beg2026.txt.zip) |

Development screened 2026 observations to compare nearest wind, vector averaging and shear transfer. The [small regression fixture](../tests/m5-air-field.test.mjs) pins the 00 and 12 UTC profiles on January 4 and 00 UTC on January 5 of 2026. It is development data. The model parameters were fixed before the independent [2025 holdout](../scripts/m5-verify-field.mjs). QA first checked January and February, then expanded to the full year without changing the wind model.

QA matched 538 nominal 00 or 12 UTC reports with wind and height at 850, 700 and 500 hPa at all four stations. This does not imply simultaneous physical balloon passage through each level. For each station in turn, QA retained 850 hPa, removed the two higher winds and their heights, and measured wind error at each withheld observation's actual height. Complete-column controls stayed within 0.001 m/s. All columns used a common sea-level datum. Distances use 111,320 m per degree of latitude, scaled by cosine of mean latitude for longitude. The spatial test disables terrain effects, turbulence and surface wind offsets. The space/time test also withheld the central time across all stations, using the same truncation at the two endpoints 12 h on either side. This manually constructed timeline tests the interpolation kernel over a large gap. The production hourly decoder stops at missing hours.

## Results

The table gives root mean square horizontal vector error in m/s. M0–M3 produced identical masked results. Full-year results include the January–February subset.

| Held-out sample | M0–M3 | M4 | M5 |
|---|---:|---:|---:|
| Spatial, 4,304 vectors | 10.147 | 11.275 | 8.963 |
| Space/time, 2,656 vectors | 9.997 | 11.353 | 9.026 |
| Spatial at 700 hPa | 6.484 | 9.134 | 6.472 |
| Spatial at 500 hPa | 12.801 | 13.071 | 10.900 |
| Andøya | 10.418 | 14.205 | 11.602 |
| Ørland III | 10.666 | 12.777 | 9.205 |
| Ekofisk | 9.329 | 8.554 | 7.729 |
| Stavanger/Sola | 10.124 | 8.387 | 6.503 |
| January–February spatial, 680 vectors | 10.759 | 12.247 | 9.617 |
| January–February space/time, 408 vectors | 10.553 | 12.769 | 9.950 |

M5 reduced the spatial error for 2,990 of 4,304 vectors compared with M4. The largest remaining error was 39.23 m/s. Andøya and July were worse than M0–M3. In January–February alone, 700 hPa error rose from 7.131 to 7.195 m/s versus M0–M3. The stations are hundreds of kilometres apart, much farther than the simulator's 25 km satellite columns. These are field reconstruction stress tests with correlated observations. They do not validate Bjorli forecast accuracy, thermal strength, aircraft handling or winds near the terrain.

## Reproduce

From the repository root with Node 22, Git history, curl and unzip installed, download the rolling archives once into ignored tmp. The SHA-256 of the selected observations in this run was `80ea5332785827495ece911f4694b6e45a31a127fbd5bf7adda6b3b3e05cc96d`.

```sh
node --test tests/m5-air*.test.mjs tests/m4-air*.test.mjs tests/m3-air*.test.mjs tests/*weather*.test.mjs tests/m2-atmosphere.test.mjs tests/atmosphere-profile.test.mjs tests/flight-atmosphere.test.mjs tests/thermal-parcels.test.mjs
node scripts/m5-verify-field.mjs --fetch
node scripts/m5-verify-field.mjs
```

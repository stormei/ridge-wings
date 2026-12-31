# M0 · Bjorli visual baseline

The baseline is production commit `45c4741c`. Use the AS 33 Me, Chrome WebGPU,
1280 × 800 at DPR 1, the landscape camera, local time 14:00 and 38% cinematic
Takram cover. Static views requested zero wind. The two moving passes used
the 12 kt setting. See [validation](validation.md) for route details.

The [scenery review presets](../../src/ui/scenery-review/presets.js) use
metres east and south of ENLB and angles in degrees. Open the production
preview with `?location=bjorli&aircraft=as33me&preview=cockpit&cockpitinspect=1&viewtrack=replay&sceneryreview=valley&wind=0&cloudMode=takram&foundation=1`.
Select each preset and set cloud quality, cover and time. Wait for imagery,
blends and vegetation to settle. The baseline files are local under
`tmp/bjorli10/relief/<preset>-m0.png`. The broader
[lighting sweep](../../scripts/bjorli10-views.mjs) covers additional conditions.

| Preset | East | South | AGL | Heading | Pitch | M0 RMS cm |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| marsh | -339 | -207 | 54 | 309 | -30 | 4.23 |
| westfarm | -4102 | -205 | 34 | 24 | -20 | 4.39 |
| village | -36 | -435 | 22 | 37 | -21 | 5.09 |
| river | -155 | -258 | 54 | 114 | -26 | 4.34 |
| grove | -1556 | -126 | 3 | 30 | -12 | 3.76 |
| verge | -306 | -178 | 3 | 123 | -18 | 4.23 |
| forest | -1500 | -100 | 70 | 180 | -11 | 3.76 |
| valley | -620 | -265 | 213 | 122 | -10 | 3.62 |
| cabins | -2046 | -3231 | 26 | 31 | -21 | 6.23 |
| ridge | -3200 | 1050 | 269 | 201 | -13 | 4.34 |
| runway | -338 | -211 | 4 | 122 | -5 | 4.23 |
| farm | -431 | -709 | 39 | 207 | -21 | 5.13 |

RMS is the root mean square of rendered minus saved contact heights across
the latest 321 × 321 near grid reported by the morph worker at each stop,
including protected vertices. It measures synthetic displacement, not accuracy
against a new survey. All twelve baseline grids had zero outer vertices
displaced. The baseline does not include a full altitude-by-weather matrix
or an endurance run.

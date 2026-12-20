# M14 regional vegetation at Bjorli

Streamed ENLB flights now use a moving visual land-cover mask alongside their existing terrain and vegetation rings. The departure mask still has native priority within its original bounds. Outside it, the same habitat logic can use forest, shrub, grass, bare ground, moss and other classes from [ESA WorldCover 2021 v200](https://doi.org/10.5281/zenodo.7254221) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Set `scenery14=0` to omit the regional sampler. No changes to aircraft, landing contact, thermal land use or weather.

## Data and limits

[The generator](../scripts/m14-cover.mjs) reads the native Map layer of seven public AWS COGs in memory, retaining the modal class in each four-column by two-row group. Water wins equal counts. The result is a 1/3000° longitude by 1/6000° latitude grid, roughly 17 × 19 m at ENLB. It uses the existing nibble packing and DEFLATE reader. [The index](../public/vegetation/region/index.json) lists source URLs, ETags and compressed tile hashes. The 269 tiles use about 39 MiB on disk. They cover 4–12.5° E and 60–64.25° N except the offshore sector west of 6° and north of 63° where N63E003 was unavailable (HTTP 404). A tile can also contain no-data, especially at sea.

Narrow features can be lost in aggregation. These are visual placement constraints. The classified water pixels cannot establish precise shorelines, channel widths or water heights. Detailed launch-area SR16 forest inventory and road and building masks remain geographically limited. Remote trees use existing procedural species and altitude assumptions. The mask does not extend source aerial photography or guarantee exact tree locations.

## Runtime

The camera requests a 15 km half-width window in every direction, beyond the 10 km maximum candidate radius. Refresh requests after 500 m of movement. At most nine decoded tiles (10,125,000 bytes) remain resident with at most two concurrent reads. This excludes temporary decoding storage, local masks and actual foliage. Failures back off for ten seconds. Outstanding reads leaving the window are cancelled. The habitat cache of secondary land-use lookups clears at 131,072 entries. A query for absent coverage returns zero, and late arrivals after a cold start trigger a fresh placement pass. The `regionalCover` field in vegetation stats reports tiles, bytes, loads, pending work, failures, refreshes and whether the camera is inside the packaged area.

## Verification

```sh
# Rebuild only when updating distributed masks. Downloads seven source rasters.
node scripts/m14-cover.mjs
node --test tests/m14-cover.test.mjs tests/*vegetation*.test.mjs tests/worldcover.test.mjs tests/m13-flora.test.mjs
```

87 checks passed. The cover suite checks all tile hashes and decoded lengths, independently compares homogeneous cells with the existing native Oppdal extract, exercises cancellation and retry, and samples the four cardinal points 200 km from ENLB in simulator coordinates. East and south returned grassland, north water and west offshore no-data. These are headless sampling checks, separate from visual or sustained flight verification.

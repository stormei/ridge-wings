# P0.2 · Regional terrain and mask manifest

**Offline audit, 31 December 2026.** Start at [the backlog](../BACKLOG.md), [Norwegian data review](../research/NORWEGIAN_DATA.md) and [terrain architecture](../research/TERRAIN_RENDERING.md). This first inventory describes the local ENLB flight and a contrasting Romsdalsfjord and Åndalsnes window from the same departure. It changes no flight, weather, cache, attribution or provider behaviour. It retrieves no data. No new scenery package is authorised by this review.

## Reproduce

Use Node 22.12+ on the 22 line from the repository root. No environment keys, browser, online provider or external GIS installation are required.

```sh
node scripts/regional-manifest.mjs --check
node scripts/regional-manifest.mjs --json
node scripts/regional-manifest.mjs --candidates
node --test --test-concurrency=1 tests/regional-manifest.test.mjs tests/m14-{elevation,cover,stream,hydro-data}.test.mjs tests/m21-alpine.test.mjs tests/m26-region.test.mjs tests/terrain-stream.test.mjs tests/foundation-sim.test.mjs
```

- `--check` is the default. The [generator](../../../scripts/regional-manifest.mjs) checks the supplied source manifest checksums where present, tests shared elevation nodes and verifies [reviewed versions](review.json). Any changed layer or changed probe fails the check. Required local files must exist even if excluded from distribution. An unlisted sparse road bin is explicitly recorded. Uniform coast cells have a value and need no detail image.
- `--json` prints the complete working inventory to stdout, including held layers. Use this to compare a proposed update against a prior build. It does not approve a new digest. Keep large outputs under ignored local storage.
- `--candidates` verifies the pins first, then prints the subset with documented source dates or edition IDs, grant links, credits, transforms, local assets and no outstanding explicit hold. This is a review queue. It does not export scenery or grant release permission. Regional indexes may cover many more files than the two windows. Bundling the indexes verbatim could advertise resources absent in the selection.

The [catalogue](../../../scripts/regional-manifest-sources.mjs) links each product to source, terms, credit and any hold. Each generated record includes its asset paths, sizes and SHA-256 values. The per-layer fingerprint includes those assets and the provider evidence. The overall fingerprint also includes geographic samples, confidence counts and seam checks. No wall clock, filesystem timestamps, host path, Git metadata or network state enters the fingerprints. Compare canonical built data rather than the whitespace of printed JSON. Review pins are a baseline for tests, not proof of authorship or acquisition rights.

## Geographic and height contract

[The ENLB frame](../../../src/simulation/local-frame.js) uses WGS84 angles, 62.235° N, 8.245278° E, simulation MSL origin 583 m. Positive X is east and positive Z is south. One degree north measures 111320 m in this approximation. Longitude uses the cosine of the origin latitude. Keep this existing local transform when reproducing a tile. Its distances diverge from geodesic distance over longer routes. Project-specific physical vertical datums and measurement dates are **unverified** unless recorded by the individual source. Do not infer NN2000 from EPSG:25833, from the asset date or from the simulator's MSL units.

Each box has nine by nine probes at 1250 m intervals including the perimeter. Coordinates and heights are rounded for repeatable comparison. Decimal places are not an accuracy claim. The audited tile slots intersect a closed box. They do not represent the larger prefetch window.

| Evidence | ENLB airfield | Romsdalsfjord |
| --- | ---: | ---: |
| East bounds in metres | −5000…5000 | −35000…−25000 |
| South bounds in metres | −5000…5000 | −43000…−33000 |
| Finite offline contact heights | 81 | 81 |
| Included z10 fallback contact heights | 0 | 81 |
| Finite visual elevation inputs including fallback | 81 | 81 |
| Finite weather relief samples | 81 | 81 |
| Classified cover samples | 81 native | 81 regional |
| Nonzero SR16 records including harvest flags | 37 | 32 |
| z10 shared nodes checked | 256 | 1024 |
| Alpine shared nodes checked | 3204 | 3204 |
| Unequal paired nodes | 0 | 0 |

**Interpretation.** Confidence records count available evidence. They are not calibrated probabilities. Null means missing. Zero can be sea level. A missing stock record is not proof of a clearing. The visual input is [Alpine detail](../../../src/scenery/terrain/alpine-detail.js) over the offline query. Inside the central 16 km square it returns the local contact value, even when neighbouring Alpine files are present. This measure precedes photographic ring morphing, coastal cuts and synthetic relief. [M28](../../m28-validation.md) independently supplies the atmospheric field. The sampler does not fetch fine online Terrarium heights.

The centre fjord probe at 62.5763582° N, 7.6667751° E highlights why these fields stay separate. ESA class 80 and a 0 m Alpine visual input coincide with 18.94 m coarse fallback contact and 6.28 m atmospheric relief. The coarse sample is unsuitable for inferring sea level. Profile nearby coast-mask crossings and compare against approved independent controls before changing any physical query. The [inland water index](../../../src/scenery/bjorli/bjorli-water-data.js) independently fixes Lesjaskogsvatnet at 611 m at (7000, 1000), beyond the audit square. Five probes along the mapped runway retain 583 m. The local Rauma profile falls from 611.00 to 314.36 m with no rises across 3724 samples.

## Release boundaries and fallbacks

The initial inventory has **33 records, 180 files, 16 candidates and 17 holds**. Use [the original credits](../../../ATTRIBUTION.md) together with these records. The principal sources were checked against [Kartverket's terms](https://www.kartverket.no/api-og-data/vilkar-for-bruk), [NIBIO open downloads](https://www.nibio.no/tjenester/nedlasting-av-kartdata), [ESA WorldCover](https://registry.opendata.aws/esa-worldcover-vito/) and [OSM terms](https://www.openstreetmap.org/copyright). The current NVE catalogue did not establish the historic licence version for the local exports. The review does not archive signed grants or complete licence snapshots.

- Keep each grant and exact credit with the distributed data. Identify modifications, retain required notices and review ODbL source availability and derivative database obligations. Check each project's actual acquisition terms, distribution rights, commercial use and any downstream requirements again before shipping. A known release date or a checksum alone cannot clear rights.
- Hold Esri imagery, mosaics, traced layers and derived town roof colours. The older Trollveggen height exports have separate terms. Preserve their original attribution. Resolve unknown editions for local masks, DTM10 and z10 before new redistribution. Hold uncertain NVE products and mixed derivatives pending review.
- Fallback descriptions identify safer alternatives or an intentional omission when a layer cannot be packaged. They never modify the current game. A fallback referenced by name must pass its own checks. For example, a new standalone DTM1 export depends on a cleared DTM10 edge source. If a physics-critical height cannot be supplied, block that route in the proposed pack. Never silently replace unknown elevation with zero.
- Coverage concerns these two windows and selected connecting-route dependencies. It excludes unrelated standalone areas, full material licensing, runtime transforms after rendering, unpinned streamed assets and full-route geographic verification. Reusable regional layers are audited locally. The complete national data collection and every asset in the application remain outside this approval process.

## Decision record and verification

**Decision, experimental.** Existing pack indexes differ in coordinate systems and rights metadata. Adding runtime manifest fetches or forcing all layers through a common raster would introduce dependencies and discard native detail. Keep the original loaders, project masks in their native grids using existing transforms, and join them at review time. This adds no in-flight resources. The offline implementation performs extra file reads and image decodes. A missing or corrupt required input should fail the audit even when the simulator can recover at runtime.

**Validation.** The commands above passed on Node 22.23.5. All 49 checks passed including repeated manifest construction, rejection of a changed or missing layer, licence omission, valid zero heights, seam mismatch detection, source-to-local coordinate round trips, fallback, cancellations, bounded loading, eviction and disposal. These are independent of [browser frame timing](../PERFORMANCE_BUDGET.md).

**Next review.** Change acquisition metadata only alongside preserved terms and source version evidence. Inspect the updated layer versions, changed files and probe deltas. Investigate unexpected source differences before accepting new expected values. Compare current and proposed outputs using the same generator revision. If review fails, retain the prior input version and pins. The generator never writes to the runtime or to the review file.

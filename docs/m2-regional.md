# M2 regional endurance and atmospheric coupling

The [M1 architecture](foundation-engineering.md) and [baseline](foundation-results.md) remain the starting point. Work continued on feature/m0-m1-simulator-foundation. Four native specialists covered terrain, atmospheric simulation, rendering, and independent verification. The lead integrated game.js, streaming reservations, live flight, cockpit replay, and the JSBSim comparison. The AS 33 Me asset tree and JSBSim data are unchanged.

## Decisions and API

- Bjorli weather now calls [atmosphereMsl and atmosphereSample](../src/simulation/bjorli-terrain.js). As in M1, x is east and z is south in metres relative to ENLB. Elevation is simulation MSL. The solver subtracts 583 m for local y. JSBSim contact remains on elevationMsl with the original detail priority and runway shaping. The legacy scenery sampler remains available for graphics and training overrides.
- Weather and wheel contact have different spatial requirements. In the last 240 m of the 8 km half-width DTM10 square, apply a smoothstep blend towards the permanent Terrarium base. The margin uses the larger absolute horizontal coordinate. This width spans about seven z11 texels. It is an engineering choice for derivative continuity. Do not interpret it as a surveyed correction. The weather lookup uses a global pixel-centre lattice and reads neighbouring pixels across tile boundaries. Missing halo pixels clamp locally. Prefer z11 then z10 before temporary z12 and z13 detail. Metadata includes terrariumWeight, streamDependent, nominal resolution, source and land class.
- Preserve existing thermal heating factors, wind, ridge, wave and rotor coefficients. Use terrain-derived land class, water exclusions, heights and slopes. Missing central ground returns null AGL and background horizontal wind. An incomplete ridge stencil suppresses ridge forcing. Incomplete trigger cells retry instead of caching invented terrain. A previously valid thermal anchor can still live for 48–72 simulated seconds. Ridge-cloud caching lasts five seconds. Bjorli remains synchronous. The experimental Molde worker is unchanged.
- Inspect game canvas dataset.terrainAir with `&foundation=1` in live flight. Each weather update records both ground references and a 110 m atmospheric stencil at the same position. weatherProfile.terrainCoverage counts queries, misses and incomplete ridge stencils. The solver uses multiple spatial scales. The diagnostic stencil alone does not determine lift.
- The [stream](../src/scenery/terrain/terrain-stream.js) now protects both current and requested footprints and resident normal halos during eviction. Overlapping rings share pending elevation reads. Failed reads may retry and late completions after teardown cannot repopulate the cache. heightRequests, heightJoins and heightUpdates expose pending reads, reused reads and reservations. The 48 MiB limit is soft for protected detail. Permanent z10/z11 data is separate.
- The Babylon atlas releases its shared staging texture on a permanent partial-copy failure or device switch. terrainAtlas records created, released, liveAtlases, atlasBytes and peakAtlasBytes. Bytes describe base RGBA8 pixels, excluding mipmaps, driver overhead and other textures. The standard surface shader blends grass, soil and gravel across mask values 0.06–0.14 around the former abrupt 0.1 threshold. No new scans or imagery were imported.

## Independent tests and comparisons

Use Node 22.12+ on the 22 line. Run from repository root with local history for 6643ec5 (M0) and ff52a29 (M1). The initial data fetch writes into ignored tmp/m2-qa. Later runs check the aggregate SHA-256 of 73 Terrarium PNGs and the two existing Kartverket rasters. Do not update the expected digest without reviewing provider changes.

```sh
node scripts/m2-verify-terrain.mjs --fetch --flight
node scripts/m2-verify-terrain.mjs --flight
node --test tests/m2-*.test.mjs tests/foundation-*.test.mjs
npm run test:foundation
npm run build -- --outDir tmp/m2-final
node scripts/regional-flight.mjs tmp/m2-final
node scripts/regional-endurance.mjs tmp/m2-final
node scripts/regional-endurance.mjs tmp/m2-final cinematic --focus
node scripts/foundation-benchmark.mjs tmp/m2-final
```

For historical regional replays use the current runner against production builds of each revision. This run built isolated archived src and index.html trees with shared, unchanged public data, aircraft assets and dependencies. Those builds used the flight entry alone. The candidate used the normal multi-entry build. Do not attribute absolute heap differences to code alone. Retain each output directory printed by the runner. All raw JSON, captures and provider tiles stay local.

### Weather, flight and resource probes

The independent audit imports each archived weather module against the same pinned terrain, with the M0/M1 terrainAtWorld weather convention reproduced separately. It does not reconstruct M0 mesh contact. A fair profile with 6 m/s westerly wind and zero turbulence samples 580 pairs one metre apart across the four DTM10 edges at 300 m above the local boundary height.

| Measure | M0 | M1 | M2 |
|---|---:|---:|---:|
| Absolute weather height step p95, m | 6.573 | 6.573 | 0.338 |
| Maximum weather height step, m | 13.567 | 13.567 | 0.826 |
| Absolute ridge velocity step p95, m/s | 0.022603 | 0.022603 | 0.000955 |
| Maximum ridge velocity step, m/s | 0.06344 | 0.06344 | 0.00308 |
| Apparent dry thermal candidates in wholly missing field | 225 | 225 | 0 |
| Valid dry candidates within 7.5 km on both axes | 131 | 131 | 131 |
| Detail entries after 1,000 overlapping updates, four-entry synthetic budget | 1,002 | 1,002 | 4 |
| Staging MiB retained after injected copy failure | 6 | 6 | 0 |

An independent replay traversed the [regional corridor](../benchmarks/regional.json) three times out and back at y = 850 m, 300 seconds per leg. It sampled the weather every 12 ticks over 216,000 ticks. Both M2 runs produced identical hashes across 18,001 finite air vectors. Absolute ridge velocity p95 changed from 0.259 to 0.263 m/s. Absolute thermal p95 remained 3.50 m/s. M2 terrain cells and thermal sites stabilized at 123 and 122 by the first turn. Parcels evolved from 1,240 at that turn to 1,467 at the end. This is a prescribed 61.04 km atmospheric probe.

The separate [unpowered Me glide](../scripts/regional-jsbsim.mjs) uses the same contact sampler for all comparisons to isolate changes in weather. It starts 1,500 m above ENLB at heading 112°, trims for 58 kt, holds the elevator command and advances the WASM engine for 36,000 ticks at 120 Hz. The harness updates wind every 12 ticks with the existing quarter-second filter. It omits interactive inputs and wing torque. M0 and M1 weather produced identical flight hashes. M2 at 30 and 144 presentation FPS produced identical flight hashes. M2 finished 8,504.81 m east and 4,091.28 m south at y = 925.00 m, versus 8,501.45 m east and 4,092.08 m south at y = 922.30 m for both baselines. This demonstrates repeatability and changed atmospheric forcing. Independent atmospheric truth data is still needed for accuracy.

### WebGPU endurance

MacBook Air M5, 16 GB, macOS 26.6.2, headless Chrome 159.0.8154.108, WebGPU, standard profile, low cloud quality and high trees. See benchmarks/foundation.json for weather. The accelerated 1280 × 720 paused cockpit track starts 24 m above ENLB, reaches x = 9,400 m and z = 3,890 m outside DTM10, and returns three times. It uses the existing view-track replay, 420 poses per leg, an instantaneous turn and 3.5 s dwell. CDP collection occurs after each dwell outside timing windows. This stresses streaming much faster than flight speed. Some loads remained active at collection. Node work overlapped parts of these stress runs, especially M1. The results below characterize residency and do not establish a throughput improvement.

| Build | FPS | p99 ms | Return JS heap MiB, laps 1 / 2 / 3 | Final detail MiB | Decoded evictions | Partial atlas updates |
|---|---:|---:|---|---:|---:|---:|
| M0 | 59.04 | 33.3 | 243.43 / 245.59 / 247.66 | 41.25 | 7,926 | 45 |
| M1 | 56.48 | 33.4 | 243.92 / 245.55 / 247.38 | 40.25 | 8,799 | 60 |
| M2 | 58.54 | 33.3 | 227.19 / 229.74 / 231.25 | 41.25 | 8,810 | 56 |

All final imagery queues had zero active jobs. M2 had four joined height reads, seven resident photographic atlases (170 MiB base), 233 cached Babylon textures and 48 MiB decoded imagery. JS heap rose 4.06 MiB from first to third return. Backing storage rose from 448.51 to 455.40 MiB. These windows do not establish a plateau or identify a leak. The actual route stayed under the height limit. The continuous-load test is the evidence for improved eviction under pressure.

```sh
node scripts/regional-compare.mjs tmp/regional-lclsZw tmp/regional-P4Yzd2 tmp/regional-99ZbEm
```

### Live boundary crossing and matched scenarios

The separate 1920 × 1080 Chrome flight used the same M5, standard profile, high trees and low clouds. Free flight started 7 km east at 4,000 ft AGL in fair air with terrain flow enabled. The script selected 4× and sent no stick commands. From 7,014 to 8,602 m east it captured 457 distinct weather samples. All aircraft-centre samples were available and finite. Reported atmospheric AGL matched the weather surface within 1 mm and JSBSim matched contact within 1 cm. Of 768,881 solver queries, 221 had missing terrain, with zero incomplete ridge stencils. The largest same-position difference between the weather and contact surfaces was 12.52 m. Keep the broad atmospheric surface out of ground contact and flight instruments. Evidence is in tmp/regional-flight-8CRn77.

Used the five unmodified [M0/M1 scenarios](foundation-results.md) at 1920 × 1080 on the same laptop and browser, with separate, sequential browser runs. Four scenes are stationary and cross-country is live for 30 seconds. Both baseline comparisons passed the laptop check. M2 median 16.7 ms, p95 16.7–16.8 ms, p99 16.8 ms. GPU timing remained unavailable. Small CPU differences are single-window observations.

| Scene | FPS M0 / M1 / M2 | CPU ms per frame M0 / M1 / M2 |
|---|---|---|
| Valley | 59.80 / 60 / 60 | 10.36 / 8.76 / 8.88 |
| Ground | 59.80 / 60 / 60 | 4.32 / 3.72 / 3.91 |
| Ridge | 60 / 60 / 60 | 7.54 / 7.39 / 7.48 |
| High | 60 / 60 / 60 | 7.29 / 7.23 / 7.26 |
| Cross-country | 59.67 / 60 / 60 | 8.73 / 8.53 / 8.48 |

```sh
node scripts/foundation-compare.mjs tmp/foundation-run-83IUj8 tmp/foundation-run-OCujTN
node scripts/foundation-compare.mjs tmp/foundation-run-kGIQk3 tmp/foundation-run-OCujTN
```

Standard cockpit captures show consistent panel geometry, terrain outlines and runway registration at preview scale. Distant photography remains soft. The paused navigation display still reads POSITION LOST, and the live end frame shows mostly sky. Neither view can establish close material quality across the region. The accelerated return shows an abrupt vertical tonal change near the centre in both M1 and M2. Its cause remains unresolved. No open geometry gaps were obvious in the reviewed views.

### Acceptance and remaining work

| Gate | Result | Evidence |
|---|---|---|
| Bjorli weather input continuity and missing data | PASS | Real DEM differences across 580 crossings, synthetic missing patches, valid thermal cells and stable detail promotion checks |
| Reproducibility | PASS | Full air vector replay and matched 36,000-tick weather-coupled glides |
| Rendering lifecycle | PASS | A z18 HTTP 404 recovered on request two with zero remaining fallback tiles (tmp/m2-recovery.log). Injected crop failure released staging. Two zoom cycles on the cinematic profile at 1280 × 720 alternated between four z15 patches and one z16 patch. Resident atlases followed 11 → 8 → 11 → 8 → 11. 21 created, 10 released, 174 MiB base peak. Captures in tmp/regional-KH1w7q. |
| Production smoke, build and existing checks | PASS | Vite 8.2.2 build with large chunk warning, 1,275 npm tests with zero failures or skips, 242 focused tests plus water type check. Unsupported WebGPU messaging, cockpit, controls, sky, forest and zero changed bytes on the atlas comparison. See tmp/m2-suite.log, tmp/m2-acceptance.log and tmp/m2-smoke.log. |
| Frozen aircraft and laptop target | PASS | No aircraft or JSBSim data changes. All five short scenarios above 30 FPS. |
| Long-session memory plateau, actual VRAM and RTX 5070 Ti | NOT VERIFIED | Three return visits, driver memory unavailable and no desktop reference machine. |
| Surveyed contact and meteorological fidelity | NOT VERIFIED | Pinned raster checks measure numerical continuity. No independent vertical datum control, wind soundings or thermal observations. |

Next, run an hour-long paired replay with identical bundles and offline licensed imagery, wait for idle queues at the same positions, and separate retained scene data from browser cache and worker growth. Verify contact and mixed-resolution weather gradients against surveyed sections and recorded air data before changing physical coefficients. Keep the existing imagery rights review open.

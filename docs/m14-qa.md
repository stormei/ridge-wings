# M14 independent headless checks

Run from the repository root with Node 22. The first command fetches any missing Terrarium centreline PNGs into ignored storage under `tmp/m14-audit`. It checks their combined SHA-256 before replay. The second run is offline.

```sh
node scripts/m14-verify.mjs --fetch
node scripts/m14-verify.mjs
node --test tests/as33-flight.test.mjs tests/as33me-flight.test.mjs
```

The reference is M13 commit 38805fc. Both shared and electric AS 33 presets, the two aircraft directories and JSBSim data were checked for tracked changes. Both aircraft tests passed. The pre-existing change to the default aircraft selector is outside this comparison.

## Method

Eight straight routes diverge from ENLB in 45° steps in the simulator's local plane. Each travels 200 km over 3,600 simulated seconds. Samples include both endpoints. Each stream is allowed to settle at every one-second step. These are accelerated position replays using the production schedulers and data, with a stub mesh lifecycle and local file reads. They measure data availability and resource counts independently of GPU work. The audit uses no browser, aircraft integration, wall-clock flight, simulated network latency or WebGPU timings. The browser endurance pause remains in effect.

For elevation the audit uses 209 pinned Terrarium z11 tiles, Kartverket departure rasters and the new regional horizon pack. The moving cache starts empty to avoid relying on preloaded stationary meshes. Points off the prescribed paths deliberately lack online z11 detail and exercise parent expansion. The oracle holds the complete route z11 set, separate from the moving cache. The check compares the simulated contact query to that oracle at every position and separately requires a finite atmospheric height. It does not test streamed z12 or z13 data, canopy placement or real imagery quality.

## Measured results

On macOS 26.6.2 arm64 with Node 22.23.5, all 28,808 positions returned finite contact and atmospheric heights. The cache peaked at 146 moving tiles, including 121 z10 mesh handles. Routes used 845 distinct packed horizon PNGs and forced 878 off-route expansions. Teardown returned cache and mesh counts to zero. The external verification fixtures are excluded from resident counts.

Regional WorldCover peaked at nine resident tiles. Of the 28,808 positions, 1,700 had unknown classification. All of those sampled at or below 1 m MSL. The northwest route enters the area without an offshore WorldCover source. Northern and northwestern paths also encounter negative Terrarium values down to −721.5 m offshore. A finite query does not establish a usable sea surface. The inland east, southeast and south paths had minimum sampled elevations of 477.1, 158.5 and 410.1 m respectively.

The audit independently read all 576 hydrographic tiles and verified identical payloads for duplicated feature IDs. The final inventory contained 85,374 lake parts and 428,921 river reaches. These are separate parts, not counts of named bodies of water. An earlier pilot manifest counted some parts outside the tile extent. The corrected generator matched the independent inventory.

The eight routes visited 260 distinct hydrographic tiles with 40,433 distinct lake part IDs. At most 14 hydrographic tiles were resident after scheduling. There were zero missing centre tiles and zero skipped lake parts. In 1,055 positions the regional mask classified the point as a lake. Independent polygon containment probes sampled up to five candidate lakes per tile and checked their interior water levels against the mask. All 1,516 comparisons passed within 1 cm, including repeated tile loads. These comparisons check representation consistency only. They cannot establish surveyed elevations or the completeness of the upstream inventory.

A separate artificial lake and island crossing four tiles verified the sign and orientation of the masks, recovery after a forced tile read failure and release on disposal. The full-route checks drive the hydrography scheduler and tile builder in process. They do not measure worker latency, rendering speed or river surface visibility.

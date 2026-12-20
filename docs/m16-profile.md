# M16 · Rauma surface profile

The build script traverses 34 downstream reaches of the [M14 ELVIS river network](m14-data.md) between the outlet of Lesjaskogsvatnet and the last complete main reach inside the 16 × 16 km Bjorli DTM10 square. It retains the 345 original M14 polyline vertices. The 22,337.36 m cumulative distance starts at (6261.7, 710.3) and ends at (−7269.2, −7924.6) in simulator metres east and south. The source footprint extends to z = 815.9 m. The script reads the existing Kartverket DTM10 and the local blended DTM1 grid. See [attribution](../ATTRIBUTION.md).

The script samples 3,724 cross sections spaced approximately six metres apart. The lower quartile of nine samples spanning ±12 m reduces high bank and isolated pit influence. A three-station median rejects spikes. Pooling adjacent rises fits a non-increasing surface, followed by a five-tap smoothing filter. The first 150 m include a taper from the fixed lake level of 611 m MSL to the terrain estimate, correcting a 10 cm difference at the outlet. The downstream level is 314.36 m MSL. Compared with the original cross-section estimates, absolute adjustment is 0.442 m at p95 and 2.349 m maximum. These are internal differences, with unknown error relative to surveyed water levels.

The synchronous `riverProfile(x,z)` query uses a 128 m spatial index and the nearest ELVIS segment inside 96 m. Beyond that range it returns null. Distance is unsigned, station increases downstream, level is in metres MSL without a visual offset, and grade is a non-negative height drop per horizontal metre. Tangent and grade use a 24 m chord and baseline shortened at the ends. Distance alone cannot identify wet ground. In close bends the nearest segment may switch, and vegetation, tributaries, islands and seasonal water levels need separate treatment. The profile contains no discharge, depth or hydraulic simulation.

Run the following commands from the repository root using Node 22. The first rewrites the generated data. The second verifies the committed output without writing files.

```sh
node scripts/m16-profile.mjs
node scripts/m16-profile.mjs --check
node --test tests/m16-profile.test.mjs
```

All three tests passed, including centreline sampling at no more than two-metre intervals and exact reproduction of the generated module.

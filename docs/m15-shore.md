# M15 · Lake shoreline distance

The [hydrography worker](../src/scenery/water/hydro-worker.js) builds one [shoreline field](../src/scenery/water/regional-shore.js) for nearby lake shading. This adds no imported data. It reuses the [M14 NVE masks](m14-data.md) and the [Lesjaskogsvatnet OSM rings](inland-water-quality.md). The primary lake enters only the optical raster. Water levels, terrain meshes, contact and atmospheric sampling are unchanged.

The field covers 4,096 m square on the existing four-metre east/south lattice. An even-odd scan conversion preserves mapped dry islands. A separable Euclidean distance transform computes the nearest dry texel centre. Subtracting half a cell approximates the bank position. The shader receives unsigned distance, with zero over land and 255 at 128 m or more. This value describes horizontal distance. Underwater depth inferred from it is illustrative. Narrow inlets, sub-cell islands, missing neighbours and map offsets can affect the result.

The moving window follows 512 m anchors. A 132 m border beyond every edge maintains continuity during shifts. A request includes at most four local sparse masks. The bridge checks the anchor and mask IDs once per second and permits one request in flight. The response transfers a 1 MiB byte array and its origin together. The worker's main scratch grid is 1,090 × 1,090 unsigned 16-bit cells. These sizes exclude sparse masks, transfer overhead, other buffers and GPU memory. The shared lake material carries the most recent field. Setting scenery15=0 disables this work. Inspect hydro.shoreUpdates and hydro.shoreFailures in the game canvas dataset.

Run the focused checks from the repository root.

```sh
node --test tests/m15-shore.test.mjs tests/m15-qa.test.mjs tests/m14-stream.test.mjs
```

Checks cover four-tile intersections, a dry island, diagonal distances, an off-window bank, identical overlapping texels after a shift, primary lake isolation, remote lake alignment and a simulated worker failure and disposal. Browser inspection belongs to the integration report.

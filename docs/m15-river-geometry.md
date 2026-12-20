# M15 · Regional ELVIS mesh refinement

The regional path in [river-water.js](../src/scenery/water/river-water.js) accepts an explicit `{elvis:true}` option. The OSM and mapped-bank paths retain their previous behaviour. The new path preserves a valid single segment of 15 m or less and skips consecutive points closer than 10 cm. It samples terrain every 6 m or less and keeps the 18 cm visual offset and level cross sections. This increases terrain queries and triangle counts. The drape may still intersect steep banks or rise locally with terrain errors.

At bends the cross section follows the bisector of the upstream and downstream unit vectors. A limited mitre maintains the estimated perpendicular channel width while constraining inside banks on short runs. Extreme turns above approximately 166° use independent ends. The two-vertex row and six-index quad remain compatible with the local river and lake exclusions. ELVIS width is inferred from stream order. Junctions are separate strips and can still overlap.

The current shader receives a nonnegative downhill grade sampled over the centreline distance. It uses the first stations at least 12 m upstream and downstream, clipped to the reach ends. This reduces sensitivity to short DEM steps and avoids inflated grades from cutting corners at bends. It does not infer measured flow or change flight physics.

Run from repository root with Node 22.

```sh
node --test tests/m15-river-geometry.test.mjs tests/m15-river.test.mjs tests/river-water.test.mjs tests/m14-stream.test.mjs
```

All 16 tests passed. Four packaged Bjorli and Upland tiles yielded 3,321 reach instances, including any duplicated boundary features. All 603,492 triangles had positive projected winding in the flat-ground fixture. The checks do not measure browser performance or terrain clipping.

# Bjorli M6 forest geometry

The [vegetation research guidance](research/VEGETATION.md) calls for variation in whorls, damaged limbs, taper and the shared canopy envelope. [Branch templates](../../src/scenery/vegetation/species.js) and [closed middle crowns](../../src/scenery/vegetation/stand-crowns.js) implement a procedural interpretation. No Microsoft models, SDK code or third-party assets were used.

## Scope and trade-offs

With the Bjorli M6 flags enabled, the existing natural woodland templates are generated once per flight. The shape change applies to these shared templates throughout the Bjorli flight, including trees beyond the mapped 10 km square. Stand masks, individual dimensions, contacts and geographic limits on survey sampling retain their independent behaviour. Disabling terrainM6 restores the previous templates. The switch adds no page types, instances, per-frame generator or GPU resources. Original template disposal remains in the forest batch owner. Aircraft, physical contact, wind phase inputs and distant atlas are unchanged by this geometry work.

At close range a terminal taper replaces the almost coincident second ring on each secondary twig. Drooping spruce, cupped pine and trailing birch forks have different elevations. Pitched spray ridges follow the local branch frame and retain the existing needle and leaf maps. At middle range the same eight form slots per species vary lateral reach, eccentric leaders, pitch, lobe base and tier count. A closed six-sided ring per group retains its own constant UV group ID for shader animation. The geometry remains a coarse silhouette proxy, particularly at the nearest end of the middle range. Positions and proportions are hypotheses, not botanical survey data.

## Geometry checks

Working tree on b4cfc8c4 with te30 as control. Node 22.23.5 on the M5 host. Counts are per immutable prototype before instancing or culling. Middle figures average all eight variants. The coverage test projects each template orthographically at four azimuths into a 96 × 96 mask spanning 1.6 diameters and one height. It compares the mean occupied fraction across the same species and level. It does not include alpha tests, wind, dynamics, camera perspective, atmospheric light or GPU cost.

| Species | Near triangles | Mid triangles | Near coverage | Mid coverage |
| --- | ---: | ---: | ---: | ---: |
| Spruce | 4790 → 4112 | 106 → 94.5 | .397 → .395 | .231 → .228 |
| Pine | 3320 → 2852 | 100 → 90 | .376 → .389 | .164 → .174 |
| Silver birch | 3458 → 2996 | 100 → 90 | .346 → .362 | .302 → .281 |
| Mountain birch | 3194 → 2768 | 100 → 90 | .348 → .357 | .315 → .298 |
| Other deciduous | 3626 → 3140 | 100 → 90 | .346 → .353 | .277 → .273 |

The [new checks](../../tests/te6-forest-geometry.test.mjs) cover shape determinism, finite streams, preserved trunk base, indexed triangle and vertex budgets, silhouette coverage, winding, closure and the cluster ID. The existing stream hash regression checks the normal path with the trial disabled. Fifty tests passed.

```sh
node --test --test-concurrency=1 tests/{te6-forest-geometry,te3-forest,vegetation-assets,vegetation-batches,vegetation-cinematic,vegetation-lod,vegetation-species,vegetation-motion,m92-forest,m126-forest,m131-forest-output,bjorli-forest}.test.mjs
```

Review low-pass and cockpit results separately. The projection test cannot establish LOD continuity or 60 FPS. Dense forest, bank, meadow and canopy views should be revisited in motion before wider rollout.

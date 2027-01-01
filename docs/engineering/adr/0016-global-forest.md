# ADR 0016 · Use one botanical forest across flight sites

31 December 2026. Replaces the geographic activation decision in [0015](0015-enlb-norway.md). The sustained frame target remains under test.

## Decision

All rendered vegetation loads the matched botanical mesh, photographic inputs and projection bank by default. Choose the existing standard or cinematic layout for the site. Publish the set together so a pack failure never pairs botanical UVs with procedural textures. Abort the failed attempt and load the procedural set. The explicit rollback switch is `?botanical=0`.

Keep species placement, terrain contact, local exclusions and habitat data with each site. The Norwegian palette applies to Norwegian sites. Reusing four forms per tree family outside Norway trades local botanical specificity for coherent geometry, lighting and silhouettes. Mountain birch and other deciduous trees remain proxies.

## Rationale

The [previous build](../enlb-norway.md) kept excess leaf overlap, and the standard atlas enlarged crowns at low resolution. Reducing stand density would change forest geography. Instead preserve the shoot count, orient middle envelopes with measured growth, use an area-calibrated cutoff and cull off-screen meshes. The new page budget costs 4 MiB of additional source and destination storage combined. Uncompacted pages retain their ordinary drawing path.

See [verification](../global-forest.md) for the difference between offline coverage, live site checks and frame timing.

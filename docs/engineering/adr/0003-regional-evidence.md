# ADR 0003 · Fingerprint the source layers before changing regional scenery

**Experimental · Terrain and QA · 31 December 2026.** [Backlog 2](../BACKLOG.md) covers two 10 × 10 km windows on the working M2–3 tree based on `b4cfc8c4`. It starts the data review for [the surface trial](0001-regional-surfaces.md).

## Problem and evidence

The local elevation and cover packs use different dates, terms, sample conventions and grids. A continuous image can conceal a coarse fallback. The [Norwegian data review](../research/NORWEGIAN_DATA.md) identifies why each source and transformation needs an independent record. At the centre of the fjord trial the visual input, coarse contact fallback and atmospheric field return three different elevations.

## Alternatives and decision

Leaving the credits and unversioned inputs alone cannot detect silent replacements. Reprojecting all inputs onto one new runtime grid would change interpolation and require fresh distribution review. Instead use the [offline generator](../../../scripts/regional-manifest.mjs), [source catalogue](../../../scripts/regional-manifest-sources.mjs) and [review pins](../regional/review.json). Compare the original grids at shared nodes and use existing simulator transforms for sparse geographic probes. Keep a provenance hold separate from missing coverage. Interpret confidence as evidence counts. Adjacent matching edges establish continuity at those nodes only.

The cost is offline file reads, decoding and hashing. The game loads no new files, creates no additional resident or GPU resources and continues using existing fallback rules. No imported assets or new distribution grant. The proposed release process must exclude unresolved layers and their dependent derivatives even if the current local game loads them.

## Acceptance and rollback

[Results and reproducer](../regional/README.md) include repeated builds, mutation tests, coordinate checks, seams, unchanged airfield and water references and the unresolved source list. Release acceptance remains open pending complete rights evidence, geographic verification and derivative review. Reject an unexplained fingerprint change. Restore the previously reviewed inputs and their pins together or omit the affected layer from a proposed package. No migration or runtime rollback is needed.

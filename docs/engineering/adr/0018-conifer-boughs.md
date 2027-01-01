# ADR 0018 · Stem-connected conifer boughs

1 January 2027. Extends [the simulator-wide botanical path](0016-global-forest.md) and [projection work](0017-forest-projection.md).

## Decision

Use closed tapered boughs instead of independent rounded volumes for middle-distance Norway spruce and Scots pine. Attach each bough to the existing three-section stem. Use measured canopy samples for direction, extent and roll. The spruce droop and pine lift are modelling assumptions. Aerial scans do not resolve every attachment or twig.

Each bough has five vertices and six triangles. The two axial endpoints enclose a triangular cross-section. Choose the number and spread with the existing six-view silhouette scorer, then adjust width, height and length per branch while rejecting inverted normals. This trades some extra offline baking work for a smaller runtime mesh. Keep all eight conifer variants and the same placement, detail ranges, texture maps and aircraft settings.

Use the existing UV and material channels to carry branch identity and progress along the limb. Restrict twist near the trunk and use progress for light transmission. Existing botanical near and middle bounds can be projected as upright cylinders. Calculate conservative support distances once per view including reflections. The renderer still retains the union of the two cameras.

## Alternatives and limits

Reusing the complete close tree at middle distance would multiply geometry work across thousands of instances. Adding more independent clumps would leave the original attachment problem. The boughs remain approximations and can still look angular. Fewer triangles can also cover more pixels. See the [geometry, raster and timing checks](../conifer-boughs.md).

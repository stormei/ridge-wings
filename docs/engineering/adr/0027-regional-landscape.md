# ADR 0027 · Shared terrain response and local reconstruction

**Experimental.** Terrain and rendering, 2027-01-01, working tree based on b4cfc8c4. Extends [0026](0026-enlb-imagery-mesh.md).

## Problem and baseline

The [ENLB trial](../m8-enlb.md) resolved imagery and terrain sampling but left flat verges and weak separation of turf, cuttings and mineral surfaces. Its local data cannot give other destinations the same coverage. Live flight also exceeded the 50 ms maximum frame interval.

## Evidence and assumptions

Use the existing [terrain research](../research/REFERENCE_INDEX.md) and [asset register](../../../ATTRIBUTION.md). Height, mapped footprints and imagery constrain placement. Moisture, verge depth, tyre wear and agricultural ridges are inferred. A dark pixel alone is insufficient evidence for a depression.

## Alternatives and decision

Keeping the previous rendering preserves budget but leaves the defects. Replicating a unique survey atlas everywhere needs data and residency that most destinations lack. Instead use world-space scan samples and terrain derivatives already available across detailed rings. Use the existing rolling relief worker for slope erosion and mapped roadside profiles. Limit cultivated displacement to known parcels. Retain original contact heights. No changes to forest generation, lighting or LOD.

At ENLB only, bake signed centimetre residuals with the existing page format. Verify the digest and fall back to M2 on failure. The mask and packed page add worker memory and mesh detail. The shader adds arithmetic and conditional work. Regional roads borrow an existing gravel map, with one added albedo lookup. ENLB pavement uses two existing 2K maps. No extra terrain draw pass.

## Acceptance and validation

Apply [performance gates](../PERFORMANCE_BUDGET.md) to the same native Bjorli routes. Preserve wet coverage, protected footprints and contact values. Check off-site applicability independently. See [measurements and limitations](../m8-landscape.md).

## Rollback and follow-up

Use terrainM83=0 and terrainM84=0 for the previous terrain and ENLB pavement paths when field79 is off. The Norwegian road material is independent. Use the previous build for a full control. The optional M8.4 file can be omitted without a data migration.

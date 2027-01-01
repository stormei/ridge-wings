# M3 · Ground clutter in flight

The shared flight path adds small objects to the [M1 near mesh](terrain.md).
Use `groundClutter=0` in the flight URL to compare with the material layer
alone. The feature also respects the terrain realism and relief switches
and stays off in water and vegetation editors. The planner and separate
showcase renderer are outside this path.

## Appearance and placement

The three [original mesh templates](../../src/scenery/terrain/clutter-templates.js)
use separate instance batches. The bent forked log has cut ends, a tapered
profile and a darker underside. The uneven stone has a buried footing and
offset rim. The low herb has folded leaves and seed heads visible from above
or from the side. The logs and stones share existing forest floor and gravel
scans, respectively. Instance scale, orientation and colour vary by colony
and individual.

[World-space placement](../../src/scenery/terrain/ground-clutter.js) uses
the existing WorldCover classes, photo thumbnail, surveyed road and access
spans, runway geometry and flight masks. Tree cover favours woody debris.
Exposed uplands favour broken stone. Mown areas near the runway get much
shorter, sparser plants. The [Bjorli references](reference-research.md)
support keeping this managed strip open. The protected apron and runway
remain clear. Landscape features are inferred and have no collision
geometry. Local masks can miss unrecorded structures or narrow roads.
Individual colonies are procedural and are not surveyed inventories.

The instance matrix follows the slope and elevation of the rendered
triangle. The templates intersect the ground at their base. Long pieces
crossing a sharp slope change can still lift or bury one end. A full
terrain refresh may temporarily leave distant cells on the earlier surface
as replacements are generated from the camera outwards.

## Cost controls

- A 19 × 19 window of 10 m cells tracks the aircraft. Seeds depend on world
  cell coordinates. Rejection of a single candidate leaves neighbouring
  seeds unchanged.
- At most 14 cells refresh per frame. Each owns three possible colonies of
  up to six instances. The three preallocated CPU streams each have space
  for 6498 transforms and colours. Only occupied prefixes are submitted. A padded cone enclosing the main
  camera diagonal rejects objects outside the view. Check other viewpoints
  including reflection passes before promoting this optimization.
- Objects grow in over 320 ms and shrink over the last 42% of their
  individual range. The longest range is 80 m. This ends before the cell
  retires. Small objects disappear first. Above 115 m over the local
  ground the system skips generation and hides all batches.
- The game canvas exposes `groundClutterStats` with `wood`, `stone`,
  `herb` and `count` submitted instances. Counts do not imply on-screen
  visibility. For motion and timing evidence see [validation](materials.md).

## Checks

```sh
node --test tests/ground-clutter.test.mjs tests/ground-relief.test.mjs tests/m93-airfield.test.mjs tests/m41-rocks.test.mjs
```

All 29 checks passed. The new tests cover deterministic placement, slope
alignment, class selection, exclusions, capacity, late mask and height
changes, paused-camera uploads, altitude culling and disposal. See [timings](materials.md) for the separate browser measurements.

# Atmospheric physics isolated verification

The [execution report](../experiments/atmospheric-physics-challenge/execution/index.html) records the result of the approved thermal and ridge experiment. Candidate `22a8f3c` passed held-in verification and the reserved rotated ridge and shear scenarios. Its isolated changes move parcel evolution onto the simulation clock, use midpoint advection and fractional release timing, and enforce a ground tangent for the tested mechanical flow. A separately configured periodic ridge solver implements the neutral attached-flow reference. The stable browser path and both AS 33 flight models received no changes.

The science is bounded by the synthetic protocol. The periodic solver assumes uniform flow and small slopes. The thermal model retains an authored heat proxy, and the Allen oracle serves as an independent dry-convection comparator. The performance gate measured headless CPU samples. Browser flight and comparison against independent observations were outside the approved verification stage.

See [the execution instructions](../experiments/atmospheric-physics-challenge/execution/README.md) for the isolated checkout, tests, and fixed-input replay commands.

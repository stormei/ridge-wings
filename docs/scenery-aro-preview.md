# Årø in-game building preview

Select **Molde**, open **Scenery** and enable **Preview three reconstructed Årø buildings** before loading the flight. The direct route is `/?location=molde&aircraft=as33&aroBuildings=1`. The preview is opt-in for the current flight.

The existing Molde urban streamer batches the three Årø meshes alongside the regular buildings and uses the same terrain sampler and local coordinate transform. Preview vessels become visible after their water-route position is applied. The default Molde scene uses its original data and does not fetch the preview module.

The in-game assets reproduce the three fitted D06, D07 and D15 meshes with the corrected footings. Walls, finishes and footing depth are inferred. The independent registry coverage gate failed at 156 of 191 matches, so the wider reconstruction remains experimental. The preview scope is the three fitted buildings. [Engineering report](../experiments/aro-reconstruction-challenge/coverage-v3/implementation.md) · [Attribution](../ATTRIBUTION.md#årø-reconstructed-building-preview)

Run `node --test tests/molde-urban.test.mjs tests/urban-slate.test.mjs tests/runway-surface.test.mjs` for the affected regression checks. To check the normal game route in a browser, run the Vite dev server, select the option in the flight planner and start the Molde flight. The route loads the Årø module on demand.

Molde terrain requests Esri imagery with `blankTile=false` so the provider's missing-data message cannot become a ground texture. On a missing tile, the renderer crops the geographically matching area from the nearest available parent, up to three zoom levels back. Imagery can look softer where detail is missing. Other request failures still use the existing terrain fallback. Run `node --test tests/swiss-scenery.test.mjs` to check parent-tile addressing and outage handling.

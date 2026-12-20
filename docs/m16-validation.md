# M16 · Rauma riverbanks, terrain and flow

M16 is active in the default Bjorli terrain stream. Use the [Chute view](http://127.0.0.1:4173/?location=bjorli&aircraft=as33me&preview=cockpit&cockpitinspect=1&viewtrack=replay&sceneryreview=chute) with the development server. The M16 button reloads the same pose. Use Current for a low reflection view, Rapids for a steep reach and River for the airport. H hides the controls. The reference uses the same build with `scenery16=0` and M12–M15 active. M15 source checkpoint is `1e615d8`.

## Scope and integration

- [Kartverket banks](m16-data.md) define water and islands. [NVE centre lines and Kartverket heights](m16-profile.md) supply the direction, grade and a downhill surface over 34 connected reaches of the Rauma. The new path covers the main channel and mapped water within 96 m of this 22.34 km line. Regional ELVIS rendering still handles the other reaches. The river spans neither the entire country nor the full river system.
- [Signed bank distance](../src/scenery/bjorli/m16-channel.js) uses ring crossings, including holes, with distances capped at 14 m. Both the worker and the main render path fit a shallow bed from 0.32 to 2.57 m below the model surface. They blend over five metres outside the edge and taper near the corridor limit. The fit protects the runway and apron. Lakes take precedence in the terrain grid. The green channel of the existing lake texture now weights stone and gravel around N50 banks. The red lake discard channel remains intact.
- [Surface panels](../src/scenery/bjorli/m16-surface.js) use a common four-metre grid and 256 m squares. One panel is prepared each update, nearest first. Selection extends to 5.7 km from the eye and disposal starts beyond 6 km. Signed distance controls opacity. Flow turns towards the bank tangent in the shallows. To reduce steps around sharp bends, rendered heights blend nearby ELVIS projections within twice the distance to the closest segment. The raw centreline profile remains unchanged.
- [Rapids](m16-rapids.md) use moving tracers, turbulent patches and stationary breaks. The river and lakes share one 800 × 500 landscape target. Visible sloping water is grouped into half-metre elevation bands and competes with lake planes by estimated projected area. The selected river band uses a weighted mean elevation. Fragments with poor projection or large elevation differences fade to sky and hillside estimates. This limits the accuracy of reflections along long, steep reaches.

## Reproduction

Run on Node 22 with the existing dependencies. Start Vite separately and substitute its URL. The comparison command expects the folder printed by the views script. Raw captures, builds and provider archives belong in ignored local storage.

```sh
node scripts/m16-profile.mjs --check
npm run test:foundation -- --build
node scripts/m15-current-check.mjs http://127.0.0.1:4176/ --m16
node scripts/m11-views.mjs http://127.0.0.1:4176/ --m16 --motion
node scripts/m11-compare.mjs tmp/DIRECTORY --m16
```

The [independent checks](m16-qa.md) cover real data alignment, panel joins, terrain intersections and flight-state isolation. The foundation run passed 234 simulator, 160 Babylon, 42 water and 8 LS8 tests, water type checking and production bundling. The surface traversal released 117 distinct panels. Across wet triangle edges in that walk, the maximum vertical change fell from 8.17 m with nearest-segment sampling to 2.87 m with blending.

On Apple M5, 16 GiB, Chrome 159 WebGPU, 1440 × 900 at device scale 1, high trees, low clouds, 21 June at 14:00 and 12 knots, all four M16 views selected a river reflection with terrain and forest draws. The controlled shader fixture held reflected light fixed. At grade 0.003 and full relative depth, a 0.25 s interval gave the best image match at +7 pixels eastbound, −7 westbound and zero for still water on a 5 cm grid. This verifies direction in the fixture. It does not measure actual river speeds.

The AS 33 Me and JSBSim data are unchanged. No extended browser benchmark or continuous flight test ran. Speeds, whitewater, eddies and bed depth are estimates. Narrow channels and islands may be lost at the mesh spacing, terrain can intersect water on coarse grids, and sloping imagery can still stretch. This work does not model seasonal discharge, surveyed riverbeds or hydraulic interaction with aircraft.

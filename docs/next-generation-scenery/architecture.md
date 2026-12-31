# M0 scenery architecture audit

This describes the flight path at `45c4741c`. The [previous ground validation](../bjorli-10km-validation.md) records the earlier physical relief and scan work. Its flight numbers predate the latest cloud shadow adjustment. Use fresh matched captures for M1.

## Where detail is lost

| Stage | Baseline behaviour | Implication for M1 |
| --- | --- | --- |
| [Flight grid](../../src/app/game.js) | Moving photographic rings surround the aircraft. The near ring normally covers eight z18 tiles across. Bjorli, Schänis, Voss and Starmoen start at 320 segments, many other sites at 112. Schänis and Molde have higher zoom overrides. | At 62° N a z18 ring spans roughly 575 m. Nominal spacing is about 1.8 m at 320 segments and 5.1 m at 112. Coarse locations need broad forms. A blade of grass or individual gravel particle belongs in another layer. |
| [Morphing](../../src/scenery/terrain/terrain-morph.js) | The worker or fallback stitches heights to a coarser parent. Only the near grid receives the 256 × 256 cover thumbnail for relief. The 8 m clip overlap is inside the undisturbed guard. | Keep elevation stable in local metres when the window moves. Refresh normals and visibility bounds together. A shift can otherwise open cracks, move features or cull peaks. |
| [Relief](../../src/scenery/terrain/ground-relief.js) | Base undulations have nominal amplitudes up to 10 cm on flat vegetation and 44 cm on broken slopes. The fine component drops out at 4.2 m spacing and all components at 13 m. | Physical depth is limited across open fields. Most low passes need features several metres wide to read in motion. Surface colour alone cannot identify elevation or drainage. |
| [Margins](../../src/scenery/terrain/mapped-margins.js) | Bjorli and Vågå have road spans. Bjorli includes selected water outlines. Other areas use conservative colour and continuity tests in [ground margins](../../src/scenery/terrain/ground-margins.js). | Preserve aprons, runway grades, driveways, foundations and the waterline. Photographic classification can miss gravel roads, shaded water and roofs. |
| [Material pipeline](../../src/rendering/babylon/flight-shaders.js) | Shared scans and specialist ground variants run through terrain grain. Bjorli's elevation texture can replace the mesh normal where its vertical component drops below 0.93, even on displaced terrain. | Inspect how actual geometry responds to side light. Surface shading can hide displaced faces. Verify both shader paths independently. |
| [Height queries](../../src/scenery/terrain/terrain-clipmap.js) | Contact queries interpolate the saved stitched surface or use the independent survey. Atmospheric height uses the terrain model. Some scenery uses visual triangles, while tree and other placement paths can use survey height. | Avoid routing synthetic heights into flight, weather or water. Inspect tree roots, field boundaries and buildings for visible separation. |

## Scope and verification

The near grid is active below 300 m AGL at most sites, with site-specific exceptions including Bjorli. It travels with the aircraft. Its footprint does not cover an entire region simultaneously. Higher rings, optional focus insets, distant horizon and the separate showcase renderer have distinct responsibilities. Missing photography, the alignment view and opt-out switches can bypass relief.

Use a production baseline build for matched comparisons. The legacy `terrainrelief=0` flag also disables baseline effects and cannot isolate an incremental change. Inspect the centre and edges during an uninterrupted crossing. Compare a second airport with a less detailed source grid. Keep moving-camera inspection separate from JSBSim flight timing. Render timing alone cannot establish that worker updates or scenery placement stayed correct.

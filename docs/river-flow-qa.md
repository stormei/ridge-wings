# M15 river flow verification

Run `node --test tests/m15-river-flow-qa.test.mjs` from the repository root. These five offline checks use the four M14 hydrography packs touching the Bjorli origin and the packed DTM10 grid. Node 22.23.5 and Babylon 9.40.0 NullEngine were used.

## Direction and placement

- Following 22 connected ELVIS reaches through Bjorli in source order gives 101.2 m of net descent. Nearest DTM10 samples indicate one apparent rise of 0.2 m. Reach R103004001-11606119-0 falls 2.3 m over 968.73 m. Grid elevations support the overall direction but cannot establish water levels at every bend.
- At 154 interior stations on this reach the centre of the regional mesh agreed with the source line to within 0.04 mm in plan. This measures numerical agreement with packed coordinates. Real bank positions and widths have much larger uncertainty.
- Within 8 m of this reach, 813 local mesh vectors pointed downstream relative to their nearest segment. The lowest dot product was 0.847. Estimated grades here had median 0.27% and 95th percentile 0.70%. Across the local mesh, 13,884 of 15,858 vertices carried nonzero flow.
- For 2,867 regional strip centres inside ±1,590 m, 210 centres were protected and six more lay in cells whose centres were protected. Of the remainder, 1,837 survived the local mask and 814 yielded to cells containing local triangles. The check isolates the local mask before lake clipping and the draw limit. It checks cell occupancy only. Partial triangles, transparency, protected surfaces and terrain occlusion can still leave visible gaps.

## Animation

The active game loop supplies the animation frame timestamp in seconds to regional hydrography and vector scenery. Both material paths registered flow direction and slope and selected the shared WGSL current function. Eight injected times from 0 through 3,600.015625 seconds reached the Babylon material uniforms intact. This is an instantaneous clock check. No browser timing or endurance run was performed.

Source review found that both moving texture layers sample upstream as time advances, so features travel downstream. The cosine blend gives each wrapping sample zero weight and zero weight derivative at its reset. Grade, depth, roughness and current speed are visual estimates. These checks do not measure discharge, compile GPU shaders or validate the rendered animation.

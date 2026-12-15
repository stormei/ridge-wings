# Arcus cockpit: four targeted refinements

## Canopy reflection ghost

The front-depth dashboard capture was using its broad silhouette as a coverage mask. On the curved canopy this produced a conspicuous dashboard-shaped dark patch across the outside view. Arcus now keeps the sky reflection uninterrupted and uses only positive, subdued panel-detail radiance (current reflection minus a broad mip) as a highlight accent. There is no panel-shaped transmission alpha or sky cutout. Actual panel scale and depth projection remain measured; scratches, dirt, canopy geometry and update frequencies are unchanged.

This is an explicit lightweight approximation, not a claim of correct full near-field optical transport. It adds one mip fetch for valid panel hits, with no extra render target or capture. Other aircraft retain the previous path through a default-off option.

## Shaded panel and sidewalls

Existing powder-coat data now gives clearer small-scale relief, modest colour/roughness variation and stronger localized indirect contact attenuation around instrument mounting feet and screws. Sidewall cloth uses the existing filtered tile for subtle colour, roughness and normal variation. Source normal, roughness, artwork and contact-AO textures remain assigned. No extra lights, glow, uniform exposure increase or texture atlas.

## Fittings

Four gear-support/trim-guide blocks now use small rounded edge bands. The two black canopy-lock bearing feet receive a restrained chamfer with blended edge normals. Local bounds, object transforms, control pivots, material slots and all available UV channels are preserved. UVs are transferred by closest-triangle barycentric interpolation at load time, including existing contact-AO UVs. Hardware is not merged into a stationary world object and animations retain their hierarchy.

Small reductions in case circumference segments pay for the six revised blocks. The case surface profiles, glass, dial resolution and moving instruments are retained. LOD0 remains 99,957 triangles, plus 36 for the prior yaw-string repair: a conservative 99,993 total before subtracting the hidden rigid strings. No additional meshes, draw calls or textures from these four refinements.

## Instrument lenses

Lens sag increases from 0.45% to 1% of radius. Clean centres remain smooth, edges soften slightly, and environment intensity is restrained. This uses existing physical Fresnel reflections and real lights, with one glass layer and normal depth occlusion; no painted white highlight or extra clearcoat pass. Gauges remain legible beneath the lenses.

## Checks

109 relevant aircraft/cockpit/canopy/camera tests pass; production build passes with the existing large-bundle warning. Tests additionally check the new support bounds, finite geometry/UVs, preserved UV channels and unchanged material mapping contract, calibration, triangle budget and opt-in canopy behaviour.

Browser checks: both seats, zoomed panel/lenses, sidewall/control view, looking around and a live banked turn. Low-sun inspection is checked separately. No rendering errors observed. This does not establish identical GPU time across devices; capture sizes/rates are unchanged, while the added fragment fetch has a small cost.

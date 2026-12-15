# Terrain relief trial: Bjorli / Molde imagery

Bjorli near and middle imagery layers now bake 512-square world-space normal
textures from the existing elevation sampler (DTM1 patch, DTM10, then elevation
tile fallback). This changes lighting, not geometry, collision or imagery colour.
Runway flattening and mapped water heights use the existing surface rules.
Normal textures are mipmapped, baked in small asynchronous batches, faded at
clipmap boundaries and disposed when replaced. Two RGBA8 maps including mips
cost about 2.7 MiB. Actual frame-time impact still needs in-game measurement.

Use the on-screen **Terrain relief: ON / OFF** button in Bjorli for an instant
same-camera comparison, without reloading. `terrainrelief=0` starts it switched
off. Both states retain the baked maps so toggling needs no rebuild. Fine detail
does not alter silhouettes, add trees, or remove
shadows baked into the aerial photography. Water and cloud shaders are unchanged.

Molde now has a bounded z17 8x8 imagery ring between z18 and z16. Its z18 layer
remains active to 900 m AGL, z17 to 1800 m AGL. This adds one 2048-square atlas
(about 21.3 MiB with RGBA mipmaps) when active, not a city-wide high-resolution
download. Esri World Imagery remains the source; no claim is made that its
underlying imagery has been replaced or that every requested zoom contains new
source detail. Source-quality comparison remains separate work.

Validation: numerical slope/orientation tests and production build. Visual
acceptance and frame-time comparison should use fixed camera positions at low
altitude and normal soaring altitude, including clipmap transitions.

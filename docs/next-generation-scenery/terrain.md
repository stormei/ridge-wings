# M1 · Moving ground geometry

The [baseline audit](architecture.md) identified two limits. Smooth survey
normals could hide physical cuts, and the finest variations vanished on
coarse departure grids. The flight renderer now uses the existing near
mesh to carry larger-scale variations. Add `terrainLandform=0` to the
flight URL for the prior displacement and shading path. Reload between
comparisons. The M0 production build remains the performance control.

## Geometry and placement

1. Stitch the grid to its parent. Retain the original heights for aircraft
   contact and a read-only curvature stencil, about 8 m in each direction.
   The atmospheric relief model and JSBSim data remain unchanged.
2. In [ground relief](../../src/scenery/terrain/ground-relief.js), use the
   signed difference from neighbouring elevations to place shoulders and
   hollows. Warp shallow swales in world metres. Fade fine hummocks first,
   then larger structures as the sample pitch increases. Preserve the
   perimeter shared with adjacent rings.
3. Use the site's treeline, or a latitude estimate, to transition into
   fractured ledges over 230 m of elevation. At Bjorli the transition runs
   from 940 to 1170 m MSL. The added alpine term is bounded between
   −1.7 m and +2.1 m before masking. Neither the treeline estimate nor
   the individual fractures represent surveyed objects.
4. Protect runway grades and known approaches to buildings, roads and
   mapped shores. Retain the mown portion of ENLB and its previous
   shallow drainage. Bjorli and Vågå have explicit building setbacks.
   Elsewhere, thumbnail classification can miss roads and properties.
   Snow, water and missing-data exclusions are conservative heuristics.
5. Recompute the surface normals and culling bounds. Sample the difference
   between rendered and contact triangles for vegetation placement.
   Terrain refreshes invalidate the cached upland stone layout. Each
   14 m world cell can supply a group of embedded slabs and fragments
   only where the mesh actually rises. Scale them down before retiring
   the cell. The maximum allocation is 3969 instance transforms for one
   additional draw. No new source textures or imported geometry are used.

## Surface response

[Landform codes](../../src/scenery/terrain/landform-codes.js) compare
the visible height with a four-point mean at about 6 m and the underlying
contact elevation. A 5-bit index shares one exactly representable Float32
integer with the original biome (bits 0–2), verge (3–10) and bank (11–18).
Zero means no contribution. Codes 1–31 interpolate from hollow to ridge
after decoding in the vertex shader. The worker transfers one additional
byte per vertex. This avoids another terrain vertex buffer.

The displaced surface retains its own normal under the survey detail map.
Scanned gravel breaks through convex ground while concavities receive more
fine material and lower roughness. These are visual estimates of erosion
and moisture. They do not simulate water transport. The distant rings,
separate showcase renderer and planner remain unchanged.

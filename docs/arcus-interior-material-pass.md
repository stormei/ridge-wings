# Arcus remaining interior material pass

## Scope

Refine the large inner tub, handles, control shafts, fittings, rubber boots, fabric and webbing. The instrument artwork, accepted panel/coaming treatment, canopy optics, pilots and flight/control systems remain unchanged. No authored source GLB is edited. The two small backrest-control stem collars are retopologized in the runtime copy for a smoother circumference and eased front face; their wall-facing hidden caps pay for that detail while preserving bounds, pivots and UV channels.

## Material binding repair

The large visible wall is `COCKPIT_TUB`, using a plain carbon-composite material. Its contact-bake material clone could inherit `arcusRuntimeFinished` from another mesh processed earlier. That caused the dedicated sidewall finish to be skipped. Contact receiver clones now clear that runtime-only flag and receive their own intended finish. The regression test checks the actual assembled tub, not only an isolated sample material.

The liner finish uses charcoal reflectance rather than a second near-black multiplier. If a textured liner is used, the existing dark source albedo is retained and its multiplier is calibrated separately. No ambient/exposure increase or emissive wall is introduced.

## Local contact and surface texture

An additional vertex attribute on the existing liner describes proximity to fixed gear/trim supports, heel rails and stem collars. Its bounded term affects indirect light only. Canopy-mounted objects are excluded, so opening the canopy does not leave their shadows baked into the tub. This is a reduced-order contact approximation based on measured mesh bounds, supplementary to the existing assembled AO map, not ray-traced occlusion.

One deterministic 256×256 packed RGBA texture supplies four interpreted finishes: woven textile, flocked composite, brushed metal and moulded polymer. Height, roughness, pigment variation and cavity data share one texture; 8-pixel gutters and derivative filtering limit cross-tile bleeding. Surface scales are in metres and microrelief fades below pixel resolution. Finish properties are visual estimates, not manufacturer measurements.

## Hardware and fabrics

Previously generic `Systems23`, `Controls17`, precision stainless and seat-control metal materials now receive a consistent satin-metal finish. Aluminium/nickel, blackened fasteners, polymer grips, painted red/green/ivory controls, rubber and webbing remain distinct. Existing colour schemes, machining geometry, maps and labels are retained.

Brushing follows object-space axes, so moving handles do not slide through their texture. The stick boot receives filtered circumferential rib normal shading without adding geometry. The coarse baked seat weave is low-pass filtered while retaining its original colour and cushion variation, then replaced visually by finer physical-scale textile relief. Source normal maps remain assigned with restrained strength. No operational artwork uses this fabric path.

## Cost and validation

- LOD0 is 99,941 triangles plus the prior 36-triangle yaw-string replacement: a conservative 99,977 total, 16 fewer than before this pass. No new meshes, draw calls or render passes.
- One additional shared 256² RGBA data texture, roughly 341 KiB including mipmaps per loaded finish; not a texture per part. Explicit disposal follows the existing aircraft lifecycle.
- Contact data and texture generation run once at loading. No per-frame baking, texture uploads or raycasts. Modified materials add filtered texture/normal work, so identical GPU time is not guaranteed.
- Relevant aircraft, cockpit, canopy and camera checks pass, including deterministic/shared texture ownership, retained maps, no glow, preserved paint colours, distinct metal response, finite localized contact data, exclusion of moving canopy supports, actual-tub binding, unchanged control geometry/calibration and triangle budget.
- Browser inspection covers both seats, close-up shafts/handles and lining, low-sun and overcast lighting. No rendering errors observed.

Very close views still reveal the polygon silhouette and simple construction of some original parts. This material pass improves their response to light; it is not a claim of photographic equivalence or replacement of the authoring model with a scanned cockpit.

## Follow-up: uniform black lining

The first material pass was still dominated by one microtexture over a large continuous surface. The follow-up separates a matte woven upper lining from a satin formed lower shell, with a restrained shader-relief join at 0.11 m below the source local datum. This is interpreted art direction, not a verified Arcus upholstery construction detail. The join is filtered below pixel resolution and follows the model rather than the camera. No geometry or labels are moved.

Broad pigment and roughness variation remains readable at normal seated distances. Floor finish responds separately to actual surface orientation, and a proximity attribute follows the liner's real open boundary for edge finishing. Boundary detection welds identical positions across glTF normal/UV splits at load time. One extra macro sample of the already-shared tile and one float per liner vertex are added; no new texture, mesh, draw call or frame-time geometry update.

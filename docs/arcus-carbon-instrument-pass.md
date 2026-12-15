# Arcus dashboard and instrument presentation

The supplied MSFS 2024 cockpit screenshot is a visual reference for material contrast, recessed instruments and glass. Its instrument layout/artwork is not reproduced. Arcus layout, units, ten needle calibrations, live displays and placards remain unchanged. The finish is an artistic interpretation, not a claim of factory Arcus construction or MSFS renderer parity.

## Panel

Default front and rear instrument panels use an original 256² non-colour 2x2 twill carbon tile, replacing the previous shared powder-coat detail tile at the same allocation size. Four 2.4 mm tows form a 9.6 mm repeat. Channels describe relief, tow direction, roughness and reflectance. All four panel patches share it in the existing metre-based aircraft coordinates. Mipmaps, explicit gradients, anisotropic filtering and a pixel-footprint fade suppress distant shimmer. Fine base relief is about 18 micrometres, under a restrained smoother resin coating. The existing source colour/normal/roughness/contact-AO assignments remain; source normal strength is reduced to avoid competing grain. The padded coaming retains its separate finish. The legacy single-instrument reference path retains powder coat.

## Geometry and depth

The case fronts and lenses move 2 mm toward the pilot, while dial faces, needles, LCD layers and calibration pivots stay in place. Printed faces now have at least 6 mm clearance behind the lenses. The recessed well and annular edge use separate finish responses; dial perimeter contact shading affects indirect light only.

The small rear chamfer is merged into the case wall, reallocating the same 1,824 case triangles per seat to smoother 48-segment large / 40-segment small silhouettes. Mount footprints and instrument centres remain unchanged. Total enhanced LOD0 remains 99,929 triangles, plus the existing 36 live yaw-string triangles.

## Glass

One composited optical cover surface approximates both air/glass interfaces: approximately 8.2% reflection head-on for IOR 1.52, increasing at grazing angles. Reflected radiance is unpremultiplied once for normal alpha blending. Slight dome curvature and smoothly varying roughness soften reflections without a painted white highlight. Glass remains front-facing, depth-tested, non-depth-writing and separate from canopy compositing. No extra glass mesh, reflection capture, render pass or white opacity overlay. The canopy shader itself is unchanged.

## Validation / limits

74 relevant Arcus/exterior/probe tests pass, including exact triangle budgets, both-seat lens/LCD/dial ordering, a measured minimum face-to-lens gap, original needle calibration, carbon filtering/resource sharing and disposal, crew regressions and exterior coverage. Production build passes with its existing bundle-size warning.

Browser checks cover front and rear seats in daylight and overcast, including closer instrument-reading views. Existing surface maps and reflection-capture resolution/cadence remain. No additional draw calls or triangle count; a full cross-device GPU benchmark is not claimed. Close-up source artwork, remaining cockpit fitting geometry and environment reflection fidelity still limit the comparison to the MSFS reference.

## Instrument depth and lens follow-up

The interpreted runtime instrument cases now project 14 mm from their mounting
plane (3 mm more than the preceding pass). The cover and rolled lip move together;
the calibrated dial, LCD and needle positions remain unchanged. Both seats have
at least 9 mm of dial-to-cover separation. A slightly stronger, indirect-only
perimeter contact term makes the recessed well clearer without baking a shadow
into dial artwork.

Lens curvature is doubled to a modest 0.66 mm centre sag for the largest gauge.
Reflections use the existing two-interface Fresnel shader, with lower optical
roughness and environment intensity 1.05. No opaque highlight overlay, extra
capture, transparency layer, texture or triangles were added. These visual case
dimensions are estimates, not measured instrument specifications.

Validation: 10 focused instrument/material tests pass; production build passes.
Runtime LOD0 remains 99,929 triangles before the existing live yaw string.

## Rolled bezel follow-up

Replaced the broad flat annulus with a narrower lip: outer front radius is now
1.002 times dial radius instead of 1.018; its inner edge remains 0.950. Shared
shoulder normals provide a continuous rounded highlight across wall, lip and
inner barrel. The rear mounting radius is reduced from 1.070 to 1.045. All axial
positions, instrument depth, cover curvature, dial calibration and needle pivots
are unchanged.

Bezel materials now separate a neutral dark coated body, a slightly smoother
rolled lip, a rough rubber mounting contact and a darker recessed barrel. Barrel
contact shading affects indirect diffuse only. Glass environment strength rises
from 1.05 to 1.20 (about 14%); Fresnel, opacity and optical roughness are retained.
No additional triangles, draw calls, textures or reflection captures are used.

Validation: 10 focused tests pass, including runtime shared-normal continuity,
narrow lip bounds, unchanged 99,929-triangle budget, dial/lens spacing and live
needle calibration. Production build passes. Browser inspection covers straight
and oblique daylight views and the overcast fixture.

## Resin, recessed gauges and padded brim

The carbon substrate now uses a darker base, stronger filtered tow contrast and
12 micrometre relief beneath a smoother resin layer (clearcoat 0.42, roughness
0.17). The substrate is rougher than the resin, so fibre structure and the broad
coat highlight remain separate. The same 256px shared tile and original UVs,
normal, roughness and assembled contact maps are retained.

Both seats' instrument assemblies are recessed 8 mm further into the panel.
The mounting feet/screws remain seated at the original plane; lip/lens move back
with the dial, needle geometry and LCD, retaining the previous 9 mm optical
separation. The existing panel shader discards circular aperture fragments,
allowing the now recessed faces to remain visible behind the opaque panel.
These are render apertures, not new collision or ray-picking holes. Instrument
calibration, pivot transforms and flight behavior are unchanged.

The original 500-triangle coaming on each panel is reshaped to a deeper oval
cross-section (1.75x its fore/aft thickness, shifted 2 mm toward the pilot).
XY contour and all UV charts remain unchanged. Normals use the inverse-transpose
of that deformation; padded finish is satin and remains separate from the resin.
The authoring model is untouched; these runtime presentation dimensions are
visual estimates rather than verified Arcus measurements.

Instrument glass retains the two-interface optics, reflection strength and
curvature. An inexpensive airframe-local horizon approximation attenuates
indirect reflection directions blocked by the lower cockpit. This reduces the
unobstructed green terrain reflections from the exterior probe. It is not a
ray-traced or locally captured cockpit reflection. Direct sun reflections remain
unchanged. No reflection captures, maps, draw calls or triangles are added.

Validation: 32 aircraft, cockpit asset, material, geometry and calibration tests
pass; production build passes. Runtime LOD0 remains 99,929 triangles before the
36-triangle live yaw string. Browser inspection covers daylight, overcast,
recessed instrument visibility and both seat panels.

## Panel contact and optical finish refinement (2026-11-10)

The gauges already have separate curved dielectric cover meshes; the dashboard
already has a baked contact atlas. This pass does not add duplicate glass.

`cockpit-contact-panel-v2.png` retains the original 1024-square atlas outside the
four panel UV charts. The export/bake scripts in `scripts/` use the current
runtime panel/coaming geometry and gauge mounting-foot positions to add short
contact gradients at the brim, mounts and screws. This is an analytic proximity
contact approximation, not a new ray-traced AO bake. Distances/strengths are visual
estimates. Merge uses maximum occlusion instead of multiplying the prior bake.
5,759 texels change; all texels outside the 23,803 panel texels are unchanged.
The older shader-only contact supplement is reduced to avoid double darkening.

Carbon substrate roughness moves from .36 to .30; clearcoat .42 to .48, with
clearcoat roughness .17 to .13. Lens roughness moves from .025–.048 to
.045–.075, softening direct/environment highlights. The local cockpit capture
remains an approximation and does not gain roughness-aware prefiltering here.
Glass IOR, Fresnel transmission, environment intensity, geometry and recess depth
are unchanged. The shared capture cadence, draw count, triangle count and atlas
resolution are unchanged. No new realtime AO pass or per-gauge captures.

Validation: 39 relevant aircraft/material/reflection/calibration checks and the
production build pass. Browser inspection covers low sun, daylight and overcast
at close and angled cockpit views. No browser shader errors observed. Glass is
still restrained head-on against the dark cockpit; this is a localized material
and contact-depth improvement, not MSFS rendering parity.

## Front ASI artwork, matte dial and barrel pass (2026-11-10)

All changes are restricted to the front ASI. The glass shader/source, lens
geometry, curvature, IOR, reflection strength, mounting, recess and calibration
are unchanged. No panel rake adjustment is made.

- New original 1024px dial artwork, rendered at 4x and reduced with Lanczos:
  finer major/intermediate/minor ticks, adjusted typography and smaller unit
  legends, restrained neutral matte pigment. Continuous coloured arcs replace
  the previous segmented strokes. Existing speed-angle mapping, band endpoints,
  triangle and red marker positions are retained. These still reproduce the
  project's preview calibration, not verified Arcus operating limits.
- The front face uses a matte .84 substrate with slightly smoother printed ink
  (.74), derived from the existing colour sample without another texture fetch.
  Pigment variation is deliberately subtle and mip-filtered, not visible dirt.
- Existing needle side surfaces get darker edge paint, while the ivory front
  remains readable. Emission is reduced on the front and suppressed on edges/hub
  so physical shading can describe thickness. The existing eight-sided hub has
  a slightly smaller radius (2 mm) and softly interpolated cap-edge normals.
  No new triangles or needle pivot changes.
- The ASI inner barrel is darker and rougher, with attenuated indirect specular
  response inside the well. The rolled lip retains the previous restrained
  highlight response. Other gauge cases use their prior finish.

The front dial has its own `dial-asi-front-v2.png`; the original shared ASI map
remains on the rear instrument. This adds one 1024-square RGBA texture (~5.3 MiB
including mipmaps), with no new draw calls, render targets or capture work.
LOD0 remains 99,953 triangles / 99,989 including live yaw strings. Texture
ownership/release and front/rear isolation are covered by regression checks.

Validation: 43 relevant tests pass, production build passes. Browser checks cover
normal distance and close low-sun views, plus overcast/shadow readability; no
shader errors observed. Images are reports/arcus-asi-artwork-low-sun.png and
reports/arcus-asi-artwork-shadow.png. This is an incremental asset/material pass,
not a claim of photorealism or measured performance improvement.

## Front-panel bezel proportions and finish (2026-11-10)

The seven front bezels now use slimmer lips: analogue .986–.948 of source gauge
radius, digital .996–.958, compass .984–.947, versus the previous 1.002–.950.
Visible lip width falls approximately 27–29%. Analogue shoulders use a softer
rolled profile; digital collars use a squarer cross-section, and compass paint
has its own restrained response. These profiles are visual estimates.

The same four rings, 48/40 circumferential segments and triangle count are
retained. Outer mounting feet (1.045 radius), their contacts, all fore/aft ring
positions and the inner aperture remain fixed. Rear bezels retain the old
geometry/normals and finish. The new front finishes distinguish painted metal,
matte polymer collars and compass paint via deterministic instrument-family
parameters; no arbitrary per-gauge noise or added wear maps. Front environment
intensity is .42 (previous .58), with rougher lip response and darker wells.
Foot gaskets remain matte rubber. No additional maps, draws or reflection work.

The current glass stays exactly stable: position/normal array hashes, compiled
vertex/fragment shader hashes, IOR and reflection strength are compared to the
pre-pass fixture in tests/fixtures/arcus-glass-stable-v20.json. Lens depth,
curvature, mounting and the shared capture are not adjusted. Thinner framing
helps separate glass from the housing, but does not solve the known subtle
head-on reflection or justify an invented sky patch.

44 relevant regression tests and the production build pass. Browser full-panel
and close checks cover shadow and low sun; all gauges remain readable,
no shader errors observed. Saved report image: arcus-front-bezels-shadow.png. Whole-panel assessment: slimmer, darker rims and
material families reduce the repeated blue-grey ring appearance; dial artwork
on instruments other than the front ASI remains the prior treatment.

## Physical needles, sun-driven shadows and panel AO (2026-11-10)

Both analogue panels now have 0.65 mm thick pointer blades, raised another
1.2 mm toward the pilot. There are eight physical centre hubs; the two altimeter
thousands hands share their main instrument's hub rather than drawing duplicate
caps. Altimeter caps clear the stacked hands. Dimensions remain visual estimates.
Original needle silhouettes, pivots and simulator calibration are preserved.
Clearance checks keep every needle >3.5 mm ahead of its dial and >2 mm behind
its unchanged glass. All 10 needle animations remain driven by flight values.

Eight analogue dial bindings project the actual moving needle endpoints onto
the dial using the aircraft sun's current direction. This is a soft analytical
needle/hub shadow approximation, not a shadow-map/ray-tracing pass. The altimeter
handles both hands. Near-contact shading describes depth in diffuse light;
sun-driven direct-light attenuation fades at grazing/back lighting and when sun
intensity is small relative to directional fill. Indirect sky lighting stays.
Needle/hub shadows use simplified tapered segments/circles, not exact mesh outlines.

Bindings use reusable vectors/matrices, cache scene-light discovery and update
only when the corresponding visible dial renders. No additional draws, render
targets, realtime AO or shadow maps. Replacing 48-segment dial fans with hidden
32-segment fans funds the extra hubs: the dial perimeter remains concealed behind
the existing apertures (verified geometrically). Runtime LOD0 is 99,897 triangles,
or 99,933 with the live yaw strings, below the 100,000 budget.

The existing contact atlas is refreshed as cockpit-contact-panel-v3.png at the
same 1024-square resolution. Stronger short-range contacts follow gauge feet,
screws and coaming rather than multiplying a broad dark layer across the panel.
6,502 texels change from the original atlas; all texels outside the 23,803 panel
texels are identical. This is an analytic proximity/contact AO map, not a new
whole-cockpit ray-traced bake. It replaces the previous runtime contact map,
so there is no additional AO texture allocation.

Validation: 45 relevant tests pass, with focused follow-up checks for clearance,
sun projection, weak-sun fill, animation, hidden dial silhouettes and the unchanged
glass shader/geometry. Production build passes. Browser review covers low sun,
actual banked flight (moving needles and visible offset shadows), and overcast
readability; no shader errors observed. Whole-scene flight timing varied around
41–46 FPS in sampled windows and is not an isolated performance comparison.
See reports/arcus-needle-shadows-flight.png and arcus-needle-depth-shadow.png.

## Fine carbon, enamel needles and consistent analogue artwork (2026-11-10)

Material/artwork-only pass. Needle/dial positions, pivots, thickness, standoff,
bezel profiles, analytic shadow projection, contact parameters and the v3 AO atlas
are unchanged. The glass geometry/shader preservation fixture still passes.
Panel AO intensity remains .82 with the same map/channel and contact supplement.

Carbon keeps the same shared 256px filtered 2x2 twill data tile. The physical
repeat is reduced from 9.6 to 6.4 mm (four estimated 1.6 mm tows), with lower
reflectance contrast and 6 micrometres of relief instead of 12. Footprint fading
is matched to the finer pattern. A first 4.8 mm test was too subdued and was
rebalanced in browser. Resin clearcoat/roughness and base albedo stay unchanged;
this is an interpreted finish, not a verified Arcus cloth specification.

All ten needle materials now use lower-reflectance ivory enamel, less artificial
emission, modest specular response and a very small analytic crown in the shading
normal. The crown follows each pointer's local axis; it does not alter geometry,
silhouette, depth or the sun-driven shadow. Hubs remain dark and non-emissive.
No additional texture sample or normal-map texture is introduced.

The altimeter, variometer and electronic variometer have original 1024px artwork
matching the refined ASI typography, neutral matte pigment and tick hierarchy.
Angle mappings, numerical units and QNH/LCD regions are retained. These are the
existing preview scale contracts, not newly certified aircraft limits. Artwork
is shared between seats; both ASIs now use the accepted ASI v2 image. Runtime
loads one fewer 1024px map (~5.3 MiB including mipmaps saved). Existing digital
radio/navigation/compass artwork remains unchanged. Matte ink roughness derives
from the colour sample already fetched by the material.

Validation: the 46-test aircraft/material/reflection suite passes; final carbon
balancing was followed by focused carbon checks and a production build. Tests
cover ownership, matching front/rear maps, finite pointer axes, unchanged AO,
calibration, depth/clearance, shadow response, budgets and accepted glass hashes.
Browser review includes front/rear readability, normal/close shadow views and
low sun, with no shader errors observed. Images: arcus-material-pass-shadow.png
and arcus-material-pass-low-sun.png. Runtime LOD0 remains 99,897 triangles, or
99,933 including live yaw strings. No additional draws, captures or render targets.

## Airspeed-only reflection and bezel refinement (2026-11-10)

The front ASI retains the same physical lens, dial depth, raised pointers,
needle shadow implementation, AO and Fresnel strength. Its existing optical
filter spread is reduced from .008–.014 to .004–.009 and the exterior cube mip
bias from 1.0 to .5. Lens roughness is .035 centrally/.065 at the edge (previously
.045/.075), keeping a clean centre and softer perimeter. The ASI rolled painted
lip uses .22 roughness against a .36 satin shoulder, with a neutral warm-black
lip. Other gauge optical parameters and rear shader remain unchanged.

No added geometry, textures, draw calls, reflection captures or texture taps.
The optics-v24 fixture records the deliberate front fragment change; physical
lens positions/normals, vertex shader, IOR and environment strength remain
identical to the prior fixture. Existing depth, calibration, needle shadow and
AO checks remain in the relevant regression suite.

## Front analogue optics rollout (2026-11-10)

Applied v24 airspeed optical filtering, lens roughness and rolled-paint lip
finish to front variometers, altimeter and compass (layout IDs 0–3 and 6).
Radio and navigation IDs 4–5 retain their previous optical and case shading.
Rear instruments retain their previous shader. No geometry, depth, needle
shadow, AO, capture size, capture frequency or texture allocation changes.
All front covers borrow the same existing local cockpit/exterior captures.
The five-tap local filter now also runs over the other analogue covers, a
small additional fragment cost restricted to those glass pixels; there is
no additional capture or draw call. No measured FPS improvement is claimed.

Validation: relevant suite 45/46 initially; the sole failure was the old
ASI-only shader-selection assertion. After updating that contract for the
analogue rollout, all 15 reflection/rollout checks passed, alongside the
other 31 passing checks. Production build passed (existing chunk-size warning).
Browser inspections: complete front panel in overcast and low sun, with
readable dial scales and separate digital display finish. Screenshots in
reports/arcus-analogue-v25-{shadow,low-sun}.png.

## Rear analogue finish completion (2026-11-10)

The repeated rollout request is completed on the remaining rear-seat analogue
covers and bezels. Rear analogue IDs 0–3 and 6 now use the same .035/.065
centre/edge optical roughness and .36/.22 satin-shoulder/rolled-lip finish.
Radio and navigation IDs 4–5 retain their previous shading. All physical
geometry, depth, raised needles, projected shadows, AO and reflection strength
remain unchanged. The front fragment shader is unchanged from v25.

The rear continues using its established environment reflection: it does not
borrow a front-seat local cube from the wrong position. No new captures,
texture samples, geometry or draw calls are introduced by this rear pass.

## Seat-correct reflections on all gauge covers (2026-11-10)

All front/rear gauge covers now use seat-correct local surroundings and the
existing live exterior cube for open sky. Rear capture is created lazily on
first rear-seat use; all seven covers in each seat share one 128px local
capture. Rear capture adds the rear cushions/coaming/static interior while
retaining nearby front-seat structure. Pilot meshes, glazing and instrument
faces remain excluded. Only the active seat refreshes; inactive/open-canopy
captures stop. Refresh is event-driven, at most one face per frame and one
start per second, with completed-cube crossfade. Both targets are disposed
through the normal runtime lifecycle.

Depth-discontinuity confidence now fades over a bounded tolerance instead
of abruptly swapping to the fallback during oblique viewing. All covers use
the existing five-tap local radiance filter and reflected world-space sky
lookup. Reflection strength and dielectric Fresnel remain unchanged. There
are no added visual triangles or gauge draw calls, but the optional rear
capture adds a double-buffered 128px cube allocation and one initial six-face
capture; glass filtering also costs more on the previously simpler covers.
This is an approximation, not ray-traced cockpit reflection.

All 47 relevant checks and production build pass. Preservation fixtures retain
original lens positions/normals and vertex shaders, depth and IOR/environment
strength. Regression checks cover needle shadows, AO, aircraft triangle budget,
rear receiver isolation, resource disposal and refresh throttling.

## Reflected-edge filtering, switch clearance and fuller rim (2026-11-10)

Both seats use a normalized five-tap diagonal radiance kernel with .012–.022
angular spread, approximately one 128px cube texel centrally. This replaces
the sub-texel .004–.009 cross kernel; centre weight .4 and four .15 weights
remain unchanged, preserving overall reflected energy. No new samples,
captures or reflection-strength changes. Raw radial depth remains unfiltered
for geometric reprojection. Lens/needle/dial geometry, mounting depth and AO
are unchanged.

Both left toggle pairs move 12 mm toward panel centre (pilot-view right),
keeping their 24 mm spacing, heights, stem travel and triangle count. The
existing padded coaming's depth scale increases from 1.75 to 2.0, around 14%
fuller, with inverse-transpose normal correction. Its XY contour, UVs, AO and
500-triangle geometry budget are preserved. Only switches and dashboard rim
receive the specifically requested geometry adjustments; instruments do not.

## Applied-label material pass (2026-11-10)

Both dashboards' operating signs, battery labels and cockpit control/canopy
placards now receive a thin laminated-label material. Connected cards get
separate metric edge frames, independent of atlas UVs. Shader relief represents
a 0.16 mm laminate edge, restrained edge shading, satin roughness and micron
surface grain. Grain fades before becoming unresolved to avoid sparkling.
Text/artwork, UVs, all vertex positions/normals, gauge glass, instrument depth,
existing AO and moving pivots remain unchanged. This is shaded surface relief,
not newly extruded sidewalls. No added triangles, draw calls, texture maps or
reflection captures; each existing label vertex gains four static floats.

50 relevant checks passed, including separate-card edge frames, exact position/
normal/UV/index preservation and exclusion of glass/dial/exterior decals.
Production build passed. Final grain anti-alias refinement also passed the
focused label checks and production build.

## Solid checklist plates and original carbon restored (2026-11-10)

The two large 132×26 mm checklist placards now have actual 0.55 mm raised
front faces, 0.8 mm corner radii (two arc segments per corner), dark laminate
sidewalls and a slightly firmer .43 roughness finish. The small labels keep
the previous sticker geometry, lettering and finish. Original atlas UVs are
affinely interpolated at the rounded boundary, preserving physical lettering
size and layout. Plates are merged into their existing sign batches: no new
material, texture, draw call or reflection capture.

The change adds 64 triangles total: runtime LOD0 is 99,961 triangles; including
36 live yaw-string triangles gives 99,997. The authoring master and instrument
geometry are unchanged. The optional diagnostic original-instrument path
retains flat sign geometry rather than exceeding its own budget.

Restored the earlier dashboard carbon: 9.6 mm repeat / 2.4 mm tows, original
.40+1.30 fibre reflectance multiplier, 12-micron relief and matching distance
filter thresholds. Existing resin, illumination, AO and instrument glass stay
unchanged. This supersedes the 6.4 mm finer-weave pass above.

## Shadow-readable padding and control materials (2026-11-10)

The padded rim now uses warmer charcoal (.052/.046/.039 linear), broad satin
roughness centred at .68 and reduced 60-micron grain relief (previously 90).
Its environment/specular response is restrained (.48/.48). Control knobs use
warm neutral moulded plastic with matte sidewalls (.66) and smoother faces
(.52), no metallic response, and .42 environment intensity. Switch metal is
neutral satin (.34 roughness) against matte insulating seats (.78); ivory tips
use a warm moulded finish. Interior satin steel loses its previous blue bias.
No emission or scene-wide fill changes.

Carbon branches produce the same original 9.6 mm weave, reflectance and relief.
Placard geometry/artwork/material and glass shaders/geometry/strength are not
changed. No added geometry, textures, texture lookups, draw calls or captures.
The relevant suite initially passed 50/51: only the old rim-roughness assertion
failed as expected for this requested material change. The updated carbon/rim
checks both pass; production build passes. Lens preservation fixtures and
existing depth/AO/needle calibration checks remain passing.

## Padded wrap seam and bend compression (2026-11-10)

The rim-only shader adds a shallow recessed wrap seam with raised lips and
restrained roughness change. Narrow uneven folds are localized to the tube's
turning portions and the visible wrap face, using model-local coordinates and
cross-section normals. Estimated relief is 0.12 mm at the seam, 0.07 mm at lips
and up to 0.20 mm at compressed folds. It is surface-normal relief, not a new
silhouette deformation or claimed factory seam pattern. Existing distance
filtering fades the detail to avoid shimmering.

No additional polygons, maps, texture samples, draw calls or captures. Existing
rim colour/lighting stay unchanged. Carbon, placards, glass, hardware, AO and
instrument geometry remain untouched. Relevant 51 checks and production build
pass. Browser checks cover the shaded front rim and rear seating position.

## Photo-guided rim bends and mounting returns (2026-11-10)

References inspected: Schempp-Hirth's current Arcus cockpit photograph
https://www.schempp-hirth.com/fileadmin/_processed_/4/1/csm_Cockpit_neu_800x450_619c1261f1.png
and cockpit design context https://ottenwaelder.de/en/project/arcus/ .
The factory photograph supports a flatter integrated panel perimeter, rather
than the existing constant-depth padded tube. It depicts a newer cockpit;
no measured rim dimensions or exact Arcus S mounting geometry are supplied.
The following is a bounded visual interpretation, not a factory reconstruction.

Runtime geometry now compresses the crown depth by up to 9%, shoulders by
11%, and lower end returns by 32% relative to the earlier 2× depth profile.
Ends settle up to 0.8 mm toward the mounting edge; bends tighten by at most
0.65 mm horizontally and 0.40 mm vertically. Corrected normals use the local
deformation Jacobian inverse transpose, including the blend gradients.

Both seats retain every original vertex, index, UV set, existing material and
triangle count. There are no new attachment parts, textures, draw calls or
per-frame deformation costs. Lighting, carbon, solid placards, seam shader,
glass, instrument positioning and AO remain unchanged. Authoring assets are
untouched. Tests cover end/crown compression, symmetry, finite unit normals,
source-buffer/UV/index preservation, glass/depth/AO and runtime triangle limit.

## Photo-guided handles, collars and side fittings (2026-11-10)

Reference: factory Arcus cockpit and ergonomic hand controls at
https://www.schempp-hirth.com/en/sailplanes/arcus and its original photograph
https://www.schempp-hirth.com/fileadmin/schempp-hirth/Resources/Images/Arcus/Cockpit_neu_800x450.png .
The image supports rounded grips and slim collars, but provides no measured
profiles. The current aircraft's manual lever positions are retained rather
than substituting the newer photographed electric-gear system.

Front/rear airbrake and flap grips receive an 8% end taper (under 1.3 mm),
using shared source-coordinate deformation across their material splits.
Corrected normals use the analytic inverse-transpose; UVs, topology, pivots,
travel axis and metal stems remain unchanged. Backrest stem collars now use
annular front faces with real shaft openings rather than solid end caps.
Gear supports/trim guides use eased 44-triangle convex blocks, maintaining
original mounting bounds with barycentric UV/AO transfer. Lock bearings keep
their previously eased shape. All construction estimates are visual, not
verified factory specifications.

Runtime geometry decreases from 99,961 to 99,737 triangles (99,773 with live
yaw strings). No new objects, draws, textures, captures or per-frame geometry
work. Dashboard materials, solid placards, glass and lighting remain unchanged.
Original authoring files are untouched. Validation covers source-buffer/UV/
index preservation for grips, pivots, bound displacement, unit normals, real
collar bores, mounting bounds, control calibration and existing glass fixtures.

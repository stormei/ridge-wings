# Arcus front instruments: shared responsive local lighting

All seven front-seat instrument lenses now use one shared reflection capture,
within their existing batched cover mesh. The rear instruments retain their
previous path.
Aircraft geometry, instrument recess/depth, lens curvature, reflection-strength
setting, Fresnel and calibration remain unchanged.

## Capture and reflection placement

`arcus-asi-reflection.js` captures actual nearby cockpit shell, padded coaming,
canopy frame/seals, front seat cushions and selected interior trim. Geometry and
source textures are borrowed. Retained simplified Lambert capture materials
preserve source colour/UV maps and baked contact shading. Their shaders prepare
asynchronously where supported; no new cockpit visual meshes are added.

Each 128px RGBA16F cubemap stores local reflected radiance in RGB. Alpha encodes
radial depth: zero is an uncovered sky direction; opaque hits store
`0.25 + 0.75 * distance / 2.5m`. Two bounded ray/sphere steps correct near-field
reflection placement from the actual lens point. Invalid filtered edge depths
fall back safely. The existing live exterior probe supplies uncovered sky.

## Sunlight response and budget

The capture now refreshes when lighting meaningfully changes; it is no longer a
permanently frozen lighting snapshot. Detection runs at 5 Hz in lens coordinates,
so aircraft turns change the relative sun even when world lighting is constant.
Thresholds are 5 degrees of relative light direction, approximately 8% light
colour/intensity change (with a small absolute floor), or 5 cm of local point-
light movement. These are performance/visual tuning estimates.

A refresh starts at most once per second. Its six faces render one per animation
frame into a second cubemap. Only a completed cube becomes visible. The previous
and completed reflections blend for 400 ms, preventing hard lighting steps;
the old cube is not overwritten until its blend has finished. Under steady
lighting, the last completed capture is reused with no capture draws.

Hemisphere direction is transformed by aircraft rotation only, without world
translation. This also fixes the previous reflection capture's incorrect
skylight orientation at altitude or far from the world origin.

- Two 128px cubemaps: approximately 2 MiB colour including mipmaps, plus depth
  renderbuffers. This adds one small cubemap over the former static trial.
- No per-frame full-cube capture or PMREM generation.
- At most one additional cube sample for RGB blending, only while transitioning
  and only on front instrument lens pixels. Existing batched glass draw call is retained.
- Closed front cockpit only. Rear-seat/open-canopy modes suppress refreshes and
  use the established fallback. Hidden pages do not refresh.
- Capture failure retains the last completed reflection and stops further
  refresh attempts. Unload/cancel releases both targets and capture materials
  without disposing source geometry or textures.

This is a small diffuse/contact lighting capture, not reflected ray tracing.
It does not capture pilots, live control animation or full moving cast-shadow
maps. Directional sunlight, skylight, bounce and ambient source lights do update.
The rear instruments have not been upgraded.

## Validation

38 relevant aircraft/cockpit/material tests pass; production build passes.
Checks cover unchanged vertices, normals, UVs, calibration and 99,929-triangle
runtime budget; single-instrument gating; radial projection; relative sunlight
under rotation; hemisphere invariance under translation; stable-light reuse;
one-face-per-update scheduling; complete-buffer swapping and blending; paused
capture modes; renderer state restoration; failure fallback; target disposal and
asynchronous cancellation.

Browser verification at Oppdal used unfrozen flight with keyboard banking and
19:00 custom summer lighting, then changed the time back to 14:00. Capture
counters advanced during turns (14 to 30 completed captures in the observed run)
and advanced to 31 after the time change. No shader errors or abrupt white lens
flashes were observed in sampled views. The lens remains deliberately subtle
and its scales readable.

Whole-application samples were mostly 56–60 FPS, around 17.4–18.8 ms frame p95;
a reset/loading window showed 48.3 FPS. These are not instrument-only GPU timings
or a controlled before/after benchmark. Viewport size changed during testing.
Original time/turbulence settings were restored, and the frozen low-sun inspection
view reopened without the temporary performance panel.

Evidence:

- `reports/arcus-asi-responsive-lighting-bank.png`
- `reports/arcus-asi-responsive-lighting-daylight.png`

Append `&asireflection=0` to disable this local trial for comparison. No debug
controls are added to normal gameplay.

## Front-panel rollout

The same ASI-centred capture and radial depth are shared by the airspeed,
variometers, altimeter, navigation display, radio and compass. Each fragment
projects from its own lens position. No gauge-specific capture or new glass
material/draw call is introduced. Capture resolution, double-buffer memory,
lighting thresholds, refresh cadence, Fresnel and environment strength remain
unchanged. Instrument geometry, depth and calibration are retained.

For off-axis gauges, invalid near-surface intersections or discontinuous depth
samples retain the previous exterior/cockpit fallback instead of stretching
reflection detail. A synthetic cockpit-plane regression checks reprojection
from every actual gauge centre, with less than 6 mm hit error. This remains an
approximate shared-probe method rather than per-gauge ray tracing.

39 relevant tests pass, including all seven receiver IDs, front-only shader
binding, unchanged reflection strength and no rear local-reflection sampler.
Production build passes. Low-sun head-on and oblique browser views retain clear
analogue scales, needles and digital readouts.

Rollout performance verification at a 1214x893 canvas: sequential fixed-view
low-sun samples measured 52.53 FPS / 33.4 ms frame p95 enabled and 53.68 FPS /
33.3 ms p95 disabled. CPU submission was 5.28 versus 5.12 ms. These are short
whole-app samples, not isolated GPU timings; they show no large additional cost
in that view but do not eliminate measurement noise or existing frame stalls.

Live banking samples were more variable (about 38–60 FPS across observed
windows, with frame p95 17–33 ms), which prompted the fixed-view comparison.
The reflection system still uses the same shared 128px double buffer, 16 capture
meshes / 8,764 source triangles and refresh scheduler. No per-gauge probes,
geometry or draw calls were added. No shader errors were observed. The temporary
performance view was removed and the shared-reflection inspection view restored.

Evidence for rollout:

- `reports/arcus-front-shared-reflections-low-sun.png`
- `reports/arcus-front-shared-reflections-flight.png`
- `reports/arcus-front-shared-reflections-performance.json`

## Front ASI depth and optical-filter trial (2026-11-10)

This trial affects the front airspeed instrument only. Other front gauges retain
the previous unfiltered shared-capture lookup; rear instruments are unchanged.

The existing needle silhouette and pivot are retained. Runtime needle thickness
is increased from 0.18 to 0.50 mm, with an eight-sided 4.3 mm diameter centre hub.
The hub adds 24 triangles, uses a darker material response and does not inherit
the needle's illumination. The geometry is joined to the moving needle, with no
extra material, draw call or mesh. These dimensions are visual estimates.
LOD0 is now 99,953 triangles; including 36 live yaw-string triangles is 99,989.

`arcus-asi-depth.js` binds two reusable endpoint uniforms to the calibrated
needle transform. A narrow, soft contact approximation beneath the pointer and
hub attenuates indirect dial lighting only. It follows actual airspeed updates;
it is not a directional sun shadow or a new shadow-map/render pass. Existing
recess, dial-to-glass spacing and calibration are unchanged.

The ASI cover filters the existing local cubemap with five nearby radiance taps.
Depth reprojection continues to use unfiltered depth; depth alpha is converted
to occupancy before optical filtering. Previous/completed lighting captures are
filtered consistently during the existing crossfade. Reflection intensity, IOR
and Fresnel remain unchanged. No new capture, target or texture is added. There
is additional fragment work on this lens; other instruments bypass the filter.
This small angular kernel softens local capture edges, not a full physical PMREM
or ray-traced lens model. Open directions still use the live exterior environment.

Browser validation: overcast/shadow close-up, low-sun lighting at 19:00, actual
left/right banked flight with changing horizon and airspeed. Labels remain
readable and capture refreshes respond during turns. Settled whole-scene samples
were about 56–60 FPS with p95 frame intervals around 17–18 ms, with occasional
stalls; this does not isolate GPU cost or establish a zero-cost performance claim.
The original custom time (14:00) was restored after the test. See the flight-turn
screenshot and performance JSON under reports/arcus-asi-depth-*.

40 relevant tests cover geometry budget, needle calibration/contact motion,
shader isolation, capture cadence/failure handling, material lifecycle and other
cockpit regressions. Production build passes. The glass remains restrained
against a dark cockpit; this is a limited one-instrument trial, not a claim of
MSFS-equivalent photorealism.

## ASI canopy-opening sky source (2026-11-10)

The front ASI now borrows the game's existing exterior sky/cloud cubemap for
opening radiance. Its reflected direction is transformed from view to world
coordinates and uses the render-target cubemap's positive-X convention. One mip-biased lookup uses the existing sky mipmaps for softness. Actual surrounding
cockpit geometry, radial reprojection and filtered occupancy still block the sky.
The lookup is restricted to ASI fragments with an unoccluded opening; other
instruments retain their prior sky path. Fresnel, IOR, 1.2 environment strength,
geometry/depth, capture schedule, texture allocation and ownership are unchanged.

A CPU ray test revealed an important limitation: at the authored pilot-eye
position, all nine sampled rays across the ASI hit the front-seat cushion. The
upward canopy-opening ray is clear. Thus this correction does not legitimately
produce a large bright window reflection across the usual seated ASI view.
The lens/panel mounting angle and pilot-eye relationship should be checked against
real references before changing geometry to expose more sky. A painted window
or arbitrary reflection-direction offset is deliberately not introduced.

42 relevant checks and production build pass, including shared sky ownership,
texture orientation, optical strength and the seat/opening ray tests. Browser
checks include low-sun front/angled views and actual banked flight; no shader
errors observed. Additional sky sampling adds fragment work only to the ASI;
there is no extra capture or render target. Whole-scene live samples varied
around 42–47 FPS in this run, with p95 near 34 ms and occasional stalls, so this
run does not establish performance neutrality. See reports/arcus-asi-opening-*.

The final sky path was reduced to one existing-mipmap lookup. A temporary
uniform-disabled comparison also produced poor/variable frame timing (31 FPS in
one window), so the slower samples cannot be attributed to the sky lookup from
this run. The enabled implementation was restored and the production build
re-run. Do not report these samples as an isolated regression or a proven
performance gain; they are noisy whole-application readings.

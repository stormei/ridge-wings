# Fixed-shape cloud lighting comparison — 2026-09-28

Molde, cinematic clouds, accepted Daylight lighting enabled. Flight/cloud drift
held with cloudinspect=1. Inspected forward and 90-degree side views in browser.
Normal gameplay settings are unchanged. Added only an opt-in diagnostic choice.

Installed Takram 0.7.6 build/shared.js establishes default scattering coefficient
1, absorption 0, sky-light scale 1, ground-bounce scale 1, powder .8 / 150,
anisotropy .7 / -.2 / mix .5, accurate phase false. Our cinematic powder,
anisotropy and sky-light settings already match these. Ground bounce is .45;
scattering coefficient depends on cloudRealism (.94 + .12 * realism).

Tested current settings, these default scattering settings, and the existing
accurate-phase diagnostic. Kept density field, layer shapes/heights, sun,
exposure, sampling budget and terrain unchanged. This is NOT the complete
native Takram demo pipeline: the game's radiance conversion, tone mapper and
distance compositing remain, deliberately, to isolate scattering controls.

Visual finding: default ground bounce lightens the lower cloud faces but does
not reveal appreciably finer structure; it can reduce internal contrast.
Accurate phase makes clouds duller/greyer in the inspected directions, without
resolving the soft cotton appearance. Neither is a convincing improvement.
No production lighting changes recommended from this test. These two views do
not prove a renderer limit or establish the root cause. A subsequent test could
isolate light-ray self-shadow sampling, holding the density and primary image
sampling fixed, before considering any shape changes.

Forward-view evidence:
- /private/tmp/molde-cloud-light-current.png
- /private/tmp/molde-cloud-light-native.png
- /private/tmp/molde-cloud-light-phase.png

Build and four existing focused inspection/daylight tests passed. No captured
browser errors. No FPS or GPU benchmark performed.

## Follow-up: Bjorli sun-ray sampling

Added diagnostic-only `sun8`: maxIterationCountToSun 8 instead of cinematic 4.
Inspected frozen forward and 90-degree side views, with Daylight enabled.
Primary sampling, density/shapes, exposure and all other controls held constant.
The result shows at most modest internal shading changes, not a clear resolution
of the cotton-like appearance. Normal gameplay retains four samples.

Important limitation from the installed shader: actual secondary iteration count
depends on mip level and jitter. Its exponentially increasing step lengths mean
raising the maximum also changes the sampled reach, not just accuracy over an
identical interval. This was a practical quality-control test, not a converged
fixed-distance integration study. Eight permits more GPU density evaluations;
no GPU timing or quantified FPS penalty was measured.

Evidence: /private/tmp/bjorli-shadow-4.png and /private/tmp/bjorli-shadow-8.png.
Build and cloud-inspection test passed; no captured browser errors.

# Sun and glare

The old overlapping orange sprite and broad painted solar spot were replaced
with a single antialiased HDR disk in the sky shader. Angular radius is 0.004675
radians, matching the default documented by Takram:
https://github.com/takram-design-engineering/three-geospatial/tree/main/packages/atmosphere

The scene-calibrated radiance is not a fully photometric atmosphere. Solar color
warms at low elevation. A compact forward-scattering aureole belongs to the sky;
optical glare belongs to the final output pass, before its tone/color transform.

`sun-glare.js` samples nine positions across the projected solar disk into a
1×1 GPU visibility target, using the final HDR scene including clouds, terrain,
opaque cockpit and canopy. This gates saturated three-scale bloom, broad veiling
glare, subtle six-blade aperture rays and two diffuse lens ghosts. Camera-style
metering reduces exposure by at most 13%. No CPU pixel readback or full-resolution
blur chain is used. Screen-edge fading prevents popping.
Zoom is handled using the camera projection matrix rather than fixed pixels.

This is a camera-like approximation, not a naked-eye view or MSFS's renderer. Visibility
is inferred from HDR brightness, so exceptionally bright reflections overlapping
the projected solar disk could contribute. Rays and ghosts are artistic optical
approximations, not spectral lens simulation or time-dependent retinal adaptation.

Visual regression page: `/tests/sun-glare-preview.html` (clear, opaque blockage,
zoom). Unit tests: `tests/sun-glare.test.mjs`.

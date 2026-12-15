# Stage 1: cloud geometry comparison

Use the in-flight **Cloud diagnostic** selector. It is session-only and does
not change the thermal simulation or saved weather controls.

1. Native Takram geometry: original view/shadow density shaders and constructor
   layer definitions, fixed 0.4 coverage. Retains the game's exposure conversion,
   lighting, render budget, generated noise textures and integration. This is
   not an untouched reproduction of the complete official demo.
2. Custom layers without thermals: independent layer coverage and local height
   configuration, with thermal occurrence/depth and the extra density envelope
   bypassed.
3. Thermal-linked: existing gameplay cloud shaping, unchanged default.
4. Native + thermal coverage bias: same native layer definitions and nominal
   0.4 coverage as mode 1. A five-tap world-space average of the thermal guide
   gently biases low-layer coverage between 0.34 and 0.46. No multiplication of
   native weather or finished density by compact thermal footprints: both
   approaches carved cloud bodies into columns. Native weather channels,
   height profiles and 3D erosion remain intact. This is a regional preference,
   not a cloud marker for every thermal; blue-thermal regions may retain clouds.
   Native altitudes are intentionally retained for isolation, so this is not a
   validated condensation/lift indicator or production weather mode.

The panel reports rolling 120-frame median/p95 requestAnimationFrame intervals,
with a two-second warmup after switching. This measures whole-page presentation,
not isolated GPU work. Camera movement, streaming, browser throttling and refresh
rate affect results; equal readings at the display limit do not prove equal cost.

Initial browser smoke test at Schänis: all modes compile and switch without
reported shader errors. Native geometry shows more internal lobes. The current
custom fair-weather setup puts most clouds farther away, so this is not yet a
matched-density visual diagnosis. Do not claim a single cause or a completed
cloud fix from this comparison.

Remaining checks: fixed-camera/time comparisons at matched layer altitude and
coverage, reproduction of September 10's low cloud condition, below/inside/above
views, shadow registration, and frame-time measurements. Only after these checks
should a production geometry change be selected. Water and flight physics are
outside the scope of this diagnostic.

September 27 coverage-bias revision: checked option 4 live at Schänis from rear,
side and front camera angles, and switched to native and back. The prominent
stamp-like columns were not visible in these checks; irregular lobes and broken
edges now resemble the native reference. No browser errors were reported.
Twelve targeted cloud tests and the production build passed. This is a visual
smoke test, not full validation of condensation placement or a GPU benchmark.

# Arcus front ASI: live flight evaluation

Tested in the in-app browser on 2026-11-10 at Oppdal. Flight URL used
`?location=oppdal&aircraft=arcus&plan=1&preview=cockpit&perf=1`, without
`cockpitinspect` or any other physics-freeze flag. Keyboard aileron input flew
right and left banks and sustained turns. Changing altitude, airspeed, terrain
position, live needles and horizon bank confirmed active simulator dynamics.

Conditions: scene date 2026-06-19, local time 19:00, fair-weather cumulus, wind
260 degrees / 12 kt. Turbulence was temporarily reduced from 25% to zero to
observe the glass more clearly. Original time/turbulence settings were restored
after the test and the original frozen low-sun inspection URL reopened.

Observations:

- Both bank directions and turns through different sky exposures were observed.
  The evening sun was visually located ahead/left while looking up during the
  turn; a separate close panel view checked the lens and moving cockpit shadows.
- Instrument scales and moving pointer remained readable. No shader errors,
  pulsing lens highlights or large swimming white patches were observed in the
  sampled views. This is a visual browser check, not a continuous video analysis.
- The result is restrained: much of the lens still appears dark. The live sky
  and direct sunlight respond to aircraft attitude, but the local cockpit
  reflection illumination remains the original capture. In this test the
  lighting was changed after the initial capture, making that limitation
  relevant rather than hypothetical.
- Do not roll out to other instruments yet. The next candidate improvement is
  bounded refresh on meaningful lighting changes, reusing captures where
  suitable rather than adding a constantly updating probe for every gauge.

Performance observations (whole application, not instrument-only GPU timing):

- Readouts during flight ranged approximately 52.5–60 FPS.
- Frame p95 was generally 17.0–17.6 ms; one wider sky-view window showed 33.3 ms.
- Most sampled windows reported zero to three frames over 50 ms. Scenery
  streaming, changing sky coverage and browser overhead were not isolated.
- CPU/render submission varied with view; no controlled on/off GPU benchmark
  was performed, so these measurements do not establish a zero-cost reflection.
- The local reflection counters stayed at one bake, six 128px faces, 16 meshes
  and 8,764 capture-source triangles throughout the flight. Initial CPU bake
  submission was 11.6 ms on this run. No recurring local capture was introduced.

No aircraft geometry, depth, reflection-strength setting or other instruments
were modified during this evaluation. Existing code checks were not rerun for
this browser-only test.

Evidence:

- `reports/arcus-asi-live-bank.png`
- `reports/arcus-asi-live-sun-sky.png`
- `reports/arcus-asi-live-changing-light.png`

# M103 · Weather, IGC and inspection overlays

Rain now submits a single Babylon line list using a fixed buffer and the active streak count. A camera-relative 100 m cube bounds the drops. The seeded distribution, wind, exposure, cockpit exclusion and visibility calculation are unchanged. The weather menu uses the same right-handed inspection camera as the standalone forest viewer and lets the flight renderer own the atmosphere and GPU cleanup.

The IGC replay ghost shares an indexed unit sphere across seven translucent shapes, with yaw, pitch and bank applied in replay order. Thermal Vision labels and the IGC pointer use the same absolute view and off-axis projection as the flight renderer. Scenery review poses still serialize fourteen numbers with aircraft and eye rotations in XYZW order. No recording data or flight dynamics changed.

The browser sun check now uses the shipped WebGPU sky and solar optics. The old WebGL solar pass, Takram sky adapter and comparison page are isolated under `tests/fixtures/` to retain the reference checks. These fixtures still require development dependencies.

## Verification

Run `node --test tests/{m103-overlays,m11-viewer,m12-viewer,rain,thermal-vision,m69-replica,babylon-sun-optics,flight-atmosphere,sun-glare,as33me-v1-rendering}.test.mjs`. All 36 checks passed, including directional and behind-eye projection, ghost winding and attitude, rain lifetime, and the reference shader checks.

Headless Chrome on macOS exercised the weather preview in a temporary Vite host with a 1000 × 600 WebGPU canvas. The Bjorli preview loaded, the site and rain setting changed to Molde at 80 percent, and disposal removed the canvas. At 1056 × 680, `/tests/sun-glare-preview.html` displayed a clear sun, a larger zoomed disc and an opaque blocker over the disc. These checks cover component behavior. Full IGC replay, authenticated editing and in-flight weather comparisons were outside this run.

## Lift Guide startup

New plans and direct flights default to Off, ignoring previously saved guide choices. An explicit preflight selection applies to the first launch. Restarting clears the guide. Off hides airflow streaks, the learning map, markers, thermal direction and centering cues, and beginner lift coaching. Press L in eligible flights to toggle Thermal Vision. Thermal physics and instruments are unchanged.

With Vite running, use `node scripts/lift-guide-start.mjs http://127.0.0.1:4177/` to check saved settings, Bjorli free flight, L and restart. Run `node --test tests/lift-*.test.mjs tests/thermal-vision.test.mjs tests/first-thermal.test.mjs tests/advanced-thermalling.test.mjs` for the related headless checks.

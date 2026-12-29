# Babylon sky and cloud dependencies

Starting from M86 (`a79e601`), the Babylon renderer now samples the original irradiance and transmittance buffers directly. The [probe](../src/rendering/babylon/atmosphere-probe.js) assumes the flight's east/up/south frame, a local vertical on the positive Y axis and physical MSL altitude. This permits evaluating just the zenith response of the first two spherical harmonic bands. It is specific to this lighting path. The atmosphere coefficients and texture dimensions correspond to Takram atmosphere 0.19.1.

The [cloud profile](../src/rendering/babylon/cloud-profile.js) owns four reusable sets of layer parameters. Their defaults come from Takram clouds 0.7.6. The flight continues to use local cloud base heights and independent upper and middle weather coverage. The WGSL optical model and the binary fields are unchanged. See [attribution](../ATTRIBUTION.md).

## Dependency boundary

- Direct imports of `three` under `src/rendering/babylon` fell from 22 files in M86 to 19 after the atmosphere changes and 15 after [M87](m87-rendering.md). Direct imports of Takram JavaScript in that directory fell to zero. These counts measure source dependencies only.
- Vite still needs the atmosphere binary tables from the installed package. Use the regular full `npm ci` before building. Both Takram packages and their postprocessing peer remain development dependencies for assets and legacy reference checks. The legacy reference implementation in [the M103 test fixtures](../tests/fixtures/flight-atmosphere.js) still imports Takram.
- Three.js remains a production dependency. The main simulator still uses it for the source camera, scene traversal, aircraft, materials, water and scenery. M87 converts source camera matrices once at the renderer boundary. No change to flight dynamics or aircraft assets was made.

## Verification

The lockfile was regenerated with `npm install --package-lock-only --ignore-scripts --offline --no-audit --no-fund`. Static review used `node --check` on changed modules and `git diff --check`.

The comparison checks in `node --test tests/babylon-atmosphere-probe.test.mjs tests/babylon-sky.test.mjs tests/m19-sun.test.mjs tests/gameplay-cloud-profile.test.mjs` were added or retained for future verification. No tests, production build or browser flights were run in this pass. Numerical and visual parity remain unverified. No bundle size or frame timing improvement has been measured.

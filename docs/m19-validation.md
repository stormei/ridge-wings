# M19 · Atmospheric depth, mountain lighting and solar illumination

Bjorli flights now use the same altitude-dependent air model on the terrain, trees, supported scenery, inland lakes and the marine surface at standard quality. The default is on. In scenery review, use **M19 · Atmosphere** to reload the current pose with the previous lighting, or append `&scenery19=0`. Molde departures keep their earlier camera-facing horizon treatment. All coastal views in this review start in the Bjorli coordinate frame.

Run `npm run dev` and open [Romsdalen](http://127.0.0.1:4173/?location=bjorli&aircraft=as33me&preview=cockpit&cockpitinspect=1&viewtrack=replay&sceneryreview=romsdalen&time=17&wind=12). Use H to hide or show controls. The Romsdalen and Trollveggen poses reference local z10 elevation samples at 152 m and 22 m MSL respectively. This keeps the review eye fixed while finer data arrives.

## Lighting model

- Molecular scattering and two aerosol profiles are integrated along each straight sightline. A shallow layer with 380 m scale height receives 25% of sea-level aerosol extinction during the day and up to 57% at low sun. This preserves the visibility setting at sea level. It estimates valley haze from altitude and sun angle without simulating a weather inversion.
- The terrain shadow atlas now estimates blocked skylight along eight directions. Local and focus grids reuse a channel to encode solar penumbra radius at quarter-metre intervals up to 63.75 m. Distant shadows use an estimated 24 m radius to preserve lake horizon data. Terrain and vegetation use a cooler diffuse contribution in shadow and warmer sunlit slopes, scaled by cloud transmission.
- The existing atmospheric lookup supplies the direct solar spectrum. The 0.535° disk uses limb darkening and pixel-footprint filtering. A narrow halo and an altitude-dependent haze band supplement the sky. These are visual approximations. The aircraft retains its original directional-light controls and exposure path. The changing sky can still appear in canopy reflections.

The updates reuse existing render passes and textures. The additional shader arithmetic and terrain processing have not been timed. Static imagery on steep cliffs can still show stretched textures and baked lighting.

## Verification

See [independent M18 comparisons](m19-qa.md). Run `npm run test:foundation` for headless regression coverage. Production compilation used Vite with `build.copyPublicDir=false` and `build.write=false` to avoid duplicating local scenery. The Chrome inspections were paused camera comparisons. Extended browser benchmarks stayed paused.

# M15 · River accuracy refinement

The Bjorli stream uses the existing M14 NVE ELVIS downstream centre lines. The [local channel](m15-flow.md) blends nearby tangents at bends and junctions and estimates grade along the watercourse. The [regional mesh](m15-river-geometry.md) retains short reaches and constrains tight turns. The Norwegian data, their limits and licensing are described in [M14 data](m14-data.md).

Previously a 1.5 km half-width exclusion hid whole tributaries. The regional renderer now yields to local water cells with a supported wet corner, and protects runway, apron and other mapped exclusions. It also clips against lakes. Both rows of each discarded quad get zero weight in the ELVIS reachEnd attribute. A smooth fade over the next row prevents square ends. This can remove a single isolated quad between cuts. Junctions remain separate strips. Partial cells and discrepancies between the two surveys can still expose dry patches, steps or overlaps. A 96-reach cap remains. Missing strips take priority, followed by the oldest render revisions. The local mesh fades as fitted water meets raised terrain. Ground contact and flight dynamics are unchanged.

## Motion

The shared shader estimates speed in metres per second as R^(2/3) × sqrt(grade + 0.00025) / 0.043, capped at 3.8. This is a Manning-style visual approximation with inferred hydraulic radius R of 0.10–1.05 m across the channel, constant roughness and a small residual gradient. The direction vector attenuates speed in weakly supported areas. No discharge, seasonal level or measured velocity observations were used. Bank depth, gravel and sky reflections are approximations.

Two overlapping upstream samples use a cosine blend with zero derivative at reset. Tracer filaments sample along the current. Fine ripples have a shorter cycle to reduce shear. Foam moves through rough patches anchored to the bed. Water with zero support has no directed motion. The shader uses animation seconds independently of flight time.

## Reproduce

With Node 22 and Vite running, substitute the development server port where needed.

```sh
npm run test:foundation -- --build
node scripts/m15-current-check.mjs http://127.0.0.1:4176/
node scripts/m11-views.mjs http://127.0.0.1:4176/ --m15 --candidate --views=bend,river,mirror,shore --motion
```

See [independent placement and direction checks](river-flow-qa.md) and [lake optics](m15-optics.md). The GPU fixture renders the actual channelWater function at two times separated by 0.25 simulated seconds, on a controlled 5 cm grid at full depth and grade 0.003. Green-channel mean squared error was lowest at +7 pixels for eastward flow, −7 for westward flow and zero for still water. The still images were identical in that channel. This verifies visible transport in the shader fixture. A whole-scene frame pair also contains stationary bed and terrain detail and cannot establish real flow speed.

Short visual checks used Chrome 159 WebGPU on an Apple M5 with 16 GiB, 1440 × 900, 14:00 and 12 knots. No extended browser benchmark or long flight was run.

## River surface follow-up

The ELVIS and reflected Rauma shaders now use the same depth-dependent absorption, pool colour and current highlights. The broad bed field varies optical travel by up to about a third and fades as the pixel footprint grows. Fine gravel contrast declines with depth. Slow bends have less scattered white light. Rauma foam is strongest over stationary lips and downstream of bars and obstacles, with a filtered spray pattern breaking up its edges. The existing flow vectors, velocity estimate, channel geometry, reflection pass and contact terrain remain unchanged. Colour and aeration are visual approximations. This model does not solve sediment transport or the free surface.

With Vite running, the current probe renders a level test strip at 5 cm per pixel. A neutral reflection isolates tracer motion. The M17 case uses a 12 m bank distance. On Chrome WebGPU the best green-channel matches at 0.25 seconds were +7 pixels downstream, zero with no flow and −7 with reversed flow for all three variants. This verifies transport on the fixture. The five scenery presets exercise the actual local reflection and bank rendering separately.

```sh
node scripts/m15-current-check.mjs
node scripts/m15-current-check.mjs --m16
node scripts/m15-current-check.mjs --m17
node scripts/m17-qa.mjs 17 river,current,bend,rapids,chute
node --test tests/m{15,16,17}-*.test.mjs tests/river-water.test.mjs
npm run typecheck:water
npm run test:water
npm run build -- --outDir tmp/river/build
```

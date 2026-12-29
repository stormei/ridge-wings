# M96 Molde authored scenery

Molde airport, central landmarks, the stadium, Brunvoll, Seilet and the cathedral use the existing Babylon airfield submission layer. Site-relative transforms keep the airport datum and east/south coordinates through a remote arrival. The local GLB reader handles the packed, baked primitives in Kyllingbrua and the eleven quay sectors. It deliberately rejects transforms or layouts outside those two assets. The ferry deck contains five thin-instance batches of 50 cars each. The parent vessel is still loaded by the existing showcase loader.

Roof imagery now uses a WGSL material plugin. It projects the two available imagery layers in the site's coordinate frame, retains the two-tone Glamox roof when photography is absent and leaves glazing, grass and blue seating alone. Map colours and inferred architectural details retain their earlier assumptions. The seven local Molde review pages use a shared WebGPU viewer with simplified inspection lighting. Their backgrounds and lighting differ from the old WebGL previews.

## Verification

- `node --test tests/{brunvoll,seilet,showcase-molde-integration,molde-*,showcase-vessels,runway-surface,bjorli-landmarks,m96-molde}.test.mjs` passed 53 checks. This includes loading both GLB layouts, five ferry batches, the material register, the roof shader uniforms, visibility and retirement of native resources.
- A local M95 comparison covered all 32 authored models plus the five ferry batches. Counts matched across 142 batches and 345,405 triangle indices, excluding quay sectors and counting each car template once. Per-batch local bounds, RGB, roughness and metallic values agreed within 0.0001. These are geometry and material checks, not a pixel comparison.
- Local Chrome WebGPU at 1280 × 800, AS 33 Me at Molde. Inspected fixed landscape views of the terminal, Brunvoll, Glamox, Aker Stadion and Seilet in the running simulator. No page or shader errors were reported in those views. The review pages were checked separately in Chrome at 960 × 600. The Vite cache needed one warm-up for new Babylon imports. No timing or endurance run.

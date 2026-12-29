# Bjorli pavement and markings

The existing CC0 Poly Haven Clean Asphalt scan supplies the fine aggregate. Babylon WebGPU now samples a second, non-repeating texture for each pavement material. This adds one texture lookup per shaded pavement fragment without adding meshes or draw passes. The 256 × 4096 runway map and 512 × 512 apron map are generated once at material creation. The apron map covers both the main rectangle and its short access strip.

Weathering includes dusty margins, repairs, cracks and irregular tire wear. Wheel tracks are strongest in the first few hundred metres in both directions. Their positions and strengths are artistic estimates for light aircraft. They do not record actual traffic. A mipmapped 128 × 1024 paint texture repeats every seven metres on the centre and edge stripes. The yellow lettering uses the existing canvas with more flecks of missing paint. Runway geometry, marking dimensions, contact elevation, friction and aircraft dynamics are unchanged.

## Verification

```sh
node --test tests/bjorli-{pavement,airfield,ground-changes,photo-pass,verge}.test.mjs tests/{m71-pavement,runway-surface,babylon-materials}.test.mjs
npm run build
npm run dev -- --port 4175
```

In [airfield inspection](http://127.0.0.1:4175/?location=bjorli&aircraft=as33me&atmosphere=cinematic&cockpitinspect=1&meacceptance=midday&airfieldinspect=1), compare Runway, Apron paint, On the apron, Overview and Approach. Use Hide controls to see the near ground. Chrome WebGPU captures at 1360 × 800 showed granular pavement and chipped paint near the ground, legible centreline dashes on approach and five grounded assets. These stationary views do not measure moving-frame performance or temporal aliasing.

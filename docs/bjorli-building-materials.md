# Bjorli hangar and clubhouse

The two existing metre-scale buildings use a separate 2048² ambient occlusion atlas each. Blender Cycles samples nearby geometry within 2.5 m including a temporary ground plane. The atlas uses the second UV set. The first carries repeating 4 m material tiles and the existing packing mat artwork. The generated cladding, grain, zinc, lining and concrete use the original mesh and material slots. No new draw passes are needed. Two GLBs together grew from about 2.1 to 7.4 MiB.

The Babylon renderer supplies sky fill with a hemispheric light. The buildings opt into 88% AO influence on analytical diffuse light through material extras. This also attenuates direct diffuse light in crevices, an artistic approximation. The sun direction is independent of the bake. Existing cascaded scenery shadows and a stronger terrain-following contact patch supply outdoor shadows. The finishes are interpretations. The reference footage informed material contrast only.

The static blue Eurofox, its chocks, wear patch and contact shadow were removed. Both parked Discus gliders remain. The operational tow model is unchanged.

## Regeneration

Use Blender 5.2.1 in background mode from the repository root. Use clean surface pass 5 inputs so that the packing mat UVs and the original material assignments survive. Intermediate arrays stay in the ignored working directory. Use --reuse only for finish changes with matching cached UVs and visibility.

```sh
mkdir -p tmp/bjorli-bake
for building in clubhouse hangar; do
  git show "1a2781f:public/models/bjorli/$building.glb" > "tmp/bjorli-bake/$building.glb"
done
blender -b -t 8 --python-exit-code 1 --python scripts/bake-bjorli-buildings.py -- tmp/bjorli-bake
```

## Verification

```sh
node --test tests/bjorli-{building-contact,airfield,photo-pass,ground-changes,pavement}.test.mjs tests/babylon-{materials,scenery-shadows}.test.mjs
npm run build
npm run dev -- --port 4175
```

Open [airfield inspection](http://127.0.0.1:4175/?location=bjorli&aircraft=as33me&atmosphere=cinematic&cockpitinspect=1&meacceptance=midday&airfieldinspect=1) and select Terrace, Clubhouse, Hangar, Packing area, On the apron and Overview. Hide controls for a clear view. Chrome WebGPU at 1360 × 800 reported five of five grounded assets, no loading errors and two 1024 shadow cascades. Inspect the shaded window edges, packing racks, roof seams and the two white sailplanes. These are stationary visual checks. Flight performance and low-sun conditions were not measured.

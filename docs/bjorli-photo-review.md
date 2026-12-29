# Bjorli field and apron review

## Visual evidence

- [Lesja Fallskjermklubb, Hoppfeltet](https://www.lesjafsk.no/308-2/) describes a roughly 50 × 350 m grass landing area beside the hangar. The photographs show training boards, a pale hardstand and coarse grass around the drop zone.
- [The club's pilot page](https://www.lesjafsk.no/flyplassen/) shows the pavement and grass edge in daylight. The club aircraft shown in the photos remains absent from static scenery.
- [Norske Flyplasser](https://norskeflyplasser.no/flyplass/bjorli/) shows both valley approaches and the shape of the forest clearing. [Fritt Fall](https://frittfall.org/artikkel/luke-13-lesja-fallskjermklubb) provides additional views of apron activity and sunset lighting.
- The simulator's existing overhead imagery is the placement reference for the clubhouse parking, yellow lettering, flared pavement and orange field marker. Images were inspected for context. No web photographs were bundled or used as texture maps.

## Interpretation and limits

The apron edge now intersects the 12 m runway using its mapped heading. A 6 m transition lowers the visual surface from 20 cm to 5 cm relative to graded terrain without changing contact height or aircraft dynamics. The previous constant edge left gaps of 0.10–1.69 m along the main rectangle. The adjoining rectangular extension overlapped the runway. The current outline keeps extra width at the existing sailplane trailers and narrows beside the landing area. Turf detail fades around this outline. The small marker, vehicles, colours, precise limits of the mown field and gravel are interpretations of the imagery. All dimensions are for simulation scenery.

The three generic parked vehicles share a mesh with one additional contact batch. The grass uses the existing generated blade texture pattern and fades in density across the banks. Grass and gravel are hidden beyond 240 m horizontal distance from the apron origin. The field marker and parked objects have no collision model. The map comparison now restores the underlying photograph in the runway cutout and removes procedural colour detail. It still has simulated lighting.

## Checks

```sh
node --test tests/bjorli-{pavement,airfield,ground-changes,photo-pass,verge}.test.mjs tests/{m71-pavement,runway-surface,babylon-materials}.test.mjs tests/{m2-render,m11-verge,m12-ground,bjorli-ground-material,babylon-scenery-shadows}.test.mjs
npm run build
npm run dev -- --port 4175
```

Use [airfield inspection](http://127.0.0.1:4175/?location=bjorli&aircraft=as33me&atmosphere=cinematic&cockpitinspect=1&meacceptance=midday&airfieldinspect=1). Toggle Show map photo in Map alignment and Overview. Use Club parking, Drop zone, Apron paint and Approach to check clearances and transitions. The browser checks used the AS 33 Me and midday cinematic lighting. The field is an approximation. Detailed tree placement behind the clubhouse, distant ground resolution and close vehicle finishes still differ from the photos.

The focused suite passed 67 tests. In a six-second stationary Overview sample, headless Chrome 159 on macOS with Apple Metal 3 reported 216 animation frame callbacks at 1360 × 800 (35.9 per second). This was a Vite development preview with a production build running concurrently. It measures browser callback cadence, not GPU frame time, a sustained approach or visual parity with another simulator. No MSFS comparison benchmark was run.

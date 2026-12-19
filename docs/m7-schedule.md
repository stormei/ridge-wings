# M7 • Adaptive terrain preparation

A hidden atlas is a resident terrain texture with a committed source revision which the material library has not needed for the current view. [M6](m6-upload.md) spent an unused terrain reservation on one such revision. That policy could upload five successive replacements of the same hidden 2048² texture before a single draw sampled it.

## Decisions at draw time

The [renderer](../src/rendering/babylon/renderer.js) still runs visible synchronization first. The optional path requires a terrain grant, no conflicting shadow update or reflection capture, and no visible atlas change on that traversal. The [frame budget](../src/rendering/babylon/flight-frame-budget.js) grants no extra slots. Close and forced arrivals remain immediate. The distant terrain queue retains its three-frame deadline and independent wall-clock watchdog.

| First matching condition at an unused slot | Optional incoming RGBA8 bytes |
|---|---:|
| Prior pressure, recent GPU pressure or current elapsed time ≥10 ms | 0 |
| Prior submission >10 ms or current elapsed time >5 ms | 4 MiB |
| Otherwise | 8 MiB |

The previous CPU measurement spans the renderer budget's begin and finish. Current elapsed time ends after visible synchronization. The existing soft pressure threshold is 14 ms. Where the renderer enables GPU timing, a valid delayed main-pass sample above that threshold blocks optional work while recent. The budget expires samples after 120 frames. A busy submission can still signal prior pressure for one further frame. The standard performance capture disables this sampling, so these captures exercise CPU adaptation only. No draw waits for the profiling readback. The limits are heuristics. Four MiB accommodates a typical 2048² one-tile axial shift at a 3.5% feather, and eight accommodates the corresponding 3072² shift. The estimate excludes retained texture copies, mip generation and driver costs. The existing full-image recovery can exceed the estimate if a partial transfer fails.

The [atlas manager](../src/rendering/babylon/terrain-atlas.js) checks overlap and version continuity before spending the slot. Resized atlases, full repairs, skipped versions, invalid overlaps and resource changes wait for material demand. The draw uses the latest committed source, with a full replacement after missed revisions because intermediate repairs may have changed pixels in the overlap. The scheduler never defers required visible work. Under pressure, deferred updates can coincide at reveal.

## Repeated revisions

The allowance for a resident also caps cumulative speculative incoming bytes at one full base image between [material lookups](../src/rendering/babylon/materials.js). Each lookup clears this allowance even if the image is already fresh. No queue retains superseded canvases. The first trial allowed only one shift before consumption. That missed intermediate revisions and raised total traffic on the mixed 3072² trace from 44.25 to 69.19 MiB. Permitting successive inexpensive partial shifts within the cumulative allowance restored 44.25 MiB and reduced that trace's peak from three writes to one.

Independent CPU emulation of the same arrivals gave the following base transfer amounts, including the final reveal. Peak means the largest count of atlas updates on one draw.

| Controlled workload | M0–M5 | M6 | M7 adaptive |
|---|---:|---:|---:|
| Five full replacements, same 2048² resident | 16 MiB | 80 MiB | 16 MiB |
| Five one-tile axial shifts, same 2048² resident | 16 MiB | 15.625 MiB | 15.625 MiB |
| Seven such shifts | 16 MiB | 21.875 MiB | 31.625 MiB |
| Four distinct partial shifts, cool frames | peak 4 | peak 1 | peak 1 |
| Four distinct partial shifts, 17 ms prior CPU | peak 4 | peak 1 | peak 4 |
| Four distinct full replacements | peak 4 | peak 1 | peak 4 |

The seven-shift case illustrates a discontinuity. Five 3.125 MiB transfers fit the 16 MiB allowance. The sixth waits, and after a seventh the next draw requires a full 16 MiB transfer. The cap controls speculative bytes only. It can cost more than eager shifting or waiting for visibility on a particular sequence. Retaining a bounded history of trustworthy change regions would require proving that no skipped repair or feathering change alters the retained pixels.

## Controls

Use the URL parameter `terrainuploads=adaptive` for the default policy, `terrainuploads=eager` for M6's unrestricted one-per-spare-slot policy, or `terrainuploads=off` for visible demand only. All three retain visible partial updates. The terrainAtlas hidden count tracks actual speculative attempts. The frameBudget hiddenPressure and hiddenReduced counters count spare slot decisions. A reduced allowance can still fit no eligible resident. These counters do not establish an improvement in frame time.

## Checks

```sh
node --test tests/m7-schedule.test.mjs tests/m6-upload.test.mjs tests/m5-pacing.test.mjs tests/babylon-*.test.mjs tests/terrain-atlas.test.mjs
node scripts/m7-verify-schedule.mjs
```

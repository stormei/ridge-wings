# M124 — GPU scenery visibility and indirect rendering

The baseline is the tested, uncommitted M123 tree on top of M122 (`4b90f7c509480c4603df12ec90b05f234545ea76`). The reference production build is under `tmp/m123/release`. Before editing, the M123 tracked diff and untracked source files were saved under ignored `tmp/m124` alongside the parent revision. All comparisons use that M123 production build.

## Rendering contract

- Flight uses the existing indirect rendering policy. Use `?sceneryIndirect=0` to isolate the new path. The existing `?indirect=0` disables both vegetation and scenery indirect rendering. Editors without a flight policy keep direct submission.
- Existing CPU visibility, residency and site ownership still decide which building and transport meshes are admitted. A compute workgroup runs for each eligible mesh in the main landscape pass. It uses that pass's actual reverse-depth projection, including temporal jitter, the world transform and an eight-metre guard. Shadow, reflection and probe passes keep their original indices and instance buffers.
- An opaque static batch of 768 to 393,216 indices uses up to 256 local boxes over contiguous groups of complete triangles. The GPU writes one indexed indirect draw covering the first through last potentially visible groups. Interior gaps are retained to preserve order. Bounds are rebuilt on terrain alignment or topology changes. The rebuild allowance is 98,304 indices per frame, with the first eligible batch allowed to exceed that limit. Remaining work falls back to complete draws.
- Instanced batches of 16 to 256 use transformed conservative bounds for each instance. The final potentially visible instance determines the length of the draw. The prefix stays intact, preserving tint and transform pairing without requiring nonzero firstInstance support. The shader can reject an entire draw. The number of draw commands can remain unchanged while less geometry reaches the vertex stage.
- Up to 128 draws share 2 MiB of GPU storage for bounds and transforms, a 12,384-byte configuration buffer and 2,560 bytes of draw arguments. Active slots are pinned before replacement. The cache uses weak part keys and invalidates on storage replacement. Transparent, dynamically clipped, multi-submesh, unsupported, unready and overflow cases keep direct draws. Visibility bindings are removed on pass changes and disposal.
- The opt-in `sceneryProbe=1` mode reads back draw arguments periodically. Normal flight performs no such readback. No aircraft, terrain height, quality, density, asset or flight dynamics changes.

## Checks

Node 22.23.5, with local development Vite on port 4177 for the standalone WebGPU check. The measured production build used an APFS copy-on-write clone of public assets to conserve disk space. A conventional npm build also copies these assets.

```sh
node --input-type=module -e "import {build} from 'vite'; await build({build:{outDir:'tmp/m124/release',copyPublicDir:false}})"
cp -cR public/ tmp/m124/release/
node --test --test-concurrency=6 tests/*forest*.test.mjs tests/*vegetation*.test.mjs tests/m{76,85}-rendering.test.mjs tests/m9[2-7]-*.test.mjs tests/babylon-geometry.test.mjs tests/m122-world.test.mjs tests/m123-instances.test.mjs tests/m124-visibility.test.mjs
npm run test:foundation
node scripts/m124-webgpu.mjs http://127.0.0.1:4177/
export FLIGHT_REPORT_DIR=tmp/m124
node scripts/m121-vegetation.mjs tmp/m123/release base1
node scripts/m121-vegetation.mjs tmp/m124/release final1
node scripts/m121-vegetation.mjs tmp/m124/release final2
node scripts/m121-vegetation.mjs tmp/m123/release base2
node scripts/m122-compare.mjs tmp/m124/base1-bjorli tmp/m124/base2-bjorli tmp/m124/final1-bjorli tmp/m124/final2-bjorli
node scripts/m121-vegetation.mjs tmp/m124/release probe bjorli --scenery-probe
node scripts/m114-flight.mjs tmp/m124/release m124 molde
node scripts/m114-flight.mjs tmp/m124/release m124 bjorli --runway
```

## Bjorli results

Apple M5, macOS arm64, headless Chrome 159.0.8154.113 WebGPU, DPR 1, 1280 × 800, AS 33 Me default free flight. Power and lid state unrecorded. The two builds flew twice each for 16 seconds, about 600 m per flight. Each flight used a fresh browser. The first reference preceded an exploratory build. The table pools browser animation callback intervals. Readbacks, screenshots and other checks are excluded from timing.

| Metric | M123 | M124 |
|---|---:|---:|
| Intervals | 1,884 | 1,894 |
| Median | 16.7 ms | 16.7 ms |
| p95 | 16.8 ms | 16.8 ms |
| p99 | 33.3 ms | 33.3 ms |
| Over 25 ms | 13 + 20 | 13 + 11 |
| Over 50 ms | 2 + 1 | 0 + 1 |

A separate diagnostic flight sampled 14 distinct GPU argument sets. Eligible draws requested 1,868,727 of 3,430,554 candidate indices weighted by instance count, a 45.5% reduction. This measures only eligible scenery commands. It does not quantify total frame work, GPU milliseconds or rasterized pixels. The diagnostic run overlapped headless checks and is excluded from timing. The samples do not establish a sustained speedup or cross-country stability.

The 147 focused tests and 653 foundation checks passed. A standalone Babylon WebGPU readback verified indexed offsets, nonuniform site transforms, a partial last block, instance count changes, geometry revisions, camera pass changes, complete rejection and return to direct rendering. The four timed flights reported no browser errors. Matched exterior images showed comparable coverage of the settlement, forest and valley.

Separate WebGPU smoke runs passed at Molde (chase, cockpit, gear, motor, flaps, resize and exterior return) and Bjorli (cold runway cockpit and exterior). Visual inspection showed no obvious missing scenery. No endurance or memory profile was run.

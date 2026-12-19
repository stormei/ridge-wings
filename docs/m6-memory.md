# M6 • Scenery shadow retention

[M5](m5-validation.md) measured a positive main-heap trend after accounting for the WebGPU bind-cache reset cycle. The M4 page census had also shown 341 additional instances of each of several minified classes after 17 more round trips. Comparing the class initializers in the M5 environment bundle identified Babylon mesh data, node state and thin-instance storage. This suggested looking for surviving meshes even when scene counts looked stable.

## Retaining reference

A structure shadow proxy has one primary material and two render-pass assignments. Both cascades use the proxy, with the near material as its primary. Babylon 9.40.0 records a reference at each material's `meshMap[mesh.uniqueId]`. When the structure proxy was replaced, Babylon's AbstractMesh.dispose cleared its primary material entry. The far pass could still reach the disposed mesh. Even the cleared primary map accumulated numeric keys with undefined values. The near-only crown proxy also incurred these empty entries.

The [scenery shadow manager](../src/rendering/babylon/scenery-shadows.js) now removes the pass overrides through the render targets, disposes the proxy and deletes its cleared entries in both maps. The manager still owns the shared materials and disposes them only at shutdown. The change applies to proxy replacement and shutdown. Packing, projection, visibility, redraw thresholds and draw order are unchanged. Check the Babylon meshMap and pass assignment behavior again when upgrading the engine.

## Independent checks

In a Babylon NullEngine alternating between two camera positions 200 m apart, independent QA measured these counts after 120 shadow builds.

| Metric | Each of M0–M5 | M6 |
|---|---:|---:|
| Disposed structures retained by far material | 119 | 0 |
| Disposed structures retained by near material | 0 | 0 |
| Keys in each material map | 120 | 1 |

The separate [regression test](../tests/m6-memory.test.mjs) forces 128 revisions, verifying both active pass materials and map sizes on every rebuild. Moving outside the caster range must return both maps to zero keys. The old code failed on the second build. The headless engine stubs depth attachment creation. These counts establish ownership and release behavior without quantifying native or GPU memory.

## Browser diagnosis

The optional [root diagnostic](../scripts/regional-heap.mjs) reads the Chrome DevTools heap snapshot in memory and prints up to 35 frequent grouped paths to Babylon mesh instances. It finds the shortest path from the snapshot root by edge count, skipping weak and synthetic ephemeron edges. The path is one reachable route through the graph. Alternate retainers can exist. Numeric keys and array indexes are collapsed, so near and far materials are indistinguishable in these summaries. The probe uses Babylon's internal field names and V8 heap schema. Raw heap snapshots are never written to disk.

On the first M5 return in the controlled Chrome replay, 19 Scenery structures instances had shortest paths through `_scene.materials.[].meshMap.[]`. One additional structure and one crown appeared on a separate path. The diagnostic cannot attribute the entire M5 heap trend to this reference. Snapshot collection itself is disruptive, so keep diagnostic runs separate from uninterrupted timing.

## Reproduce

Use the pinned offline tile from the [M5 reproduction steps](m5-validation.md#reproduction-and-evidence). The build helper uses committed HEAD for M6. Assign its printed directory to BASE. Both diagnostic runs use the Bjorli standard cockpit, 1280 × 720 and the offline tile fixture.

```sh
node --test tests/m6-memory.test.mjs tests/babylon-scenery-shadows.test.mjs
node scripts/m6-verify-retention.mjs
node scripts/m3-replay-build.mjs m5 m6
node scripts/regional-endurance.mjs "$BASE/m5/dist" standard --offline --soak --roots
node scripts/regional-endurance.mjs "$BASE/m6/dist" standard --offline --soak --roots
```

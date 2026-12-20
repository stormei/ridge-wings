# M10 • Distant airfield draw coverage

In the [M9 traces](m9-validation.md), the worst approach intervals coincided with long WebGPU completion delays despite relatively short CPU draw times. Queue callbacks can also be delayed by scheduling. The M10 hypothesis is that reducing submitted geometry at the airfield visibility boundary can lower the GPU workload.

## Selection

The AS 33 Me briefing already submits the Bjorli club group. During that preparation the renderer considers static indexed meshes with at least 3,000 indices, largest first. It reads up to one million indices from at most 64 unique geometries. Each geometry gets up to 64 local boxes. The 4 × 4 × 4 partition assigns triangles by centroid. Each occupied box expands around **all three vertices** of every assigned triangle. These boxes can overlap. The source indices and positions remain untouched.

In the existing distant airfield sample test, first project the whole mesh with the current camera, transform, landscape raster size and jitter. If that admits a possible sample, project the occupied boxes. Keep the draw as soon as one can cover a pixel centre. Otherwise the entire draw can be skipped. The margin and near-depth fallback match the original test. This is conservative because each projected triangle lies in the projection of its box for positive depth. A loose box can admit an unnecessary draw.

The finer test applies only to eligible preflight geometry. It leaves shadow, mirror, warmup, multisample, displaced, animated and ordinary near draws alone. Published changes to a position or index buffer, replacement attributes or a partial draw range disable the finer check. Like the existing bridge it assumes callers publish buffer edits through Three.js. The renderer stores the preparation data in a weak geometry map and drops the map on disposal or a new preparation. Bounds use at most 192 KiB of typed array storage plus metadata. No new GPU allocation, shader variant or aircraft asset is required.

## Verification

Run `node --test tests/m10-gpu.test.mjs tests/babylon-airfield-sample.test.mjs tests/m9-pacing.test.mjs tests/foundation-render.test.mjs`. The controlled projection test reads the largest Eurofox primitive from the existing parked aircraft GLB. It samples 256 deterministic poses with mirrored and ordinary transforms and four jitter phases. For new rejections it directly projects all vertices and checks every triangle's screen-space bounding rectangle against pixel centres. This checks coverage on a synthetic trajectory independently of the bin calculation.

Use `&airfieldClusters=0` for the previous whole-mesh coverage policy. Keep prewarming enabled. Under `&foundation=1` the existing canvas foundation snapshot reports cumulative `airfieldClusters.tested`, `skipped` and `indices` since preparation. They count finer checks, extra rejections and their source index counts. They cannot establish actual device execution time or fragment work. Compare front and rear cockpit views and the fixed return window from [M9](m9-pacing.md). Measure the uninstrumented hour separately with the same display, lid and power state. The added preflight work and extra CPU tests can offset GPU savings.

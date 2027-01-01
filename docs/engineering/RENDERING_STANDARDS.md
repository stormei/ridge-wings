# RidgeWings rendering engineering standards

This is the decision and verification guide for work that changes the flight image, frame delivery, data used for scenery, or GPU resources. Start with the [architecture and gaps](ARCHITECTURE_GAPS.md), [research index](research/REFERENCE_INDEX.md), [visual scenarios](VISUAL_QUALITY_CRITERIA.md), [performance budget](PERFORMANCE_BUDGET.md) and [prioritized work](BACKLOG.md). Keep the dated milestone reports as evidence about their respective builds.

## Design contract

The glider pilot needs to read a slope, a landing field, wind over water, a cloud base and a distant ridge. Test each improvement at its useful distance and in motion. Use real georeferenced evidence where permitted. Use publicly documented Microsoft Flight Simulator work and legitimate images as qualitative references. Do not extract assets or infer proprietary internals. Claim improvement only for the conditions observed.

| Layer in the flight image | Ownership and invariants |
| --- | --- |
| 1. Geographic elevation | Retain source, epoch, resolution, horizontal and vertical datum, confidence and attribution. Distinguish bare earth and surface returns. Keep ground contact, atmospheric relief and synthetic detail distinct. |
| 2. Hierarchical geometry | Use local metres east, up and south. Bound residency by bytes and lifetime. Stitch before shading. Carry elevation changes into normals, visibility bounds and anchors. Keep coarser fallback drawable. |
| 3. Aerials | Reproject into the same frame. Track acquisition date, source licence, valid coverage and parent fallback. Avoid reinforcing baked shadows. Keep raw provider tiles local unless redistribution is authorized. |
| 4. Surface classes | Version biome, canopy, road, field, water and settlement masks together. Keep missing data distinct from zero. Represent partial coverage and confidence at edges. |
| 5. PBR surfaces | Linear working light, explicit colour encoding, physical scale, bounded roughness, consistent normal spaces. Use soil, slope, moisture and class evidence. Conserve plausible reflected energy across blends. |
| 6. Small features | Filter subpixel textures. Budget silhouette geometry by projection. Use deterministic placement, fades and access exclusions. Infer no new aircraft collision from cosmetic displacement. |
| 7. Vegetation | Regional stand statistics, stable world seeds, common canopy and ground masks, batched LODs, conservative motion bounds, coherent wind and shadows. |
| 8. Water and land | Retain island topology, local water level and current. Share the shore field with banks and forest. Reflections consume the same sky and cloud state. |
| 9. Atmospheric perspective | Use a shared atmosphere with explicit units and altitude reference. Integrate extinction and in-scattering once along each optical path. Preserve separation of successive ridges. |
| 10. Environmental lighting | Share sun direction, solar attenuation, diffuse sky, cloud visibility, exposure and time across aircraft, land, buildings, clouds, water and probes. Temporal caches must identify the state and view they represent. |

These layers describe dependencies. The [flight graph](../../src/rendering/babylon/flight-render-graph.js) determines actual execution order. Keep the 120 Hz JSBSim boundary independent of asynchronous terrain, weather and presentation. Physics owns lift and wind. Renderers consume time-stamped conditions and may interpolate them. Never derive lift from rendered pixels. Separate weather update, expensive preprocessing, camera and render clocks.

Prefer offline regional preparation for stable classifications, elevation derivatives and shoreline geometry. Spend runtime bandwidth on the camera's plausible route and changing weather. Reuse Babylon WebGPU and WGSL modules, prewarm important variants asynchronously where supported, batch compatible geometry and reuse typed storage. Name the owner, bounds, invalidation, fallback and disposal of each persistent resource. Avoid synchronous GPU readback in flight, frame-dependent object churn, duplicated pipelines and unbounded queues. Justify GPU compute with end-to-end measurements including dispatch and transfer. Introduce WASM only after a measured CPU bottleneck and a matched comparison with the existing path. Retain equivalent fallbacks. Evaluate any legacy dependency at the actual call site before migrating it.

## Required workflow

| Phase | Evidence to retain |
| --- | --- |
| A · Understand | Read root instructions, existing decisions, linked research and active launch path. Identify the reported defect. Capture a reproducible baseline with source revision, data coverage, settings and representative timings before optimization. |
| B · Design | Compare the least invasive option with alternatives, including retaining the baseline. Specify physical assumptions, interfaces, resource costs, dependencies, rollback and measurable pass/fail criteria. |
| C · Experiment | Isolate significant unknowns behind a switch or offline fixture. Freeze time and seed where possible. Compare captures and timings separately. Reject a failing candidate for promotion. Retain the evidence and flag open failures. |
| D · Implement | Integrate the validated design at the owning module. Preserve public entry points and existing quality controls. Add numerical, resource-lifetime, fallback and regression tests appropriate to the risk. |
| E · Validate | Follow the [visual protocol](VISUAL_QUALITY_CRITERIA.md) and [performance protocol](PERFORMANCE_BUDGET.md). Check shader compilation on both feature paths, temporal artifacts, memory after repeated crossings and platform compatibility. Mark skipped, failed and blocked checks separately. |
| F · Document | Update the relevant research summary, decision record, test commands, measurements, limitations and backlog. Keep captures, profiles, builds and licensed input data in ignored storage. Update [attribution](../../ATTRIBUTION.md) for every incorporated source or derivative. |

A build alone establishes no visual or performance result. A fast replay with paused physics establishes no live flight rate. A demanding case cannot be relabelled after a missed target. Preserve quality and resolution when comparing performance. Document any separate quality trade-off.

## Records and confidence

Label **repository fact** with an implementation path and revision, **published evidence** with author, link, relevant section and scope, **assumption** with its sensitivity, **proposal** with a falsifiable test, and **measured result** with a reproducer. State unavailable sources and partial access explicitly. Resolve conflicts against current code and repeatable measurements, preserving the historical report and documenting any supersession.

For a substantial change use the [ADR template](adr/TEMPLATE.md) and link it to the relevant [backlog entry](BACKLOG.md). Record rejected approaches and status. A proposal is eligible for acceptance only after validation. Keep failed gates visible. The [surface experiment](adr/0001-regional-surfaces.md) illustrates the distinction.

# Rendering improvement backlog

Active trials are linked below. Remaining entries are proposals. Relative cost and complexity are planning estimates. Every item inherits the [visual protocol](VISUAL_QUALITY_CRITERIA.md), [performance gates](PERFORMANCE_BUDGET.md), rights review and ADR requirement. Preserve flight physics. If evidence rules out a hypothesis, close that experiment and document why.

[M9 terrain lighting and reconstruction](adr/0028-terrain-horizon.md)

[M8.3–8.4 regional materials and relief](m8-landscape.md) · [ADR 0027](adr/0027-regional-landscape.md)

[M8 ENLB imagery and geometry trial](m8-enlb.md) · [ADR 0026](adr/0026-enlb-imagery-mesh.md)

## P0 · Establish trust in the comparison

**1. Reproduce frame pacing and attribute the stalls** · Medium effort. [GPU research](research/GPU_OPTIMIZATION.md)

**In progress.** [Stall diagnostics and measured runs](p0-frame-pacing.md) · [ADR 0002](adr/0002-frame-attribution.md) · [Terrain transfer and GPU scheduling trial](terrain-flow.md) · [Exterior submission, filtering and departure preparation](exterior-submission.md). Native acceptance remains open.

- **Gap and approach.** The native M1 flight missed its target and repeated controls drifted. Use the current graph to correlate CPU work, GPU passes where supported, first-use compilation, stream arrivals and actual presented intervals. Compare A/B/B/A after equivalent warm-up and on repeated hill and runway crossings.
- **Benefit and cost.** Preserve sharpness and stable motion during turns. Diagnostics consume time and memory, so run them separately. Requires isolated builds, pinned scenery and identical power settings. Confounding from OS load, adaptive scale or temperature is the main risk.
- **Accept when** a second operator can reproduce the report, missed intervals are classified or explicitly unresolved, paired controls establish the noise range, and proposed fixes meet the native gate and hour-long retention protocol. Record unavailable devices.

**2. Establish a licensed regional terrain and mask manifest** · Medium effort. [Norwegian datasets](research/NORWEGIAN_DATA.md), [terrain](research/TERRAIN_RENDERING.md)

**In progress.** [Offline inventory and measured coverage](regional/README.md) · [ADR 0003](adr/0003-regional-evidence.md) · [Terrain Engine 2.0 M0 and M1](terrain-engine-2.md) · [ADR 0006](adr/0006-enlb-survey.md). Review holds remain on 17 of 33 records. [M2 geometry and riverbanks](terrain-engine-2-m2.md) · [ADR 0007](adr/0007-enlb-mesh.md) · [Adaptive M2 and bank integration](terrain-engine-2-adaptive.md) · [ADR 0008](adr/0008-enlb-adaptive.md) · [M3 ground materials and vegetation](terrain-engine-2-m3.md) · [ADR 0009](adr/0009-enlb-materials.md) · [M3 conifers and scan library](terrain-engine-2-m3-finish.md) · [ADR 0010](adr/0010-enlb-bank-atlas.md). Resolve native pacing and verify residency before extending the region.

- **Gap and approach.** Source dates, rights, datums and mask coverage differ. Inventory each Bjorli input and one contrasting fjord corridor. Precompute confidence, coverage and boundary checks from approved products. Preserve fallback for omitted layers.
- **Benefit and cost.** Better shoreline, forest edge and road alignment. Offline builds and pack storage grow. Runtime should need only bounded page metadata. Requires provider terms and coordinate test points. Stale rights or a shifted height datum can invalidate the pack.
- **Accept when** each shipped layer and derivative has a verifiable grant, attribution, version, transform and sample location. Mark excluded inputs explicitly. Rebuild deterministically, test seam samples and check unchanged runway and water levels.

## P1 · Make weather and terrain legible to the pilot

**3. Validate cloud cues against simulated lift** · Medium effort. [Weather](research/WEATHER_VISUALIZATION.md), [volumes](research/VOLUMETRIC_CLOUDS.md)

- **Gap and approach.** Visual mode selection affects coupling to thermals. First expose existing source IDs, cap height, advection, age and uncertainty to a diagnostic fixture. Replay developing, dry, decaying, sheared and ridge cases against a time-stamped snapshot. Compare existing modes before choosing a default.
- **Benefit and cost.** More trustworthy lift cues and streets. Bounded snapshot interpolation adds some CPU and upload work. Depends on item 1 and recorded weather profiles. Risk of a false one-cloud-per-updraft rule.
- **Accept when** source-locked cases reproduce within the declared field resolution and update interval, drift follows wind, dry lift stays possible, and decaying clouds can outlive lift. Record false cues and missed caps by mode. Verify entry and exit along the actual density field.

**4. Make sun, sky and cloud shade consistent** · Medium effort. [Atmosphere](research/ATMOSPHERIC_SCATTERING.md), [light](research/LIGHTING_AND_SHADOWS.md)

**In progress.** [M7 environmental lighting](m7-environment.md) · [ADR 0023](adr/0023-environment-light.md) · [M7 screen-space occlusion](m7-occlusion.md) · [ADR 0024](adr/0024-screen-occlusion.md) · [M7 contact lighting](m7-contact-return.md) · [ADR 0025](adr/0025-contact-return.md)

- **Gap and approach.** Multiple receiving surfaces and local haze adjustments make double attenuation hard to diagnose. Compare synchronized beam, sky, transmission and exposure samples on aircraft, roof, forest edge and water. Reuse the existing probe first.
- **Benefit and cost.** Clearer valley separation and usable visibility in shade. A shared sample may replace repeated work. Additional LUTs require measured headroom. Depends on items 1 and 3. Watch stale probes and temporal exposure lag.
- **Accept when** matched triplets in sun, shade and low sun agree with the documented linear-light calculation within a predeclared numeric tolerance, direct visibility is applied once, and the same shadow crosses receivers in the expected order. Record uncalibrated photos separately.

**5. Qualify surface detail for wider use** · Medium effort. [Materials](research/TERRAIN_MATERIALS.md), [experiment](adr/0001-regional-surfaces.md)

**In progress.** [Terrain mixtures and clutter](terrain-flow.md) remain experimental. Check the pale alpine boundary against source coverage and terrain masks.

- **Gap and approach.** The working candidate still shows smooth deadfall, repeating patches and uncertain GPU cost. Test regional masks, contact darkening at actual intersections and one anti-tiling option on a fixed rock and meadow pair. Confirm off-site clutter in an eligible clearing.
- **Benefit and cost.** Stronger near-field scale and fewer repeating marks. Extra samples and geometry could increase bandwidth and overdraw. Depends on items 1 and 2. A full WebGPU binding layout or a broad exclusion can make the effect disappear.
- **Accept when** both ordinary and detailed layouts compile on supported adapters, eligible close scenes submit visible objects, protected areas stay clear and no seam, jump, contact change or benchmark regression appears. Preserve the baseline switch until measured gates pass.

**6. Reconcile forest edges, floor and distant canopy** · High effort. [Vegetation](research/VEGETATION.md)

- **Gap and approach.** Stock, clearing and shadow data can disagree. Publish a shared placement revision and compare species-conditioned crown variants across geometry and impostors.
- **Benefit and cost.** Readable road clearances, ridge silhouettes and forest interiors. Additional atlas storage and modest generation work. Requires item 2 and the existing indirect fallback. New variants may break batching.
- **Accept when** removed stands clear corresponding ground and shadow masks, retained trees preserve IDs through a return flight, sampled crowns respect protected margins, and silhouette and luminance transitions remain within the repeat-capture envelope.

## P2 · Target costly regional features after profiling

**7. Couple shore transitions and reflection reuse** · Medium effort. [Water](research/WATER_RENDERING.md)

**In progress.** [Sparse reflection trial](adr/0004-terrain-flow.md) with coverage, view and scheduling checks. Large projected water areas still use the existing policy.

- **Gap and approach.** Level and reflection validity vary from rivers to lakes and fjords. Share a signed shoreline field and test projected error for updating the mirror.
- **Benefit and cost.** Better bank contact during banking flight. A new field costs storage and may save mirror passes. Requires items 1, 2 and 4. Stale reflections and lost island holes are the main risks.
- **Accept when** Rauma, Lesjaskogsvatnet and Molde keep topology, level, flow and highlights through a reversal and cache eviction, with no new long mirror stalls.

**8. Evaluate fine ridge residuals only where needed** · High effort. [Clipmaps](research/TERRAIN_RENDERING.md)

- **Gap and approach.** Coarse regional grids can flatten a close cliff. Measure silhouette error against approved independent elevation checkpoints. Prototype one prefiltered residual page with a conservative extent before considering wider GPU displacement.
- **Benefit and cost.** Better parallax in ridge soaring. Additional decode, texture bandwidth and bounds work. Requires items 1 and 2. Risk of gaps, floating vegetation and contact divergence.
- **Accept when** held-out ridge error improves beyond repeatability, reversals show no holes, protected vertices and contact samples are unchanged, and residency and pacing meet budget. Keep existing geometry where the gain is imperceptible.

## Bjorli material and clutter trial

See the [M4–M6 report](terrain-engine-2-m456.md). Keep the public default unchanged until pacing, ground alignment and repeated seasonal checks pass. Priorities are to separate streaming stalls from near-ground fragment cost, check the 5 km edges and return crossings, distinguish heath, marsh, bedrock and mixed litter using verified source coverage, and validate a second origin before expanding the trial. The one-metre ENLB displacement and land survey have independent coverage limits.

## ENLB forest evaluation · open

[Forest and material trial](terrain-engine-2-forest.md) remains opt-in. Resolve silhouette stippling at sky boundaries and isolate the native-resolution runway regression before promotion. Retest the grove, runway and live flight separately. Keep the matched te30 captures as control.

[Layered foliage and mirror forecast](enlb-forest-volume.md) improved sky-edge continuity in the grove. Native grove and runway pacing remain below acceptance. Isolate the mirror forecast with matched runs using mirrorSchedule=0, then profile the increased near canopy coverage separately. The synthetic queue test cannot justify promotion.

[Model-derived tree levels](enlb-botanical.md) are available in the M6 trial. Both native routes miss sustained timing. Isolate close spray overdraw against middle geometry with identical visible instance lists. Seek local birch masters for the remaining repeated deciduous forms.

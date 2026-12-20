# Independent M16 checks

Run `node --test tests/m16-qa.test.mjs` for the six offline checks. These use the packed ELVIS reach R103004001-11606119-0, the N50 rings, Kartverket DTM1 and DTM10 and the production terrain grid kernel. The M15 reference is commit `1e615d8`. The paired grid experiment toggles only the new excavation step.

## Direction, coverage and tile joins

Across 969 samples from the local ELVIS reach, the fitted surface fell 1.80 m with no local rises. The lowest dot product of the fitted direction and the source segment tangent was 0.876. The profile is a visual estimate. Its smoothing gives a different descent from the 2.3 m between nearest DTM10 endpoint samples reported in M15.

An independent polygon crossing test west of the runway found 1,968 water samples and 1,468 island samples on a 2 m lattice. All classifications agreed with the signed bank field. Across the full profile, 2,069 of 22,496 ELVIS samples fell outside mapped water. Every such sample had water within a perpendicular transect extending 90 m each way, sampled at 2 m spacing. Islands and differences between the two sources make the distinction important. This does not establish continuous visible coverage. Adjacent local panels matched at 145 shared vertices for height, UVs, flow and grade.

## Terrain and physics

The following counts measure interpolated terrain triangles at or above the fitted water level, before any extra surface offset. The test samples the local reach at least 5 m inside the mapped banks and centres each test grid on the nearest ENLB tile boundary.

| Grid | Samples | Excavation off | Excavation on |
| --- | ---: | ---: | ---: |
| z18, 320 segments | 551 | 547 | 0 |
| z17, 128 segments | 916 | 899 | 0 |
| z16, 160 segments | 916 | 916 | 5 |

These are isolated grid measurements. Ring selection, morphing, GPU depth and shading determine the final image. The five residual z16 intersections indicate potential coarse-grid clipping.

A regression check at the northwest tributary found a 17.35 m jump in one metre at the original 96 m corridor cutoff. With the new taper, the largest one-metre step across the same 20 m transect at south −6,348 m is 0.21 m. This local check does not validate every tributary.

The worker receives a separate carve switch. The main-thread fallback applies the same carve function, and lake levels take precedence. Bjorli physics and atmospheric queries read the original elevation rasters. All 969 paired queries returned identical values before and after constructing the render grids. No aircraft, flight-model data or simulation file changes were found against the reference. These headless checks did not run a browser or benchmark.

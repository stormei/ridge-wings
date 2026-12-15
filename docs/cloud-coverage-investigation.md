# Cloud coverage and layer isolation — 2026-09-28

Diagnostic-only investigation at Schänis using `cloudinspect=1`. No gameplay
cloud defaults were changed in this investigation.

## Comparison boundaries

The diagnostic freezes camera and cloud drift and resets settings before each
variant. The baseline, native-layout, lower-coverage and layer-geometry captures
used the same test view. This is a reproducible spawn view, not a recreation of
the user's moving camera. A later viewport resize/reload means the scale-only
capture is qualitative, not a strict image pair.

The native-layout reference restores the native weather shader and native
weather/shape scales, but retains scene lighting, rendering budget, profile
heights and per-layer coverage. It is NOT an untouched Takram demo.

## Observations

- Current: convincing nearby billows, conspicuous distant horizontal shelves.
- Native layout at the same profile heights: broad dark bases and distant
  stacking remain. Reverting distribution alone is not a demonstrated fix.
- Coverage uniform reduced by 30% for both cumulus populations: clearly more
  open sky, smaller cloud footprints and reduced distant joining. Some horizon
  bands remain. This changes cloud amount; it is not a free realism improvement.
- Native layer dimensions (650/1200 m depth and a 250 m relative base offset,
  from the installed CloudLayers.DEFAULT): different nearby silhouettes, but
  distant shelves remain. Randomizing bases is not justified by this test.
- Native weather scale only: altered distribution does not visibly eliminate
  distant stacking; repeat with a fixed viewport before ranking it quantitatively.

## Conclusion

Coverage calibration has stronger visual leverage than the recent mild
distribution changes. The next implementation should calibrate the renderer's
coverage response to authored soaring conditions, with top-down sky fraction
checks for fair and strong convection, rather than blindly applying a universal
30% reduction. Keep cloud-base physics, lighting and shape erosion unchanged.
Test Bjorli as well before promoting a new mapping. This investigation does not
validate cloud-to-lift correlation or GPU performance.

Build passed; six focused cloud tests passed; browser error log was empty.

## Follow-up: coverage response calibration

Production conditions/soaring now use a continuous monotonic transfer curve in
`cloud-coverage.js`. Authored fair coverage 0.38 maps to renderer 0.28 (previously
about 0.313); strong 0.48 maps to 0.32 (previously about 0.414). These are shader
inputs, NOT measured sky-cover percentages. Stable/blue and overcast endpoints
are retained, as are physical profiles and high-cloud coverage.

An initial fair value of 0.22 was rejected after the Schänis top-down check left
mostly wisps. The revised 0.28 retains distinct cloud bodies in the Bjorli test.
Strong 0.32 retains substantial clusters with larger clear gaps in both test
locations. This is qualitative visual calibration, not a measured regional sky
fraction or a new validation of cloud/lift correlation. Horizon stacking can
still occur. The diagnostic includes a previous-response comparison.

Nineteen targeted tests passed, including monotonicity, continuity, bounds and
unchanged physical cloud settings. No extra shader samples or loops are added
by this response mapping; runtime frame-rate differences were not benchmarked.

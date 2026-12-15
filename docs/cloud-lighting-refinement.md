# Rendering-only cloud lighting refinement

Cinematic gameplay uses 100 m secondary light-march spacing (previously 250 m)
and sky fill 1.0 (previously 1.15). Takram's installed high-quality preset uses
100 m spacing. The existing light iteration budgets remain unchanged.
Showcase and lower gameplay quality settings are unchanged.

Compared frozen Schänis clouds at the original horizon and a 90-degree side
view. The closer side view showed a modest internal-lighting improvement, not
a photorealistic transformation. Shape, coverage, density, layer heights,
weather, thermals, optical coefficients and phase function were not changed.
The accurate-phase alternative was not promoted: Takram notes its dependence
on more precise multiple scattering, and the comparison did not justify it.

Opt-in `cloudinspect=1` retains Previous cinematic lighting for repeatable A/B
testing. No diagnostic controls are added to ordinary gameplay. Sky fill is
also copied by the existing reflection synchronization. No extra light samples
were added, but GPU/frame-time equivalence has not been benchmarked.

## Final reconstruction check

Compared the frozen Schänis side view with current settings, temporal
upscaling disabled, and temporal upscaling disabled at resolutionScale=1.
The full-resolution reference preserves the same smooth broad undersides and
soft/cotton-like appearance. There is no compelling photographic improvement
in this view to justify promoting the higher-workload path. This is a static
comparison, not a moving-camera ghosting test or a GPU benchmark.
Production settings remain unchanged. The full-resolution reference remains
available only in the opt-in inspection menu for reproducibility.

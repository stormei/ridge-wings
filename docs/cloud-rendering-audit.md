# Cloud rendering audit — 27 September 2026

Reference implementation: Takram's official [vanilla example](https://github.com/takram-design-engineering/three-geospatial/blob/main/storybook/src/clouds/Clouds-Vanilla.tsx) and [cloud layers documentation](https://github.com/takram-design-engineering/three-geospatial/tree/main/packages/clouds). Installed package shader source was checked as well.

## Corrections

- The existing terrain shadow receiver was restricted to Bjorli. Enable it at all flight locations (not the water/vegetation editors). It consumes the existing Takram Beer shadow map, with the existing 70% strength and on/off control. No additional shadow render pass or resolution increase.
- Remove the repeated three-lobe stamp from the thermal condensation guide. It now specifies only a wind-aligned region; native world-space weather and 3D shape/erosion textures determine structure.
- Allow more native weather variation within that region. Keep a nonzero modulation floor to avoid multiplying two sparse occurrence masks and losing all thermal clouds.
- The guide's green channel stores coverage-weighted depth. Condition-driven thermals use their parcel ceiling minus condensation base, capped by regional layer depth; legacy/tutorial sources without a physical cloud ceiling retain the artistic 55–100% development range. Condensation base remains unchanged. Both visible clouds and their shadows use the same adjustment before Takram's native height profile.
- Remove the renderer's 250 m minimum depth. A zero-depth convective layer has zero height and density; 50 m and 75 m layers remain that shallow. Independent high clouds remain available. The existing regional-overcast blend still takes over at high coverage; it is not a locally parcel-resolved stratus model.

## Boundaries

The thermal guide is our simulation integration, not a feature supplied by Takram. Native density, erosion, scattering, phase functions and textures remain Takram's. This pass does not change sky colours, accepted water, flight physics, thermal lift, ridge lift, or rendering quality budgets.

A common condensation base can be physically appropriate. Random base altitude is not a realism fix. Spatial humidity/temperature profiles would be needed for physically supported local base variation.

## Verification and limits

Production build and cloud/shadow regression tests pass. Schänis browser inspection confirms the receiver is connected and volumetric clouds render without captured console errors. This is not a calibrated visual shadow-strength comparison or a GPU benchmark. Silhouette quality still needs comparison at fixed weather/camera, including low coverage, overcast and above-cloud views; this pass is not a claim of photorealism.

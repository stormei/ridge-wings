# Terrain decisions

- **Use the moving near grid.** The existing terrain worker already stitches
  the survey to the parent, returns a contact copy and recalculates the
  culling boxes. A separate camera tessellation pass would duplicate that
  work. The tradeoff is a lower limit on the width of a visible feature,
  especially at sites with 112 segments.
- **Use signed topographic position.** A mesh change alone can disappear
  under the detailed survey normal map. Encode the relief on the triangle
  vertices so the same shape affects moisture, normals and exposed stone.
  Preserve both margin bytes and the biome in the existing stream.
- **Use local treeline where known.** In the first candidate, hue-based
  coverage suppressed the effect across brown alpine vegetation. Tie
  upland forms to elevation and terrain curvature. Retain the water, snow,
  runway, access and mapped building protections.
- **Keep aircraft and weather on their existing surveys.** The new
  features are inferred, not measured. Off-strip ground contact can
  therefore differ from a synthetic crest or depression. Avoid using
  these forms for physical wind or landing calculations.
- **Compare production builds in separate sessions.** Running two Chrome
  WebGPU sessions together slowed capture substantially on the 16 GiB
  machine. Discard the first candidate's concurrent runway recording for
  pacing comparisons. Timing runs use no canvas recording.

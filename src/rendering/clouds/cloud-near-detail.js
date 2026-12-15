// Stabilize detail transitions without adding a render target or noise lookup.
function replaceOnce(source, anchor, replacement) {
  if (source.split(anchor).length !== 2) throw new Error(`Cloud shader anchor changed: ${anchor}`);
  return source.replace(anchor, replacement);
}

// Preserve Takram's native 3D density/erosion. Only fix the weather lookup
// footprint so view rays, shadows and reflections see identical coverage.
export function stabilizeCloudWeather(source){
 return replaceOnce(source,
  'uv * localWeatherRepeat + localWeatherOffset,\n      mipLevel',
  'uv * localWeatherRepeat + localWeatherOffset,\n      0.0');
}

// Weather is a 2D coverage field. Fully saturated cells otherwise survive the
// erosion remap unchanged, producing solid extruded columns. Preserve broad
// 3D shape modulation even there, shared by visible and shadow sampling.
export function improveCloudMacroShape(source){
 // Coverage defines geometry. Choosing its mip from screen derivatives makes
 // that geometry change when the camera rotates or crosses the globe-UV seam.
 // Always use the same base weather field for view and shadow rays. Noise
 // detail can still fade with distance independently of this silhouette field.
 source=replaceOnce(source,
   'uv * localWeatherRepeat + localWeatherOffset,\n      mipLevel',
   'uv * localWeatherRepeat + localWeatherOffset,\n      0.0');
 return replaceOnce(source,
  'density = remapClamped(density, vec4(1.0 - shape) * shapeAmounts, vec4(1.0));',
  `density = remapClamped(density, vec4(1.0 - shape) * shapeAmounts, vec4(1.0));
   float macroBody=smoothstep(0.18,0.78,shape);
   density*=mix(vec4(1.0),vec4(macroBody),clamp(shapeAmounts,0.0,1.0));
   // A thin condensation base and a broad crown taper, not vertical walls.
   // Apply only to the two cumulus layers; preserve the high cirrus layer.
   vec4 envelope=smoothstep(vec4(0.0),vec4(0.065),weather.heightFraction)
     * (vec4(1.0)-smoothstep(vec4(0.58),vec4(1.0),weather.heightFraction));
   density.xy*=envelope.xy;`);
}

// Use the same density field for visible and shadow rays. Erosion removes
// material at edges: it must not double the interior density each time detail
// becomes available at a different mip level.
export function improveCloudErosion(source) {
  source=replaceOnce(source,
    'if (mipLevel * 0.5 + (jitter - 0.5) * 0.5 < 0.5) {',
    'if (mipLevel < 1.5) {\n    float detailWeight = 1.0 - smoothstep(0.5, 1.5, mipLevel);');
  return replaceOnce(source,
    'density = remapClamped(density * 2.0, vec4(modifier * 0.5), vec4(1.0));',
    'density = mix(density, remapClamped(density, modifier * 0.22, vec4(1.0)), detailWeight);');
}

export function improveNearbyClouds(source) {
  // Do not let ray-origin derivatives select different density detail for
  // neighbouring pixels. A distance-only footprint is invariant under camera
  // rotation and render-resolution changes; fine erosion fades only far away.
  source=replaceOnce(source,
    'float mipLevel = log2(max(1.0, rayStartTexelsPerPixel + rayDistance * 1e-5));',
    'float mipLevel = log2(max(1.0, (rayNearFar.x + rayDistance) / 12000.0));');
  // maxStepSize in the upstream marcher only controls empty-space skipping.
  // Its occupied steps otherwise grow without a bound, losing thin silhouettes.
  source = replaceOnce(source,
    'float stepSize = minStepSize + (perspectiveStepScale - 1.0) * rayNearFar.x;',
    'float stepSize = min(maxStepSize, minStepSize + (perspectiveStepScale - 1.0) * rayNearFar.x);');
  const primaryGrowth = 'stepSize *= perspectiveStepScale;';
  if (source.split(primaryGrowth).length !== 5) throw new Error('Cloud primary step anchors changed');
  // The fourth occurrence belongs to the independent shadow-length march.
  for(let i=0;i<3;i++)source=source.replace(primaryGrowth,'stepSize = min(maxStepSize, stepSize * perspectiveStepScale);');
  // Empty-space acceleration is useful, but its first occupied sample can
  // overshoot the silhouette by hundreds of metres. Refine that interval once,
  // then advance with small steps until occupied: never repeatedly backtrack.
  source=replaceOnce(source,
    'float rayDistance = stepSize * jitter * 2.0;',
    `float rayDistance = stepSize * jitter * 2.0;
     float previousEmptyStep = 0.0;
     bool refiningCloudEntry = false;`);
  const skip='rayDistance += mix(stepSize, maxStepSize, min(1.0, mipLevel));';
  if(source.split(skip).length!==3)throw new Error('Cloud empty-space anchors changed');
  source=source.replaceAll(skip,`
      float skipDistance = refiningCloudEntry ? minStepSize :
        min(mix(stepSize, maxStepSize, min(1.0, mipLevel)),
          mix(minStepSize * 2.0, maxStepSize, smoothstep(3000.0, 12000.0, rayNearFar.x + rayDistance)));
      previousEmptyStep = refiningCloudEntry ? 0.0 : skipDistance;
      rayDistance += skipDistance;`);
  source=replaceOnce(source,
    'MediaSample media = sampleMedia(weather, position, uv, mipLevel, jitter, sampleCount);',
    `if (!refiningCloudEntry && previousEmptyStep > minStepSize * 1.5) {
       rayDistance = max(0.0, rayDistance - previousEmptyStep + minStepSize);
       previousEmptyStep = 0.0;
       refiningCloudEntry = true;
       stepSize = minStepSize;
       continue;
     }
     refiningCloudEntry = false;
     previousEmptyStep = 0.0;
     // Retain economical large steps at distance, resolve nearby lobes closely.
     stepSize = min(stepSize, mix(minStepSize * 1.5, maxStepSize,
       smoothstep(3000.0, 12000.0, rayNearFar.x + rayDistance)));
     MediaSample media = sampleMedia(weather, position, uv, mipLevel, jitter, sampleCount);`);
  return source;
}

// Playable conditions retain the native near-field density, but move the
// erosion transition off the per-pixel temporal jitter so banks do not
// alternately reveal and remove detail from the same cloud edge.
export function stabilizeFlightClouds(source){
 source=stabilizeCloudWeather(source);
 source=replaceOnce(source,'if (mipLevel * 0.5 + (jitter - 0.5) * 0.5 < 0.5) {',
  'if (mipLevel < 1.25) {');
 const nativeDetail='remapClamped(density * 2.0, vec4(modifier * 0.5), vec4(1.0))';
 return replaceOnce(source,'density = '+nativeDetail+';',
  'density = mix(density, '+nativeDetail+', 1.0 - smoothstep(0.65, 1.25, mipLevel));');
}

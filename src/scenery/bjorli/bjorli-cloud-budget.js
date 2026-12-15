// Keep local scenery/cockpit pixels sharp. Bound cinematic ray work without
// changing weather coverage, layer heights, noise morphology or sun direction.
export function applyBjorliCloudBudget(effect){
 const c=effect.clouds;
 c.maxRayDistance=Math.min(c.maxRayDistance,45000);
 c.minStepSize=Math.max(c.minStepSize,35);
 c.maxStepSize=Math.max(c.maxStepSize,320);
 c.maxIterationCount=Math.min(c.maxIterationCount,300);
 c.maxIterationCountToGround=Math.min(c.maxIterationCountToGround,0);
 c.maxIterationCountToSun=Math.min(c.maxIterationCountToSun,2);
 if(Number.isFinite(c.multiScatteringOctaves))c.multiScatteringOctaves=Math.min(c.multiScatteringOctaves,4);
}

// Bound capture work independently of viewport/DPR. Cloud and terrain budgets
// differ: increasing the coastline capture must not multiply cloud ray cost.
export const GAMEPLAY_REFLECTION_QUALITY=Object.freeze({
 terrainSize:768,
 cloudOutputSize:512,
 cloudResolutionScale:1,
});

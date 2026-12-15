// Static scenery should only be re-grounded after a terrain revision or newly
// loaded assets. Callers without revision tracking retain a timed fallback.
export function createSceneryRefreshGate(fallbackSeconds=.75){
 let previousRevision,previousLoaded=-1,lastTime=-Infinity;
 return (revision,loaded,time)=>{
  const tracked=revision!==undefined;
  const terrainChanged=tracked?revision!==previousRevision:time-lastTime>fallbackSeconds;
  const assetsChanged=loaded!==previousLoaded;
  if(!terrainChanged&&!assetsChanged)return null;
  previousRevision=revision;previousLoaded=loaded;lastTime=time;
  return {terrainChanged,assetsChanged};
 };
}

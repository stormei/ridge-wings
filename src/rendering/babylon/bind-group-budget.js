import {EngineStore} from '@babylonjs/core/Engines/engineStore.js';
import {WebGPUCacheBindGroups} from '@babylonjs/core/Engines/WebGPU/webgpuCacheBindGroups.js';

// Babylon's static lookup tree holds old buffer/texture combinations even
// after the corresponding meshes leave the scene. Isolate this dependency
// on Babylon internals here. Counts are creation events, not live GPU bytes.
export function createBindGroupBudget(engine,cache=WebGPUCacheBindGroups,engines=EngineStore.Instances){
 let resets=0,retiredCreations=0;
 return {
  beginFrame(){
   // Only discard lookup tables between submissions. Existing draw contexts
   // keep their active groups. Never reset another WebGPU engine's cache.
   const created=cache.NumBindGroupsCreatedTotal;
   if(!(created>=8192)||!engine.isWebGPU||!engines.includes(engine))return;
   if(engines.some(e=>e!==engine&&e.isWebGPU))return;
   cache.ResetCache();
   retiredCreations+=created;
   resets++;
  },
  get stats(){return {resets,retiredCreations,createdSinceReset:cache.NumBindGroupsCreatedTotal};}
 };
}

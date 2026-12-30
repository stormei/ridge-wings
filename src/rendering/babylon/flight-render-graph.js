import {Constants} from '@babylonjs/core/Engines/constants.js';

// Edges refer to this frame only. A missing producer uses its last published
// texture (e.g. cached shadows). Temporal history always reads the other buffer.
export const flightDependencies={
 shadow:[],cloudShadow:[],cloudShadowResolve:['cloudShadow'],
 cloud:['cloudShadowResolve'],cloudResolve:['cloud'],
 reflection:['shadow','cloudResolve'],filter:['reflection'],water:['shadow','cloudResolve'],
 cabin:['shadow','filter'],aircraft:['shadow','filter','cabin'],
 eyeDepth:['aircraft'],landscape:['shadow','cloudResolve','reflection','water','aircraft','eyeDepth'],
 resolve:['landscape'],composite:['aircraft','eyeDepth','landscape','resolve'],
 external:[]
};

// Keep independent passes in registration order, including individual mip
// slices and the resolve/upscale chain. No texture names or camera heuristics.
export function compilePasses(roles,dependencies=flightDependencies){
 const order=[],visiting=new Set(),done=new Set();
 let edges=0;
 function visit(i){
  if(done.has(i))return;
  if(visiting.has(i))throw Error('Render dependency cycle at '+roles[i]);
  visiting.add(i);
  for(const input of dependencies[roles[i]]){
   for(let j=0;j<roles.length;j++)if(roles[j]===input){edges++;visit(j);}
  }
  visiting.delete(i);
  done.add(i);
  order.push(i);
 }
 for(let i=0;i<roles.length;i++)visit(i);
 return {order,edges};
}

export function createFlightRenderGraph(scene,canvas){
 const roles=new WeakMap(),queued=[],inputs=[],signature=[],output=[],seen=new Set();
 const stats={frames:0,passes:0,edges:0,reused:0,compiled:0,duplicates:0,
  depthAliases:0,sharedDepthBytes:0,depthRecoveries:0};
 const eyePairs=new WeakMap(),borrowed=[];
 // Visibility has already consumed the previous landscape depth by bind().
 // The eye pass stores its sampled distances in R16F colour. Its depth
 // attachment is dead before landscape clears and publishes the next depth.
 function registerEyeDepth(eye,landscape){
  if(!scene.getEngine().isWebGPU)return;
  const pair={landscape,complete:false};
  eyePairs.set(eye,pair);
  landscape.onAfterUnbindObservable.add(()=>{pair.complete=true;});
 }
 function reuseDepth(eye){
  const pair=eyePairs.get(eye);
  if(!pair)return;
  const {landscape}=pair;
  const source=landscape.renderTarget,scratch=eye.renderTarget;
  const depth=source?.depthStencilTexture,prior=scratch?.depthStencilTexture;
  if(!depth||!prior)return;
  // Recheck the wrappers after every resize or context restoration.
  if(!seen.has(landscape)||roles.get(landscape)!=='landscape'||scene.renderTargetsEnabled===false||
     eye.refreshRate!==1||landscape.refreshRate!==1||eye.skipInitialClear||landscape.skipInitialClear||
     source.samples!==1||scratch.samples!==1||depth.format!==Constants.TEXTUREFORMAT_DEPTH32_FLOAT||
     prior.format!==depth.format||source.width!==scratch.width||source.height!==scratch.height){
   if(prior===depth)scratch.createDepthStencilTexture(0,false,false,1,depth.format);
   return;
  }
  if(prior!==depth){
   // Babylon releases the private allocation and acquires a reference
   // for the borrower. Both wrappers still own their colour separately.
   source.shareDepth(scratch);
   stats.depthAliases++;
  }
  pair.complete=false;
  borrowed.push(pair);
  stats.sharedDepthBytes+=source.width*source.height*4;
 }
 let original,plan;
 function register(target,role){
  if(!Object.hasOwn(flightDependencies,role))throw Error('Unknown render pass '+role);
  roles.set(target,role);
 }
 function enqueue(target,role){
  register(target,role);
  queued.push(target);
 }
 function append(target){
  if(seen.has(target)){stats.duplicates++;return;}
  seen.add(target);
  inputs.push(target);
 }
 function bind(){
  if(original)throw Error('Render graph already bound');
  for(const t of scene.customRenderTargets)append(t);
  for(const t of queued)append(t);
  let changed=!plan||signature.length!==inputs.length;
  signature.length=inputs.length;
  for(let i=0;i<inputs.length;i++){
   const role=roles.get(inputs[i])??'external';
   if(signature[i]!==role)changed=true;
   signature[i]=role;
  }
  if(changed){plan=compilePasses(signature);stats.compiled++;}
  else stats.reused++;
  stats.sharedDepthBytes=0;
  for(const i of plan.order){
   if(signature[i]==='eyeDepth')reuseDepth(inputs[i]);
   output.push(inputs[i]);
  }
  original=scene.customRenderTargets;
  scene.customRenderTargets=output;
  stats.frames++;stats.passes=output.length;stats.edges=plan.edges;
  if(stats.frames%60===1||stats.sharedDepthBytes!==publishedBytes){
   canvas.dataset.renderGraph=JSON.stringify(stats);
   publishedBytes=stats.sharedDepthBytes;
  }
 }
 let publishedBytes;
 function release(){
  if(original)scene.customRenderTargets=original;
  original=null;
  queued.length=inputs.length=output.length=0;
  seen.clear();
  // If rendering aborted between the two passes, never offer an eye
  // buffer as previous terrain. A new resource invalidates depthHistory.
  while(borrowed.length){
   const pair=borrowed.pop();
   if(!pair.complete){
    pair.landscape.renderTarget?.createDepthStencilTexture(0,false,false,1,Constants.TEXTUREFORMAT_DEPTH32_FLOAT);
    stats.depthRecoveries++;
   }
  }
 }
 return {register,registerEyeDepth,enqueue,bind,release,stats,role:target=>roles.get(target)};
}

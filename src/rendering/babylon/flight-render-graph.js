// Edges refer to this frame only. A missing producer uses its last published
// texture (e.g. cached shadows). Temporal history always reads the other buffer.
export const flightDependencies={
 shadow:[],cloudShadow:[],cloudShadowResolve:['cloudShadow'],
 cloud:['cloudShadowResolve'],cloudResolve:['cloud'],
 reflection:['shadow','cloudResolve'],filter:['reflection'],water:['shadow','cloudResolve'],
 cabin:['shadow','filter'],aircraft:['shadow','filter','cabin'],
 eyeDepth:['aircraft'],landscape:['shadow','cloudResolve','reflection','water','aircraft'],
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
 const stats={frames:0,passes:0,edges:0,reused:0,compiled:0,duplicates:0};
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
  for(const i of plan.order)output.push(inputs[i]);
  original=scene.customRenderTargets;
  scene.customRenderTargets=output;
  stats.frames++;stats.passes=output.length;stats.edges=plan.edges;
  if(stats.frames%60===1)canvas.dataset.renderGraph=JSON.stringify(stats);
 }
 function release(){
  if(original)scene.customRenderTargets=original;
  original=null;
  queued.length=inputs.length=output.length=0;
  seen.clear();
 }
 return {register,enqueue,bind,release,stats,role:target=>roles.get(target)};
}

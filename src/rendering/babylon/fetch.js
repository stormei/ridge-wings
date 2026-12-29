// Evaluate upwind water continuity at increasing metre intervals. A blocked
// sample cuts off all longer fetch. Blur the longer rays with wider support
// to avoid projecting precise island silhouettes downwind.
export const lakeSteps=[24,56,112,205,350,540,780];
export const seaSteps=[70,160,330,600,1050,1750,2900,5000,8500];
export function fetchWGSL(marine){
 const steps=marine?seaSteps:lakeSteps;
 return `
 fn openFetch(p:vec2f,down:vec2f)->f32{
  var openPath=1.;
  var run=0.;
  ${steps.map((r,i)=>`{
    let upwind=p-down*${r}.;
    ${marine?`
    let uv=(upwind-uniforms.coastBox.xy)/uniforms.coastBox.zw;
    let water=textureSampleLevel(fetchMap,fetchMapSampler,vec2f(uv.x,1.-uv.y),${(.45*i).toFixed(2)}).r;
    let outside=any(uv<vec2f(0.))&&all(uv<=vec2f(1.));
    openPath*=select(smoothstep(.05,.88,water),1.,outside)*select(1.,0.,any(uv>vec2f(1.)));`:`
    let uv=((upwind-uniforms.hydroFrame.xy)*vec2f(uniforms.hydroFrame.z,1.)-uniforms.shoreWindow.xy)*uniforms.shoreWindow.z;
    let wetM=128.*textureSampleLevel(shoreMap,shoreMapSampler,uv,0.).r;
    let edge=.5-max(abs(uv.x-.5),abs(uv.y-.5));
    openPath*=mix(.90,smoothstep(0.,${8+i*6}.,wetM),smoothstep(0.,.08,edge));`}
    run+=openPath;
  }`).join('')}
  return run/${steps.length}.;
 }`;
}

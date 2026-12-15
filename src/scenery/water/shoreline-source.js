// Own the GPU texture handle during a handover. Terrain/coast streaming may
// dispose its original handle at any time; the decoded image is shared.
export function createShorelineSource(duration=350){
 let current=null,pending=null,phase='steady',started=0;
 const install=source=>{
  current?.texture.dispose();
  current=source?{source:source.texture,texture:source.texture.clone(),bounds:source.bounds.clone()}:null;
  if(current)current.texture.needsUpdate=true;
 };
 return {
  update(source,now){
   pending=source;
   if(!current&&phase==='steady'&&source){install(source);}
   if(phase==='steady'&&current&&source?.texture!==current.source){phase='out';started=now;}
   let weight=1;
   if(phase==='out'){
    weight=Math.max(0,1-(now-started)/duration);
    if(weight===0){install(pending);phase='in';started=now;}
   }else if(phase==='in'){
    weight=Math.min(1,(now-started)/duration);
    if(weight===1)phase='steady';
   }
   const smooth=weight*weight*(3-2*weight);
   return {texture:current?.texture,bounds:current?.bounds,weight:current?smooth:0};
  },
  dispose(){current?.texture.dispose();current=null;}
 };
}

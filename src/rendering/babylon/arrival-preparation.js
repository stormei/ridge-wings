import {GroundPart,GroundMap} from '../../scenery/airfield/ground.js';
// Drain one upload or mesh at a time between submissions. Only the live
// arrival owns the queue. The normal traversal always wins a race to a draw.
export function createArrivalPreparation(root,renderer){
 const jobs=[],seen=new WeakSet(),waiting=new WeakSet();
 let closed=false;
 function enqueue(group){
  if(closed)return;
  group.traverse(collect);
 }
 function collect(object){
   if(object.shadowOnly)return;
   object.airfieldParts?.forEach(part=>part.traverse(collect));
   if((!object.isMesh&&!(object instanceof GroundPart))||!object.material||!object.geometry?.attributes.position||seen.has(object))return;
   seen.add(object);
   const maps=[];
   const materials=Array.isArray(object.material)?object.material:[object.material];
   for(const m of materials){
    for(const texture of [...Object.values(m),...Object.values(m.userData??{})]){
     if(!texture?.isTexture&&!(texture instanceof GroundMap))continue;
     maps.push(texture);
     if(seen.has(texture))continue;
     waiting.add(texture);
     seen.add(texture);
     jobs.push({object,texture});
    }
   }
   jobs.push({object,maps});
 }
 function step(){
  if(closed||!jobs.length||!root.parent)return;
  const job=jobs.shift(),{object,texture}=job;
  let node=object;
  while(node&&node!==root)node=node.parent;
  if(!node){
   if(texture)waiting.delete(texture);
   return;
  }
  // ImageLoader publishes asynchronously. Do not compile a mapless variant
  // or bundle several late uploads into the first visible material update.
  if(texture?!texture.image?.width:job.maps?.some(t=>waiting.has(t))){
   job.attempts=(job.attempts??0)+1;
   if(job.attempts<120)jobs.push(job);
   else if(texture)waiting.delete(texture);
   return;
  }
  try{
   if(texture){
    waiting.delete(texture);
    renderer.materials.texture(texture);
    return;
   }
   if(renderer.prepareArrivalMesh(object,owner,job.retry)&&!job.retry){
    jobs.push({object,retry:true});
   }
  }catch(error){
   // Optional preparation must never disable the visible path.
   console.warn('Arrival preparation skipped',error);
  }
 }
 const owner={root,enqueue,step,get pending(){return this.active?jobs.length:0;},get active(){return !closed&&!!root.parent;},
  dispose(){
   closed=true;jobs.length=0;
   if(renderer.arrivalPreparation===owner)renderer.arrivalPreparation=null;
  }};
 return owner;
}

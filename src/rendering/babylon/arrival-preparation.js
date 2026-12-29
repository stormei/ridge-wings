// Drain one upload or mesh at a time between submissions. Only the live
// arrival owns the queue. The normal traversal always wins a race to a draw.
export function createArrivalPreparation(root,renderer){
 const jobs=[],seen=new WeakSet();
 let closed=false;
 function enqueue(group){
  if(closed)return;
  group.traverse(object=>{
   if(!object.isMesh||!object.material||!object.geometry?.attributes.position||seen.has(object))return;
   seen.add(object);
   const materials=Array.isArray(object.material)?object.material:[object.material];
   for(const m of materials){
    for(const texture of [...Object.values(m),...Object.values(m.userData??{})]){
     if(!texture?.isTexture||seen.has(texture))continue;
     seen.add(texture);
     jobs.push({object,texture});
    }
   }
   jobs.push({object});
  });
 }
 function step(){
  if(closed||!jobs.length||!root.parent)return;
  const job=jobs.shift(),{object,texture}=job;
  let node=object;
  while(node&&node!==root)node=node.parent;
  if(!node)return;
  try{
   if(texture){
    if(texture.image?.width)renderer.materials.texture(texture);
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
 const owner={root,enqueue,step,get active(){return !closed&&!!root.parent;},
  dispose(){
   closed=true;jobs.length=0;
   if(renderer.arrivalPreparation===owner)renderer.arrivalPreparation=null;
  }};
 return owner;
}

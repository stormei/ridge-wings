// Each consumer takes its own snapshot, since vegetation can be disabled
// while the airfield and terrain keep updating. Keep only scalar stamps.
// A resident grid reuses its mesh and position attribute during a move.
const alwaysChanged=()=>true;
export function createGroundChangeTracker(rings){
 let previous;
 return function changedArea(){
  if(!rings)return alwaysChanged;
  const next=[],changes=[];
  for(const ring of rings){
   if(!ring.mesh?.visible){next.push(null);continue;}
   const p=ring.mesh.geometry?.attributes.position,b=ring.bounds;
   if(!p||p.id===undefined||p.version===undefined||!b){
    previous=undefined;
    return alwaysChanged;
   }
   next.push({id:p.id,version:p.version,key:ring.key,
    minX:b.minX,minZ:b.minZ,maxX:b.maxX,maxZ:b.maxZ});
  }
  const old=previous;
  previous=next;
  if(!old)return alwaysChanged;
  for(let i=0;i<Math.max(old.length,next.length);i++){
   const a=old[i],b=next[i];
   if(a&&b&&a.id===b.id&&a.version===b.version&&a.key===b.key&&
      a.minX===b.minX&&a.minZ===b.minZ&&a.maxX===b.maxX&&a.maxZ===b.maxZ)continue;
   // Both exposed and entering areas can change. Edge stitching also
   // increments position.version on any finer grids affected by a parent.
   if(a)changes.push(a);
   if(b)changes.push(b);
  }
  return (minX,minZ,maxX,maxZ)=>{
   for(const b of changes)if(minX<=b.maxX&&maxX>=b.minX&&minZ<=b.maxZ&&maxZ>=b.minZ)return true;
   // Outside a published ring, fallback DEM data may arrive independently.
   for(const b of next)if(b&&minX>=b.minX&&maxX<=b.maxX&&minZ>=b.minZ&&maxZ<=b.maxZ)return false;
   return true;
  };
 };
}

// Compare against the actual Float32 vertex values. Adjacent rings often
// report identical graded pavement even when their outer slopes have moved.
export function refreshGroundVertices(geometry,sampleHeight,lift,lit){
 const p=geometry.attributes.position;
 let changed=false;
 for(let i=0;i<p.count;i++){
  const height=Math.fround(sampleHeight(p.getX(i),p.getZ(i))+(Array.isArray(lift)?lift[i]:lift));
  if(p.getY(i)===height)continue;
  p.setY(i,height);
  changed=true;
 }
 if(changed){
  p.needsUpdate=true;
  if(lit)geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
 }
 return changed;
}

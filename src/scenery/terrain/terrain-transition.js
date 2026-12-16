// Fade new photo detail on the already stitched surface. Keep heights and
// depth writes authoritative throughout the transition. A recentered region
// retains the old interior, except for a short band along its former edge.
export function createTerrainTransitions(enabled=true,now=()=>performance.now(),duration=360){
 const active=new Set();
 const stats={started:0,completed:0,active:0};
 function finish(t){
  t.mix=1;t.parent=null;
  active.delete(t);
  stats.completed++;stats.active=active.size;
 }
 function start(lod,mesh,bounds,rings,launch){
  if(!enabled||lod.zoom<=12)return;
  const map=mesh.material.map;
  const t=mesh.material.userData.terrainBlend??={mix:1,parent:null};
  map.userData.terrainBlend=t;
  if(active.has(t))finish(t);
  const parent=rings.find(r=>r.zoom<lod.zoom&&r.mesh?.visible&&r.bounds);
  if(launch||!parent)return;
  // A stationary repair changes just the substituted tiles. Publish these
  // with the atlas instead of dimming the whole ring back to its parent.
  const prior=lod.bounds;
  if(!lod.preview&&lod.fallbackTiles&&prior&&prior.minX===bounds.minX&&prior.maxX===bounds.maxX&&
     prior.minZ===bounds.minZ&&prior.maxZ===bounds.maxZ)return;
  // A child replacing the temporary z16 crop initially shows that same
  // parent even if another intermediate level has just arrived.
  t.parent=lod.preview?rings.find(r=>r.zoom===16&&r.mesh?.visible&&r.bounds)??parent:parent;
  t.prior=lod.preview?null:prior;
  t.edge=Math.max(1,(bounds.maxX-bounds.minX)*lod.fade);
  t.at=now();t.mix=0;
  active.add(t);stats.started++;stats.active=active.size;
 }
 function update(time){
  if(!active.size)return;
  for(const t of active){
   const f=Math.max(0,(time-t.at)/duration);
   if(f>=1||!t.parent.mesh?.visible){finish(t);continue;}
   t.mix=f*f*(3-2*f);
  }
 }
 return {start,update,stats};
}

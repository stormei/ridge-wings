// A coarser ring can still be centred on the previous camera position.
// Prefer full coverage. Break ties by native resolution, except when the
// arriving image replaces a preview generated from z16.
function selectParent(rings,zoom,b,preview){
 let parent=null,best=0;
 for(const ring of rings){
  const a=ring.bounds;
  if(!a||ring.zoom>=zoom||!ring.mesh?.visible)continue;
  const x=Math.min(a.maxX,b.maxX)-Math.max(a.minX,b.minX);
  const z=Math.min(a.maxZ,b.maxZ)-Math.max(a.minZ,b.minZ);
  if(x<=0||z<=0)continue;
  const area=x*z;
  if(area>best||(area===best&&(preview?ring.zoom===16:ring.zoom>parent.zoom))){
   best=area;parent=ring;
  }
 }
 return parent;
}

// Fade new photo detail on the already stitched surface. Keep heights and
// depth writes authoritative throughout the transition. A recentered region
// retains the old interior, except for a short band along its former edge.
export function createTerrainTransitions(enabled=true,now=()=>performance.now(),duration=360){
 const active=new Map();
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
  const parent=selectParent(rings,lod.zoom,bounds,lod.preview);
  if(launch||!parent)return;
  // A stationary repair changes just the substituted tiles. Publish these
  // with the atlas instead of dimming the whole ring back to its parent.
  const prior=lod.bounds;
  if(!lod.preview&&lod.fallbackTiles&&prior&&prior.minX===bounds.minX&&prior.maxX===bounds.maxX&&
     prior.minZ===bounds.minZ&&prior.maxZ===bounds.maxZ)return;
  // A child replacing the temporary z16 crop initially shows that same
  // parent even if another intermediate level has just arrived.
  t.parent=parent;
  t.prior=lod.preview?null:prior;
  t.edge=Math.max(1,(bounds.maxX-bounds.minX)*lod.fade);
  t.at=now();t.mix=0;
  active.set(t,{rings,zoom:lod.zoom,bounds,preview:lod.preview,prior:parent.bounds});stats.started++;stats.active=active.size;
 }
 function update(time){
  if(!active.size)return;
  for(const [t,source] of active){
   const f=Math.max(0,(time-t.at)/duration);
   if(f>=1||!t.parent.mesh?.visible){finish(t);continue;}
   // Publication replaces a ring's bounds object. Recheck only on that
   // change, keeping the transition clock and no long-lived ring references.
   if(source.prior!==t.parent.bounds){
    const {rings,zoom,bounds,preview}=source;
    t.parent=selectParent(rings,zoom,bounds,preview);
    if(!t.parent){finish(t);continue;}
    source.prior=t.parent.bounds;
   }
   t.mix=f*f*(3-2*f);
  }
 }
 return {start,update,stats};
}

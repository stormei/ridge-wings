// A parent re-stitch often touches only the outer bands of its children.
// Compare against the last GPU upload, even if the camera skipped revisions.
// Merge nearby writes; thousands of tiny queue writes cost more than a scan.
export function changedVertexSpans(before,after,block=384){
 const spans=[];
 if(before===after||before.length!==after.length)return null;
 let end=0,changed=0;
 for(let first=0;first<after.length;first=end){
  end=Math.min(first+block,after.length);
  let i=first;
  while(i<end&&before[i]===after[i])i++;
  if(i===end)continue;
  changed+=end-first;
  const prev=spans[spans.length-1];
  if(prev?.end===first)prev.end=end;
  else spans.push({first,end});
  if(changed>after.length*.7||spans.length>128)return null;
 }
 return spans;
}

// Both views use conservative whole-grid bounds in syncRanges. Babylon's
// ordinary refresh rescans every position and both packed index ranges,
// even when the morph worker already computed the exact box. Keep the
// geometry extent current for a probe mesh attached later as well.
export function reuseTerrainBounds(geometry,source){
 const box=source.boundingBox,extent=geometry._extend;
 if(!box||source.userData.terrainBoundsVersion!==source.attributes.position.version||
    !extent||geometry.boundingBias||geometry.useBoundingInfoFromGeometry)return false;
 const {min,max}=box;
 if(![min.x,min.y,min.z,max.x,max.y,max.z].every(Number.isFinite)||(min.x>max.x||min.y>max.y||min.z>max.z))return false;
 extent.minimum.set(min.x,min.y,min.z);
 extent.maximum.set(max.x,max.y,max.z);
 for(const mesh of geometry.meshes){
  const bounds=mesh.getBoundingInfo();
  bounds.reConstruct(extent.minimum,extent.maximum);
  for(const sub of mesh.subMeshes)if(!sub.IsGlobal)sub.setBoundingInfo(bounds);
 }
 return true;
}

export function updateTerrainVertices(geometry,kind,data,stats,refreshBounds=true){
 const engine=geometry.getEngine(),vertex=geometry.getVertexBuffer(kind);
 const before=vertex?.getData();
 if(!engine.isWebGPU||!(before instanceof Float32Array)||vertex.getIsInstanced()||
    !vertex.isUpdatable()||!(data instanceof Float32Array))return false;
 // Use the ordinary Babylon path for a whole moving grid and if the build
 // cannot refresh shared bounds after an offset write.
 if(kind==='position'&&typeof geometry._updateBoundingInfo!=='function')return false;
 const spans=changedVertexSpans(before,data);
 if(!spans){stats.fullWrites++;return false;}
 let sent=0;
 for(const {first,end} of spans){
  const part=data.subarray(first,end);
  // Mirror partial writes in Babylon's CPU buffer for device restoration and
  // bounds. The high-level updateDirectly discards that CPU copy.
  before.set(part,first);
  engine.updateDynamicVertexBuffer(vertex.getBuffer(),part,first*4);
  sent+=part.byteLength;
 }
 if(sent&&kind==='position')geometry._updateBoundingInfo(refreshBounds,before);
 stats.bytesSkipped+=data.byteLength-sent;
 if(sent)stats.partialWrites++;
 else stats.unchanged++;
 return true;
}

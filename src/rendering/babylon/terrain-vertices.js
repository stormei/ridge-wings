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

export function updateTerrainVertices(geometry,kind,data,stats){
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
 if(sent&&kind==='position')geometry._updateBoundingInfo(true,before);
 stats.bytesSkipped+=data.byteLength-sent;
 if(sent)stats.partialWrites++;
 else stats.unchanged++;
 return true;
}

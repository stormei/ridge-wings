// Babylon keeps the bound array for partial writes and context recovery.
// Keep it separate from mutable producer arrays. Allocate for the high-water
// mark of live rows and reuse it across camera changes and source swaps.
export function syncInstanceStream(mesh,state,kind,source,version,count){
 const stride=kind==='matrix'?16:4;
 let slot=state[kind];
 if(!slot||count>slot.capacity){
  const capacity=Math.min(source.length/stride,2**Math.ceil(Math.log2(Math.max(count,16))));
  const data=new Float32Array(capacity*stride);
  data.set(source.subarray(0,count*stride));
  mesh.thinInstanceSetBuffer(kind,data,stride,false);
  state[kind]={capacity,data,source,version,count,words:new Uint32Array(data.buffer)};
  return true;
 }
 if(slot.version===version&&slot.source===source&&count<=slot.count){
  slot.count=count;
  return false;
 }
 // Compare exact words, including signed zero. Merge nearby edits and limit
 // driver calls on scattered traffic. A shrinking draw keeps its allocation.
 const src=new Uint32Array(source.buffer,source.byteOffset,count*stride);
 const dst=slot.words;
 let first=-1,end=0,writes=0;
 function flush(){
  dst.set(src.subarray(first*stride,end*stride),first*stride);
  mesh.thinInstancePartialBufferUpdate(kind,end-first,first);
  writes++;
 }
 for(let i=0;i<count;i++){
  let k=i*stride;
  const next=k+stride;
  while(k<next&&src[k]===dst[k])k++;
  if(k===next)continue;
  if(first<0)first=i;
  else if(i-end>8&&writes<3){flush();first=i;}
  end=i+1;
 }
 if(first>=0)flush();
 slot.version=version;slot.source=source;slot.count=count;
 return writes>0;
}

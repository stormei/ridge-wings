// Babylon already suppresses unchanged owner slots. Large per-draw blocks
// can still rewrite an entire material when only the view matrix changed.
// Compare raw bits (including integer uniforms and signed zero) and keep one
// contiguous, four-byte-aligned upload. Never reuse across GPU allocations.
export function uniformRange(cache,buffer,values,offset,count){
 const key=buffer.underlyingResource;
 if(!key||offset||count!==undefined||!(values instanceof Float32Array)||values.length<256){
  if(key)cache.delete(key);
  return null;
 }
 const words=new Uint32Array(values.buffer,values.byteOffset,values.length);
 const previous=cache.get(key);
 if(!previous||previous.length!==words.length){
  cache.set(key,words.slice());
  return null;
 }
 let first=0,last=words.length;
 while(first<last&&words[first]===previous[first])first++;
 if(first===last)return false;
 while(words[last-1]===previous[last-1])last--;
 previous.set(words.subarray(first,last),first);
 return {values:values.subarray(first,last),offset:first*4};
}

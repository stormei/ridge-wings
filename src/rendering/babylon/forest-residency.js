// Forest pages alternate between the visible, next and turn banks. A camera
// change can bring an old bank back all at once. Retain a bounded set after
// the ordinary 180-frame grace period, never a detached forest.
export function forestPageBytes(object){
 const g=object.geometry,buffer=g?.attributes.baseHeight?.data;
 if(!object.name?.startsWith('Forest LOD ')||!g?.isInstancedBufferGeometry||
    !g.index||buffer?.stride!==16)return 0;
 let bytes=buffer.array.byteLength+g.index.count*4;
 for(const [name,attribute] of Object.entries(g.attributes)){
  if(attribute.data!==buffer)bytes+=attribute.count*(name==='color'?4:attribute.itemSize)*4;
 }
 if(!g.attributes.normal)bytes+=g.attributes.position.count*12;
 return bytes;
}

export function forestRetention(limit=32*1024*1024,pages=160){
 let remaining=0,slots=0;
 return {
  begin(){remaining=limit;slots=pages;},
  retain(object,entry,root,age){
   if(!entry.pageBytes||!slots||age>3600||entry.pageBytes>remaining||
      entry.pageGeometry!==object.geometry||entry.mesh.isDisposed())return false;
   let node=object.parent;
   while(node&&node!==root)node=node.parent;
   if(!node)return false;
   remaining-=entry.pageBytes;
   slots--;
   return true;
  }
 };
}

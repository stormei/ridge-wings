export function gridIndices(segments){
 const stride=segments+1,Index=stride*stride>65535?Uint32Array:Uint16Array;
 const index=new Index(segments*segments*6);
 let k=0;
 for(let y=0;y<segments;y++)for(let x=0;x<segments;x++){
  const a=y*stride+x,b=a+1,c=a+stride;
  index[k++]=a;index[k++]=c;index[k++]=b;
  index[k++]=b;index[k++]=c;index[k++]=c+1;
 }
 return index;
}

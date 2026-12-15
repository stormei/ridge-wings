// A building body must not retain a horizontal cap underneath a separate roof.
// At kilometre-scale viewing distances even a 20 cm gap can share depth values.
export function removeUpwardCaps(geometry){
 const source=geometry.index?geometry.toNonIndexed():geometry;
 const normal=source.attributes.normal,keep=[];
 for(let i=0;i<normal.count;i+=3)if(normal.getY(i)<.99)keep.push(i,i+1,i+2);
 for(const [name,attribute] of Object.entries(source.attributes)){
  const array=new attribute.array.constructor(keep.length*attribute.itemSize);
  keep.forEach((index,i)=>{for(let k=0;k<attribute.itemSize;k++)array[i*attribute.itemSize+k]=attribute.array[index*attribute.itemSize+k];});
  source.setAttribute(name,new attribute.constructor(array,attribute.itemSize,attribute.normalized));
 }
 if(source!==geometry)geometry.dispose();return source;
}

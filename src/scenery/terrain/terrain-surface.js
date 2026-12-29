import {gridSurface} from './terrain-grid-surface.js';

// CPU streams survive changes in the visible index range. The render thread
// owns the Babylon geometry, workers only receive transferable typed arrays.
let streamId=0;
export class TerrainStreamAttribute {
 id=++streamId;
 version=0;
 constructor(array,itemSize){
  this.array=array;
  this.itemSize=itemSize;
  this.count=array.length/itemSize;
 }
 set needsUpdate(dirty){if(dirty)this.version++;}
 getX(i){return this.array[i*this.itemSize];}
 getY(i){return this.array[i*this.itemSize+1];}
 getZ(i){return this.array[i*this.itemSize+2];}
 getW(i){return this.array[i*this.itemSize+3];}
 setY(i,y){this.array[i*this.itemSize+1]=y;}
}
class TerrainIndices extends TerrainStreamAttribute {
 updateRanges=[];
 addUpdateRange(start,count){this.updateRanges.push({start,count});}
 clearUpdateRanges(){this.updateRanges.length=0;}
}
const floats=a=>a instanceof Float32Array?a:new Float32Array(a);
export function terrainSurface(positions,colors,biomes,uvs,indices){
 const index=Array.isArray(indices)?(positions.length/3>65535?new Uint32Array(indices):new Uint16Array(indices)):indices;
 return {
  attributes:{
   position:new TerrainStreamAttribute(floats(positions),3),
   color:new TerrainStreamAttribute(floats(colors),4),
   biome:new TerrainStreamAttribute(floats(biomes),1),
   uv:new TerrainStreamAttribute(floats(uvs),2)
  },
  index:new TerrainIndices(index,1),userData:{},drawRange:{start:0,count:Infinity},
  setDrawRange(start,count){this.drawRange.start=start;this.drawRange.count=count;},
  computeVertexNormals(){
   const result=gridSurface(this.attributes.position.array,index.subarray(0,this.index.count));
   publishSurface(this,result);
  }
 };
}
const point=([x,y,z])=>({x,y,z});
export function publishSurface(g,surface){
 g.attributes.position.array=surface.positions;
 g.attributes.position.needsUpdate=true;
 publishNormalsAndBounds(g,surface);
}
export function publishNormalsAndBounds(g,{normals,box,sphere}){
 const a=g.attributes;
 if(a.normal){a.normal.array=normals;a.normal.needsUpdate=true;}
 else a.normal=new TerrainStreamAttribute(normals,3);
 g.boundingBox={min:point(box.min),max:point(box.max)};
 g.boundingSphere={center:point(sphere.center),radius:sphere.radius};
 g.userData.terrainBoundsVersion=a.position.version;
}

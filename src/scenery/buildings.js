import earcut from 'earcut';
import {extractMinAndMax} from '@babylonjs/core/Maths/math.functions.js';
import {GroundPart,groundGeometry,linear,floats} from './airfield/ground.js';

// Named OSM paints in the regional packs and the inferred roof palettes.
const paints={white:0xffffff,grey:0x808080,gray:0x808080,black:0,red:0xff0000,brown:0xa52a2a,
 beige:0xf5f5dc,teal:0x008080,blue:255,green:0x008000,yellow:0xffff00,orange:0xffa500,
 silver:0xc0c0c0,maroon:0x800000,darkgray:0xa9a9a9,lightgray:0xd3d3d3,darkgrey:0xa9a9a9,lightgrey:0xd3d3d3,
 lightgreen:0x90ee90,lightblue:0xadd8e6,lightyellow:0xffffe0,tan:0xd2b48c,aqua:0x00ffff};
export const validPaint=c=>typeof c==='string'&&(/^#[0-9a-f]{6}$/i.test(c)||Object.hasOwn(paints,c.toLowerCase()));
export function paint(c){
 return linear(typeof c==='number'?c:c.startsWith('#')?parseInt(c.slice(1),16):paints[c.toLowerCase()]);
}

export function area(points){
 let sum=0;
 for(let i=0,j=points.length-1;i<points.length;j=i++)sum+=points[j].x*points[i].y-points[i].x*points[j].y;
 return sum*.5;
}
export function* triangles(points){
 if(points.length>2&&points[0].equals(points.at(-1)))points.pop();
 const ids=earcut(points.flatMap(p=>[p.x,p.y]));
 for(let i=0;i<ids.length;i+=3)yield ids.slice(i,i+3);
}

// Accumulate triangle streams directly. No mesh, indices or normal pass per house.
export class BuildingBatch {
 xyz=[];rgb=[];uv=[];detail=[];facade=[];
 get count(){return this.xyz.length/3;}
 appendModel(positions,colours){
  for(const n of positions)this.xyz.push(n);
  for(const n of colours)this.rgb.push(n);
  for(let i=0;i<positions.length;i+=3){
   this.uv.push(0,0);this.detail.push(0,0,0);this.facade.push(0,0,0,0);
  }
  return this;
 }
 finish(details=true){
  const g=groundGeometry(this.xyz,{colors:this.rgb,uv:this.uv});
  if(details){
   g.attributes.roofDetail=floats(this.detail,3);
   g.attributes.facadeDetail=floats(this.facade,4);
  }
  return g;
 }
}

export function attachBuilding(owner,name,geometry,material){
 const part=new GroundPart(geometry,material);
 part.name=name;part.receiveShadow=part.castShadow=true;
 return registerBuilding(owner,part);
}
export function registerBuilding(owner,part){
 (owner.buildingParts??=[]).push(part);
 part.ownerList='buildingParts';
 part.parent=owner;
 return part;
}
export function retireBuilding(part){
 part.removeFromParent();
 part.onRelease?.();
 part.geometry.dispose();
}

// Elevation corrections translate whole footprints. Normals, indices and
// finish coordinates stay fixed, including across a terrain LOD transition.
export function alignBuildings(g,ranges,sample,tolerance){
 const p=g.attributes.position;
 let changed=false;
 for(const range of ranges){
  const h=sample(range.x,range.z,range);
  if(!Number.isFinite(h)||Math.abs(h-range.h)<tolerance||h===range.h)continue;
  for(let i=range.start;i<range.end;i++)p.setY(i,p.getY(i)+h-range.h);
  range.h=h;changed=true;
 }
 if(changed){
  p.needsUpdate=true;
  const {minimum:min,maximum:max}=extractMinAndMax(p.array,0,p.count);
  g.boundingBox={min,max};
  const center=min.add(max).scaleInPlace(.5);
  g.boundingSphere={center,radius:max.subtract(center).length()};
  g.userData.terrainBoundsVersion=p.version;
 }
 return changed;
}

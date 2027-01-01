// Offline comparison only. Run after the fit is frozen, using the same
// Norwegian masters as bake-botanical.mjs. Excludes bark, wind and alpha.
// Usage: node scripts/primary-silhouette.mjs tmp/p1/te48 public
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {inflateSync} from 'node:zlib';
import {decodeBotanical} from '../src/scenery/vegetation/botanical-models.js';
import {transformPoint} from './botanical-mesh.mjs';

const [baseline,candidate,source='tmp/no40/masters.json']=process.argv.slice(2);
assert.ok(baseline&&candidate,'Expected baseline and candidate build roots');
const masters=JSON.parse(readFileSync(source));
const bytes=(root,name)=>readFileSync(join(root,'vegetation',name+'.bin'));
const models=[baseline,candidate].map(root=>decodeBotanical(inflateSync(bytes(root,'botanical-models'))));
let unchanged=0;
for(let kind=0;kind<5;kind++)for(let level=0;level<2;level++)for(let form=0;form<4;form++){
 if(level===1&&kind<2)continue;
 const [a,b]=models.map(get=>get(kind,level,form));
 const equal=(x,y)=>Buffer.from(x.array.buffer,x.array.byteOffset,x.array.byteLength)
  .equals(Buffer.from(y.array.buffer,y.array.byteOffset,y.array.byteLength));
 assert.ok(equal(a.index,b.index),a.name+' indices changed');
 for(const name of Object.keys(a.attributes)){
  assert.ok(equal(a.attributes[name],b.attributes[name]),a.name+' '+name+' changed');
 }
 unchanged++;
}
const atlases=['botanical-crowns','botanical-cinematic-crowns','botanical-cinematic-depth'];
for(const atlas of atlases)assert.ok(bytes(baseline,atlas).equals(bytes(candidate,atlas)),atlas+' changed');

// Independent orthographic views. The near-horizontal views include an
// upward look at crowns. Match the viewer's width to height ratios and
// retain equal pixel scales on the horizontal and vertical axes.
const size=64,height=52,azimuths=25,elevations=[-9,4,23];
function project(kind,j,k){
 const azimuth=2*Math.PI*(j+.273+.317*k)/azimuths,elevation=elevations[k]*Math.PI/180;
 const c=Math.cos(azimuth),s=Math.sin(azimuth),a=Math.cos(elevation),b=Math.sin(elevation);
 const width=height*(kind===0?.40:.48);
 return (x,y,z)=>[size/2+width*(c*x+s*z),size/2+height*a*(y-.5)-width*b*(c*z-s*x)];
}
function raster(mesh,projection){
 const {position,part}=mesh.attributes,index=mesh.index.array;
 const p=Array.from({length:position.count},(_,i)=>projection(position.getX(i),position.getY(i),position.getZ(i)));
 const mask=new Uint8Array(size*size);
 for(let i=0;i<index.length;i+=3){
  if(!part.getX(index[i]))continue;
  const [x,y]=p[index[i]],[u,v]=p[index[i+1]],[w,h]=p[index[i+2]];
  const det=(u-x)*(h-y)-(v-y)*(w-x);
  if(Math.abs(det)<1e-10)continue;
  const left=Math.ceil(Math.min(x,u,w)-.5),right=Math.floor(Math.max(x,u,w)-.5);
  const bottom=Math.ceil(Math.min(y,v,h)-.5),top=Math.floor(Math.max(y,v,h)-.5);
  assert.ok(left>=0&&bottom>=0&&right<size&&top<size,'Mesh outside projection');
  for(let r=bottom;r<=top;r++)for(let col=left;col<=right;col++){
   const dx=col+.5-x,dy=r+.5-y;
   const a=(dx*(h-y)-dy*(w-x))/det,b=((u-x)*dy-(v-y)*dx)/det;
   if(a>=0&&b>=0&&a+b<=1)mask[r*size+col]=1;
  }
 }
 return mask;
}
function compare(kind,form){
 const family=masters[kind],scan=form?family.variants[form-1]:family;
 const points=scan.points.map(p=>transformPoint(p,kind,form));
 const stats=models.map(get=>({mesh:get(kind,1,form),diff:0,union:0}));
 for(let k=0;k<elevations.length;k++)for(let j=0;j<azimuths;j++){
  const projection=project(kind,j,k),target=new Uint8Array(size*size);
  for(const [x,y,z] of points){
   const [u,v]=projection(x,y,z);
   assert.ok(u>=0&&u<size&&v>=0&&v<size,'Sample outside projection');
   target[Math.floor(u)+size*Math.floor(v)]=1;
  }
  for(const row of stats){
   const mask=raster(row.mesh,projection);
   for(let i=0;i<mask.length;i++){
    row.diff+=mask[i]^target[i];
    row.union+=mask[i]|target[i];
   }
  }
 }
 return stats.map(({diff,union})=>100*diff/union);
}
console.log({baseline,candidate,unchanged,unchangedAtlases:atlases.length,viewsPerForm:azimuths*elevations.length});
for(const [kind,species] of ['spruce','pine'].entries()){
 const rows=Array.from({length:4},(_,i)=>compare(kind,i));
 const means=models.map((_,i)=>rows.reduce((sum,pair)=>sum+pair[i],0)/rows.length);
 for(const [i,[before,after]] of [...rows,means].entries()){
  console.log(species,i===4?'mean':'form '+(i+1),before.toFixed(3)+'%',after.toFixed(3)+'%',(after-before).toFixed(3)+' pp');
 }
}

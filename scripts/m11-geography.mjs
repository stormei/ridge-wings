// Run at repository root. This samples habitat decisions on a grid, not the GPU instance list.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const local=name=>import(pathToFileURL(resolve(name)));
const {decodeRgbPng}=await local('scripts/decode-rgb-png.mjs');
const {loadWorldCover}=await local('src/scenery/vegetation/worldcover.js');
const {decodeSR16,loadSR16}=await local('src/scenery/vegetation/sr16.js');
const {createHabitat,isMappedVegetationExclusion,STRIDE}=await local('src/scenery/vegetation/habitat.js');
const {BJORLI_RUNWAY:rw}=await local('src/scenery/bjorli/bjorli-airfield-layout.js');
const location={icao:'ENLB',lat:62.235,lon:8.245278,elevationM:583,treelineM:1080};
const options={fetchTile:async path=>new Response(readFileSync('public'+path))};
const [worldCover,sr16]=await Promise.all([loadWorldCover(location,options),loadSR16(location,options)]);
assert.equal(sr16.tiles.length,1);
assert.equal(worldCover.tiles.length,1);
const {out,width,height,channels}=decodeRgbPng(readFileSync('public/terrain/bjorli-dtm10.png'));
assert.equal(width,1601);
assert.equal(height,width);
function h(x,z){
 const u=(8000+x)/10,v=(8000+z)/10,i=Math.floor(u),j=Math.floor(v);
 const row=y=>((1-u+i)*out.readUInt16BE(channels*(i+y*width))+(u-i)*out.readUInt16BE(channels*(i+1+y*width)));
 return ((1-v+j)*row(j)+(v-j)*row(j+1)-1000)/10;
}
const inputs={location,worldCover,sr16,sampleHeight:(x,z)=>h(x,z)-583,settings:{species:'auto'}};
const points=[[0,0],[-1500,-100],[-1500,100],[-900,5200],[-3300,1300]];
console.table(points.map(([x,z])=>({x,z,msl:h(x,z),cover:worldCover(x,z),...decodeSR16(sr16(x,z)),
 slope:Math.round(Math.atan(Math.hypot(h(x+50,z)-h(x-50,z),h(x,z+50)-h(x,z-50))/100)*180/Math.PI)})));
const s=Math.sin(rw.headingDeg*Math.PI/180),c=Math.cos(rw.headingDeg*Math.PI/180);
const counts={samples:0,forest:0,inventory:0,mapped:0,above:0,water:0,runway:0,candidates:0,changedHeight:0,mountainBirch:0};
const control=createHabitat({...inputs,forestRealism:false}),candidate=createHabitat({...inputs,forestRealism:true});
const a=new Float32Array(STRIDE),b=new Float32Array(STRIDE);
for(let z=-7980;z<8000;z+=40)for(let x=-7980;x<8000;x+=40){
 const seed=++counts.samples,cover=worldCover(x,z),stock=decodeSR16(sr16(x,z));
 const dx=x-rw.centerX,dz=z-rw.centerZ;
 const runway=Math.abs(dx*s-dz*c)<=rw.lengthM/2+80&&Math.abs(dx*c+dz*s)<=rw.widthM/2+35;
 const above=h(x,z)>=1080,mapped=isMappedVegetationExclusion(x,z,cover);
 assert.ok(cover);
 if(cover===10)counts.forest++;
 if(stock.group)counts.inventory++;
 if(above)counts.above++;
 if(mapped)counts.mapped++;
 if(runway)counts.runway++;
 if(cover===80)counts.water++;
 const before=control.plant(a,0,x,z,seed,.5),after=candidate.plant(b,0,x,z,seed,.5);
 assert.equal(before,after);
 if(after!==0)continue;
 assert.ok(!(runway||above||mapped||cover>=40||stock.harvest));
 for(const i of [0,1,2])assert.equal(a[i],b[i]);
 if(a[6]!==b[6]){assert.ok((a[6]===2||a[6]===4)&&b[6]===3);counts.mountainBirch++;}
 assert.ok(b[3]>0&&Number.isFinite(b[3]));
 counts.candidates++;
 if(a[3]!==b[3])counts.changedHeight++;
}
console.log(counts);
assert.ok(counts.runway&&counts.forest&&counts.water&&counts.above&&counts.changedHeight);

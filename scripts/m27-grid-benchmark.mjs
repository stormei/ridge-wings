// Matched kernel work with identical vertex inputs and no browser or IO timing.
import assert from 'node:assert/strict';
import {gridIndices} from '../src/scenery/terrain/terrain-grid-indices.js';
import {gridAxes} from '../src/scenery/terrain/terrain-grid-surface.js';
import {prepareTerrainSurface} from '../src/scenery/terrain/terrain-morph-kernel.js';

function surface(segments,span){
 const count=(segments+1)**2,positions=new Float32Array(count*3),baseHeights=new Float32Array(count);
 for(let i=0;i<count;i++){
  const x=span*(i%(segments+1)/segments-.5),z=span*(Math.floor(i/(segments+1))/segments-.5);
  positions[i*3]=x+66400;positions[i*3+2]=z+61200;
  baseHeights[i]=Math.sin(x*.005)*140+Math.cos(z*.003)*300+340;
 }
 const bounds={minX:66400-span/2,minZ:61200-span/2,maxX:66400+span/2,maxZ:61200+span/2};
 return {positions,segments,bounds,baseHeights};
}
const parent=surface(448,44000);
parent.baseHeights.forEach((h,i)=>parent.positions[3*i+1]=h);
const rings=[320,128,160,144,320,384,448].map((n,i)=>({...surface(n,600*2**i),coarse:parent}));
function run(ring,compact){
 const {positions,segments,index,...rest}=ring;
 return prepareTerrainSurface(compact?{...rest,segments,axes:gridAxes(positions,segments)}:
  {...rest,segments,positions:positions.slice(),index});
}
for(const ring of rings){
 ring.index=gridIndices(ring.segments);
 assert.deepEqual(run(ring,true),run(ring,false));
}
const times=[[],[]];
for(let i=0;i<14;i++)for(const compact of i%2?[1,0]:[0,1]){
 const start=performance.now();
 for(const ring of rings)run(ring,compact);
 if(i>=2)times[compact].push(performance.now()-start);
}
for(const series of times)series.sort((a,b)=>a-b);
console.log({medianMs:times.map(s=>(s[5]+s[6])/2),positionBytes:rings.reduce((sum,r)=>sum+r.positions.byteLength,0),
 axisBytes:rings.reduce((sum,r)=>sum+8*(r.segments+1),0),times});

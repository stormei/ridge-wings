import {test} from 'node:test';
import assert from 'node:assert/strict';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {skyline,horizonGrid,packSkyline,halfWidth,outerRow,rows} from '../src/scenery/terrain/m9-skyline.js';
import {createLandscapeHorizon} from '../src/scenery/terrain/m9-horizon.js';

function ring(name,s,sample=()=>0,dx=2,dz=3){
 const n=s+1;
 return {name,segments:s,bounds:{minX:0,minZ:0,maxX:dx*s,maxZ:dz*s},
  baseHeights:Float32Array.from({length:n*n},(_,i)=>sample(i%n,Math.floor(i/n)))};
}

test('linear skyline sweeps match brute force in all octants on a non-square DEM',()=>{
 const s=47,n=s+1,field=ring('far',s,(x,z)=>20*Math.sin(x*3+z*.7)+5*Math.cos(z*5.6)-240);
 const actual=skyline(field);
 for(let j=0;j<n;j++)for(let i=0;i<n;i++)for(let k=0;k<8;k++){
  const x=Math.round(Math.cos(k*Math.PI/4)),z=Math.round(Math.sin(k*Math.PI/4));
  let angle=0;
  for(let a=i+x,b=j+z;a>=0&&b>=0&&a<n&&b<n;a+=x,b+=z){
   const rise=field.baseHeights[b*n+a]-field.baseHeights[j*n+i];
   angle=Math.max(angle,Math.atan2(rise,Math.hypot(2*(a-i),3*(b-j))));
  }
  assert.equal(actual[8*(j*n+i)+k],Math.round(Math.sin(angle)*255));
 }
});

test('flat receivers keep sky, low sun is blocked by a distant narrow crest and voids terminate rays',()=>{
 const field=ring('far',80,x=>x===50?40:0);
 const mid=8*(40*81+30);
 const horizon=skyline(field);
 assert.equal(horizon[mid],180);
 assert.equal(horizon[mid+4],0);
 assert.ok(horizon[mid]/255>Math.sin(Math.PI/6));
 assert.ok(horizon[mid]/255<Math.sin(Math.PI/3));
 field.baseHeights[40*81+40]=NaN;
 assert.equal(skyline(field)[mid],0);
 assert.equal(skyline(ring('outer',10)).some(Boolean),false);
});

test('atlas keeps far terrain visibility through local seam and rejects invalid inputs',()=>{
 const far=ring('far',40),local=ring('outer',40,()=>0,1,1.5);
 assert.equal(horizonGrid({...far,baseHeights:null},false),null);
 assert.equal(horizonGrid({...far,bounds:{...far.bounds,maxX:0}},true),null);
 assert.equal(horizonGrid(ring('outer',336),true),null);
 for(const field of [far,local]){
  field.values=Uint8Array.from({length:41*41*8},(_,i)=>i%8+(field===far?60:120));
 }
 const raw=packSkyline(far,local);
 assert.equal(raw.length,halfWidth*2*rows*4);
 for(let k=0;k<8;k++){
  const offset=4*((outerRow+20)*halfWidth*2+(k>=4?halfWidth:0))+(k&3);
  assert.equal(raw[offset],60+k);
  assert.equal(raw[offset+80],120+k);
  assert.equal(raw[offset+160],60+k);
 }
});

test('one active job, newest pending grid, neutral startup and teardown',t=>{
 const engine=new NullEngine(),scene=new Scene(engine);
 t.after(()=>engine.dispose());
 const queue=[],worker={postMessage(m){queue.push(m);},terminate(){this.stopped=true;}};
 const field=createLandscapeHorizon(scene,()=>worker);
 const bound={},buffer={updateFloat4(name,...values){bound[name]=values;},setTexture(){}};
 const first=ring('far',40),second=ring('far',44),third=ring('far',60);
 field.update([first]);field.update([second]);field.update([third]);
 assert.equal(queue.length,1);
 field.bind(buffer);
 assert.deepEqual(bound.horizonSize9,[0,0,0,0]);
 const data=packSkyline(null,null);
 worker.onmessage({data});
 assert.equal(queue.length,2);
 assert.equal(queue[1][0][1].segments,60);
 field.bind(buffer);
 assert.deepEqual(bound.horizonSize9,[40,0,0,0]);
 worker.onmessage({data});
 field.update([third]);
 assert.equal(queue.length,2);
 field.bind(buffer);
 assert.deepEqual(bound.horizonSize9,[60,0,0,0]);
 field.dispose();field.dispose();
 worker.onmessage({data});
 assert.ok(worker.stopped);
});

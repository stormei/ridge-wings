import test from 'node:test';
import assert from 'node:assert/strict';
import {shapeBanks} from '../scripts/te2-banks.mjs';
import {buildSurvey} from '../scripts/te2-survey.mjs';
import {buildMasks} from '../scripts/te2-masks.mjs';
import {channelAt,carveRiver} from '../src/scenery/bjorli/m16-channel.js';
import {bjorliApronTerrainHeight} from '../src/scenery/bjorli/bjorli-apron-height.js';
import {BJORLI_RUNWAY} from '../src/scenery/bjorli/bjorli-airfield-layout.js';
import {createBjorliTerrain} from '../src/simulation/bjorli-terrain.js';

const inputs={...buildSurvey(),masks:buildMasks()};
const grid=new Float32Array(1e6);
const east=i=>i%1000-499.5,south=i=>Math.floor(i/1000)-499.5;
const index=(x,z)=>Math.floor(z+500)*1000+Math.floor(x+500);
const cm=d=>Math.round(d*100)/100;
const airport={icao:'ENLB',lat:62.235,lon:8.245278,headingDeg:120,elevationM:583,runwayM:850};
const height=(x,z)=>inputs.height[index(x,z)]/10;
const contact=createBjorliTerrain(airport,new Map(),{dtm10:height,dtm1:()=>null});
const q=airport.headingDeg*Math.PI/180,c=Math.cos(q),s=Math.sin(q);
function before(x,z){
 const across=Math.abs(x*c+z*s),along=Math.abs(x*s-z*c);
 const blend=Math.max(0,Math.min(1,(90-across)/35))*Math.max(0,Math.min(1,(515-along)/55));
 const ground=bjorliApronTerrainHeight(x,z,(height(x,z)-583)*(1-blend)+.04);
 return 583+carveRiver(x,z,ground,583);
}
shapeBanks(inputs,grid);

test('Rauma offset follows mapped water, keeps the bed submerged and protects access',()=>{
 let wet=0,repaired=0,changed=0,protectedCount=0;
 for(let i=0;i<grid.length;i++){
  const offset=cm(grid[i]),x=east(i),z=south(i),p=channelAt(x,z);
  if(!p||p.bank<=-14){
   if(offset!==0)assert.fail('Displaced outside channel support');
   continue;
  }
  if(inputs.masks[4*i+3]){
   protectedCount++;
   assert.ok(offset===0);
  }
  assert.ok(Math.abs(offset)<=2.4);
  if(p.bank<0)continue;
  const base=before(x,z)-p.level;
  assert.ok(base+offset<=-.314);
  assert.ok(offset<=0);
  if(base<=-.32)assert.ok(offset===0);
  if(base>-.2)repaired++;
  if(offset!==0)changed++;
  wet++;
 }
 assert.equal(wet,42148);
 assert.equal(repaired,75);
 assert.ok(changed<wet*.005);
 assert.ok(protectedCount>0);
});

test('bank displacement breaks the old ramp without isolated single-vertex peaks',()=>{
 const sample=[];
 let min=0,max=0,high=0,low=0;
 for(let i=1001;i<998999;i++){
  const x=east(i),z=south(i);
  if(x<-322||x>82)continue;
  const p=channelAt(x,z);
  if(!p||p.bank>=0||p.bank<=-8)continue;
  const d=cm(grid[i]);
  sample.push(Math.abs(d));
  min=Math.min(min,d);
  max=Math.max(max,d);
  const y=before(x,z)+d;
  const neighbours=[i-1,i+1,i-1000,i+1000].map(j=>before(east(j),south(j))+cm(grid[j]));
  high=Math.max(high,y-Math.max(...neighbours));
  low=Math.max(low,Math.min(...neighbours)-y);
 }
 sample.sort((a,b)=>a-b);
 assert.ok(sample.length>7000);
 assert.ok(sample[Math.floor(sample.length*.5)]>=.18);
 assert.ok(sample[Math.floor(sample.length*.9)]>=.5);
 assert.ok(min<-.75&&max>.75);
 assert.ok(high<.4&&low<.4);
});

test('bank pass overlays landforms only within support and preserves independent runway contact',()=>{
 const a=BJORLI_RUNWAY.headingDeg*Math.PI/180;
 const result=new Float32Array(1e6).fill(.125);
 const untouched=inputs.height.slice();
 assert.equal(shapeBanks(inputs,result),result);
 assert.deepEqual(inputs.height,untouched);
 for(let i=0;i<850;i++){
  const x=BJORLI_RUNWAY.centerX+(i-424.5)*Math.sin(a);
  const z=BJORLI_RUNWAY.centerZ-(i-424.5)*Math.cos(a);
  assert.equal(contact.elevationMsl(x,z),583);
  assert.equal(result[index(x,z)],.125);
 }
 const wet=index(-155,-258);
 assert.ok(channelAt(east(wet),south(wet)).bank>0);
 assert.equal(result[wet],grid[wet]);
 assert.throws(()=>shapeBanks(inputs,new Float32Array(1)),/aligned/);
});

test('missing DTM or derivative support reverts to the original carved bed',()=>{
 const height=inputs.height.slice(),relief=inputs.relief.slice();
 const first=grid.findIndex(v=>Math.abs(v)>.5);
 const last=grid.findLastIndex(v=>Math.abs(v)>.5);
 assert.ok(last>first&&first>=0);
 height[first]=65535;
 relief[4*last+3]=0;
 const result=shapeBanks({...inputs,height,relief},new Float32Array(1e6).fill(.2));
 assert.equal(result[first],0);
 assert.equal(result[last],0);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import june from '../benchmarks/m29-june.json' with {type:'json'};
import observed from '../benchmarks/m29-observed.json' with {type:'json'};
import frya from '../benchmarks/m28-observed.json' with {type:'json'};
import {circles} from '../scripts/m28-circles.mjs';
import {regionalTerrain as terrain,field} from '../scripts/m28-field.mjs';
import {leeGustScale,stationChannel,upperCoreFactor} from '../src/atmosphere/norwegian-flow.js';
import {mountainWave} from '../src/atmosphere/terrain-airflow.js';

test('upper thermals improve the three high-circle comparisons and preserve lower Frya fit',()=>{
 for(const [group,before] of [[observed.may1[2],1.204],[observed.may3[2],.779],[frya.check,.841]]){
  const {n,net}=circles(group,'frya');
  assert.equal(n,24);
  assert.ok(Math.abs(group.climb-net)<Math.abs(group.climb-before),String(net));
  console.log(group.msl,group.climb,net);
 }
 assert.ok(Math.abs(circles(frya.fit,'frya').net-frya.fit.climb)<.05);
 assert.equal(upperCoreFactor(800,1900),1);
 const w=field();
 w.cloudSources({x:45000,z:8000,y:1300});
 assert.equal(w.thermal({x:45000,z:8000,y:2000}),0);
});

test('valley stations reproduce fitted vectors and fade in height, range and calm conditions',()=>{
 const summit={x:6,z:-9},background={x:3,z:-4};
 for(const [id,lat,lon,msl] of [[1230,62.2667,8.2,579],[1233,62.0833,9.1167,638],[1245,62.6,9.6667,606]]){
  const {x,z}=terrain.frame.toLocal(lat,lon);
  const a=stationChannel(x,z,msl,10,summit,background);
  const {matrix:m,baseline,fitted}=observed.valleys[id];
  assert.equal(a.weight,1);
  assert.ok(Math.abs(a.x+3-6*m[0][0]+9*m[1][0])<1e-9);
  assert.ok(Math.abs(a.z-4-6*m[0][1]+9*m[1][1])<1e-9);
  assert.ok(fitted<baseline);
  assert.equal(stationChannel(x,z,msl,800,summit,background),null);
  assert.equal(stationChannel(x,z,msl+500,10,summit,background),null);
  assert.equal(stationChannel(x,z,msl,10,{x:0,z:0},background),null);
  assert.equal(stationChannel(x,z+12500,msl,10,summit,background),null);
 }
});

test('stable cross-barrier wave survives to the reported Lom altitude, rotor remains low',()=>{
 // Upper-wind sensitivity scenario from the 14 March 2026 Ørland sounding.
 const height=(x,z)=>terrain.atmosphereMsl(x,z)??NaN;
 for(const msl of [5210,6000]){
  const wave=[];
  for(let x=1000;x<=21000;x+=300)for(let z=37500;z<=52500;z+=300){
   const ground=height(x,z);
   const a=mountainWave({p:{x,z},height,ground,agl:msl-ground,wind:{x:16/Math.SQRT2,z:-16/Math.SQRT2},
    stability:.97,ridge:1,shelter:0,regional:true});
   wave.push(a.wave);
   assert.equal(a.rotor,0);
  }
  const net=wave.sort((a,b)=>a-b)[Math.floor(.99*(wave.length-1))]-.8;
  console.log('Lom upper tail',msl,net);
  assert.ok(net>=2&&net<=3);
  assert.ok(wave[0]<-1);
 }
});

test('low rotor gust envelope is horizontal, smooth and local to exposure',()=>{
 assert.equal(leeGustScale(100,0,4,3),1);
 assert.equal(leeGustScale(300,1,4,3),1);
 assert.equal(leeGustScale(10,1,0,0),1);
 assert.ok(leeGustScale(30,.8,4,3)*5<=2.8);
 assert.ok(leeGustScale(150,.8,4,3)>leeGustScale(30,.8,4,3));
 assert.equal(leeGustScale(30,.8,4,3),leeGustScale(30,.8,-3,4));
});

test('intermediate circling across both club and open class samples',()=>{
 const groups=[observed.may1[1],observed.may3[1],june[11],june[12]];
 let error=0;
 for(const g of groups){
  const {n,net}=circles(g,'frya');
  assert.equal(n,24);
  console.log('intermediate',g.msl,g.radius,g.climb,net);
  assert.ok(Math.abs(net-g.climb)<.7);
  error+=Math.abs(net-g.climb);
 }
 assert.ok(error/groups.length<.46);
});

test('Oppdal lee circulation changes sign and fades with height and weak flow',()=>{
 const c=terrain.frame.toLocal(62.6,9.6667);
 // Ørland 9 October sounding. Sample upper layers separately.
 for(const [direction,speed] of [[195,12],[180,6]]){
  const w=field({atmosphere:'stable',windFrom:direction-8,windMps:speed/1.15,turbulence:0});
  const values=[];
  for(let i=-30;i<=30;i++)for(let j=-30;j<=30;j++){
   const x=c.x+300*i,z=c.z+300*j,y=terrain.atmosphereMsl(x,z)-583;
   const a=w.sample({x,z,y:y+150},false);
   values.push(a.rotorUp);
   assert.ok(Math.abs(a.rotorUp)<=3);
   if(Math.abs(a.rotorUp)>.5){
    assert.ok(Math.abs(a.up-a.ridge-a.wave-a.rotorUp-a.thermal-a.turbulence)<1e-8);
    assert.equal(w.sample({x,z,y:y+620},false).rotorUp,0);
   }
  }
  const low=Math.min(...values),high=Math.max(...values);
  console.log('Oppdal',speed,low,high);
  if(speed===6)assert.ok(low===0&&high===0);
  else assert.ok(low< -1.5&&high>1.5);
 }
});

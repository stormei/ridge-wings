import assert from 'node:assert/strict';
import test from 'node:test';
import {field} from '../scripts/m28-field.mjs';
import {frontSize} from '../src/atmosphere/weather-grid.js';
import {attachMoistColumns,parcelWater} from '../src/simulation/moist-thermal.js';
import {createFeederSampler} from '../src/rendering/clouds/thermal-weather-map.js';
import {createMoistVolume,moistSize,moistSlices} from '../src/rendering/clouds/moist-volume.js';

const level={x:0,y:1750,z:0};
const cap=Object.freeze({id:'test',base:1750,cloudTop:2950,x:0,z:0,ground:0,sourceX:0,sourceZ:0,
 cloudRadius:580,radius:180,cloudSupply:.65,cloud:.6,cloudShear:{x:240,z:-90}});
function column(lift=3,x=0){
 const air={
  sources(p,evolve){
   assert.equal(evolve,false);
   return [{id:'test',x:x+(p.y-1750)*.65,z:0,radius:160,strength:3}];
  },
  thermal(p,evolve){
   assert.equal(evolve,false);
   return typeof lift==='function'?lift(p.y):lift;
  }
 };
 const cells=createFeederSampler(true)([cap],air,level,0);
 return attachMoistColumns(cells,air,level,'strong')[0];
}
function render(sources,focus=level,cover=.48,fronts=null){
 const volume=createMoistVolume();
 const bounds={set(x,z,u,v){Object.assign(this,{x,z,u,v})}};
 const count=volume.update(sources,focus,1250,cover,fronts,bounds);
 const pixel=(x,z,k)=>volume.bytes[2*(Math.floor((x-bounds.x)*bounds.u*moistSize)+
  moistSize*(Math.floor((z-bounds.z)*bounds.v*moistSize)+moistSize*k))];
 return {volume,count,pixel,bounds};
}

test('the physical condensation altitude partitions total water without creating liquid below base',()=>{
 const c=column().moistColumn;
 assert.deepEqual(c.sections.map(s=>[s.y,s.x,s.liquid]),[[1250,-325,0],[900,-552.5,0],[550,-780,0]]);
 assert.equal(parcelWater(c,c.base).liquid,0);
 for(const height of [-800,0,50,400,900]){
  const {liquid,vapour}=parcelWater(c,c.base+height);
  assert.ok(Math.abs(liquid+vapour-c.water)<1e-12);
  assert.equal(liquid>0,height>0);
 }
 assert.ok(parcelWater(c,c.base+800).liquid>parcelWater(c,c.base+100).liquid);
 assert.equal(cap.moistColumn,undefined);
});

test('each sub-base net updraft feeds liquid independently while stored water outlasts sink',()=>{
 const strong=render([column()]),weak=render([column(-2)]);
 for(const depth of [500,850,1200]){
  const one=render([column(y=>y===level.y-depth?3:-2)]);
  assert.ok(strong.pixel(0,0,0)>one.pixel(0,0,0));
  assert.ok(one.pixel(0,0,0)>weak.pixel(0,0,0));
 }
 assert.ok(weak.pixel(120,-45,8)>0);
 // The last two centres are 808 and 995 m into a 1250 m layer.
 const shallow=column();
 shallow.moistColumn.top=shallow.base+900;
 const clipped=render([shallow]);
 assert.ok(clipped.pixel(240,-90,moistSlices-2)>0);
 assert.equal(clipped.pixel(240,-90,moistSlices-1),0);
});

test('the current rising parcel controls the stem and relative shear carries the upper water',()=>{
 const west=render([column(3,-300)]),east=render([column(3,300)]);
 assert.ok(west.pixel(-300,0,0)>west.pixel(300,0,0));
 assert.ok(east.pixel(300,0,0)>east.pixel(-300,0,0));
 assert.ok(west.pixel(180,-80,10)>west.pixel(-300,0,10));
});

test('the scanline raster preserves the rotated footprint at a clipped volume edge',()=>{
 const s=column(),angle=.71;
 s.cloudAspect=1.63;
 s.cloudAngle=angle;
 const {volume,bounds}=render([s],{x:4096,z:0});
 const k=6,h=(1-Math.sqrt(1-(k+.5)/moistSlices))*1250/1200;
 const width=cap.cloudRadius+(160*1.9-cap.cloudRadius)*(1-h)**2;
 const ca=Math.cos(angle),sa=Math.sin(angle);
 for(let j=0;j<moistSize;j++)for(let i=0;i<moistSize;i++){
  const x=bounds.x+(i+.5)/(bounds.u*moistSize)-cap.cloudShear.x*h;
  const z=bounds.z+(j+.5)/(bounds.v*moistSize)-cap.cloudShear.z*h;
  const d=((x*ca+z*sa)/(width*s.cloudAspect))**2+((z*ca-x*sa)/width)**2;
  const expected=Math.round(255*Math.max(0,Math.min(1,2-d)));
  assert.equal(volume.bytes[2*((k*moistSize+j)*moistSize+i)+1],expected);
 }
});

test('world cells survive translation, merging is order independent and clear skies flush the volume',()=>{
 const a=column(),b=column(2,160);
 const {pixel,volume,bounds}=render([a,b]);
 const shifted=render([a,b],{x:480,z:-726});
 for(const k of [0,4,10])for(const x of [-90,0,120])assert.equal(pixel(x,30,k),shifted.pixel(x,30,k));
 assert.deepEqual(volume.bytes,render([b,a]).volume.bytes);
 assert.equal(render([a],level,1).count,0);
 assert.equal(render([a],level,0).count,0);
 assert.equal(volume.update([],level,1250,.48,null,bounds),0);
 assert.ok(!volume.bytes.some(Boolean));
});

test('M63 reads the shared air without altering subsequent wind, lift or parcel history',()=>{
 const cfg={atmosphere:'strong',cloudBase:1750,windFrom:140,windMps:8*.514444,cover:.48};
 const a=field(cfg),b=field(cfg),sample=createFeederSampler(true);
 let wet=0;
 for(const t of [0,.5,6,10,10.5,30,60,200,300,400,450]){
  const p={x:-t*24,z:-t*26,y:1750};
  a.setTime(t);b.setTime(t);
  const caps=a.cloudSources(p,[]);
  assert.deepEqual(caps,b.cloudSources(p,[]));
  const current=attachMoistColumns(sample(caps,a,p,t),a,p,'strong');
  wet+=render(current,p).count;
  for(const y of [550,900,1250]){
   assert.deepEqual(a.sample({...p,y},false),b.sample({...p,y},false));
  }
 }
 assert.ok(wet>0);
});

function remnant(supply=0,overrides={}){
 const source=Object.freeze({...cap,cloudSupply:supply,...overrides});
 const air={sources(){throw Error('A remnant must not request a new parcel')}};
 const [cell]=attachMoistColumns([source],air,level,'strong');
 assert.equal(source.moistColumn,undefined);
 return cell;
}

test('a fading cap keeps a thinning footprint through loss of supply, then releases it',()=>{
 const fading=render([remnant()]),almost=render([remnant(.001)]);
 const fresh=render([column()]);
 assert.equal(fading.count,1);
 // Retain local control in green even when there is no liquid at the
 // foot. Otherwise a coincident native bank restores the dark shelf.
 const centre=2*(moistSize/2*moistSize+moistSize/2);
 assert.equal(fading.volume.bytes[centre+1],255);
 assert.equal(fading.pixel(0,0,0),0);
 assert.ok(fresh.pixel(0,0,0)>100);
 assert.ok(fading.pixel(120,-45,8)>80);
 assert.ok(Math.abs(almost.pixel(0,0,0)-fading.pixel(0,0,0))<=1);
 assert.equal(render([remnant(0,{cloud:.01})]).count,0);
 for(const override of [{id:undefined},{sourceX:4000},{base:2400},{cloudSupply:undefined}]){
  assert.equal(render([remnant(0,override)]).count,0);
 }
});

test('an overlapping remnant cannot displace a fresh foot or create a second one',()=>{
 const rising=column(3,240),old=remnant();
 const active=render([rising]),overlap=render([rising,old]);
 assert.deepEqual(overlap.volume.bytes,render([old,rising]).volume.bytes);
 assert.equal(overlap.pixel(240,0,1),active.pixel(240,0,1));
 assert.ok(overlap.pixel(240,0,1)>overlap.pixel(-240,0,1)+120);
 // Even the dilute fringe of the live parcel must be unchanged.
 for(let i=0;i<4*moistSize*moistSize;i+=2){
  assert.equal(overlap.volume.bytes[i],active.volume.bytes[i]);
 }
 assert.ok(overlap.pixel(-240,0,8)>0);
});

test('weak sub-base lift loses lower definition before the crown in stored moisture',()=>{
 const weak=render([column(.5)]),sustained=render([column(2.8)]);
 assert.ok(weak.pixel(0,0,2)<.25*sustained.pixel(0,0,2));
 assert.equal(weak.pixel(180,-70,10),sustained.pixel(180,-70,10));
});

test('diffuse opening follows nearby live feed and resets independently of remnant lifetime',()=>{
 const rising=column(),dying=remnant();
 const {volume,bounds}=render([rising,dying]);
 assert.equal(volume.confidence,1);
 volume.update([rising],{x:3500,z:0},1250,.48,null,bounds);
 assert.ok(volume.confidence>0&&volume.confidence<1);
 assert.equal(volume.update([dying],level,1250,.48,null,bounds),1);
 assert.equal(volume.confidence,0);
 const overcast={x:-2000,z:-2000,spacing:1000,
  points:Array.from({length:frontSize**2},()=>({low:1,depth:1250}))};
 assert.equal(volume.update([rising],level,1250,.48,overcast,bounds),0);
 assert.equal(volume.confidence,0);
});

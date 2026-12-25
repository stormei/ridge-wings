import assert from 'node:assert/strict';
import test from 'node:test';
import {execFileSync} from 'node:child_process';
import {advanceThermalSite,cloudSlice} from '../src/atmosphere/thermal-parcels.js';
import {createSoaringWeather} from '../src/atmosphere/soaring-weather.js';
import {createThermalCloudField} from '../src/rendering/clouds/thermal-cloud-field.js';
import {smoothActivity} from '../src/rendering/babylon/takram.js';

const size=101,span=10100;
function field(){
 const f=createThermalCloudField({size,span}),guide=new Uint8Array(size*size*4);
 return (sources,focus={x:0,z:0})=>{
  f.update(sources,focus,1450,guide);
  smoothActivity(f.texture.image.data,size,size,span,guide,4);
  return (x=0,z=0)=>{
   const k=4*((50+z/100)*size+50+x/100);
   return [...guide.slice(k,k+4)];
  };
 };
}

test('same condensate retains individual ceiling and incoming supply through upload',()=>{
 const draw=field();
 const cloud={x:0,z:0,cloud:.6,cloudSupply:.4,cloudRadius:600,base:1000,cloudTop:1120};
 const shallow=draw([cloud])();
 const deep=draw([{...cloud,cloudTop:1900}])();
 assert.deepEqual(shallow.slice(0,2),deep.slice(0,2));
 assert.equal(shallow[2]*8,120);
 assert.equal(deep[2]*8,896);
 assert.equal(deep[3],102);
 const ridge={...cloud,cloud:.8,cloudSupply:undefined};
 assert.deepEqual(draw([cloud,ridge])().slice(1),[0,0,0]);
 assert.deepEqual(draw([])(),[0,0,0,0]);
});

test('loss of supply leaves a drifting, shrinking cap before evaporation',()=>{
 const draw=field(),input={target:1,ground:0,top:1800,base:1000,wind:()=>({x:5,z:0})};
 const site=advanceThermalSite(null,900,input);
 const start=cloudSlice(site,910,input.base);
 function render(time){
  const c=cloudSlice(site,time,input.base);
  return draw(c?[{...c,x:c.x-start.x,cloud:c.amount,cloudSupply:c.supply,base:input.base,cloudRadius:500}]:[]);
 }
 const mature=render(910)();
 assert.ok(mature[3]>0);
 site.parcels=[];site.heat=site.charge=0;
 advanceThermalSite(site,1020,{...input,target:0});
 const remnant=render(1030);
 assert.deepEqual(remnant().slice(1),[0,0,0]);
 const faded=remnant(600);
 assert.equal(faded[3],0);
 for(const channel of [1,2])assert.ok(faded[channel]>0&&faded[channel]<mature[channel]);
 advanceThermalSite(site,1810,{...input,target:0});
 assert.deepEqual(render(1820)(4500),[0,0,0,0]);
});

test('world sources export advected condensation and keep dry convection clear',()=>{
 const w=createSoaringWeather({height:()=>0});
 const p={x:0,z:0,y:1400};
 w.configure({atmosphere:'fair',sun:{x:0,y:.95,z:.3}});
 w.setTime(900);
 const clouds=w.cloudSources(p,[]);
 assert.ok(clouds.some(c=>c.cloudSupply>0&&c.x!==c.sourceX&&c.cloudTop>c.base));
 for(const c of clouds){assert.equal(c.x,c.cloudX);assert.equal(c.z,c.cloudZ);}
 w.configure({atmosphere:'blue'});
 assert.deepEqual(w.cloudSources(p,[]),[]);
});

test('Bjorli view, mirror and shadow share parcel media without new texture reads',()=>{
 for(const mode of [0,1]){
  const result=execFileSync(process.execPath,['--input-type=module','-e',`
   globalThis.location={search:'?location=bjorli&scenery48=${mode}'};
   const m=await import('./src/rendering/babylon/clouds-wgsl.js');
   console.log(JSON.stringify([m.cloudFieldWGSL,m.mediaWGSL,m.cloudMarchWGSL,m.reflectedMarchWGSL,m.cloudMarchSources(3,{vanilla:true}).mediaWGSL]));
  `]);
  const [field,media,eye,mirror,vanilla]=JSON.parse(result);
  assert.equal(field.match(/textureSampleLevel\(flightGuide,/g).length,1);
  assert.equal(media.includes('water=saturate(cap'),!!mode);
  assert.ok(eye.includes(media)&&mirror.includes(media));
  assert.ok(!vanilla.includes('parcelGuide('));
 }
});

test('moving the guide follows the glider without dragging a cap across the ground',()=>{
 const draw=field();
 const sources=[{x:100,z:0,cloud:.55,cloudSupply:.4,cloudRadius:600,base:1000,cloudTop:1600}];
 const start=draw(sources)(100);
 assert.deepEqual(draw(sources,{x:3380,z:0})(100-3400),start);
});

test('fed caps indicate stronger lift near base than crosswind controls in a fair flat-land fixture',()=>{
 const w=createSoaringWeather({height:()=>0});
 w.configure({atmosphere:'fair',sun:{x:0,y:.95,z:.3},windMps:3});
 w.setTime(900);
 const sources=w.cloudSources({x:0,z:0,y:1400},[]);
 const sample=field()(sources);
 const caps=sources.filter(c=>c.cloudSupply>.4&&Math.hypot(c.x,c.z)<5000);
 assert.ok(caps.length>15);
 let below=0,control=0;
 for(const c of caps){
  const x=Math.round(c.x/100)*100,z=Math.round(c.z/100)*100,y=c.base-100;
  const [,water,depth,supply]=sample(x,z);
  assert.ok(water>0&&depth>0&&supply>0);
  below+=w.thermal({x,y,z},false);
  control+=w.thermal({x,y,z:z+700},false);
 }
 assert.ok((below-control)/caps.length>.4);
});

test('vertical shear displaces only the crown and reverses across wind profiles',async()=>{
 const {cloudShear}=await import('../src/atmosphere/cloud-shear.js');
 const wind=(agl,y,x,z)=>({x:y/100+z/1000,z:-agl/200+x/1000});
 const shear=cloudShear(wind,400,300,700,1000,1400,1200);
 assert.deepEqual(shear,{x:400,z:-200});
 assert.deepEqual(cloudShear(()=>({x:6,z:2}),400,300,700,1000,1400,1200),{x:0,z:0});
 const large=cloudShear(wind,0,0,0,1000,3000,500);
 assert.ok(Math.hypot(large.x,large.z)<=240.001);
 const draw=field(),source={x:0,z:0,cloud:.55,cloudSupply:.4,cloudRadius:1200,base:1000,cloudTop:1400,cloudAngle:.3,cloudAspect:1.2};
 const right=draw([{...source,cloudShear:shear}]);
 const downwind=right(400,-200),upwind=right(-400,200),centre=right();
 assert.ok(downwind[2]>upwind[2]);
 const left=draw([{...source,cloudShear:{x:-400,z:200}}]);
 assert.ok(left(-400,200)[2]>left(400,-200)[2]);
 for(const k of [0,1,3])assert.equal(left()[k],centre[k]);
});

test('individual crown folds stay with the moving source and respect the parcel ceiling',()=>{
 const draw=field(),source={x:0,z:0,cloud:.55,cloudSupply:.4,cloudRadius:900,base:1000,cloudTop:1400};
 function section(x,cloudLobe){
  const at=draw([{...source,x,cloudLobe}]);
  return Array.from({length:15},(_,i)=>at(x+(i-7)*100,100)[2]);
 }
 const first=section(0,.1),other=section(0,.6);
 assert.notDeepEqual(first,other);
 assert.deepEqual(first,section(400,.1));
 assert.ok([...first,...other].every(h=>h*8<=400));
});

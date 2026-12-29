import {PilotCamera,FlightWorld} from '../src/rendering/babylon/flight-world.js';
import {createVegetation} from '../src/scenery/vegetation/vegetation.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import {createHabitat,maritimeInfluence,SAMPLES,STRIDE} from '../src/scenery/vegetation/habitat.js';
import {HARVEST} from '../src/scenery/vegetation/sr16.js';

const location={icao:'ENLB',lat:62.235,elevationM:583,treelineM:1080};
const options={location,settings:{},forestRealism:true,worldCover:()=>10,norwegian:true};
const inventory=group=>group|(30<<2)|(70<<9)|(55<<16);
function sample(tx,tz,msl,extra={},split=false){
  const h=createHabitat({...options,sampleHeight:()=>msl-location.elevationM,...extra});
  const tile={tx,tz,mappedRejected:0,classifierRejected:0};
  if(split)Array.from(h.generate(tile,256));
  Array.from(h.generate(tile,SAMPLES));
  return tile.data;
}

test('M35 regional gradient is continuous across the 105 km disk',()=>{
  for(let deg=0;deg<360;deg++){
    const angle=deg*Math.PI/180;
    for(let r=0;r<=105000;r+=1000){
      const x=r*Math.cos(angle),z=r*Math.sin(angle),w=maritimeInfluence(x,z);
      assert.ok(w>=0&&w<=1);
      assert.ok(Math.abs(maritimeInfluence(x+1,z+1)-w)<.00003);
    }
  }
  assert.ok(maritimeInfluence(-52000,-56000)>.95);
  assert.ok(maritimeInfluence(39000,15000)<.05);
});

test('M35 fallback changes from inland pine to coastal hardwoods and a lower birch fringe',()=>{
  function counts(tx,tz,msl){
    const result=[0,0,0,0,0,0];
    for(let j=0;j<8;j++){
      const data=sample(tx+j,tz,msl);
      for(let i=6;i<data.length;i+=STRIDE)result[data[i]]++;
    }
    return result;
  }
  const east=counts(160,60,500),west=counts(-200,-220,500);
  assert.ok(east[1]>east[2]+east[4]);
  assert.ok(west[2]+west[4]>west[1]);
  assert.ok(counts(-200,-220,680)[3]>west[3]);
  assert.equal(sample(-200,-220,850).length,0);
  assert.ok(sample(160,60,850).length>0);
});

test('M35 keeps measured stems, exclusions, heights and sparse-to-full order',()=>{
  for(const [tx,tz] of [[-200,-220],[160,60],[-70,390],[0,-410]]){
    for(const group of [1,2,3]){
      const extra={sr16:()=>inventory(group),cinematicTrees:true};
      const current=sample(tx,tz,850,extra);
      const control=sample(tx,tz,850,{...extra,norwegian:false});
      assert.ok(current.length>0);
      assert.equal(current.length,control.length);
      assert.deepEqual(current,sample(tx,tz,850,extra,true));
      for(let i=0;i<current.length;i+=STRIDE){
        for(const j of [0,1,2,3,5,8,9,10,11])assert.equal(current[i+j],control[i+j]);
        assert.ok(current[i+4]>0&&current[i+7]>0);
        if(control[i+6]<2)assert.equal(current[i+6],control[i+6]);
      }
    }
    for(const veto of [{sr16:()=>HARVEST},{isWater:()=>true},{isExcluded:()=>true}]){
      assert.equal(sample(tx,tz,500,veto).length,0);
    }
  }
});

test('M35 moving across a tile boundary during refresh keeps visible stands and reveal times',t=>{
  const camera=new PilotCamera(65,1,.1,10000);
  camera.position.set(40960,240,15400);
  camera.rotateX(-.43);
  const layer=createVegetation({
    scene:new FlightWorld(0,0),camera,location,settings:{quality:'low'},workMs:6,
    scenery26:true,cinematicTrees:true,terrainRings:[],worldCover:()=>10,
    sr16:()=>inventory(2),
    sampleHeight:(x,z)=>Math.abs(x-40960)<850&&Math.abs(z-15400)<1050?0:null
  });
  t.after(()=>layer.dispose());
  for(let i=0;i<400&&layer.stats.pending;i++)layer.update();
  assert.equal(layer.stats.pending,false);
  const reference=new Map();
  function check(initial){
    const seen=new Set();
    for(const mesh of layer.root.children){
      if(!mesh.visible||mesh.name==='Forest shadows')continue;
      const {baseHeight,arrival}=mesh.geometry.attributes;
      for(let i=0;i<mesh.geometry.instanceCount;i++){
        const x=baseHeight.getX(i),z=baseHeight.getZ(i);
        if(Math.abs(x-40960)>85||z<14700||z>14900)continue;
        const key=x+','+z;
        const stamp=arrival.getX(i)<0?Math.fround(mesh.material.uniforms.bankStart.value):arrival.getX(i);
        if(initial)reference.set(key,stamp);
        if(reference.has(key)){
          assert.equal(stamp,reference.get(key));
          seen.add(key);
        }
      }
    }
    assert.equal(seen.size,reference.size);
  }
  check(true);
  assert.ok(reference.size>100);
  let clock=performance.now();
  t.mock.method(performance,'now',()=>clock+=.035);
  let packs=0;
  for(let i=0;i<120;i++){
    const last=layer.stats.lod;
    camera.position.z-=1.6;
    if(i%27===0)layer.refresh();
    clock+=30;
    layer.update();
    if(last!==layer.stats.lod){packs++;check(false);}
  }
  assert.ok(packs>=3);
});

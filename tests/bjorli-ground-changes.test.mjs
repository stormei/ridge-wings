import {groundGeometry,floats} from '../src/scenery/airfield/ground.js';
import {SceneryMap} from '../src/rendering/babylon/scenery-textures.js';
import {PilotCamera,FlightWorld} from '../src/rendering/babylon/flight-world.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {GroundPart} from '../src/scenery/airfield/ground.js';
import {createGroundChangeTracker} from '../src/scenery/bjorli/bjorli-ground-changes.js';
import {createBjorliAirfield} from '../src/scenery/bjorli/bjorli-airfield.js';
import {createVegetation} from '../src/scenery/vegetation/vegetation.js';

function ring(key,minX,minZ,maxX,maxZ){
 const geometry=groundGeometry([minX,0,minZ,maxX,0,maxZ],{deferSurface:true});
 return {key,mesh:{visible:true,geometry},bounds:{minX,minZ,maxX,maxZ}};
}

test('ground tracking sees moved, restitched, hidden and replaced grids without retaining vertex arrays',()=>{
 const near=ring('near',0,0,100,100),outer=ring('outer',-500,-500,500,500);
 const track=createGroundChangeTracker([near,outer]);
 assert.equal(track()(200,200,300,300),true);
 const p=near.mesh.geometry.attributes.position;
 near.bounds.minX=200;near.bounds.maxX=300;
 p.needsUpdate=true;
 const moved=track();
 assert.equal(moved(20,20,30,30),true,'old extent');
 assert.equal(moved(220,20,230,30),true,'new extent');
 assert.equal(moved(120,20,130,30),false,'unaffected gap between extents');
 assert.equal(moved(450,450,550,550),true,'outside reliable coverage');
 assert.equal(track()(220,20,230,30),false);
 p.needsUpdate=true;
 assert.equal(track()(220,20,230,30),true,'in-place restitch');
 near.mesh.visible=false;
 assert.equal(track()(220,20,230,30),true);
 near.mesh.visible=true;
 assert.equal(track()(220,20,230,30),true);
 const replacement=floats(p.array,3);replacement.version=p.version;
 near.mesh.geometry.attributes.position=replacement;
 assert.equal(track()(220,20,230,30),true);
});

test('Bjorli skips unrelated ground changes, places late models and rebuilds shadows only for moved casters',async t=>{
 const oldDocument=globalThis.document;
 const context={fillRect(){},fillText(){},beginPath(){},ellipse(){},fill(){}};
 globalThis.document={createElement:()=>({getContext:()=>context})};
 t.after(()=>{if(oldDocument===undefined)delete globalThis.document;else globalThis.document=oldDocument;});
 let complete;
 const loaded=new Promise(resolve=>{complete=resolve;});
 const requests=[];
 async function loadModel(url){
  requests.push(url.split('?')[0]);
  await loaded;
  return new GroundPart();
 }
 const near=ring('near',1000,1000,1500,1500),outer=ring('outer',-2500,-2500,2500,2500);
 let revision=0,samples=0,level=0,changedPoint,refreshes=0,replaced=0;
 const field=createBjorliAirfield({loadModel,
  scene:new FlightWorld(0,0),sceneryLoader:{load:()=>new SceneryMap()},isReady:()=>true,
  sampleHeight(x,z){samples++;return changedPoint?.x===x&&changedPoint?.z===z?2:level;},
  terrainRings:[near,outer],getTerrainRevision:()=>revision,onReplace:()=>replaced++,
  onGroundRefresh:count=>{refreshes=count;}
 });
 t.after(()=>field.dispose());
 function revise(lod){
  revision++;lod.mesh.geometry.attributes.position.needsUpdate=true;
  field.update();
 }
 field.update();
 assert.equal(field.status.grounded,true);
 const apron=field.root.children.find(part=>part.name==='Bjorli apron and taxi access');
 const {position,normal}=apron.children[0].geometry.attributes;
 const v=position.version,n=normal.version;
 const last=position.count-1;
 assert.equal(position.getY(last),Math.fround(.05),'runway edge is flush');
 samples=0;
 revise(near);
 assert.equal(samples,0);
 assert.equal(refreshes,1);
 complete();await field.ready;
 field.update();
 assert.equal(field.status.loaded,3);
 assert.deepEqual(requests.sort(),['/models/bjorli/clubhouse.glb','/models/bjorli/community.glb','/models/bjorli/hangar.glb']);
 assert.equal(samples,field.status.total,'only the new model positions need sampling');
 assert.equal(replaced,2);
 assert.equal(refreshes,2);
 const shadows=field.root.userData.sceneryShadowRevision;
 revise(outer);
 assert.equal(refreshes,2);
 assert.equal(position.version,v);
 assert.equal(normal.version,n);
 changedPoint={x:position.getX(0),z:position.getZ(0)};
 revise(outer);
 assert.equal(refreshes,3);
 assert.equal(position.version,v+1);
 assert.equal(normal.version,n+1);
 assert.equal(position.getY(0),Math.fround(2.2));
 assert.equal(field.root.userData.sceneryShadowRevision,shadows);
 level=4;revise(outer);
 assert.equal(position.getY(last),Math.fround(4.05),'runway edge stays flush after a terrain refresh');
 assert.equal(field.root.children.find(item=>item.name==='Bjorli hangar').position.y,4.02);
 assert.equal(field.root.userData.sceneryShadowRevision,shadows+1);
 assert.equal(replaced,2);
});

test('a local forest revision keeps cached distant habitat and immediately moves affected crowns and shadows',()=>{
 const scene=new FlightWorld(0,0),camera=new PilotCamera(60,1,.1,20000);
 camera.position.y=50;
 const near=ring('near',-240,-400,240,20),outer=ring('outer',-10000,-10000,10000,10000);
 let revision=0;
 const layer=createVegetation({scene,camera,location:{lat:48,lon:0,elevationM:0},workMs:8,
  terrainRings:[near,outer],terrainRevision:()=>revision,
  sampleHeight:(x,z)=>Math.abs(x)>1500||Math.abs(z)>1500?null:(Math.abs(x)<240&&z>-400&&z<20?revision:0),
  worldCover:()=>10,settings:{quality:'low'}});
 try{
  for(let i=0;i<600&&layer.stats.pending;i++)layer.update();
  assert.equal(layer.stats.pending,false);
  revision=3;near.mesh.geometry.attributes.position.needsUpdate=true;
  layer.update();
  assert.ok(layer.stats.reusedGroundTiles>0);
  let crowns=0,shadows=0;
  for(const mesh of layer.root.children){
   if(!mesh.visible)continue;
   const p=mesh.geometry.attributes.baseHeight;
   for(let i=0;i<mesh.geometry.instanceCount;i++){
    if(Math.abs(p.getX(i))>=240||p.getZ(i)<=-400||p.getZ(i)>=20)continue;
    assert.equal(p.getY(i),3);
    if(mesh.name.endsWith('shadows'))shadows++;else crowns++;
   }
  }
  assert.ok(crowns>20&&shadows>20);
 }finally{layer.dispose();}
});

test('disposing a pending field cancels network loads and retires late models',async()=>{
 const scene={},signals=[];
 let complete,retired=0;
 const pending=new Promise(resolve=>{complete=resolve;});
 const field=createBjorliAirfield({
  scene,apronWear:{equipment:new GroundPart()},
  async loadModel(url,signal){
   signals.push(signal);
   await pending;
   const model=new GroundPart();
   model.onRelease=()=>retired++;
   return model;
  }
 });
 assert.equal(signals.length,3);
 field.dispose();field.dispose();
 assert.ok(signals.every(s=>s.aborted));
 complete();await field.ready;
 assert.equal(retired,3);
 assert.equal(scene.airfieldParts.length,0);
 assert.equal(field.status.loaded,0);
 assert.deepEqual(field.status.errors,[]);
});

test('moving imagery carries populated survey tiles for one revision only',()=>{
 const scene=new FlightWorld(0,0),camera=new PilotCamera(60,1,.1,20000);
 camera.position.y=50;
 const outer=ring('outer',-10000,-10000,10000,10000);
 let revision=0,calls=0;
 const layer=createVegetation({scene,camera,location:{lat:48,lon:0,elevationM:0},workMs:8,
  terrainRings:[outer],terrainRevision:()=>revision,
  stableSurveyArea:()=>()=>{calls++;return false;},
  sampleHeight:(x,z)=>Math.abs(x)>1500||Math.abs(z)>1500?null:0,
  worldCover:()=>10,settings:{quality:'low'}});
 function move(){
  revision++;
  outer.mesh.geometry.attributes.position.needsUpdate=true;
  layer.update();
 }
 try{
  for(let i=0;i<600&&layer.stats.pending;i++)layer.update();
  assert.equal(layer.stats.pending,false);
  move();
  assert.ok(calls>0);
  calls=0;
  move();
  assert.equal(calls,0,'an older revision cannot jump a missing update');
  layer.refresh();
  move();
  assert.equal(calls,0,'an invalidated habitat cannot carry its survey');
 }finally{layer.dispose();}
});

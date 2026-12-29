import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {plane,floats} from '../src/scenery/airfield/ground.js';
import {PilotCamera} from '../src/rendering/babylon/flight-world.js';
import {GroundPart} from '../src/scenery/airfield/ground.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {createBjorliRiver,riverGeometry} from '../src/scenery/bjorli/bjorli-river.js';
import {waterRuns} from '../src/scenery/bjorli/bjorli-water-runs.js';
import {isMappedVegetationExclusion} from '../src/scenery/vegetation/habitat.js';

test('every channel triangle stays inside a class-80 cell and off the mapped exclusion centres',()=>{
 const wet=new Uint8Array(800*800);
 for(let i=0;i<waterRuns.length;i+=3){
  const row=800*waterRuns[i];
  wet.fill(1,row+waterRuns[i+1],row+waterRuns[i+2]);
 }
 const g=riverGeometry(),index=g.index.array,p=g.attributes.position,uv=g.attributes.uv;
 assert.ok(index.length>0&&index.length<=2*3*13956);
 let near=0;
 for(let i=0;i<index.length;i+=3){
  const [a,b,c]=index.subarray(i,i+3);
  const x=(p.getX(a)+p.getX(b)+p.getX(c))/3,z=(p.getZ(a)+p.getZ(b)+p.getZ(c))/3;
  const col=Math.floor((x+1600)/4),row=Math.floor((z+1600)/4);
  assert.equal(wet[row*800+col],1);
  assert.equal(isMappedVegetationExclusion(4*col-1598,4*row-1598),false);
  assert.ok(uv.getX(a)+uv.getX(b)+uv.getX(c)>0);
  for(const id of [a,b,c]){
   assert.ok(Math.abs(p.getX(id)-(col*4-1598))<=2);
   assert.ok(Math.abs(p.getZ(id)-(row*4-1598))<=2);
   if(uv.getX(id)>0)assert.equal(isMappedVegetationExclusion(p.getX(id),p.getZ(id)),false);
  }
  if(Math.hypot(x+155,z+258)<25)near++;
 }
 assert.ok(near>30);
 g.dispose();
});

function options(){
 return {root:new GroundPart(),camera:new PilotCamera(),sunDirection:new Vector3(0,1,0),
  terrainRings:[],sampleHeight:()=>4,isReady:()=>true,getTerrainRevision:()=>1};
}

test('M13 channels follow visible terrain revisions and release mesh and shader resources',t=>{
 const opts=options(),camera=opts.camera;
 let ready=false,rev=1,samples=0;
 const river=createBjorliRiver({...opts,isReady:()=>ready,getTerrainRevision:()=>rev,sampleHeight:()=>{samples++;return 4;}});
 river.update(null,0);
 assert.equal(opts.root.children.length,0);
 ready=true;
 camera.position.set(-155,54,-258);
 river.update(null,1);
 const [mesh]=opts.root.children;
 const pos=mesh.geometry.attributes.position;
 assert.equal(samples,pos.count);
 assert.equal(pos.getY(0),Math.fround(4.21));
 river.update(null,2);
 assert.equal(samples,pos.count);
 const ring=new GroundPart(plane(2,2));
 ring.geometry.attributes.position.array.fill(8);
 opts.terrainRings.push({mesh:ring,segments:1,bounds:{minX:-1700,minZ:-1700,maxX:1700,maxZ:1700}});
 rev++;
 river.update(null,3);
 assert.equal(pos.getY(0),Math.fround(8.21));
 assert.equal(samples,pos.count);
 const engine=new NullEngine(),scene=new Scene(engine);
 t.after(()=>engine.dispose());
 const entry=mesh.material.userData.createBabylonMaterial(scene);
 entry.update();
 assert.equal(entry.material.needAlphaBlending(),true);
 assert.equal(mesh.material.depthWrite,false);
 assert.equal(mesh.material.polygonOffsetFactor,-3);
 assert.equal(mesh.material.polygonOffsetUnits,-4);
 const normals=mesh.geometry.attributes.normal;
 for(const id of mesh.geometry.index.array)assert.equal(normals.getY(id),1);
 const uniforms=entry.material.serialize();
 assert.equal(uniforms.floats.seconds,3);
 assert.deepEqual(uniforms.vectors3.eye,[-155,54,-258]);
 entry.material.dispose();
 camera.position.set(9000,0,0);
 river.update(null,4);
 assert.equal(mesh.visible,false);
 let released=0;
 mesh.material.addEventListener('dispose',()=>released++);
 mesh.onRelease=()=>released++;
 river.dispose();river.dispose();river.update(null,5);
 assert.equal(released,2);
 assert.equal(opts.root.children.length,0);
 ring.geometry.dispose();ring.dispose();
});

test('M12 and M13 reference switches suppress channel construction',()=>{
 const previous=globalThis.location;
 try{
  for(const search of ['?scenery12=0','?scenery13=0']){
   globalThis.location={search};
   assert.equal(createBjorliRiver(options()),null);
  }
 }finally{
  if(previous===undefined)delete globalThis.location;
  else globalThis.location=previous;
 }
});

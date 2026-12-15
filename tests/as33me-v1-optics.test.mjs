import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {ShaderLib,Texture,DataUtils,HalfFloatType,Vector3,PerspectiveCamera,Group,Vector4,Matrix4} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {cockpitTemporal} from '../aircraft/as33-me/master-temporal.js';
import {views} from '../aircraft/as33-me/master-views.js';
import {decodeVisibility} from '../aircraft/as33-me/master-visibility.js';
import {prepareMaster} from '../aircraft/as33-me/master-flight.js';
import {createAS33MeDiscusReflection} from '../aircraft/as33-me/discus-finish.js';

const read=file=>readFileSync(new URL('../aircraft/as33-me/'+file,import.meta.url));
const glb=read('AS33-Me-electric-v1.glb');
const bytes=gunzipSync(read('master-visibility.bin'));

test('Me lightmap matches the flight GLB, with separate contact and canopy visibility in the recesses',()=>{
 const {header,map,vertices}=decodeVisibility(bytes);
 assert.equal(header.source,createHash('sha256').update(glb).digest('hex'));
 assert.equal(header.bounces,2);
 assert.equal(map.type,HalfFloatType);
 assert(vertices.some((value,i)=>i%2&&value>500));
 const [w,h]=header.size,occupied=new Uint8Array(w*h);
 for(const [part,[x,y,width,height,scale]] of Object.entries(header.planes)){
  assert(x>=0&&y>=0&&x+width<=w&&y+height<=h,part);
  for(let j=y;j<y+height;j++){
   const row=occupied.subarray(j*w+x,j*w+x+width);
   assert(!row.includes(1),part);row.fill(1);
  }
  if(['speed','mechanical','vario','lx9070','acd57','cu34-lcd'].includes(part)){
   const sample=(offset,channel)=>DataUtils.fromHalfFloat(map.image.data[4*((y+(height>>1))*w+x+(width>>1)+offset)+channel]);
   for(const channel of [0,1]){
    assert(sample(Math.round(width*.23),channel)>sample((width>>1)-3*scale,channel)+25/255,part);
   }
  }
 }
 assert.equal(Object.values(header.vertices).reduce((sum,[start,count])=>Math.max(sum,start+count),0),vertices.length/2);
 assert.throws(()=>decodeVisibility(bytes.subarray(0,65536)));
 map.dispose();
});

test('Me live LCDs, moving hands, seven coated covers and canopy compose with the shared reflection capture',async t=>{
 globalThis.self=globalThis;
 globalThis.createImageBitmap=async()=>({width:32,height:32});
 globalThis.document={createElement:()=>({getContext:()=>({})})};
 t.after(()=>{delete globalThis.self;delete globalThis.createImageBitmap;delete globalThis.document;});
 const glider=await new GLTFLoader().parseAsync(glb.buffer.slice(glb.byteOffset,glb.byteOffset+glb.byteLength),'');
 const reflection=new Texture(),visibility=decodeVisibility(bytes);
 const me=prepareMaster(glider,{reflection,visibility});
 const capture=createAS33MeDiscusReflection(me,null,null,[]);
 t.after(()=>{capture.dispose();me.dispose();reflection.dispose();});
 const parts=new Map();
 me.model.traverse(o=>{if(o.isMesh)parts.set(o.userData.name,o);});
 const mesh=name=>parts.get('R2 '+name);
 const compile=object=>{
  const m=object.material;
  const shader={...(m.isMeshBasicMaterial?ShaderLib.basic:ShaderLib.physical),uniforms:{}};
  m.onBeforeCompile(shader);
  return shader;
 };
 assert.equal(me.finish.version,'1.2');
 assert.equal(me.finish.visibility.planes,10);
 const carbon=mesh('Carbon instrument board');
 assert.ok(carbon.material.isMeshPhysicalMaterial);
 assert.ok(carbon.material.anisotropy>0&&carbon.material.clearcoat>0);
 assert.equal(carbon.material.map.repeat.x,8);
 assert.notEqual(carbon.material.aoMap,carbon.material.roughnessMap);
 assert.match(compile(carbon).fragmentShader,/material\.anisotropyT=tbn/);
 assert.equal(compile(carbon).uniforms.uMeAtlas.value,visibility.map);
 for(const side of ['port','starboard']){
  const seal=mesh('Sill welt '+side);
  assert(seal.receiveShadow&&seal.userData.foregroundCastsShadow);
  assert.equal(seal.geometry.attributes.meDaylight.count,seal.geometry.attributes.position.count);
 }
 const lining=[...parts].filter(([key])=>key?.startsWith('R2 Canopy lining / '));
 assert.equal(lining.length,2);
 for(const [,section] of lining){
  assert.equal(section.geometry.attributes.meDaylight.count,section.geometry.attributes.position.count);
  assert(section.userData.as33MeReflectionSurface);
 }
 assert(mesh('Toe board').geometry.attributes.normal.getZ(0)>.9);
 const wheel=compile(mesh('LX9070 volume wheel'));
 assert(wheel.uniforms.meCentre.value.isVector3);
 assert.match(wheel.fragmentShader,/float flute=/);
 assert.match(compile(mesh('Upholstery panel')).fragmentShader,/float pores=/);
 assert.match(compile(mesh('Right hand palm and crown')).fragmentShader,/float pores=/);
 assert.ok(me.finish.visibility.surfaces>600);
 for(const [face,hand] of [['speed','Airspeed hand'],['mechanical','Variometer hand']]){
  const shader=compile(mesh(face));
  assert(mesh(face).receiveShadow&&mesh(hand).userData.foregroundCastsShadow);
  assert.equal(shader.uniforms.uMePointer.value,mesh(hand).quaternion);
  assert.equal(shader.uniforms.uMeAtlas.value,visibility.map);
  assert(shader.uniforms.uMeRest.value.length()>.02);
 }
 for(const face of ['lx9070','acd57','cu34-lcd','vario']){
  const screen=mesh(face);
  assert(screen.material.map.isCanvasTexture&&!screen.material.toneMapped);
  assert.equal(compile(screen).uniforms.uMeAtlas.value,visibility.map);
 }
 // Capture the actual mirror camera, including world transforms, and check
 // the GLB's indexed propeller at full extension against all four edges.
 let cameraUpdates=0;
 const renderer={createMotorMirror(model,face){
  assert.equal(model,me.model);
  assert.equal(face,mesh('Silvered mirror'));
  return {update:cam=>{this.cam=cam;cameraUpdates++;},dispose(){}};
 }};
 me.pose(0,{electricDrive:{travel:12,phase:0,rpm:0}});
 me.model.updateMatrixWorld(true);
 me.mirror.update(renderer,null,1);
 me.mirror.update(renderer,null,12);
 const mirror=renderer.cam;
 assert.equal(cameraUpdates,1);
 assert(mesh('Silvered mirror').visible);
 mirror.updateMatrixWorld(true);
 const blades=[...parts].filter(([k])=>k?.startsWith('AS2F1-6 | fixed blade'));
 assert.equal(blades.length,2);
 const point=new Vector3();
 for(const [k,blade] of blades){
  const p=blade.geometry.attributes.position;
  for(let i=0;i<p.count;i++){
   point.fromBufferAttribute(p,i).applyMatrix4(blade.matrixWorld).project(mirror);
   assert(Math.abs(point.x)<.97&&Math.abs(point.y)<.97&&Math.abs(point.z)<1,k);
  }
 }
 me.pose(0,{electricDrive:{travel:0,phase:0,rpm:0}});
 const light=compile(mesh('lx9070')).uniforms.uMeLight.value;
 me.model.updateMatrixWorld(true);
 me.screenLighting(new Vector3(0,0,-1),2,1,1);
 const lit=light.clone();
 me.screenLighting(new Vector3(0,0,1),2,.4,1);
 assert.ok(lit.x>light.x&&lit.y>light.y);
 assert.equal(compile(mesh('acd57')).uniforms.uMeLight.value,light);
 assert.equal(compile(mesh('cu34-lcd')).uniforms.uMeOn.value,0);
 for(const key of ['Selector ferrule','Button cap','Toggle washer']){
  assert.match(compile(mesh(key)).fragmentShader,/float tool=/);
 }
 const lenses=[...parts.values()].filter(o=>o.userData.instrumentGlass);
 assert.equal(lenses.length,7);
 for(const lens of lenses){
  assert(lens.receiveShadow&&!lens.userData.foregroundCastsShadow);
  assert(lens.material.transparent&&!lens.material.depthWrite);
  assert.equal(lens.material.envMap,reflection);
  const shader=compile(lens);
  assert.match(shader.fragmentShader,/vec4 cockpit=sampleInstrumentInterior/);
  assert(shader.uniforms.uMeRadius.value.x>0);
 }
 assert(mesh('Glass | LX9070').material.specularIntensity<mesh('Glass | speed').material.specularIntensity);
 const guides=[...parts.values()].filter(o=>o.material.name==='Me | polycarbonate guide · clear');
 assert.equal(guides.length,9);
 for(const guide of guides){
  assert(guide.material.transparent&&!guide.material.depthWrite);
  assert(!guide.userData.foregroundCastsShadow);
  assert.equal(guide.material.envMap,reflection);
 }
 assert.equal(me.glass.length,3);
 for(const o of me.glass){
  assert.equal(o.material.transmission,1);
  assert(!o.userData.foregroundCastsShadow);
  assert.match(compile(o).fragmentShader,/vec4 cockpit=discusInteriorReflection/);
 }
});

test('Me forward and wide views keep the same pilot eye',()=>{
 assert.deepEqual(views.Pilot[0],views.Wide[0]);
 for(const [key,pitch,horizontal] of [['Pilot',-8,69],['Wide',-20,77]]){
  const [p,t,fov]=views[key];
  assert.equal(fov,horizontal);
  assert.ok(Math.abs(Math.atan2(t[1]-p[1],t[2]-p[2])*180/Math.PI-pitch)<.01);
 }
});

test('Me history follows a banked aircraft, invalidates on resize and restores the scene even if a draw throws',()=>{
 const history=cockpitTemporal(),root=new Group(),camera=new PerspectiveCamera(46,1.6,.035,80000);
 const saved={},quad={material:saved},renderer={setRenderTarget(){},render(){}};
 const original=camera.projectionMatrix.clone();
 let matrix,valid;
 const render=(width,expect)=>{
  root.updateMatrixWorld(true);
  camera.position.set(.1,.25,.3).applyMatrix4(root.matrixWorld);
  camera.quaternion.copy(root.quaternion);
  camera.updateMatrixWorld(true);
  history.opaque(camera,root,width,900,()=>{
   assert(!camera.projectionMatrix.equals(original));
   matrix=new Matrix4().multiplyMatrices(camera.matrixWorldInverse,root.matrixWorld).premultiply(camera.projectionMatrix);
  });
  assert(camera.projectionMatrix.equals(original));
  renderer.render=()=>{
   const u=quad.material.uniforms;
   valid=u.valid.value;
   if(expect){
    const point=new Vector4(.12,.26,-.42,1);
    const actual=point.clone().applyMatrix4(matrix).applyMatrix4(u.toPrevious.value);
    assert(actual.sub(point.applyMatrix4(expect)).length()<1e-6);
   }
  };
  history.resolve(renderer,quad,null,null,{},{});
  assert.equal(quad.material,saved);
  assert.equal(valid,!!expect);
  return matrix;
 };
 const prior=render(1440);
 root.position.set(1021,617,-2335);root.rotation.z=.67;
 render(1440,prior);
 render(1280);
 history.reset();render(1280);
 assert.throws(()=>history.opaque(camera,root,1280,900,()=>{throw Error('test failure');}));
 assert(camera.projectionMatrix.equals(original));
 history.dispose();
});

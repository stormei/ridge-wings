import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {InspectionCamera,InspectionFrame} from '../src/rendering/babylon/inspection.js';
import {Vector3,Matrix,Quaternion,Vector4} from '@babylonjs/core/Maths/math.vector.js';
import {InstrumentScreen} from '../aircraft/as33/display-surface.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {FromHalfFloat} from '@babylonjs/core/Misc/halfFloat.js';
import {aircraft,image,worldPoint} from './fixtures/as33.js';
import {cockpitTemporal} from '../aircraft/as33-me/master-temporal.js';
import {views} from '../aircraft/as33-me/master-views.js';
import {decodeVisibility} from '../aircraft/as33-me/master-visibility.js';
import {prepareMaster} from '../aircraft/as33-me/master-flight.js';
import {createAS33MeDiscusReflection} from '../aircraft/as33-me/discus-finish.js';

const read=file=>readFileSync(new URL('../aircraft/as33-me/'+file,import.meta.url));
const glb=read('AS33-Me-electric-v1.glb');
const bytes=gunzipSync(read('master-visibility.bin'));

test('Revision 15 retains separate dielectric finishes and liner seam occlusion',()=>{
 const input=JSON.parse(glb.toString('utf8',20,20+glb.readUInt32LE(12)));
 const material=name=>input.materials.find(m=>m.name==='R2 | '+name);
 const resin=material('Panel carbon | clear resin');
 const coat=resin.extensions.KHR_materials_clearcoat.clearcoatRoughnessFactor;
 assert.ok(Math.abs(coat-.208)<1e-6&&Math.abs(resin.extras.resinVariation-.164)<1e-6);
 const rough=name=>material(name).pbrMetallicRoughness.roughnessFactor;
 assert.ok(rough('Panel | knurled phenolic')<rough('LX9070 | painted surround'));
 assert.ok(rough('LX9070 | painted surround')<rough('Panel | powdercoat'));
 assert.ok(rough('Switchgear | ribbed polymer')<rough('Stick | switch elastomer'));
 const leather=material('Graphite leather');
 assert.ok(input.textures[leather.normalTexture.index]);
 assert.ok(input.textures[leather.pbrMetallicRoughness.metallicRoughnessTexture.index]);
 assert.notEqual(leather.normalTexture.index,leather.pbrMetallicRoughness.metallicRoughnessTexture.index);
 const liner=material('Tub | moulded slate');
 assert.ok(liner.occlusionTexture.strength>.45&&liner.occlusionTexture.strength<.7);
 assert.ok(liner.pbrMetallicRoughness.baseColorFactor[0]>liner.pbrMetallicRoughness.baseColorFactor[2]);
 for(const part of ['Tub | moulded slate','Panel | powdercoat','LX9070 | painted surround','Stick | black hide','Seat | tailored leather']){
  assert.equal(material(part).pbrMetallicRoughness.metallicFactor,0,part);
 }
 const hide=material('Stick | black hide').pbrMetallicRoughness;
 const seat=material('Seat | tailored leather').pbrMetallicRoughness;
 assert.ok(hide.metallicRoughnessTexture&&seat.metallicRoughnessTexture);
 assert.ok(hide.roughnessFactor<seat.roughnessFactor&&seat.roughnessFactor<=1);
 assert.ok(material('Switchgear | turned nickel').pbrMetallicRoughness.metallicFactor>.8);
});

test('Me lightmap matches the flight GLB, with separate contact and canopy visibility in the recesses',()=>{
 const {header,map,vertices,directions,bent}=decodeVisibility(bytes);
 assert.equal(bent.length,4*header.samples);
 let open=0,blocked=0;
 for(let i=0;i<bent.length;i+=4){
  const n=Math.hypot(bent[i]-128,bent[i+1]-128,bent[i+2]-128);
  assert.ok(n===0||Math.abs(n-127)<1);
  assert.ok(bent[i+3]>=128);
  if(n>0)open++;
  if(bent[i+3]<195)blocked++;
 }
 assert.ok(open>1000&&blocked>100);
 assert.equal(directions.length,2*header.samples);
 assert(directions.some(v=>v>20)&&directions.some(v=>v< -20));
 assert.throws(()=>decodeVisibility(bytes.subarray(0,-2)),/Invalid Me visibility/);
 assert.equal(header.source,createHash('sha256').update(glb).digest('hex'));
 assert.equal(header.bounces,2);
 assert.equal(map.type,Constants.TEXTURETYPE_HALF_FLOAT);
 assert(vertices.some((value,i)=>i%2&&value>500));
 const [w,h]=header.size,occupied=new Uint8Array(w*h);
 for(const [part,[x,y,width,height,scale]] of Object.entries(header.planes)){
  assert(x>=0&&y>=0&&x+width<=w&&y+height<=h,part);
  for(let j=y;j<y+height;j++){
   const row=occupied.subarray(j*w+x,j*w+x+width);
   assert(!row.includes(1),part);row.fill(1);
  }
  if(['speed','mechanical','vario','lx9070','acd57','cu34-lcd'].includes(part)){
   const sample=(offset,channel)=>FromHalfFloat(map.image.data[4*((y+(height>>1))*w+x+(width>>1)+offset)+channel]);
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
 const glider=await aircraft();
 const reflection=image(),visibility=decodeVisibility(bytes);
 const me=prepareMaster(glider,{reflection,visibility});
 const capture=createAS33MeDiscusReflection(me,null,null,[]);
 t.after(()=>{capture.dispose();me.dispose();reflection.dispose();});
 const parts=new Map();
 me.model.traverse(o=>{if(o.isMesh)parts.set(o.userData.name,o);});
 const mesh=name=>parts.get('R2 '+name);
 const compile=object=>{
  const m=object.material;
  const shader={vertexShader:'#include <begin_vertex>\n#include <project_vertex>',
   fragmentShader:['map_fragment','normal_fragment_maps','lights_physical_fragment','aomap_fragment','opaque_fragment'].map(k=>'#include <'+k+'>').join('\n'),uniforms:{}};
  m.onBeforeCompile(shader);
  return shader;
 };
 assert.equal(me.finish.version,'1.1');
 assert.equal(me.finish.revision,15);
 assert.equal(me.finish.visibility.planes,10);
 const carbon=mesh('Carbon instrument board');
 assert.ok(carbon.material.surface==='coated');
 assert.ok(carbon.material.anisotropy>.5&&carbon.material.clearcoat>.5);
 assert.ok(carbon.material.clearcoatRoughness>.12&&carbon.material.clearcoatRoughness<.22);
 assert.ok(Math.abs(carbon.material.userData.meFinish.variation-.164)<1e-6);
 assert.ok(compile(carbon).fragmentShader.includes('0.1640*(texelRoughness.b-.5)'));
 assert.equal(carbon.material.map.repeat.x,8);
 assert.notEqual(carbon.material.aoMap,carbon.material.roughnessMap);
 assert.match(compile(carbon).fragmentShader,/material\.anisotropyT=tbn/);
 assert.equal(compile(carbon).uniforms.uMeAtlas.value,visibility.map);
 for(const side of ['Port','Starboard']){
  const seal=mesh('Inner sill facing '+side);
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
 assert(wheel.uniforms.meCentre.value instanceof Vector3);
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
  assert(screen.material.map instanceof InstrumentScreen&&screen.material.unlit);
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
 const projection=mirror.view.multiply(mirror.projection);
 const blades=[...parts].filter(([k])=>k?.startsWith('AS2F1-6 | fixed blade'));
 assert.equal(blades.length,2);
 const point=new Vector3();
 for(const [k,blade] of blades){
  const p=blade.geometry.attributes.position;
  for(let i=0;i<p.count;i++){
   Vector3.TransformCoordinatesToRef(worldPoint(point,blade,p,i),projection,point);
   assert(Math.abs(point.x)<.97&&Math.abs(point.y)<.97&&Math.abs(point.z)<1,k);
  }
 }
 // Check that the capture ray turns opposite to the eye displacement
 // in the model's port-positive coordinates.
 const lean=x=>{
  const viewer=new InspectionCamera(110,1,.01,80);
  Vector3.TransformCoordinatesToRef(new Vector3(x,.81,-1.67),me.model.node.getWorldMatrix(),viewer.position);
  viewer.lookAt(mesh('Silvered mirror').node.getWorldMatrix().getTranslation());
  me.mirror.update(renderer,null,100*cameraUpdates+101,viewer);
  return Vector3.TransformNormal(mirror.forward,Matrix.Invert(me.model.node.getWorldMatrix())).normalize().x;
 };
 const port=lean(.085),starboard=lean(-.085);
 assert.equal(cameraUpdates,3);
 assert.ok(starboard-port>.075);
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
 const edges=[...parts.values()].filter(o=>o.material.name==='Me | polished acrylic edge · clear');
 assert.equal(edges.length,4);
 assert.ok(edges.every(o=>o.material.transparent&&o.material.userData.pathMetres===.003));
 assert.ok(guides.every(o=>o.material.userData.pathMetres===.005));
 assert.ok(edges[0].material.ior<guides[0].material.ior);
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

test('Me history follows a banked aircraft, invalidates on resize and never mutates the scene projection',t=>{
 const engine=new NullEngine({useHighPrecisionMatrix:true});t.after(()=>engine.dispose());
 const history=cockpitTemporal(),root=new InspectionFrame(),camera=new InspectionCamera(46,1.6,.035,80000);
 const original=camera.projection.clone(),shift=new Vector4();
 const render=(width,expect)=>{
  root.updateMatrixWorld();
  Vector3.TransformCoordinatesToRef(new Vector3(.1,.25,.3),root.world,camera.position);
  camera.quaternion.copyFrom(root.quaternion);
  camera.updateMatrixWorld();
  const previous=history.advance(camera,root,width,900,shift);
  assert(!history.projection.equals(original));
  assert(camera.projection.equals(original));
  assert.equal(history.valid,!!expect);
  history.valid=true;
  const matrix=root.world.multiply(camera.view).multiply(history.projection);
  if(expect){
   const point=new Vector4(.12,.26,-.42,1);
   const actual=Vector4.TransformCoordinates(point,matrix.multiply(previous));
   assert(actual.subtract(Vector4.TransformCoordinates(point,expect)).length()<1e-6);
  }
  return matrix;
 };
 const prior=render(1440);
 root.position.set(1021,617,-2335);
 Quaternion.RotationYawPitchRollToRef(0,0,.67,root.quaternion);
 render(1440,prior);
 render(1280);
 history.reset();render(1280);
 assert.throws(()=>history.advance(camera,null,1280,900,shift));
 assert(camera.projection.equals(original));
});

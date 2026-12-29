import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {PilotCamera} from '../src/rendering/babylon/flight-world.js';
import {FlightView} from '../src/rendering/babylon/camera.js';
import {Vector3 as BabylonVector} from '@babylonjs/core/Maths/math.vector.js';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as sample from './fixtures/render-source.mjs';
import {bayer,frameOffset,temporalShader} from '../src/rendering/babylon/cloud-temporal.js';
import {createCascadeRig,temporalSize} from '../src/rendering/babylon/cloud-resolve.js';
import {cockpitResolveWGSL} from '../src/rendering/babylon/as33-temporal.js';
import {makeMasterLens} from '../aircraft/as33-me/master-glass.js';
import {finishCabin} from '../aircraft/as33-me/master-finish.js';
import {createWingFlex} from '../src/aircraft/wing-flex.js';

test('Takram reconstruction visits each subpixel once at every raster size',()=>{
 const visited=new Set();
 for(let f=0;f<16;f++){
  const [x,y]=frameOffset(f);
  assert.equal(bayer[y*4+x],f);
  assert.deepEqual(frameOffset(f+16),[x,y]);
  visited.add(x+4*y);
 }
 assert.equal(visited.size,16);
 assert.deepEqual(frameOffset(1),[2,2]);
 assert.deepEqual(frameOffset(2),[2,0]);
 const size=temporalSize(1441,901,'medium',true);
 assert.deepEqual(size,{width:181,height:113,factor:4,output:{width:721,height:451}});
 assert.deepEqual(temporalSize(1440,897,'low',true),
  {width:123,height:77,factor:4,output:{width:490,height:305}});
 assert.deepEqual(temporalSize(1441,901,'medium',false).output,{width:721,height:451});
});

test('Bjorli cascades split in eye space and snap to light texels under movement',t=>{
 const engine=new NullEngine({useHighPrecisionMatrix:true});
 t.after(()=>engine.dispose());
 const view=new FlightView();
 const rig=createCascadeRig();
 const cam=new PilotCamera(63,1.6,.035,80000);
 cam.position.set(1500,950,-840);
 sample.xyz(cam,.35,.7,-.22);
 cam.updateMatrixWorld();
 const sun=new Vector3(.6,.7,.1).normalize();
 rig.update(view.sync(cam),sun,50000);
 const [near,far]=rig.cascades;
 assert.equal(rig.far,30000);
 assert.equal(rig.mapSize.x,256);
 assert.equal(near.interval.y,far.interval.x);
 assert.equal(far.interval.y,1);
 const expected=.35*(cam.near+rig.far)/2+.65*Math.sqrt(cam.near*rig.far);
 assert.ok(Math.abs(near.interval.y*rig.far-expected)<1e-7);
 const world=new BabylonVector(500,100,-4000);
 const transform=BabylonVector.TransformCoordinates;
 for(const c of rig.cascades){
  assert.ok(BabylonVector.Distance(transform(transform(world,c.matrix),c.inverseMatrix),world)<1e-7);
 }
 const before=near.matrix.clone();
 cam.position.x+=.0001;
 cam.updateMatrixWorld();
 rig.update(view.sync(cam),sun,50000);
 const a=transform(world,before),b=transform(world,near.matrix);
 assert.ok(Math.hypot(a.x-b.x,a.y-b.y)<1e-7);
});

test('shadow reconstruction confines all history reads to one cascade',()=>{
 const shadow=temporalShader(true),cloud=temporalShader();
 assert.match(shadow,/coord.x\/256/);
 assert.match(shadow,/clamp\(prev,lo\+halfTexel,hi-halfTexel\)/);
 assert.match(shadow,/n=9.0/);
 assert.match(cloud,/n=5.0/);
 assert.match(cloud,/motion.x\*current.a/);
 assert.match(cloud,/previousRange/);
 assert.match(cloud,/let oldDepth=past\/max/);
 assert.match(cloud,/fragData1=vec4f\(range,0\.,0\.,0\.\)/);
 assert.doesNotMatch(cloud,/motion\.w|shaftSum|currentMotionSampler/);
 assert.match(cockpitResolveWGSL,/metres>2.05/);
 assert.match(cockpitResolveWGSL,/abs\(h.a-clip.w\*metres\)/);
});

test('AS 33 Me material bindings retain dimensions and aircraft-space flex transforms',()=>{
 const group=sample.branch(),mesh=sample.part(sample.box(.05,.07,.002),sample.surface());
 mesh.name='Port_wing';mesh.position.x=-4;
 group.attach(mesh);
 const lens=makeMasterLens(mesh,'compass',null);
 assert.equal(lens.userData.meLens.sag,.072);
 assert.ok(Math.abs(lens.userData.meLens.size.y-.07)<1e-6);
 mesh.material.name='R2 | Graphite leather';
 finishCabin(group);
 assert.equal(mesh.material.userData.meFinish.kind,'leather');
 const initial=mesh.material;
 const flex=createWingFlex(group,{span:9,branch:/Port_wing/,shaderDeformation:true});
 flex.update(.05,{load:2});
 const u=mesh.material.userData.wingFlex;
 assert.equal(u.flexTips.value.x,flex.state.left);
 assert.equal(u.flexSpan.value,9);
 assert.ok(u.flexToModel.value.clone().multiply(u.flexToLocal.value).isIdentity());
 flex.dispose();
 assert.equal(mesh.material,initial);
});

test('Bjorli caps cinematic clouds at half size and retains a complete Bayer grid',()=>{
 assert.deepEqual(temporalSize(1056,660,'cinematic',true,true),
  {width:132,height:83,factor:4,output:{width:528,height:330}});
 assert.ok(temporalSize(1056,660,'cinematic',true).width>132);
 assert.deepEqual(temporalSize(1056,660,'low',true,true),temporalSize(1056,660,'low',true));
});

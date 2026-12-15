import test from 'node:test';
import assert from 'node:assert/strict';
import {PerspectiveCamera, OrthographicCamera, Vector3} from 'three';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {Vector3 as BabylonVector} from '@babylonjs/core/Maths/math.vector.js';
import {FlightCamera,reverseProjection} from '../src/rendering/babylon/camera.js';

function close(actual,expected,epsilon=1e-6) {
  assert.ok(Math.abs(actual-expected)<epsilon,`${actual} differs from ${expected}`);
}

test('The AS 33 Me near plane and distant terrain occupy the full reversed depth interval',()=>{
  for (const source of [new PerspectiveCamera(69,16/9,.035,80000),new OrthographicCamera(-12,12,8,-8,.01,300)]) {
    const projection=reverseProjection(source.projectionMatrix.elements,new Float32Array(16));
    const depth=z=>(projection[14]-z*projection[10])/(projection[15]-z*projection[11]);
    close(depth(source.near),1);
    close(depth(source.far),0);
    assert.ok(depth(2)>depth(25)&&depth(25)>depth(200));
    if(source.isPerspectiveCamera)assert.ok(depth(79000)>0);
  }
});

test('Babylon matches picking and the aircraft sight line through bank and head rotation',t=>{
  const engine=new NullEngine({useHighPrecisionMatrix:true});
  t.after(()=>engine.dispose());
  const scene=new Scene(engine);
  scene.useRightHandedSystem=true;
  const camera=new FlightCamera(scene);
  const source=new PerspectiveCamera(44.4,16/9,.035,80000);
  source.setViewOffset(1920,1080,35,20,1820,1000);
  source.position.set(4756.3,917.4,-1352.5);
  for(const roll of [0,.66,-1.2]){
    source.rotation.set(.11,2.01,roll,'YXZ');
    camera.sync(source);
    const point=new Vector3(.15,-.08,-.62).applyMatrix4(source.matrixWorld);
    const expected=point.clone().project(source);
    const actual=BabylonVector.TransformCoordinates(new BabylonVector(...point.toArray()),camera.getViewMatrix().multiply(camera.getProjectionMatrix()));
    close(actual.x,expected.x);
    close(actual.y,expected.y);
    close(actual.z,(1-expected.z)/2);
  }
});

test('Local cockpit and absolute scenery cameras stay aligned across origin and view changes',t=>{
  const engine=new NullEngine({useHighPrecisionMatrix:true});
  t.after(()=>engine.dispose());
  const scene=new Scene(engine);
  scene.useRightHandedSystem=true;
  const cabin=new FlightCamera(scene),world=new FlightCamera(scene);
  const source=new PerspectiveCamera(57,1.6,.01,80000);
  source.rotation.set(.12,1.8,-.4,'YXZ');
  for(const origin of [new BabylonVector(40796,1325,-23005),BabylonVector.Zero(),new BabylonVector(-17246,1912,31744)]){
    source.position.set(origin.x+.01,origin.y+.63,origin.z-1.27);
    cabin.sync(source,origin);
    world.sync(source);
    const point=new Vector3(-.03,.11,-.52).applyMatrix4(source.matrixWorld);
    const absolute=new BabylonVector(...point.toArray());
    const project=(camera,p)=>BabylonVector.TransformCoordinates(p,camera.getViewMatrix().multiply(camera.getProjectionMatrix()));
    const a=project(cabin,absolute.subtract(origin)),b=project(world,absolute);
    close(a.x,b.x,1e-8);
    close(a.y,b.y,1e-8);
    close(a.z,b.z,1e-8);
    close(cabin.position.y,.63);
    close(world.position.y,source.position.y);
  }
});

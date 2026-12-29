// The cloud lab needs the same HDR output and timing as a flight, without
// aircraft, terrain or the simulator's source scene.
import {Scene} from '@babylonjs/core/scene.js';
import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {SceneInstrumentation} from '@babylonjs/core/Instrumentation/sceneInstrumentation.js';
import {withFlightEngine} from './flight-engine.js';
import {flightPolicy} from './flight-policy.js';
import {CloudView,FlightCamera} from './camera.js';
import {installFlightOutput} from './flight-output.js';
import {createSunOptics} from './sun-optics.js';
import {createFlightPassProfile} from './flight-pass-profile.js';
import {loadBabylonSky} from './sky.js';

export function createCloudPreview(canvas){
 const policy=flightPolicy(null,new URLSearchParams(location.search));
 return withFlightEngine(canvas,policy,async engine=>{
  if(engine.getCaps().timerQuery)engine.enableGPUTimingMeasurements=true;
  const scene=new Scene(engine);
  scene.useRightHandedSystem=true;
  scene.skipPointerMovePicking=true;
  scene.clearColor.set(.53,.71,.84,1);
  const camera=scene.activeCamera=new FlightCamera(scene);
  const view=new CloudView(),up=Vector3.Up();
  Object.assign(view,{near:.3,far:120000,fov:44,orthographic:false});
  const profile=scene.flightProfile=createFlightPassProfile(canvas);
  const instrumentation=new SceneInstrumentation(scene);
  const optics=createSunOptics();
  installFlightOutput(camera,scene.imageProcessingConfiguration,true,optics);
  const sky=await loadBabylonSky(scene,{localBudget:true});
  let frame=0,width=0,height=0;
  function render(eye,target,sun,w,h){
   if(w!==width||h!==height){
    width=w;height=h;
    engine.setSize(w,h);
    view.aspect=w/h;
    Matrix.PerspectiveFovRHToRef(view.fov*Math.PI/180,view.aspect,view.near,view.far,view.projection,true,false);
    view.projection.invertToRef(view.inverseProjection);
   }
   profile.begin(++frame);
   view.position.copyFrom(eye);
   target.subtractToRef(eye,view.forward).normalize();
   Matrix.LookAtRHToRef(eye,target,up,view.view);
   view.view.invertToRef(view.world);
   camera.syncCloudView(view);
   optics?.update(view,sun,false,true);
   sky.prepareFrame(view);
   engine.beginFrame();
   try{
    profile.targets(scene);
    scene.render(false);
   }finally{
    engine.endFrame();
    profile.finish(instrumentation.drawCallsCounter.current,0);
   }
  }
  return {sky,render,dispose(){
   sky.dispose();instrumentation.dispose();scene.dispose();engine.dispose();
  }};
 });
}

import {Scene} from '@babylonjs/core/scene.js';
import {ArcRotateCamera} from '@babylonjs/core/Cameras/arcRotateCamera.js';
import {DirectionalLight} from '@babylonjs/core/Lights/directionalLight.js';
import {HemisphericLight} from '@babylonjs/core/Lights/hemisphericLight.js';
import {Vector3,Matrix} from '@babylonjs/core/Maths/math.vector.js';
import {withFlightEngine} from '../src/rendering/babylon/flight-engine.js';
import {createMaterialLibrary} from '../src/rendering/babylon/materials.js';
import {createAirfieldLayer} from '../src/rendering/babylon/airfield.js';
import {attachGround,GroundPart,groundStyle,plane} from '../src/scenery/airfield/ground.js';

export async function preview(eye,target,populate){
 const canvas=document.body.appendChild(document.createElement('canvas'));
 canvas.style.cssText='width:100vw;height:100vh;display:block;touch-action:none';
 await withFlightEngine(canvas,{},engine=>{
  const scene=new Scene(engine);
  scene.useRightHandedSystem=true;
  scene.clearColor.set(.56,.69,.78,1);
  const camera=new ArcRotateCamera('Orbit',0,1,100,new Vector3(...target),scene);
  camera.setPosition(new Vector3(...eye));
  camera.minZ=.1;camera.wheelDeltaPercentage=.08;camera.attachControl(canvas,true);
  new DirectionalLight('Sun',new Vector3(.5,-1,-.6).normalize(),scene).intensity=2.5;
  new HemisphericLight('Sky',Vector3.Up(),scene).intensity=1.5;
  const owner={matrixWorld:{elements:Matrix.Identity().m}};
  const ground=attachGround(owner,new GroundPart(plane(320,320),groundStyle({color:0x768668})));
  ground.rotation.x=-Math.PI/2;ground.position.y=-.4;
  populate(owner,ground);
  const layer=createAirfieldLayer({scene,materials:createMaterialLibrary(scene),frustum:{intersectsSphere:()=>true}});
  const view={layers:{mask:1}};
  engine.resize();
  window.addEventListener('resize',()=>engine.resize());
  engine.runRenderLoop(()=>{
   layer.begin();
   layer.submit(owner,view);
   if(owner.buildingParts)layer.submit(owner,view,owner.buildingParts);
   if(owner.transportParts)layer.submit(owner,view,owner.transportParts);
   scene.render();
  });
 });
}

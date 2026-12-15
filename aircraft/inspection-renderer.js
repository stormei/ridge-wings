import {createFlightRenderer} from '../src/rendering/babylon/renderer.js';
import {HDRCubeTexture} from '@babylonjs/core/Materials/Textures/hdrCubeTexture.js';
import '@babylonjs/core/Materials/Textures/baseTexture.polynomial.js';

const daylight=new URL('./as33-me/lighting/lythwood_field_1k.hdr',import.meta.url).href;

export async function createInspectionRenderer(canvas, maxRatio=2) {
  try {
    const renderer=await createFlightRenderer({canvas});
    renderer.setPixelRatio(Math.min(devicePixelRatio,maxRatio));
    addEventListener('pagehide',()=>renderer.dispose(),{once:true});
    // The existing inspection panorama has a bright overcast sky. Reserve
    // most of the diffuse illumination for the adjustable key and fill.
    const scene=renderer.scene;
    scene.environmentIntensity=.24;
    scene.environmentTexture=new HDRCubeTexture(daylight,scene,128,false,true,false,true,null,()=>{
      if(!renderer.disposed)scene.environmentTexture=null;
    });
    return renderer;
  } catch(error) {
    const status=document.querySelector('#status,[role="status"]')??document.body.appendChild(document.createElement('p'));
    status.hidden=false;
    status.style.display='block';
    status.textContent=error.message;
    throw error;
  }
}

// The planner and pilot editor redraw on input. After a view change, draw
// again once the newly visible materials have finished compiling on WebGPU.
export function inspectionDraw(renderer,scene,camera) {
  let pending=false;
  function draw() {
    if(renderer.disposed)return;
    renderer.render(scene,camera);
    if(pending||renderer.scene.isReady())return;
    pending=true;
    renderer.scene.executeWhenReady(()=>{
      pending=false;
      if(!renderer.disposed)renderer.render(scene,camera);
    });
  }
  return draw;
}

export function setInspectionLight(renderer, direction, power, ambient, colour) {
  renderer.sun.direction.set(-direction[0],-direction[1],-direction[2]).normalize();
  renderer.sun.intensity=power;
  renderer.fill.intensity=ambient*(renderer.scene.environmentTexture ? .78 : 1);
  if(colour)renderer.sun.diffuse.copyFrom(colour);
}

export function bindInspectionLighting(renderer,draw) {
  const lighting=document.querySelector('#lighting');
  for(const option of lighting.options)option.disabled=false;
  lighting.value='outdoor';
  lighting.onchange=()=>{
    switch(lighting.value) {
      case 'studio': setInspectionLight(renderer,[1,2,1],1.1,1.9);break;
      case 'grazing': setInspectionLight(renderer,[-3,1.5,-3.2],2.9,1.1);break;
      default: setInspectionLight(renderer,[2.2,4,-3.2],2.4,1.45);
    }
    draw();
  };
  lighting.onchange();
}

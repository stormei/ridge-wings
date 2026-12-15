import {Vector2,WebGLRenderTarget,HalfFloatType} from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {GTAOPass} from 'three/addons/postprocessing/GTAOPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';

// Short-range contact shading follows animated controls and camera movement.
// Transparent optical covers must not become opaque blockers in the depth pass.
class CockpitContactPass extends GTAOPass{
 _overrideVisibility(){
  super._overrideVisibility();
  this.scene.traverse(object=>{
   if(!object.isMesh||!object.visible)return;
   if([].concat(object.material).every(m=>m.transparent||m.transmission>0)){
    object.visible=false;this._visibilityCache.push(object);
   }
  });
 }
}
export function createAS33ContactLighting(renderer,scene,camera){
 const size=renderer.getSize(new Vector2()),ratio=renderer.getPixelRatio();
 const target=new WebGLRenderTarget(Math.max(1,size.x*ratio),Math.max(1,size.y*ratio),{type:HalfFloatType,samples:4});
 const composer=new EffectComposer(renderer,target);
 composer.addPass(new RenderPass(scene,camera));
 const contact=new CockpitContactPass(scene,camera,1,1,undefined,
  {radius:.075,thickness:.045,distanceExponent:1.4,distanceFallOff:1,scale:.75,samples:16},
  {radius:3,lumaPhi:8,depthPhi:3,normalPhi:4,samples:16});
 contact.blendIntensity=.65;composer.addPass(contact);composer.addPass(new OutputPass());
 return {
  setSize(width,height){composer.setSize(width,height);},
  render(enabled=true){contact.enabled=enabled;composer.render();},
  dispose(){for(const pass of composer.passes)pass.dispose?.();composer.dispose();}
 };
}

import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {RenderTargetTexture} from '@babylonjs/core/Materials/Textures/renderTargetTexture.js';
import {createGeometryLibrary} from '../../src/rendering/babylon/geometry.js';
export function captureFixture(t,scene){
 if(!scene){
  const engine=new NullEngine();
  scene=new Scene(engine);scene.useRightHandedSystem=true;
  t.after(()=>engine.dispose());
 }
 const cache=new Map();
 const renderer={scene,geometry:createGeometryLibrary(scene),materials:{get(source){
  if(!cache.has(source))cache.set(source,new StandardMaterial(source.name,scene));
  return cache.get(source);
 }},renders:[],render(){}};
 t.mock.method(RenderTargetTexture.prototype,"createDepthStencilTexture",function(){this.metadata={depthRequested:true};});
 t.mock.method(RenderTargetTexture.prototype,'render',function(){
  renderer.renders.push(this);
  renderer.render(this);
 });
 return renderer;
}

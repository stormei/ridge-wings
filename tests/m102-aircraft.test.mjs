import assert from 'node:assert/strict';
import test from 'node:test';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {Texture} from '@babylonjs/core/Materials/Textures/texture.js';
import {RawTexture} from '@babylonjs/core/Materials/Textures/rawTexture.js';
import {textureLibrary} from '../src/rendering/babylon/texture-library.js';
import {createArcusCarbonPanel} from '../src/aircraft/arcus/arcus-carbon-panel.js';
import {createArcusCrewDetail} from '../src/aircraft/arcus/arcus-crew-detail.js';
import {createArcusInteriorTile} from '../src/aircraft/arcus/arcus-interior-tile.js';
import {createArcusAsiPaint} from '../src/aircraft/arcus/arcus-asi-paint.js';
import {createAsk21VinylTexture} from '../src/aircraft/ask21/ask21-vinyl-texture.js';
import {createDiscusDisplays} from '../src/aircraft/discus/discus2b-displays.js';

test('packed cockpit detail shares a Babylon texture per scene with the authored sampler',()=>{
 const engine=new NullEngine(),scene=new Scene(engine),library=textureLibrary(scene);
 try{
  for(const [factory,anisotropy] of [[createArcusCarbonPanel,4],[createArcusCrewDetail,2],[createArcusInteriorTile,4],[createArcusAsiPaint,4],[createAsk21VinylTexture,1]]){
   const field=factory(),texture=library.get(field);
   assert(texture instanceof RawTexture);
   assert.equal(library.get(field),texture);
   assert.equal(texture.gammaSpace,false);
   assert.equal(texture.anisotropicFilteringLevel,anisotropy);
   assert.equal(texture.samplingMode,Texture.TRILINEAR_SAMPLINGMODE);
   assert.equal(texture.wrapU,factory===createArcusInteriorTile?Texture.CLAMP_ADDRESSMODE:Texture.WRAP_ADDRESSMODE);
   assert.equal(texture.wrapV,texture.wrapU);
   assert.equal(texture.getInternalTexture().generateMipMaps,true);
   let freed=0;texture.onDisposeObservable.add(()=>freed++);
   field.dispose();field.dispose();assert.equal(freed,1);
  }
 }finally{library.dispose();engine.dispose();}
});

test('Discus display updates one unflipped canvas at 4 Hz and restores both original maps',()=>{
 const engine=new NullEngine(),scene=new Scene(engine),library=textureLibrary(scene);
 const original={image:{width:400,height:100}},emissive={},material={name:'Traffic head | printed legends',map:original,emissiveMap:emissive};
 const canvas={getContext:()=>({scale(){},fillText(){},fillRect(){}})};
 const previous=globalThis.document;
 globalThis.document={createElement:()=>canvas};
 try{
  const uploads=[];
  engine.updateDynamicTexture=(target,image,flip)=>uploads.push([target,image,flip]);
  const display=createDiscusDisplays({traverse:visit=>visit({material})});
  display.update(0,{});
  const texture=library.get(material.map);
  assert.equal(material.map,material.emissiveMap);
  assert.equal(texture.getInternalTexture()._useSRGBBuffer,true);
  assert.equal(texture.gammaSpace,false); // avoid a second conversion in the shader
  assert.equal(canvas.height,128);
  display.update(249,{});assert.equal(library.get(material.map),texture);assert.equal(uploads.length,1);
  display.update(250,{});assert.equal(library.get(material.map),texture);assert.equal(uploads.length,2);
  for(const [target,image,flip] of uploads){
   assert.equal(target,texture.getInternalTexture());assert.equal(image,canvas);assert.equal(flip,false);
  }
  display.dispose();assert.equal(material.map,original);assert.equal(material.emissiveMap,emissive);
  assert.equal(texture.getInternalTexture(),null);
 }finally{
  if(previous===undefined)delete globalThis.document;else globalThis.document=previous;
  library.dispose();engine.dispose();
 }
});

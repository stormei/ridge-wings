import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {forestMaterials} from '../src/scenery/vegetation/foliage.js';
import {loadTakramAssets} from '../src/rendering/babylon/takram.js';
import {createBabylonSky} from '../src/rendering/babylon/sky.js';
import {createForestShader} from '../src/rendering/babylon/flight-shaders.js';

test('forest indirect light uses resident inputs across visible tiers and skips shadow decals',async t=>{
 const engine=new NullEngine(),scene=new Scene(engine);
 t.after(()=>engine.dispose());
 engine.createRawTexture3D=(data,w,h,d,...args)=>engine.createRawTexture(data,w,h*d,...args);
 const assets=await loadTakramAssets(async url=>{
  const bytes=await readFile(url);
  return bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
 });
 createBabylonSky(scene,assets,{localBudget:true});
 for(const cinematicTrees of [true,false])for(const botanical of [true,false]){
  for(const source of forestMaterials({cinematicTrees}).materials){
   source.userData.botanical=botanical;
   const f=createForestShader(scene,source,x=>x).material.shaderPath.fragmentSource;
   const visible=source.forestLevel!==4;
   assert.equal(f.includes('let groundReturn=clamp(stand'),visible);
   assert.equal(f.includes('let canopyReturn=closure*lower*sheltered*uniforms.forestDaylight.y*daylight'),visible);
   assert.equal(f.includes('let intercepted=(1.-incidentBranch)*leafWeight*cloudLight*slopeLight*daylight'),visible&&botanical);
   if(visible){
    assert.ok(f.includes('.45*cloudLight*floorProjection'));
    assert.ok(f.includes('let skyLobe=1.+treeSurface*(.12+.34*n.y)'));
    assert.equal(f.includes('let shelteredSky=(1.-ao)*(1.-litShoulder)*resolvedCrown*.48'),!f.includes('let skyAccess='));
    assert.doesNotMatch(f,/pigment\*\(1\.-\.13\*shelter/);
    assert.match(f,/let slopeLight=.*\*crownBeam;/);
    assert.ok(f.includes(source.forestLevel<2?'let facingSun=dot(outward,':'let facingSun=dot(n.xz,'));
   }else{
    assert.match(f,/let core=exp\(-radial\*165\.\);/);
    assert.match(f,/1\.-smoothstep\(40\.,112\.,input.shade.w\)/);
   }
   if(visible)assert.doesNotMatch(f.slice(f.indexOf('let canopyReturn='),f.indexOf('if (uniforms.debugLod')), /textureSample/);
  }
 }
});

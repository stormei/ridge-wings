import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {createBabylonSky} from '../src/rendering/babylon/sky.js';
import {loadTakramAssets} from '../src/rendering/babylon/takram.js';
import {createForestShader} from '../src/rendering/babylon/flight-shaders.js';
import {forestMaterials} from '../src/scenery/vegetation/foliage.js';
import {coniferResponse} from '../src/rendering/babylon/bjorli-forest.js';

test('standard ENLB sky supplies conifer light between the stand grades and cloud pass',async t=>{
  const engine=new NullEngine();
  engine.createRawTexture3D=(data,w,h,d,...rest)=>engine.createRawTexture(data,w,h*d,...rest);
  const scene=new Scene(engine);
  const assets=await loadTakramAssets(async url=>new Uint8Array(await readFile(url)).buffer);
  const sky=createBabylonSky(scene,assets,{localBudget:true,terrainShadows:true});
  t.after(()=>{sky.dispose();scene.dispose();engine.dispose();});
  const {materials}=forestMaterials({location:{icao:'ENLB'}});
  for(const source of materials){
    const level=source.forestLevel;
    function fragment(te3Forest){
      Object.assign(source.userData,{te3Forest,bjorliForest:true,forestRealism:true,closeFlora:level===0});
      return createForestShader(scene,source,x=>x).material.shaderPath.fragmentSource;
    }
    const previous=fragment(false),next=fragment(true);
    if(level===4){assert.equal(next,previous);continue;}
    const response=coniferResponse(level<2);
    assert.ok(next.includes(response));
    assert.equal(next.replace(response,''),previous);
    assert.ok(next.includes('let cohort=')&&next.indexOf('let cohort=')<next.indexOf(response));
    assert.ok(next.indexOf(response)<next.indexOf('rgb=cloudShadeColour'));
    assert.match(response,/if\(kind<2 && max\(abs\(input.stand.x\),abs\(input.stand.y\)\)<500\./);
    assert.match(response,/smoothstep\(452\.,500\./);
    assert.match(response,/irradiance-skyFill\*\(1\.-needleShare\)/);
    assert.equal(response.includes('layer<.5'),level<2);
    assert.equal(response.includes('1.-standWeight'),level>=2);
    assert.doesNotMatch(response,/textureSample|textureLoad|uniform /);
  }
});

test('the linear luminance blend preserves ordering, night and highlights',()=>{
  // The dot product of an RGB blend equals the blend of its luminances.
  // Sweep the exact scalar response for fixed material/light references.
  assert.match(coniferResponse(true),/\.88\*deficitM3\/\(deficitM3\+\.16\*dot\(returnM3,lumaM3\)\+\.0001\)/);
  for(const reference of [0,.001,.01,.05,.2])for(const site of [.25,1]){
    let previous=-1;
    for(let step=0;step<=4096;step++){
      const y=step/8192,deficit=Math.max(0,reference-y);
      const gain=.88*deficit/(deficit+.16*reference+.0001);
      const result=y+(reference-y)*site*gain;
      assert.ok(result>previous&&result>=y&&result<=Math.max(reference,y));
      if(y>=reference)assert.equal(result,y);
      previous=result;
    }
  }
});

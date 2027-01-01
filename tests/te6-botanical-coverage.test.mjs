import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {inflateSync} from 'node:zlib';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {crownTile,crownCutoff} from '../src/scenery/vegetation/crown-atlas.js';

globalThis.location={search:'?location=bjorli&terrainV2=1&terrainM2=1&terrainM3=1&terrainM4=1&terrainM5=1&terrainM6=1'};
const {createForestShader}=await import('../src/rendering/babylon/flight-shaders.js');
const {forestMaterials}=await import('../src/scenery/vegetation/foliage.js');

test('botanical occlusion guards preserve the atlas cutoff and derivative order',t=>{
 const engine=new NullEngine(),scene=new Scene(engine);
 t.after(()=>{scene.dispose();engine.dispose();});
 for(const cinematicTrees of [false,true]){
  const {materials}=forestMaterials({location:{icao:'ENLB'},cinematicTrees});
  for(const source of materials){
   const level=source.forestLevel;
   Object.assign(source.userData,{botanical:true,bjorliForest:true,te3Forest:true});
   const f=createForestShader(scene,source,x=>x).material.shaderPath.fragmentSource;
   if(cinematicTrees&&level===0){
    const fade=f.indexOf('let grain =');
    assert.ok(f.indexOf('nearDy=dpdy(uv)')>0&&f.indexOf('nearDy=dpdy(uv)')<fade);
    assert.ok(fade<f.indexOf('let fissure=textureSampleGrad('));
    assert.ok(f.includes('else if(layer<1.5&&kind>=2)'));
    assert.ok(f.indexOf('seed<.92')<f.indexOf('let surface=standColour('));
    assert.equal(f.match(/let grain =/g).length,1);
   }
   if(level===2&&cinematicTrees){
    assert.ok(f.includes('if(sideWeight<1.){front=textureSampleLevel('));
    assert.ok(f.includes('if(sideWeight>0.){sideDepth=textureSampleLevel('));
   }
   if(level===1){
    assert.ok(f.includes('if(clump<.1449){discard;}'));
    assert.ok(f.includes('if(clump<.145+.21*gaps){discard;}'));
    if(cinematicTrees){
     const fade=f.indexOf('let grain =');
     assert.ok(f.indexOf('fineDy=dpdy(fineUV)')>0&&f.indexOf('fineDy=dpdy(fineUV)')<fade);
     assert.ok(fade<f.indexOf('let pattern=textureSampleGrad('));
     assert.ok(f.includes('if(layer>=.5&&layer<2.5)'));
    }
   }
   if(level===2||level===3){
    const cutoff=cinematicTrees?crownCutoff:'coverageCut';
    assert.ok(f.includes('if(1.-firstWeight*(1.-tree.a)<'+cutoff+'-.0001){discard;}'));
    assert.ok(f.includes('if (tree.a<'+cutoff+') {discard;}'));
    assert.ok(f.indexOf('let firstWeight=')<f.indexOf('let second=textureSampleLevel('));
    assert.equal(f.includes('max(rowBlend,1.-rowBlend)*(1.-sideWeight)'),cinematicTrees);
   }else assert.ok(!f.includes('let firstWeight='));
  }
 }
});

test('even a completely opaque remaining view cannot restore an early rejected pixel',()=>{
 for(const cutoff of [.215,.3,.4,crownCutoff])for(let i=0;i<=100;i++){
  const blend=i/100;
  for(let j=0;j<=20;j++){
   const side=j/20;
   for(let byte=0;byte<=255;byte++){
    const a=byte/255;
    const firstWeight=Math.max(blend,1-blend)*(1-side);
    if(1-firstWeight*(1-a)>=cutoff-.0001)continue;
    const front=blend>.5?(1-blend)+blend*a:(1-blend)*a+blend;
    assert.ok(front*(1-side)+side<cutoff);
   }
  }
 }
});

test('standard low-angle crown fixture skips secondary lookups without losing covered pixels',t=>{
 const atlas=inflateSync(readFileSync('public/vegetation/botanical-crowns.bin'));
 const width=8*crownTile;
 let attempts=0,skips=0,visible=0;
 // First two views, 10% elevation blend, all standard forms. These are
 // individual filtered texel footprints, not a GPU frame time model.
 for(let form=0;form<4;form++)for(let kind=0;kind<5;kind++){
  for(let y=8;y<88;y+=4)for(let x=8;x<88;x+=4){
   const base=((4*form*crownTile+y)*width+kind*crownTile+x)*4+3;
   let a=0,b=0;
   for(let dy=0;dy<4;dy++)for(let dx=0;dx<4;dx++){
    const i=base+(dy*width+dx)*4;
    a+=atlas[i];b+=atlas[i+crownTile*width*4];
   }
   a/=16*255;b/=16*255;
   attempts++;
   const pass=.9*a+.1*b>=.215;
   if(pass)visible++;
   if(1-.9*(1-a)<.215-.0001){
    assert.ok(!pass);
    skips++;
   }
  }
 }
 t.diagnostic(JSON.stringify({attempts,skips,visible}));
 assert.ok(visible>0&&skips>0);
});

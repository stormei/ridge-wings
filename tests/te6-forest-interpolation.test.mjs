import test from 'node:test';
import assert from 'node:assert/strict';
import {inflateSync} from 'node:zlib';
import {readFileSync} from 'node:fs';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {crownTile,crownCutoff} from '../src/scenery/vegetation/crown-atlas.js';

globalThis.location={search:'?location=molde'};
const {createForestShader}=await import('../src/rendering/babylon/flight-shaders.js');
const {forestMaterials}=await import('../src/scenery/vegetation/foliage.js');

test('stem metadata stays flat while mesh arm coordinates and normals interpolate',t=>{
 const engine=new NullEngine(),scene=new Scene(engine);
 t.after(()=>{scene.dispose();engine.dispose();});
 for(const cinematicTrees of [false,true]){
  const {materials}=forestMaterials({location:{icao:cinematicTrees?'ENLB':'ENML'},cinematicTrees});
  for(const source of materials)for(const botanical of [false,true]){
   source.userData.botanical=botanical;
   const {vertexSource:v,fragmentSource:f}=createForestShader(scene,source,x=>x).material.shaderPath;
   const level=source.forestLevel;
   for(const code of [v,f]){
    assert.doesNotMatch(code,/varying viewRay|input\.viewRay|vertexOutputs\.viewRay/);
    assert.equal(code.includes('flat varying tree:'),level>=2);
    assert.equal(code.includes('flat varying lighting:'),level===2||level===3);
    assert.equal(code.includes('flat varying stand:'),level!==4);
   }
   if(level===4){
    assert.doesNotMatch(v,/treePosition|crownOffset|vertexOutputs\.lighting/);
    continue;
   }
   assert.match(v,/let local=world-centre;/);
   assert.doesNotMatch(f,/input\.crownOffset\*input\.position\.w/);
   assert.ok(f.includes('let viewRay=uniforms.cameraPosition-input.treePosition;'));
   assert.ok(f.indexOf('if (input.shade.z<.999)')<f.indexOf('let grain ='));
   const guard=f.indexOf('if(mix(tree.a,1.,sideWeight)<');
   assert.equal(guard>=0,botanical&&cinematicTrees&&level>=2);
   if(guard>=0)assert.ok(f.indexOf('let second=textureSampleLevel')<guard&&guard<f.indexOf('let sideUV='));
  }
 }
});

test('secondary azimuth can be skipped only after both dominant rows fail to reach coverage',t=>{
 const pixels=inflateSync(readFileSync('public/vegetation/botanical-cinematic-crowns.bin'));
 const width=24*crownTile;
 assert.equal(pixels.length,width*12*crownTile*4);
 let candidates=0,skipped=0,visible=0;
 // First two elevation rows of all species and shapes at 4x4 texel footprints.
 for(let form=0;form<6;form++)for(let kind=0;kind<5;kind++){
  for(let y=8;y<88;y+=4)for(let x=8;x<88;x+=4){
   const base=((4*(form>>1)*crownTile+y)*width+(kind+6*(form%2))*crownTile+x)*4+3;
   const alpha=offset=>{
    let sum=0;
    for(let i=0;i<16;i++)sum+=pixels[base+4*(offset+(i>>2)*width+i%4)];
    return sum/(16*255);
   };
   const a=alpha(0),b=alpha(crownTile*width),c=alpha(width/2),d=alpha(width/2+crownTile*width);
   for(const row of [.05,.25,.49])for(const side of [.08,.24,.42]){
    if(1-(1-row)*(1-side)*(1-a)<crownCutoff-.0001)continue;
    candidates++;
    const first=a*(1-row)+b*row;
    const pass=first*(1-side)+(c*(1-row)+d*row)*side>=crownCutoff;
    visible+=Number(pass);
    if(first*(1-side)+side<crownCutoff-.0001){
     assert.equal(pass,false);
     skipped++;
    }
   }
  }
 }
 t.diagnostic(JSON.stringify({candidates,skipped,visible}));
 assert.ok(visible>0&&skipped>0);
});

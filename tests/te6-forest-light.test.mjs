import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';

// Trial settings are resolved at module startup in each flight.
globalThis.location={search:'?location=bjorli&terrainDetail=1&terrainV2=1&terrainM2=1&terrainM3=1&terrainM4=1&terrainM5=1&terrainM6=1'};
const {createBabylonSky}=await import('../src/rendering/babylon/sky.js');
const {loadTakramAssets}=await import('../src/rendering/babylon/takram.js');
const {createForestShader}=await import('../src/rendering/babylon/flight-shaders.js');
const {forestMaterials}=await import('../src/scenery/vegetation/foliage.js');

test('ENLB regional clusters follow their illumination frame and retain projected crown bends',async t=>{
 const engine=new NullEngine();
 engine.createRawTexture3D=(data,w,h,d,...rest)=>engine.createRawTexture(data,w,h*d,...rest);
 const scene=new Scene(engine);
 const assets=await loadTakramAssets(async url=>new Uint8Array(await readFile(url)).buffer);
 const sky=createBabylonSky(scene,assets,{localBudget:true,terrainShadows:true});
 t.after(()=>{sky.dispose();scene.dispose();engine.dispose();});
 for(const cinematicTrees of [false,true]){
  const {materials}=forestMaterials({location:{icao:'ENLB'},cinematicTrees});
  for(const source of materials){
   const level=source.forestLevel;
   function compose(te3Forest){
    Object.assign(source.userData,{te3Forest,bjorliForest:true,forestRealism:true,closeFlora:level===0});
    return createForestShader(scene,source,x=>x).material;
   }
   const standard=compose(false),regional=compose(true);
   assert.deepEqual(regional.options.samplers,standard.options.samplers);
   const {vertexSource:v,fragmentSource:f}=regional.shaderPath;
   const bindings=shader=>shader.match(/texture(?:Sample\w*|Load)\(/g);
   assert.deepEqual(bindings(f),bindings(standard.shaderPath.fragmentSource));
   if(level===4){
    assert.deepEqual(regional.shaderPath,standard.shaderPath);
    continue;
   }
   // Force species selection as well. Atlas dimensions must follow the
   // loaded asset even if the regional colour response is disabled.
   source.userData.botanical=true;
   for(const auto of [true,false]){
    const photo=compose(auto);
    assert.deepEqual(photo.options.samplers,standard.options.samplers);
    const frag=photo.shaderPath.fragmentSource;
    if(level>=2){
     if(cinematicTrees)assert.match(frag,/let form=crownForm/);
     else{
      assert.ok(frag.includes('min(3.,floor(seed*4.))'));
      assert.ok(frag.includes('vec2f(.125,.0625)'));
     }
    }
   }
   assert.match(v,/lodCoverage\*\(1\.\+\.46\*valleyTree\*\(1\.-lodCoverage\)\)/);
   assert.match(v,/let standEdge=mix/);
   assert.doesNotMatch(standard.shaderPath.vertexSource,/standEdge/);
   assert.equal(f.includes('let leafCut='),level===0);
   assert.equal(f.includes('sprayDx*span'),level===0&&!cinematicTrees);
   assert.equal(v.includes('lobeNormal=mix('),level===1);
   assert.equal(v.includes('let canopyDepth='),level<2);
   assert.equal(f.includes('let shelterWeight='),level<2);
   assert.equal(f.includes('let gaps=smoothstep(18.'),level===1);
   assert.doesNotMatch(standard.shaderPath.vertexSource,/canopyDepth/);
   assert.equal(v.includes('outward = rot*lobeNormal;'),level===1);
   assert.equal(f.includes('outlineX+shift'),cinematicTrees&&level===2);
   assert.equal(f.includes('let whorlSeed='),level>=2);
   assert.equal(f.includes('let needles79='),level===0);
   if(level===0){
    assert.match(f,/clamp\(log2\(1820\.\/max\(input\.stand\.w,1\.\)\),0\.,6\.\)/);
    assert.match(f,/needles79\.gb\*2\.-1\..*vec2f\(flipU,1\.\)\*orient/);
    assert.ok(f.indexOf('let twigDxWorld=dpdx(')<f.indexOf('discard;'));
    assert.match(f,/smoothstep\(\.18,\.72,mask79\)/);
   }
   assert.match(f,/let incidentBranch=exp2\(-woodyDepth\*shootDepth/);
   assert.match(f,/incidentBranch\*throughBranch,leafWeight/);
   assert.match(f,/\(direct\+back(?:\+through)?\)\*cloudLight\*daylight\*slopeLight/);
   assert.doesNotMatch(standard.shaderPath.fragmentSource,/incidentBranch|whorlSeed/);
   assert.match(f,/let chlorophyll=mix\(shootPigment,needlePigment\*diffuseRatio/);
   assert.ok(f.indexOf('let chromaM6')<f.indexOf('rgb=cloudShadeColour'));
   assert.doesNotMatch(standard.shaderPath.vertexSource,/valleyTree|lobeNormal/);
   assert.doesNotMatch(standard.shaderPath.fragmentSource,/chromaM6|outlineX/);
  }
 }
});

test('single-scatter shoot response conserves one incident beam and favours sparse backlit leaves',()=>{
 const evaluate=(kind,mass,depth,cosine,forward)=>{
  const incident=2**(-(kind>=2?1.52:2.14)*depth*(.62+.64*mass));
  const tau=(1-.76*mass)*[.28,.34,.58][kind];
  const direct=Math.max(0,cosine*.87+.13)*(1-.25*tau);
  const through=tau*(1-.5*Math.max(0,cosine*.87+.13))*(.17+.52*Math.max(0,-cosine)+.31*forward**3);
  return incident*(direct+through);
 };
 for(const kind of [0,1,2]){
  for(let i=-16;i<=16;i++)for(let j=0;j<=16;j++)for(let k=0;k<=16;k++){
   const response=d=>evaluate(kind,j/16,d,i/16,k/16);
   assert.ok(response(0)<=1 && response(0)>response(.5) && response(.5)>response(1));
  }
  assert.ok(evaluate(kind,.2,0,-1,1)>evaluate(kind,.8,0,-1,1));
 }
 assert.ok(evaluate(2,.5,.5,-1,1)>evaluate(1,.5,.5,-1,1));
});

test('adjacent silhouette coverage stays continuous without changing the two endpoints',()=>{
 for(const weight of [0,.2,.7,1]){
  const coverage=p=>p*(1+.46*weight*(1-p));
  assert.equal(coverage(0),0);
  assert.equal(coverage(1),1);
  let last=-1;
  for(let i=0;i<=1024;i++){
   const p=i/1024,c=coverage(p);
   assert.ok(c>last&&c<=1);
   assert.ok(c-p<=.115001);
   assert.ok(c+coverage(1-p)>=1);
   if(!weight)assert.equal(c,p);
   last=c;
  }
 }
});

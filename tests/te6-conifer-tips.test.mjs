import test from 'node:test';
import assert from 'node:assert/strict';
import {inflateSync} from 'node:zlib';
import {readFileSync} from 'node:fs';
import {decodeBotanical} from '../src/scenery/vegetation/botanical-models.js';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';


globalThis.location={search:'?location=molde'};
const {createForestShader}=await import('../src/rendering/babylon/flight-shaders.js');
const {forestMaterials}=await import('../src/scenery/vegetation/foliage.js');

test('both middle conifer layouts use photographic coverage instead of the opaque lobe samplers',t=>{
 const engine=new NullEngine(),scene=new Scene(engine);
 t.after(()=>{scene.dispose();engine.dispose();});
 for(const cinematicTrees of [false,true]){
  const {materials}=forestMaterials({location:{icao:cinematicTrees?'ENLB':'ENML'},cinematicTrees});
  for(const source of materials)for(const botanical of [false,true]){
   Object.assign(source.userData,{botanical,te3Forest:false,bjorliForest:false,naturalFlora:false,floraDetail:true,summer:false});
   const {vertexSource:v,fragmentSource:f}=createForestShader(scene,source,x=>x).material.shaderPath;
   const enabled=botanical&&source.forestLevel===1;
   assert.equal(v.includes('let whorlId=round(vertexInputs.uv.x);'),enabled);
   assert.equal(f.includes('let leader=(1.-smoothstep(.009,'),enabled);
   if(!enabled)continue;
   assert.ok(v.includes('uv=vec2f(.5+2.*(vertexInputs.uv.x-whorlId),arm);'));
   assert.ok(v.includes('layer=3.5+.046875*fract(whorlId*.5)*2.;'));
   assert.ok(f.includes('if(layer<2.5){'));
   assert.ok(f.includes('let rightShoot=layer>select(3.02,3.52,primary);'));
   assert.ok(f.includes('spine=max(leader,rib);'));
   assert.ok(f.includes('let mass=max(density,spine);'));
   const cut=f.indexOf('if(mass<cutoff)');
   assert.ok(cut>0&&cut<f.indexOf('textureSampleLevel(firPhoto'));
  }
 }
});

// Use packed axial codes and actual connectivity. A missing cross-section
// code would collapse a face into a line and stretch the map across it.
test('all tapered bough faces retain a two-dimensional needle footprint',()=>{
 const tree=decodeBotanical(inflateSync(readFileSync('public/vegetation/botanical-models.bin')));
 for(const kind of [0,1])for(let form=0;form<4;form++){
  const {attributes:{uv,part},index}=tree(kind,1,form);
  const point=i=>{
   const raw=uv.getX(i);
   const u=.5+2*(raw-Math.round(raw)),v=uv.getY(i);
   assert.ok(u>=0&&u<=1&&v>=0&&v<=1);
   return [u,v];
  };
  const indices=index.array;
  for(let i=0;i<indices.length;i+=3){
   if(part.getX(indices[i])!==2)continue;
   const id=j=>Math.round(uv.getX(indices[i+j]));
   assert.ok(id(0)===id(1)&&id(1)===id(2));
   const [x,y]=point(indices[i]),[a,b]=point(indices[i+1]),[c,d]=point(indices[i+2]);
   assert.ok(Math.abs((a-x)*(d-y)-(c-x)*(b-y))>.001);
  }
 }
});

// Even a transparent texel at the joint must retain an unbroken path
// from the stem to the roots of both secondary shoots.
test('leader and both side ribs survive every mip with zero underlying mask',()=>{
 const smooth=(a,b,x)=>{
  const t=Math.max(0,Math.min(1,(x-a)/(b-a)));
  return t*t*(3-2*t);
 };
 function spine(x,t,sign=1){
  const wing=Math.abs(x);
  const leader=(1-smooth(.009,.044,Math.abs(x-sign*.18*t*(1-t))/(1-.55*t)))*(1-smooth(.70,.98,t));
  const side=Math.abs(t-wing*(x>0?1.24:1.16)-.95*wing*(.5-wing));
  const rib=(1-smooth(.006,.025,side))*(1-smooth(.43,.55,wing));
  return Math.max(leader,rib);
 }
 for(let step=0;step<=100;step++){
  const amount=step/100;
  const wing=.5*amount,t=.88*amount;
  for(const sign of [-1,1]){
   const side=(sign<0?.58:.62)*amount+.95*wing*(.5-wing);
   assert.ok(side<=(sign<0?.58:.62)*amount+(1-amount));
   assert.ok(spine(sign*wing,side,sign)>.155);
   assert.ok(spine(sign*.18*t*(1-t),t,sign)>.155);
  }
 }
 assert.equal(spine(.42,.34),0);
 assert.equal(spine(-.4,.67),0);
 assert.equal(spine(0,1),0);
});

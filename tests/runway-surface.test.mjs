import {ShaderLanguage} from '@babylonjs/core/Materials/shaderLanguage.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3,Quaternion} from '@babylonjs/core/Maths/math.vector.js';
import {block} from '../src/scenery/airfield/hardware.js';
import {installLandmarkRoof} from '../src/rendering/babylon/landmark-roof.js';
import {Scene} from '@babylonjs/core/scene.js';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import {MOLDE_RUNWAY_ENDS} from '../src/scenery/runway-surface.js';
import {removeUpwardCaps} from '../src/scenery/landmark-geometry.js';
import data from '../public/scenery/molde/city-landmarks.json' with {type:'json'};
import {cityFrame,buildCityLandmark} from '../src/scenery/molde/molde-city-landmarks.js';
test('Glamox roof uniforms are stable across repeated native shader bindings',t=>{
 const engine=new NullEngine(),scene=new Scene(engine),material=new PBRMaterial('roof',scene);
 const b=data.buildings.find(b=>b.id===183284347),m=buildCityLandmark(b,cityFrame(b,{lat:62.745594,lon:7.267617}));
 t.after(()=>{m.dispose();scene.dispose();engine.dispose();});
 const roof=m.children.find(o=>o.material.userData.roofSplit).material;
 Object.defineProperty(material,'shaderLanguage',{value:ShaderLanguage.WGSL});
 installLandmarkRoof(material,roof.userData,()=>null);
 const plugin=material.pluginManager.getPlugin('LandmarkRoof');
 const bind=()=>{
  const result={};
  plugin.bindForSubMesh({setTexture(){},updateFloat4(name,...args){result[name]=args;}});
  return result.roofTint;
 };
 const first=bind();assert.ok(first.every(Number.isFinite));assert.deepEqual(bind(),first);
 assert.notDeepEqual(first,[1,1,1,1]);
});
test('Molde 07 is on west approach and 25 on east approach',()=>{
 const heading=70.98*Math.PI/180;
 for(const end of MOLDE_RUNWAY_ENDS){
  const p=new Vector3(0,0,end.sign*1110).applyRotationQuaternionInPlace(Quaternion.RotationAxis(Vector3.Up(),Math.PI-heading));
  assert.equal(p.x<0,end.number==='07');assert.equal(p.z>0,end.number==='07');
 }
});
test('building body keeps walls and underside but no competing roof cap',()=>{
 const g=removeUpwardCaps(block(20,10,30));
 assert.equal(g.attributes.position.count,30);
 for(const name of ['position','normal','uv'])assert.equal(g.attributes[name].count,30);
 for(let i=0;i<30;i++)assert.ok(g.attributes.normal.getY(i)<.99);
 g.dispose();
});

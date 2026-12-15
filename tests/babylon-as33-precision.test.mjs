import {ShaderLanguage} from '@babylonjs/core/Materials/shaderLanguage.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {Matrix} from '@babylonjs/core/Maths/math.vector.js';
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import {installMeShaders} from '../src/rendering/babylon/as33-shaders.js';

test('shared Me material retains submillimetre layer separation 40 km from the origin',t=>{
 const engine=new NullEngine({useHighPrecisionMatrix:true});
 t.after(()=>engine.dispose());
 const scene=new Scene(engine),part={};
 scene.mePass={lighting:{},foreground:new WeakSet([part]),airframe:new WeakSet()};
 const material=new PBRMaterial('LCD',scene);
 Object.defineProperty(material,'shaderLanguage',{value:ShaderLanguage.WGSL});
 installMeShaders(material,{userData:{}},part);
 const plugin=material.pluginManager.getPlugin('MeEye');
 assert.ok(plugin.registerForExtraEvents);
 const eye=Matrix.Translation(0,0,-40000);
 scene.setTransformMatrix(eye,Matrix.Identity());
 const recorded=[];
 const buffer={updateMatrix(name,m){
  assert.equal(name,'meEye');
  recorded.push(Math.fround(m.m[14]));
 }};
 for(const z of [39999.5,39999.50025,39999.5]){
  const world=Matrix.Translation(0,0,z);
  plugin.hardBindForSubMesh(buffer,scene,engine,{getRenderingMesh:()=>({getWorldMatrix:()=>world})});
 }
 assert.equal(Math.fround(39999.5),Math.fround(39999.50025));
 assert.equal(recorded[0],recorded[2]);
 assert.ok(Math.abs(recorded[1]-recorded[0]-.00025)<1e-7);
});

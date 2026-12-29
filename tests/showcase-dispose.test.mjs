import test from 'node:test';
import assert from 'node:assert/strict';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {Texture} from '@babylonjs/core/Materials/Textures/texture.js';
import {CreateBox} from '@babylonjs/core/Meshes/Builders/boxBuilder.js';
import {disposeSceneResources} from '../src/showcase/showcase-dispose.js';

test('cleanup ignores settings objects and disposes shared resources once',t=>{
 const engine=new NullEngine(),scene=new Scene(engine);
 t.after(()=>engine.dispose());
 const first=CreateBox('first',{},scene),material=new StandardMaterial('paint',scene);
 material.diffuseTexture=new Texture(null,scene);
 first.material=material;
 first.clone('second');
 const settings={material:{colour:'blue'}};
 scene.meshes.push(settings);
 const counts=[0,0,0];
 [first.geometry,material,material.diffuseTexture].forEach((resource,i)=>{
  const dispose=resource.dispose.bind(resource);
  resource.dispose=(...args)=>{counts[i]++;dispose(...args);};
 });
 try{disposeSceneResources(scene);}finally{scene.meshes.splice(scene.meshes.indexOf(settings),1);}
 assert.deepEqual(counts,[1,1,1]);
});

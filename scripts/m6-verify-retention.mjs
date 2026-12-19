import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync,mkdirSync,mkdtempSync,rmSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {BoxGeometry,Group,Mesh,MeshBasicMaterial,Vector3} from 'three';

function check(create){
 const engine=new NullEngine(),scene=new Scene(engine);
 engine.createDepthStencilTexture=()=>({dispose(){}});
 const root=new Group(),group=new Group(),box=new Mesh(new BoxGeometry(),new MeshBasicMaterial());
 box.castShadow=true;
 group.add(box);
 group.userData.sceneryShadowRevision=1;
 root.add(group);
 const shadows=create(scene,{dataset:{}});
 const camera={position:new Vector3()},sun=new Vector3(0,-1,0);
 const {near,far}=scene.sceneryShadows;
 for(let i=0;i<120;i++){
  camera.position.x=(i%2)*200;
  shadows.update(root,camera,sun);
  assert.equal(near.target.renderList.length,1);
  const mesh=near.target.renderList[0];
  assert.equal(mesh.name,'Scenery structures');
  assert.equal(scene.meshes.length,1);
  assert.equal(far.target.renderList[0],mesh);
  assert.equal(mesh.getMaterialForRenderPass(near.target.renderPassId),near.material);
  assert.equal(mesh.getMaterialForRenderPass(far.target.renderPassId),far.material);
 }
 const retired=pass=>Object.values(pass.material.meshMap).filter(m=>m?.isDisposed()).length;
 const result={near:retired(near),far:retired(far),nearKeys:Object.keys(near.material.meshMap).length,farKeys:Object.keys(far.material.meshMap).length};
 shadows.dispose();
 scene.dispose();engine.dispose();
 return result;
}

mkdirSync('tmp',{recursive:true});
const dir=mkdtempSync('tmp/m6-retention-');
const revisions=['6643ec5','ff52a29','dbe41e0','0cf061e','2dca4e0','47449b1','working'];
const results=[];
try{
 for(const rev of revisions){
  const path='src/rendering/babylon/scenery-shadows.js';
  const file=dir+'/'+rev+'.mjs';
  writeFileSync(file,rev==='working'?readFileSync(path):execFileSync('git',['show',rev+':'+path]));
  const {createSceneryShadows}=await import(pathToFileURL(file));
  results.push({rev,...check(createSceneryShadows)});
 }
}finally{rmSync(dir,{recursive:true,force:true});}
console.table(results);
for(const {rev,...row} of results.slice(0,-1)){
 assert.deepEqual(row,{near:0,far:119,nearKeys:120,farKeys:120},rev);
}
assert.deepEqual(results.at(-1),{rev:'working',near:0,far:0,nearKeys:1,farKeys:1});

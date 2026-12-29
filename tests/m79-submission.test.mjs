import test from 'node:test';
import assert from 'node:assert/strict';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import * as sample from './fixtures/render-source.mjs';
import {createMaterialLibrary} from '../src/rendering/babylon/materials.js';
import {createGeometryLibrary} from '../src/rendering/babylon/geometry.js';
import {createMeSubmission} from '../src/rendering/babylon/me-submission.js';

function fixture(t){
 const engine=new NullEngine(),scene=new Scene(engine),library=createMaterialLibrary(scene);
 const overrides=new WeakMap(),registry=new Map(),s=createMeSubmission(scene,library,createGeometryLibrary(scene),overrides,registry);
 const source=sample.surface(),part=sample.part(sample.box(),source);
 t.after(()=>{s.dispose();library.dispose();scene.dispose();engine.dispose();});
 s.begin();
 return {s,part,source,overrides,library,registry};
}

test('Me reuses one PBR surface across siblings and updates lamps, blade fades and material revisions',t=>{
 const {s,part,source,overrides}=fixture(t);
 const a=s.prepare(part),b=s.prepare(sample.part(part.geometry,part.material));
 const m=a.mesh.material;
 assert.equal(m.getClassName(),'PBRMaterial');
 assert.equal(m,b.mesh.material);
 assert.equal(s.stats.imports,1);
 source.color.set(.1,.2,.3);source.emissive.set(.2,.4,.8);
 s.begin();s.prepare(part);
 assert.equal(m.albedoColor.r,.1);
 assert.equal(m.emissiveColor.b,.8);
 assert.equal(s.stats.refreshes,1);
 source.transparent=true;source.depthWrite=false;source.opacity=.45;
 s.begin();s.prepare(part);
 assert.equal(m.alpha,.45);
 assert.ok(m.disableDepthWrite);
 source.opacity=.2;
 s.begin();s.prepare(part);
 assert.equal(m.alpha,.2);
 source.roughness=.19;source.needsUpdate=true;
 s.prepare(part);
 assert.equal(m.roughness,.19);
 overrides.set(source,b.mesh);
 assert.equal(s.materialFor(source,part),b.mesh);
 overrides.delete(source);
 source.dispose();
 assert.equal(s.surfaces.size,0);
 assert.notEqual(s.prepare(part).mesh.material,m);
});

test('Me retains rigid geometry, observes buffer revisions, hides empty draws and releases grouped slots',t=>{
 const {s,part,source,registry}=fixture(t);
 const {mesh}=s.prepare(part),geometry=mesh.geometry;
 mesh.isVisible=true;
 part.geometry.drawRange={start:0,count:0};
 s.begin();s.prepare(part,2);
 assert.equal(registry.get(part).lastSeen,2);
 part.geometry.drawRange={start:0,count:Infinity};
 assert.equal(mesh.isVisible,false);
 assert.equal(s.prepare(part).mesh.geometry,geometry);
 const attr=part.geometry.attributes.position;
 attr.setX(0,3);attr.needsUpdate=true;
 s.begin();s.prepare(part);
 assert.equal(mesh.getVerticesData('position')[0],3);
 part.geometry.groups=Array.from({length:6},(_,i)=>({start:i*6,count:6,materialIndex:i}));
 part.material=[source,sample.surface(),source,source,source,source];
 s.begin();s.prepare(part);
 assert.equal(mesh.material.subMaterials.length,6);
 assert.equal(mesh.material.subMaterials[0],mesh.material.subMaterials[2]);
 assert.equal(mesh.subMeshes.length,6);
 s.dispose();
 assert.ok(mesh.isDisposed());
 assert.equal(registry.size+s.surfaces.size,0);
});

test('Me keeps scrolling UVs and display texture revisions live without rebuilding static PBR state',t=>{
 const {s,library,part,source}=fixture(t);
 const m=s.prepare(part).mesh.material;
 const calls=[];
 library.texture=map=>{calls.push([map.offset.x,map.version]);return null;};
 const slot=s.surfaces.get(source);
 slot.map=source.map={offset:{x:.25},version:1};
 s.begin();s.prepare(part);
 source.map.offset.x=.75;source.map.version++;
 s.begin();s.prepare(part);
 assert.deepEqual(calls,[[.25,1],[.75,2]]);
 assert.equal(m,s.prepare(part).mesh.material);
 assert.equal(s.stats.refreshes,1);
});

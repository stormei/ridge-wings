import test from 'node:test';
import assert from 'node:assert/strict';
import * as sample from './fixtures/render-source.mjs';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {retainAirfieldMesh} from '../src/rendering/babylon/airfield-sample.js';
import {createFoundationDiagnostics} from '../src/rendering/babylon/foundation-diagnostics.js';

function setup(t){
 const engine=new NullEngine(),scene=new Scene(engine);
 t.after(()=>engine.dispose());
 const root=sample.branch(),airfield=sample.branch(),holder=sample.branch(),object=sample.part();
 airfield.name='Bjorli authored club facilities';
 root.attach(airfield);
 airfield.attach(holder);
 holder.attach(object);
 const entry={airfield,mesh:new Mesh('club wrapper',scene)};
 entry.mesh.isVisible=false;
 const keep=(enabled=true)=>retainAirfieldMesh(object,entry,root,enabled);
 return {engine,scene,root,airfield,holder,object,entry,keep};
}

test('only preflight wrappers inside the authored club group gain hidden lifetime',t=>{
 const {root,airfield,object,entry,keep}=setup(t);
 assert.ok(keep(false));
 airfield.visible=false;
 assert.ok(keep());
 assert.equal(keep(false),false);
 assert.equal(entry.mesh.isVisible,false);
 assert.equal(retainAirfieldMesh(object,{},root,true),false);
 airfield.name='other airfield';
 assert.equal(keep(),false);
 airfield.name='Bjorli authored club facilities';
 root.attach(object);
 assert.equal(keep(),false);
 airfield.visible=true;
 assert.ok(keep(false),'visible sibling runway retains previous behavior');
});

test('detaching a leaf, holder or airfield and disposing a Babylon mesh release the exemption',t=>{
 const {root,airfield,holder,object,entry,keep}=setup(t);
 airfield.visible=false;
 object.parent.remove(object);
 assert.equal(keep(),false);
 holder.attach(object);
 holder.parent.remove(holder);
 assert.equal(keep(),false);
 airfield.attach(holder);
 airfield.parent.remove(airfield);
 assert.equal(keep(),false);
 root.attach(airfield);
 assert.ok(keep());
 entry.mesh.dispose();
 assert.equal(keep(),false);
});

test('opt-in foundation diagnostics distinguish hidden residency from removals',t=>{
 const {scene,engine,entry}=setup(t);
 const canvas={dataset:{}},info={render:{calls:0,triangles:0}};
 const diagnostics=createFoundationDiagnostics(canvas,scene,engine,'1');
 diagnostics.sample(30,info,{},1);
 assert.equal(JSON.parse(canvas.dataset.foundation).hiddenAirfieldMeshes,1);
 entry.mesh.dispose();
 diagnostics.sample(60,info,{},0);
 const result=JSON.parse(canvas.dataset.foundation);
 assert.equal(result.meshesRemoved,1);
 assert.equal(result.hiddenAirfieldMeshes,0);
 diagnostics.dispose();
 assert.equal(canvas.dataset.foundation,undefined);
});

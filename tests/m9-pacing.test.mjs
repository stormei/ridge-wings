import test from 'node:test';
import assert from 'node:assert/strict';
import {Group,Mesh as SourceMesh} from 'three';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {retainAirfieldMesh} from '../src/rendering/babylon/airfield-sample.js';
import {createFoundationDiagnostics} from '../src/rendering/babylon/foundation-diagnostics.js';

function setup(t){
 const engine=new NullEngine(),scene=new Scene(engine);
 t.after(()=>engine.dispose());
 const root=new Group(),airfield=new Group(),holder=new Group(),object=new SourceMesh();
 airfield.name='Bjorli authored club facilities';
 root.add(airfield);
 airfield.add(holder);
 holder.add(object);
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
 root.add(object);
 assert.equal(keep(),false);
 airfield.visible=true;
 assert.ok(keep(false),'visible sibling runway retains previous behavior');
});

test('detaching a leaf, holder or airfield and disposing a Babylon mesh release the exemption',t=>{
 const {root,airfield,holder,object,entry,keep}=setup(t);
 airfield.visible=false;
 object.removeFromParent();
 assert.equal(keep(),false);
 holder.add(object);
 holder.removeFromParent();
 assert.equal(keep(),false);
 airfield.add(holder);
 airfield.removeFromParent();
 assert.equal(keep(),false);
 root.add(airfield);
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

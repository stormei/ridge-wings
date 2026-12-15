import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Group,Mesh,BoxGeometry,MeshStandardMaterial} from 'three';
import {loadAS33MeRadioRefinement} from '../aircraft/as33-me/panel-refinement.js';
const report=JSON.parse(readFileSync(new URL('../aircraft/as33-me/authoring/radio-refinement/radio-report.json',import.meta.url)));
test('radio patch exports thirteen named surfaces and a manufacturer-sized case',()=>{
 const bytes=readFileSync(new URL('../aircraft/as33-me/AS33-Me-radio-refinement.glb',import.meta.url));
 const doc=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)));
 const parts=doc.nodes.filter(n=>n.extras?.as33ReplaceName);
 assert.equal(parts.length,13);assert.deepEqual(new Set(parts.map(n=>n.extras.as33ReplaceName)),new Set(report.parts));
 for(const part of parts)assert.equal(doc.meshes[part.mesh].primitives.length,1,'each replacement must remain a mesh, not a multi-material group');
 const casing=parts.find(n=>n.extras.as33ReplaceName==='VHF radio chamfered case and aperture');
 const positions=doc.accessors[doc.meshes[casing.mesh].primitives[0].attributes.POSITION];
 assert.ok(Math.abs(positions.max[0]-positions.min[0]-.0615)<1e-6);
 assert.equal(report.caseDepthM,.0263);
 for(const check of Object.values(report.surfaceChecks)){assert.equal(check.nonManifoldEdges,0);assert.equal(check.zeroAreaFaces,0);assert.ok(check.volumeM3>0);}
});
test('radio installation preserves control identities and pivots and hides obsolete labels',async()=>{
 const model=new Group(),patch=new Group(),parent=new Group();model.add(parent);parent.rotation.x=.13;
 const originals=[];
 for(const name of report.parts){
  const target=new Mesh(new BoxGeometry(),new MeshStandardMaterial());target.name=name.replace(/\s/g,'_').replace(/[\[\].:/]/g,'');parent.add(target);originals.push(target);
  const part=new Mesh(new BoxGeometry(),new MeshStandardMaterial());part.userData.as33ReplaceName=name;patch.add(part);
 }
 const legend=new Mesh();legend.name='Radio_key_legend001';parent.add(legend);
 const result=await loadAS33MeRadioRefinement(model,{loadAsync:async()=>({scene:patch})});
 assert.equal(result.replaced.length,13);assert.equal(legend.visible,false);
 for(const target of originals){assert.equal(target.parent,parent);assert.equal(model.getObjectByName(target.name),target);assert.equal(target.position.length(),0);}
});

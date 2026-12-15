import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Group,Mesh,BoxGeometry,MeshStandardMaterial} from 'three';
import {loadAS33MePanelRefinement} from '../aircraft/as33-me/panel-refinement.js';
import {as33VarioAngle,drawAS33Vario} from '../aircraft/as33-me/vario-artwork.js';
test('Blender patch preserves aircraft object identities, parent pivots and dial bindings',async()=>{
 const model=new Group(),parent=new Group();model.add(parent);parent.position.set(.1,.2,.3);
 const target=new Mesh(new BoxGeometry(),new MeshStandardMaterial());target.name='Electronic_vario_mounting_lip';parent.add(target);target.position.set(.2,0,0);
 const patch=new Group(),part=new Mesh(new BoxGeometry(.055,.01,.055),new MeshStandardMaterial());part.userData.as33ReplaceName='Electronic vario mounting lip';patch.add(part);
 const before=target.position.clone(),result=await loadAS33MePanelRefinement(model,{loadAsync:async()=>({scene:patch})});
 assert.equal(model.getObjectByName(target.name),target);assert.equal(target.parent,parent);assert.deepEqual(target.position,before);assert.equal(target.userData.panelRefinement,true);assert.equal(target.material,part.material);assert.equal(result.replaced.length,1);
});
test('refinement export contains all five evaluated Blender surfaces',()=>{
 const bytes=readFileSync(new URL('../aircraft/as33-me/AS33-Me-panel-refinement.glb',import.meta.url));
 const length=bytes.readUInt32LE(12),doc=JSON.parse(bytes.subarray(20,20+length).toString());
 const parts=doc.nodes.filter(n=>n.extras?.as33ReplaceName).map(n=>n.extras.as33ReplaceName);
 assert.equal(parts.length,5);assert.ok(parts.includes('Instrument faces • photo layout'));assert.ok(parts.includes('Electronic vario curved cover glass'));
 assert.ok(doc.materials.some(m=>/clear-coated woven fascia/.test(m.name)),'original carbon finish restored');
 assert.ok(!doc.materials.some(m=>/millimetre scale/.test(m.name)));
 const check=value=>{if(!value||typeof value!=='object')return;for(const [key,item]of Object.entries(value)){if(key==='texCoord')assert.ok(item<=3,'WebGL supports only UV channels 0–3');else check(item);}};check(doc.materials);
 const bezel=doc.nodes.find(n=>n.extras?.as33ReplaceName==='Electronic vario mounting lip');const primitive=doc.meshes[bezel.mesh].primitives[0],position=doc.accessors[primitive.attributes.POSITION];assert.ok(position.max[0]-position.min[0]<.05,'bezel retains the original instrument footprint');
});
test('refined vario keeps its metric scale and live VARIO, NETTO and altitude readings',()=>{
 assert.equal(as33VarioAngle(0),Math.PI);assert.ok(Math.sin(as33VarioAngle(2))<0);assert.ok(Math.sin(as33VarioAngle(-2))>0);
 const values=[],c=new Proxy({fillText:v=>values.push(v)},{get:(o,k)=>o[k]??(()=>{}),set:(o,k,v)=>(o[k]=v,true)});
 drawAS33Vario(c,1024,1024,{varioMps:1.7,nettoMps:-.3,altitudeM:1240});
 for(const expected of ['VARIO','+1.7','NETTO','-0.3','1240 m','m/s'])assert.ok(values.includes(expected));
});

test('rebuilt Blender vario surfaces are closed, outward and free of degenerate faces',()=>{
 const report=JSON.parse(readFileSync(new URL('../aircraft/as33-me/authoring/panel-refinement/refinement-report.json',import.meta.url),'utf8'));
 for(const result of Object.values(report.closedSurfaceChecks)){
  assert.equal(result.nonManifoldEdges,0);assert.equal(result.zeroAreaFaces,0);assert.ok(result.volumeM3>0);
 }
 assert.equal(report.lensThicknessM,.0011);
});

test('fascia front keeps planar normals instead of broad bevel shading bands',()=>{
 const bytes=readFileSync(new URL('../aircraft/as33-me/AS33-Me-panel-refinement.glb',import.meta.url));
 const length=bytes.readUInt32LE(12),doc=JSON.parse(bytes.subarray(20,20+length).toString()),start=28+length;
 const node=doc.nodes.find(n=>n.extras?.as33ReplaceName==='Instrument faces • photo layout'),p=doc.meshes[node.mesh].primitives[0];
 const read=index=>{const a=doc.accessors[index],v=doc.bufferViews[a.bufferView],offset=start+(v.byteOffset??0)+(a.byteOffset??0);return Array.from({length:a.count},(_,i)=>[0,1,2].map(k=>bytes.readFloatLE(offset+i*(v.byteStride??12)+k*4)));};
 const position=read(p.attributes.POSITION),normal=read(p.attributes.NORMAL),lengthN=Math.hypot(.1265,.9919),N=[0,.1265/lengthN,-.9919/lengthN],dot=a=>a.reduce((sum,v,i)=>sum+v*N[i],0);
 const front=position.map((v,i)=>({depth:dot(v),facing:dot(normal[i])})).filter(v=>v.facing>.8),plane=Math.max(...front.map(v=>v.depth)),flat=front.filter(v=>plane-v.depth<.000025);
 assert.ok(flat.length>200);assert.ok(Math.min(...flat.map(v=>v.facing))>.995,'flat fascia normals must not bend towards the perimeter');
});

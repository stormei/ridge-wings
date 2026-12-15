import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Group,Mesh,BoxGeometry,MeshStandardMaterial,Texture} from 'three';
import {applyAS33MeQualityUpholstery,applyAS33MeQualitySurfaceResponse} from '../aircraft/as33-me/quality-finish.js';
import {navigationTerrainColor} from '../src/flight/instruments/lx/navigation-renderer.js';
import {LXNavigation} from '../src/flight/instruments/lx/navigation.js';
const root=new URL('../aircraft/as33-me/',import.meta.url);
function glb(name){const b=readFileSync(new URL(name,root));return JSON.parse(b.subarray(20,20+b.readUInt32LE(12)));}
test('quality patch targets existing single-material parts and exports its physical finishes',()=>{
 const patch=glb('AS33-Me-reference-quality.glb'),base=glb('AS33-Me-electric.glb');
 const names=new Set(base.nodes.map(n=>n.name)),parts=patch.nodes.filter(n=>n.extras?.as33ReplaceName);
 assert.equal(parts.length,19);
 for(const p of parts){assert.ok(names.has(p.extras.as33ReplaceName),p.extras.as33ReplaceName);assert.equal(patch.meshes[p.mesh].primitives.length,1);}
 const polymer=patch.materials.find(m=>m.name.includes('fine fluted elastomer'));
 assert.ok(polymer.normalTexture,'micro-normal must survive glTF export');
 assert.ok(polymer.pbrMetallicRoughness.roughnessFactor>.4);
 const alloy=patch.materials.find(m=>m.name.includes('satin graphite instrument alloy'));
 assert.ok(alloy.pbrMetallicRoughness.metallicFactor<.3,'graphite rims should not turn into chrome');
 assert.ok(patch.materials.some(m=>m.extensions?.KHR_materials_clearcoat),'carbon resin coat survives export');
});
test('turned knobs and analogue bezels are closed positive-volume surfaces',()=>{
 const report=JSON.parse(readFileSync(new URL('authoring/reference-quality/quality-report.json',root)));
 assert.equal(Object.keys(report.surfaceChecks).length,6);
 for(const [name,c]of Object.entries(report.surfaceChecks)){
  assert.equal(c.nonManifoldEdges,0,name);assert.equal(c.zeroAreaFaces,0,name);assert.ok(c.volumeM3>0,name);
 }
 assert.ok(report.triangles<30000);
});
test('LX9070 uses land colours while LX9000 retains its existing palette',()=>{
 const as33=new LXNavigation({profile:'lx9070'}),discus=new LXNavigation({profile:'lx9000'});
 assert.equal(as33.state.mapPalette,'aviation');assert.equal(discus.state.mapPalette,'blue');
 const low=navigationTerrainColor(0,0,'aviation'),high=navigationTerrainColor(1,0,'aviation');
 assert.ok(low[1]>low[0]&&low[1]>low[2]);assert.ok(high[0]>high[2]);
 for(const t of [-1,0,.4,1,2])for(const v of navigationTerrainColor(t,30,'aviation'))assert.ok(v>=0&&v<=255);
});
test('material calibration retains authored maps and is stable when applied again',()=>{
 const model=new Group(),texture=new Texture();
 const material=new MeshStandardMaterial({name:'Seat cushion | centre textile',map:texture,normalMap:texture,aoMap:texture});
 const mesh=new Mesh(new BoxGeometry(),material);model.add(mesh);
 applyAS33MeQualityUpholstery(model);const finished=mesh.material,normal=finished.normalScale.clone();
 applyAS33MeQualityUpholstery(model);
 assert.equal(mesh.material,finished);assert.deepEqual(finished.normalScale,normal);
 for(const key of ['map','normalMap','aoMap'])assert.equal(finished[key],texture);
 const fascia=new MeshStandardMaterial({name:'AS33 quality | clear-coated woven fascia',normalMap:texture});
 const panel=new Mesh(new BoxGeometry(),fascia);model.add(panel);
 applyAS33MeQualitySurfaceResponse(model);applyAS33MeQualitySurfaceResponse(model);
 assert.equal(fascia.envMapIntensity,.42);assert.equal(fascia.normalScale.x,.065);
 for(const o of [mesh,panel]){o.geometry.dispose();o.material.dispose();}texture.dispose();
});

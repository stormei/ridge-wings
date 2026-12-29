import {FlightMaterial} from '../src/aircraft/gltf-materials.js';
import {CockpitTile} from '../src/aircraft/cockpit-tile.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {loadAuthoredDiscus} from '../src/aircraft/discus/discus2b-aircraft.js';
import {finishDiscus2b} from '../src/aircraft/discus/discus2b-finish.js';

test('shared glider finishes preserve revision 41 geometry, UVs, liveries and gauge artwork',async()=>{
 const bytes=await fs.readFile(new URL('../public/models/discus-2b/discus-2b-lod0.glb',import.meta.url));
 const engine=new NullEngine(),host=new Scene(engine);host.useRightHandedSystem=true;
 const api=await loadAuthoredDiscus(host,{bytes,imageDecoder:()=>({width:512,height:512})});
 const scene=api.model;
 const originals=[],materials=new Map();
 scene.traverse(o=>{if(!o.isMesh)return;
  originals.push({mesh:o,geometry:o.geometry,attributes:Object.fromEntries(Object.entries(o.geometry.attributes).map(([n,a])=>[n,a.array.slice()]))});
  for(const m of Array.isArray(o.material)?o.material:[o.material])materials.set(m.name,{material:m,map:m.map});
 });
 const reflection={};
 const glass=new FlightMaterial({transparent:true,opacity:.082,depthWrite:false,roughness:.075,ior:1.49,alphaToCoverage:true});
 const pass=finishDiscus2b(scene,{reflection,instrumentGlass:glass});
 scene.traverse(mesh=>{if(mesh.isMesh&&(Array.isArray(mesh.material)?mesh.material:[mesh.material]).some(m=>m.userData.discusInstrumentLens)){
  assert.equal(mesh.userData.foregroundCastsShadow,false);assert.equal(mesh.receiveShadow,false);
 }});
 assert(pass.counts.gelcoat>=2);assert.equal(pass.counts.coaming,1);
 assert(pass.counts.panel>=1);assert(pass.counts.dials>=6);assert.equal(pass.counts.lenses,1);assert.equal(pass.counts.bezels,7);assert.equal(pass.counts.detailTriangles,7168);
 assert.equal(scene.getObjectByName('DISCUS_ROUNDED_BEZEL_LIPS').isInstancedMesh,true);
 for(const {mesh,geometry,attributes} of originals){assert.equal(mesh.geometry,geometry);for(const [name,data] of Object.entries(attributes))assert.deepEqual(mesh.geometry.attributes[name].array,data);}
 for(const [name,{material,map}] of materials){
  if(/^Decal \||^Dial artwork \|/.test(name))assert.equal(material.map,map);
  if(/^Panel \||^Coaming \|/.test(name)){
   const shader={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <color_fragment>\n#include <roughnessmap_fragment>\n#include <normal_fragment_maps>'};
   material.onBeforeCompile(shader);assert.match(shader.fragmentShader,/askGrain/);assert(shader.uniforms.uAskVinyl.value instanceof CockpitTile);
   assert.equal(material.emissive.toLuminance(),0); // No panel emission was added.
  }
 }
 const exterior=materials.get('Exterior | polished gelcoat').material;
 assert.equal(exterior.userData.aircraftFinish,'ls8-opaque-gelcoat');assert.equal(exterior.envMap,reflection);
 const canopy=materials.get('Canopy | clear acrylic').material;
 assert.equal(canopy.transmission,1);assert.equal(canopy.toneMapped,false);
 assert.equal(materials.get('Instrument cover | optical glass').material.opacity,.082);
 assert.equal(materials.get('Instrument cover | optical glass').material.alphaToCoverage,false);
 const compiled={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:''};
 materials.get('Panel | graphite').material.onBeforeCompile(compiled);
 let releases=0;compiled.uniforms.uAskVinyl.value.onDisposeObservable.add(()=>releases++);
 // The added tile is separately owned; the adapter still owns all model resources.
 pass.dispose();assert.equal(releases,1);api.dispose();assert.equal(host.transformNodes.length,0);engine.dispose();
});

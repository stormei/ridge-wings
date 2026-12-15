import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import * as THREE from 'three';import{GLTFLoader}from'three/addons/loaders/GLTFLoader.js';
import{prepareArcus}from'../src/aircraft/arcus/arcus-s-aircraft.js';import{arcusPanelReflectionOptions}from'../src/aircraft/arcus/arcus-panel-reflection.js';import{bakePanelReflection}from'../src/rendering/cockpit/cockpit-panel-reflection.js';import{bindArcusCanopy}from'../src/aircraft/arcus/arcus-s-canopy.js';import{createCanopyCues}from'../src/rendering/cockpit/canopy-cues.js';
async function model(){const b=fs.readFileSync(new URL('../public/models/arcus-s/arcus-s-lod0.glb',import.meta.url)),l=new GLTFLoader();l.register(()=>({name:'TEST',loadTexture:async()=>new THREE.Texture()}));return(await l.parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'')).scene;}
function renderer(){let active=null;return{autoClear:true,toneMapping:THREE.NoToneMapping,xr:{enabled:false},getRenderTarget:()=>active,getActiveCubeFace:()=>0,getActiveMipmapLevel:()=>0,getClearColor:c=>c.set(0),getClearAlpha:()=>0,setClearColor(){},setRenderTarget(t){active=t;},render(){}};}
test('Arcus reflection captures complete seat-specific instrument batches, including inherited glTF identities, while excluding glazing',async()=>{
 const api=prepareArcus(await model());
 for(const seat of[0,1]){const options=arcusPanelReflectionOptions(api.model,seat),selected=[];api.model.traverse(o=>{if(options.captureMesh(o))selected.push(o);});
  for(const part of ['rolled black bezel','moulded knob','countersunk steel'])assert(selected.some(o=>o.material.name==='Panel hardware | '+part),part);
  assert(selected.some(o=>o.material.name==='PBR19 | cockpit operating signs'));assert(selected.some(o=>/Nextel_panel_coaming/.test(o.name)));assert(selected.some(o=>/PANEL_COVER/.test(o.name)));
  assert(selected.every(o=>!o.userData.glass));assert(selected.every(o=>!o.name.includes(seat?'FRONT':'REAR')));assert(!selected.some(o=>/WING|PILOT|FUSELAGE/.test(o.name)));assert.equal(selected.length,27);
 }
 api.dispose();
});
test('capture projection stays at measured model scale through translation, yaw and 60-degree banks',async()=>{
 const api=prepareArcus(await model()),aircraft=new THREE.Group();aircraft.add(api.model);aircraft.updateMatrixWorld(true);const r=renderer();let currentScene;
 r.render=scene=>{currentScene=scene;};const capture=bakePanelReflection(r,aircraft,api.getPilotEye(0),[],{resolution:512,...arcusPanelReflectionOptions(api.model,0)});
 const copies=currentScene.children.filter(o=>o.isMesh),original=copies.map(o=>o.matrix.clone()),matrix=capture.aircraftToPanel.clone(),rect=capture.rect.clone();assert.equal(capture.target.width,512);
 for(const bank of[-Math.PI/3,-.3,0,.3,Math.PI/3]){aircraft.position.set(400+bank*20,120,-700);aircraft.rotation.set(.12,1.3,bank);aircraft.updateMatrixWorld(true);capture.update();for(let i=0;i<copies.length;i++)for(let j=0;j<16;j++)assert(Math.abs(copies[i].matrix.elements[j]-original[i].elements[j])<1e-9);assert(capture.rect.equals(rect));assert(capture.aircraftToPanel.equals(matrix));}
 let disposed=0;api.model.traverse(o=>o.material?.addEventListener('dispose',()=>disposed++));capture.dispose();assert.equal(disposed,0);api.dispose();
});
test('Arcus optical finish is opt-in, energy bounded, metric based, and retains authored morphs and lighter wear',async()=>{
 const root=await model(),api=prepareArcus(root),reflection=new THREE.CubeTexture(),binding=bindArcusCanopy(root,{reflection}),m=binding.interior,legacy=createCanopyCues({});
 assert.equal(m.uniforms.uOpticalWearDepth.value,.0000015);assert.equal(m.uniforms.uPanelMaterialFilter.value,1);assert.equal(m.uniforms.uThinSheetReflection.value,1);assert.equal(m.uniforms.uPanelDetailOnly.value,1);assert.equal(m.uniforms.uScratchStrength.value,.35);assert.equal(m.uniforms.uDirtStrength.value,.5);
 assert.equal(legacy.uniforms.uOpticalWearDepth.value,0);assert.equal(legacy.uniforms.uPanelMaterialFilter.value,0);assert.equal(legacy.uniforms.uThinSheetReflection.value,0);assert.equal(legacy.uniforms.uPanelDetailOnly.value,0);
 assert(m.vertexShader.includes('morphnormal_vertex'));assert(m.vertexShader.includes('morphtarget_vertex'));assert(m.fragmentShader.includes('microWear*uOpticalWearDepth'));assert(m.fragmentShader.includes('deviation*=min(1.,.006/'));assert(m.fragmentShader.includes('2.*fresnel/(1.+fresnel)'));assert(m.fragmentShader.includes('min(.60,sheetFresnel)'));assert(m.fragmentShader.includes('cockpitAlpha=reflectionWeight*panel.a'));assert(m.fragmentShader.includes('skyAlpha=reflectionWeight*(1.-panel.a)'));assert(m.fragmentShader.includes('sampleColor.a*edge*confidence'));assert(m.fragmentShader.includes('sky+=panel.rgb*panel.a*.45'));assert(m.fragmentShader.includes('panelRadiance-broad.rgb'));
 binding.dispose();reflection.dispose();legacy.dispose();api.dispose();
});

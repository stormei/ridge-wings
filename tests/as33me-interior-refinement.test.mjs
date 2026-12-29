import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Vector3,Quaternion} from '@babylonjs/core/Maths/math.vector.js';
import {aircraft,group,box,mesh as piece,FlightMaterial} from './fixtures/as33.js';
import {rebaseGeometry} from '../aircraft/as33-me/refinement-geometry.js';
import {loadAS33MeInteriorRefinement} from '../aircraft/as33-me/interior-refinement.js';
const root=new URL('../aircraft/as33-me/',import.meta.url);
const report=JSON.parse(readFileSync(new URL('authoring/interior-quality/interior-report.json',root)));
function glb(name){const b=readFileSync(new URL(name,root));return JSON.parse(b.subarray(20,20+b.readUInt32LE(12)));}
test('interior export matches original material primitives and adds bound seam details',()=>{
 const base=glb('AS33-Me-electric.glb'),patch=glb('AS33-Me-interior-quality.glb');
 const parts=patch.nodes.filter(n=>n.extras?.as33ReplaceName),added=patch.nodes.filter(n=>n.extras?.as33AttachTo);
 assert.equal(parts.length,report.targets.length);assert.equal(added.length,report.added.length);
 for(const part of parts){
  const node=base.nodes.find(n=>n.name===part.extras.as33ReplaceName);assert.ok(node,part.name);
  const materials=base.meshes[node.mesh].primitives.map(p=>base.materials[p.material].name);
  assert.ok(materials.includes(part.extras.as33SourceMaterial),part.extras.as33SourceMaterial);
  assert.equal(patch.meshes[part.mesh].primitives.length,1);
 }
 assert.ok(added.some(n=>n.name.includes('topstitch')),'seat and sidewall seams must be exported');
 assert.ok(added.some(n=>n.name.includes('harness_edge_stitching')||n.name.includes('harness edge stitching')));
 for(const n of added)assert.ok(base.nodes.some(o=>o.name===n.extras.as33AttachTo));
 assert.ok(patch.materials.some(m=>m.name.includes('grey woven seat insert')&&m.normalTexture));
 assert.ok(report.triangles<215000);
 for(const c of Object.values(report.harnessChecks)){assert.equal(c.nonManifoldEdges,0);assert.equal(c.zeroAreaFaces,0);assert.ok(c.volumeM3>0);}
});
test('multi-material replacements retain object identities, child pivots, and canopy parent bindings',async()=>{
 const model=group(),seat=group(),hinge=group();model.attach(seat);model.attach(hinge);seat.name='Seat';hinge.name='Canopy';hinge.position.set(.1,.2,.3);
 const cloth=new FlightMaterial({name:'Cloth'}),trim=new FlightMaterial({name:'Trim'});
 const original=piece(box(),cloth),duplicate=piece(box(),cloth),bolster=piece(box(),trim);
 seat.attach(original);seat.attach(duplicate);seat.attach(bolster);const child=group();original.attach(child);
 const patch=group();
 for(const [material,name]of [[cloth,'Cloth'],[trim,'Trim']]){const p=piece(box(.2,.3,.4),material.clone());p.userData={as33ReplaceName:'Seat',as33SourceMaterial:name,as33MaterialSlot:name==='Cloth'?0:1};patch.attach(p);}
 const detail=piece(box(.01,.02,.03),trim.clone());detail.position.set(.3,.4,.5);detail.userData.as33AttachTo='Canopy';patch.attach(detail);
 const result=await loadAS33MeInteriorRefinement(model,{loadAsync:async()=>({scene:patch})});
 assert.equal(result.replaced.length,2);assert.equal(original.parent,seat);assert.equal(child.parent,original);assert.equal(duplicate.visible,false);
 assert.equal(hinge.children.length,1);const added=hinge.children[0];assert.equal(added.parent,hinge);
 added.geometry.computeBoundingBox();const {min,max}=added.geometry.boundingBox;
 const centre=Vector3.TransformCoordinates(min.add(max).scale(.5),added.node.computeWorldMatrix(true));
 assert.ok(Vector3.Distance(centre,detail.position)<1e-6);
 Quaternion.RotationYawPitchRollToRef(0,0,.4,hinge.quaternion);hinge.updateMatrixWorld(true);assert.equal(added.parent,hinge);
 const again=await loadAS33MeInteriorRefinement(model,{loadAsync:()=>{throw new Error('must not reload');}});assert.equal(again,result);
});
test('a missing material target rejects the entire patch before any replacement',async()=>{
 const model=group(),target=piece(box(),new FlightMaterial({name:'Cloth'}));target.name='Seat';model.attach(target);
 const geometry=target.geometry,patch=group();
 for(const name of ['Cloth','Missing']){const part=piece(box(),new FlightMaterial());part.userData={as33ReplaceName:'Seat',as33SourceMaterial:name};patch.attach(part);}
 await assert.rejects(loadAS33MeInteriorRefinement(model,{loadAsync:async()=>({scene:patch})}),/target missing/);
 assert.equal(target.geometry,geometry);assert.equal(model.userData.as33InteriorRevision,undefined);
});
test('rebuilt seat has forward thigh supports and an open centre cutout',()=>{
 assert.equal(report.revision,57);
 assert.equal(report.seatConsoleIntersectingFacePairs,0,'soft inner padding must clear the fixed stick console');
 const pan=report.seatShapeChecks['Seat cushion'],back=report.seatShapeChecks['Reclined seat back'];
 for(const shape of [pan,back]){assert.equal(shape.euler,2);assert.equal(shape.nonManifoldEdges,0);assert.equal(shape.zeroAreaFaces,0);}
 assert.ok(pan.min[1]<1.12,'thigh supports must extend forward beside the stick');
 assert.ok(pan.max[1]-pan.min[1]>.53,'base must include the long thigh supports');
 assert.ok(back.max[0]-back.min[0]<.42,'backrest is narrower than the inherited 0.5 m oval');
 const patch=glb('AS33-Me-interior-quality.glb');
 assert.ok(patch.materials.some(m=>m.name.includes('grey woven seat insert')&&m.extensions?.KHR_materials_sheen));
 assert.ok(patch.nodes.some(n=>n.extras?.as33HideNames?.includes('Backrest | insert piping')));
});
test('portrait headrest, authored cloth maps, seams and buckle fittings survive export',()=>{
 const shape=report.seatShapeChecks['Adjustable headrest'];
 assert.equal(shape.euler,2);assert.equal(shape.nonManifoldEdges,0);assert.equal(shape.zeroAreaFaces,0);
 assert.ok((shape.max[2]-shape.min[2])/(shape.max[0]-shape.min[0])>1.05,'head pad must be taller than it is wide');
 const patch=glb('AS33-Me-interior-quality.glb'),cloth=patch.materials.find(m=>m.name.includes('grey woven seat insert'));
 assert.ok(cloth.pbrMetallicRoughness.baseColorTexture);assert.ok(cloth.pbrMetallicRoughness.metallicRoughnessTexture);assert.ok(cloth.normalTexture);
 const colourScale=cloth.pbrMetallicRoughness.baseColorTexture.extensions.KHR_texture_transform.scale;
 assert.ok(colourScale.every(s=>Math.abs(s-.12)<1e-6),'broad cloth colour variation must export separately from fine yarn normals');
 const boxing=patch.nodes.find(n=>n.extras?.as33AttachTo==='Adjustable headrest'&&n.name.includes('slot 1'));
 assert.ok(boxing,'dark headrest boxing must follow the adjustable headrest');
 const boxingMaterial=patch.materials[patch.meshes[boxing.mesh].primitives[0].material];
 assert.ok(boxingMaterial.name.includes('charcoal padded seat binding'));
 assert.ok(patch.nodes.some(n=>n.name.includes('headrest double topstitch')&&n.extras?.as33AttachTo==='Adjustable headrest'));
 const body=patch.nodes.find(n=>n.extras?.as33ReplaceName==='Harness quick-release body');
 const centre=node=>{const primitive=patch.meshes[node.mesh].primitives[0],a=patch.accessors[primitive.attributes.POSITION];return a.min.map((v,i)=>(v+a.max[i])/2);};
 const c=centre(body),screws=patch.nodes.filter(n=>n.name.includes('captive satin screw'));
 assert.equal(screws.length,2);
 for(const screw of screws){assert.equal(screw.extras.as33AttachTo,'Harness quick-release body');const p=centre(screw);assert.ok(Math.hypot(...p.map((v,i)=>v-c[i]))<.026,'captive heads must sit on the relocated buckle');}
});
test('fitted harness clears the padding without floating far from the upholstery',()=>{
 assert.equal(Object.keys(report.harnessFitChecks).length,4);
 for(const [name,fit]of Object.entries(report.harnessFitChecks)){
  assert.ok(fit.minimumPaddingClearanceM>=0,name+' must not cut into the cushion');
  assert.ok(fit.minimumPaddingClearanceM<.001,name+' must rest close to the padding');
  assert.ok(fit.maximumPaddingDistanceM<.012,name+' must not bridge far above the seat');
 }
});
test('airbrake installation joins the grip to a fixed rail and retains native carriage travel',()=>{
 const patch=glb('AS33-Me-interior-quality.glb'),base=glb('AS33-Me-electric.glb');
 assert.ok(report.controlMounts.linerFacesRemoved>0,'liner must have a real control opening');
 const rail=patch.nodes.find(n=>n.name.includes('exposed longitudinal guide rail'));
 assert.equal(rail.extras.as33AttachTo,'Port airbrake track mount');
 const neck=patch.nodes.find(n=>n.extras?.as33ReplaceName==='Port | airbrake linkage');
 const grip=patch.nodes.find(n=>n.extras?.as33ReplaceName==='Port | blue airbrake handle');
 const bounds=node=>patch.accessors[patch.meshes[node.mesh].primitives[0].attributes.POSITION];
 const support=[neck,...patch.nodes.filter(o=>o.extras?.as33AttachTo==='Port | airbrake linkage')].map(bounds);
 const n={min:[0,1,2].map(i=>Math.min(...support.map(a=>a.min[i]))),max:[0,1,2].map(i=>Math.max(...support.map(a=>a.max[i])))};
 const g=bounds(grip),r=bounds(rail);
 assert.ok(n.max[1]>=g.max[1],'grip support must reach above the blue handle');
 assert.ok(n.min[1]<g.max[1],'neck must overlap the grip attachment');
 const carriage=base.nodes.find(o=>o.name==='Airbrake carriage');
 assert.ok(carriage.children.includes(base.nodes.findIndex(o=>o.name==='Port | airbrake linkage')));
 // Native carriage moves 129 mm aft (+Blender Y, -glTF Z).
 assert.ok(n.min[2]-.129>=r.min[2]-.001,'moving sleeve must remain on the rail at full extension');
 assert.ok(n.max[2]<=r.max[2]+.001,'moving sleeve must remain on the rail when closed');
 const trim=patch.nodes.find(o=>o.name.includes('sliding indicator shoe'));
 assert.equal(trim.extras.as33AttachTo,'Cockpit trim indicator');
});

test('stick fascia and button materials do not reuse carbon or cabin-shadow atlases',()=>{
 const patch=glb('AS33-Me-interior-quality.glb');
 const materials=patch.materials.filter(m=>/AS33 stick \| (matte remote fascia|tactile button cap|button seating gasket)/.test(m.name));
 assert.ok(materials.length>=3);
 for(const material of materials){assert.ok(!material.occlusionTexture);assert.ok(!material.normalTexture);assert.ok(!material.pbrMetallicRoughness.baseColorTexture);assert.equal(material.pbrMetallicRoughness.metallicFactor,0);}
});

test('seat-base correction preserves accepted backrest and headrest geometry',()=>{
 function payload(name){const b=readFileSync(new URL(name,root));const doc=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)));return {b,doc,bin:28+b.readUInt32LE(12)};}
 const previous=payload('AS33-Me-interior-quality-v40.glb'),current=payload('AS33-Me-interior-quality.glb');
 function attributes(file,node){const p=file.doc.meshes[node.mesh].primitives[0];return Object.fromEntries(Object.entries(p.attributes).filter(([key])=>key!=='TEXCOORD_1').map(([key,index])=>{const a=file.doc.accessors[index],v=file.doc.bufferViews[a.bufferView],components={SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[a.type],bytes={5126:4,5125:4,5123:2,5121:1}[a.componentType];const start=file.bin+(v.byteOffset||0)+(a.byteOffset||0);return [key,file.b.subarray(start,start+a.count*components*bytes)];}));}
 for(const name of ['Seat cushion','Seat | under-pan and return lip','Stick | fixed gaiter mounting tunnel','Reclined seat back','Adjustable headrest','Seat | contoured rear shell','Seat | headrest rear cap']){
  const oldNodes=previous.doc.nodes.filter(n=>n.extras?.as33ReplaceName===name);
  assert.ok(oldNodes.length,name);
  for(const old of oldNodes){const now=current.doc.nodes.find(n=>n.extras?.as33ReplaceName===name&&n.extras.as33MaterialSlot===old.extras.as33MaterialSlot);assert.ok(now);assert.deepEqual(attributes(current,now),attributes(previous,old),name);}
 }
 // The opening must be empty at the stick, with padding present on both sides.
 const file=current,positions=[];
 for(const n of file.doc.nodes.filter(n=>n.extras?.as33ReplaceName==='Seat cushion')){const raw=attributes(file,n).POSITION;for(let i=0;i<raw.length;i+=12)positions.push([raw.readFloatLE(i),raw.readFloatLE(i+4),raw.readFloatLE(i+8)]);}
 assert.ok(!positions.some(([x,y,z])=>Math.hypot(x,z+1.235)<.048&&y>.39),'stick opening stays open');
 for(const sign of [-1,1])assert.ok(positions.some(([x,y,z])=>sign*x>.13&&sign*x<.19&&z> -1.24&&y>.4),'each thigh support reaches forward');
});

test('photo-corrected footwell is closed and sidewalls use moulded finish without upholstery seams',()=>{
 const patch=glb('AS33-Me-interior-quality.glb');
 assert.equal(Object.keys(report.pedals.structure.meshChecks).length,17);
 for(const [name,check]of Object.entries(report.pedals.structure.meshChecks)){assert.equal(check.nonManifoldEdges,0,name);assert.equal(check.zeroAreaFaces,0,name);}
 assert.ok(!patch.nodes.some(n=>n.name.includes('Interior topstitch |')&&n.name.includes('fitted console liner')));
 assert.ok(!patch.nodes.some(n=>/cradle web|tub saddle|fixed mounting tray/.test(n.name)));
 const floor=patch.materials.find(m=>m.name.startsWith('AS33 pedals | moulded grey footwell'));
 assert.ok(floor.normalTexture,'fine grain must survive glTF export');
 assert.ok(floor.pbrMetallicRoughness.roughnessFactor>.7);
});

test('rear removable panels export closed surfaces and captive fasteners',()=>{
 const checks=report.sidewallShellFit.rearMeshChecks;
 assert.equal(Object.keys(checks).length,12);
 for(const [name,check]of Object.entries(checks)){assert.equal(check.nonManifoldEdges,0,name);assert.equal(check.zeroAreaFaces,0,name);}
});

test('side-to-floor returns export closed smooth surfaces',()=>{
 const checks=report.sidewallShellFit.floorMeshChecks;assert.equal(Object.keys(checks).length,2);
 for(const [name,check]of Object.entries(checks)){assert.equal(check.nonManifoldEdges,0,name);assert.equal(check.zeroAreaFaces,0,name);}
});

test('rounded recesses and narrow panel joints export closed surfaces',()=>{
 const details=report.panelDetails;assert.equal(details.seams.length,4);
 for(const seam of details.seams)assert.ok(seam.widthM<.001,'panel joints must remain fine instead of broad black bars');
 for(const [name,check]of Object.entries(details.meshChecks)){assert.equal(check.nonManifoldEdges,0,name);assert.equal(check.zeroAreaFaces,0,name);}
});

test('console trim continues forward and aft with nearly flush shell returns',()=>{
 const transitions=report.sidewallShellFit.longitudinalTransitions;
 assert.equal(Object.keys(transitions).length,2);
 for(const [name,section] of Object.entries(transitions)){
  assert.ok(section.frontM<.80,name+' must extend toward the pedal footwell');
  assert.ok(section.rearM>1.84,name+' must meet the rear cockpit lining');
  for(const end of section.ends){
   assert.ok(end.vertices>8,'the return must retain a shaped cross section');
   assert.ok(end.minimumShellInsetM>=0,'trim ends must remain inside the shell');
   assert.ok(end.maximumShellInsetM<.0005,'ends must blend flush instead of showing a thick console cap');
  }
 }
});

test('dashboard crash pad continues down the fascia and returns into the hinged hood',()=>{
 const rim=report.dashboardRim;
 assert.equal(rim.nonManifoldEdges,0);assert.equal(rim.zeroAreaFaces,0);
 assert.ok(rim.lowerReturnZ<.565,'the pad must reach the lower outer corners instead of stopping at upper-gauge height');
 assert.equal(rim.parent,'Instrument faces • photo layout');
 assert.ok(rim.endpointHoodDistanceM.every(d=>d<.001),'tapered ends must meet the hood');
 assert.ok(Math.abs(rim.endpointsM[0][0]+rim.endpointsM[1][0])<.0001);
 const patch=glb('AS33-Me-interior-quality.glb'),quality=glb('AS33-Me-reference-quality.glb');
 const node=patch.nodes.find(n=>n.extras?.as33ReplaceName==='Instrument hood | padded upper lip');
 const previous=quality.nodes.find(n=>n.extras?.as33ReplaceName==='Instrument hood | padded upper lip');
 const material=quality.materials[quality.meshes[previous.mesh].primitives[0].material].name;
 assert.ok(node.extras.as33SourceMaterialAliases.includes(material),'replacement must match the calibrated panel material already loaded by the viewer');
});

test('interior replacement resolves explicitly declared calibrated material aliases',async()=>{
 const model=group(),target=piece(box(),new FlightMaterial({name:'Calibrated crash pad'}));target.name='Hood';model.attach(target);
 const part=piece(box(.1,.2,.3),new FlightMaterial());part.userData={as33ReplaceName:'Hood',as33SourceMaterial:'Original crash pad',as33SourceMaterialAliases:['Calibrated crash pad']};
 const patch=group();patch.attach(part);const original=target.geometry;
 await loadAS33MeInteriorRefinement(model,{loadAsync:async()=>({scene:patch})});
 assert.notEqual(target.geometry,original);assert.equal(target.material,part.material);
});

test('forward dashboard cover reaches toward the nose with a closed shell and glazing clearance',()=>{
 const cover=report.dashboardCover;
 assert.ok(cover.forwardM<.45,'cover must continue toward the forward canopy frame');
 assert.ok(cover.previousForwardM-cover.forwardM>.35,'short instrument pod must become a full forward cover');
 assert.equal(cover.parent,'Forward canopy hinge');
 assert.equal(cover.nonManifoldEdges,0);assert.equal(cover.zeroAreaFaces,0);
 assert.ok(cover.canopySamples>300);
 assert.ok(cover.minimumVerticalGlazingClearanceM>=.0014,'cover must stay below the acrylic');
 const pedalAsset=glb('AS33-Me-interior-quality.glb');
 const pedalTop=Math.max(...pedalAsset.nodes.filter(n=>n.extras?.as33ReplaceName?.startsWith('Pedal | tread plate')).flatMap(n=>pedalAsset.meshes[n.mesh].primitives.map(p=>pedalAsset.accessors[p.attributes.POSITION].max[1])));
 assert.ok(cover.minimumForwardUndersideM-pedalTop>.025,'cover must retain at least 25 mm above the pedal toes');
 const patch=glb('AS33-Me-interior-quality.glb'),quality=glb('AS33-Me-reference-quality.glb');
 const node=patch.nodes.find(n=>n.extras?.as33ReplaceName==='Instrument panel and coaming');
 const before=quality.nodes.find(n=>n.extras?.as33ReplaceName==='Instrument panel and coaming');
 assert.ok(node.extras.as33SourceMaterialAliases.includes(quality.materials[quality.meshes[before.mesh].primitives[0].material].name));
});

test('forward cover reaches the closed canopy nose without crossing the glazing',()=>{
 const cover=report.dashboardCover;
 assert.ok(cover.forwardM-cover.nativeFrameFrontM<.002,'leading edge must reach the closed canopy nose');
 assert.ok(cover.edgeFitSamples>10,'check both forward side returns, not only the tip');
 assert.equal(cover.canopyEdgeCrossings,0,'cover edges must not penetrate the acrylic');
 assert.equal(cover.selfIntersectionPairs,0,'polished shell must not contain internal folds');
 assert.equal(cover.originalObjectPreserved,'Instrument panel and coaming');
});

test('fitted forward cover stays within 2 mm of the bonded canopy surround',async()=>{
 // Revision 57 predates the cockpit-fit overlay, which replaces both surfaces.
 const {scene}=await aircraft('as33-me/AS33-Me-cockpit-fit.glb');
 scene.updateMatrixWorld(true);
 function geometry(name,material){
  const mesh=scene.children.find(({userData})=>userData.as33ReplaceName===name&&userData.as33SourceMaterial===material);
  assert.ok(mesh?.isMesh,`${name} / ${material}`);
  return rebaseGeometry(mesh,scene);
 }
 const cover=geometry('Instrument panel and coaming','RB | Satin black').attributes.position;
 const {attributes:{position},index}=geometry('Canopy • faired acrylic','Canopy bonded border');
 // The first row of the exported NURBS shell runs from one side return to the other.
 const min=new Vector3(Infinity,Infinity,Infinity),max=min.negate(),nearest=new Vector3();
 // Work in millimetres so tiny bonded-border triangles clear Babylon’s
 // degeneracy threshold. Keep all assertions in metres.
 const vertex=j=>Vector3.FromArray(position.array,3*index.getX(j)).scaleInPlace(1000);
 for(let i=0;i<80;i++){
  const point=Vector3.FromArray(cover.array,3*i);
  min.minimizeInPlace(point);max.maximizeInPlace(point);point.scaleInPlace(1000);
  let gap=Infinity;
  for(let j=0;j<index.count;j+=3){
   gap=Math.min(gap,Vector3.ProjectOnTriangleToRef(point,vertex(j),vertex(j+1),vertex(j+2),nearest)/1000);
  }
  assert.ok(gap<.002,`cover sample ${i} is ${(gap*1000).toFixed(3)} mm from the surround`);
 }
 assert.ok(min.x<-.20&&max.x>.20&&max.z>-.415,'samples must span both returns and the nose');
});

test('AS33 forward cover exports the same satin-black PBR material as the rebuilt Discus 2c',()=>{
 const sourceBytes=readFileSync(new URL('../discus2c-rebuild/discus2c-rebuilt.glb',root));
 const source=JSON.parse(sourceBytes.subarray(20,20+sourceBytes.readUInt32LE(12)));
 const reference=source.materials.find(m=>m.name==='RB | Satin black');
 const patch=glb('AS33-Me-interior-quality.glb'),node=patch.nodes.find(n=>n.extras?.as33ReplaceName==='Instrument panel and coaming');
 const actual=patch.materials[patch.meshes[node.mesh].primitives[0].material];
 assert.equal(actual.name,reference.name);assert.equal(actual.doubleSided,reference.doubleSided);
 const a=actual.pbrMetallicRoughness,b=reference.pbrMetallicRoughness;
 for(const [i,value]of b.baseColorFactor.entries())assert.ok(Math.abs(a.baseColorFactor[i]-value)<1e-7);
 assert.ok(Math.abs(a.roughnessFactor-b.roughnessFactor)<1e-7);assert.equal(a.metallicFactor,b.metallicFactor);
 assert.equal(actual.normalTexture,reference.normalTexture);assert.equal(actual.occlusionTexture,reference.occlusionTexture);
 assert.deepEqual(actual.extensions,reference.extensions,'use the same standard metallic/roughness shader without extra coating or specular overrides');
});

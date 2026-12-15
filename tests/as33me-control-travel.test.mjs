import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Group,Mesh,BufferGeometry,BufferAttribute,MeshStandardMaterial,Matrix4,Vector3,Triangle,AnimationMixer,AnimationClip,VectorKeyframeTrack,QuaternionKeyframeTrack,LoopOnce,Raycaster,DoubleSide,Box3} from 'three';
import {loadAS33MeInteriorRefinement} from '../aircraft/as33-me/interior-refinement.js';
const root=new URL('../aircraft/as33-me/',import.meta.url);
function asset(name){
 const bytes=readFileSync(new URL(name,root)),length=bytes.readUInt32LE(12),doc=JSON.parse(bytes.subarray(20,20+length)),binary=bytes.subarray(28+length);
 return {doc,read(index){const a=doc.accessors[index],view=doc.bufferViews[a.bufferView],components={SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[a.type],offset=(view.byteOffset??0)+(a.byteOffset??0),values=[];
  const step={5126:4,5125:4,5123:2}[a.componentType],read=a.componentType===5126?'readFloatLE':a.componentType===5125?'readUInt32LE':'readUInt16LE';
  for(let i=0;i<a.count;i++)for(let c=0;c<components;c++)values.push(binary[read](offset+i*(view.byteStride??components*step)+c*step));return values;}};
}
function transform(object,node){
 if(node.matrix){object.matrix.fromArray(node.matrix);object.matrix.decompose(object.position,object.quaternion,object.scale);}
 if(node.translation)object.position.fromArray(node.translation);if(node.rotation)object.quaternion.fromArray(node.rotation);if(node.scale)object.scale.fromArray(node.scale);
}
function nativeScene(base){
 const nodes=base.doc.nodes.map(node=>{const group=new Group();group.name=node.name;transform(group,node);
  if(node.mesh!==undefined)for(const primitive of base.doc.meshes[node.mesh].primitives){const geometry=new BufferGeometry();if(node.name==='Stick | gathered red leather gaiter'){geometry.setAttribute('position',new BufferAttribute(new Float32Array(base.read(primitive.attributes.POSITION)),3));if(primitive.indices!==undefined)geometry.setIndex(base.read(primitive.indices));}const mesh=new Mesh(geometry,new MeshStandardMaterial());mesh.material.name=base.doc.materials[primitive.material].name;group.add(mesh);}return group;});
 for(let i=0;i<nodes.length;i++)for(const child of base.doc.nodes[i].children??[])nodes[i].add(nodes[child]);
 const model=new Group();for(const i of base.doc.scenes[base.doc.scene??0].nodes)model.add(nodes[i]);model.updateMatrixWorld(true);return {model,nodes};
}
function patchScene(patch){
 const nodes=patch.doc.nodes.map(node=>{let object=new Group();
  if(node.mesh!==undefined){const primitive=patch.doc.meshes[node.mesh].primitives[0],geometry=new BufferGeometry();geometry.setAttribute('position',new BufferAttribute(new Float32Array(patch.read(primitive.attributes.POSITION)),3));if(primitive.indices!==undefined)geometry.setIndex(patch.read(primitive.indices));const material=new MeshStandardMaterial();material.name=patch.doc.materials[primitive.material].name;object=new Mesh(geometry,material);}
  object.name=node.name;object.userData={...node.extras};transform(object,node);return object;});
 for(let i=0;i<nodes.length;i++)for(const child of patch.doc.nodes[i].children??[])nodes[i].add(nodes[child]);const scene=new Group();for(const i of patch.doc.scenes[patch.doc.scene??0].nodes)scene.add(nodes[i]);return scene;
}
function nativeClip(base,nodes,name){
 const animation=base.doc.animations.find(a=>a.name===name),tracks=[];
 for(const channel of animation.channels){const sampler=animation.samplers[channel.sampler],node=nodes[channel.target.node],quaternion=channel.target.path==='rotation',property=quaternion?'quaternion':channel.target.path==='translation'?'position':'scale';
  const Track=quaternion?QuaternionKeyframeTrack:VectorKeyframeTrack;tracks.push(new Track(node.uuid+'.'+property,base.read(sampler.input),base.read(sampler.output)));}
 return new AnimationClip(name,-1,tracks);
}
function surfaceDistance(mesh,point){
 const local=mesh.worldToLocal(point.clone()),position=mesh.geometry.attributes.position,index=mesh.geometry.index,triangle=new Triangle(),nearest=new Vector3();let distance=Infinity;
 for(let i=0;i<(index?.count??position.count);i+=3){triangle.a.fromBufferAttribute(position,index?index.getX(i):i);triangle.b.fromBufferAttribute(position,index?index.getX(i+1):i+1);triangle.c.fromBufferAttribute(position,index?index.getX(i+2):i+2);triangle.closestPointToPoint(local,nearest);distance=Math.min(distance,nearest.distanceTo(local));}return distance;
}
test('exported ergonomic grips, trim shoe and canopy faces stay connected at 21 native poses',async()=>{
 const base=asset('AS33-Me-electric.glb'),patch=asset('AS33-Me-interior-quality.glb'),{model,nodes}=nativeScene(base);
 await loadAS33MeInteriorRefinement(model,{loadAsync:async()=>({scene:patchScene(patch)})});
 model.updateMatrixWorld(true);
 const find=name=>model.getObjectByName(name),carriage=find('Airbrake carriage'),grip=find('Port | blue airbrake handle').children.find(o=>o.isMesh),trim=find('Cockpit trim indicator');
 const palm=find('Port | black flap handle').children.find(o=>o.isMesh),flapArm=find('Port | flap lever bent arm');
 const palmAnchor=flapArm.worldToLocal(new Vector3(.241,.535,-1.1815));
 const shoe=trim.children.find(o=>o.userData.as33AttachTo==='Cockpit trim indicator'),rail=find('Port airbrake track mount').children.find(o=>o.name.includes('exposed longitudinal guide rail'));
 assert.ok(shoe&&rail,'moving shoe and fixed guide must survive runtime patching');
 const neckAnchor=carriage.worldToLocal(new Vector3(.2215,.509,-1.159)),railA=new Vector3(.246,.517,-1.096),railB=new Vector3(.246,.517,-1.308),sleeveAnchor=carriage.worldToLocal(new Vector3(.246,.517,-1.159));
 const fixedRail=rail.matrixWorld.clone(),shoeLocal=shoe.matrix.clone();
 const labels=nodes.filter(o=>o.name.startsWith('Canopy catch | coloured pictogram'));
 const relative=labels.map(o=>{model.updateMatrixWorld(true);const pivot=o.parent;return new Matrix4().copy(pivot.matrixWorld).invert().multiply(o.matrixWorld);});
 const mixer=new AnimationMixer(model),actions=['Airbrakes','PitchTrim','Canopy','FlapDetents'].map(name=>{const action=mixer.clipAction(nativeClip(base,nodes,name));action.setLoop(LoopOnce,1);action.clampWhenFinished=true;action.play();action.paused=true;return action;});
 for(let sample=0;sample<=20;sample++){
  const t=sample/20;for(const action of actions)action.time=action.getClip().duration*t;mixer.update(0);model.updateMatrixWorld(true);
  assert.ok(surfaceDistance(grip,carriage.localToWorld(neckAnchor.clone()))<.006,'blue grip must meet its neck at pose '+t);
  assert.ok(surfaceDistance(palm,flapArm.localToWorld(palmAnchor.clone()))<.006,'palm grip must meet its unlocking arm at pose '+t);
  const sleeve=carriage.localToWorld(sleeveAnchor.clone());assert.ok(Math.abs(sleeve.x-railA.x)<1e-5&&Math.abs(sleeve.y-railA.y)<1e-5,'sleeve must remain coaxial with the rail');assert.ok(sleeve.z>=railB.z+.012&&sleeve.z<=railA.z-.012,'sleeve must remain within guide ends');
  assert.ok(rail.matrixWorld.elements.every((v,i)=>Math.abs(v-fixedRail.elements[i])<1e-7),'guide must stay fixed');
  assert.ok(shoe.matrix.elements.every((v,i)=>Math.abs(v-shoeLocal.elements[i])<1e-7),'trim shoe must retain its moving mount');
  shoe.geometry.computeBoundingBox();const worldShoe=shoe.localToWorld(shoe.geometry.boundingBox.getCenter(new Vector3()));assert.ok(-worldShoe.z>=1.325&&-worldShoe.z<=1.403,'trim shoe must stay inside its guide');
  labels.forEach((label,i)=>{const current=new Matrix4().copy(label.parent.matrixWorld).invert().multiply(label.matrixWorld);assert.ok(current.elements.every((v,j)=>Math.abs(v-relative[i].elements[j])<1e-7),'canopy markings must stay on their native release pivots');});
 }
 const report=JSON.parse(readFileSync(new URL('authoring/interior-quality/interior-report.json',root)));
 for(const name of ['Port | black flap handle','Port | blue airbrake handle']){const shape=report.seatShapeChecks[name];assert.equal(shape.nonManifoldEdges,0);assert.equal(shape.zeroAreaFaces,0);assert.equal(shape.euler,2);}
 const scaleNode=patch.doc.nodes.find(o=>o.extras?.as33ReplaceName==='Flap selector | detent scale backing');
 const scale=patch.doc.meshes[scaleNode.mesh].primitives[0],positions=patch.read(scale.attributes.POSITION),uvs=patch.read(scale.attributes.TEXCOORD_0);
 const scalePanels=model.getObjectByName('Port | fitted console liner').children.filter(o=>o.isMesh&&o.userData.as33InteriorRefinement&&!o.userData.as33InteriorSuperseded);
 let topVertices=0;
 // glTF flips Blender's UV V axis during export.
 for(let i=0;i<positions.length/3;i++)if(1-uvs[i*2+1]>report.flapIndex.atlasCutV+.005){const point=new Vector3(positions[i*3],positions[i*3+1],positions[i*3+2]);assert.ok(Math.min(...scalePanels.map(mesh=>surfaceDistance(mesh,point)))<.0004,'number strip must conform to corrected upper ledge');topVertices++;}
 assert.ok(topVertices>20,'top scale must retain a conforming surface');
 const whiteNode=patch.doc.nodes.find(o=>o.extras?.as33ReplaceName==='Port | flap lever bent arm'&&o.extras.as33MaterialSlot===1);
 const white=patch.read(patch.doc.meshes[whiteNode.mesh].primitives[0].attributes.POSITION);let minX=Infinity,maxX=-Infinity,low=Infinity,high=-Infinity;
 for(let i=0;i<white.length;i+=3){minX=Math.min(minX,white[i]);maxX=Math.max(maxX,white[i]);low=Math.min(low,white[i+1]);high=Math.max(high,white[i+1]);}
 assert.ok(minX<.260&&maxX>.2735,'white pointer must bend over and overlap the flap scale');
 for(let i=0;i<white.length;i+=3)if(white[i]>.2665)assert.ok(white[i+1]>.5578&&white[i+1]<.5592,'upper pointer must be one straight horizontal blade above the label');
 assert.ok(low<.552&&high>.5585,'straight white arrow must retain a readable height');

});

test('white pointer clears panel side and top at every detent and throughout unlocking travel',async()=>{
 const base=asset('AS33-Me-electric.glb'),patch=asset('AS33-Me-interior-quality.glb'),{model,nodes}=nativeScene(base);
 await loadAS33MeInteriorRefinement(model,{loadAsync:async()=>({scene:patchScene(patch)})});model.updateMatrixWorld(true);
 const arm=model.getObjectByName('Port | flap lever bent arm'),white=arm.children.filter(o=>o.isMesh&&!o.userData.as33InteriorSuperseded)[1];
 const panel=model.getObjectByName('Port | fitted console liner').children.filter(o=>o.isMesh&&o.userData.as33InteriorRefinement&&!o.userData.as33InteriorSuperseded);
 for(const mesh of panel)mesh.material.side=DoubleSide;
 const mixer=new AnimationMixer(model),clip=nativeClip(base,nodes,'FlapDetents'),action=mixer.clipAction(clip);action.setLoop(LoopOnce,1);action.clampWhenFinished=true;action.play();action.paused=true;
 const ray=new Raycaster(),point=new Vector3(),direction=new Vector3(1,0,0),positions=white.geometry.attributes.position;let min=Infinity,maxLocked=-Infinity,hits=0;
 for(let sample=0;sample<=140;sample++){
  action.time=clip.duration*sample/140;mixer.update(0);model.updateMatrixWorld(true);let count=0;
  for(let i=0;i<positions.count;i++){
   point.fromBufferAttribute(positions,i);white.localToWorld(point);const top=point.x>.264;
   if(!top&&point.y>.5565)continue;
   if(top)ray.set(new Vector3(point.x,.65,point.z),new Vector3(0,-1,0));else ray.set(new Vector3(0,point.y,point.z),direction);const hit=ray.intersectObjects(panel,false)[0];if(!hit)continue;
   const gap=top?point.y-hit.point.y:hit.point.x-point.x;min=Math.min(min,gap);hits++;count++;
   assert.ok(gap>.0001,`pointer intersects panel at ${action.time.toFixed(3)}s: ${(gap*1000).toFixed(3)} mm`);
   if(sample%20===0)maxLocked=Math.max(maxLocked,Math.min(...panel.map(mesh=>surfaceDistance(mesh,point))));
  }
  if(sample%20===0)assert.ok(count>20,'each detent must retain the pointer beside and above the panel');
 }
 assert.ok(hits>1000);assert.ok(maxLocked<.008,'locked pointer must stay close to the console: '+maxLocked);
 console.log(`Pointer sweep: 141 poses, min clearance ${(min*1000).toFixed(3)} mm, locked maximum ${(maxLocked*1000).toFixed(3)} mm`);
});

test('complete flap arm and white tip never cross the sidewall surface during movement',async()=>{
 const base=asset('AS33-Me-electric.glb'),patch=asset('AS33-Me-interior-quality.glb'),{model,nodes}=nativeScene(base);
 await loadAS33MeInteriorRefinement(model,{loadAsync:async()=>({scene:patchScene(patch)})});model.updateMatrixWorld(true);
 const arm=model.getObjectByName('Port | flap lever bent arm').children.filter(o=>o.isMesh&&!o.userData.as33InteriorSuperseded);
 let panel=model.getObjectByName('Port | fitted console liner').children.filter(o=>o.isMesh&&o.userData.as33InteriorRefinement&&!o.userData.as33InteriorSuperseded);
 for(const mesh of panel)mesh.material.side=DoubleSide;
 const edges=arm.map(mesh=>{const position=mesh.geometry.attributes.position,index=mesh.geometry.index,seen=new Set(),result=[];
  for(let i=0;i<(index?.count??position.count);i+=3){const triangle=[0,1,2].map(j=>index?index.getX(i+j):i+j);
   for(let j=0;j<3;j++){const a=new Vector3().fromBufferAttribute(position,triangle[j]),b=new Vector3().fromBufferAttribute(position,triangle[(j+1)%3]);const names=[a.toArray().map(v=>v.toFixed(7)).join(','),b.toArray().map(v=>v.toFixed(7)).join(',')].sort(),key=names.join('/');if(seen.has(key))continue;seen.add(key);result.push([a,b]);}}
  return {mesh,edges:result};});
 const mixer=new AnimationMixer(model),clip=nativeClip(base,nodes,'FlapDetents'),action=mixer.clipAction(clip);action.setLoop(LoopOnce,1);action.clampWhenFinished=true;action.play();action.paused=true;
 // Restrict the static panel mesh to triangles in the complete swept box.
 // This preserves exact edge/triangle checks without scanning distant trim.
 const swept=new Box3(),worldPoint=new Vector3();
 for(let sample=0;sample<=280;sample++){action.time=clip.duration*sample/280;mixer.update(0);model.updateMatrixWorld(true);for(const mesh of arm){const p=mesh.geometry.attributes.position;for(let i=0;i<p.count;i++){worldPoint.fromBufferAttribute(p,i);mesh.localToWorld(worldPoint);swept.expandByPoint(worldPoint);}}}
 swept.expandByScalar(.0001);
 const triangleBox=new Box3();panel=panel.map(mesh=>{const p=mesh.geometry.attributes.position,index=mesh.geometry.index,vertices=[];
  for(let i=0;i<(index?.count??p.count);i+=3){const points=[0,1,2].map(j=>mesh.localToWorld(new Vector3().fromBufferAttribute(p,index?index.getX(i+j):i+j)));triangleBox.setFromPoints(points);if(triangleBox.intersectsBox(swept))for(const point of points)vertices.push(...point.toArray());}
  const geometry=new BufferGeometry();geometry.setAttribute('position',new BufferAttribute(new Float32Array(vertices),3));return new Mesh(geometry,new MeshStandardMaterial({side:DoubleSide}));});
 const ray=new Raycaster(),a=new Vector3(),b=new Vector3(),direction=new Vector3();let checked=0;
 for(let sample=0;sample<=280;sample++){
  action.time=clip.duration*sample/280;mixer.update(0);model.updateMatrixWorld(true);
  for(const part of edges)for(const [start,end]of part.edges){a.copy(start);b.copy(end);part.mesh.localToWorld(a);part.mesh.localToWorld(b);direction.subVectors(b,a);const length=direction.length();if(length<1e-7)continue;
   ray.set(a,direction.normalize());ray.near=1e-7;ray.far=length-1e-7;const intersections=ray.intersectObjects(panel,false);
   assert.equal(intersections.length,0,`arm crosses panel at ${action.time.toFixed(4)}s, edge ${a.toArray()} to ${b.toArray()}`);checked++;
  }
 }
 console.log(`Full arm sweep: 281 poses, ${checked} triangle-edge intersection checks`);
});

test('stick remodel has closed editable cages and retains buttons and seams on both native pivots',async()=>{
 const base=asset('AS33-Me-electric.glb'),patch=asset('AS33-Me-interior-quality.glb'),old=asset('AS33-Me-interior-quality-v22.glb');
 const report=JSON.parse(readFileSync(new URL('authoring/interior-quality/interior-report.json',root)));
 assert.equal(Object.keys(report.stick.cages).length,11);assert.equal(report.stick.buttons.length,6);assert.equal(report.stick.fastenerCount,4);assert.equal(report.stick.navigationMarkings,4);assert.equal(report.stick.leatherStitches,54);for(const button of report.stick.buttons)assert.ok(button.topDepthM<=.0066);assert.ok(report.stick.gaiter.includes('Original'));assert.ok(!patch.doc.nodes.some(n=>n.extras?.as33ReplaceName==='Stick | gathered red leather gaiter'),'original boot must not be replaced by the patch');
 const hidden=patch.doc.nodes.flatMap(n=>n.extras?.as33HideNames??[]);assert.equal(hidden.filter(n=>n.startsWith('Remote | countersunk screw')).length,4,'duplicate source screw heads must be hidden');
 for(const cage of Object.values(report.stick.cages)){assert.equal(cage.euler,2);assert.equal(cage.nonManifoldEdges,0);assert.equal(cage.zeroAreaFaces,0);assert.ok(cage.quadFaces>90);}
 // The number strip is intentionally re-seated on the corrected sill-height
 // ledge; its surface contact is tested separately above.
 for(const name of ['Port | flap lever bent arm','Port | black flap handle']){
  const previous=old.doc.nodes.filter(o=>o.extras?.as33ReplaceName===name),current=patch.doc.nodes.filter(o=>o.extras?.as33ReplaceName===name);assert.equal(current.length,previous.length);
  for(let j=0;j<current.length;j++){
   const a=patch.doc.meshes[current[j].mesh].primitives[0],b=old.doc.meshes[previous[j].mesh].primitives[0];
   for(const attribute of ['POSITION','NORMAL','TEXCOORD_0']){assert.equal(a.attributes[attribute]===undefined,b.attributes[attribute]===undefined);if(a.attributes[attribute]!==undefined)assert.deepEqual(patch.read(a.attributes[attribute]),old.read(b.attributes[attribute]),name+' must remain unchanged');}
  }
 }
 const {model,nodes}=nativeScene(base);await loadAS33MeInteriorRefinement(model,{loadAsync:async()=>({scene:patchScene(patch)})});model.updateMatrixWorld(true);
 const trimArm=model.getObjectByName('Stick | trim release paddle arm'),trimPad=model.getObjectByName('Stick | trim trigger pad').children.find(o=>o.isMesh);
 assert.equal(trimArm.parent.name,'Stick roll pivot');assert.equal(trimPad.parent.parent.name,'Stick roll pivot');const trimContact=trimArm.worldToLocal(new Vector3(.006,.529,-1.218));
 const gripSurfaces=model.getObjectByName('Stick | waisted leather handgrip').children.filter(o=>o.isMesh&&!o.userData.as33InteriorSuperseded);for(const mesh of gripSurfaces)mesh.material.side=DoubleSide;
 const gapRay=new Raycaster(),padPosition=trimPad.geometry.attributes.position,padPoint=new Vector3();let minFingerGap=Infinity,gapSamples=0;
 for(let i=0;i<padPosition.count;i++){padPoint.fromBufferAttribute(padPosition,i);trimPad.localToWorld(padPoint);gapRay.set(new Vector3(padPoint.x,padPoint.y,0),new Vector3(0,0,-1));const hit=gapRay.intersectObjects(gripSurfaces,false)[0];if(hit){minFingerGap=Math.min(minFingerGap,padPoint.z-hit.point.z);gapSamples++;}}
 assert.ok(gapSamples>20);assert.ok(minFingerGap>.001,'rear green paddle must have a real finger gap from the leather grip');console.log(`Rear trim paddle: minimum sampled finger gap ${(minFingerGap*1000).toFixed(3)} mm`);

 const pivot=model.getObjectByName('Stick roll pivot'),grip=model.getObjectByName('Stick | waisted leather handgrip'),boot=model.getObjectByName('Stick | gathered red leather gaiter');
 const following=[...pivot.children.filter(o=>o.name.startsWith('Stick |')),...pivot.children.filter(o=>o.userData.as33InteriorDetail)];assert.ok(following.length>=16);
 const relative=following.map(o=>new Matrix4().copy(pivot.matrixWorld).invert().multiply(o.matrixWorld));
 const bootMatrix=boot.matrixWorld.clone(),start=grip.getWorldPosition(new Vector3());
 const skin=boot.children.find(o=>o.isSkinnedMesh);assert.ok(skin,'boot must flex between the floor and stick cuff');
 const originalBoot=base.doc.nodes.find(n=>n.name==='Stick | gathered red leather gaiter'),originalBootPrimitive=base.doc.meshes[originalBoot.mesh].primitives[0];assert.deepEqual(Array.from(skin.geometry.attributes.position.array),base.read(originalBootPrimitive.attributes.POSITION),'original boot vertices must remain unchanged');
 const weights=skin.geometry.attributes.skinWeight;let floorVertex=-1,cuffVertex=-1;
 for(let i=0;i<weights.count;i++){if(weights.getY(i)<.0001)floorVertex=i;if(weights.getY(i)>.9999)cuffVertex=i;}
 assert.ok(floorVertex>=0&&cuffVertex>=0);
 const skinPoint=index=>{const p=new Vector3().fromBufferAttribute(skin.geometry.attributes.position,index);skin.applyBoneTransform(index,p);return skin.localToWorld(p);};
 const fixedPoint=skinPoint(floorVertex),cuffPoint=skinPoint(cuffVertex),pivotRestInverse=pivot.matrixWorld.clone().invert();
 const mixer=new AnimationMixer(model),actions=['Elevator','Ailerons'].map(name=>{const action=mixer.clipAction(nativeClip(base,nodes,name));action.setLoop(LoopOnce,1);action.clampWhenFinished=true;action.play();action.paused=true;return action;});let movement=0;
 for(let i=0;i<=20;i++){for(const action of actions)action.time=action.getClip().duration*i/20;mixer.update(0);model.updateMatrixWorld(true);
  following.forEach((o,j)=>{const matrix=new Matrix4().copy(pivot.matrixWorld).invert().multiply(o.matrixWorld);assert.ok(matrix.elements.every((v,k)=>Math.abs(v-relative[j].elements[k])<1e-7),'stick details must follow pitch and roll');});
  assert.ok(boot.matrixWorld.elements.every((v,j)=>Math.abs(v-bootMatrix.elements[j])<1e-7),'gathered gaiter must keep its fixed floor mounting');
  assert.ok(surfaceDistance(trimPad,trimArm.localToWorld(trimContact.clone()))<.004,'green trim paddle must remain joined to its arm through pitch and roll');
  skin.skeleton.update();assert.ok(skinPoint(floorVertex).distanceTo(fixedPoint)<1e-6,'gaiter floor edge must stay fixed');
  const expectedCuff=cuffPoint.clone().applyMatrix4(pivotRestInverse).applyMatrix4(pivot.matrixWorld);assert.ok(skinPoint(cuffVertex).distanceTo(expectedCuff)<1e-6,'gaiter cuff must follow the shaft through pitch and roll');movement=Math.max(movement,grip.getWorldPosition(new Vector3()).distanceTo(start));
 }
 assert.ok(movement>.02,'stick must actually move through its native travel');
});

test('rear trim mounting clears fixed cockpit and boot across independent pitch/roll travel',async()=>{
 const base=asset('AS33-Me-electric.glb'),patch=asset('AS33-Me-interior-quality.glb'),{model,nodes}=nativeScene(base);
 await loadAS33MeInteriorRefinement(model,{loadAsync:async()=>({scene:patchScene(patch)})});model.updateMatrixWorld(true);
 const pivot=model.getObjectByName('Stick roll pivot'),arm=model.getObjectByName('Stick | trim release paddle arm'),pad=model.getObjectByName('Stick | trim trigger pad'),grip=model.getObjectByName('Stick | waisted leather handgrip');
 const moving=[...arm.children,...pad.children].filter(o=>o.isMesh&&!o.userData.as33InteriorSuperseded),skin=model.getObjectByName('Stick | gathered red leather gaiter').children.find(o=>o.isSkinnedMesh);
 const contact=arm.worldToLocal(new Vector3(.006,.529,-1.218)),rootPoint=new Vector3(.006,.549,-1.239),gripMeshes=grip.children.filter(o=>o.isMesh&&!o.userData.as33InteriorSuperseded);
 for(const mesh of gripMeshes)mesh.material.side=DoubleSide;
 const rootRay=new Raycaster(rootPoint,new Vector3(1,0,0)),crossings=rootRay.intersectObjects(gripMeshes,false).map(h=>h.distance).filter((v,i,a)=>i===0||Math.abs(v-a[i-1])>1e-6);
 assert.ok(crossings.length%2===1,'alloy mounting root must be inserted into the closed grip');
 const padRelative=new Matrix4().copy(pivot.matrixWorld).invert().multiply(pad.matrixWorld),mixer=new AnimationMixer(model);
 const actions=['Elevator','Ailerons'].map(name=>{const action=mixer.clipAction(nativeClip(base,nodes,name));action.setLoop(LoopOnce,1);action.clampWhenFinished=true;action.play();action.paused=true;return action;});
 function pose(p,r){actions[0].time=actions[0].getClip().duration*p;actions[1].time=actions[1].getClip().duration*r;mixer.update(0);model.updateMatrixWorld(true);skin.skeleton.update();}
 const swept=new Box3(),box=new Box3();for(let p=0;p<=10;p++)for(let r=0;r<=10;r++){pose(p/10,r/10);for(const mesh of moving)swept.union(box.setFromObject(mesh));}swept.expandByScalar(.002);
 function excluded(object){for(let o=object;o&&o!==model;o=o.parent)if(o===pivot||o.name==='Stick pitch pivot'||o.isSkinnedMesh||!o.visible||/pilot/i.test(o.name))return true;return false;}
 // Hydrate nearby unmodified native meshes too: clearance must include the
 // original panel/console shell as well as the new interior patch.
 let nativeMeshes=0;
 for(let i=0;i<base.doc.nodes.length;i++){
  const node=base.doc.nodes[i],group=nodes[i];if(node.mesh===undefined||excluded(group))continue;
  const meshes=group.children.filter(o=>o.isMesh),primitives=base.doc.meshes[node.mesh].primitives;
  for(let j=0;j<primitives.length;j++){
   const primitive=primitives[j],accessor=base.doc.accessors[primitive.attributes.POSITION];if(!accessor.min||!accessor.max)continue;
   box.min.fromArray(accessor.min);box.max.fromArray(accessor.max);box.applyMatrix4(group.matrixWorld);if(!box.intersectsBox(swept))continue;
   nativeMeshes++;const mesh=meshes[j];if(!mesh||mesh.geometry.attributes.position)continue;
   mesh.geometry.setAttribute('position',new BufferAttribute(new Float32Array(base.read(primitive.attributes.POSITION)),3));if(primitive.indices!==undefined)mesh.geometry.setIndex(base.read(primitive.indices));
  }
 }
 const staticVertices=[];let inspectedTriangles=0;
 model.traverse(mesh=>{if(!mesh.isMesh||excluded(mesh)||!mesh.geometry.attributes.position)return;
  const position=mesh.geometry.attributes.position,index=mesh.geometry.index;
  for(let i=0;i<(index?.count??position.count);i+=3){const points=[0,1,2].map(j=>mesh.localToWorld(new Vector3().fromBufferAttribute(position,index?index.getX(i+j):i+j)));inspectedTriangles++;box.setFromPoints(points);if(box.intersectsBox(swept))for(const point of points)staticVertices.push(...point.toArray());}
 });
 assert.ok(nativeMeshes>0&&inspectedTriangles>1000,'sweep must inspect real fixed cockpit geometry');
 const geometry=new BufferGeometry();geometry.setAttribute('position',new BufferAttribute(new Float32Array(staticVertices),3));const fixed=new Mesh(geometry,new MeshStandardMaterial({side:DoubleSide}));fixed.updateMatrixWorld(true);
 const edges=moving.map(mesh=>{const position=mesh.geometry.attributes.position,index=mesh.geometry.index,seen=new Set(),edges=[];
  for(let i=0;i<(index?.count??position.count);i+=3)for(let j=0;j<3;j++){const a=new Vector3().fromBufferAttribute(position,index?index.getX(i+j):i+j),b=new Vector3().fromBufferAttribute(position,index?index.getX(i+(j+1)%3):i+(j+1)%3);const key=[a.toArray().map(v=>v.toFixed(7)).join(','),b.toArray().map(v=>v.toFixed(7)).join(',')].sort().join('/');if(!seen.has(key)){seen.add(key);edges.push([a,b]);}}
  return {mesh,edges};});
 const ray=new Raycaster(),a=new Vector3(),b=new Vector3(),direction=new Vector3(),bootBox=new Box3(),bootPoint=new Vector3(),assemblyBox=new Box3();let minBootGap=Infinity,checked=0;
 const padMesh=pad.children.find(o=>o.isMesh);
 for(let p=0;p<=10;p++)for(let r=0;r<=10;r++){
  pose(p/10,r/10);assert.ok(surfaceDistance(padMesh,arm.localToWorld(contact.clone()))<.004,'paddle must remain seated on its support');
  const relative=new Matrix4().copy(pivot.matrixWorld).invert().multiply(pad.matrixWorld);assert.ok(relative.elements.every((v,j)=>Math.abs(v-padRelative.elements[j])<1e-7),'rear mounting must follow both axes independently');
  bootBox.makeEmpty();for(let i=0;i<skin.geometry.attributes.position.count;i++){skin.getVertexPosition(i,bootPoint);skin.localToWorld(bootPoint);bootBox.expandByPoint(bootPoint);}
  assemblyBox.makeEmpty();for(const mesh of moving)assemblyBox.union(box.setFromObject(mesh));const gap=assemblyBox.min.y-bootBox.max.y;minBootGap=Math.min(minBootGap,gap);assert.ok(gap>.004,'rear assembly must clear the original flexible boot');
  for(const part of edges)for(const [start,end]of part.edges){a.copy(start);b.copy(end);part.mesh.localToWorld(a);part.mesh.localToWorld(b);direction.subVectors(b,a);const length=direction.length();if(length<1e-7)continue;ray.set(a,direction.normalize());ray.near=1e-7;ray.far=length-1e-7;assert.equal(ray.intersectObject(fixed,false).length,0,`rear assembly clips fixed cockpit at pitch ${p/10}, roll ${r/10}`);checked++;}
 }
 console.log(`Rear trim full travel: 121 independent poses, ${checked} edge checks, ${inspectedTriangles} fixed triangles inspected (${staticVertices.length/9} in swept region), minimum boot vertical clearance ${(minBootGap*1000).toFixed(3)} mm`);
});

test('rebuilt rudder pedals retain their shaft centres and support contacts through full travel',async()=>{
 const base=asset('AS33-Me-electric.glb'),patch=asset('AS33-Me-interior-quality.glb'),{model,nodes}=nativeScene(base);
 await loadAS33MeInteriorRefinement(model,{loadAsync:async()=>({scene:patchScene(patch)})});model.updateMatrixWorld(true);
 const structure=JSON.parse(readFileSync(new URL('authoring/interior-quality/interior-report.json',root))).pedals.structure;
 const structural=[];model.traverse(o=>{if(o.isMesh&&o.name.includes('Pedal | structure'))structural.push(o);});
 assert.ok(structural.length===17,'curved floor, compact guides and mounting feet survive export');
 const fixedStructure=structural.map(mesh=>({mesh,matrix:mesh.matrixWorld.clone(),box:new Box3().setFromObject(mesh)}));
 const xyz=p=>new Vector3(p[0],p[2],-p[1]);
 const tray=structural.find(o=>o.name.includes('curved footwell insert'));
 // Clip actual floor triangles to each swept part's horizontal footprint.
 // A whole-floor AABB includes the raised sidewalls and cannot test clearance.
 const floorTriangles=[],position=tray.geometry.attributes.position,index=tray.geometry.index;
 for(let i=0;i<(index?.count??position.count);i+=3){const tri=[];for(let k=0;k<3;k++)tri.push(tray.localToWorld(new Vector3().fromBufferAttribute(position,index?index.getX(i+k):i+k)));floorTriangles.push(tri);}
 function floorMaximum(box){
  let maximum=-Infinity;
  for(const triangle of floorTriangles){
   let poly=triangle;
   for(const [axis,bound,sign]of [['x',box.min.x,1],['x',box.max.x,-1],['z',box.min.z,1],['z',box.max.z,-1]]){
    const clipped=[];
    for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length],da=(a[axis]-bound)*sign,db=(b[axis]-bound)*sign;
     if(da>=0)clipped.push(a);if((da<0)!==(db<0))clipped.push(a.clone().lerp(b,da/(da-db)));
    }poly=clipped;if(!poly.length)break;
   }
   for(const point of poly)maximum=Math.max(maximum,point.y);
  }return maximum;
 }
 const tub=model.getObjectByName(structure.tubParent).children.find(o=>o.isMesh&&o.geometry.attributes.position?.count&&!o.userData.as33InteriorSuperseded);
 for(const contact of structure.contacts){
  const saddle=tray,point=xyz(contact.pointM);
  assert.ok(surfaceDistance(tub,point)<.0003,'saddle datum follows actual cockpit tub');
  assert.ok(surfaceDistance(saddle,point)<.0015,'saddle is inserted into the tub contact surface');
 }
 const floorNode=base.doc.nodes.find(n=>n.name===structure.floorParent),floorGroup=model.getObjectByName(structure.floorParent);
 base.doc.meshes[floorNode.mesh].primitives.forEach((p,i)=>{const g=floorGroup.children.filter(o=>o.isMesh)[i].geometry;g.setAttribute('position',new BufferAttribute(new Float32Array(base.read(p.attributes.POSITION)),3));if(p.indices!==undefined)g.setIndex(base.read(p.indices));});
 for(const point of structure.aftFloorContacts){
  assert.ok(surfaceDistance(tray,xyz(point))<.0004,'tray aft edge meets existing cockpit floor');
  assert.ok(Math.min(...floorGroup.children.filter(o=>o.isMesh).map(o=>surfaceDistance(o,xyz(point))))<.0004,'floor contact datum lies on source floor');
 }
 for(const foot of structure.feet){
  const point=xyz(foot.contactM),mesh=structural.find(o=>o.name.includes('bearing foot')&&new Box3().setFromObject(o).containsPoint(point));
  assert.ok(mesh,'each bearing foot contains its tray contact datum');
  const guide=structural.find(o=>o.name.includes('compact cross support '+(point.x<0?-1:1)));
  assert.ok(surfaceDistance(guide,point)<.0001,'bearing feet land on the compact guide');
  const cheek=model.getObjectByName('detail '+foot.cheek);assert.ok(surfaceDistance(cheek,point)<.004,'formed bearing cheek reaches its mounting flange');
 }
 for(const contact of structure.guideContacts){
  const guide=structural.find(o=>o.name.includes('compact longitudinal guide '+contact.side));
  assert.ok(surfaceDistance(tray,xyz(contact.floorM))<.0003,'guide floor datum lies on curved footwell');
  assert.ok(surfaceDistance(guide,xyz(contact.floorM))<.0015,'guide engages footwell');
  const bridge=structural.find(o=>o.name.includes('compact cross support '+contact.side));assert.ok(surfaceDistance(bridge,xyz(contact.bearingM))<.0001,'cross support joins guide beneath bearing feet');
 }
 const animation=base.doc.animations.find(a=>a.name==='Rudder'),tracks=[];
 for(const channel of animation.channels){if(channel.target.path!=='rotation')continue;const sampler=animation.samplers[channel.sampler];tracks.push(new QuaternionKeyframeTrack(nodes[channel.target.node].uuid+'.quaternion',base.read(sampler.input),base.read(sampler.output)));}
 const clip=new AnimationClip('Pedal travel',-1,tracks),mixer=new AnimationMixer(model),action=mixer.clipAction(clip);action.setLoop(LoopOnce,1);action.clampWhenFinished=true;action.play();action.paused=true;
 const pairs=[-1,1].map(side=>{
  const suffix=side===-1?'':'.001',arm=model.getObjectByName('Pedal | bent arm'+suffix),plate=model.getObjectByName('Pedal | tread plate'+suffix),carriage=model.getObjectByName('Rudder pedal carriage '+side),pin=model.getObjectByName('Pedal | lower cross pin '+side);
  const pivot=new Vector3(side*.080,.354,-.744),support=carriage.worldToLocal(new Vector3(side*.080,.434,-.746));
  const plateMesh=plate.children.find(o=>o.isMesh&&o.userData.as33InteriorRefinement&&!o.userData.as33InteriorSuperseded),armMesh=arm.children.find(o=>o.isMesh&&o.userData.as33InteriorRefinement&&!o.userData.as33InteriorSuperseded);
  assert.ok(plateMesh&&armMesh);assert.ok(arm.children.some(o=>o.name.includes('swept outer return')));assert.ok(pin.children.some(o=>o.name.includes('fixed pivot cheek')));
  const fixedCheeks=pin.children.filter(o=>o.name.includes('fixed pivot cheek')),moving=[];for(const root of [arm,plate])root.traverse(o=>{if(o.isMesh&&o.geometry.attributes.position?.count&&o.visible&&!o.userData.as33InteriorSuperseded)moving.push(o);});
  const outerSupport=carriage.worldToLocal(new Vector3(side*(.080+.027),.445,-.744));
  const fixed=pin.matrixWorld.clone(),relative=new Matrix4().copy(arm.matrixWorld).invert().multiply(plate.matrixWorld);
  return {arm,plate,carriage,pin,pivot,support,plateMesh,armMesh,fixed,relative,fixedCheeks,moving,outerSupport};
 });
 let maxGap=0,minFloorClearance=Infinity;
 for(let sample=0;sample<=60;sample++){
  action.time=clip.duration*sample/60;mixer.update(0);model.updateMatrixWorld(true);
  for(const fixed of fixedStructure)assert.ok(fixed.mesh.matrixWorld.elements.every((v,i)=>Math.abs(v-fixed.matrix.elements[i])<1e-7),'structural supports stay fixed to cockpit');
  for(const p of pairs){
   for(const moving of p.moving){const box=new Box3().setFromObject(moving);for(const fixed of fixedStructure){if(fixed.mesh===tray){const clearance=box.min.y-floorMaximum(box);minFloorClearance=Math.min(minFloorClearance,clearance);assert.ok(clearance>.001,'moving pedal clears curved floor at pose '+sample+': '+moving.name);}else assert.ok(!box.intersectsBox(fixed.box),'moving pedal clears fixed structure: '+moving.name+' / '+fixed.mesh.name);}}
   assert.ok(p.carriage.getWorldPosition(new Vector3()).distanceTo(p.pivot)<1e-6,'native pedal rotation stays centred on fixed shaft');
   assert.ok(p.pin.matrixWorld.elements.every((v,i)=>Math.abs(v-p.fixed.elements[i])<1e-7),'stationary shaft stays fixed');
   const relative=new Matrix4().copy(p.arm.matrixWorld).invert().multiply(p.plate.matrixWorld);assert.ok(relative.elements.every((v,i)=>Math.abs(v-p.relative.elements[i])<1e-7),'plate and formed support move together');
   const gap=surfaceDistance(p.plateMesh,p.carriage.localToWorld(p.support.clone()));maxGap=Math.max(maxGap,gap);assert.ok(gap<.005,'support reaches rear plate at every pose');
   assert.ok(surfaceDistance(p.armMesh,p.pivot)<.006,'moving arm remains seated on fixed shaft');
   const outerPoint=p.carriage.localToWorld(p.outerSupport.clone()),outerGap=Math.min(...p.plate.children.filter(o=>o.isMesh&&o.geometry.attributes.position?.count&&o.visible&&!o.userData.as33InteriorSuperseded).map(o=>surfaceDistance(o,outerPoint)));assert.ok(outerGap<.005,'outer return remains seated behind the plate: '+outerGap+' at '+sample);
   for(const cheek of p.fixedCheeks){const fixedBox=new Box3().setFromObject(cheek);for(const moving of p.moving)assert.ok(!new Box3().setFromObject(moving).intersectsBox(fixedBox),'moving pedal clears fixed cheek at pose '+sample+': '+moving.name);}
  }
 }
 console.log(`Rudder pedals: 61 poses, maximum plate/support datum distance ${(maxGap*1000).toFixed(3)} mm; minimum conservative floor clearance ${(minFloorClearance*1000).toFixed(3)} mm`);
});

test('front padding covers the former stick tunnel while clearing the unchanged gaiter through pitch and roll',async()=>{
 const current=asset('AS33-Me-interior-quality.glb'),previous=asset('AS33-Me-interior-quality-v34.glb');
 function cushion(file){const scene=patchScene(file),meshes=[];scene.traverse(o=>{if(o.isMesh&&o.userData.as33ReplaceName==='Seat cushion'){o.material.side=DoubleSide;meshes.push(o);}});scene.updateMatrixWorld(true);return meshes;}
 const before=cushion(previous),after=cushion(current),ray=new Raycaster(),down=new Vector3(0,-1,0);let oldCovered=0,newCovered=0,samples=0;
 for(let j=0;j<40;j++)for(let i=0;i<30;i++){
  const x=-.096+.192*(i+.5)/30,y=1.108+.254*(j+.5)/40;
  if(Math.hypot(x,y-1.235)<.05)continue;
  samples++;ray.set(new Vector3(x,.7,-y),down);oldCovered+=ray.intersectObjects(before,false).length>0;newCovered+=ray.intersectObjects(after,false).length>0;
 }
 const oldFraction=oldCovered/samples,newFraction=newCovered/samples;
 assert.ok(newFraction>.4,'padding covers substantial former housing footprint');assert.ok(newFraction-oldFraction>.25,'coverage must grow materially over previous seat');
 const base=asset('AS33-Me-electric.glb'),{model,nodes}=nativeScene(base);await loadAS33MeInteriorRefinement(model,{loadAsync:async()=>({scene:patchScene(current)})});model.updateMatrixWorld(true);
 const skin=model.getObjectByName('Stick | gathered red leather gaiter').children.find(o=>o.isSkinnedMesh),triangles=[],region=new Box3(new Vector3(-.10,.36,-1.34),new Vector3(.10,.46,-1.13)),box=new Box3();
 model.getObjectByName('Seat cushion').traverse(mesh=>{if(!mesh.isMesh||!mesh.geometry.attributes.position||mesh.userData.as33InteriorSuperseded)return;const p=mesh.geometry.attributes.position,index=mesh.geometry.index;
  for(let i=0;i<(index?.count??p.count);i+=3){const v=[0,1,2].map(k=>mesh.localToWorld(new Vector3().fromBufferAttribute(p,index?index.getX(i+k):i+k)));if(box.setFromPoints(v).intersectsBox(region))triangles.push(new Triangle(...v));}
 });
 assert.ok(triangles.length>100,'inspect actual cushion triangles around gaiter');
 const mixer=new AnimationMixer(model),actions=['Elevator','Ailerons'].map(name=>{const action=mixer.clipAction(nativeClip(base,nodes,name));action.setLoop(LoopOnce,1);action.clampWhenFinished=true;action.play();action.paused=true;return action;});
 let clearance=Infinity;const point=new Vector3(),closest=new Vector3();
 for(let p=0;p<=10;p++)for(let r=0;r<=10;r++){
  actions[0].time=actions[0].getClip().duration*p/10;actions[1].time=actions[1].getClip().duration*r/10;mixer.update(0);model.updateMatrixWorld(true);skin.skeleton.update();
  for(let i=0;i<skin.geometry.attributes.position.count;i++){
   skin.getVertexPosition(i,point);skin.localToWorld(point);
   for(const triangle of triangles){triangle.closestPointToPoint(point,closest);clearance=Math.min(clearance,point.distanceTo(closest));}
  }
 }
 assert.ok(clearance>.003,'original flexible fabric clears the expanded padding at 121 independent stick poses');
 console.log(`Front seat: previous housing coverage ${(100*oldFraction).toFixed(1)}% → ${(100*newFraction).toFixed(1)}%; minimum sampled original-gaiter clearance ${(1000*clearance).toFixed(3)} mm at 121 poses`);
});

test('sidewall panels follow the real cockpit tub and retain local control mounting lands',async()=>{
 const base=asset('AS33-Me-electric.glb'),patch=asset('AS33-Me-interior-quality.glb'),{model}=nativeScene(base);
 await loadAS33MeInteriorRefinement(model,{loadAsync:async()=>({scene:patchScene(patch)})});model.updateMatrixWorld(true);
 const meshes=name=>{const out=[];model.getObjectByName(name).traverse(o=>{if(o.isMesh&&o.geometry.attributes.position?.count&&!o.userData.as33InteriorSuperseded){o.material.side=DoubleSide;out.push(o);}});return out;};
 const tub=meshes('Cockpit liner').filter(o=>!o.userData.as33InteriorDetail),ray=new Raycaster();let maxDepth=0;
 for(const side of [-1,1]){
  const panel=meshes(side>0?'Port | fitted console liner':'Starboard | fitted console liner');
  for(const y of [1.03,1.25,1.35,1.55])for(const z of [.43,.46,.48]){
   ray.set(new Vector3(0,z,-y),new Vector3(side,0,0));const hullHit=ray.intersectObjects(tub,false)[0],trimHit=ray.intersectObjects(panel,false)[0];
   assert.ok(hullHit&&trimHit,'panel must cover the sampled fuselage section');
   const depth=hullHit.distance-trimHit.distance;maxDepth=Math.max(maxDepth,depth);
   assert.ok(depth>.0005&&depth<.035,`curved trim remains nested inside hull (${side}, ${y}, ${z}): ${depth}`);
  }
 }
 for(const [name,points]of [
  ['Port | fitted console liner',[[.26,.415,-1.364],[.27,.557,-1.2]]],
  ['Starboard | fitted console liner',[[-.2634,.5,-1.166],[-.248,.455,-1.121],[-.276,.517,-1.34],[-.276,.516,-1.42],[-.276,.495,-1.49]]]
 ])for(const point of points){const gap=Math.min(...meshes(name).map(o=>surfaceDistance(o,new Vector3(...point))));assert.ok(gap<.0045,'panel retains control mounting land: '+point+' gap '+gap);}
 const fit=JSON.parse(readFileSync(new URL('authoring/interior-quality/interior-report.json',root))).sidewallShellFit;
 for(const contact of fit.rearContacts){
  const xyz=p=>new Vector3(p[0],p[2],-p[1]);
  assert.ok(Math.min(...tub.map(o=>surfaceDistance(o,xyz(contact.tubM))))<.0003,'rear panel datum uses real tub surface');
  const panel=meshes('Cockpit liner').find(o=>o.name==='detail Sidewall | curved rear removable panel '+contact.side);
  assert.ok(panel&&surfaceDistance(panel,xyz(contact.frontM))<.0011,'rear panel conforms to its tub contact datum');
 }
 console.log(`Sidewall fit: 24 fuselage sections, seven control mounting datums, ten rear panel datums; maximum sampled trim depth ${(1000*maxDepth).toFixed(2)} mm`);
});

test('curved footwell returns join the existing floor and side panels without floating edges',async()=>{
 const base=asset('AS33-Me-electric.glb'),patch=asset('AS33-Me-interior-quality.glb'),{model}=nativeScene(base);
 await loadAS33MeInteriorRefinement(model,{loadAsync:async()=>({scene:patchScene(patch)})});model.updateMatrixWorld(true);
 const floorName='Cockpit | continuous carpet floor',node=base.doc.nodes.find(n=>n.name===floorName),floor=model.getObjectByName(floorName);
 for(const [i,p]of base.doc.meshes[node.mesh].primitives.entries()){const g=floor.children.filter(o=>o.isMesh)[i].geometry;g.setAttribute('position',new BufferAttribute(new Float32Array(base.read(p.attributes.POSITION)),3));if(p.indices!==undefined)g.setIndex(base.read(p.indices));}
 const surfaces=name=>model.getObjectByName(name).children.filter(o=>o.isMesh&&o.geometry.attributes.position?.count&&!o.userData.as33InteriorSuperseded);
 const report=JSON.parse(readFileSync(new URL('authoring/interior-quality/interior-report.json',root))).sidewallShellFit;
 const xyz=p=>new Vector3(p[0],p[2],-p[1]);let floorGap=0,panelGap=0;
 for(const join of report.floorJoins){
  const cove=surfaces(join.side<0?'Footwell | carpeted side and floor':'Footwell | carpeted side and floor.001'),panel=surfaces(join.side>0?'Port | fitted console liner':'Starboard | fitted console liner');
  const a=xyz(join.floorM),b=xyz(join.panelM),fg=Math.min(...cove.map(o=>surfaceDistance(o,a))),pg=Math.min(...cove.map(o=>surfaceDistance(o,b)));floorGap=Math.max(floorGap,fg);panelGap=Math.max(panelGap,pg);
  assert.ok(Math.min(...surfaces(floorName).map(o=>surfaceDistance(o,a)))<.0001,'floor join datum lies on original floor perimeter');
  assert.ok(fg<.0004,'cove seats on original floor');assert.ok(pg<.0003,'cove upper edge meets actual side panel');
  assert.ok(Math.min(...panel.map(o=>surfaceDistance(o,b)))<.0003,'upper datum lies on panel');
 }
 console.log(`Floor coves: eight floor/panel stations; max floor datum gap ${(floorGap*1000).toFixed(3)} mm, max panel datum gap ${(panelGap*1000).toFixed(3)} mm`);
});

test('panel joint strips remain seated on the curved panel and floor surfaces',async()=>{
 const base=asset('AS33-Me-electric.glb'),patch=asset('AS33-Me-interior-quality.glb'),{model}=nativeScene(base);
 await loadAS33MeInteriorRefinement(model,{loadAsync:async()=>({scene:patchScene(patch)})});model.updateMatrixWorld(true);
 const all=[];model.traverse(o=>{if(o.isMesh&&o.name.startsWith('detail Panel seam |'))all.push(o);});assert.equal(all.length,4);
 let maximum=0;
 for(const seam of all){
  const side=seam.name.endsWith('-1')?-1:1;
  let surfaces;
  if(seam.name.includes('rear removable'))surfaces=[model.getObjectByName('detail Sidewall | curved rear removable panel '+side)];
  else surfaces=model.getObjectByName(side<0?'Footwell | carpeted side and floor':'Footwell | carpeted side and floor.001').children.filter(o=>o.isMesh&&o.userData.as33InteriorRefinement&&!o.userData.as33InteriorSuperseded);
  const p=seam.geometry.attributes.position;
  for(let i=0;i<p.count;i+=5){const point=seam.localToWorld(new Vector3().fromBufferAttribute(p,i)),gap=Math.min(...surfaces.map(o=>surfaceDistance(o,point)));maximum=Math.max(maximum,gap);assert.ok(gap<.00075,'panel seam must sit on its curved parent surface');}
 }
 console.log(`Panel seams: four joints, maximum sampled surface distance ${(1000*maximum).toFixed(3)} mm`);
});

test('all side-panel surfaces stay below the local canopy sill edge',async()=>{
 const base=asset('AS33-Me-electric.glb'),patch=asset('AS33-Me-interior-quality.glb'),{model}=nativeScene(base);
 await loadAS33MeInteriorRefinement(model,{loadAsync:async()=>({scene:patchScene(patch)})});model.updateMatrixWorld(true);
 const rims=[];model.getObjectByName('Canopy gasket').traverse(o=>{if(o.isMesh&&o.geometry.attributes.position?.count&&!o.userData.as33InteriorSuperseded)rims.push(o);});
 const edges=[];
 for(const mesh of rims){const p=mesh.geometry.attributes.position,index=mesh.geometry.index;
  for(let i=0;i<(index?.count??p.count);i+=3){const v=[0,1,2].map(k=>mesh.localToWorld(new Vector3().fromBufferAttribute(p,index?index.getX(i+k):i+k)));for(let k=0;k<3;k++)edges.push([v[k],v[(k+1)%3]]);}
 }
 const cache=new Map();function ceiling(side,z){const key=side+':'+z.toFixed(7);if(cache.has(key))return cache.get(key);let height=-Infinity;
  for(const [a,b]of edges)if((a.z-z)*(b.z-z)<=0&&Math.abs(b.z-a.z)>1e-9){const t=(z-a.z)/(b.z-a.z),x=a.x+(b.x-a.x)*t;if(x*side>.15)height=Math.max(height,a.y+(b.y-a.y)*t);}
  assert.ok(Number.isFinite(height),'real canopy sill must cover each panel station');cache.set(key,height);return height;
 }
 const panels=[];for(const name of ['Port | fitted console liner','Starboard | fitted console liner'])model.getObjectByName(name).traverse(o=>{if(o.isMesh&&o.userData.as33InteriorRefinement&&!o.userData.as33InteriorSuperseded)panels.push(o);});
 model.traverse(o=>{if(o.isMesh&&o.name.startsWith('detail Sidewall | curved rear removable panel'))panels.push(o);});
 let minimum=Infinity,checked=0;
 for(const mesh of panels){const p=mesh.geometry.attributes.position,index=mesh.geometry.index;
  function check(point){const gap=ceiling(Math.sign(point.x),point.z)-point.y;minimum=Math.min(minimum,gap);checked++;assert.ok(gap>=.0004,'side panel must remain below canopy edge: '+gap);}
  for(let i=0;i<p.count;i++)check(mesh.localToWorld(new Vector3().fromBufferAttribute(p,i)));
  for(let i=0;i<(index?.count??p.count);i+=3){const centre=new Vector3();for(let k=0;k<3;k++)centre.add(mesh.localToWorld(new Vector3().fromBufferAttribute(p,index?index.getX(i+k):i+k)));check(centre.multiplyScalar(1/3));}
 }
 assert.ok(checked>10000);console.log(`Canopy sill: ${checked} panel vertices/face centres checked, minimum clearance ${(minimum*1000).toFixed(3)} mm`);
});

test('forward hood retains pedal toe clearance across 61 native rudder poses',async()=>{
 const base=asset('AS33-Me-electric.glb'),patch=asset('AS33-Me-interior-quality.glb'),{model,nodes}=nativeScene(base);
 await loadAS33MeInteriorRefinement(model,{loadAsync:async()=>({scene:patchScene(patch)})});model.updateMatrixWorld(true);
 const hood=model.getObjectByName('Instrument panel and coaming'),meshes=[];
 hood.traverse(o=>{if(o.isMesh&&o.userData.as33InteriorRefinement)meshes.push(o);});assert.ok(meshes.length);
 const clip=(polygon,axis,bound,above)=>{
  const out=[];
  for(let i=0;i<polygon.length;i++){
   const a=polygon[i],b=polygon[(i+1)%polygon.length],da=(a[axis]-bound)*(above?1:-1),db=(b[axis]-bound)*(above?1:-1);
   if(da>=0)out.push(a);if((da>=0)!==(db>=0))out.push(a.clone().lerp(b,da/(da-db)));
  }return out;
 };
 let underside=Infinity,underPoint;
 for(const mesh of meshes){const p=mesh.geometry.attributes.position,index=mesh.geometry.index;
  for(let i=0;i<(index?.count??p.count);i+=3){let polygon=[0,1,2].map(k=>mesh.localToWorld(new Vector3().fromBufferAttribute(p,index?index.getX(i+k):i+k)));
   for(const [axis,bound,above] of [['x',-.13,true],['x',.13,false],['z',-.85,true],['z',-.55,false]])polygon=clip(polygon,axis,bound,above);
   for(const v of polygon)if(v.y<underside){underside=v.y;underPoint=v.toArray();}
  }
 }
 assert.ok(Number.isFinite(underside));
 const plates=[];for(const name of ['Pedal | tread plate','Pedal | tread plate.001'])model.getObjectByName(name).traverse(o=>{if(o.isMesh&&o.userData.as33InteriorRefinement)plates.push(o);});
 const mixer=new AnimationMixer(model),animation=nativeClip(base,nodes,'Rudder'),action=mixer.clipAction(animation);action.setLoop(LoopOnce,1);action.clampWhenFinished=true;action.play();action.paused=true;
 let highest=-Infinity;const v=new Vector3();
 for(let sample=0;sample<=60;sample++){
  action.time=animation.duration*sample/60;mixer.update(0);model.updateMatrixWorld(true);
  for(const mesh of plates){const p=mesh.geometry.attributes.position;for(let i=0;i<p.count;i++){mesh.localToWorld(v.fromBufferAttribute(p,i));highest=Math.max(highest,v.y);}}
 }
 assert.ok(underside-highest>.025,`forward hood must retain at least 25 mm above the entire moving pedal envelope: underside=${underside}, point=${underPoint}, pedal=${highest}`);
 console.log(`Forward hood: 61 rudder poses, conservative vertical toe clearance ${((underside-highest)*1000).toFixed(3)} mm`);
});

test('exported cover centreline follows a straight front-to-rear profile',async()=>{
 const base=asset('AS33-Me-electric.glb'),patch=asset('AS33-Me-interior-quality.glb'),{model}=nativeScene(base);
 await loadAS33MeInteriorRefinement(model,{loadAsync:async()=>({scene:patchScene(patch)})});model.updateMatrixWorld(true);
 const meshes=[];model.getObjectByName('Instrument panel and coaming').traverse(o=>{if(o.isMesh&&o.userData.as33InteriorRefinement){o.material.side=DoubleSide;meshes.push(o);}});
 const ray=new Raycaster(),samples=[];
 for(let i=0;i<=40;i++){
  const station=.44+(.95-.44)*i/40;ray.set(new Vector3(0,1.2,-station),new Vector3(0,-1,0));
  const hit=ray.intersectObjects(meshes,false)[0];assert.ok(hit,'the cover must span the longitudinal sample');samples.push(hit.point);
 }
 const first=samples[0],last=samples.at(-1);let maximum=0;
 for(const p of samples){const t=(p.z-first.z)/(last.z-first.z),height=first.y+(last.y-first.y)*t;maximum=Math.max(maximum,Math.abs(p.y-height));}
 assert.ok(maximum<.001,'exported shell must not develop a sunken centre: '+maximum);
});

test('forward cover and dashboard rim retain their canopy-frame fit through 21 native canopy poses',async()=>{
 const base=asset('AS33-Me-electric.glb'),patch=asset('AS33-Me-interior-quality.glb'),fit=asset('AS33-Me-cockpit-fit.glb'),quality=asset('AS33-Me-reference-quality.glb'),{model,nodes}=nativeScene(base);
 await loadAS33MeInteriorRefinement(model,{loadAsync:async()=>({scene:patchScene(patch)})});model.updateMatrixWorld(true);
 const cover=model.getObjectByName('Instrument panel and coaming'),frame=model.getObjectByName('Canopy inner perimeter frame');
 const frameMesh=frame.children.find(child=>child.isMesh),oldFrameGeometry=frameMesh.geometry;
 const fascia=model.getObjectByName('Instrument faces • photo layout');
 const fasciaMesh=fascia.children.find(child=>child.isMesh);
 const fasciaQuality=quality.doc.nodes.find(node=>node.extras?.as33ReplaceName===fascia.name);
 fasciaMesh.material.name=quality.doc.materials[quality.doc.meshes[fasciaQuality.mesh].primitives[0].material].name;
 const glazing=model.getObjectByName('Canopy • faired acrylic');
 const clearGlass=glazing.children.find(child=>child.material.name.startsWith('Cast acrylic'));
 const border=glazing.children.find(child=>child.material.name==='Canopy bonded border');
 const originalGlass=clearGlass.geometry;
 const originalInstrument=model.getObjectByName('LX9070 case');
 const fitLoader={loadAsync:async()=>({scene:patchScene(fit)})};
 const result=await loadAS33MeInteriorRefinement(model,fitLoader,{cockpitFit:true,revision:85});
 await loadAS33MeInteriorRefinement(model,fitLoader,{cockpitFit:true,revision:85});
 assert.equal(originalInstrument.visible,false,'the old instrument geometry must be retired');
 assert.equal(fascia.children.filter(child=>child.userData.as33FreshInstrument).length,114);
 const originalInserts=fit.doc.nodes.filter(node=>node.extras?.as33OriginalInsert);
 assert.equal(originalInserts.length,35);
 for(const name of ['Winter ASI dial','Mechanical vario dial','VHF radio readout','Magnetic compass | bowed graduated card']){
  const insert=originalInserts.find(node=>node.extras.as33OriginalInsert===name);
  assert.ok(insert,'original instrument surface must be reused: '+name);
  assert.ok(fit.doc.meshes[insert.mesh].primitives.some(part=>part.attributes.TEXCOORD_0!==undefined));
 }
 const glassFaces=fascia.children.filter(child=>child.userData.instrumentGlass);
 assert.equal(glassFaces.length,7);
 const glassParts=fit.doc.nodes.filter(node=>node.extras?.instrumentGlass);
 const roundLenses=glassParts.filter(node=>/Airspeed|Mechanical vario|Electronic vario/.test(node.name));
 assert.equal(roundLenses.length,3);
 for(const lens of roundLenses){
  const surface=fit.doc.meshes[lens.mesh].primitives[0];
  assert.ok(fit.doc.accessors[surface.attributes.POSITION].count>=641);
 }
 assert.ok(glassParts.every(node=>fit.doc.meshes[node.mesh].primitives.every(
  part=>fit.doc.materials[part.material].alphaMode==='BLEND')));
 assert.ok(model.getObjectByName('LX9070_bonded_cover_glass')?.userData.instrumentGlass);
 for(const name of ['LX9070_colour_display','Winter_ASI_hand','Mechanical_vario_hand','Electronic_vario_dial','Sustainer_controller_readout','VHF_radio_readout','Compass_graduated_card','Radio_tuning_encoder','ACD-57_concentric_encoder_skirt']){
  const device=model.getObjectByName(name);
  assert.ok(device?.userData.as33FreshInstrument,'live instrument binding must resolve to new geometry: '+name);
 }
 assert.ok(result.replaced.includes('Canopy inner perimeter frame / 1'));
 assert.ok(result.replaced.includes('Canopy • faired acrylic / 0'));
 assert.equal(clearGlass.geometry,originalGlass);
 assert.equal(border.material.name,'Warm white gelcoat.001');
 assert.ok(result.replaced.includes(fascia.name+' / 0'));
 assert.ok(result.replaced.includes(cover.name+' / 0'));
 const coverMesh=cover.isMesh?cover:cover.children.find(child=>child.isMesh&&child.material.name==='RB | Satin black');
 for(const point of [[0,.7216,-.41255],[.09265,.6921,-.4281],[.16805,.6173,-.49005]]){
  assert.ok(surfaceDistance(coverMesh,new Vector3(...point))<.0013,'the forward cover must seat directly beneath the white rim');
 }
 for(const point of [[0,.73693,-1.04415],[-.17586,.63863,-1.01051],[.17586,.63863,-1.01051]]){
  assert.ok(surfaceDistance(coverMesh,new Vector3(...point))<.0012,'the visor must retain 50 mm at the crown and taper to the rolled shoulders');
 }
 assert.ok(result.replaced.includes('Instrument hood | padded upper lip / 0'));
 for(const name of ['Port instrument support beam','Starboard instrument support beam']){
  assert.ok(result.replaced.includes(name+' / 0'));
  const support=model.getObjectByName(name);
  assert.ok(new Box3().setFromObject(support).min.z>-.92,'support must end behind the fascia and housings');
 }
 const fasciaBounds=new Box3().setFromObject(fasciaMesh);
 const fasciaSize=fasciaBounds.getSize(new Vector3());
 assert.ok(fasciaSize.x>.401&&fasciaSize.x<.404,'the fascia must match the scaled factory outline');
 assert.ok(fasciaSize.y>.365&&fasciaSize.y<.385,'the face height must follow the resized outline');
 assert.ok(fasciaBounds.max.y>.729&&fasciaBounds.max.y<.732,'the fascia must be at the requested final height');
 assert.ok(fasciaBounds.min.z> -1.055&&fasciaBounds.max.z<-.990,'the panel must sit at the photo-fitted white seam station');
 const position=fasciaMesh.geometry.attributes.position,point=new Vector3();
 const gaps=[Infinity,Infinity];
 for(let i=0;i<position.count;i++){
  fasciaMesh.localToWorld(point.fromBufferAttribute(position,i));
  if(Math.abs(point.x)>.195){
   const side=point.x<0?0:1;
   gaps[side]=Math.min(gaps[side],surfaceDistance(frameMesh,point));
  }
 }
 assert.ok(gaps.every(gap=>gap>.059&&gap<.065),'the restored rail profile must leave the sides of the fascia open');
 fasciaMesh.material.side=DoubleSide;
 const ray=new Raycaster();
 for(const [x,down] of [[1,113],[107,91],[104,157],[170,158],[-102,154],[-103,89],[-6,284]]){
  ray.set(new Vector3(x*.001,fasciaBounds.max.y-down*.001,-1.15),new Vector3(0,0,1));
  assert.equal(ray.intersectObject(fasciaMesh,false).length,0,'avionics opening must remain clear');
 }
 ray.set(new Vector3(0,fasciaBounds.max.y-.008,-1.15),new Vector3(0,0,1));
 assert.ok(ray.intersectObject(fasciaMesh,false).length>0,'carbon surface must remain above the display');
 assert.notEqual(frameMesh.geometry,oldFrameGeometry);
 assert.equal(frame.parent.name,'Forward canopy hinge');
 const relative=new Matrix4().copy(frame.matrixWorld).invert().multiply(cover.matrixWorld);
 const borderRelative=new Matrix4().copy(glazing.matrixWorld).invert().multiply(border.matrixWorld);
 const rim=model.getObjectByName('Instrument hood | padded upper lip');
 const rimRelative=new Matrix4().copy(cover.matrixWorld).invert().multiply(rim.matrixWorld);
 const closedRailPoint=frameMesh.getWorldPosition(new Vector3());
 const mixer=new AnimationMixer(model),clip=nativeClip(base,nodes,'Canopy'),action=mixer.clipAction(clip);action.setLoop(LoopOnce,1);action.clampWhenFinished=true;action.play();action.paused=true;
 for(let i=0;i<=20;i++){
  action.time=clip.duration*i/20;mixer.update(0);model.updateMatrixWorld(true);
  const current=new Matrix4().copy(frame.matrixWorld).invert().multiply(cover.matrixWorld);
  assert.ok(current.elements.every((v,j)=>Math.abs(v-relative.elements[j])<1e-7),'cover must not drift away from the frame at canopy pose '+i);
  const borderCurrent=new Matrix4().copy(glazing.matrixWorld).invert().multiply(border.matrixWorld);
  assert.ok(borderCurrent.elements.every((v,j)=>Math.abs(v-borderRelative.elements[j])<1e-7),'outer surround must remain bonded to the acrylic');
  const rimCurrent=new Matrix4().copy(cover.matrixWorld).invert().multiply(rim.matrixWorld);
  assert.ok(rimCurrent.elements.every((v,j)=>Math.abs(v-rimRelative.elements[j])<1e-7),'rim must retain its hood seating at canopy pose '+i);
 }
 assert.ok(frameMesh.getWorldPosition(new Vector3()).distanceTo(closedRailPoint)>.1,'refitted rail must travel with the canopy');
});

test('rejected handle extensions stay removed and compact mounts retain canopy bindings through 61 poses',async()=>{
 const base=asset('AS33-Me-electric.glb'),patch=asset('AS33-Me-interior-quality.glb'),{model,nodes}=nativeScene(base);
 for(const name of ['Port canopy catch carrier','Starboard canopy catch carrier']){
  assert.ok(!patch.doc.nodes.some(n=>n.extras?.as33ReplaceName===name),'curved extension must not override '+name);
 }
 await loadAS33MeInteriorRefinement(model,{loadAsync:async()=>({scene:patchScene(patch)})});model.updateMatrixWorld(true);
 const hinge=model.getObjectByName('Forward canopy hinge'),ledge=model.getObjectByName('detail Canopy interface | fixed mating ledge');
 assert.ok(ledge);const fixed=ledge.matrixWorld.clone();
 const mounts=['Port canopy catch carrier','Starboard canopy catch carrier'].map(name=>{const o=model.getObjectByName(name);assert.equal(o.parent,hinge);return {o,local:o.matrix.clone()};});
 const mixer=new AnimationMixer(model),clip=nativeClip(base,nodes,'Canopy'),action=mixer.clipAction(clip);action.setLoop(LoopOnce,1);action.clampWhenFinished=true;action.play();action.paused=true;
 for(let i=0;i<=60;i++){
  action.time=clip.duration*i/60;mixer.update(0);model.updateMatrixWorld(true);
  assert.ok(ledge.matrixWorld.elements.every((v,j)=>Math.abs(v-fixed.elements[j])<1e-7));
  for(const {o,local}of mounts)assert.ok(o.matrix.elements.every((v,j)=>Math.abs(v-local.elements[j])<1e-7),'compact mount remains rigidly attached');
 }
});

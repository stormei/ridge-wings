import * as THREE from 'three';

// The gripping hand crosses the centreline and its UV seams duplicate vertices.
// Select its connected surface, rather than clipping fingers by X or by radius
// (the resting hand is very close). This is a one-time, load-time operation.
function handIsland(geometry,palm){
 const p=geometry.attributes.position,uv=geometry.attributes.uv,index=geometry.index;
 const keys=Array.from({length:p.count},(_,i)=>[p.getX(i),p.getY(i),p.getZ(i)].map(x=>Math.round(x*1e6)).join(','));
 const nodes=new Map();let seed=null,nearest=Infinity;
 for(let i=0;i<p.count;i++)if(uv.getX(i)>.212&&uv.getX(i)<.40&&uv.getY(i)>.104&&uv.getY(i)<.35){
  if(!nodes.has(keys[i]))nodes.set(keys[i],new Set());
  const distance=new THREE.Vector3().fromBufferAttribute(p,i).distanceToSquared(palm);
  if(distance<nearest){nearest=distance;seed=keys[i];}
 }
 for(let i=0;i<(index?.count??p.count);i+=3){
  const triangle=[0,1,2].map(j=>keys[index?index.getX(i+j):i+j]).filter(k=>nodes.has(k));
  for(const a of triangle)for(const b of triangle)nodes.get(a).add(b);
 }
 const selected=new Set(),pending=nearest<.08*.08?[seed]:[];
 while(pending.length){const key=pending.pop();if(selected.has(key))continue;selected.add(key);for(const next of nodes.get(key))if(!selected.has(next))pending.push(next);}
 return {keys,selected,other:new Set([...nodes.keys()].filter(k=>!selected.has(k)))};
}

// Estimated joints in the existing seated donor mesh. Two-bone visual IK;
// this does not change the flight controls, physics or source vertex buffers.
export function bindArcusCrewArm(body,seat,getGrip){
 const offset=new THREE.Vector3(0,seat?.06355:0,seat?1.073:0);
 const shoulder=new THREE.Vector3(.18,.78,-2.51).add(offset);
 // The donor's rear right arm has a different pose: don't merely translate
 // the front joints. Palm references are measured from each hand's UV region.
 const elbow=seat?new THREE.Vector3(.25,.64,-1.73):new THREE.Vector3(.20,.59,-2.73);
 const wrist=seat?new THREE.Vector3(.075,.67,-1.92):new THREE.Vector3(.065,.595,-3.07);
 const palm=seat?new THREE.Vector3(.013,.664,-1.977):new THREE.Vector3(.015,.585,-3.139);
 const upperLength=shoulder.distanceTo(elbow),lowerLength=elbow.distanceTo(wrist);
 const matrices=[new THREE.Matrix4(),new THREE.Matrix4(),new THREE.Matrix4()],meshList=[];
 const closest=(p,a,b)=>{const d=b.clone().sub(a),t=THREE.MathUtils.clamp(p.clone().sub(a).dot(d)/d.lengthSq(),0,1);return {t,distance:p.distanceTo(a.clone().addScaledVector(d,t))};};
 const shaderHook=shader=>{
  shader.uniforms.uCrewUpperArm={value:matrices[0]};shader.uniforms.uCrewForearm={value:matrices[1]};shader.uniforms.uCrewHand={value:matrices[2]};
  shader.vertexShader='attribute vec3 crewArmWeights;uniform mat4 uCrewUpperArm,uCrewForearm,uCrewHand;\n'+shader.vertexShader;
  shader.vertexShader=shader.vertexShader.replace('#include <beginnormal_vertex>',`#include <beginnormal_vertex>
   objectNormal=normalize(objectNormal*(1.-dot(crewArmWeights,vec3(1.)))+mat3(uCrewUpperArm)*objectNormal*crewArmWeights.x+mat3(uCrewForearm)*objectNormal*crewArmWeights.y+mat3(uCrewHand)*objectNormal*crewArmWeights.z);`);
  shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
   transformed=transformed*(1.-dot(crewArmWeights,vec3(1.)))+(uCrewUpperArm*vec4(transformed,1.)).xyz*crewArmWeights.x+(uCrewForearm*vec4(transformed,1.)).xyz*crewArmWeights.y+(uCrewHand*vec4(transformed,1.)).xyz*crewArmWeights.z;`);
 };
 const materials=new Set();body.traverse(mesh=>{if(!mesh.isMesh)return;meshList.push(mesh);
  const p=mesh.geometry.attributes.position,uv=mesh.geometry.attributes.uv,weights=new Float32Array(p.count*3);
  const island=handIsland(mesh.geometry,palm);
  for(let i=0;i<p.count;i++){
   if(island.selected.has(island.keys[i])){weights.set([0,0,1],i*3);continue;}
   if(island.other.has(island.keys[i]))continue;
   const point=new THREE.Vector3().fromBufferAttribute(p,i),u=uv.getX(i),v=uv.getY(i);
   const hand=u>.212&&u<.40&&v>.104&&v<.35;
   const shirt=u>.273&&u<.682&&v>.562&&v<.950;
   if(!(shirt||hand)||point.x<-.028||point.y-offset.y<.49||point.y-offset.y>.87)continue;
   const upper=closest(point,shoulder,elbow),lower=closest(point,elbow,wrist);
   const nearHand=point.distanceTo(palm)<.115&&hand;
   const distance=Math.min(upper.distance,lower.distance,nearHand?point.distanceTo(palm)*.3:1);
   const coverage=1-THREE.MathUtils.smoothstep(distance,.055,.10);
   const forearm=THREE.MathUtils.smoothstep(lower.t,0,.16)*(lower.distance<upper.distance?1:THREE.MathUtils.smoothstep(upper.t,.75,1));
   const handWeight=nearHand?1:THREE.MathUtils.smoothstep(lower.t,.78,1)*forearm;
   const shoulderBlend=upper.distance<lower.distance?THREE.MathUtils.smoothstep(upper.t,0,.28):1;
   weights.set([(1-forearm)*(1-handWeight)*coverage*shoulderBlend,forearm*(1-handWeight)*coverage,handWeight*coverage],i*3);
  }
  // Identical positions at UV/normal seams must share the same deformation.
  const seams=new Map();for(let i=0;i<p.count;i++){
   const key=island.keys[i],previous=seams.get(key),sum=weights[i*3]+weights[i*3+1]+weights[i*3+2];
   if(previous===undefined||sum>weights[previous*3]+weights[previous*3+1]+weights[previous*3+2])seams.set(key,i);
  }
  for(let i=0;i<p.count;i++){const source=seams.get(island.keys[i])*3;weights.set(weights.subarray(source,source+3),i*3);}
  mesh.geometry.setAttribute('crewArmWeights',new THREE.BufferAttribute(weights,3));
  for(const material of Array.isArray(mesh.material)?mesh.material:[mesh.material])if(!materials.has(material)){
   materials.add(material);const previous=material.onBeforeCompile,key=material.customProgramCacheKey();material.onBeforeCompile=s=>{previous(s);shaderHook(s);};material.customProgramCacheKey=()=>`${key}-arm-v1`;material.needsUpdate=true;
  }
  const depth=mesh.customDepthMaterial;if(depth){const previous=depth.onBeforeCompile,key=depth.customProgramCacheKey();depth.onBeforeCompile=s=>{previous(s);shaderHook(s);};depth.customProgramCacheKey=()=>`${key}-arm-v1`;}
 });
 const target=new THREE.Vector3(),targetQ=new THREE.Quaternion(),bodyQ=new THREE.Quaternion(),neutral=new THREE.Quaternion();let initialized=false;
 const direction=new THREE.Vector3(),bend=new THREE.Vector3(),newElbow=new THREE.Vector3(),newWrist=new THREE.Vector3(),handOffset=wrist.clone().sub(palm);
 const elbowPole=new THREE.Vector3(.18,-1,0).normalize();
 const upperQ=new THREE.Quaternion(),lowerQ=new THREE.Quaternion(),upperRest=elbow.clone().sub(shoulder).normalize(),lowerRest=wrist.clone().sub(elbow).normalize();
 const translation=new THREE.Matrix4(),scratch=new THREE.Vector3(),scale=new THREE.Vector3(1,1,1);let reachError=0,disposed=false;
 const transform=(matrix,from,to,q)=>{matrix.compose(to,q,scale);matrix.multiply(translation.makeTranslation(-from.x,-from.y,-from.z));};
 return {matrices,meshes:meshList,palm,shoulder,get reachError(){return reachError;},
  update(){
   if(disposed||!getGrip?.(seat,target,targetQ))return;
   body.updateWorldMatrix(true,false);body.worldToLocal(target);body.getWorldQuaternion(bodyQ).invert();targetQ.premultiply(bodyQ);
   if(!initialized){neutral.copy(targetQ).invert();initialized=true;}targetQ.multiply(neutral);
   newWrist.copy(handOffset).applyQuaternion(targetQ).add(target);
   direction.subVectors(newWrist,shoulder);const requested=direction.length(),distance=THREE.MathUtils.clamp(requested,Math.abs(upperLength-lowerLength)+.005,upperLength+lowerLength-.005);direction.normalize();
   reachError=Math.abs(requested-distance);newWrist.copy(shoulder).addScaledVector(direction,distance);
   const along=(upperLength*upperLength-lowerLength*lowerLength+distance*distance)/(2*distance);
   // Keep the elbow low beside the seat, rather than swinging it out through
   // the narrow cockpit sidewall when the neutral donor pose is retargeted.
   bend.copy(elbowPole).addScaledVector(direction,-elbowPole.dot(direction));
   if(bend.lengthSq()<1e-8)bend.set(1,-1,0).addScaledVector(direction,-direction.x+direction.y);bend.normalize();
   newElbow.copy(shoulder).addScaledVector(direction,along).addScaledVector(bend,Math.sqrt(Math.max(0,upperLength*upperLength-along*along)));
   upperQ.setFromUnitVectors(upperRest,scratch.subVectors(newElbow,shoulder).normalize());lowerQ.setFromUnitVectors(lowerRest,scratch.subVectors(newWrist,newElbow).normalize());
   transform(matrices[0],shoulder,shoulder,upperQ);transform(matrices[1],elbow,newElbow,lowerQ);transform(matrices[2],palm,target,targetQ);
  },
  dispose(){disposed=true;}
 };
}

import * as THREE from 'three';

// Lightweight visual animation, not a pilot biomechanics simulation. Deform
// only the neck/head on the GPU; original positions, UVs and normals stay intact.
export function bindArcusCrewHead(body,seat){
 const pivot=new THREE.Vector3(.0033,.835+(seat?.06355:0),-2.48+(seat?1.073:0));
 const matrix=new THREE.Matrix4(),quaternion=new THREE.Quaternion(),euler=new THREE.Euler(0,0,0,'YXZ');
 const rotation=new THREE.Matrix4(),meshes=[],materials=new Set();
 const headShader=shader=>{
  shader.uniforms.uCrewHead={value:matrix};
  shader.vertexShader='attribute float crewHeadWeight;uniform mat4 uCrewHead;\n'+shader.vertexShader;
  shader.vertexShader=shader.vertexShader.replace('#include <beginnormal_vertex>',`#include <beginnormal_vertex>
   objectNormal=normalize(mix(objectNormal,mat3(uCrewHead)*objectNormal,crewHeadWeight));`);
  shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
   transformed=mix(transformed,(uCrewHead*vec4(transformed,1.)).xyz,crewHeadWeight);`);
 };
 body.traverse(mesh=>{if(!mesh.isMesh)return;meshes.push(mesh);
  const positions=mesh.geometry.attributes.position,weights=new Float32Array(positions.count);
  for(let i=0;i<weights.length;i++){
   const height=positions.getY(i)-(seat?.06355:0),width=Math.abs(positions.getX(i)-pivot.x);
   const neck=THREE.MathUtils.smoothstep(height,.825,.895);
   const neckWidth=THREE.MathUtils.lerp(1-THREE.MathUtils.smoothstep(width,.09,.18),1,THREE.MathUtils.smoothstep(height,.895,.955));
   weights[i]=neck*neckWidth;
  }
  mesh.geometry.setAttribute('crewHeadWeight',new THREE.BufferAttribute(weights,1));
  // Expand once for the small head sweep so static bounds never clip a cap.
  mesh.geometry.computeBoundingSphere();mesh.geometry.boundingSphere.radius+=.12;
  for(const material of Array.isArray(mesh.material)?mesh.material:[mesh.material])if(!materials.has(material)){
   materials.add(material);const previous=material.onBeforeCompile,key=material.customProgramCacheKey();
   material.onBeforeCompile=shader=>{previous(shader);headShader(shader);};material.customProgramCacheKey=()=>`${key}-head-v1`;material.needsUpdate=true;
  }
  const depth=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking,side:mesh.material.side??THREE.DoubleSide});
  depth.onBeforeCompile=headShader;depth.customProgramCacheKey=()=>`arcus-crew-head-depth-v1`;mesh.customDepthMaterial=depth;
 });
 const toPivot=new THREE.Matrix4().makeTranslation(pivot.x,pivot.y,pivot.z),fromPivot=new THREE.Matrix4().makeTranslation(-pivot.x,-pivot.y,-pivot.z);
 let seed=9137+seat*3781,time=0,next=seat?6.5:3.5,returnAt=0,yaw=0,pitch=0,roll=0,bankYaw=0,bankLookAngle=seat?.60:.55,glanceYaw=0,glancePitch=0,movement=null,disposed=false,cameraYaw=0,cameraPitch=0,cameraWeight=0;
 const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 const move=(toYaw,toPitch,duration)=>{movement={start:time,duration,fromYaw:glanceYaw,fromPitch:glancePitch,toYaw,toPitch};};
 return {matrix,pivot,meshes,get pose(){return {yaw,pitch,roll,time};},
  update(dt,{bank=0,lookYaw=0,lookPitch=0,lookWeight=0}={}){
   if(disposed||!(dt>0))return;dt=Math.min(dt,.1);time+=dt;
   if(time>=next){
    let targetYaw,targetPitch;
    if(random()<.24){targetYaw=(random()-.5)*.10;targetPitch=-.045;}
    else{
     const size=random(),angle=size<.35?.16+random()*.19:size<.80?.38+random()*.16:.56+random()*.14;
     targetYaw=(random()<.5?-1:1)*angle;targetPitch=-.008-random()*.015;
    }
    bankLookAngle=.50+random()*.12;
    const duration=.60+random()*.30;move(targetYaw,targetPitch,duration);
    returnAt=time+duration+.7+random()*1.2;next=returnAt+5+random()*7;
   }
   if(returnAt&&time>=returnAt){move(0,0,.50+random()*.20);returnAt=0;}
   if(movement){
    const t=THREE.MathUtils.clamp((time-movement.start)/movement.duration,0,1);
    // Minimum-jerk gaze shift: accelerate, turn, then settle without snapping
    // or the previous slow exponential drift. Return promptly after the hold.
    const ease=t*t*t*(10+t*(-15+6*t));
    glanceYaw=THREE.MathUtils.lerp(movement.fromYaw,movement.toYaw,ease);
    glancePitch=THREE.MathUtils.lerp(movement.fromPitch,movement.toPitch,ease);
    if(t===1)movement=null;
   }
   // Ignore tiny roll corrections, then visibly look into the turn. In the
   // donor frame the pilot faces -Z: negative yaw looks to pilot right.
   const turn=-Math.sign(bank)*THREE.MathUtils.smoothstep(Math.abs(bank),THREE.MathUtils.degToRad(4),THREE.MathUtils.degToRad(40))*bankLookAngle;
   const response=1-Math.exp(-dt/.28);
   bankYaw+=THREE.MathUtils.clamp((turn-bankYaw)*response,-1.15*dt,1.15*dt);
   // Turn awareness takes priority over unrelated left/right idle scans.
   const scanWeight=1-.9*THREE.MathUtils.smoothstep(Math.abs(bankYaw),.035,.20);
   yaw=THREE.MathUtils.clamp(glanceYaw*scanWeight+bankYaw,-.76,.76);pitch=glancePitch*scanWeight;
   cameraWeight+=(THREE.MathUtils.clamp(lookWeight,0,1)-cameraWeight)*(1-Math.exp(-dt/1.1));
   cameraYaw+=(THREE.MathUtils.clamp(lookYaw,-.65,.65)-cameraYaw)*response;
   cameraPitch+=(THREE.MathUtils.clamp(lookPitch,-.12,.12)-cameraPitch)*response;
   yaw=THREE.MathUtils.lerp(yaw,cameraYaw,cameraWeight);pitch=THREE.MathUtils.lerp(pitch,cameraPitch,cameraWeight);
   roll+=(THREE.MathUtils.clamp(bank*.035-glanceYaw*.035,-.025,.025)-roll)*response;
   euler.set(pitch,yaw,roll);quaternion.setFromEuler(euler);rotation.makeRotationFromQuaternion(quaternion);
   matrix.copy(toPivot).multiply(rotation).multiply(fromPivot);
  },
  dispose(){if(disposed)return;disposed=true;for(const mesh of meshes){mesh.customDepthMaterial?.dispose();mesh.customDepthMaterial=null;}}
 };
}

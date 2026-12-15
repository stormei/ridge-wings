import * as THREE from 'three';
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
export function propellerState(rpm,fadeStart=180,fadeEnd=1050,discEnd=1900){
 const speed=Math.abs(Number.isFinite(rpm)?rpm:0);
 return {blend:smooth(fadeStart,fadeEnd,speed),sweep:Math.min(Math.PI,speed*2*Math.PI/60/60),disk:smooth(Math.min(1000,discEnd*.55),discEnd,speed)};
}
// Two-blade shutter exposure, then a rotation average at flight RPM.
// The owning pivot integrates real engine RPM; no independent animation clock.
export function createPropellerVisual(parts,pivot,axis,{diameterM=1.91,bladeCount=2,bladeColor=null,angularWidth=null,fadeStart=180,fadeEnd=1050,discEnd=1900}={}){
 // The Cub's propeller_0 mesh is the spinner, not a blade: keep it solid.
 const blades=parts.filter(p=>p.userData.sourceName!=='propeller_0_p18');
 const materials=[];
 for(const part of blades){
  part.material=Array.isArray(part.material)?part.material.map(m=>m.clone()):part.material.clone();
  for(const m of Array.isArray(part.material)?part.material:[part.material])materials.push({m,opacity:m.opacity,transparent:m.transparent,depthWrite:m.depthWrite});
 }
 const material=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,
  uniforms:{blend:{value:0},sweep:{value:0},disk:{value:0},bladeCount:{value:bladeCount},baseColor:{value:bladeColor??new THREE.Color(.16,.17,.18)},tipColor:{value:bladeColor??new THREE.Color(.62,.60,.48)},widths:{value:angularWidth??new THREE.Vector2(.14,.032)}},
  vertexShader:`varying vec2 p;void main(){p=uv*2.0-1.0;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
  fragmentShader:`varying vec2 p;uniform float blend,sweep,disk,bladeCount;uniform vec3 baseColor,tipColor;uniform vec2 widths;
   void main(){float r=length(p);float edge=max(fwidth(r),0.003);
    float radial=smoothstep(0.13,0.21,r)*(1.0-smoothstep(0.96-edge,1.0,r));
    float a=atan(p.y,p.x);float distanceToBlade=abs(atan(sin(bladeCount*a),cos(bladeCount*a)))/bladeCount;
    float width=mix(widths.x,widths.y,smoothstep(0.2,0.95,r));
    float arc=1.0-smoothstep(sweep*0.5+width,sweep*0.5+width+0.035,distanceToBlade);
    float coverage=mix(arc*width/max(width+sweep*0.5,0.01),width/(3.141593/bladeCount),disk);
    float tip=smoothstep(0.91,0.94,r);
    vec3 color=mix(baseColor,tipColor,tip);
    gl_FragColor=vec4(color,radial*blend*coverage*0.72);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`});
 const mesh=new THREE.Mesh(new THREE.PlaneGeometry(diameterM,diameterM),material);
 mesh.name='PROPELLER_EXPOSURE';mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),axis);
 // Place the exposure in the blade plane, not at the engine's rotation origin.
 pivot.updateWorldMatrix(true,true);
 const bounds=new THREE.Box3();for(const part of blades)bounds.expandByObject(part);
 if(!bounds.isEmpty()){
  const center=pivot.worldToLocal(bounds.getCenter(new THREE.Vector3()));
  mesh.position.copy(axis).multiplyScalar(center.dot(axis));
 }
 // Authored PA-18 blades sit approximately 30 degrees from local horizontal.
 if(blades.some(p=>p.userData.sourceName==='propeller_1_p18'))mesh.rotateZ(Math.PI/6);
 mesh.userData.glass=true;mesh.visible=false;pivot.add(mesh);
 return {mesh,update(rpm){
  const state=propellerState(rpm,fadeStart,fadeEnd,discEnd);mesh.visible=state.blend>0;
  for(const key of ['blend','sweep','disk'])material.uniforms[key].value=state[key];
  for(const part of blades)part.visible=state.blend<1;
  for(const {m,opacity,transparent,depthWrite} of materials){
   const fading=state.blend>0;
   if(m.transparent!==(fading||transparent)){m.transparent=fading||transparent;m.needsUpdate=true;}
   m.opacity=opacity*(1-state.blend);m.depthWrite=fading?false:depthWrite;
  }
  mesh.userData.rpm=rpm;
 }};
}

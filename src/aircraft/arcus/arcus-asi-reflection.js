import {ReflectionProbe} from '@babylonjs/core/Probes/reflectionProbe.js';
import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {captureParts,relativePose,renderCapture} from '../../rendering/cockpit/reflection-capture.js';
import {Vector3,Matrix} from '@babylonjs/core/Maths/math.vector.js';

const nodeName=o=>o.userData.simulator_node_name??o.parent?.userData.simulator_node_name??o.name;
// Stationary surrounding surfaces, deliberately excluding pilot, glazing,
// instrument faces and distant airframe. All front lenses share this capture.
export function isArcusAsiSurround(mesh,seat=0){
 if(!mesh.isMesh||mesh.userData.glass)return false;
 const n=nodeName(mesh);
 if(seat===1&&/^REAR \| (Headrest cushion|Reclined back cushion|Seat pan cushion|Backrest fabric bound perimeter|Nextel panel coaming)$/.test(n))return true;
 if(seat===1&&/^BATCH \| REAR_COCKPIT \| (Cockpit \| flocked composite|Cockpit precision \| pocket woven cloth|Rubber \| satin)/.test(n))return true;
 return /^(COCKPIT_TUB|COCKPIT_COAMING_[LR]|CANOPY_FRAME_[LR]|CANOPY_SEAL_[LR])$/.test(n)||
  /^FRONT \| (Headrest cushion|Reclined back cushion|Seat pan cushion|Backrest fabric bound perimeter|Nextel panel coaming)$/.test(n)||
  /^BATCH \| FRONT_COCKPIT \| (Cockpit \| flocked composite|Cockpit precision \| pocket woven cloth|Rubber \| satin)/.test(n);
}
// One 128px six-face colour capture, with transparent sky openings. Geometry
// is borrowed; simplified capture materials are retained for event-driven
// lighting refresh. No continuous probe or PMREM generation.
// The source exterior probe still supplies live sky through those openings.
export async function bakeArcusAsiReflection(renderer,model,lights,{isCancelled=()=>false,seat=0}={}){
 model.updateWorldMatrix(true,true);let lens;
 model.traverse(o=>{if(o.userData.arcusInstrumentRole==='glass'&&o.material.userData.arcusInstrumentSeat===seat)lens=o;});
 const uniforms=lens?.material.userData.arcusAsiReflection;
 if(!uniforms)throw Error('Front Arcus ASI reflection receiver missing');
 const gauge=lens.material.userData.arcusInstrumentLayout[0],probe=new Vector3(gauge.x,gauge.y,gauge.z-.0142+.008);
 return bakeInstrumentSurround(renderer,model,lights,{lens,probe,uniforms,isCancelled,include:mesh=>isArcusAsiSurround(mesh,seat),label:`Arcus seat ${seat}`});
}

export async function bakeInstrumentSurround(renderer,model,lights,{lens,probe,uniforms,isCancelled,include,label,resolution=128,materialFactory=null,cullFaces=false,refreshContinuously=false,refreshIntervalMs=1000}){
 model.updateWorldMatrix(true,true);
 const {scene}=renderer,frame=Matrix.Invert(relativePose(lens,model));
 const group=captureParts(renderer,model,include,frame);
 const {copies,parts}=group,count=copies.length;
 const triangles=parts.reduce((n,p)=>n+(p.geometry.index?.count??p.geometry.attributes.position.count)/3,0);
 const materials=new Map();
 function makeCube(name){
  const camera=new ReflectionProbe(label+' '+name,resolution,scene,true,true,true);
  camera.position.copyFrom(probe);
  return camera;
 }
 const first=makeCube('radiance'),second=makeCube('pending');
 const target=first.cubeTexture,spare=second.cubeTexture;
 function release(){
  first.dispose();second.dispose();group.dispose();
  for(const {shader,source,finish} of materials.values()){
   shader.dispose();
   if(finish!==source)finish.dispose();
  }
 }
 function syncScene(){
  relativePose(lens,model).invertToRef(frame);
  group.refresh();
  const snapshot=asiLightingSnapshot(lens,lights);
  const ambient=new Color3(.12,.12,.12),direct=Color3.Black();
  let axis=Vector3.Up();
  for(const light of snapshot){
   if(light.direction&&!light.ground){axis=light.direction;direct.addInPlace(light.color);}
   else ambient.addInPlace(light.color);
  }
  copies.forEach((mesh,index)=>{
   const source=parts[index].material;
   const map=mesh.material?.albedoTexture??mesh.material?.diffuseTexture;
   if(!materials.has(source)){
    const finish=materialFactory?.(source)??source;
    const shader=new ShaderMaterial('Instrument diffuse radiance',scene,{
     vertexSource:`attribute vec3 position,normal;attribute vec2 uv;
      uniform mat4 world,worldViewProjection;varying vec3 point,n;varying vec2 tex;
      void main(){vec4 p=vec4(position,1.);point=(world*p).xyz;n=mat3(world)*normal;tex=uv;gl_Position=worldViewProjection*p;}`,
     fragmentSource:`precision highp float;varying vec3 point,n;varying vec2 tex;
      uniform vec3 eye,axis,direct,ambient,tint,emission;uniform sampler2D albedo;
      void main(){vec3 base=tint${map?'*texture2D(albedo,tex).rgb':''};
       vec3 rgb=base*(ambient+direct*max(0.,dot(normalize(n),axis)))+emission;
       gl_FragColor=vec4(rgb,.25+.75*clamp(length(point-eye)/2.5,0.,1.));}`
    },{attributes:['position','normal','uv'],uniforms:['world','worldViewProjection','eye','axis','direct','ambient','tint','emission'],samplers:map?['albedo']:[]});
    if(map)shader.setTexture('albedo',map);
    shader.backFaceCulling=false;
    materials.set(source,{shader,finish,source});
   }
   const {shader,finish}=materials.get(source);
   shader.setVector3('eye',probe).setVector3('axis',axis).setColor3('ambient',ambient).setColor3('direct',direct);
   shader.setColor3('tint',finish.color??Color3.White()).setColor3('emission',finish.emissive?.scale(finish.emissiveIntensity??1)??Color3.Black());
   mesh.material=shader;mesh.alwaysSelectAsActiveMesh=!cullFaces;
  });
 }
 // Babylon renders a full cube by default. Limit refreshes to a single
 // face while preserving the engine's normal probe setup and cleanup.
 function submit(cube,only=-1){
  const render=cube._renderToTarget,cam=scene.activeCamera,near=cam?.minZ,far=cam?.maxZ;
  try{
   if(cam){cam.minZ=.002;cam.maxZ=2.5;}
   if(only>=0)cube._renderToTarget=function(index,...args){if(index===only)return render.call(this,index,...args);};
   renderCapture(cube,copies);
  }finally{
   cube._renderToTarget=render;
   if(cam){cam.minZ=near;cam.maxZ=far;}
  }
 }
 let start;
 try{
  syncScene();
  if(scene.getEngine().getClassName()!=='ThinEngine'&&scene.activeCamera)
   await Promise.all([...materials.values()].map(({shader})=>shader.forceCompilationAsync(copies.find(mesh=>mesh.material===shader))));
  if(isCancelled?.()){release();return null;}
  start=performance.now();submit(target);
 }catch(error){release();throw error;}
 uniforms.texture.value=target;uniforms.previous.value=target;uniforms.blend.value=1;uniforms.ready.value=1;
 let active=target,pending=spare,disposed=false,enabled=true,refreshes=0,faces=6,face=-1,nextCheck=0,lastRefresh=-Infinity,blendStart=-Infinity,stopped=false;
 let blendDuration=400;
 let snapshot=asiLightingSnapshot(lens,lights);
 function renderFace(index){submit(pending,index);faces++;}
 return {target,count,triangles,cpuSubmitMs:performance.now()-start,
  get stats(){return {bakes:1+refreshes,faceRenders:faces,refreshing:face>=0,blend:uniforms.blend.value,minRefreshMs:refreshIntervalMs};},
  setEnabled(value){enabled=!disposed&&!!value;uniforms.ready.value=enabled?1:0;},
  update(now,motion=null,weatherBusy=false){
   if(disposed||!enabled||stopped)return false;
   const t=Math.min(1,Math.max(0,(now-blendStart)/blendDuration));
   uniforms.blend.value=motion===null?t:t*t*(3-2*t);
   if(weatherBusy)return false;
   const cadence=motion===null?refreshIntervalMs:refreshIntervalMs*(1.28-.88*motion);
   if(face<0){
    if(uniforms.blend.value<1||now<nextCheck||now-lastRefresh<cadence)return false;
    nextCheck=now+(motion===null?200:80);const current=asiLightingSnapshot(lens,lights);
    if(!refreshContinuously&&!asiLightingChanged(snapshot,current))return false;
    snapshot=current;syncScene();face=0;lastRefresh=now;
   }
   try{renderFace(face++);}catch(error){stopped=true;face=-1;throw error;}
   if(face<6)return false;
   [active,pending]=[pending,active];uniforms.previous.value=pending;uniforms.texture.value=active;
   blendDuration=motion===null?400:330-210*motion;
   uniforms.blend.value=0;blendStart=now;face=-1;refreshes++;return true;
  },
  dispose(){if(disposed)return;disposed=true;uniforms.ready.value=0;uniforms.texture.value=null;uniforms.previous.value=null;
   release();}
 };
}

// A measured radial distance places the reflection ray on the corresponding
// capture sphere. Repeating with the newly sampled depth refines a near hit.
export function projectArcusAsiRay(origin,direction,probe,depth,target=new Vector3()){
 const q=origin.clone().subtractInPlace(probe),r=direction.clone().normalize(),b=q.dot(r);
 const discriminant=b*b+depth*depth-q.lengthSquared();
 if(discriminant<=0)return target.copyFrom(r);
 const t=-b+Math.sqrt(discriminant);if(t<=.002)return target.copyFrom(r);
 return target.copyFrom(q).addInPlace(r.scale(t)).normalize();
}

// Compare in lens coordinates: aircraft turns change the relative sun even
// when world-space daylight is constant. Check at 5 Hz, not per pixel/frame.
export function asiLightingSnapshot(lens,lights){
 lens.updateWorldMatrix(true,false);
 const inverse=Matrix.Invert(lens.node.getWorldMatrix());
 return lights.map(light=>{
  const color=(light.diffuse??light.color).scale(light.intensity),ground=light.groundColor?.scale(light.intensity);
  let direction=null,position=null;
  if(light.target||light.direction||ground){
   const axis=light.target?light.position.subtract(light.target.position):
    ground?(light.direction??light.position):light.direction.negate();
   direction=Vector3.TransformNormal(axis,inverse).normalize();
  }else position=Vector3.TransformCoordinates(light.position,inverse);
  return {color,ground,direction,position};
 });
}
export function asiLightingChanged(before,after){
 if(before.length!==after.length)return true;
 return after.some((b,i)=>{const a=before[i],colorThreshold=Math.max(.015,Math.hypot(a.color.r,a.color.g,a.color.b)*.08);
  return Math.hypot(a.color.r-b.color.r,a.color.g-b.color.g,a.color.b-b.color.b)>colorThreshold||
   (a.ground&&Math.hypot(a.ground.r-b.ground.r,a.ground.g-b.ground.g,a.ground.b-b.ground.b)>colorThreshold)||
   (a.direction&&a.direction.dot(b.direction)<Math.cos(5*Math.PI/180))||
   (a.position&&Vector3.DistanceSquared(a.position,b.position)>.0025);
 });
}

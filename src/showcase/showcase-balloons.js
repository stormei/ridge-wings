import {LoadAssetContainerAsync} from '@babylonjs/core/Loading/sceneLoader.js';
import '@babylonjs/loaders/glTF/index.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {CreateCylinder} from '@babylonjs/core/Meshes/Builders/cylinderBuilder.js';
import {PointLight} from '@babylonjs/core/Lights/pointLight.js';
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import {MaterialPluginBase} from '@babylonjs/core/Materials/materialPluginBase.js';
import {ShaderLanguage} from '@babylonjs/core/Materials/shaderLanguage.js';
import {Quaternion,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {Clamp} from '@babylonjs/core/Maths/math.scalar.functions.js';
import {ViewFrustum} from '../rendering/babylon/view-frustum.js';
import {linear,smoothstep} from '../scenery/airfield/ground.js';
import {showcasePath} from './showcase-terrain.js';

// Rich dyed fabric with warm ivory accents; avoid near-grey gores that wash
// out under the blue sky fill. Lighting, not emission, provides brightness.
export const BALLOON_PALETTES=[
 ['#dc392a','#ebce8c','#b82d35','#ec8830'],
 ['#246bc5','#e2cd97','#239cc2','#343b91'],
 ['#ecb32b','#ecd28a','#cd5823','#de8126']
];
export const showcaseCameraTime=time=>time*.4;
export function balloonAnchor(index,heading){
 const path=showcasePath(index<3?0:(index-2)*28),forward=330+(index%3)*300,lateral=[-95,220,-330][index%3];
 return {x:path.x+Math.sin(heading)*forward+Math.cos(heading)*lateral,
  z:path.z-Math.cos(heading)*forward+Math.sin(heading)*lateral,
  y:path.y-105-(index%3)*75};
}
export function balloonPose(anchor,time,index,ground){
 const x=anchor.x+35*Math.sin(time/220+index)-35*Math.sin(index);
 const z=anchor.z+22*Math.sin(time/260+index*.7)-22*Math.sin(index*.7);
 return {x,z,y:Math.max(anchor.y+2*Math.sin(time/38+index),ground+100),
  roll:.006*Math.sin(time/22+index),pitch:.004*Math.sin(time/29+index*.8)};
}
export function burnerPulse(time,index){
 const cycle=(time+index*7.3)%(37+(index%5)*2.9);
 return smoothstep(cycle,0,.6)*(1-smoothstep(cycle,3.4,4.3));
}
export function burnerEffect(time,index){
 const burst=burnerPulse(time,index),phase=index*2.37;
 // Small, irregular flame modulation, never a full-intensity strobe.
 const flicker=.86+.08*Math.sin(time*17.3+phase)+.06*Math.sin(time*29.7+phase*1.8);
 return {flame:burst*flicker,glow:burst*(.95+.05*Math.sin(time*6.1+phase)),stretch:1+.12*Math.sin(time*19.1+phase)};
}

export function landingBalloonRespawn(index,cycle,camera,heading){
 const phase=index*2.399+cycle*1.713,depth=1900+450*(1+Math.sin(phase*.71));
 const lateral=Math.sin(phase)*depth*.32;
 return {x:camera.x+Math.sin(heading)*depth+Math.cos(heading)*lateral,
  z:camera.z-Math.cos(heading)*depth+Math.sin(heading)*lateral,
  y:camera.y-150-170*(.5+.5*Math.sin(phase*1.31))};
}

// Dyed fabric with broad tension wrinkles. Filter them out at a distance
// and limit burner transmission to the lower envelope.
class Fabric extends MaterialPluginBase {
 getClassName(){return 'BalloonFabric';}
 isCompatible(language){return language===ShaderLanguage.WGSL;}
 getUniforms(){return {ubo:['balloonSun','balloonGlow'].map(name=>({name,size:4,type:'vec4'}))};}
 bindForSubMesh(buffer){
  const {sun,colour,pulse,base}=this;
  buffer.updateFloat4('balloonSun',sun.x,sun.y,sun.z,base.value);
  buffer.updateFloat4('balloonGlow',colour.r,colour.g,colour.b,pulse.value);
 }
 getCustomCode(stage){
  if(stage==='vertex')return {
   CUSTOM_VERTEX_DEFINITIONS:'varying fabricPoint: vec3f;',
   CUSTOM_VERTEX_MAIN_BEGIN:'vertexOutputs.fabricPoint=vertexInputs.position;'
  };
  return {
   CUSTOM_FRAGMENT_DEFINITIONS:`varying fabricPoint: vec3f;
    fn fabricFold(p:vec3f)->f32 {
     let phase=p.y*3.+sin(p.x*1.7)+sin(p.z*1.3);
     return sin(phase)*(1.-smoothstep(.4,2.,fwidth(phase)));
    }`,
   CUSTOM_FRAGMENT_BEFORE_LIGHTS:`
    let fold=fabricFold(fragmentInputs.fabricPoint);
    let dx=dpdx(fragmentInputs.vPositionW);
    let dy=dpdy(fragmentInputs.vPositionW);
    let r1=cross(dy,normalW);
    let r2=cross(normalW,dx);
    let det=dot(dx,r1);
    let gradient=(dpdx(fold)*r1+dpdy(fold)*r2)*.009;
    normalW=normalize((abs(det)+1e-8)*normalW-sign(det)*gradient);`,
   CUSTOM_FRAGMENT_UPDATE_METALLICROUGHNESS:`metallicRoughness.g=clamp(metallicRoughness.g+fabricFold(fragmentInputs.fabricPoint)*.055,.60,.84);`,
   CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION:`
    let through=pow(max(0.,dot(-normalW,uniforms.balloonSun.xyz)),1.5);
    finalEmissive+=surfaceAlbedo*uniforms.balloonGlow.rgb*through*.075;
    let offset=(fragmentInputs.vPositionW.y-uniforms.balloonSun.w-8.)/8.;
    let transmission=mix(vec3f(.16),surfaceAlbedo,.84);
    finalEmissive+=transmission*vec3f(1.,.43,.10)*uniforms.balloonGlow.w*exp(-offset*offset)*2.8;`
  };
 }
}

export function createShowcaseBalloons(scene,{heading,heightAt,sunlight,stream=false,count=21}){
 const root=new TransformNode('CC0 balloon flotilla',scene);
 const abort=new AbortController(),containers=[],materials=new Set(),balloons=[];
 let disposed=false,lastTime=null;
 const frustum=new ViewFrustum(),bounds={center:new Vector3(),radius:45};
 const sun=new Vector3(),colour=new Color3();
 const burnerLight=new PointLight('Nearest burner',new Vector3(),scene);
 burnerLight.intensity=0;burnerLight.range=16;burnerLight.diffuse=linear(0xffa451);
 async function load(name){
  const response=await fetch('/models/balloons/'+name+'.glb',{signal:abort.signal});
  if(!response.ok)throw new Error('Balloon asset '+response.status);
  const container=await LoadAssetContainerAsync(new Uint8Array(await response.arrayBuffer()),scene,{pluginExtension:'.glb'});
  if(disposed)container.dispose();else containers.push(container);
  return container;
 }
 function release(){
  root.dispose();burnerLight.dispose();
  for(const m of materials)m.dispose();
  for(const container of containers)container.dispose();
  materials.clear();containers.length=balloons.length=0;
 }
 const ready=Promise.allSettled([load('envelope-refined'),load('basket')]).then(results=>{
  if(disposed)return false;
  const failed=results.find(r=>r.status==='rejected');
  if(failed)throw failed.reason;
  const [envelope,basket]=results.map(r=>r.value);
  const cableMat=new PBRMaterial('Load lines',scene);materials.add(cableMat);
  cableMat.albedoColor=linear(0x554b3b);cableMat.roughness=.8;cableMat.metallic=0;
  for(let i=0;i<count;i++){
   const group=new TransformNode('Balloon '+i,scene),pulse={value:0},base={value:0},burners=[];
   group.parent=root;
   const spawn=(container,y)=>{
    const nodes=container.instantiateModelsToScene(null,false,{doNotInstantiate:true}).rootNodes;
    for(const node of nodes){node.parent=group;node.position.y+=y;}
    return nodes.flatMap(node=>node.getChildMeshes());
   };
   const palette=BALLOON_PALETTES[i%3];
   for(const o of spawn(envelope,2.7)){
    o.receiveShadows=true;
    const name=o.material?.name;
    if(name!=='charcoal'&&!/^canvas[ABCD]$/.test(name))continue;
    const m=new PBRMaterial(name,scene);o.material=m;materials.add(m);
    m.metallic=0;
    if(name==='charcoal'){
     m.albedoColor=Color3.FromHexString(palette[0]).toLinearSpace(true).scale(.72);m.roughness=.88;
     continue;
    }
    m.albedoColor=Color3.FromHexString(palette['ABCD'.indexOf(name.slice(-1))]).toLinearSpace(true);
    m.roughness=.72;m.sheen.isEnabled=true;m.sheen.intensity=.22;m.sheen.color=linear(0xe5dfd4);m.sheen.roughness=.85;
    if(scene.getEngine().isWebGPU)Object.assign(new Fabric(m,'BalloonFabric',210,{},true,true),{sun,colour,pulse,base});
   }
   for(const o of spawn(basket,0)){
    o.receiveShadows=true;
    if(!/canvas[AD]/.test(o.material?.name))continue;
    o.material=o.material.clone('Flame');materials.add(o.material);
    o.material.emissiveColor=linear(0xff7b16);o.material.emissiveIntensity=0;
    burners.push({mesh:o,scale:o.scaling.clone()});
   }
   for(const [x,z] of [[-.65,-.44],[.65,-.44],[.65,.44],[-.65,.44]]){
    const a=new Vector3(x,1.5,z),b=new Vector3(x*1.3,3.6,z*1.3),d=b.subtract(a);
    const cable=CreateCylinder('Load line',{height:d.length(),diameter:.024,tessellation:5},scene);
    cable.material=cableMat;cable.parent=group;
    Vector3.CenterToRef(a,b,cable.position);
    cable.rotationQuaternion=Quaternion.FromUnitVectorsToRef(Vector3.Up(),d.normalize(),Quaternion.Identity());
   }
   balloons.push({group,burners,pulse,base,anchor:balloonAnchor(i,heading),index:i,seen:false,cycle:0});
  }
  return true;
 }).catch(error=>{if(!disposed)release();if(!disposed)console.warn('Showcase balloons unavailable',error);return false;});
 return {ready,getHero:()=>balloons[0]?.group,update(time,camera,effectTime=time,closeupTime=null){
  const dt=lastTime===null?0:Clamp(time-lastTime,0,.1);lastTime=time;
  if(stream){camera.updateMatrixWorld();frustum.update(camera);}
  sunlight.position.subtractToRef(sunlight.target.position,sun).normalize();sunlight.color.scaleToRef(sunlight.intensity,colour);
  let closest=null,closestDistance=Infinity;
  for(const b of balloons){
   if(stream){
    // A shared breeze carries balloons past the stationary panorama camera.
    // Reuse the same models/materials: a long-running homepage never accumulates objects.
    b.anchor.x+=(-Math.sin(heading)*2.4+Math.cos(heading)*1.1)*dt;
    b.anchor.z+=(Math.cos(heading)*2.4+Math.sin(heading)*1.1)*dt;
   }
   const provisional=balloonPose(b.anchor,time,b.index,0),ground=heightAt(provisional.x,provisional.z);
   const p=balloonPose(b.anchor,time,b.index,ground);
   b.group.position.set(p.x,p.y,p.z);b.group.rotation.set(p.pitch,b.index*1.6+.008*Math.sin(time/95),p.roll);
   let visible=(closeupTime!==null&&b.index===0)||(Vector3.Distance(b.group.position,camera.position)<4000&&p.y+25<camera.position.y-35);
   if(stream){
    bounds.center.copyFrom(b.group.position);bounds.center.y+=12;
    const inView=frustum.intersectsSphere(bounds);
    const depth=(p.x-camera.position.x)*Math.sin(heading)-(p.z-camera.position.z)*Math.cos(heading);
    if(!inView&&(b.seen||depth<0)){
     b.anchor=landingBalloonRespawn(b.index,++b.cycle,camera.position,heading);b.seen=false;
     visible=false; // Apply the new distant position on the next frame.
    }else if(inView)b.seen=true;
   }
   // Deliberately timed burner runs for the close-up, with quiet intervals
   // between bursts. Keep the same flame and fabric response as the flotilla.
   const effect=closeupTime!==null&&b.index===0?burnerEffect((closeupTime+12)%14,0):burnerEffect(effectTime,b.index);
   b.pulse.value=effect.glow;b.base.value=p.y;
   b.group.setEnabled(visible);
   for(const {mesh,scale} of b.burners){
    mesh.isVisible=effect.flame>.01;mesh.material.emissiveIntensity=effect.flame*12;
    mesh.scaling.y=scale.y*effect.stretch;
   }
   const distance=Vector3.DistanceSquared(b.group.position,camera.position);
   if(visible&&effect.flame>.01&&distance<closestDistance){closest={b,intensity:effect.flame};closestDistance=distance;}
  }
  burnerLight.intensity=0;
  if(closest){
   Vector3.TransformCoordinatesFromFloatsToRef(0,2.6,0,closest.b.group.computeWorldMatrix(true),burnerLight.position);
   burnerLight.intensity=closest.intensity*700;
  }
 },dispose(){if(disposed)return;disposed=true;abort.abort();release();}};
}

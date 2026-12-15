import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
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
 return THREE.MathUtils.smoothstep(cycle,0,.6)*(1-THREE.MathUtils.smoothstep(cycle,3.4,4.3));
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
export function createShowcaseBalloons(scene,{heading,heightAt,sunlight,stream=false,count=21}){
 const root=new THREE.Group();root.name='CC0 balloon flotilla';scene.add(root);
 const abort=new AbortController(),geometries=new Set(),materials=new Set(),textures=new Set(),balloons=[];
 let disposed=false;
 let lastTime=null;
 const frustum=new THREE.Frustum(),viewProjection=new THREE.Matrix4(),bounds=new THREE.Sphere(new THREE.Vector3(),45);
 const sun={value:new THREE.Vector3()},sunColour={value:new THREE.Color()};
 // One shared, local burner light keeps the render cost bounded. The fabric
 // transmission shader supplies the visible glow on the other balloons.
 const burnerLight=new THREE.PointLight(0xffa451,0,16,2);scene.add(burnerLight);
 const burnerPosition=new THREE.Vector3();
 const loader=new GLTFLoader();
 async function load(url){const response=await fetch(url,{signal:abort.signal});if(!response.ok)throw new Error(`Balloon asset ${response.status}`);return loader.parseAsync(await response.arrayBuffer(),'');}
 const track=object=>object.traverse(o=>{if(!o.isMesh)return;geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material]){materials.add(m);for(const v of Object.values(m))if(v?.isTexture)textures.add(v);}});
 const release=()=>{geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());textures.forEach(t=>t.dispose());};
 const ready=Promise.allSettled([load('/models/balloons/envelope-refined.glb'),load('/models/balloons/basket.glb')]).then(results=>{
  for(const result of results)if(result.status==='fulfilled')track(result.value.scene);
  if(disposed){release();return false;}
  if(results.some(r=>r.status==='rejected')){release();throw results.find(r=>r.status==='rejected').reason;}
  const [envelope,basket]=results.map(r=>r.value.scene);
  for(let i=0;i<count;i++){
   const group=new THREE.Group(),body=envelope.clone(true),car=basket.clone(true),pulse={value:0},base={value:0};
   body.position.y=2.7;group.add(body,car);root.add(group);
   // Imported envelope + real-scale basket. No camera-facing cards or HUD sprites.
   body.traverse(o=>{
    if(!o.isMesh)return;o.castShadow=o.receiveShadow=true;
    const name=o.material.name;
    if(name==='charcoal'){
     // The source's broad black load tapes read as a bold striped cartoon at
     // flying distances. Use a low-contrast, dyed reinforcement instead.
     const m=o.material.clone();materials.add(m);o.material=m;
     m.color.set(BALLOON_PALETTES[i%3][0]).multiplyScalar(.72);m.roughness=.88;return;
    }
    if(!/^canvas[ABCD]$/.test(name))return;
    const m=new THREE.MeshPhysicalMaterial({color:BALLOON_PALETTES[i%3]['ABCD'.indexOf(name.slice(-1))],roughness:.72,metalness:0,sheen:.22,sheenColor:0xe5dfd4,sheenRoughness:.85});
    m.name=name;materials.add(m);o.material=m;
    // A weak thin-fabric backlight and localized burner response supplement
    // the shared PBR sunlight/skylight. Neither makes the whole envelope emissive.
    m.onBeforeCompile=shader=>{
     Object.assign(shader.uniforms,{balloonSun:sun,balloonSunColour:sunColour,balloonBurn:pulse,balloonBase:base});
     shader.vertexShader='varying vec3 balloonLocal;varying vec3 balloonFabric;\n'+shader.vertexShader;
     shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nballoonLocal=(modelMatrix*vec4(position,1.)).xyz;balloonFabric=position;');
     shader.fragmentShader='uniform vec3 balloonSun,balloonSunColour;uniform float balloonBurn,balloonBase;varying vec3 balloonLocal;varying vec3 balloonFabric;\n'+shader.fragmentShader;
     // Broad, surface-anchored tension wrinkles, not a sparkling micro-weave.
     // Derivative filtering removes them when their footprint becomes subpixel.
     shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      float fabricPhase=balloonFabric.y*3.0+sin(balloonFabric.x*1.7)+sin(balloonFabric.z*1.3);
      float fabricResolved=1.0-smoothstep(.4,2.0,fwidth(fabricPhase));
      float fabricFold=sin(fabricPhase)*fabricResolved;
      roughnessFactor=clamp(roughnessFactor+fabricFold*.055,.60,.84);`);
     shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      vec3 fabricDx=dFdx(-vViewPosition),fabricDy=dFdy(-vViewPosition);
      vec3 fabricR1=cross(fabricDy,normal),fabricR2=cross(normal,fabricDx);
      float fabricDet=dot(fabricDx,fabricR1);
      vec3 fabricGradient=(dFdx(fabricFold)*fabricR1+dFdy(fabricFold)*fabricR2)*.009;
      normal=normalize(abs(fabricDet)*normal-sign(fabricDet)*fabricGradient+normal*1e-8);`);
     // No unfiltered world-space micro-weave: it shimmered under motion and
     // exaggerated sharpness. PBR, scene fog and sky lighting own the surface.
     shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`vec3 worldN=inverseTransformDirection(normal,viewMatrix);
      float through=pow(max(0.,dot(-worldN,balloonSun)),1.5);
      outgoingLight+=diffuseColor.rgb*balloonSunColour*through*.075;
      float burnerFalloff=exp(-pow((balloonLocal.y-balloonBase-8.)/8.,2.));
      vec3 fabricTransmission=mix(vec3(.16),diffuseColor.rgb,.84);
      outgoingLight+=fabricTransmission*vec3(1.,.43,.10)*balloonBurn*burnerFalloff*2.8;
      #include <opaque_fragment>`);
    };
    m.customProgramCacheKey=()=> 'showcase-balloon-fabric-v4';
   });
   car.traverse(o=>{if(!o.isMesh)return;o.castShadow=o.receiveShadow=true;
    if(/canvas[AD]/.test(o.material.name)){
     const m=o.material.clone();materials.add(m);o.material=m;m.emissive.set(0xff7b16);m.emissiveIntensity=0;
     o.userData.burner=true;
     o.userData.flameScale=o.scale.clone();o.castShadow=false;
    }
   });
   // Four load lines join the burner frame to the envelope throat.
   const cableMat=new THREE.MeshStandardMaterial({color:0x554b3b,roughness:.8});materials.add(cableMat);
   for(const [x,z] of [[-.65,-.44],[.65,-.44],[.65,.44],[-.65,.44]]){
    const a=new THREE.Vector3(x,1.5,z),b=new THREE.Vector3(x*1.3,3.6,z*1.3),d=b.clone().sub(a);
    const geometry=new THREE.CylinderGeometry(.012,.012,d.length(),5);geometries.add(geometry);
    const cable=new THREE.Mesh(geometry,cableMat);cable.position.copy(a).add(b).multiplyScalar(.5);cable.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize());group.add(cable);
   }
   balloons.push({group,car,pulse,base,anchor:balloonAnchor(i,heading),index:i,seen:false,cycle:0});
  }
  return true;
 }).catch(error=>{if(!disposed)console.warn('Showcase balloons unavailable',error);return false;});
 return {ready,getHero:()=>balloons[0]?.group,update(time,camera,effectTime=time,closeupTime=null){
  const dt=lastTime===null?0:THREE.MathUtils.clamp(time-lastTime,0,.1);lastTime=time;
  if(stream){camera.updateMatrixWorld();frustum.setFromProjectionMatrix(viewProjection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));}
  sun.value.subVectors(sunlight.position,sunlight.target.position).normalize();sunColour.value.copy(sunlight.color).multiplyScalar(sunlight.intensity);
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
   b.group.visible=(closeupTime!==null&&b.index===0)||(b.group.position.distanceTo(camera.position)<4000&&p.y+25<camera.position.y-35);
   if(stream){
    bounds.center.copy(b.group.position);bounds.center.y+=12;
    const inView=frustum.intersectsSphere(bounds);
    const depth=(p.x-camera.position.x)*Math.sin(heading)-(p.z-camera.position.z)*Math.cos(heading);
    if(!inView&&(b.seen||depth<0)){
     b.anchor=landingBalloonRespawn(b.index,++b.cycle,camera.position,heading);b.seen=false;
     b.group.visible=false; // Apply the new distant position on the next frame.
    }else if(inView)b.seen=true;
   }
   // Deliberately timed burner runs for the close-up, with quiet intervals
   // between bursts. Keep the same flame and fabric response as the flotilla.
   const effect=closeupTime!==null&&b.index===0?burnerEffect((closeupTime+12)%14,0):burnerEffect(effectTime,b.index);
   b.pulse.value=effect.glow;b.base.value=p.y;
   b.car.traverse(o=>{if(o.userData.burner){o.visible=effect.flame>.01;o.material.emissiveIntensity=effect.flame*12;o.scale.copy(o.userData.flameScale);o.scale.y*=effect.stretch;}});
   const distance=b.group.position.distanceToSquared(camera.position);
   if(b.group.visible&&effect.flame>.01&&distance<closestDistance){closest={b,intensity:effect.flame};closestDistance=distance;}
  }
  burnerLight.intensity=0;
  if(closest){closest.b.group.updateMatrixWorld(true);burnerPosition.set(0,2.6,0);closest.b.group.localToWorld(burnerPosition);burnerLight.position.copy(burnerPosition);burnerLight.intensity=closest.intensity*700;}
 },dispose(){disposed=true;abort.abort();root.removeFromParent();burnerLight.removeFromParent();burnerLight.dispose();release();}};
}

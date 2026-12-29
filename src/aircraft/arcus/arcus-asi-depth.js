import {readPoint,smoothRamp} from '../arcus/arcus-geometry.js';
import {Vector3,Matrix} from '@babylonjs/core/Maths/math.vector.js';

import {instrumentBuilder} from './arcus-asi-reference.js';
const sceneSuns=new WeakMap();

// Presentation estimates, in metres. Both analogue panels; source pivots retained.
export function refineArcusAsiPointer(mesh,source,{hub=true}={}){
 const p=source.attributes.position,n=source.attributes.normal,uv=source.attributes.uv,out=instrumentBuilder();
 const centre=mesh.position.clone().negateInPlace();let lo=Infinity,hi=-Infinity;
 for(let i=0;i<p.count;i++){lo=Math.min(lo,p.getZ(i));hi=Math.max(hi,p.getZ(i));}centre.z=(lo+hi)*.5;
 const point=i=>new Vector3(p.getX(i),p.getY(i),centre.z+(p.getZ(i)-centre.z)*(.00065/(hi-lo)));
 let tip=point(0);for(let i=0;i<p.count;i++)if(Vector3.DistanceSquared(point(i),centre)>Vector3.DistanceSquared(tip,centre))tip=point(i);
 for(let i=0;i<p.count;i+=3)out.triangle(...[0,1,2].map(k=>point(i+k)),...[0,1,2].map(k=>readPoint(n,i+k,new Vector3())),[0,1,2].map(k=>[uv.getX(i+k),uv.getY(i+k)]));
 const front=new Vector3(0,0,-1),top=centre.z-(/ALTIMETER/.test(mesh.userData.simulator_node_name??mesh.name)?.0016:.00090),back=centre.z-.000325,r=/VARIO/.test(mesh.userData.simulator_node_name??mesh.name)?.0017:.0020,N=8;
 const ring=(a,z)=>new Vector3(centre.x+r*Math.cos(a),centre.y+r*Math.sin(a),z),normal=a=>new Vector3(Math.cos(a),Math.sin(a),0);
 for(let i=0;i<(hub?N:0);i++){const a=i/N*Math.PI*2,b=(i+1)/N*Math.PI*2;
  out.triangle(new Vector3(centre.x,centre.y,top),ring(a,top),ring(b,top),front.clone(),normal(a).scaleInPlace(.28).addInPlace(front.scale(.96)).normalize(),normal(b).scaleInPlace(.28).addInPlace(front.scale(.96)).normalize(),undefined,[1,1,1]);
  out.triangle(ring(a,top),ring(a,back),ring(b,back),normal(a),normal(a),normal(b),undefined,[1,1,1]);
  out.triangle(ring(a,top),ring(b,back),ring(b,top),normal(a),normal(b),normal(b),undefined,[1,1,1]);
 }
 const result=out.geometry();result.userData.arcusAsiContact={centre:centre.asArray(),tip:tip.asArray()};return result;
}

// Project a real needle point onto its dial along incoming sunlight. No shadow map.
export function projectArcusNeedleShadow(point,planeZ,toLight,target=new Vector3()){
 if(toLight.z>=-.06||point.z>=planeZ)return null;
 const travel=(planeZ-point.z)/toLight.z;
 return target.set(point.x+toLight.x*travel,point.y+toLight.y*travel,planeZ);
}

// Legacy export name retained; now binds all eight analogue dials / ten needles.
export function bindArcusAsiDepth(model){
 const dials=new Map(),needles=[];model.traverse(o=>{const name=o.userData.simulator_node_name??o.name;if(o.userData.arcusInstrumentRole==='dial')dials.set(name,o);if(o.userData.arcusInstrumentRole==='pointer'&&o.geometry.userData.arcusAsiContact)needles.push(o);});
 const groups=new Map();for(const needle of needles){const name=needle.userData.simulator_node_name??needle.name,dial=dials.get(name.replace('_THOUSANDS_NEEDLE',' DIAL').replace('_NEEDLE',' DIAL'));if(dial){if(!groups.has(dial))groups.set(dial,[]);groups.get(dial).push(needle);}}
 const bindings=[];
 for(const [dial,pointers]of groups){
  const count=pointers.length,matrix=Matrix.Identity(),inverse=Matrix.Identity(),sunDirection=new Vector3();
  const source=pointers.map(o=>({centre:Vector3.FromArray(o.geometry.userData.arcusAsiContact.centre),tip:Vector3.FromArray(o.geometry.userData.arcusAsiContact.tip)}));
  const vectorArray=()=>Array.from({length:count},()=>new Vector3());
  const uniforms={starts:{value:vectorArray()},tips:{value:vectorArray()},shadows:{value:vectorArray()},shadowTips:{value:vectorArray()},valid:{value:0}};
  const previous=dial.material.onBeforeCompile,key=dial.material.customProgramCacheKey();
  dial.material.onBeforeCompile=shader=>{previous.call(dial.material,shader);
   Object.assign(shader.uniforms,{uGaugeNeedleStart:uniforms.starts,uGaugeNeedleTip:uniforms.tips,uGaugeShadowStart:uniforms.shadows,uGaugeShadowTip:uniforms.shadowTips,uGaugeSunValid:uniforms.valid,uAsiNeedleCentre:{value:uniforms.starts.value[0]},uAsiNeedleTip:{value:uniforms.tips.value[0]}});
   shader.fragmentShader=`uniform vec3 uGaugeNeedleStart[${count}],uGaugeNeedleTip[${count}],uGaugeShadowStart[${count}],uGaugeShadowTip[${count}];uniform float uGaugeSunValid;\n`+shader.fragmentShader;
   shader.fragmentShader=shader.fragmentShader.replace('#include <aomap_fragment>',`#include <aomap_fragment>
    float gaugeContact=0.,gaugeShadow=0.;
    for(int k=0;k<${count};k++){
     vec2 segment=uGaugeNeedleTip[k].xy-uGaugeNeedleStart[k].xy,q=vInstrumentPoint.xy-uGaugeNeedleStart[k].xy;
     float along=clamp(dot(q,segment)/max(dot(segment,segment),1e-9),0.,1.);
     float contact=exp(-pow(length(q-along*segment)/.00145,2.));
     float hubContact=exp(-pow(length(q)/.0028,2.));
     gaugeContact=max(gaugeContact,max(contact*.24,hubContact*.30));
     vec2 shadowSegment=uGaugeShadowTip[k].xy-uGaugeShadowStart[k].xy,shadowQ=vInstrumentPoint.xy-uGaugeShadowStart[k].xy;
     float shadowAlong=clamp(dot(shadowQ,shadowSegment)/max(dot(shadowSegment,shadowSegment),1e-9),0.,1.);
     float shadowDistance=length(shadowQ-shadowAlong*shadowSegment),width=mix(.00105,.00030,shadowAlong);
     float penumbra=.00045+abs(vInstrumentPoint.z-uGaugeNeedleStart[k].z)*.08;
     float needleShadow=1.-smoothstep(max(0.,width-penumbra),width+penumbra,shadowDistance);
     float hubShadow=1.-smoothstep(.0016,.0026,length(shadowQ));
     gaugeShadow=max(gaugeShadow,max(needleShadow,hubShadow));
    }
    reflectedLight.indirectDiffuse*=1.-gaugeContact;
    reflectedLight.indirectSpecular*=1.-gaugeContact*.5;
    // Sun-driven local shadow approximation; indirect sky fill stays present.
    reflectedLight.directDiffuse*=1.-gaugeShadow*uGaugeSunValid*.88;
    reflectedLight.directSpecular*=1.-gaugeShadow*uGaugeSunValid*.88;
   `);
  };
  dial.material.customProgramCacheKey=()=>key+'-gauge-depth-shadow-v2-'+count;dial.material.needsUpdate=true;
  let boundScene,sun,fills=[];const planeZ=dial.geometry.attributes.position.getZ(0);
  const update=scene=>{
   if(scene&&scene!==boundScene){boundScene=scene;if(!sceneSuns.has(scene)){let found=null;const fill=[];for(const o of scene.lights??[]){if(o.getClassName()!=='DirectionalLight'||o.metadata?.worldOnly)continue;if(o.metadata?.foregroundShadowLight)found=o;else fill.push(o);}sceneSuns.set(scene,{sun:found,fills:fill});}({sun,fills}=sceneSuns.get(scene));}
   inverse.copyFrom(dial.node.getWorldMatrix()).invert();
   if(sun&&sun.intensity>.001){Vector3.TransformNormalToRef(sun.direction,inverse,sunDirection).negateInPlace().normalize();let fillIntensity=0;for(const fill of fills)if(fill.isEnabled()&&(!fill.includeOnlyWithLayerMask||(fill.includeOnlyWithLayerMask&dial.layers.mask)))fillIntensity+=Math.max(0,fill.intensity);uniforms.valid.value=smoothRamp(-sunDirection.z,.06,.18)*sun.intensity/(sun.intensity+fillIntensity+1e-6);}else uniforms.valid.value=0;
   for(let k=0;k<count;k++){
    pointers[k].node.getWorldMatrix().multiplyToRef(inverse,matrix);const start=Vector3.TransformCoordinatesToRef(source[k].centre,matrix,uniforms.starts.value[k]),tip=Vector3.TransformCoordinatesToRef(source[k].tip,matrix,uniforms.tips.value[k]);
    if(!uniforms.valid.value||!projectArcusNeedleShadow(start,planeZ,sunDirection,uniforms.shadows.value[k])||!projectArcusNeedleShadow(tip,planeZ,sunDirection,uniforms.shadowTips.value[k])){uniforms.shadows.value[k].copyFrom(start);uniforms.shadowTips.value[k].copyFrom(tip);}
   }
  };
  const before=dial.onBeforeRender;dial.onBeforeRender=function(renderer,scene,...args){before?.call(this,renderer,scene,...args);update(scene);};bindings.push({dial,pointers,update,uniforms});
 }
 return bindings;
}

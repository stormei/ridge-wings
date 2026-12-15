import * as T from 'three';
import {instrumentBuilder} from './arcus-asi-reference.js';
const sceneSuns=new WeakMap();

// Presentation estimates, in metres. Both analogue panels; source pivots retained.
export function refineArcusAsiPointer(mesh,source,{hub=true}={}){
 const p=source.attributes.position,n=source.attributes.normal,uv=source.attributes.uv,out=instrumentBuilder();
 const centre=mesh.position.clone().negate();let lo=Infinity,hi=-Infinity;
 for(let i=0;i<p.count;i++){lo=Math.min(lo,p.getZ(i));hi=Math.max(hi,p.getZ(i));}centre.z=(lo+hi)*.5;
 const point=i=>new T.Vector3(p.getX(i),p.getY(i),centre.z+(p.getZ(i)-centre.z)*(.00065/(hi-lo)));
 let tip=point(0);for(let i=0;i<p.count;i++)if(point(i).distanceToSquared(centre)>tip.distanceToSquared(centre))tip=point(i);
 for(let i=0;i<p.count;i+=3)out.triangle(...[0,1,2].map(k=>point(i+k)),...[0,1,2].map(k=>new T.Vector3().fromBufferAttribute(n,i+k)),[0,1,2].map(k=>[uv.getX(i+k),uv.getY(i+k)]));
 const front=new T.Vector3(0,0,-1),top=centre.z-(/ALTIMETER/.test(mesh.userData.simulator_node_name??mesh.name)?.0016:.00090),back=centre.z-.000325,r=/VARIO/.test(mesh.userData.simulator_node_name??mesh.name)?.0017:.0020,N=8;
 const ring=(a,z)=>new T.Vector3(centre.x+r*Math.cos(a),centre.y+r*Math.sin(a),z),normal=a=>new T.Vector3(Math.cos(a),Math.sin(a),0);
 for(let i=0;i<(hub?N:0);i++){const a=i/N*Math.PI*2,b=(i+1)/N*Math.PI*2;
  out.triangle(new T.Vector3(centre.x,centre.y,top),ring(a,top),ring(b,top),front.clone(),normal(a).multiplyScalar(.28).addScaledVector(front,.96).normalize(),normal(b).multiplyScalar(.28).addScaledVector(front,.96).normalize(),undefined,[1,1,1]);
  out.triangle(ring(a,top),ring(a,back),ring(b,back),normal(a),normal(a),normal(b),undefined,[1,1,1]);
  out.triangle(ring(a,top),ring(b,back),ring(b,top),normal(a),normal(b),normal(b),undefined,[1,1,1]);
 }
 const result=out.geometry();result.userData.arcusAsiContact={centre:centre.toArray(),tip:tip.toArray()};return result;
}

// Project a real needle point onto its dial along incoming sunlight. No shadow map.
export function projectArcusNeedleShadow(point,planeZ,toLight,target=new T.Vector3()){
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
  const count=pointers.length,matrix=new T.Matrix4(),inverse=new T.Matrix4(),rotation=new T.Matrix3(),sunDirection=new T.Vector3(),sunTarget=new T.Vector3();
  const source=pointers.map(o=>({centre:new T.Vector3().fromArray(o.geometry.userData.arcusAsiContact.centre),tip:new T.Vector3().fromArray(o.geometry.userData.arcusAsiContact.tip)}));
  const vectorArray=()=>Array.from({length:count},()=>new T.Vector3());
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
   if(scene&&scene!==boundScene){boundScene=scene;if(!sceneSuns.has(scene)){let found=null;const fill=[];scene.traverse(o=>{if(!o.isDirectionalLight||o.userData.worldOnly)return;if(o.userData.foregroundShadowLight)found=o;else fill.push(o);});sceneSuns.set(scene,{sun:found,fills:fill});}({sun,fills}=sceneSuns.get(scene));}
   inverse.copy(dial.matrixWorld).invert();rotation.setFromMatrix4(inverse);
   if(sun&&sun.intensity>.001){sun.getWorldPosition(sunDirection);sun.target.getWorldPosition(sunTarget);sunDirection.sub(sunTarget).applyMatrix3(rotation).normalize();let fillIntensity=0;for(const fill of fills)if(fill.visible&&fill.layers.test(dial.layers))fillIntensity+=Math.max(0,fill.intensity);uniforms.valid.value=T.MathUtils.smoothstep(-sunDirection.z,.06,.18)*sun.intensity/(sun.intensity+fillIntensity+1e-6);}else uniforms.valid.value=0;
   for(let k=0;k<count;k++){
    matrix.copy(inverse).multiply(pointers[k].matrixWorld);const start=uniforms.starts.value[k].copy(source[k].centre).applyMatrix4(matrix),tip=uniforms.tips.value[k].copy(source[k].tip).applyMatrix4(matrix);
    if(!uniforms.valid.value||!projectArcusNeedleShadow(start,planeZ,sunDirection,uniforms.shadows.value[k])||!projectArcusNeedleShadow(tip,planeZ,sunDirection,uniforms.shadowTips.value[k])){uniforms.shadows.value[k].copy(start);uniforms.shadowTips.value[k].copy(tip);}
   }
  };
  const before=dial.onBeforeRender;dial.onBeforeRender=function(renderer,scene,...args){before.call(this,renderer,scene,...args);update(scene);};bindings.push({dial,pointers,update,uniforms});
 }
 return bindings;
}

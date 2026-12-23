// WebGPU port of the WebGL Molde Summer Fjord preset. Both renderers
// consume the same spectrum seeds, metre domains and optical coefficients.
import {bindHorizon,horizonWGSL} from './horizon.js';
import {horizonTintWGSL,sunSource} from './atmosphere-wgsl.js';
import {Mesh,MeshPhysicalMaterial,PlaneGeometry,Vector3 as Point} from 'three';
import {Vector2,Vector3,Vector4} from '@babylonjs/core/Maths/math.vector.js';
import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial.js';
import {ShaderLanguage} from '@babylonjs/core/Materials/shaderLanguage.js';
import {FJORD_ENVIRONMENT,FJORD_OPTICS,waterWindEnergy,whitecapStrength} from '../../scenery/water/WaterEnvironment.ts';
import {VIDEO_WATER_TUNING} from '../../scenery/water/summer/profile.js';
import {CREST_BANDS,gravityWave} from '../../scenery/water/summer/scale.js';
import {SOLAR_SLOPE_VARIANCE,GEOMETRIC_SLOPE_VARIANCE} from '../../scenery/water/summer/sun-physics.js';
import {createFjordFields} from './fjord-spectrum.js';
import {referenceSampling} from './fjord-reference.js';
import {aerialShader,aerosolPerKm,scenery19} from './aerial-perspective.js';
import {fetchWGSL} from './fetch.js';
import {bindRiverReflection} from './river-reflection.js';
import {createLakeMirror} from './lake-mirror.js';

export const marineSite=site=>!Number.isFinite(site.waterElevationM)&&!site.waterPolygons&&!site.waterPolygon&&site.elevationM<50;

// The survey's west and north edges lead into open sea. This only
// extends the reflection candidate, never the dry-land or vegetation mask.
export function offshore(coast,x,z){
 const b=coast?.bounds.value;
 return !!b&&x<=b.x+b.z&&z<=b.y+b.w&&(x<b.x||z<b.y);
}

const crestCode=CREST_BANDS.map(({wavelengthM,amplitudeM,angle},i)=>{
 const {k,omega}=gravityWave(wavelengthM);
 return `{
 let axis=vec2f(${Math.cos(angle)},${Math.sin(angle)});
 let phase=dot(p,axis)*${k}-uniforms.sea.x*${omega}+${(i*2.39).toFixed(2)};
 h+=${amplitudeM}*sin(phase);s+=axis*(${amplitudeM*k}*cos(phase));
 }`;
}).join('\n');
// Long gravity-wave slopes become visible only after several kilometres
// of clear fetch. Keep geometry at chart datum to avoid moving the coast.
const swellCode=[[54,.085,-.25],[83,.17,.12],[117,.105,.39]].map(([length,height,angle],i)=>{
 const {k,omega}=gravityWave(length);
 return `{
  let dir=wind*${Math.cos(angle)}+across*${Math.sin(angle)};
  let phase=dot(point.xz,dir)*${k}-time*${omega}+${(i*1.79).toFixed(2)};
  oceanSlope+=dir*cos(phase)*${height*k}*smoothstep(2.,8.,${length}./pixelM);
 }`;
}).join('\n');
const vertexSource=`
attribute position:vec3f;
uniform world:mat4x4f;
uniform sceneryJitter: vec2f;
uniform viewProjection:mat4x4f;
uniform sea:vec4f;
uniform light:vec4f;
varying point:vec3f;
varying crest:vec2f;
@vertex fn main(input:VertexInputs)->FragmentInputs{
 let unit=vertexInputs.position.xy*vec2f(1.,-1.);
 let n=abs(unit)*64.;
 let reach=select(n,48.*pow(vec2f(150000./48.),(n-48.)/16.),n>vec2f(48.));
 let delta=sign(unit)*reach;
 let p=uniforms.world[3].xz+delta;
 var h=0.;var s=vec2f(0.);
 ${crestCode}
 let radius=length(delta);
 let t=clamp((radius-24.)/24.,0.,1.);
 let fade=1.-t*t*(3.-2.*t);
 let gain=uniforms.light.w*min(1.4,sqrt(uniforms.sea.z/(7.*.514444)));
 vertexOutputs.crest=(s*fade-h*6.*t*(1.-t)/24.*delta/max(radius,.001))*gain;
 let point=vec3f(p.x,uniforms.world[3].y+h*fade*gain,p.y);
 vertexOutputs.point=point;
 vertexOutputs.position=uniforms.viewProjection*vec4f(point,1.);
 ${horizonWGSL}
}`;

// Inverse range is approximately proportional to depression angle over a
// level sea. Finish before either the geometric horizon or the far clip.
// Bound the width at very low altitude to preserve nearby wave detail.
export function seaHorizonRange(heightM,farM,out){
 const end=.9*Math.min(farM,Math.sqrt(2*6371000*Math.max(2,heightM)));
 return out.set(1/end,1/end+.026/Math.max(100,heightM));
}

function marineFragment(layered,withSky=true){
 return `
${layered?aerialShader(true,true):''}
varying point:vec3f;
varying crest:vec2f;
uniform sea:vec4f;
uniform eye:vec3f;
uniform sun:vec3f;
uniform haze:vec4f;
uniform gains:vec4f;
uniform optics:vec4f;
uniform light:vec4f;
uniform patches:vec4f;
uniform longVar:vec4f;
uniform shortVar:vec4f;
uniform coastBox:vec4f;
uniform seaLevel:f32;
${withSky?`
uniform seaRange:vec2f;
uniform skyLight:vec4f;
uniform horizon:vec3f;
${horizonTintWGSL}
${sunSource(layered)}`:''}
uniform mouth0:vec4f;
uniform mouth1:vec4f;
uniform mouth2:vec4f;
uniform mouth3:vec4f;
// A soft, widening freshwater plume. Vector length encodes channel width.
fn outflow(p:vec2f,mouth:vec4f)->f32{
 let width=length(mouth.zw);
 if(width<1.){return 0.;}
 let axis=mouth.zw/width;
 let offset=(p-mouth.xy)/width;
 let along=dot(axis,offset);
 let lateral=dot(vec2f(-axis.y,axis.x),offset);
 let radius=1.45+.19*max(0.,along);
 return smoothstep(-1.6,-.3,along)*(1.-smoothstep(.3,10.,along))*
  (1.-smoothstep(.35,1.4,abs(lateral)/radius));
}
var fetchMapSampler:sampler;var fetchMap:texture_2d<f32>;
${fetchWGSL(true)}
uniform landscapeClip:mat4x4f;
uniform landscapePlane:vec4f;
var landscapeMapSampler:sampler;var landscapeMap:texture_2d<f32>;
var chopSampler:sampler;var chop:texture_2d<f32>;
var swellSampler:sampler;var swell:texture_2d<f32>;
var glitterSampler:sampler;var glitter:texture_2d<f32>;
${referenceSampling}
fn masking(c:f32,v:f32)->f32{
 let a=c/sqrt(max(1e-12,(1.-c*c)*2.*v));
 let e=exp(-a*a);
 let erfc=2.*e/(2.319*a+sqrt(4.+1.52*a*a));
 return max(0.,(e-a*1.77245385*erfc)/(2.*a*1.77245385));
}
fn solar(view:vec3f,axis:vec2f,mean:vec2f,lost:vec2f,shortWave:vec4f,energy:f32,nearGain:f32,crest:vec2f)->f32{
 let light=uniforms.sun;
 let speed=max(.2,uniforms.sea.z);
 let total=vec2f(.00316*speed,.003+.00192*speed);
 let remaining=max(vec2f(0.),total-uniforms.longVar.xy*energy-vec2f(${GEOMETRIC_SLOPE_VARIANCE})*nearGain*nearGain);
 let gains=remaining*.8/uniforms.shortVar.xy;
 let scale=min(gains.x,gains.y)*pow(smoothstep(.05,.5,uniforms.sea.z),2.);
 let shortLost=max(vec2f(0.),shortWave.zw-shortWave.xy*shortWave.xy)+uniforms.shortVar.zw;
 let variance=max(vec2f(${SOLAR_SLOPE_VARIANCE}),remaining+lost+(shortLost-uniforms.shortVar.xy)*scale+${SOLAR_SLOPE_VARIANCE});
 let base=normalize(vec3f(-crest.x,1.,-crest.y));
 let across=normalize(cross(vec3f(axis.x,0.,axis.y),base));
 let along=cross(base,across);
 let halfDir=normalize(light+view);
 let nh=max(.001,dot(base,halfDir));
 let slope=-vec2f(dot(halfDir,along),dot(halfDir,across))/nh-mean-shortWave.xy*sqrt(scale);
 let distribution=exp(-.5*dot(slope*slope,1./variance))/(6.2831853*sqrt(variance.x*variance.y)*pow(nh,4.));
 let v=vec2f(dot(view.xz,axis),dot(view.xz,vec2f(-axis.y,axis.x)));
 let l=vec2f(dot(light.xz,axis),dot(light.xz,vec2f(-axis.y,axis.x)));
 let nv=max(.001,view.y);
 let shadow=1.+masking(nv,dot(total,v*v)/max(1e-8,dot(v,v)))+masking(max(.001,light.y),dot(total,l*l)/max(1e-8,dot(l,l)));
 return distribution*(.02037+.97963*pow(1.-clamp(dot(view,halfDir),0.,1.),5.))*step(.0001,light.y)/(4.*nv*shadow);
}
@fragment fn main(input:FragmentInputs)->FragmentOutputs{
 let point=fragmentInputs.point;
 let delta=uniforms.eye-point;
 let view=normalize(delta);
 let wind=vec2f(sin(uniforms.sea.y),cos(uniforms.sea.y));
 let across=vec2f(-wind.y,wind.x);
 let summer=uniforms.light.w>.5;
 let metre=vec2f(dot(point.xz,wind),dot(point.xz,across));
 let p=metre/uniforms.gains.z;
 let footprint=max(.0001,max(length(dpdx(p)),length(dpdy(p))));
 let time=uniforms.sea.x;
 let lane=(metre-vec2f(time*select(.22,.10,summer),0.))/select(vec2f(850.,300.),vec2f(1400.,450.),summer)
  /uniforms.patches.x-vec2f(time*uniforms.patches.z*sqrt(uniforms.sea.w)*.001,0.);
 let patchUV=lane+2.1*(vec2f(fjordNoise(lane*.53+12.7+time*vec2f(.008,-.005)*uniforms.patches.w),
  fjordNoise(lane*.67-8.3+time*vec2f(-.006,.009)*uniforms.patches.w))-.5);
 let broad=fjordNoise(patchUV)-.5;
 let small=(fjordNoise(patchUV*3.1+23.1)-.5)*exp(-pow(footprint/85.,2.));
 let patchWeight=clamp(.5+(smoothstep(.34,.62,.5+.65*broad+.35*small)-.5)*uniforms.patches.y,0.,1.);
 let reach=openFetch(point.xz,wind);
 let shelter=mix(.34,1.,sqrt(reach));
 let plume=max(max(outflow(point.xz,uniforms.mouth0),outflow(point.xz,uniforms.mouth1)),
               max(outflow(point.xz,uniforms.mouth2),outflow(point.xz,uniforms.mouth3)));
 let strength=mix(.30,1.85,patchWeight)*shelter*shelter*(1.-.46*plume);
 var a:vec4f;
 var b:vec4f;
 if(summer){
  a=textureSample(chop,chopSampler,p/16.);
  b=textureSample(swell,swellSampler,p/60.+vec2f(.37,.13));
 }else{
  a=moments(chop,chopSampler,p/16.);
  b=moments(swell,swellSampler,p/60.+vec2f(.37,.13));
 }
 let micro=textureSample(glitter,glitterSampler,p/.75);
 let energy=select(1.,clamp(uniforms.sea.w/.21,0.,2.),summer);
 let weights=uniforms.gains.xy*vec2f(.95,1.235)*sqrt(energy);
 let m=a.xy*weights.x+b.xy*weights.y;
 let visible=select(vec2f(1.),smoothstep(vec2f(2.),vec2f(8.),vec2f(2.,8.)/footprint),summer);
 let slope=(a.xy*weights.x*visible.x+b.xy*weights.y*visible.y)*sqrt(strength);
 let pixelM=footprint*uniforms.gains.z;
 var oceanSlope=vec2f(0.);
 ${swellCode}
 let swellGain=smoothstep(.78,.995,reach)*smoothstep(.5,8.,uniforms.sea.z)*(1.-plume);
 let normalSlope=wind*slope.x+across*slope.y+fragmentInputs.crest+oceanSlope*swellGain;
 let normal=normalize(vec3f(-normalSlope.x,1.,-normalSlope.y));
 let variance=max(vec2f(0.),a.zw-a.xy*a.xy)*weights.x*weights.x+max(vec2f(0.),b.zw-b.xy*b.xy)*weights.y*weights.y;
 let lost=max(vec2f(0.),a.zw-a.xy*a.xy*visible.x*visible.x)*weights.x*weights.x+
          max(vec2f(0.),b.zw-b.xy*b.xy*visible.y*visible.y)*weights.y*weights.y;
 let rough=clamp(pow(.00005+.026*pow(strength*uniforms.sea.w,2.)+(lost.x+lost.y)*strength,.25),.085,.43)*uniforms.gains.w;
 let c=clamp(dot(normal,view),0.,1.);
 let ct=sqrt(1.-(1.-c*c)/(1.333*1.333));
 let rs=(c-1.333*ct)/(c+1.333*ct);
 let rp=(1.333*c-ct)/(1.333*c+ct);
 let fresnel=.5*(rs*rs+rp*rp);
 let crestNormal=normalize(vec3f(-fragmentInputs.crest.x,1.,-fragmentInputs.crest.y));
 let ray=reflect(-view,normalize(mix(crestNormal,normal,select(1.,.65,summer))));
 let flatRay=vec3f(-view.x,view.y,-view.z);
 let clip=uniforms.landscapeClip*vec4f(point,1.);
 let uv0=clip.xy/max(.001,clip.w)*.5+.5;
 let shifted=clip+uniforms.landscapeClip*vec4f((ray-flatRay)*length(delta),0.);
 let offset=shifted.xy/max(.001,shifted.w)*.5+.5-uv0;
 let bounded=select(1.-smoothstep(.04,.12,length(offset)),inverseSqrt(1.+dot(offset,offset)/.001225),summer);
 let uv=uv0+offset*bounded*smoothstep(0.,.03,ray.y);
 let edge=min(uv,1.-uv);
 let sameLevel=1.-smoothstep(.05,.16,abs(uniforms.seaLevel-uniforms.landscapePlane.x));
 let confidence=sameLevel*(1.-uniforms.landscapePlane.z)*step(.00001,clip.w)*smoothstep(.005,.06,min(edge.x,edge.y))*uniforms.landscapePlane.y;
 let grazing=1.-smoothstep(.18,.8,c);
 let size=vec2f(textureDimensions(landscapeMap));
 let pixels=max(length(dpdx(uv)*size),length(dpdy(uv)*size));
 let lod=clamp(log2(max(1.,max(pixels,rough*rough*size.x*select(.30,.25+.30*grazing,summer)))),0.,5.);
 let sceneRGB=textureSampleLevel(landscapeMap,landscapeMapSampler,uv,lod).rgb;
 let sky=mix(uniforms.haze.rgb,vec3f(.085,.22,.46),sqrt(max(0.,ray.y)))*uniforms.light.x;
 let weight=(.08+.47*grazing)*(1.-smoothstep(.18,.42,rough))*confidence;
 let reflected=select(mix(sky,sceneRGB,confidence),sky+clamp(sceneRGB-sky,-sky,.8*sky)*weight,summer);
 let scatter=vec3f(${FJORD_OPTICS.scattering})*vec3f(1.25,1.35,1.18);
 let extinction=scatter+vec3f(${FJORD_OPTICS.absorption})*uniforms.optics.x;
 let body=uniforms.light.x*uniforms.optics.y*scatter/extinction*(1.-exp(-extinction*uniforms.optics.z));
 let nearGain=(1.-smoothstep(24.,48.,length(delta.xz)))*min(1.4,sqrt(uniforms.sea.z/(7.*.514444)));
 var spec=referenceSun(view,normal,rough);
 if(summer){spec=solar(view,wind,m,variance,micro,energy,nearGain,fragmentInputs.crest);}
 let coherence=1.-.48*smoothstep(.12,.75,c)*smoothstep(.12,.36,rough);
 let mixedBody=mix(body,vec3f(.19,.31,.32)*uniforms.light.x,plume*.85);
 let rgb=mixedBody*(1.-fresnel)+reflected*fresnel*uniforms.optics.w*coherence+uniforms.light.y*spec*vec3f(1.,.94,.82);
 let foamP=(metre-vec2f(time*.85,time*.09))/vec2f(11.,4.);
 let foamNoise=.7*fjordNoise(foamP)+.3*fjordNoise(foamP*2.13+17.);
 let foamPatch=smoothstep(mix(.79,.59,min(1.,uniforms.light.z)),.88,foamNoise);
 let foam=min(.55,.7*shelter*uniforms.light.z*foamPatch*smoothstep(.055,.18,length(slope))*(1.-smoothstep(1.,7.,footprint)));
 ${layered?'':'let fog=exp(-pow(length(delta)*uniforms.haze.w,2.));'}
 ${withSky?'let aa=sunFootprint(-view);':''}
 let region=(point.xz-uniforms.coastBox.xy)/uniforms.coastBox.zw;
 // The offshore side of the Norwegian survey opens to the west and
 // north. Terrain still occludes this plane around islands and fjords.
 if(any(region>vec2f(1.))){discard;}
 let seaRGB=mix(rgb,vec3f(.62),foam);
 var water=${layered?
  'sceneryAir(seaRGB,uniforms.eye,point,.04-uniforms.seaLevel,uniforms.sun,uniforms.haze)':
  'mix(uniforms.haze.rgb,seaRGB,fog)'};
 ${withSky?`let range=uniforms.seaRange;
 let inverseDistance=inverseSqrt(max(1.,dot(delta,delta)));
 if(inverseDistance<range.y){
  let tint=horizonTint(-view,uniforms.skyLight.z);
  let background=lowerSky(-view,uniforms.skyLight.x,tint)+sunRadiance(-view,aa);
  water=mix(background,water,smoothstep(range.x,range.y,inverseDistance));
 }`:''}
 fragmentOutputs.color=vec4f(water,1.);
}`;

}
export const fjordFragment=marineFragment(scenery19());

export function createMoldefjord(root,renderer,site,camera,field,shared=null){
 const {scene,domElement}=renderer;
 const level=.04-site.elevationM;
 const geometry=new PlaneGeometry(2,2,128,128);
 const mesh=new Mesh(geometry,new MeshPhysicalMaterial({color:0xffffff,ior:1.333,roughness:.19}));
 mesh.name='Moldefjord · marine surface';
 mesh.frustumCulled=false;
 mesh.rotation.x=-Math.PI/2;
 mesh.position.y=level;
 root.add(mesh);
 // Only ENLB uses directional haze. A Molde departure retains the
 // camera-facing horizon colour supplied by the M18 sky.
 const layered=field?.localBudget&&scenery19();
 const sky=field?.marineSky;
 const fragmentSource=sky&&layered?fjordFragment:marineFragment(false,!!sky);
 const material=new ShaderMaterial('Moldefjord',scene,{vertexSource,fragmentSource},{
  shaderLanguage:ShaderLanguage.WGSL,attributes:['position'],uniforms:['world','viewProjection','sea','sun','eye','haze','gains','optics','light','patches','longVar','shortVar']});
 bindHorizon(material);
 const range=new Vector2();
 if(sky){
  field.sky.material.setFloat('marineHorizon',1);
  material.setVector4('skyLight',sky.light);
  if(layered)material.setVector4('solarBeam',sky.beam);
 }
 renderer.overrides.set(mesh.material,material);
 const mirror=shared?.mirror??createLakeMirror(renderer,material,field,camera,true);
 if(shared)bindRiverReflection(scene,material);
 else mirror.levelAt=(x,z)=>{
  const {coast}=mesh.material.userData;
  return mesh.visible&&(offshore(coast,x,z)||coast?.isSea(x,z))?level:null;
 };
 const fft=createFjordFields(scene,material);
 const [a,b,s]=fft.fields;
 shared?.surface.setTexture('chop',a.texture).setTexture('swell',b.texture);
 const box=new Vector4(),mouths=Array.from({length:4},()=>new Vector4());
 material.setFloat('seaLevel',level);
 const worldEye=new Point(),eye=new Vector3(),sunlight=new Vector3(),fog=scene.fogColor.clone();
 const sea=new Vector4(),haze=new Vector4(),gains=new Vector4(),optics=new Vector4(),light=new Vector4(),patches=new Vector4(),variance=new Vector4();
 material.setVector4('shortVar',new Vector4(...s.full,s.full[0]-s.filtered[0],s.full[1]-s.filtered[1]));
 const diagnose=new URLSearchParams(globalThis.location?.search).get('waterdebug')==='1';
 let last=null,seconds=0,energy=null,summer=true,nextReport=0;
 return {mesh,level,setMode(value){summer=value==='summer';},update(position,time,weather,sun,daylight,tuning=VIDEO_WATER_TUNING){
  const coast=mesh.material.userData.coast;
  if(!shared)mesh.visible=!!coast?.loaded.value;
  if(mesh.visible){
   for(let i=0;i<mouths.length;i++){
    const m=coast.mouths?.[i];
    material.setVector4('mouth'+i,mouths[i].set(m?.x??0,m?.z??0,m?.dx??0,m?.dz??0));
   }
   const b=coast.bounds.value;
   material.setTexture('fetchMap',renderer.materials.texture(coast.mask.value));
   material.setVector4('coastBox',box.set(b.x,b.y,b.z,b.w));
  }
  camera.getWorldPosition(worldEye);
  mesh.position.set(worldEye.x,level,worldEye.z);
  if(sky)material.setColor3('horizon',sky.horizon)
   .setVector2('seaRange',seaHorizonRange(worldEye.y-level,camera.far,range));
  const dt=last==null?0:Math.min(.25,Math.max(0,time-last));
  last=time;seconds+=dt*tuning.waveSpeed;
  const ready=fft.update(seconds,tuning,summer);
  domElement.dataset.waterWaves=ready?(summer?'Summer fjord · 2 × 128² + 64² WebGPU FFT':'Moldefjord · 2 × 128² WebGPU FFT'):'Moldefjord · preparing';
  const speed=Math.max(0,weather.windKts)*.514444;
  const target=waterWindEnergy({windSpeedMps:speed},FJORD_ENVIRONMENT);
  energy=energy==null?target:energy+(target-energy)*(1-Math.exp(-dt/3));
  if(diagnose&&performance.now()>=nextReport){
   nextReport=performance.now()+500;
   domElement.dataset.marineWater=JSON.stringify({level,visible:mesh.visible,shared:!!shared,ready,mouths:coast?.mouths?.length??0,
    fftCount:summer?3:2,windMps:speed,windEnergy:energy,mirror:mirror.stats.level});
  }
  const fine=(tuning.fine*.95)**2,coarse=(tuning.coarse*1.235)**2;
  scene.fogColor.toLinearSpaceToRef(fog,true);
  material.setVector3('eye',eye.set(worldEye.x,worldEye.y,worldEye.z));
  material.setVector3('sun',sunlight.set(sun.x,sun.y,sun.z));
  material.setVector4('haze',haze.set(fog.r,fog.g,fog.b,layered?aerosolPerKm(scene.fogDensity):scene.fogDensity));
  material.setVector4('sea',sea.set(seconds,-weather.windFrom*Math.PI/180,speed,energy));
  material.setVector4('longVar',variance.set(a.full[0]*fine+b.full[0]*coarse,a.full[1]*fine+b.full[1]*coarse,0,0));
  material.setVector4('gains',gains.set(tuning.fine,tuning.coarse,tuning.waveSize,tuning.roughness));
  material.setVector4('optics',optics.set(tuning.absorption,tuning.body,tuning.depth,tuning.reflection));
  material.setVector4('patches',patches.set(tuning.patchScale,tuning.patchStrength,tuning.patchMotion,tuning.patchEvolution));
  material.setVector4('light',light.set(.12+.88*daylight,tuning.sunStrength*(field?.daylight?.direct??daylight),whitecapStrength(speed)*tuning.foam,summer?1:0));
 },dispose(){
  if(diagnose)delete domElement.dataset.marineWater;
  if(!shared)mirror.dispose();
  fft.dispose();renderer.overrides.delete(mesh.material);
  mesh.removeFromParent();geometry.dispose();material.dispose();mesh.material.dispose();
 }};
}

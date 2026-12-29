import {dynamicSun} from './atmosphere-profile.js';
import {bindHorizon,horizonWGSL} from './horizon.js';
import {marineSite,createMoldefjord,offshore} from './moldefjord.js';
import {createLakeMirror} from './lake-mirror.js';
import {scenery17} from '../../scenery/water/scenery17.js';
import {fetchWGSL} from './fetch.js';
import {referenceSampling} from './fjord-reference.js';
import {lakeOpticsWGSL,detailedLakeWGSL,spectralLakeWGSL} from './lake-optics.js';
import {RawTexture} from '@babylonjs/core/Materials/Textures/rawTexture.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {shoalWGSL,lakeNoiseWGSL} from './bjorli-banks.js';
import {lakeInterior} from './shoreline.js';
import * as THREE from 'three';
import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial.js';
import {ShaderLanguage} from '@babylonjs/core/Materials/shaderLanguage.js';
import {Vector3,Vector4} from '@babylonjs/core/Maths/math.vector.js';
import {skyForScene} from './sky.js';
import {lakeHorizonWGSL,ridgeWGSL} from './ridge-light.js';
import {aerialShader,aerosolPerKm} from './aerial-perspective.js';
import {groundTransmissionWGSL} from './cloud-shadow.js';

const vertexSource=`
attribute position: vec3f;
uniform world: mat4x4f;
uniform sceneryJitter: vec2f;
uniform viewProjection: mat4x4f;
varying point: vec3f;
@vertex fn main(input: VertexInputs) -> FragmentInputs {
  let p=uniforms.world*vec4f(vertexInputs.position,1.);
  vertexOutputs.point=p.xyz;
  vertexOutputs.position=uniforms.viewProjection*p;
 ${horizonWGSL}
}`;
const valleyWater=banks=>`
  // Schlick for water. A rough wind-ruffled surface broadens the
  // reflected solar disc and reduces the peak at grazing angles.
  let grazing=1.-clamp(dot(n,view),0.,1.);
  let rough=clamp(uniforms.waves.z*36.,0.,1.);
  let fresnel=.0204+(.9796-.21*rough)*pow(grazing,5.);
  let point=fragmentInputs.point;
  let skyView=lakeSkyVisibility(point,reflected);
  let sunlight=groundCloudTransmission(point,uniforms.eye)*ridgeTransmission(point).x*uniforms.lakeSun;
  let sky=mix(uniforms.haze.rgb,vec3f(.08,.22,.46),sqrt(max(0.,reflected.y)));
  let slope=mix(vec3f(.035,.058,.046),vec3f(.082,.105,.115),smoothstep(.01,.38,reflected.y));
  let surroundings=mix(slope*(.58+.42*sunlight),sky*(.52+.34*uniforms.lakeSun),skyView);
  let facing=max(0.,dot(reflected,uniforms.sun));
  let glint=pow(facing,mix(1800.,310.,rough))*uniforms.light.w*sunlight*skyView;
  ${banks?shoalWGSL:'let lakeTint=vec3f(.014,.053,.062);'}
  let body=lakeTint*uniforms.light.y*(.66+.34*sunlight);
  let surface=mix(body,surroundings,clamp(fresnel*uniforms.light.z,0.,1.));
  let combined=(surface+vec3f(1.,.89,.70)*glint)*uniforms.light.x;
  fragmentOutputs.color=vec4f(sceneryAir(combined,uniforms.eye,point,uniforms.groundEye.w,uniforms.sun,uniforms.haze),1.);
`;
const inlandOptics=(valley,detail)=>`
  let point=fragmentInputs.point;
  let st=((point.xz-uniforms.hydroFrame.xy)*vec2f(uniforms.hydroFrame.z,1.)-uniforms.shoreWindow.xy)*uniforms.shoreWindow.z;
  let edge=min(min(st.x,st.y),min(1.-st.x,1.-st.y));
  let d=textureSampleLevel(shoreMap,shoreMapSampler,st,0.).r;
  let coarseM=mix(128.,128.*d,uniforms.shoreWindow.w*smoothstep(0.,.08,edge));
  ${detail?`
  let detailST=((point.xz-uniforms.hydroFrame.xy)*vec2f(uniforms.hydroFrame.z,1.)-uniforms.detailWindow.xy)*uniforms.detailWindow.z;
  let border=.5-max(abs(detailST.x-.5),abs(detailST.y-.5));
  let atlasSize=vec2f(textureDimensions(detailMap));
  let detailUV=(vec2f(0.,atlasSize.y-1024.)+clamp(detailST*1024.,vec2f(.5),vec2f(1023.5)))/atlasSize;
  let bank=textureSampleLevel(detailMap,detailMapSampler,detailUV,0.).rg;
  let signedM=(bank.r*255.-128.)*.5;
  let coverage=uniforms.detailWindow.w*smoothstep(0.,.08,border)*
    (1.-smoothstep(300.,410.,length(uniforms.eye.xz-point.xz)))*
    (1.-smoothstep(44.,63.,signedM));
  let shoreM=mix(coarseM,max(0.,signedM),coverage);`:'let shoreM=coarseM;'}
  let n=lakeNormal(point,distanceM,shoreM);
  let ray=reflect(-view,n);
  let sky=mix(uniforms.haze.rgb,vec3f(.08,.22,.46),sqrt(max(0.,ray.y)));
  let visibility=${valley?'lakeSkyVisibility(point,ray)':'smoothstep(.04,.18,ray.y)'};
  let sunlight=${valley?'groundCloudTransmission(point,uniforms.eye)*ridgeTransmission(point).x*uniforms.lakeSun':'1.'};
  let fallback=mix(vec3f(.043,.067,.054),sky,visibility);
  let clip=uniforms.landscapeClip*vec4f(point,1.);
  ${detail?`
  // Project an angular perturbation through the mirror capture. It follows
  // camera roll and heading, unlike an offset in fixed screen axes.
  let flatRay=vec3f(-view.x,view.y,-view.z);
  let reflectedClip=clip+uniforms.landscapeClip*vec4f((ray-flatRay)*distanceM*.52,0.);
  let uv=reflectedClip.xy/max(.001,reflectedClip.w)*.5+.5;`:
  'let uv=clip.xy/max(.001,clip.w)*.5+.5+n.xz*vec2f(-.34,.62);'}
  let margin=min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y));
  let matchPlane=1.-smoothstep(.05,.16,abs(point.y-uniforms.landscapePlane.x));
  let weight=uniforms.landscapePlane.y*matchPlane*smoothstep(0.,.045,margin)*step(.1,clip.w);
  let reflected=textureSampleLevel(landscapeMap,landscapeMapSampler,uv,${detail?'clamp(uniforms.windSpeed*.080*uniforms.lakeControls.z+.30*log2(1.+distanceM*.003),0.,2.75)':'min(2.,uniforms.windSpeed*.065)'}).rgb;
  let rgb=lakeRadiance(point,n,view,shoreM,mix(fallback,reflected,weight),sunlight${detail?',coverage,bank.g':''});
  fragmentOutputs.color=vec4f(${valley?'sceneryAir(rgb,uniforms.eye,point,uniforms.groundEye.w,uniforms.sun,uniforms.haze)':
   'mix(pow(uniforms.haze.xyz,vec3f(2.2)),rgb,exp(-pow(distanceM*uniforms.haze.w,2.)))'},1.);
`;
export function waterFragment(valley,banks=false,optics=false,detail=false,spectral=false){
 return `
varying point: vec3f;
uniform sun: vec3f;
uniform eye: vec3f;
uniform haze: vec4f;
uniform waves: vec4f;
uniform light: vec4f;
${banks?lakeNoiseWGSL:''}
${optics?`
uniform windSpeed:f32;
uniform lakeControls:vec4f;
uniform shoreWindow:vec4f;
uniform hydroFrame:vec4f;
uniform landscapeClip:mat4x4f;
uniform landscapePlane:vec4f;
var shoreMapSampler:sampler;var shoreMap:texture_2d<f32>;
var landscapeMapSampler:sampler;var landscapeMap:texture_2d<f32>;
${detail?`uniform detailWindow:vec4f;
var detailMapSampler:sampler;var detailMap:texture_2d<f32>;
${spectral?`
uniform lakeCoarse:f32;
var chopSampler:sampler;var chop:texture_2d<f32>;
var swellSampler:sampler;var swell:texture_2d<f32>;
${fetchWGSL(false)}
${referenceSampling}
${spectralLakeWGSL}`:detailedLakeWGSL}`:lakeOpticsWGSL}`:banks?'uniform bankBox:vec4f;var bankMapSampler:sampler;var bankMap:texture_2d<f32>;':''}
${valley?`
uniform lakeSun:f32;
uniform shadowNear:mat4x4f;
uniform shadowFar:mat4x4f;
uniform groundEye:vec4f;
uniform shadowParams:vec4f;
uniform cloudSolar:vec4f;
${ridgeWGSL(dynamicSun)}
${lakeHorizonWGSL}
${aerialShader(true)}
${groundTransmissionWGSL}`:''}
@fragment fn main(input: FragmentInputs) -> FragmentOutputs {
  let delta=uniforms.eye-fragmentInputs.point;
  let distanceM=length(delta);
  let view=normalize(delta);
  ${optics?inlandOptics(valley,detail):`let waterMetres=fragmentInputs.point.xz/uniforms.waves.w;
  ${banks?`let windPatch=lakeNoise(waterMetres*.034);
  let p=waterMetres+windPatch*9.+lakeNoise(waterMetres*.105+windPatch)*2.6;`:'let p=waterMetres;'}
  let wind=vec2f(sin(uniforms.waves.y),cos(uniforms.waves.y));
  let t=uniforms.waves.x;
  let swell=dot(p,wind)*0.075-t*.65;
  let crossWave=dot(p,vec2f(-wind.y,wind.x))*.18+t*1.1;
  let detail=1.-smoothstep(200.,3600.,distanceM);
  let tilt=vec2f(sin(swell)+detail*cos(crossWave*3.1),cos(crossWave)+detail*sin(swell*4.3));
  ${banks?`
  // Cross-wind capillary waves break up the long repeating swells.
  let span=max(length(dpdx(waterMetres)),length(dpdy(waterMetres)));
  let small=1.-smoothstep(.3,1.9,span);
  let wavelet=sin(dot(p,vec2f(1.87,.87))-t*1.71+sin(swell*1.3));
  let capillary=vec2f(wavelet+sin(crossWave*9.-t),cos(dot(p,vec2f(-.42,2.89))+t*2.7+wavelet));
  let curl=sin(dot(p,vec2f(.057,.123))+t*.25)+cos(dot(p,vec2f(.16,-.091))-t*.32);
  let chop=vec2f(sin(crossWave*2.9+swell+curl),cos(swell*3.84-crossWave+curl*1.32));
  let fetchUV=vec2f(dot(waterMetres,wind),dot(waterMetres,vec2f(-wind.y,wind.x)));
  let drift=fetchUV-vec2f(t*.57,0.);
  let riffles=lakeNoise(drift*vec2f(.88,.34)+curl*1.3);
  let breeze=lakeNoise(drift*vec2f(.215,.091)+windPatch*2.1);
  let normalSlope=.22*tilt+.42*chop+small*.47*capillary+
    (2.65*breeze+3.35*riffles*(1.-smoothstep(1.,4.,span)))*(1.+windPatch.y*.83);`:'let normalSlope=tilt;'}
  let n=normalize(vec3f(0.,1.,0.)+vec3f(normalSlope.x,0.,normalSlope.y)*uniforms.waves.z);
  let reflected=reflect(-view,n);
  ${valley?valleyWater(banks):`
  ${banks?`// Approximate the dark forested horizon on standard quality.
  let horizon=.113+.034*sin(4.*reflected.z)+.025*cos(11.*reflected.x);
  let sky=mix(vec3f(.039,.076,.066),mix(vec3f(.31,.44,.55),vec3f(.115,.29,.51),
    sqrt(max(0.,reflected.y))),smoothstep(horizon-.08,horizon+.13,reflected.y));`:
    'let sky=mix(uniforms.haze.xyz,vec3f(.18,.43,.69),sqrt(max(0.,reflected.y)));'}
  let fresnel=.07+.87*pow(1.-clamp(dot(n,view),0.,1.),4.);
  let glint=pow(max(0.,dot(reflected,uniforms.sun)),420.)*uniforms.light.w;
  ${banks?shoalWGSL:''}
  let body=${banks?'mix(vec3f(.022,.082,.096),bottom*1.65,shallows)':'vec3f(.085,.21,.235)'}*uniforms.light.y;
  let radiance=mix(body,sky,clamp(fresnel*uniforms.light.z,0.,1.))+vec3f(1.,.9,.73)*glint;
  let fog=distanceM*uniforms.haze.w;
  fragmentOutputs.color=vec4f(mix(pow(uniforms.haze.xyz,vec3f(2.2)),radiance*uniforms.light.x,exp(-fog*fog)),1.);`}`}
}`;
}

// Keep original lake elevations, even for lakes near sea level. Only
// admit sea into the shared mirror where mapped and visible.
export function reflectionLevel(data,sea,x,z){
  return data.levelAt?.(x,z)??(sea.visible&&(offshore(data.coast,x,z)||data.seaAt?.(x,z))?sea.position.y:null);
}

export function createWater(root, renderer, site, sourceCamera=null) {
  if(sourceCamera&&marineSite(site))return createMoldefjord(root,renderer,site,sourceCamera,skyForScene(renderer.scene));
  const inland=Number.isFinite(site.waterElevationM);
  const polygons=site.waterPolygons||(site.waterPolygon?[site.waterPolygon]:null);
  const banks=site.icao==='ENLB'&&!!polygons?.length&&new URLSearchParams(globalThis.location?.search).get('scenery12')!=='0';
  const lake=lakeInterior(polygons,banks);
  const points=ring=>ring.map(([x,z])=>new THREE.Vector2(x,-z));
  const geometry=polygons?new THREE.ShapeGeometry(polygons.map(polygon=>{
    const shape=new THREE.Shape(points(polygon.outer));
    shape.holes=polygon.holes.map(ring=>new THREE.Path(points(ring)));
    return shape;
  })):new THREE.PlaneGeometry(...(site.waterSizeM||[300000,300000]));
  const mesh=new THREE.Mesh(geometry,new THREE.MeshPhysicalMaterial({color:0x17292e,roughness:.23}));
  const offset=site.waterOffsetM||[0,0];
  mesh.rotation.set(-Math.PI/2,0,THREE.MathUtils.degToRad(site.waterHeadingDeg||0));
  mesh.position.set(polygons?0:offset[0],(site.waterElevationM??0)-site.elevationM+.04,polygons?0:offset[1]);
  mesh.visible=inland||site.elevationM<50;
  const frame=site.waterFrame;
  if(frame){
    mesh.position.x=frame.x;mesh.position.z=frame.z;mesh.scale.x=frame.sx;
    const b=lake.bounds;
    b.x=frame.x+b.x*frame.sx;b.y+=frame.z;b.z/=frame.sx;
  }
  root.add(mesh);
  const {scene}=renderer;
  const field=skyForScene(scene);
  const valley=!!(inland&&field?.ridge);
  const optics=banks&&!!field&&new URLSearchParams(globalThis.location?.search).get('scenery15')!=='0';
  const detail=optics&&scenery17();
  const spectral=detail&&!!sourceCamera&&new URLSearchParams(globalThis.location?.search).get('scenery18')!=='0';
  const fragmentSource=waterFragment(valley,banks,optics,detail,spectral);
  const surface=new ShaderMaterial('Wind-driven water',scene,{vertexSource,fragmentSource},{
    shaderLanguage:ShaderLanguage.WGSL,attributes:['position'],
    uniforms:['world','viewProjection','sun','eye','haze','waves','light'],
  });
  bindHorizon(surface);
  let mirror,shore,revision=0;
  const windowBox=new Vector4(),controls=new Vector4();
  if(optics){
    surface.setVector4('hydroFrame',new Vector4(frame?.x??0,frame?.z??0,1/(frame?.sx??1),site.elevationM));
    mirror=createLakeMirror(renderer,surface,field,sourceCamera,detail);
    if(detail){
      // Terrain is at WebGPU's 16 texture limit. Append the moving field
      // below the immutable lake and Rauma mask in a single RG8 atlas.
      const {width,height}=lake.texture.image;
      const texture=new RawTexture(null,width,height+1024,Constants.TEXTUREFORMAT_RG,scene,
        false,false,Constants.TEXTURE_BILINEAR_SAMPLINGMODE);
      texture.wrapU=texture.wrapV=Constants.TEXTURE_CLAMP_ADDRESSMODE;
      lake.detail={texture,window:new Vector4(),version:-1};
      surface.setTexture('detailMap',texture).setVector4('detailWindow',lake.detail.window);
    }
    shore=new RawTexture(new Uint8Array(1024*1024),1024,1024,Constants.TEXTUREFORMAT_RED,scene,
      false,false,Constants.TEXTURE_BILINEAR_SAMPLINGMODE);
    shore.wrapU=shore.wrapV=Constants.TEXTURE_CLAMP_ADDRESSMODE;
    surface.setTexture('shoreMap',shore).setVector4('shoreWindow',windowBox);
  }else if(banks){
    const b=lake.bounds;
    surface.setTexture('bankMap',renderer.materials.texture(lake.texture));
    surface.setVector4('bankBox',new Vector4(b.x,b.y,b.z,b.w));
  }
  renderer.overrides.set(mesh.material,surface);
  const eye=Vector3.Zero(),worldEye=new THREE.Vector3();
  const direction=Vector3.Up(),haze=new Vector4(),waves=new Vector4(),light=new Vector4();
  const linear=scene.fogColor.clone();
  // The shadow pass rotates its atlas after the environment tick. Bind
  // here so the lake and both banks sample the same frame's cascades.
  const observer=valley&&scene.onBeforeRenderObservable.add(()=>{
    field.ridge.bind(surface);
    if(field.atlas)surface.setTexture('cloudAtlas',field.atlas)
      .setMatrix('shadowNear',field.matrices[0]).setMatrix('shadowFar',field.matrices[1])
      .setVector4('cloudSolar',field.solar).setVector4('shadowParams',field.params).setVector4('groundEye',field.groundEye);
  });
  const sea=spectral?createMoldefjord(root,renderer,site,sourceCamera,field,{mirror,surface}):null;
  const layers=mesh.material.userData;
  const levelAt=(x,z)=>reflectionLevel(layers,sea.mesh,x,z);
  return {mesh,lake,setMode(value){sea?.setMode(value);},update(position,time,weather,sun,daylight,tuning){
    if(frame){
      const inside=Math.max(Math.abs((position.x-frame.x)/frame.sx),Math.abs(position.z-frame.z))<270000;
      mesh.visible=inside;
      if(!inside){if(sea)sea.mesh.visible=false;return;}
    }
    if(sea){
      sea.mesh.visible=mesh.visible&&!!layers.coast?.loaded.value;
      sea.mesh.material.userData.coast=layers.coast;
      sea.update(position,time,weather,sun,daylight,tuning);
      surface.setFloat('lakeCoarse',tuning.coarse??1);
    }
    if(!mesh.visible)return;
    if(!inland){mesh.position.x=position.x;mesh.position.z=position.z;}
    if(optics){
      const data=mesh.material.userData.regionalShore;
      if(detail&&lake.detail.version!==lake.texture.version){
        const mask=lake.texture.image;
        renderer.engine.updateTextureData(lake.detail.texture.getInternalTexture(),mask.data,0,0,mask.width,mask.height);
        lake.detail.version=lake.texture.version;
      }
      mirror.levelAt=sea?levelAt:mesh.material.userData.levelAt;
      mirror.riverAt=mesh.material.userData.riverAt;
      if(data&&revision!==data.revision){
        revision=data.revision;
        shore.update(data.data);
        if(detail){
          lake.detail.bytes=data.detail;
          if(data.detail)renderer.engine.updateTextureData(lake.detail.texture.getInternalTexture(),data.detail,0,lake.texture.image.height,1024,1024);
          surface.setVector4('detailWindow',lake.detail.window.set(data.x+1536,data.z+1536,1/1024,data.detail?1:0));
        }
        surface.setVector4('shoreWindow',windowBox.set(data.x,data.z,1/data.size,1));
      }
      surface.setFloat('windSpeed',Math.max(0,weather.windKts)*.514444);
      surface.setVector4('lakeControls',controls.set(tuning.fine??1,tuning.absorption??1,tuning.roughness??1,tuning.shoreWidth??45));
    }
    const fog=scene.fogColor;
    surface.setVector3('sun',direction.set(sun.x,sun.y,sun.z));
    // The aircraft pass can rebase renderer.camera to the cockpit.
    // Reflection and fog need the same world frame as the lake mesh.
    if(banks&&sourceCamera){
      sourceCamera.getWorldPosition(worldEye);
      surface.setVector3('eye',eye.set(worldEye.x,worldEye.y,worldEye.z));
    }else surface.setVector3('eye',renderer.camera.position);
    if(valley){
      fog.toLinearSpaceToRef(linear,true);
      surface.setFloat('lakeSun',field.daylight?.direct??1);
      surface.setVector4('haze',haze.set(linear.r,linear.g,linear.b,aerosolPerKm(scene.fogDensity)));
    }else surface.setVector4('haze',haze.set(fog.r,fog.g,fog.b,scene.fogDensity));
    surface.setVector4('waves',waves.set(time*tuning.waveSpeed,-weather.windFrom*Math.PI/180,
      (.002+Math.min(1,weather.windKts/24)*.019)*tuning.coarse,tuning.waveSize));
    surface.setVector4('light',light.set(.19+.81*daylight,tuning.body,tuning.reflection,tuning.sunStrength));
  },dispose(){
    if(observer)scene.onBeforeRenderObservable.remove(observer);
    sea?.dispose();mirror?.dispose();shore?.dispose();lake?.detail?.texture.dispose();
    renderer.overrides.delete(mesh.material);lake?.texture.dispose();mesh.removeFromParent();geometry.dispose();mesh.material.dispose();surface.dispose();
  }};
}

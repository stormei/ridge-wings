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
uniform viewProjection: mat4x4f;
varying point: vec3f;
@vertex fn main(input: VertexInputs) -> FragmentInputs {
  let p=uniforms.world*vec4f(vertexInputs.position,1.);
  vertexOutputs.point=p.xyz;
  vertexOutputs.position=uniforms.viewProjection*p;
}`;
const valleyWater=`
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
  let body=vec3f(.014,.053,.062)*uniforms.light.y*(.66+.34*sunlight);
  let surface=mix(body,surroundings,clamp(fresnel*uniforms.light.z,0.,1.));
  let combined=(surface+vec3f(1.,.89,.70)*glint)*uniforms.light.x;
  fragmentOutputs.color=vec4f(sceneryAir(combined,uniforms.eye,point,uniforms.groundEye.w,uniforms.sun,uniforms.haze),1.);
`;
export function waterFragment(valley){
 return `
varying point: vec3f;
uniform sun: vec3f;
uniform eye: vec3f;
uniform haze: vec4f;
uniform waves: vec4f;
uniform light: vec4f;
${valley?`
uniform lakeSun:f32;
uniform shadowNear:mat4x4f;
uniform shadowFar:mat4x4f;
uniform groundEye:vec4f;
uniform shadowParams:vec4f;
uniform cloudSolar:vec4f;
${ridgeWGSL}
${lakeHorizonWGSL}
${aerialShader(true)}
${groundTransmissionWGSL}`:''}
@fragment fn main(input: FragmentInputs) -> FragmentOutputs {
  let delta=uniforms.eye-fragmentInputs.point;
  let distanceM=length(delta);
  let view=normalize(delta);
  let p=fragmentInputs.point.xz/uniforms.waves.w;
  let wind=vec2f(sin(uniforms.waves.y),cos(uniforms.waves.y));
  let t=uniforms.waves.x;
  let swell=dot(p,wind)*0.075-t*.65;
  let crossWave=dot(p,vec2f(-wind.y,wind.x))*.18+t*1.1;
  let detail=1.-smoothstep(200.,3600.,distanceM);
  let tilt=vec2f(sin(swell)+detail*cos(crossWave*3.1),cos(crossWave)+detail*sin(swell*4.3));
  let n=normalize(vec3f(0.,1.,0.)+vec3f(tilt.x,0.,tilt.y)*uniforms.waves.z);
  let reflected=reflect(-view,n);
  ${valley?valleyWater:`
  let sky=mix(uniforms.haze.xyz,vec3f(.18,.43,.69),sqrt(max(0.,reflected.y)));
  let fresnel=.07+.87*pow(1.-clamp(dot(n,view),0.,1.),4.);
  let glint=pow(max(0.,dot(reflected,uniforms.sun)),420.)*uniforms.light.w;
  let body=vec3f(.085,.21,.235)*uniforms.light.y;
  let radiance=mix(body,sky,clamp(fresnel*uniforms.light.z,0.,1.))+vec3f(1.,.9,.73)*glint;
  let fog=distanceM*uniforms.haze.w;
  fragmentOutputs.color=vec4f(mix(pow(uniforms.haze.xyz,vec3f(2.2)),radiance*uniforms.light.x,exp(-fog*fog)),1.);`}
}`;
}

export function createWater(root, renderer, site) {
  const inland=Number.isFinite(site.waterElevationM);
  const polygons=site.waterPolygons||(site.waterPolygon?[site.waterPolygon]:null);
  const lake=lakeInterior(polygons);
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
  root.add(mesh);
  const {scene}=renderer;
  const field=skyForScene(scene);
  const valley=!!(inland&&field?.ridge);
  const fragmentSource=waterFragment(valley);
  const surface=new ShaderMaterial('Wind-driven water',scene,{vertexSource,fragmentSource},{
    shaderLanguage:ShaderLanguage.WGSL,attributes:['position'],
    uniforms:['world','viewProjection','sun','eye','haze','waves','light'],
  });
  renderer.overrides.set(mesh.material,surface);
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
  return {mesh,lake,update(position,time,weather,sun,daylight,tuning){
    if(!mesh.visible)return;
    if(!inland){mesh.position.x=position.x;mesh.position.z=position.z;}
    const fog=scene.fogColor;
    surface.setVector3('sun',direction.set(sun.x,sun.y,sun.z));
    surface.setVector3('eye',renderer.camera.position);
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
    lake?.texture.dispose();mesh.removeFromParent();geometry.dispose();mesh.material.dispose();surface.dispose();
  }};
}

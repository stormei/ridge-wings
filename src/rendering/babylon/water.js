import {lakeInterior} from './shoreline.js';
import * as THREE from 'three';
import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial.js';
import {ShaderLanguage} from '@babylonjs/core/Materials/shaderLanguage.js';
import {Vector3,Vector4} from '@babylonjs/core/Maths/math.vector.js';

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
const fragmentSource=`
varying point: vec3f;
uniform sun: vec3f;
uniform eye: vec3f;
uniform haze: vec4f;
uniform waves: vec4f;
uniform light: vec4f;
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
  let sky=mix(uniforms.haze.xyz,vec3f(.18,.43,.69),sqrt(max(0.,reflected.y)));
  let fresnel=.07+.87*pow(1.-clamp(dot(n,view),0.,1.),4.);
  let glint=pow(max(0.,dot(reflected,uniforms.sun)),420.)*uniforms.light.w;
  let body=vec3f(.085,.21,.235)*uniforms.light.y;
  let radiance=mix(body,sky,clamp(fresnel*uniforms.light.z,0.,1.))+vec3f(1.,.9,.73)*glint;
  let fog=distanceM*uniforms.haze.w;
  fragmentOutputs.color=vec4f(mix(pow(uniforms.haze.xyz,vec3f(2.2)),radiance*uniforms.light.x,exp(-fog*fog)),1.);
}`;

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
  const surface=new ShaderMaterial('Wind-driven water',scene,{vertexSource,fragmentSource},{
    shaderLanguage:ShaderLanguage.WGSL,attributes:['position'],
    uniforms:['world','viewProjection','sun','eye','haze','waves','light'],
  });
  renderer.overrides.set(mesh.material,surface);
  const direction=Vector3.Up(),haze=new Vector4(),waves=new Vector4(),light=new Vector4();
  return {mesh,lake,update(position,time,weather,sun,daylight,tuning){
    if(!mesh.visible)return;
    if(!inland){mesh.position.x=position.x;mesh.position.z=position.z;}
    const fog=scene.fogColor;
    surface.setVector3('sun',direction.set(sun.x,sun.y,sun.z));
    surface.setVector3('eye',renderer.camera.position);
    surface.setVector4('haze',haze.set(fog.r,fog.g,fog.b,scene.fogDensity));
    surface.setVector4('waves',waves.set(time*tuning.waveSpeed,-weather.windFrom*Math.PI/180,
      (.002+Math.min(1,weather.windKts/24)*.019)*tuning.coarse,tuning.waveSize));
    surface.setVector4('light',light.set(.19+.81*daylight,tuning.body,tuning.reflection,tuning.sunStrength));
  },dispose(){lake?.texture.dispose();mesh.removeFromParent();geometry.dispose();mesh.material.dispose();surface.dispose();}};
}

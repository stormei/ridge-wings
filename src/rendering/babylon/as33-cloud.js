import {SmoothStep} from '@babylonjs/core/Maths/math.scalar.functions.js';
import {Vector3,Vector4} from '@babylonjs/core/Maths/math.vector.js';
import {highCloudTransmission} from '../../aircraft/aircraft-weather.js';
import {cascadeFilterWGSL} from './cloud-shadow.js';

// The cabin is much smaller than a cloud texel. Project its world origin
// once, before the reflection probes and aircraft-relative camera draws.
export class MeCloudShadow {
 uv=new Vector4();
 light=new Vector4();
 clip=new Vector3();
 project(position,matrix,offset){
  Vector3.TransformCoordinatesToRef(position,matrix,this.clip);
  const x=.5+.5*this.clip.x,y=.5+.5*this.clip.y;
  if(offset===0){this.uv.x=x;this.uv.y=y;}
  else{this.uv.z=x;this.uv.w=y;}
  return SmoothStep(0,1,(.5-Math.max(Math.abs(x-.5),Math.abs(y-.5)))/.06);
 }
 update(sky,position,weatherDirect){
  this.light.set(0,0,0,0);
  if(!sky?.atlas||!(weatherDirect>0))return;
  const {solar,params,matrices,parameters,elevation}=sky;
  if(solar.w<=0||solar.y<.02)return;
  // Same spherical cloud-top intersection as groundCloudTransmission.
  // These heights are relative to the airport, including above the deck.
  const {x,y,z}=position,radius=6360000+elevation;
  const b=x*solar.x+y*solar.y+z*solar.z+radius*solar.y;
  const c=x*x+z*z+(y-params.x)*(2*radius+y+params.x);
  if(c>=0)return;
  const span=-c/Math.max(1,b+Math.sqrt(b*b-c));
  const near=this.project(position,matrices[0],0);
  const far=near===1?0:(1-near)*this.project(position,matrices[1],2);
  const high=highCloudTransmission(parameters.coverage.z,parameters.baseM.z,y);
  this.light.set(span,solar.w*near,solar.w*far,high/weatherDirect);
 }
 bind(material){
  material.setVector4('meCloudUV',this.uv);
  material.setVector4('meCloudLight',this.light);
 }
}

// The sun already carries a smoothed coverage estimate. Replace that
// component in proportion to the available atlas weight, keeping cirrus.
export const meCloudWGSL=cascadeFilterWGSL+`
fn meCloudGain()->f32 {
 let uv=uniforms.meCloudUV;
 let light=uniforms.meCloudLight;
 var local=0.;
 if(light.y>0.){local+=light.y*cascadeTransmission(uv.xy,0.,light.x);}
 if(light.z>0.){local+=light.z*cascadeTransmission(uv.zw,1.,light.x);}
 return (1.-light.y-light.z)+light.w*local;
}`;

// The pilot cloud march already reads the current shadow atlas.
// Reflected clouds never write the shared texel.
export const meSunResolveWGSL=`
uniform meCloudUV:vec4f;
uniform meCloudLight:vec4f;
${meCloudWGSL}
// Keep storage after every sampled texture. Babylon indexes its sampler
// filter flags by texture order but skips storage in the sampled layout.
var aircraftSun:texture_storage_2d<r32float,write>;`;

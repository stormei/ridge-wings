import {MathUtils} from 'three';
import {Vector3,Vector4} from '@babylonjs/core/Maths/math.vector.js';
import {highCloudTransmission} from '../../aircraft/aircraft-weather.js';
import {cascadeTransmissionWGSL} from './cloud-shadow.js';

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
  return MathUtils.smoothstep(.5-Math.max(Math.abs(x-.5),Math.abs(y-.5)),0,.06);
 }
 update(sky,position,weatherDirect){
  this.light.set(0,0,0,0);
  this.atlas=sky?.atlas;
  if(!this.atlas||!(weatherDirect>0))return;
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
 bind(buffer,fallback){
  const {uv,light,atlas}=this;
  buffer.setTexture('cloudAtlas',atlas??fallback);
  buffer.updateFloat4('meCloudUV',uv.x,uv.y,uv.z,uv.w);
  buffer.updateFloat4('meCloudLight',light.x,light.y,light.z,light.w);
 }
}

// The sun already carries a smoothed coverage estimate. Replace that
// component in proportion to the available atlas weight, keeping cirrus.
export const meCloudWGSL=cascadeTransmissionWGSL+`
fn meCloudGain()->f32 {
 let uv=uniforms.meCloudUV;
 let light=uniforms.meCloudLight;
 var local=0.;
 if(light.y>0.){local+=light.y*cascadeTransmission(uv.xy,0.,light.x);}
 if(light.z>0.){local+=light.z*cascadeTransmission(uv.zw,1.,light.x);}
 return (1.-light.y-light.z)+light.w*local;
}`;

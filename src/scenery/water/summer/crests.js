// Same adaptive 129² crest mesh and gravity-wave phases as the WebGPU trial.
import {CREST_BANDS,gravityWave} from './scale.js';
import {applyCrestReflections} from './crest-reflections.js';
import {Vector2,Vector3,Vector4} from '@babylonjs/core/Maths/math.vector.js';

// One adaptive 129² mesh covers the existing water rectangle. The central
// 96 m has 1 m spacing; the outer sixteen cells per side expand to the bounds.
// All displacement fades out before the coarse cells. No new FFT or capture.
export function createWaterCrests(bounds,seaLevel){
 const uniforms={
  crestFollow:{value:1},crestSeaLevel:{value:seaLevel},crestCaptureForward:{value:new Vector3()},
  crestEnabled:{value:1},crestTime:{value:0},crestEnergy:{value:1},
  crestCentre:{value:new Vector2()},
  crestBounds:{value:new Vector4(bounds.minX,bounds.minZ,bounds.maxX,bounds.maxZ)},
 };
 const header=`uniform float crestEnabled,crestTime,crestEnergy;
 uniform vec2 crestCentre;uniform vec4 crestBounds;
 varying vec2 crestSlope;
 float crestAxis(float unit,float centre,float lo,float hi){
  float n=abs(unit)*64.;float extent=unit<0.?centre-lo:hi-centre;
  float reach=n<=48.?n:48.*pow(max(1.,extent/48.),(n-48.)/16.);
  return centre+sign(unit)*reach;
 }
 vec3 crestSample(vec2 world){
  vec2 delta=world-crestCentre;float radius=length(delta);
  float t=clamp((radius-24.)/24.,0.,1.);
  float fade=1.-t*t*(3.-2.*t);
  float derivative=-6.*t*(1.-t)/24.;
  float height=0.;vec2 slope=vec2(0.);
  for(int i=0;i<3;i++){
   float angle=i==0?${CREST_BANDS[0].angle}:i==1?${CREST_BANDS[1].angle}:${CREST_BANDS[2].angle};
   vec2 axis=vec2(cos(angle),sin(angle));
   float wavelength=i==0?${CREST_BANDS[0].wavelengthM.toFixed(1)}:i==1?${CREST_BANDS[1].wavelengthM.toFixed(1)}:${CREST_BANDS[2].wavelengthM.toFixed(1)};
   float amplitude=i==0?${CREST_BANDS[0].amplitudeM}:i==1?${CREST_BANDS[1].amplitudeM}:${CREST_BANDS[2].amplitudeM};
   float k=6.283185307/wavelength;
   float omega=i==0?${gravityWave(CREST_BANDS[0].wavelengthM).omega}:i==1?${gravityWave(CREST_BANDS[1].wavelengthM).omega}:${gravityWave(CREST_BANDS[2].wavelengthM).omega};
   float phase=dot(world,axis)*k-omega*crestTime+float(i)*2.39;
   height+=amplitude*sin(phase);slope+=axis*(amplitude*k*cos(phase));
  }
  slope=slope*fade+height*derivative*delta/max(radius,.001);
  return vec3(slope,height*fade)*crestEnergy;
 }
 `;
 return {uniforms,apply(shader){
  Object.assign(shader.uniforms,uniforms);
  shader.vertexShader=header+shader.vertexShader;
  shader.fragmentShader='varying vec2 crestSlope;\n'+shader.fragmentShader;
  const anchor='#include <begin_vertex>';
  if(!shader.vertexShader.includes(anchor)||!shader.fragmentShader.includes('normal=normalize(mat3(viewMatrix)*normalize(vec3(-waterSlope.x,1.,-waterSlope.y)));'))throw Error('Water crest shader anchors missing');
  shader.vertexShader=shader.vertexShader.replace(anchor,anchor+`
   crestSlope=vec2(0.);
   if(crestEnabled>.5){
    vec2 world=vec2(crestAxis(position.x,crestCentre.x,crestBounds.x,crestBounds.z),crestAxis(-position.y,crestCentre.y,crestBounds.y,crestBounds.w));
    vec2 maskUv=(world-crestBounds.xy)/(crestBounds.zw-crestBounds.xy);
    float shore=smoothstep(.8,1.,textureLod(crestMask,maskUv,0.).r);
    vec3 crest=crestSample(world)*shore;
    transformed=vec3(world.x-(crestBounds.x+crestBounds.z)*.5,-world.y+(crestBounds.y+crestBounds.w)*.5,crest.z);
    crestSlope=crest.xy;
   }
  `);
  shader.vertexShader='uniform sampler2D crestMask;\n'+shader.vertexShader;
  // The source capture and coastline coordinates must follow the mapped mesh.
  shader.vertexShader=shader.vertexShader.replace('fjordMatrix*vec4(position,1.)','fjordMatrix*vec4(transformed,1.)').replace('fjordUv=uv;','fjordUv=((modelMatrix*vec4(transformed,1.)).xz-crestBounds.xy)/(crestBounds.zw-crestBounds.xy);').replace('fjordWorld=(modelMatrix*vec4(position,1.)).xyz','fjordWorld=(modelMatrix*vec4(transformed,1.)).xyz');
  shader.fragmentShader=shader.fragmentShader.replace('normal=normalize(mat3(viewMatrix)*normalize(vec3(-waterSlope.x,1.,-waterSlope.y)));','waterSlope+=crestSlope;\n normal=normalize(mat3(viewMatrix)*normalize(vec3(-waterSlope.x,1.,-waterSlope.y)));');
  applyCrestReflections(shader,uniforms);
 },update(time,knots){uniforms.crestTime.value=time;uniforms.crestEnergy.value=Math.min(1.4,Math.sqrt(Math.max(0,knots)/7));},setCamera(camera){
  uniforms.crestCentre.value.set(Math.max(bounds.minX+96,Math.min(bounds.maxX-96,camera.position.x)),Math.max(bounds.minZ+96,Math.min(bounds.maxZ-96,camera.position.z)));
 }};
}

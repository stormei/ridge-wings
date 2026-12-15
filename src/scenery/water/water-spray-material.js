import * as T from 'three';

// A droplet/mist impostor: view-space velocity controls the streak, while
// spherical normals and the real sun direction provide restrained highlights.
// No screen refraction or additive glow: the landscape remains readable.
export function createWaterSprayMaterial(){return new T.ShaderMaterial({
 transparent:true,depthWrite:false,uniforms:{uScale:{value:600},uSunDirection:{value:new T.Vector3(.4,.8,.2).normalize()},uSunStrength:{value:1}},
 vertexShader:`
 attribute float aSize;attribute float aOpacity;attribute float aMist;
 attribute vec3 aVelocity;
 uniform float uScale;uniform vec3 uSunDirection;
 varying float vAlpha;varying float vMist;varying float vAspect;
 varying vec2 vAxis;varying vec3 vSun;
 void main(){
  vec4 p=modelViewMatrix*vec4(position,1.);
  vec3 velocity=mat3(viewMatrix)*aVelocity;
  // Project the velocity at the particle's location, not just world XY.
  vec2 screenVelocity=velocity.xy-p.xy*velocity.z/min(-.1,p.z);
  float speed=length(screenVelocity);
  vAxis=speed>.001?screenVelocity/speed:vec2(0.,1.);
  float streak=min(aSize*3.,speed*.003)*(1.-aMist);
  float extent=aSize+streak;
  float pixels=extent*uScale/max(1.,-p.z);
  gl_PointSize=clamp(pixels,1.,48.);
  vAspect=max(.2,aSize/max(.001,extent));
  vAlpha=aOpacity*min(1.,pixels*pixels);
  vMist=aMist;vSun=normalize(mat3(viewMatrix)*uSunDirection);
  gl_Position=projectionMatrix*p;
 }`,
 fragmentShader:`
 uniform float uSunStrength;
 varying float vAlpha;varying float vMist;varying float vAspect;
 varying vec2 vAxis;varying vec3 vSun;
 void main(){
  vec2 q=(gl_PointCoord-.5)*2.;q.y=-q.y;
  vec2 p=vec2(dot(q,vec2(vAxis.y,-vAxis.x))/vAspect,dot(q,vAxis));
  float r2=dot(p,p);if(r2>=1.)discard;
  float z=sqrt(max(0.,1.-r2));
  vec3 n=normalize(vec3(p.x*vAxis.y+p.y*vAxis.x,-p.x*vAxis.x+p.y*vAxis.y,z));
  float edge=pow(1.-z,3.);
  float spec=pow(max(0.,dot(n,normalize(vSun+vec3(0.,0.,1.)))),56.)*uSunStrength;
  float diffuse=.45+.3*max(0.,dot(n,vSun))*uSunStrength;
  vec3 drop=mix(vec3(.25,.38,.44),vec3(.8,.91,.96),diffuse)+spec*.65;
  vec3 mist=vec3(.72,.81,.87)*(.7+.3*uSunStrength);
  float coverage=mix((.30+.5*edge+spec*.4)*(1.-smoothstep(.72,1.,r2)),exp(-r2*4.)*(1.-smoothstep(.65,1.,r2)),vMist);
  gl_FragColor=vec4(mix(drop,mist,vMist),vAlpha*coverage);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }`
});}

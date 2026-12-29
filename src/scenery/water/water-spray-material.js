import {CreatePlane} from '@babylonjs/core/Meshes/Builders/planeBuilder.js';
import '@babylonjs/core/Meshes/thinInstanceMesh.js';
import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial.js';
import {ShaderLanguage} from '@babylonjs/core/Materials/shaderLanguage.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';

// A WebGPU point primitive is one pixel. Expand an instanced quad in clip
// space, retaining the same projected velocity, area and 48 pixel limit.
const vertexSource=`
attribute position:vec3f;
attribute world0:vec4f;
attribute world1:vec4f;
attribute world2:vec4f;
uniform view:mat4x4f;
uniform projection:mat4x4f;
uniform viewport:vec2f;
uniform sun:vec3f;
varying shape:vec4f;
varying axis:vec2f;
varying light:vec3f;
varying aspect:f32;
@vertex fn main(input:VertexInputs)->FragmentInputs{
 let p=uniforms.view*vec4f(input.world0.xyz,1.);
 let velocity=(uniforms.view*vec4f(input.world1.xyz,0.)).xyz;
 let screenVelocity=velocity.xy-p.xy*velocity.z/min(-.1,p.z);
 let speed=length(screenVelocity);
 let size=input.world0.w;
 let mist=input.world1.w;
 let extent=size+min(size*3.,speed*.003)*(1.-mist);
 let pixels=extent*uniforms.viewport.y*.5*abs(uniforms.projection[1].y)/max(1.,-p.z);
 vertexOutputs.axis=select(vec2f(0.,1.),screenVelocity/max(speed,.001),speed>.001);
 vertexOutputs.aspect=max(.2,size/max(.001,extent));
 vertexOutputs.shape=vec4f(input.position.xy,input.world2.x*min(1.,pixels*pixels),mist);
 vertexOutputs.light=normalize((uniforms.view*vec4f(uniforms.sun,0.)).xyz);
 let clip=uniforms.projection*p;
 vertexOutputs.position=clip+vec4f(input.position.xy*clamp(pixels,1.,48.)*clip.w/uniforms.viewport,0.,0.);
}`;
const fragmentSource=`
uniform strength:f32;
varying shape:vec4f;
varying axis:vec2f;
varying light:vec3f;
varying aspect:f32;
@fragment fn main(input:FragmentInputs)->FragmentOutputs{
 let q=input.shape.xy;
 let a=input.axis;
 let p=vec2f(dot(q,vec2f(a.y,-a.x))/input.aspect,dot(q,a));
 let r2=dot(p,p);
 if(r2>=1.){discard;}
 let z=sqrt(max(0.,1.-r2));
 let n=normalize(vec3f(p.x*a.y+p.y*a.x,-p.x*a.x+p.y*a.y,z));
 let edge=pow(1.-z,3.);
 let spec=pow(max(0.,dot(n,normalize(input.light+vec3f(0.,0.,1.)))),56.)*uniforms.strength;
 let diffuse=.45+.3*max(0.,dot(n,input.light))*uniforms.strength;
 let drop=mix(vec3f(.25,.38,.44),vec3f(.8,.91,.96),diffuse)+spec*.65;
 let mist=vec3f(.72,.81,.87)*(.7+.3*uniforms.strength);
 let coverage=mix((.30+.5*edge+spec*.4)*(1.-smoothstep(.72,1.,r2)),exp(-r2*4.)*(1.-smoothstep(.65,1.,r2)),input.shape.w);
 fragmentOutputs.color=vec4f(mix(drop,mist,input.shape.w),input.shape.z*coverage);
}`;

export function createWaterSpray(scene,capacity){
 const mesh=CreatePlane('LS8_WATER_SPRAY',{size:2},scene);
 const material=mesh.material=new ShaderMaterial('Ballast droplets',scene,{vertexSource,fragmentSource},{
  shaderLanguage:ShaderLanguage.WGSL,attributes:['position'],uniforms:['view','projection','viewport','sun','strength'],needAlphaBlending:true
 });
 material.backFaceCulling=false;
 material.disableDepthWrite=true;
 mesh.isPickable=false;
 mesh.alwaysSelectAsActiveMesh=true;
 mesh.doNotSyncBoundingInfo=true;
 const data=new Float32Array(capacity*16);
 mesh.thinInstanceSetBuffer('matrix',data,16,false);
 mesh.setEnabled(false);
 const sun=new Vector3(.4,.8,.2).normalize();
 const engine=scene.getEngine();
 material.onBindObservable.add(()=>{
  material.getEffect().setFloat2('viewport',engine.getRenderWidth(),engine.getRenderHeight());
 });
 let count=0;
 return {
  append(position,velocity,relative,size,mist,opacity){
   const i=count++*16;
   data[i]=position.x;data[i+1]=position.y;data[i+2]=position.z;data[i+3]=size;
   data[i+4]=velocity.x-relative.x;data[i+5]=velocity.y-relative.y;data[i+6]=velocity.z-relative.z;
   data[i+7]=mist;data[i+8]=opacity;
  },
  submit(direction=sun,strength=1){
   mesh.setEnabled(count>0);
   mesh.thinInstanceCount=count;
   if(count){
    material.setVector3('sun',direction);
    material.setFloat('strength',strength);
    mesh.thinInstancePartialBufferUpdate('matrix',count,0);
   }
   count=0;
  },
  dispose(){mesh.dispose();material.dispose();}
 };
}

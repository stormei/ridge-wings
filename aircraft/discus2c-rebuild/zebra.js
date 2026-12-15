import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial.js';
import {ShaderLanguage} from '@babylonjs/core/Materials/shaderLanguage.js';
import {MeshBasicMaterial} from 'three';

// Reflect a regular field of stripes to reveal curvature discontinuities.
// Each comparison pane owns a separate WebGPU device and shader.
export function zebraMaterial(...renderers) {
 const vertexSource=`
attribute position: vec3f;
attribute normal: vec3f;
uniform world: mat4x4f;
uniform viewProjection: mat4x4f;
varying wp: vec3f;
varying wn: vec3f;
@vertex
fn main(input: VertexInputs) -> FragmentInputs {
 let p=uniforms.world*vec4f(vertexInputs.position,1.0);
 vertexOutputs.wp=p.xyz;
 vertexOutputs.wn=(uniforms.world*vec4f(vertexInputs.normal,0.0)).xyz;
 vertexOutputs.position=uniforms.viewProjection*p;
}`;
 const fragmentSource=`
varying wp: vec3f;
varying wn: vec3f;
uniform cameraPosition: vec3f;
@fragment
fn main(input: FragmentInputs) -> FragmentOutputs {
 let direction=normalize(fragmentInputs.wp-uniforms.cameraPosition);
 let r=reflect(direction,normalize(fragmentInputs.wn));
 let f=sin(r.x*38.0);
 let aa=max(fwidth(f),.001);
 let rgb=mix(vec3f(.015,.024,.031),vec3f(.84,.90,.94),smoothstep(-aa,aa,f));
 fragmentOutputs.color=vec4f(rgb,1.0);
}`;
 const source=new MeshBasicMaterial();
 for(const renderer of renderers) {
  renderer.overrides.set(source,new ShaderMaterial('Zebra',renderer.scene,{vertexSource,fragmentSource},{
   shaderLanguage:ShaderLanguage.WGSL,attributes:['position','normal'],
   uniforms:['world','viewProjection','cameraPosition']
  }));
 }
 return source;
}

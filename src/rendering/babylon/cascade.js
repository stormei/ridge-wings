import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial.js';
import {ShaderLanguage} from '@babylonjs/core/Materials/shaderLanguage.js';
import {lakeNoiseWGSL} from './bjorli-banks.js';

const shared=`
 varying flow:vec2f;
 varying drop:f32;
`;
const vertexSource=shared+`
 attribute position:vec3f;
 attribute uv:vec2f;
 attribute riverSlope:f32;
 uniform world:mat4x4f;
 uniform viewProjection:mat4x4f;
 @vertex fn main(input:VertexInputs)->FragmentInputs{
  vertexOutputs.position=uniforms.viewProjection*uniforms.world*vec4f(vertexInputs.position,1.);
  vertexOutputs.flow=vertexInputs.uv;
  vertexOutputs.drop=vertexInputs.riverSlope;
 }`;
const fragmentSource=shared+lakeNoiseWGSL+`
 uniform seconds:f32;
 uniform daylight:f32;
 @fragment fn main(input:FragmentInputs)->FragmentOutputs{
  let uv=fragmentInputs.flow;
  let steep=smoothstep(.08,1.2,fragmentInputs.drop);
  let t=uniforms.seconds;
  let range=length(vec2f(dpdx(uv.y),dpdy(uv.y)));
  let wake=lakeNoise(vec2f(uv.x*5.,uv.y*.073));
  let trail=vec2f(uv.x+wake.x*.09,uv.y*.14-t*1.27);
  let strands=lakeNoise(trail*vec2f(13.,1.));
  let broken=lakeNoise(vec2f(uv.x*31.+strands.x,uv.y*.65-t*3.8));
  let bubbles=lakeNoise(vec2f(uv.x*87.,uv.y*3.-t*7.));
  let fine=1.-smoothstep(.1,1.6,range);
  let width=abs(uv.x*2.-1.);
  let foam=clamp(.53+.28*steep+.42*wake.y+.64*strands.x+
   .55*broken.x*(.3+.7*fine)+.48*bubbles.x*fine-.37*width,0.,1.);
  let alpha=1.-smoothstep(.52,1.,width+.35*wake.y+.25*broken.y);
  let water=mix(vec3f(.20,.40,.43),vec3f(.94,.98,1.),foam);
  fragmentOutputs.color=vec4f(water*uniforms.daylight,alpha*(.7+.28*foam));
 }`;

export function cascadeSurface(scene,state){
 const material=new ShaderMaterial('ENLB falling water',scene,{vertexSource,fragmentSource},{
  shaderLanguage:ShaderLanguage.WGSL,attributes:['position','uv','riverSlope'],
  uniforms:['world','viewProjection','seconds','daylight'],needAlphaBlending:true
 });
 material.backFaceCulling=false;
 return {material,update(){
  material.setFloat('seconds',state.seconds);
  material.setFloat('daylight',Math.min(1,Math.max(.13,.53+state.sun.y)));
 }};
}

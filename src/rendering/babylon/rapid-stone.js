import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial.js';
import {ShaderLanguage} from '@babylonjs/core/Materials/shaderLanguage.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {lakeNoiseWGSL} from './bjorli-banks.js';

const shared=`
 varying point:vec3f;
 varying n:vec3f;
 varying band:vec2f;
 uniform eye:vec3f;
`;
const vertexSource=shared+`
 attribute position:vec3f;
 attribute normal:vec3f;
 attribute uv:vec2f;
 uniform world:mat4x4f;
 uniform viewProjection:mat4x4f;
 @vertex fn main(input:VertexInputs)->FragmentInputs{
  var p=uniforms.world*vec4f(vertexInputs.position,1.);
  let range=distance(p.xyz,uniforms.eye);
  let sink=smoothstep(155.,265.,range)*2.4;
  p.y-=sink;
  vertexOutputs.band=vec2f(vertexInputs.uv.x-sink,vertexInputs.uv.y);
  vertexOutputs.point=p.xyz;
  vertexOutputs.n=vertexInputs.normal;
  vertexOutputs.position=uniforms.viewProjection*p;
 }`;
const fragmentSource=shared+lakeNoiseWGSL+`
 uniform daylightDir:vec3f;
 @fragment fn main(input:FragmentInputs)->FragmentOutputs{
  let p=fragmentInputs.point;
  let light=uniforms.daylightDir;
  let eye=normalize(uniforms.eye-p);
  let facet=normalize(cross(dpdx(p),dpdy(p)));
  let n=normalize(mix(fragmentInputs.n,facet*sign(dot(facet,eye)),.66));
  let q=p.xz+vec2f(.49,-.73)*p.y;
  let grain=lakeNoise(q*13.7);
  let grit=1.-smoothstep(.035,.22,max(length(dpdx(p)),length(dpdy(p))));
  let dry=smoothstep(.17,.64,fragmentInputs.band.x+.18*grain.x*grit);
  let vein=lakeNoise(q*vec2f(1.4,3.2)+fragmentInputs.band.y);
  let seam=1.-smoothstep(.018,.072,abs(vein.x+.07));
  let hue=mix(vec3f(.115,.133,.143),vec3f(.225,.186,.154),fragmentInputs.band.y);
  let sun=.12+.88*smoothstep(-.07,.47,light.y);
  let diffuse=.47+.32*n.y+.87*max(0.,dot(n,light));
  let gloss=pow(max(0.,dot(reflect(-eye,n),light)),48.)*.23;
  let rgb=hue*mix(.32,1.,dry)*diffuse*(1.+1.03*grain.y*grit+.59*vein.y-.34*seam)+
   (1.-dry)*vec3f(.72,.85,1.)*(gloss+.028*pow(1.-clamp(dot(n,eye),0.,1.),3.));
  fragmentOutputs.color=vec4f(sqrt(max(vec3f(0.),rgb*sun)),1.);
 }`;

export function rapidStone(scene,state){
 const material=new ShaderMaterial('Rauma exposed stone',scene,{vertexSource,fragmentSource},{
  shaderLanguage:ShaderLanguage.WGSL,attributes:['position','normal','uv'],
  uniforms:['world','viewProjection','eye','daylightDir']
 });
 const eye=Vector3.Zero(),sun=Vector3.Zero();
 return {material,update(){
  material.setVector3('eye',eye.copyFrom(state.eye));
  material.setVector3('daylightDir',sun.copyFrom(state.sunDirection));
 }};
}

import {Vector4} from '@babylonjs/core/Maths/math.vector.js';

// Half-angle in radians, shared with the regional sky and sea horizon.
export const solarRadius=.004675;
export const sunOpticsEnabled=new URLSearchParams(globalThis.location?.search).get('sunOptics')!=='0';

// Work in camera directions. Translation (including the floating cockpit
// origin) cannot move the sun. Babylon flips its render target on write,
// so the AgX input is addressed from the bottom left.
function projectSolarDisc(camera,sun,disc,view){
 if(!sun||!(camera.isPerspectiveCamera||camera.orthographic===false))return false;
 const m=camera.view?.m??camera.matrixWorldInverse.elements;
 const p=camera.projection?.m??camera.projectionMatrix.elements;
 const z=-(m[2]*sun.x+m[6]*sun.y+m[10]*sun.z);
 if(!(z>0))return false;
 const x=(m[0]*sun.x+m[4]*sun.y+m[8]*sun.z)/z;
 const y=(m[1]*sun.x+m[5]*sun.y+m[9]*sun.z)/z;
 const u=.5*(1+p[0]*x-p[8]),v=.5*(1+p[5]*y-p[9]);
 if(!(u>0&&u<1&&v>0&&v<1))return false;
 // Differential of the perspective projection along each image axis.
 const sx=.5*p[0]*Math.sqrt(1+x*x)/z,sy=.5*p[5]*Math.sqrt(1+y*y)/z;
 disc.set(u,v,sx*solarRadius,sy*solarRadius);
 view.x=1/sx;
 view.y=1/sy;
 return true;
}

export function createSunOptics(){
 if(!sunOpticsEnabled)return null;
 const disc=new Vector4(),view=new Vector4();
 return {disc,view,update(camera,sun,aircraft,lensFlare){
  if(!projectSolarDisc(camera,sun,disc,view)){
   disc.set(0,0,0,0);
   return;
  }
  // Same near-plane convention as the flight renderer. Explorer uses
  // the pilot projection without a canopy. Only a real chase view has
  // aperture rays and internal lens reflections.
  view.z=0;
  if(aircraft&&!camera.userData.landscapeOnly){
   if(camera.near<.05)view.z=-1;
   else if(lensFlare)view.z=1;
  }
  view.w=camera.aspect;
 }};
}

// The final quad has four vertices. They all see the same resolved HDR
// texture and write the same colour. Measure the disc here, never per pixel.
// Clouds, terrain, wings, glass and instruments have already composited.
export const sunVertexWGSL=`
attribute position:vec2f;
uniform scale:vec2f;
uniform solarDisc:vec4f;
var textureSampler:texture_2d<f32>;
varying vUV:vec2f;
varying transmittedSun:vec3f;
// The output's source is unfiltered. Interpolate the disc samples only
// so a moving wing or a subpixel pan cannot flip a whole tap at once.
fn sampleDisc(uv:vec2f,size:vec2f)->vec3f {
 let pixel=clamp(uv*size-vec2f(.5),vec2f(0.),size-vec2f(1.));
 let p=vec2i(pixel);
 let q=min(p+vec2i(1),vec2i(size)-vec2i(1));
 let f=fract(pixel);
 let a=mix(textureLoad(textureSampler,p,0).rgb,textureLoad(textureSampler,vec2i(q.x,p.y),0).rgb,f.x);
 let b=mix(textureLoad(textureSampler,vec2i(p.x,q.y),0).rgb,textureLoad(textureSampler,q,0).rgb,f.x);
 return mix(a,b,f.y);
}
fn discLight()->vec3f {
 let disc=uniforms.solarDisc;
 if(disc.z<=0.){return vec3f(0.);}
 let size=vec2f(textureDimensions(textureSampler));
 let edge=min(disc.xy,vec2f(1.)-disc.xy)/disc.zw;
 let fade=smoothstep(0.,12.,min(edge.x,edge.y));
 var sum=vec3f(0.);
 for(var y=-2;y<=2;y++){
  for(var x=-2;x<=2;x++){
   if(x*x+y*y>5){continue;}
   let uv=disc.xy+vec2f(f32(x),f32(y))*.38*disc.zw;
   let c=max(sampleDisc(uv,size),vec3f(0.));
   let peak=max(max(c.r,c.g),c.b);
   // Reject ordinary sky, cloud edges and white paint. Limit the
   // contribution from any one glint within the 21-sample footprint.
   sum+=smoothstep(4.8,22.,peak)*c/max(peak,1.);
  }
 }
 return sum*(fade/21.);
}
@vertex fn main(input:VertexInputs)->FragmentInputs {
 vertexOutputs.position=vec4f(input.position,0.,1.);
 vertexOutputs.vUV=(input.position*.5+.5)*uniforms.scale;
 vertexOutputs.transmittedSun=discLight();
}`;

export const sunFragmentWGSL=`
uniform solarDisc:vec4f;
uniform solarView:vec4f;
varying transmittedSun:vec3f;

// Defocused internal reflections move opposite the light about the
// optical centre. Use sensor space for ghosts and ray angles for bloom.
fn lens(uv:vec2f,d:vec2f,r2:f32)->vec3f {
 let axis=uniforms.solarDisc.xy-vec2f(.5);
 let plane=vec2f(uniforms.solarView.w,1.);
 let a=(uv-vec2f(.5)+axis*.43)*plane;
 let b=(uv-vec2f(.5)+axis*.87)*plane;
 let spot=1.-smoothstep(.00015,.002,dot(a,a));
 let radius2=dot(b,b);
 let rim=1.-smoothstep(.0007,.0045,abs(radius2-.011));
 let wash=1.-smoothstep(.001,.028,radius2);
 let falloff=smoothstep(.001,.065,dot(axis,axis));
 var ghosts=(vec3f(.012,.032,.03)*spot+vec3f(.014,.008,.003)*rim+vec3f(.009,.004,.016)*wash)*falloff;
 if(r2<.09){
  // A softly feathered vertical streak and two weaker diagonal pairs.
  let width=.000009+.0016*r2;
  let rays=vec3f(d.x,d.x*.5+d.y*.866025,d.x*.5-d.y*.866025);
  let star=dot(vec3f(1.,.55,.55),vec3f(width)/(vec3f(width)+rays*rays));
  ghosts+=vec3f(3.2,2.95,2.4)*star*(1.-smoothstep(.004,.09,r2))/(1.+230.*r2);
 }
 return ghosts;
}

fn sunlight(rgb:vec3f,uv:vec2f,beam:vec3f)->vec3f {
 let power=max(beam.r,max(beam.g,beam.b));
 if(power<.001){return rgb;}
 let view=uniforms.solarView;
 let d=(uv-uniforms.solarDisc.xy)*view.xy;
 let r2=dot(d,d);
 let cabin=view.z<0.;
 // A small saturated centre with a much wider shoulder. Let bright
 // cloud tops merge with the sky while preserving dark silhouettes.
 let core=32./(1.+11500.*r2)+4.8/(1.+520.*r2);
 let shoulder=1./(1.+38.*r2);
 let light=smoothstep(.04,.85,dot(rgb,vec3f(.213,.715,.072)));
 let veil=(select(.24,.48,cabin)+1.65*light)*shoulder*shoulder;
 // Keep the inner highlights near white. Preserve the low sun's amber
 // shoulder through AgX highlight desaturation using transmitted colour.
 let warmth=smoothstep(.05,.6,1.-beam.b/power);
 let tint=vec3f(1.+.6*warmth,1.+.22*warmth,1.-.74*warmth);
 var scattered=(vec3f(core)+veil*tint)*(1.-smoothstep(.035,.31,r2));
 if(view.z>0.){scattered+=lens(uv,d,r2);}
 // Shorten exposure gently when looking into the light. Leave deep
 // panel shadows and self-lit instruments close to their original level.
 let meter=select(.21,.11,cabin)*smoothstep(.01,.15,max(rgb.r,max(rgb.g,rgb.b)));
 return rgb*(1.-meter*power)+beam*scattered;
}`;

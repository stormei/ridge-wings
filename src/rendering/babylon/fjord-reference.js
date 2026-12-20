// WGSL translation of LabSampling.ts. Normalise squared weights rather
// than their sum to preserve slope energy across stochastic phase seams.
export const referenceSampling=`
fn tilePhase(p:vec2f)->vec2f{
 return fract(sin(vec2f(dot(p,vec2f(127.1,311.7)),dot(p,vec2f(269.5,183.3))))*43758.5453);
}
fn fjordNoise(p:vec2f)->f32{
 let i=floor(p);
 let f=smoothstep(vec2f(0.),vec2f(1.),fract(p));
 return mix(mix(tilePhase(i).x,tilePhase(i+vec2f(1.,0.)).x,f.x),
  mix(tilePhase(i+vec2f(0.,1.)).x,tilePhase(i+1.).x,f.x),f.y);
}
fn moments(field:texture_2d<f32>,filtering:sampler,uv:vec2f)->vec4f{
 let warped=uv+(vec2f(fjordNoise(uv*.31+vec2f(19.7,3.1)),fjordNoise(uv*.27+vec2f(-7.3,29.1)))-.5)*.75;
 let grid=mat2x2f(1.,0.,-.57735027,1.15470054)*(warped*1.17);
 let f=fract(grid);
 let upper=f.x+f.y>=1.;
 let v=floor(grid)+select(vec2f(0.),vec2f(1.),upper);
 let signStep=select(1.,-1.,upper);
 let d=select(f,1.-f,upper);
 let w=normalize(smoothstep(vec3f(0.),vec3f(1.),vec3f(1.-d.x-d.y,d)));
 let dx=dpdx(warped);
 let dy=dpdy(warped);
 let a=textureSampleGrad(field,filtering,warped+tilePhase(v),dx,dy);
 let b=textureSampleGrad(field,filtering,warped+tilePhase(v+vec2f(signStep,0.)),dx,dy);
 let c=textureSampleGrad(field,filtering,warped+tilePhase(v+vec2f(0.,signStep)),dx,dy);
 let mean=a.xy*w.x+b.xy*w.y+c.xy*w.z;
 let lost=max(vec2f(0.),a.zw-a.xy*a.xy)*w.x*w.x+max(vec2f(0.),b.zw-b.xy*b.xy)*w.y*w.y+
  max(vec2f(0.),c.zw-c.xy*c.xy)*w.z*w.z;
 return vec4f(mean,mean*mean+lost);
}
fn referenceSun(view:vec3f,normal:vec3f,rough:f32)->f32{
 let halfDir=normalize(view+uniforms.sun);
 let nh=clamp(dot(normal,halfDir),0.,1.);
 let nv=max(.001,dot(normal,view));
 let nl=max(0.,dot(normal,uniforms.sun));
 let alpha2=pow(max(.045,rough),4.);
 let d=(nh*alpha2-nh)*nh+1.;
 let distribution=alpha2/(3.14159265*d*d);
 let v=nl*sqrt(nv*nv*(1.-alpha2)+alpha2);
 let l=nv*sqrt(nl*nl*(1.-alpha2)+alpha2);
 let fresnel=.02037+.97963*pow(1.-clamp(dot(view,halfDir),0.,1.),5.);
 return nl*distribution*fresnel*.5/max(.00001,l+v);
}
`;

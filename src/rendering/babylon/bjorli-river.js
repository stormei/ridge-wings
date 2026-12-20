import {scenery17} from '../../scenery/water/scenery17.js';
import {cobblesWGSL} from './rauma-banks.js';
import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial.js';
import {ShaderLanguage} from '@babylonjs/core/Materials/shaderLanguage.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {bindRiverReflection,riverReflectionWGSL} from './river-reflection.js';
import {lakeNoiseWGSL} from './bjorli-banks.js';

const varyings=`
 varying point:vec3f;
 varying upright:f32;
 varying margin:vec2f;
`;
const vertexSource=current=>varyings+(current?`
 varying clearance:f32;
 varying grade:f32;
 varying velocity:vec2f;
 attribute flowDirection:vec2f;
 attribute waterClearance:f32;
 attribute riverSlope:f32;
`:'')+`
 attribute position:vec3f;
 attribute normal:vec3f;
 attribute uv:vec2f;
 uniform world:mat4x4f;
 uniform viewProjection:mat4x4f;
 @vertex fn main(input:VertexInputs)->FragmentInputs{
  let p=uniforms.world*vec4f(vertexInputs.position,1.);
  vertexOutputs.point=p.xyz;
  vertexOutputs.upright=abs(vertexInputs.normal.y);
  ${current?`vertexOutputs.velocity=vertexInputs.flowDirection;
  // Blend over a mesh cell even where the bank rises by metres.
  vertexOutputs.clearance=smoothstep(.0,.22,vertexInputs.waterClearance);
  vertexOutputs.grade=vertexInputs.riverSlope;`:''}
  vertexOutputs.margin=vertexInputs.uv;
  vertexOutputs.position=uniforms.viewProjection*p;
 }`;

const fragmentSource=varyings+lakeNoiseWGSL+`
 uniform eye:vec3f;
 uniform daylightDir:vec3f;
 uniform seconds:f32;
 @fragment fn main(input:FragmentInputs)->FragmentOutputs{
  let p=fragmentInputs.point;
  let delta=uniforms.eye-p;
  let dist=length(delta);
  let view=normalize(delta);
  let sunlight=uniforms.daylightDir;
  let span=max(length(dpdx(p)),length(dpdy(p)));
  // Suppress reflection as the drape climbs a steep river bank.
  let up=fragmentInputs.upright;
  let fine=1.-smoothstep(.32,1.85,span);
  // Local wind chop drifts across stationary patches of roughness.
  let patchNoise=lakeNoise(p.xz*.083);
  let rippleUV=p.xz+uniforms.seconds*vec2f(.49,.21);
  let chop=lakeNoise(rippleUV*vec2f(.39,.72)+patchNoise*.64);
  let ripple=lakeNoise(rippleUV*vec2f(1.72,2.31)+chop);
  let slope=.081*chop+fine*.129*ripple+.03*patchNoise;
  let n=normalize(vec3f(slope.x,1.,slope.y));
  let ray=reflect(-view,n);
  let fresnel=.035+.53*pow(1.-clamp(dot(n,view),0.,1.),5.);
  let horizon=.19+.08*sin(7.*ray.z)+.033*cos(15.*ray.x);
  let sky=mix(vec3f(.139,.234,.284),vec3f(.066,.132,.19),clamp(ray.y,0.,1.));
  let reflection=mix(vec3f(.037,.066,.045),sky,smoothstep(horizon-.07,horizon+.08,ray.y));
  let depth=fragmentInputs.margin.x;
  let shade=.14+.86*smoothstep(-.07,.43,sunlight.y);
  let bed=mix(vec3f(.054,.076,.054),vec3f(.011,.043,.047),smoothstep(.18,2.65,depth));
  let body=bed*(1.+patchNoise.x*.34+fine*.13*ripple.y);
  let glint=pow(max(dot(ray,sunlight),0.),270.)*max(0.,sunlight.y);
  let rgb=shade*(mix(body,reflection,fresnel)+vec3f(1.,.89,.68)*glint);
  let edge=smoothstep(.17,1.84,depth+patchNoise.y*.28);
  let fade=(1.-smoothstep(1200.,2600.,dist))*(1.-smoothstep(1470.,1590.,fragmentInputs.margin.y));
  fragmentOutputs.color=vec4f(rgb,.61*edge*fade*smoothstep(.90,.994,up));
 }`;

// One optical model on both the draped WorldCover mesh and the ELVIS ribbons.
// Two phase-offset samples avoid stretching the advected field indefinitely
// where river directions or flow speeds diverge.
const streamTraceWGSL=`
// A transported tracer is sampled symmetrically along the tangent to form
// filaments. Backtrace in world metres, so turning the river never rotates
// an absolute texture coordinate around the world origin.
fn streamTrace(q:vec2f,axis:vec2f)->vec2f{
 let uv=q*.81;
 return lakeNoise(uv)*.5+(lakeNoise(uv-axis*.62)+lakeNoise(uv+axis*.62))*.25;
}
`;
export const currentWGSL=lakeNoiseWGSL+streamTraceWGSL+`fn channelWater(p:vec3f,delta:vec3f,sunlight:vec3f,seconds:f32,
 direction:vec2f,grade:f32,depth:f32,edge:f32)->vec4f{
 let span=max(length(dpdx(p)),length(dpdy(p)));
 let fine=1.-smoothstep(.09,.72,span);
 let medium=1.-smoothstep(.8,4.,span);
 let view=delta/max(.01,length(delta));
 let ground=lakeNoise(p.xz*.095);
 let current=min(1.,length(direction));
 let axis=direction/max(.001,current);
 let crossFlow=vec2f(-axis.y,axis.x);
 // A bounded Manning-style estimate for a gravel channel. Hydraulic
 // radius is inferred from bank distance, and grade from the centreline.
 let slope=clamp(grade,0.,.08);
 let radius=mix(.10,1.05,depth);
 let speed=min(3.8,pow(radius,2./3.)*sqrt(slope+.00025)/.043);
 let velocity=direction*speed;
 let rough=smoothstep(.002,.022,slope)*current;
 // Offset the reset spatially. A raised cosine has zero derivative
 // at both resets and keeps the two transported samples continuous.
 let phase=fract(seconds*.25+ground.x*.17);
 let other=fract(phase+.5);
 let weight=.5+.5*cos(phase*6.2831853);
 let uvA=p.xz-velocity*(phase-.5)*4.;
 let uvB=p.xz-velocity*(other-.5)*4.;
 let thread=mix(streamTrace(uvA,axis),streamTrace(uvB,axis),weight);
 // Shorter backtraces for capillary detail limit shear at banks.
 let small=fract(seconds*.63+ground.y*.23);
 let uvC=p.xz-velocity*(small-.5)/.63;
 let uvD=p.xz-velocity*(fract(small+.5)-.5)/.63;
 let ripple=mix(lakeNoise(uvC*3.8),lakeNoise(uvD*3.8),.5+.5*cos(small*6.2831853));
 // Standing waves stay over the gravel bars. Foam moves through them.
 let shoal=lakeNoise(p.xz*.38+ground);
 let standing=rough*smoothstep(-.04,.32,shoal.y+ground.x*.43);
 let chop=axis*(thread.x+standing*shoal.x)+crossFlow*thread.y*.59;
 let tilt=(chop*medium*.22+ripple*fine*.116)*(.62+rough*1.4)+axis*slope;
 let n=normalize(vec3f(tilt.x,1.,tilt.y));
 let ray=reflect(-view,n);
 let fresnel=.0204+.9796*pow(1.-clamp(dot(n,view),0.,1.),5.);
 let horizon=.18+.042*sin(7.*ray.z)+.033*cos(15.*ray.x);
 let sky=mix(vec3f(.32,.42,.49),vec3f(.068,.163,.24),sqrt(max(0.,ray.y)));
 let reflection=mix(vec3f(.035,.058,.036),sky,smoothstep(horizon-.06,horizon+.06,ray.y));
 let shade=.09+.91*smoothstep(-.07,.47,sunlight.y);
 let gravel=lakeNoise(p.xz*5.7+tilt*1.4);
 let bed=vec3f(.142,.132,.093)*(1.+ground.y*.58+fine*gravel.x*.72);
 let transmission=exp(-vec3f(1.78,.97,1.25)*(.08+depth*2.9)/sqrt(.44+.56*view.y*view.y));
 let body=mix(vec3f(.009,.047,.049),bed,transmission);
 let scatter=medium*max(0.,thread.x+.35*ripple.y*fine)*current*.12;
 let glint=pow(max(dot(ray,sunlight),0.),mix(420.,95.,rough))*max(0.,sunlight.y);
 let bubbles=smoothstep(.07,.29,thread.y+fine*ripple.x*.24);
 let whitewater=standing*(.36+.64*depth)+rough*.25;
 let froth=medium*bubbles*min(1.,whitewater+current*.06*(1.-depth));
 let rgb=mix(mix(body,reflection,fresnel)+scatter*vec3f(.6,.91,1.)+vec3f(1.,.89,.70)*glint,vec3f(.63,.74,.73),froth);
 let coverage=mix(.46,.93,depth)+.12*fresnel+.12*froth;
 return vec4f(rgb*shade,clamp(coverage,0.,.98)*smoothstep(0.,.86,edge*(1.+ground.y*.36)));
}
`;

// M16 local river. The GPU fixture can supply a neutral riverReflection
// function to measure advection independently from the planar capture.
const raumaCurrent=integrated=>lakeNoiseWGSL+streamTraceWGSL+`
// Sample a stationary bar field across the flow. This widens the face of
// the breaker without projecting the absolute river position onto a
// changing tangent. The trailing samples are anchored upstream of p.
fn riverBar(q:vec2f,across:vec2f)->f32{
 let uv=q*.43;
 let v=lakeNoise(uv).y*.56+
   (lakeNoise(uv+.54*across).y+lakeNoise(uv-.54*across).y)*.22;
 return smoothstep(.055,.275,v);
}
fn channelWater(p:vec3f,delta:vec3f,sunlight:vec3f,seconds:f32,
 direction:vec2f,grade:f32,depth:f32,edge:f32${integrated?',bankM:f32':''})->vec4f{
 let span=max(length(dpdx(p)),length(dpdy(p)));
 let fine=1.-smoothstep(.065,.31,span);
 let medium=1.-smoothstep(.52,2.4,span);
 let view=delta/max(.01,length(delta));
 let current=min(1.,length(direction));
 let axis=direction/max(.001,current);
 let lateral=vec2f(-axis.y,axis.x);
 let slope=clamp(grade,0.,.08);
 let radius=mix(.10,1.05,depth);
 let speed=min(3.8,pow(radius,2./3.)*sqrt(slope+.00025)/.043);
 let ground=lakeNoise(p.xz*.095);
 let race=smoothstep(.0025,.027,slope)*current;
 let chute=smoothstep(-.07,.32,ground.x+.08*depth)*race;
 // The curl of a stationary stream function gives tangential drift
 // around recirculating pockets. Bound it to the bank shear zone.
 let q=p.xz*.225;
 let curl=vec2f(lakeNoise(q+vec2f(0.,.26)).x-lakeNoise(q-vec2f(0.,.26)).x,
               lakeNoise(q-vec2f(.26,0.)).x-lakeNoise(q+vec2f(.26,0.)).x);
 let margin=1.-smoothstep(.15,.86,depth);
 let eddy=margin*smoothstep(-.19,.19,ground.y);
 let drift=speed*(direction*(1.+.43*chute-.68*eddy)+curl*current*eddy*1.8);
 ${integrated?`
 // Shelves use the M16 signed bank distance, carried in metres.
 // Anchor coarse rock groups and trailing shear in the same coordinates.
 let shelf=(1.-smoothstep(.4,5.6,bankM))*smoothstep(0.,.65,bankM);
 let cluster=lakeNoise(p.xz*.76+ground);
 let obstacle=shelf*smoothstep(.055,.32,cluster.x);
 let lee=shelf*smoothstep(.055,.32,lakeNoise((p.xz-axis*1.3)*.76+ground).x);
 let velocity=drift*(1.-.62*obstacle-.36*lee)+lateral*speed*current*cluster.y*obstacle;
 let wash=clamp((.64*obstacle+.47*lee)*current*smoothstep(.35,2.8,speed),0.,1.);
 `:'let velocity=drift;'}
 let phase=fract(seconds*.29+ground.x*.13);
 let other=fract(phase+.5);
 let uvA=p.xz-velocity*(phase-.5)/.29;
 let uvB=p.xz-velocity*(other-.5)/.29;
 let tracer=mix(streamTrace(uvA,axis),streamTrace(uvB,axis),.5+.5*cos(phase*6.2831853));
 let small=fract(seconds*.83+ground.y*.2);
 let uvC=p.xz-velocity*(small-.5)/.83;
 let uvD=p.xz-velocity*(fract(small+.5)-.5)/.83;
 let ripple=mix(lakeNoise(uvC*3.4),lakeNoise(uvD*3.4),.5+.5*cos(small*6.2831853));
 let bedPoint=p.xz+ground*.82;
 let bar=riverBar(bedPoint,lateral);
 let lip=riverBar(bedPoint-axis*.72,lateral);
 let fall=riverBar(bedPoint-axis*2.15,lateral);
 let wake=riverBar(bedPoint-axis*4.35,lateral);
 let rough=clamp(${integrated?'.32*wash+':''}race*(.41+.59*bar)+.24*chute+.14*current*eddy,0.,1.);
 let crest=max(0.,bar-lip)*race;
 let sheet=(axis*tracer.x+lateral*tracer.y*.47)*(.095+.24*rough);
 let tilt=axis*slope+medium*(sheet+axis*(bar-lip)*race*.29)+fine*ripple*(.068+.17*rough);
 let n=normalize(vec3f(tilt.x,1.,tilt.y));
 let ray=reflect(-view,n);
 let nv=clamp(dot(n,view),0.,1.);
 let fresnel=.0204+.9796*pow(1.-nv,5.);
 let sky=mix(vec3f(.32,.42,.49),vec3f(.068,.163,.24),sqrt(max(0.,ray.y)));
 let fallback=mix(vec3f(.035,.058,.036),sky,smoothstep(.11,.21,ray.y));
 let reflection=riverReflection(p,ray,tilt,rough,fallback);
 let shade=.09+.91*smoothstep(-.07,.47,sunlight.y);
 let path=refract(-view,n,.7502);
 ${integrated?`
 // Nominal carved depth: .32 m bank + .06 m surface lift and
 // .23 m of drop per metre inland from the waterline into the channel.
 let bedDepth=max(.085,.38+clamp(bankM*.23,0.,2.25)-.31*obstacle-.21*bar+.17*ground.y);
 let travel=bedDepth/max(.53,-path.y);
 let bedXZ=p.xz+path.xz*travel;
 let stoneDetail=(1.-smoothstep(.048,.24,span))*(1.-smoothstep(1.1,2.6,travel));
 ${cobblesWGSL}
 let grit=lakeNoise(bedXZ*6.8);
 let sand=mix(vec3f(.145,.13,.086),vec3f(.077,.087,.079),smoothstep(-.22,.24,ground.x));
 let bed=sand*cobbles*(1.+ground.y*.48+fine*grit.x*.63);
 `:`
 let travel=(.055+2.7*depth)/max(.53,-path.y);
 let gravel=lakeNoise((p.xz+path.xz*travel)*4.8);
 let bed=vec3f(.142,.132,.093)*(1.+ground.y*.58+fine*gravel.x*.76);
`}
 let transmission=exp(-vec3f(1.65,.88,1.13)*travel);
 let body=mix(vec3f(.008,.041,.043),bed,transmission);
 let glitter=pow(clamp(dot(ray,sunlight),0.,1.),mix(2900.,205.,rough))*
   max(0.,sunlight.y)*(.38+.62*fresnel);
 // A bright fixed lip gives way to broken, advected wakes. Residual
 // bubbles disperse over several metres downstream of each bar.
 let tails=clamp(.77*lip+.55*fall+.29*wake,0.,1.)*race;
 let energy=clamp(${integrated?'wash+':''}.12*race+.24*chute+.15*current*eddy+tails,0.,1.);
 let shreds=tracer.y+fine*.24*ripple.x;
 let bubbles=smoothstep(.10-.21*energy,.28-.18*energy,shreds);
 // Break the sheets into fine streaks rather than solid white patches.
 let spray=mix(lakeNoise(uvA*1.8),lakeNoise(uvB*1.8),.5+.5*cos(phase*6.2831853));
 let veil=clamp(.65+spray.y*.76+fine*ripple.x*.42,.13,1.);
 let froth=medium*clamp(crest*(.26+.82*bubbles)+energy*bubbles*veil,0.,.94);
 let scatter=medium*current*(.115+.035*rough)*max(0.,tracer.x+.34*ripple.y*fine+.4*tails);
 let clean=mix(body,reflection,fresnel)+scatter*vec3f(.58,.91,1.)+vec3f(1.,.89,.70)*glitter;
 let white=vec3f(.67,.77,.76)*(.94+fine*.30*ripple.y);
 let rgb=mix(clean,white,froth);
 let coverage=mix(.52,.985,depth)+.18*fresnel+.31*froth;
 return vec4f(rgb*shade,clamp(coverage,0.,1.)*smoothstep(0.,1.,edge*(1.+.24*ground.y)));
}
`;

export const reflectedCurrentWGSL=raumaCurrent(false);
export const integratedCurrentWGSL=raumaCurrent(true);
const currentFragment=(reflected,integrated)=>varyings+(reflected?
 riverReflectionWGSL+(integrated?integratedCurrentWGSL:reflectedCurrentWGSL):currentWGSL)+`
 varying clearance:f32;
 varying grade:f32;
 varying velocity:vec2f;
 uniform eye:vec3f;
 uniform daylightDir:vec3f;
 uniform seconds:f32;
 @fragment fn main(input:FragmentInputs)->FragmentOutputs{
  let p=fragmentInputs.point;
  let delta=uniforms.eye-p;
  // Feather the intersection with raised banks before depth testing cuts
  // a hard silhouette across the coarse terrain triangles.
  let bank=fragmentInputs.margin.x;
  let shore=smoothstep(.1,1.,fragmentInputs.clearance);
  let water=channelWater(p,delta,uniforms.daylightDir,uniforms.seconds,
   fragmentInputs.velocity,fragmentInputs.grade,${reflected?'smoothstep(0.,3.5,bank),bank*2.4':'smoothstep(.1,3.5,bank),bank*.7'}${reflected&&integrated?',bank*3.':''});
  let fade=${reflected?'1.-smoothstep(3200.,5500.,length(delta))':'(1.-smoothstep(1200.,2600.,length(delta)))*(1.-smoothstep(1470.,1590.,fragmentInputs.margin.y))'};
  fragmentOutputs.color=vec4f(water.rgb,water.a*fade*shore*smoothstep(.90,.994,fragmentInputs.upright));
 }`;

export function riverSurface(scene,state,integrated=scenery17()){
 const sources={vertexSource:vertexSource(state.current),fragmentSource:state.current?currentFragment(state.reflected,integrated):fragmentSource};
 const material=new ShaderMaterial('Bjorli channel water',scene,sources,{
  shaderLanguage:ShaderLanguage.WGSL,attributes:['position','uv','normal',...(state.current?['flowDirection','riverSlope','waterClearance']:[])],
  uniforms:['world','viewProjection','eye','daylightDir','seconds'],needAlphaBlending:true
 });
 const eye=Vector3.Zero(),sun=Vector3.Zero();
 return {material,update(){
  const e=state.eye,s=state.sunDirection;
  material.setVector3('eye',eye.set(e.x,e.y,e.z));
  material.setVector3('daylightDir',sun.set(s.x,s.y,s.z));
  if(state.reflected)bindRiverReflection(scene,material);
  material.setFloat('seconds',state.time);
 }};
}

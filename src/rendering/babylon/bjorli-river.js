import {m78} from '../../scenery/bjorli/field-features.js';
import {scenery17} from '../../scenery/water/scenery17.js';
import {cobblesWGSL} from './rauma-banks.js';
import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial.js';
import {ShaderLanguage} from '@babylonjs/core/Materials/shaderLanguage.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {bindRiverReflection,riverReflectionWGSL} from './river-reflection.js';
import {skyForScene} from './sky.js';
import {valleyLightWGSL,waterShadowWGSL,bindInlandLight} from './inland-light.js';
import {capillaryWGSL,causticWGSL} from './inland-optics.js';
import {lakeNoiseWGSL} from './bjorli-banks.js';

const varyings=`
 varying point:vec3f;
 varying upright:f32;
 varying margin:vec2f;
`;
const rapidVaryings=`
 varying surge:vec4f;
 varying waveTilt:vec2f;
`;
// Station increases downstream in metres. A fixed hydraulic jump and
// travelling gravity waves share a crest envelope with the foam shader.
const rapidVertex=regional=>varyings+rapidVaryings+`
 varying clearance:f32;
 varying grade:f32;
 varying velocity:vec2f;
 attribute position:vec3f;
 attribute flowDirection:vec2f;
 attribute riverSlope:f32;
 attribute uv:vec2f;
 attribute color:vec4f;
 ${regional?`
 attribute reachEnd:f32;
 attribute channelWidth:f32;
 attribute waterClearance:f32;`:''}
 uniform eye:vec3f;
 uniform seconds:f32;
 uniform world:mat4x4f;
 uniform viewProjection:mat4x4f;
 @vertex fn main(input:VertexInputs)->FragmentInputs{
  var p=uniforms.world*vec4f(vertexInputs.position,1.);
  let grade=vertexInputs.riverSlope;
  let bank=${regional?'min(vertexInputs.uv.x,1.-vertexInputs.uv.x)*vertexInputs.channelWidth':'vertexInputs.uv.x*3.'};
  let flow=vertexInputs.flowDirection;
  let station=vertexInputs.uv.y;
  let time=uniforms.seconds;
  let fade=1.-smoothstep(155.,265.,distance(p.xyz,uniforms.eye));
  // Babylon strips a standalone terminator when the regional suffix is empty.
  let wet=fade*smoothstep(.1,${regional?'clamp(vertexInputs.channelWidth*.4,.2,3.)':'3.'},bank)*min(1.,length(flow))${regional?'*vertexInputs.waterClearance*smoothstep(.1,.72,vertexInputs.reachEnd)':''};
  let race=wet*smoothstep(.012,.038,grade);
  let rock=clamp(vertexInputs.color,vec4f(-1.,-.3,-.19,0.),vec4f(1.,.94,.46,1.))*wet;
  let bend=sin(dot(p.xz,vec2f(.24,-.38))+.07*station);
  let seam=sin(dot(p.xz,vec2f(.41,.29))-.18*station+1.6*bend);
  let pocket=.69+.31*seam;
  let fixedPhase=.86*station+1.42*bend+sin(.32*station)+.78*seam;
  let movingPhase=1.21*station-3.9*time+1.23*bend+.47*seam;
  let jump=max(0.,sin(fixedPhase));
  let crest=jump*jump*pocket;
  let wave=sin(movingPhase);
  let h=race*(.25*crest-.065+.096*wave+.056*sin(.57*station-1.91*time-bend));
  // Regional strips sit only 18 cm above the DEM. Keep troughs above
  // the fitted bed so a passing wave never opens holes in the water.
  p.y+=${regional?'max(0.,h+rock.z+.09*race)':'h+rock.z'};
  let slope=race*(.43*jump*pocket*cos(fixedPhase)+.116*cos(movingPhase));
  vertexOutputs.waveTilt=-flow*slope;
  vertexOutputs.surge=vec4f(rock.xy,race*crest*(.78+.22*wave),rock.w);
  vertexOutputs.velocity=flow;
  vertexOutputs.grade=grade;
  vertexOutputs.clearance=${regional?'vertexInputs.reachEnd':'1.'};
  vertexOutputs.upright=${regional?'vertexInputs.channelWidth':'1.'};
  vertexOutputs.margin=vertexInputs.uv;
  vertexOutputs.point=p.xyz;
  vertexOutputs.position=uniforms.viewProjection*p;
 }`;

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

// Use the same optical response on ELVIS strips and reflected Rauma panels.
// Preserve warm gravel in shallow paths and cool, dark pools in deeper ones.
// Broad bed variation survives after individual ripples become subpixel.
fn riverBody(bed:vec3f,travel:f32,ground:vec2f,rough:f32,span:f32)->vec3f{
 let resolved=1.-smoothstep(2.,10.,span);
 let pathM=travel*(1.+resolved*(.38*ground.y-.29*ground.x));
 let transmission=exp(-vec3f(1.54,.84,1.04)*pathM);
 let pool=vec3f(.006,.047,.052)*(1.+resolved*.32*ground.x);
 let suspended=vec3f(.014,.035,.032)*rough;
 return mix(pool+suspended,bed,transmission);
}

// Rotate the short waves away from the grid of the metre-scale flow.
// The offsets are applied before rotation so both scales travel downstream.
fn shortWave(q:vec2f)->vec2f{
 return lakeNoise(vec2f(.8*q.x-.6*q.y,.6*q.x+.8*q.y)*6.2);
}

// Fold a moving tracer into thin foam seams. The broad aerated core
// survives minification, while small gaps close as the ripple fades out.
fn riverFoam(tracer:vec2f,detail:vec2f,fine:f32)->vec2f{
 let folds=tracer.y+.32*fine*detail.x;
 let lace=1.-smoothstep(.006,.057,abs(folds-.11));
 let core=smoothstep(.105,.29,folds);
 let gaps=smoothstep(-.23,.16,tracer.x+.58*fine*detail.y);
 return vec2f(mix(core,max(core,.72*lace),fine),gaps);
}

// A narrow moving highlight on the current, separate from actual foam.
// With no flow the tracer must not introduce light or motion.
fn flowLight(tracer:vec2f,ripple:vec2f,fine:f32,rough:f32)->f32{
 let ridge=tracer.x+.24*fine*ripple.y;
 let thread=1.-smoothstep(.014,.099,abs(tracer.y+.18*fine*ripple.x-.08));
 return max(0.,ridge)*(.031+.055*rough+.036*fine)*(.58+.74*thread);
}
`;
const currentSource=rapid=>lakeNoiseWGSL+streamTraceWGSL+`fn channelWater(p:vec3f,delta:vec3f,sunlight:vec3f,seconds:f32,
 direction:vec2f,grade:f32,depth:f32,edge:f32${rapid?',surge:vec4f,waveTilt:vec2f':''})->vec4f{
 let span=max(length(dpdx(p)),length(dpdy(p)));
 let fine=1.-smoothstep(.04,.21,span);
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
 let velocity=${rapid?'(direction*(1.-surge.y)+crossFlow*current*surge.x)':'direction'}*speed;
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
 let ripple=mix(shortWave(uvC),shortWave(uvD),.5+.5*cos(small*6.2831853));
 // Standing waves stay over the gravel bars. Foam moves through them.
 let shoal=lakeNoise(p.xz*.38+ground);
 let standing=rough*smoothstep(-.04,.32,shoal.y+ground.x*.43);
 let chop=axis*(thread.x+standing*shoal.x)+crossFlow*thread.y*.59;
 let tilt=(chop*medium*.22+ripple*fine*.116)*(.62+rough*1.4)+axis*slope${rapid?'+waveTilt':''};
 let n=normalize(vec3f(tilt.x,1.,tilt.y));
 let ray=reflect(-view,n);
 let fresnel=.0204+.9796*pow(1.-clamp(dot(n,view),0.,1.),5.);
 let horizon=.18+.042*sin(7.*ray.z)+.033*cos(15.*ray.x);
 let sky=mix(vec3f(.32,.42,.49),vec3f(.068,.163,.24),sqrt(max(0.,ray.y)));
 let reflection=mix(vec3f(.035,.058,.036),sky,smoothstep(horizon-.06,horizon+.06,ray.y));
 let shade=.09+.91*smoothstep(-.07,.47,sunlight.y);
 let gravel=lakeNoise(p.xz*5.7+tilt*1.4);
 let bed=vec3f(.142,.132,.093)*(1.+ground.y*.58+fine*gravel.x*.72*(1.-smoothstep(.15,.82,depth)));
 let travel=(.08+depth*2.9)/sqrt(.44+.56*view.y*view.y);
 var body=riverBody(bed,travel,ground,rough,span);
 ${m78?`let shoal78=(1.-smoothstep(.15,.86,depth))*smoothstep(-.24,.29,ground.y+.34*shoal.y);
 let stones78=vec3f(.209,.168,.104)*(1.+.65*ground.x+.24*medium*shoal.y);
 body*=mix(vec3f(1.),vec3f(.66,.86,.91),smoothstep(.38,1.,depth));
 body=mix(body,stones78,.61*shoal78*(1.-fresnel));`:''}
 let scatter=medium*current*flowLight(thread,ripple,fine,rough);
 let glint=pow(max(dot(ray,sunlight),0.),mix(420.,95.,rough))*max(0.,sunlight.y);
 let foamField=riverFoam(thread,ripple,fine);
 let bubbles=foamField.x*(.48+.52*foamField.y);
 let whitewater=standing*(.36+.64*depth)+rough*.25;
 let sheet=medium*bubbles*min(1.,whitewater)*(.74+.26*standing);
 ${rapid?`let breakup=foamField.y;
 let foam=medium*(surge.w*(.14+.38*breakup+.44*bubbles)+surge.z*(.09+.54*breakup));
 let froth=sheet+(1.-sheet)*min(1.,foam);`:'let froth=sheet;'}
 let rgb=mix(mix(body,reflection,fresnel)+scatter*vec3f(.6,.91,1.)+vec3f(1.,.89,.70)*glint,vec3f(.63,.74,.73),froth);
 let coverage=mix(.46,.93,depth)${m78?'+.38*shoal78':''}+.12*fresnel+.12*froth;
 return vec4f(rgb*shade,clamp(coverage,0.,.98)*smoothstep(0.,.86,edge*(1.+ground.y*.36)));
}
`;

export const currentWGSL=currentSource(false);

// Match the regional ELVIS coverage and distance fade once waves fade out.
const regionalFragment=varyings+rapidVaryings+currentSource(true)+`
 varying clearance:f32;
 varying grade:f32;
 varying velocity:vec2f;
 uniform eye:vec3f;
 uniform daylightDir:vec3f;
 uniform seconds:f32;
 @fragment fn main(input:FragmentInputs)->FragmentOutputs{
  let width=max(1.,input.upright);
  let bank=min(input.margin.x,1.-input.margin.x)*width;
  let depth=smoothstep(.05,min(9.,width*.47),bank);
  let delta=uniforms.eye-input.point;
  let water=channelWater(input.point,delta,uniforms.daylightDir,uniforms.seconds,
   input.velocity,input.grade,depth,bank/clamp(width*.2,.6,6.),input.surge,input.waveTilt);
  let fade=(1.-smoothstep(2800.,6000.,length(delta)))*smoothstep(0.,1.,input.clearance);
  fragmentOutputs.color=vec4f(water.rgb,water.a*fade);
 }`;

// M16 local river. The GPU fixture can supply a neutral riverReflection
// function to measure advection independently from the planar capture.
const raumaCurrent=(integrated,rapids=false,lit=false,shadows=false)=>lakeNoiseWGSL+streamTraceWGSL+
 (integrated?capillaryWGSL+causticWGSL:'')+(lit?valleyLightWGSL:'')+(shadows?waterShadowWGSL:'')+`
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
 direction:vec2f,grade:f32,depth:f32,edge:f32${integrated?',bankM:f32':''}${rapids?',surge:vec4f,waveTilt:vec2f':''})->vec4f{
 let span=max(length(dpdx(p)),length(dpdy(p)));
 let fine=1.-smoothstep(.04,.21,span);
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
 let margin=1.-smoothstep(.15,.86,depth);
 var curl=vec2f(0.);
 if(margin>0.){
  let q=p.xz*.225;
  curl=vec2f(lakeNoise(q+vec2f(0.,.26)).x-lakeNoise(q-vec2f(0.,.26)).x,
               lakeNoise(q-vec2f(.26,0.)).x-lakeNoise(q+vec2f(.26,0.)).x);
 }
 let eddy=margin*smoothstep(-.19,.19,ground.y);
 let drift=speed*(direction*(1.+.43*chute-.68*eddy)+curl*current*eddy*1.8);
 ${integrated?`
 // Shelves use the M16 signed bank distance, carried in metres.
 // Anchor coarse rock groups and trailing shear in the same coordinates.
 let shelf=(1.-smoothstep(.4,5.6,bankM))*smoothstep(0.,.65,bankM);
 var cluster=vec2f(0.);
 var lee=0.;
 if(shelf>0.){
  cluster=lakeNoise(p.xz*.76+ground);
  lee=shelf*smoothstep(.055,.32,lakeNoise((p.xz-axis*1.3)*.76+ground).x);
 }
 let obstacle=shelf*smoothstep(.055,.32,cluster.x);

 let diverted=drift*(1.-.62*obstacle-.36*lee)+lateral*speed*current*cluster.y*obstacle;
 let velocity=${rapids?'diverted*(1.-surge.y)+lateral*speed*current*surge.x':'diverted'};
 let wash=clamp((.64*obstacle+.47*lee)*current*smoothstep(.62,2.8,speed),0.,1.);
 `:'let velocity=drift;'}
 let phase=fract(seconds*.29+ground.x*.13);
 let other=fract(phase+.5);
 let uvA=p.xz-velocity*(phase-.5)/.29;
 let uvB=p.xz-velocity*(other-.5)/.29;
 let tracer=mix(streamTrace(uvA,axis),streamTrace(uvB,axis),.5+.5*cos(phase*6.2831853));
 let small=fract(seconds*.83+ground.y*.2);
 let uvC=p.xz-velocity*(small-.5)/.83;
 let uvD=p.xz-velocity*(fract(small+.5)-.5)/.83;
 let ripple=mix(shortWave(uvC),shortWave(uvD),.5+.5*cos(small*6.2831853));
 let bedPoint=p.xz+ground*.82;
 let bar=riverBar(bedPoint,lateral);
 let lip=riverBar(bedPoint-axis*.72,lateral);
 let fall=riverBar(bedPoint-axis*2.15,lateral);
 let wake=riverBar(bedPoint-axis*4.35,lateral);
 let rough=clamp(${integrated?(rapids?'.32*wash+.42*surge.w+.17*surge.z+':'.32*wash+'):''}race*(.41+.59*bar)+.24*chute+.14*current*eddy,0.,1.);
 let crest=max(0.,bar-lip)*race;
 // Keep a coherent surface on slow bends. Add slope across the
 // current in broken water and tilt the face of each stationary crest.
 let sheet=(axis*tracer.x+lateral*tracer.y*(.53+.34*rough))*(.11+.23*rough);
 ${integrated?`
 // Backtrace short wave packets on both sides of the same phase wrap
 // as the spray. Stretch their slope along the local flow direction.
 let waves=mix(inlandRipples(uvC,0.,tracer,span),inlandRipples(uvD,0.,tracer,span),.5+.5*cos(small*6.2831853));
 // Resolve patches of faster flow between the smoother backwaters.
 let shear=smoothstep(-.27,.22,ground.y+.24*tracer.x+.36*lee);
 let riffles=(waves+.68*axis*dot(waves,axis))*current*(.46+.81*shear+.47*rough);
 let chop=ripple*(.04+.073*shear+.16*rough);
 `:''}
 let tilt=axis*slope+${integrated?'riffles+':''}${rapids?'waveTilt+':''}medium*(sheet+axis*(bar-lip)*race*.29)+fine*${integrated?'chop':'ripple*(.068+.17*rough)'};
 let n=normalize(vec3f(tilt.x,1.,tilt.y));
 let ray=reflect(-view,n);
 let nv=clamp(dot(n,view),0.,1.);
 let fresnel=.0204+.9796*pow(1.-nv,5.);
 let sky=mix(vec3f(.32,.42,.49),vec3f(.068,.163,.24),sqrt(max(0.,ray.y)));
 let fallback=mix(vec3f(.035,.058,.036),sky,smoothstep(.11,.21,ray.y));
 let reflection=riverReflection(p,ray,tilt,rough,fallback);
 let shade=.09+.91*smoothstep(-.07,.47,sunlight.y);
 let beam=${lit?'groundCloudTransmission(p,uniforms.eye)*ridgeTransmission(p).x':'1.'}${shadows?'*sceneryTransmission(p,vec3f(0.,1.,0.))':''};
 let path=refract(-view,n,.7502);
 ${integrated?`
 // Nominal carved depth: .32 m bank + .06 m surface lift and
 // .23 m of drop per metre inland from the waterline into the channel.
 let bedDepth=max(.085,.38+clamp(bankM*.23,0.,2.25)-.31*obstacle-.21*bar+.17*ground.y);
 // Broad gravel tongues interrupt the otherwise parallel depth bands.
 let gravelBar=lakeNoise(p.xz*.038+ground*.35);
 let barHeight=clamp(.06-1.1*gravelBar.y-.61*ground.x,-.42,.62);
 let bankRelief=1.-barHeight*(1.-smoothstep(3.,10.,bankM));
 let travel=bedDepth*bankRelief/max(.53,-path.y);
 let bedXZ=p.xz+path.xz*travel;
 let bedSpan=max(length(dpdx(bedXZ)),length(dpdy(bedXZ)));
 let stoneDetail=(1.-smoothstep(.043,.18,bedSpan))*(1.-smoothstep(1.1,2.6,travel));
 ${cobblesWGSL}
 let grit=lakeNoise(bedXZ*6.8);
 let sand=mix(vec3f(.145,.13,.086),vec3f(.077,.087,.079),smoothstep(-.22,.24,ground.x));
 let focused=inlandCaustic(bedXZ,seconds*current,bedSpan)*beam*(1.-rough)*(1.-smoothstep(.38,2.2,travel));
 let bed=sand*cobbles*(1.17+ground.y*.58+.72*focused+fine*grit.x*.73*(1.-smoothstep(.6,2.5,travel)));
 `:`
 let travel=(.055+2.7*depth)/max(.53,-path.y);
 let gravel=lakeNoise((p.xz+path.xz*travel)*4.8);
 let bed=vec3f(.142,.132,.093)*(1.+ground.y*.58+fine*gravel.x*.76*(1.-smoothstep(.15,.82,depth)));
`}
 var body=riverBody(bed,travel,ground,rough,span);
 ${m78?`let shoal78=margin*smoothstep(-.24,.29,ground.y+.34*bar);
 let stones78=vec3f(.209,.168,.104)*(1.+.65*ground.x+.24*medium*bar);
 body*=mix(vec3f(1.),vec3f(.66,.86,.91),smoothstep(.38,1.,depth));
 body=mix(body,stones78,${integrated?'.28':'.61'}*shoal78*(1.-fresnel));`:''}
 let facing=clamp(dot(ray,sunlight),0.,1.);
 let gloss=mix(3250.,270.,rough)/(1.+3.*(1.-fine));
 let glitter=(pow(facing,gloss)*sqrt(gloss*.0011)+.12*pow(facing,gloss*.14))*
   max(0.,sunlight.y)*(.38+.62*fresnel)*beam;
 // A bright fixed lip gives way to broken, advected wakes. Residual
 // bubbles disperse over several metres downstream of each bar.
 let tails=clamp(.77*lip+.55*fall+.29*wake,0.,1.)*race;
 let energy=clamp(${rapids?'surge.w+.38*surge.z+':''}${integrated?'wash+':''}.08*race+.17*chute+.08*eddy*race+tails,0.,1.);
 // Fragment the advected filaments with the shorter spray field.
 // Taper the high frequencies before the foam itself fades away.
 // Let broken foam shear past the slower bulk flow on a shorter
 // cycle. Reuse the capillary backtrace to avoid a second reset beat.
 let spray=mix(lakeNoise(uvC*2.3),lakeNoise(uvD*2.3),.5+.5*cos(small*6.2831853));
 let sprayWeight=1.-smoothstep(.12,.48,span);
 let strands=tracer+.46*sprayWeight*spray;
 let foamField=riverFoam(strands,ripple,fine);
 let bubbles=foamField.x;
 let veil=.36+.64*foamField.y;
 ${rapids?`// Keep a submerged turquoise wash between patches of opaque foam.
 let aerated=surge.w*(.10+.26*foamField.y+.39*bubbles)+surge.z*.31*foamField.y;`:''}
 let froth=medium*clamp(${m78?'.17*shoal78*race*max(0.,wake-bar)*bubbles*veil+':''}${rapids?'aerated+':''}crest*(.18+.67*bubbles)+energy*bubbles*veil,0.,.95);
 // Narrow surface streaks follow converging flows without turning
 // the entire shoal white. Diffuse aeration gathers behind obstacles.
 let convergence=1.-smoothstep(.004,.053+.024*(1.-fine),abs(strands.y-.06));
 let runners=convergence*max(0.,tracer.x+.13)*(.026+.084*rough);
 let scatter=medium*current*(flowLight(tracer,ripple,fine,rough)+runners);
 // Preserve the light in the captured sky even in deep bank shadow.
 let diffuse=mix(vec3f(.27,.36,.43),vec3f(1.),beam);
 let clean=mix(body*diffuse,reflection,fresnel)+scatter*diffuse*vec3f(.58,.91,1.)+vec3f(1.,.89,.70)*glitter;
 let white=vec3f(.67,.77,.76)*(.94+fine*.30*ripple.y);
 let washLight=medium*energy*(1.-froth)*(.55+.45*veil);
 let rgb=mix(clean+vec3f(.018,.059,.057)*washLight*diffuse,white*diffuse,froth);
 let coverage=mix(.52,.985,depth)${m78?'+.38*shoal78':''}+.18*fresnel+.31*froth;
 return vec4f(rgb*shade,clamp(coverage,0.,1.)*smoothstep(0.,1.,edge*(1.+.24*ground.y)));
}
`;

export const reflectedCurrentWGSL=raumaCurrent(false);
export const integratedCurrentWGSL=raumaCurrent(true);
const rapidCurrentWGSL=raumaCurrent(true,true);
const currentFragment=(reflected,integrated,rapids,lit,shadows)=>varyings+(rapids?rapidVaryings:'')+(reflected?
 riverReflectionWGSL+(lit?raumaCurrent(true,rapids,true,shadows):rapids?rapidCurrentWGSL:integrated?integratedCurrentWGSL:reflectedCurrentWGSL):currentWGSL)+`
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
   fragmentInputs.velocity,fragmentInputs.grade,${reflected?'smoothstep(0.,3.5,bank),bank*2.4':'smoothstep(.1,3.5,bank),bank*.7'}${reflected&&integrated?',bank*3.':''}${rapids?',fragmentInputs.surge,fragmentInputs.waveTilt':''});
  let fade=${reflected?'1.-smoothstep(3200.,5500.,length(delta))':'(1.-smoothstep(1200.,2600.,length(delta)))*(1.-smoothstep(1470.,1590.,fragmentInputs.margin.y))'};
  fragmentOutputs.color=vec4f(water.rgb,water.a*fade*shore*smoothstep(.90,.994,fragmentInputs.upright));
 }`;

export function riverSurface(scene,state,integrated=scenery17(),rapids=false,regional=false){
 const field=state.current&&state.reflected&&integrated&&!regional&&skyForScene(scene);
 const lit=!!field?.ridge,shadows=lit&&scene.sceneryShadows;
 const sources={vertexSource:rapids?rapidVertex(regional):vertexSource(state.current),fragmentSource:regional?regionalFragment:state.current?currentFragment(state.reflected,integrated,rapids,lit,!!shadows):fragmentSource};
 const material=new ShaderMaterial('Bjorli channel water',scene,sources,{
  shaderLanguage:ShaderLanguage.WGSL,attributes:rapids?['position','uv','color','flowDirection','riverSlope',...(regional?['channelWidth','reachEnd','waterClearance']:[])]:['position','uv','normal',...(state.current?['flowDirection','riverSlope','waterClearance']:[])],
  uniforms:['world','viewProjection','eye','daylightDir','seconds'],needAlphaBlending:true
 });
 if(shadows)material.sceneryDepth=shadows;
 if(lit)bindInlandLight(material,field,shadows);
 const eye=Vector3.Zero(),sun=Vector3.Zero();
 return {material,update(){
  const e=state.eye,s=state.sunDirection;
  material.setVector3('eye',eye.set(e.x,e.y,e.z));
  material.setVector3('daylightDir',sun.set(s.x,s.y,s.z));
  if(state.reflected)bindRiverReflection(scene,material);
  material.setFloat('seconds',state.time);
 }};
}

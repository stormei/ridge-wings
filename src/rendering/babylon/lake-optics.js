import {capillaryWGSL,causticWGSL} from './inland-optics.js';
import {m77} from '../../scenery/bjorli/field-features.js';
import {valleyDaylight} from './soaring-daylight.js';
// ENLB optical approximation. Distances are in metres in the simulator frame.
// Packets are ordered from long wind streaks to small ripples. Frequencies
// are reciprocal noise-cell lengths along and across the wind, respectively.
export const lakeBands=[
 // along, across, drift m/s, directional spread radians, slope scale
 [.043,.014,2.3,.19,.92],
 [.17,.063,1.28,-.28,1.45],
 [.66,.29,.72,.43,2.35],
 [2.84,1.28,.37,-.54,2.75]
];
export const lakeAbsorption=[.46,.22,.255];
export const lakeIOR=1.333;
const f0=((lakeIOR-1)/(lakeIOR+1))**2;

function packet([along,across,speed,angle,gain],i){
 const axis='vec2f('+Math.cos(angle)+','+Math.sin(angle)+')';
 return `
  let dir${i}=${axis};
  let flow${i}=vec2f(dot(q,dir${i}),dot(q,vec2f(-dir${i}.y,dir${i}.x)));
  let band${i}=lakeNoise((flow${i}-vec2f(clockS*${speed},0.))*vec2f(${along},${across})+bend*${i+.65});
  let amp${i}=${gain}*(1.-smoothstep(.25,.96,footprint*${along}))*${i<2?'exposure':'ripples'};
  slopes+=amp${i}*(band${i}.x*dir${i}+band${i}.y*vec2f(-dir${i}.y,dir${i}.x)*.58);`;
}

// The local optical shelf extrapolates emergent terrain grade. This is
// an estimate, not surveyed bathymetry. Fade into the regional model well
// before the signed distance field saturates.
const shelf=`
  let steep=smoothstep(.035,.82,grade);
  let gradeDepth=.045+shoreM*mix(.105,.96,steep)*clamp(45./max(5.,uniforms.lakeControls.w),.6,1.6);
  let shelfMix=coverage*(1.-smoothstep(26.,44.,shoreM));
  let bedDepth=mix(regionalDepth,min(16.,gradeDepth*(1.+rock.x*.42)),shelfMix);
`;

// Rounded elliptical stones, mottled silt and intermittent breaking crests.
// Resolve at the refracted coordinate so the bed stays fixed as waves pass.
const shallows=`
  let resolved=shelfMix*(1.-smoothstep(.08,.64,bedSpan));
  let cells=bedUV*vec2f(1.45,2.1)+rock*.66;
  let seed=lakeHash(floor(cells));
  let radial=length(fract(cells)-.5-seed*.27);
  let cobble=1.-smoothstep(.08,.29+seed.x*.23,radial);
  let sunlightBed=inlandCaustic(bedUV,uniforms.waves.x,bedSpan)*sunlight*
    smoothstep(.2,4.,uniforms.windSpeed)*(1.-smoothstep(.45,3.2,bedDepth));
  let mineral=mix(vec3f(.108,.093,.062),vec3f(.116,.134,.141),steep);
  let boulder=mineral*(.61+seed.y*.43+cobble*.88+grain.x*.35);
  let silt=baseBottom*mix(vec3f(.79,.80,.62),vec3f(.94,1.06,1.14),steep);
  let bottom=mix(baseBottom,mix(silt,boulder,resolved*(.58+.36*steep)),shelfMix)*(1.+.76*sunlightBed);
  let runup=1.-smoothstep(.15,2.6,shoreM);
  let chop=smoothstep(3.,11.,uniforms.windSpeed)*lakeFetch(point.xz,vec2f(sin(uniforms.waves.y),cos(uniforms.waves.y)),shoreM);
  let crest=smoothstep(.52,.95,sin(shoreM*4.6+uniforms.waves.x*2.4+gravel.x*2.));
  let lace=smoothstep(-.22,.33,gravel.y+.64*grain.x);
  let froth=runup*resolved*chop*crest*(.19+.76*lace);
`;

function makeLakeOptics(detail,spectral=false){
 return `
${detail?capillaryWGSL+causticWGSL:''}
// Convert screen-space changes in distance to land to an XZ gradient.
// Positive derivative along wind indicates an upwind shore. A flat or
// unavailable field falls back to a neutral exposure.
fn lakeFetch(p:vec2f,down:vec2f,shoreM:f32)->f32{
  let dx=dpdx(p);
  let dy=dpdy(p);
  let det=dx.x*dy.y-dx.y*dy.x;
  let numerator=dpdx(shoreM)*vec2f(dy.y,-dy.x)+dpdy(shoreM)*vec2f(-dx.y,dx.x);
  let gradient=numerator*sign(det)/max(abs(det),.000001);
  let intoLake=clamp(dot(gradient,down),-1.,1.);
  let shelter=smoothstep(.05,.95,intoLake)*(1.-smoothstep(2.,88.,shoreM));
  return (1.-.74*shelter)*mix(.48,1.,smoothstep(0.,45.,shoreM));
}

fn lakeNormal(point:vec3f,distanceM:f32,shoreM:f32)->vec3f{
  // The renderer supplies negative meteorological bearing. Downwind
  // points south (+z) for wind from north and west (-x) for wind from east.
  let down=vec2f(sin(uniforms.waves.y),cos(uniforms.waves.y));
  let crossDir=vec2f(-down.y,down.x);
  let p=point.xz/max(.35,uniforms.waves.w);
  let q=vec2f(dot(p,down),dot(p,crossDir));
  let footprint=max(length(dpdx(q)),length(dpdy(q)));
  let clockS=uniforms.waves.x;
  let speed=clamp(uniforms.windSpeed,0.,24.);
  let gust=lakeNoise(q*vec2f(.0026,.008)-vec2f(clockS*.009,0.));
  let bend=lakeNoise(q*.033+gust*.48);
  let exposure=lakeFetch(point.xz,down,shoreM)*
    clamp(.92+gust.x*1.35+bend.y*.42,.23,1.62);
  let ripples=exposure*uniforms.lakeControls.x*smoothstep(.15,3.,speed);
  var slopes=vec2f(0.);
  ${lakeBands.map(packet).join('')}
  let fade=1.-smoothstep(3800.,19000.,distanceM);
  let scale=uniforms.waves.z*uniforms.lakeControls.z*fade*smoothstep(0.,1.9,speed);
  ${spectral?`
  // Waves develop where both the lake width and upwind path allow.
  // Preserve the M17 bank ripples, including on narrow ponds.
  let st=((point.xz-uniforms.hydroFrame.xy)*vec2f(uniforms.hydroFrame.z,1.)-uniforms.shoreWindow.xy)*uniforms.shoreWindow.z;
  let edge=.5-max(abs(st.x-.5),abs(st.y-.5));
  let known=smoothstep(0.,.09,edge)*uniforms.shoreWindow.w;
  let room=mix(.38,smoothstep(12.,90.,shoreM),known);
  let reach=mix(.5,openFetch(point.xz,down),known);
  let influence=room*smoothstep(.04,.68,reach);
  let smallWave=moments(chop,chopSampler,q/16.).xy;
  let longWave=moments(swell,swellSampler,q/60.+vec2f(.37,.13)).xy;
  let windGain=smoothstep(.25,3.5,speed)*min(1.5,sqrt(speed/3.5));
  // Short lake fetch limits long swell. Low wind leaves connected
  // mirror patches between the gusts instead of one uniform chop.
  let cap=inlandRipples(q,clockS,bend,footprint)*ripples*fade;
  let slick=smoothstep(-.39,.28,gust.y+.34*bend.x);
  let fft=(smallWave*uniforms.lakeControls.x*.74+longWave*uniforms.lakeCoarse*.71);
  let waterTilt=mix(slopes*scale,-fft*sqrt(exposure*reach)*fade*windGain,influence*.88);
  let packets=waterTilt*mix(.39,1.04,slick)+cap*(.31+.65*slick);
  let tilt=(down*packets.x+crossDir*packets.y)/sqrt(1.+12.*dot(packets,packets));`:
  'let tilt=(down*slopes.x+crossDir*slopes.y)*scale;'}
  return normalize(vec3f(tilt.x,1.,tilt.y));
}

fn lakeRadiance(point:vec3f,n:vec3f,view:vec3f,shoreM:f32,reflection:vec3f,sunlight:f32${detail?',coverage:f32,grade:f32':''})->vec3f{
  let footprint=max(length(dpdx(point.xz)),length(dpdy(point.xz)));
  let path=refract(-view,n,${1/lakeIOR});
  // Vary the grade across a cove. Saturate the bank effect before the
  // distance field runs out, including at the maximum shore-width setting.
  let cove=lakeNoise(point.xz*.0038);
  let rock=lakeNoise(point.xz*.034+cove*.52);
  let shelfWidth=clamp(uniforms.lakeControls.w*(.82+.85*cove.x+.46*rock.y),5.,126.);
  let bank=clamp(shoreM/shelfWidth,0.,1.);
  let regionalDepth=.08+bank*(8.+5.*bank+rock.x*3.);
  ${detail?shelf:'let bedDepth=regionalDepth;'}
  // Fade bottom detail using the actual refracted footprint. Oblique,
  // rough surfaces can spread one pixel over many stones.
  let travel=bedDepth/max(.55,-path.y);
  let bedUV=point.xz+path.xz*travel;
  let bedSpan=max(length(dpdx(bedUV)),length(dpdy(bedUV)));
  let gravel=lakeNoise(bedUV*.67+rock*.8)*(1.-smoothstep(.28,1.8,bedSpan));
  let grain=lakeNoise(bedUV*6.4+gravel)*(1.-smoothstep(.045,.21,bedSpan));
  let baseBottom=mix(vec3f(.082,.092,.066),vec3f(.176,.154,.109),rock.y+.5)*
    max(.24,1.+gravel.x*.76+grain.y*.94);
  ${detail?shallows:'let bottom=baseBottom;'}
  let extinction=vec3f(${lakeAbsorption.join(',')})*uniforms.lakeControls.y;
  // A low sun takes a longer refracted path down to the bed. Diffuse
  // light retains the vertical approximation under heavy cloud.
  let solar=refract(-uniforms.sun,vec3f(0.,1.,0.),${1/lakeIOR});
  let depth=bedDepth*mix(1.,1./max(.65,-solar.y),clamp(sunlight,0.,1.));
  let through=exp(-extinction*(depth+travel));
  let deep=mix(vec3f(.005,.020,.018),vec3f(.009,.040,.048),smoothstep(420.,1460.,point.y+uniforms.hydroFrame.w));
  let sediment=mix(vec3f(.82,.88,.95),vec3f(1.2,1.18,1.05),cove.y+.5);
  var body=mix(deep*sediment,bottom,through)*uniforms.light.y*(.44+.56*sunlight);
  ${m77?`let bank77=(1.-smoothstep(.15,2.7,bedDepth))*through;
  body*=mix(vec3f(1.),vec3f(.88,1.09,1.06)*(1.+.31*gravel.x),bank77);`:''}
  ${detail?`
  let swath=lakeNoise(point.xz*.012+rock*.27);
  let sedimentTone=mix(vec3f(.86,1.03,.93),vec3f(1.23,.97,.76),smoothstep(-.45,.46,cove.x+.43*swath.x));
  body*=sedimentTone*(.94+.27*swath.y);
  body*=.68+.32*smoothstep(0.,2.7,shoreM);`:''}
  let nv=clamp(dot(n,view),0.,1.);
  let rough=clamp(uniforms.windSpeed*.055*uniforms.lakeControls.z,0.,1.)*
    ${m77?'mix(.23,1.,smoothstep(0.,22.+14.*cove.x,shoreM))':'mix(.35,1.,smoothstep(0.,18.,shoreM))'};
  let fresnel=${f0}+(1.-${f0})*pow(1.-nv,5.);
  // Retain normal-incidence reflection. Roughness distributes grazing
  // energy over a wider range instead of darkening the entire lake.
  let reflectedWeight=clamp(fresnel*(1.-rough*.18*(1.-nv))*uniforms.light.z,0.,1.);
  // Broaden and lower the reflected sun as subpixel waves disappear.
  let unresolved=smoothstep(.18,5.,footprint);
  let variance=rough*rough*${m77?'(.00041+unresolved*.00164)*(.94+.24*cove.y)':'(.00028+unresolved*.00135)'};
  let glintPower=1./(.00003125+variance);
  let facing=clamp(dot(reflect(-view,n),uniforms.sun),0.,1.);
  ${detail?`
  // Broader lobe from small facets within one pixel. A much narrower
  // solar highlight survives where the slope itself is still resolved.
  let sunCore=pow(facing,glintPower)*sqrt(glintPower*.0015);
  let skirtPower=1./(.00017+variance*4.8+.004*rough*rough);
  let sunSkirt=pow(facing,skirtPower)*sqrt(skirtPower*.0015);
  let glint=(.86*sunCore+.41*sunSkirt)*uniforms.light.w*`:
  'let glint=pow(facing,glintPower)*sqrt(glintPower*.0015)*uniforms.light.w*'}
    (.23+.77*sqrt(fresnel))*smoothstep(0.,.035,dot(n,uniforms.sun))*
    sunlight*smoothstep(0.,.09,uniforms.sun.y);
  ${valleyDaylight?`// Water-level sky and terrain are already present in the mirror.
  // Correct the dull return of the downsampled far reflection only.
  let sheen=unresolved*uniforms.light.x*(1.-.54*rough);
  let reflectedLight=reflection*(1.+sheen*(.34+.36*sunlight));
  let surfaceLight=mix(body,reflectedLight,reflectedWeight)`:
  'let surfaceLight=mix(body,reflection,reflectedWeight)'}+vec3f(1.,.90,.74)*glint;
  return ${detail?'mix(surfaceLight,vec3f(.57,.64,.61)*(.35+.65*sunlight),froth)':'surfaceLight'}*uniforms.light.x;
}
`;
}
export const lakeOpticsWGSL=makeLakeOptics(false);
export const detailedLakeWGSL=makeLakeOptics(true);
export const spectralLakeWGSL=makeLakeOptics(true,true);

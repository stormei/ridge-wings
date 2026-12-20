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

export const lakeOpticsWGSL=`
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
  let exposure=mix(.28,1.,smoothstep(0.,45.,shoreM))*
    clamp(.92+gust.x*1.35+bend.y*.42,.23,1.62);
  let ripples=exposure*uniforms.lakeControls.x*smoothstep(.15,3.,speed);
  var slopes=vec2f(0.);
  ${lakeBands.map(packet).join('')}
  let fade=1.-smoothstep(3800.,19000.,distanceM);
  let scale=uniforms.waves.z*uniforms.lakeControls.z*fade*
    mix(.11,1.,smoothstep(0.,1.9,speed));
  let tilt=(down*slopes.x+crossDir*slopes.y)*scale;
  return normalize(vec3f(tilt.x,1.,tilt.y));
}

fn lakeRadiance(point:vec3f,n:vec3f,view:vec3f,shoreM:f32,reflection:vec3f,sunlight:f32)->vec3f{
  let footprint=max(length(dpdx(point.xz)),length(dpdy(point.xz)));
  let path=refract(-view,n,${1/lakeIOR});
  let rock=lakeNoise(point.xz*.034);
  let depth=.15+clamp(shoreM/max(5.,uniforms.lakeControls.w),0.,1.)*(13.+rock.x*4.);
  let travel=depth/max(.55,-path.y);
  let bedUV=point.xz+path.xz*travel;
  let gravel=lakeNoise(bedUV*.67+rock*.8)*(1.-smoothstep(.28,1.8,footprint));
  let grain=lakeNoise(bedUV*6.4+gravel)*(1.-smoothstep(.045,.21,footprint));
  let bottom=mix(vec3f(.082,.092,.066),vec3f(.176,.154,.109),rock.y+.5)*
    max(.24,1.+gravel.x*.76+grain.y*.94);
  let extinction=vec3f(${lakeAbsorption.join(',')})*uniforms.lakeControls.y;
  let through=exp(-extinction*(depth+travel));
  let deep=mix(vec3f(.005,.020,.018),vec3f(.009,.040,.048),smoothstep(420.,1460.,point.y+583.));
  let body=mix(deep,bottom,through)*uniforms.light.y*(.44+.56*sunlight);
  let nv=clamp(dot(n,view),0.,1.);
  let rough=clamp(uniforms.windSpeed*.055*uniforms.lakeControls.z,0.,1.);
  let fresnel=${f0}+(1.-${f0})*pow(1.-nv,5.);
  let reflectedWeight=clamp(fresnel*(1.-rough*.18)*uniforms.light.z,0.,1.);
  // Broaden and lower the reflected sun as subpixel waves disappear.
  let glintPower=mix(32000.,680.,clamp(rough*.58+smoothstep(.18,5.,footprint)*.42,0.,1.));
  let facing=clamp(dot(reflect(-view,n),uniforms.sun),0.,1.);
  let glint=pow(facing,glintPower)*sqrt(glintPower*.0015)*uniforms.light.w*
    sunlight*smoothstep(0.,.09,uniforms.sun.y);
  return (mix(body,reflection,reflectedWeight)+vec3f(1.,.90,.74)*glint)*uniforms.light.x;
}
`;

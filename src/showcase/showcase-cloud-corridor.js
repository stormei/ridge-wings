// A fixed clearing in the cloud field, not a bubble following the camera.
// Coordinates are ECEF X/Z, identical to local X/Z for our translated frame.
export function addShowcaseCloudCorridor(source){
 const hook='density = saturate(density * densityScales * getLayerDensity(weather.heightFraction));';
 if(!source.includes(hook))throw Error('Cloud density hook changed');
 const weatherHook='  return weather;';
 const signature='WeatherSample sampleWeather(const vec2 uv,';
 if(!source.includes(weatherHook)||!source.includes(signature))throw Error('Cloud weather hook changed');
 source=source.replace(signature,`
 // Ellipsoidal envelopes place the towers. Native 3D shape and detail
 // textures erode their surfaces later, in the ordinary volume march.
 float sunlitLobe(vec3 p,vec3 center,vec3 radii){
  vec3 d=(p-center)/radii;
  return 1.-smoothstep(.19,1.12,dot(d,d));
 }
 WeatherSample sampleWeather(const vec2 passPosition, const vec2 uv,`)
  .replaceAll('sampleWeather(uv, height, mipLevel)','sampleWeather(position.xz, uv, height, mipLevel)')
  .replace(weatherHook,`
 if(cloudDeckActive>.5){
  vec2 delta=passPosition-cloudBankTrack.xy;
  vec2 p=vec2(dot(delta,vec2(-cloudBankTrack.w,cloudBankTrack.z)),dot(delta,cloudBankTrack.zw));
  float h=height-minLayerHeights.r;
  // Long sheared banks with open lanes. The outer edge curls at several
  // scales and changes through the depth of the volume.
  float eddy=textureLod(shapeTexture,vec3(p*.0021,h*.004),0.).r;
  float tendril=textureLod(shapeDetailTexture,vec3(p*.006,h*.011),0.).r;
  float bend=29.*sin(p.y*.006)+14.*sin(p.y*.015+.6)+58.*(eddy-.5);
  float across=abs(mod(p.x+bend+117.+230.,460.)-230.);
  float bank=1.-smoothstep(100.,160.,across+23.*(tendril-.5));
  float crown=44.+18.*eddy+8.*tendril;
  weather.density.r=bank*(1.-smoothstep(crown-18.,crown,h))*smoothstep(0.,12.,h);
 }
 if(dot(valleyField.zw,valleyField.zw)>.5){
  vec2 delta=passPosition-valleyField.xy;
  vec2 axis=valleyField.zw;
  vec3 p=vec3(dot(delta,vec2(-axis.y,axis.x)),dot(delta,axis),height-minLayerHeights.r);
  float field=1.-smoothstep(1.,1.45,length((p.xy-vec2(1600.,900.))/vec2(5200.,6800.)));
  if(field>0.){
   // One broad base feeds an offset turret. A lower, sheared bank sits
   // farther down-valley across a clear slot. Sample the same field on shadow rays.
   float noise=textureLod(shapeTexture,p*.00085,0.).r;
   float fringe=textureLod(shapeDetailTexture,p*.0023,0.).r;
   vec3 q=p+vec3(340.,205.,170.)*(noise-.5);
   q.x-=.22*q.z;
   float tower=max(sunlitLobe(q,vec3(0.,0.,220.),vec3(1130.,830.,370.)),
                   sunlitLobe(q,vec3(-180.,120.,685.),vec3(620.,590.,920.)));
   vec3 bank=q-vec3(3750.,2700.,245.);
   bank.y-=bank.x*.38;
   float ragged=sunlitLobe(bank,vec3(0.),vec3(1520.,540.,285.));
   ragged*=smoothstep(.25,.72,noise*.55+fringe*.45);
   float base=smoothstep(0.,105.,p.z+65.*(noise-.5));
   weather.density.r=mix(weather.density.r,base*max(tower,ragged),field);
  }
 }
 if(dot(sunlitPass.zw,sunlitPass.zw)>.5){
  vec2 delta=passPosition-sunlitPass.xy;
  vec2 course=sunlitPass.zw;
  // Metres right of track, ahead of entry, and above the condensation base.
  vec3 p=vec3(dot(delta,vec2(-course.y,course.x)),dot(delta,course),height-minLayerHeights.r);
  p.x*=sunlitSide;
  float area=1.-smoothstep(1600.,2500.,length(p.xy-vec2(0.,1000.)));
  if(area>0.){
   // Distort all lobes in the same continuous 3D field so the boundaries
   // billow and join as the aircraft passes, including on shadow rays.
   vec3 uvw=p*.00135;
   vec3 billow=vec3(textureLod(shapeTexture,uvw,0.).r,
                    textureLod(shapeTexture,uvw+vec3(.31,.57,.19),0.).r,
                    textureLod(shapeTexture,uvw+vec3(.74,.16,.43),0.).r);
   float h=p.z;
   float fringe=textureLod(shapeDetailTexture,p*.0028,0.).r;
   // Upper lobes lean downwind. Keep a common lifting condensation level,
   // with a shallow, irregular transition into the denser cloud body.
   p.y-=max(0.,h)*.18;
   p+=(billow-.5)*225.;
   float base=smoothstep(0.,85.,h-28.-58.*billow.x);
   // One sloping cauliflower crown on a broad, uneven base. The far
   // shoulder is lower, leaving sky between it and the developing turret.
   float towers=sunlitLobe(p,vec3(790.,1370.,180.),vec3(530.,650.,270.));
   towers=max(towers,sunlitLobe(p,vec3(830.,1440.,390.),vec3(360.,415.,390.)));
   towers=max(towers,sunlitLobe(p,vec3(835.,1530.,665.),vec3(245.,265.,330.)));
   towers=max(towers,sunlitLobe(p,vec3(675.,1390.,525.),vec3(190.,230.,235.)));
   towers=max(towers,sunlitLobe(p,vec3(600.,1120.,310.),vec3(200.,245.,215.)));
   towers=max(towers,sunlitLobe(p,vec3(1160.,1650.,240.),vec3(350.,415.,280.)));
   float rim=1.-smoothstep(.12,.78,towers);
   float density=max(0.,towers-(1.-fringe)*rim*.26)*base;
   weather.density.r=mix(weather.density.r,density*(.91+.09*billow.y),area);
  }
 }
 `+weatherHook);
 return source.replace('precision highp float;','precision highp float;\nuniform vec4 cloudBankTrack;\nuniform float cloudDeckActive;\nuniform vec4 valleyField;\nuniform vec4 sunlitPass;\nuniform float sunlitSide;\nuniform vec4 showcaseCorridor;\nuniform vec2 showcaseCorridorAxis;').replace(hook,hook+`
 if(showcaseCorridor.z>0.){
  vec2 delta=position.xz-showcaseCorridor.xy;
  vec2 across=vec2(-showcaseCorridorAxis.y,showcaseCorridorAxis.x);
  float side=dot(delta,across),along=dot(delta,showcaseCorridorAxis);
  // Uneven, softly feathered sides retain the native cumulus erosion.
  side+=45.*sin(along*.003)+22.*sin(along*.007+1.7);
  float edge=length(vec2(side/showcaseCorridor.z,along/showcaseCorridor.w));
  density*=mix(.00001,1.,smoothstep(.72,1.55,edge));
 }
 `);
}

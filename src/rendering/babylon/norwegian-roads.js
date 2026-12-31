// U is chainage in metres. Each material has its own 2-unit band of V.
// Filter line paint analytically so it fades into the asphalt at altitude.
export const roadVertex={
 CUSTOM_VERTEX_DEFINITIONS:`
  #ifndef UV1
  attribute uv: vec2f;
  #endif
  varying carriageway: vec2f; varying streetPoint: vec2f;`,
 CUSTOM_VERTEX_MAIN_BEGIN:'vertexOutputs.carriageway=vertexInputs.uv;vertexOutputs.streetPoint=vertexInputs.position.xz;'
};
export const roadFragment={
 CUSTOM_FRAGMENT_DEFINITIONS:`varying carriageway: vec2f; varying streetPoint: vec2f;
  fn streetHash(p:vec2f)->f32{
   var a=fract(p.xyx*vec3f(.1031,.103,.0973));
   a+=dot(a,a.yzx+33.33);
   return fract((a.x+a.y)*a.z);
  }
  fn streetNoise(p:vec2f)->f32{
   let i=floor(p);
   let t=smoothstep(vec2f(0.),vec2f(1.),fract(p));
   return mix(mix(streetHash(i),streetHash(i+vec2f(1.,0.)),t.x),
     mix(streetHash(i+vec2f(0.,1.)),streetHash(i+1.),t.x),t.y);
  }`,
 CUSTOM_FRAGMENT_BEFORE_LIGHTS:`
  let pathUV=fragmentInputs.carriageway;
  let kind=round(pathUV.y*.5);
  let crossRoad=abs(pathUV.y-kind*2.);
  let footprint=max(fwidth(pathUV),vec2f(.001));
  let aa=min(.18,footprint.y*.55);
  let grain=fract(52.982*fract(dot(floor(pathUV*vec2f(8.,25.)),vec2f(.06711,.00584))));
  let verge=smoothstep(.86,.995,crossRoad);
  let rut=exp(-pow(abs(crossRoad-.28)*12.,2.))+exp(-pow(abs(crossRoad-.67)*12.,2.));
  var base=vec3f(.072,.075,.077)*(1.-.13*rut);
  if(kind==1.){base=vec3f(.31,.262,.192)*(1.+.14*rut);}
  base=mix(base,vec3f(.171,.146,.110),verge);
  base*=1.+(grain-.5)*.26*(1.-smoothstep(.08,.5,footprint.x));
  let painted=1.-smoothstep(.035,.36,footprint.y);
  let dash=1.-smoothstep(1.35,1.65,abs(fract(pathUV.x/9.)-.5)*9.);
  let edgeLine=(1.-smoothstep(.013,.013+aa,abs(crossRoad-.813)))*.03/(.03+aa);
  let divider=(1.-smoothstep(.015,.015+aa,crossRoad))*.034/(.034+aa);
  if(kind>=2.&&kind<=4.){
   base=mix(base,vec3f(.90,.88,.79),edgeLine*painted*select(1.,dash,kind==2.));
  }
  if(kind==3.){
   base=mix(base,vec3f(1.,.47,.005),divider*dash*painted);
  }
  // Grain follows the map at joins. Wheel wear follows the route.
  let metre=fragmentInputs.streetPoint;
  let worldPixel=max(length(dpdx(metre)),length(dpdy(metre)));
  if(worldPixel<4.){
   let closeGrain=1.-smoothstep(.035,.16,worldPixel);
   let chips=(streetHash(floor(metre*23.))-.5)*closeGrain;
   let soilTone=streetNoise(metre*.31);
   let dust=streetNoise(metre*1.65+vec2f(7.,3.));
   let ageTone=streetNoise(metre*.094+soilTone*.27);
   let scuff=streetNoise(vec2f(pathUV.x*.086,pathUV.y*5.));
   let shoulder=smoothstep(.77,.998,crossRoad+.19*(dust-.5)+.13*(soilTone-.5));
   let tired=clamp(.92-.48*dust+.44*chips+.35*(ageTone-.5),.21,1.);
   // Main roads have two lanes. Narrow drives have just one wheel pair.
   let localWear=1.-smoothstep(.07,.28,abs(crossRoad-.46+.1*(scuff-.5)));
   let rubber=select(localWear,rut,kind>=2.&&kind<=4.);
   let aggregate=.75+.30*soilTone+.18*dust+.38*chips;
   let repair=smoothstep(.61,.72,ageTone+.13*(soilTone-.5));
   let paving=mix(vec3f(.061,.058,.053),vec3f(.092,.086,.077),ageTone);
   var worn=paving*(1.-rubber*(.05+.12*scuff)-.24*repair)*aggregate;
   let screenings=mix(vec3f(.069,.056,.042),vec3f(.164,.139,.105),.46*dust+.54*soilTone);
   if(kind==1.||kind==5.){
    let spine=1.-smoothstep(.02,.35,crossRoad);
    let loose=select(.24+.41*ageTone,1.,kind==1.);
    let gravel=screenings*(1.+.31*localWear-.12*spine)*aggregate;
    worn=mix(worn,gravel,loose);
    worn=mix(worn,vec3f(.045,.062,.022),spine*scuff*.74*step(.95,loose));
   }
   worn=mix(worn,screenings*aggregate,shoulder);
   if(kind>=2.&&kind<=4.){
    let line=edgeLine*painted*select(1.,dash,kind==2.);
    worn=mix(worn,vec3f(.78,.74,.61),line*tired);
    if(kind==3.){worn=mix(worn,vec3f(.97,.52,.026),divider*dash*painted*tired);}
   }
   base=mix(base,worn,(1.-smoothstep(1.,4.,worldPixel)));
  }
  surfaceAlbedo=base;`
};

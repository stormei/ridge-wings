// U is chainage in metres. Each material has its own 2-unit band of V.
// Filter line paint analytically so it fades into the asphalt at altitude.
export const roadVertex={
 CUSTOM_VERTEX_DEFINITIONS:`
  #ifndef UV1
  attribute uv: vec2f;
  #endif
  varying carriageway: vec2f; varying streetPoint: vec2f;`,
 CUSTOM_VERTEX_MAIN_BEGIN:'vertexOutputs.carriageway=vertexInputs.uv;vertexOutputs.streetPoint=vertexInputs.position.xz;',
 // Keep the road-space profile intact for markings. Orient the shared
 // Gravel Floor 02 scan in site metres so it crosses route joins intact.
 CUSTOM_VERTEX_UPDATE_POSITION:`
  #ifdef ALBEDO
   uvUpdated=vertexInputs.position.xz*.5;
  #endif`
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
  let verge=smoothstep(.86,.995,crossRoad);
  let rut=exp(-pow(abs(crossRoad-.28)*12.,2.))+exp(-pow(abs(crossRoad-.67)*12.,2.));
  var base=vec3f(.072,.075,.077)*(1.-.13*rut);
  if(kind==1.){base=vec3f(.31,.262,.192)*(1.+.14*rut);}
  base=mix(base,vec3f(.171,.146,.110),verge);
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
  let streetDx=dpdx(metre);
  let streetDy=dpdy(metre);
  let worldPixel=max(length(streetDx),length(streetDy));
  var streetRoughness=.94;
  // Linear scan residual around the filtered gravel mean. The scan
  // lacks a height channel. Limit inferred aggregate slopes at grazing
  // angles and let the mip chain remove them as the footprint grows.
  #ifdef ALBEDO
   let stones=clamp(dot(surfaceAlbedo,vec3f(.2126,.7152,.0722))-.40,-.29,.31);
  #else
   let stones=0.;
  #endif
  let roadDet=streetDx.x*streetDy.y-streetDy.x*streetDx.y;
  let stoneGradient=vec2f(streetDy.y,-streetDy.x)*dpdx(stones)+vec2f(-streetDx.y,streetDx.x)*dpdy(stones);
  let gritSlope=stoneGradient*sign(roadDet)/max(abs(roadDet),.00001);
  if(worldPixel<4.){
   let closeGrain=1.-smoothstep(.045,.24,worldPixel);
   let chips=stones*(1.-smoothstep(.22,1.,worldPixel));
   let soilTone=streetNoise(metre*.31);
   let dust=streetNoise(metre*1.65+vec2f(7.,3.));
   let ageTone=streetNoise(metre*.094+soilTone*.27);
   let scuff=streetNoise(vec2f(pathUV.x*.086,pathUV.y*5.));
   let marked=kind>=2.&&kind<=4.;
   let spill=crossRoad+.17*(dust-.5)+.18*(soilTone-.5)+.23*chips;
   let shoulder=smoothstep(select(.64,.82,marked),.985,spill);
   let tired=clamp(.92-.48*dust+.75*chips+.35*(ageTone-.5),.21,1.);
   // Main roads have two lanes. Narrow drives have just one wheel pair.
   let localWear=1.-smoothstep(.07,.28,abs(crossRoad-.46+.1*(scuff-.5)));
   let rubber=select(localWear,rut,marked);
   let aggregate=.75+.30*soilTone+.18*dust;
   let repair=smoothstep(.61,.72,ageTone+.13*(soilTone-.5));
   let paving=mix(vec3f(.061,.058,.053),vec3f(.092,.086,.077),ageTone);
   var worn=paving*(1.-rubber*(.09+.17*scuff)-.28*repair)*aggregate*(1.+.69*chips);
   let screenings=mix(vec3f(.078,.061,.041),vec3f(.235,.211,.177),.46*dust+.54*soilTone)
     *aggregate*(1.+1.82*chips);
   var loose=0.;
   if(kind==1.||kind==5.){
    let spine=1.-smoothstep(.04,.34,crossRoad+.14*(dust-.5));
    loose=select(.24+.41*ageTone,1.,kind==1.);
    let gravel=screenings*(1.+.36*localWear-.17*spine);
    worn=mix(worn,gravel,loose);
    let growth=smoothstep(.38,.72,.53*scuff+.47*ageTone);
    worn=mix(worn,vec3f(.048,.067,.024)*aggregate,spine*growth*.88*step(.95,loose));
   }
   // Fine aggregate collects on the edges. Fade into broken turf on
   // unmarked lanes while keeping the striped carriageway clear.
   let fringe=smoothstep(.88,1.08,spill)*smoothstep(.28,.75,ageTone)*select(.83,.38,marked);
   worn=mix(worn,mix(screenings,vec3f(.071,.080,.033)*aggregate,fringe),shoulder);
   let unsealed=max(loose,shoulder);
   let polish=(1.-unsealed)*rubber*(.6+.4*scuff);
   streetRoughness=mix(.94,clamp(.84+.12*unsealed-.17*polish-.08*repair-.19*chips,.56,.99),
      1.-smoothstep(.35,1.55,worldPixel));
   let tilt=clamp(gritSlope*(.0015+.007*unsealed),vec2f(-.11),vec2f(.11))*closeGrain;
   normalW=normalize(normalW-vec3f(tilt.x,0.,tilt.y));
   if(marked){
    let line=edgeLine*painted*select(1.,dash,kind==2.);
    worn=mix(worn,vec3f(.78,.74,.61),line*tired);
    if(kind==3.){worn=mix(worn,vec3f(.97,.52,.026),divider*dash*painted*tired);}
   }
   base=mix(base,worn,(1.-smoothstep(1.,4.,worldPixel)));
  }
  surfaceAlbedo=base;`,
 '!var roughness: f32=reflectivityOut\\.roughness;':`
  var roughness: f32=streetRoughness;
  microSurface=1.-roughness;`
};

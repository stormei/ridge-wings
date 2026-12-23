// U is chainage in metres. Each material has its own 2-unit band of V.
// Filter line paint analytically so it fades into the asphalt at altitude.
export const roadVertex={
 CUSTOM_VERTEX_DEFINITIONS:`
  #ifndef UV1
  attribute uv: vec2f;
  #endif
  varying carriageway: vec2f;`,
 CUSTOM_VERTEX_MAIN_BEGIN:'vertexOutputs.carriageway=vertexInputs.uv;'
};
export const roadFragment={
 CUSTOM_FRAGMENT_DEFINITIONS:'varying carriageway: vec2f;',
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
  if(kind>=2.){
   base=mix(base,vec3f(.90,.88,.79),edgeLine*painted*select(1.,dash,kind==2.));
  }
  if(kind==3.){
   base=mix(base,vec3f(1.,.47,.005),divider*dash*painted);
  }
  surfaceAlbedo=base;`
};

// Shared with the Norwegian vertex stage. Derivatives are evaluated before
// any material-specific masking to keep distant roofs and windows stable.
export const urbanFragment={
 CUSTOM_FRAGMENT_DEFINITIONS:`
  varying rwWall: vec4f;
  varying rwCover: vec3f;
  varying rwEave: vec2f;
  var roofMap0Sampler:sampler; var roofMap0:texture_2d<f32>;
  var roofMap1Sampler:sampler; var roofMap1:texture_2d<f32>;`,
 CUSTOM_FRAGMENT_BEFORE_LIGHTS:`
  let wall=fragmentInputs.rwWall;
  let cover=fragmentInputs.rwCover;
  let eave=fragmentInputs.rwEave;
  var slateUV=cover.xy/vec2f(.32,.24);
  slateUV.x+=fract(floor(slateUV.y)*.5)*.5;
  let aa=max(fwidth(slateUV),vec2f(.001));
  let cell=fract(slateUV);
  let seam=2.-smoothstep(.025,.025+aa.x,cell.x)-smoothstep(.04,.04+aa.y,cell.y);
  let tile=fract(sin(dot(floor(slateUV),vec2f(127.1,311.7)))*43758.5453);
  let isRoof=step(.5,cover.z);
  let slate=isRoof*(1.-step(2.5,cover.z))*(1.-smoothstep(.15,.65,max(aa.x,aa.y)));
  surfaceAlbedo*=mix(1.,.94+tile*.12-min(seam,1.)*.16,slate);
  let metric=cover.xy;
  let weathering=sin(metric.x*.43+sin(metric.y*.31)+eave.y*19.)*sin(metric.y*.61+metric.x*.12);
  let macroFilter=1.-smoothstep(2.,9.,max(length(dpdx(metric)),length(dpdy(metric))));
  surfaceAlbedo*=1.+isRoof*weathering*.055*macroFilter;
  let panelUV=metric.x/select(.55,1.4,cover.z>3.5);
  let pa=max(fwidth(panelUV),.001);
  let panelSeam=1.-smoothstep(.015,.015+pa,abs(fract(panelUV)-.5));
  surfaceAlbedo*=1.-step(2.5,cover.z)*panelSeam*.12*(1.-smoothstep(.15,.8,pa));

  let fa=max(fwidth(wall.xy),vec2f(.001));
  let isWall=step(.5,wall.z);
  let opening=(1.-smoothstep(.12,.4,max(fa.x,fa.y)))*isWall*(1.-smoothstep(wall.w-.06,wall.w+.02,wall.y));
  let offset=abs(fract(wall.xy-vec2f(0.,.12))-.5);
  var size=mix(vec2f(.15,.19),vec2f(.23,.25),eave.y);
  if(wall.z>1.5){size=vec2f(.12,.13);}
  if(wall.z>2.5){size=vec2f(.33,.13);}
  let street=step(3.5,wall.z)*(1.-step(1.,wall.y));
  if(wall.z>3.5){size=mix(vec2f(.32,.28),vec2f(.43,.36),street);}
  let panes=1.-smoothstep(size-fa,size+fa,offset);
  let frames=1.-smoothstep(size+.025-fa,size+.025+fa,offset);
  let glazing=panes.x*panes.y*opening;
  surfaceAlbedo=mix(surfaceAlbedo,vec3f(.64,.65,.62),frames.x*frames.y*opening*.65);
  let room=fract(sin(dot(floor(wall.xy),vec2f(21.7,53.1))+eave.y*71.)*43758.54);
  let pane=mix(vec3f(.028,.045,.054),vec3f(.17,.21,.23),room*.65+offset.y*.4);
  surfaceAlbedo=mix(surfaceAlbedo,mix(pane,vec3f(.28,.27,.23),step(.82,room)*.6),glazing*.9);
  surfaceAlbedo=mix(surfaceAlbedo,vec3f(.32,.34,.34),street*glazing*(1.-smoothstep(.013,.013+fa.x,offset.x)));
  surfaceAlbedo*=1.-isWall*((1.-smoothstep(0.,.26,max(wall.y,0.)))*.28+exp(-max(eave.x,0.)*3.)*.22);
  let boardUV=wall.y*17.;
  let ba=max(fwidth(boardUV),.001);
  let board=1.-smoothstep(.02,.02+ba,fract(boardUV));
  surfaceAlbedo*=1.-board*.09*(1.-smoothstep(.15,.7,ba))*isWall*(1.-step(2.5,wall.z));
  // North-up imagery, coarse then near. Protect explicitly painted roofs.
  ${[0,1].map(i=>`{
    let rect=uniforms.roofRect${i};
    let coord=(fragmentInputs.vPositionW.xz-rect.xy)*rect.zw;
    let edge=min(coord,1.-coord);
    let photo=textureSample(roofMap${i},roofMap${i}Sampler,vec2f(coord.x,1.-coord.y));
    surfaceAlbedo=mix(surfaceAlbedo,photo.rgb,isRoof*(1.-step(5.,cover.z))*photo.a*smoothstep(.01,.065,min(edge.x,edge.y)));
  }`).join('\n')}`,
 '!var roughness: f32=reflectivityOut\\.roughness;':`
  var roughness: f32=reflectivityOut.roughness;
  roughness=mix(roughness,.44,glazing*.8);
  roughness=mix(roughness,select(select(.87,.72,cover.z>2.5),.94,cover.z>3.5),isRoof);
  microSurface=1.-roughness;`
};

const varyings=`varying housePoint:vec3f; varying houseSize:vec3f; varying houseNormal:vec3f;`;
export const mappedVertex={
 CUSTOM_VERTEX_DEFINITIONS:varyings,
 CUSTOM_VERTEX_MAIN_BEGIN:`
  vertexOutputs.housePoint=vertexInputs.position;
  vertexOutputs.houseNormal=vertexInputs.normal;
  #ifdef INSTANCES
   vertexOutputs.houseSize=vec3f(length(vertexInputs.world0.xyz),length(vertexInputs.world1.xyz),length(vertexInputs.world2.xyz));
  #else
   vertexOutputs.houseSize=vec3f(1.);
  #endif`
};
export const mappedFragment={
 CUSTOM_FRAGMENT_DEFINITIONS:varyings,
 CUSTOM_FRAGMENT_BEFORE_LIGHTS:`
  let p=fragmentInputs.housePoint;
  let size=fragmentInputs.houseSize;
  let n=abs(fragmentInputs.houseNormal);
  let h=(p.y+.5)*size.y;
  let cells=vec2f(select((p.z+.5)*size.z,(p.x+.5)*size.x,n.z>.5)/3.2,h/3.);
  let cell=fract(cells);
  let aa=max(fwidth(cells),vec2f(.001));
  let pane=smoothstep(vec2f(.28),vec2f(.28)+aa,cell)*(1.-smoothstep(vec2f(.65)-aa,vec2f(.65),cell));
  let windows=pane.x*pane.y*(1.-smoothstep(.12,.3,max(aa.x,aa.y)))*step(n.y,.5);
  let fade=1.-smoothstep(500.,1100.,distance(scene.vEyePosition.xyz,fragmentInputs.vPositionW));
  surfaceAlbedo*=mix(.83,1.,smoothstep(0.,.6,h))*mix(.86,1.,smoothstep(0.,.45,size.y-h));
  surfaceAlbedo=mix(surfaceAlbedo,vec3f(.055,.075,.085),windows*fade*.65);`
};

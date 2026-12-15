// World-space, derivative-filtered microdetail layered over georeferenced
// imagery. These are procedural material layers, not invented aerial data.
export function addTerrainSurfaceDetail(shader,{aerialVegetation=false,scannedGround=null,forestRelief=null}={}){
 // Molde already needs ten coast samplers. With the other terrain inputs
 // this reaches WebGL2's 16-unit limit. Keep the filtered procedural
 // normal relief below, and avoid adding a seventeenth texture to that pass.
 const useCrownTexture=forestRelief&&!shader.uniforms?.coastMask;
 if(useCrownTexture){
  shader.uniforms.forestRelief={value:forestRelief.map};
  shader.uniforms.forestSun={value:forestRelief.sun};
  shader.fragmentShader='uniform sampler2D forestRelief;uniform vec3 forestSun;\n'+shader.fragmentShader;
 }
 if(scannedGround){
  shader.uniforms.bjorliGrassColor=scannedGround.grass;shader.uniforms.bjorliGroundMask=scannedGround.mask;shader.uniforms.bjorliGravelColor=scannedGround.gravel;shader.uniforms.bjorliGroundColor=scannedGround.color;shader.uniforms.bjorliGroundNormal=scannedGround.normal;shader.uniforms.bjorliGroundArm=scannedGround.arm;
  shader.fragmentShader='uniform sampler2D bjorliGrassColor;uniform sampler2D bjorliGroundMask;uniform sampler2D bjorliGravelColor;uniform sampler2D bjorliGroundColor;uniform sampler2D bjorliGroundNormal;uniform sampler2D bjorliGroundArm;\n'+shader.fragmentShader;
 }
 shader.vertexShader='varying vec3 vGroundNormal;\n'+shader.vertexShader;
 shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvGroundNormal=normalize(mat3(modelMatrix)*normal);');
 shader.fragmentShader=`varying vec3 vGroundNormal;
 float groundHash(vec2 p){${scannedGround?'vec2 q=fract(p*vec2(.1031,.11369));q+=dot(q,q.yx+vec2(19.19,23.47));return fract(q.x*q.y*(q.x+q.y));':'return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);'}}
 float groundNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(groundHash(i),groundHash(i+vec2(1,0)),f.x),mix(groundHash(i+vec2(0,1)),groundHash(i+vec2(1,1)),f.x),f.y);}
 float groundTriNoise(vec3 p,vec3 w){return dot(vec3(groundNoise(p.yz),groundNoise(p.xz),groundNoise(p.xy)),w);}
 ${shader.fragmentShader}`;
 shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
  vec3 detailNormal=normalize(vGroundNormal),detailWeights=pow(abs(detailNormal),vec3(4.));detailWeights/=max(.001,dot(detailWeights,vec3(1.)));
  float detailDistance=length(vViewPosition);
  float detailFade=1.-smoothstep(120.,650.,detailDistance);
  float detailFootprint=max(length(dFdx(vTerrainWorldPosition)),length(dFdy(vTerrainWorldPosition)));
  float rockMask=smoothstep(.22,.65,1.-abs(detailNormal.y));
  ${scannedGround?`
  // Match lowland mapped woodland to the club's leaf-on ground references.
  // Keep the photograph's paths and broad tonal variation; mountains and water
  // are outside this material correction, as is the unmodified photo view.
  float lowland=1.-smoothstep(300.,500.,vTerrainWorldPosition.y);
  float localRange=1.-smoothstep(1100.,1900.,length(vTerrainWorldPosition.xz));
  vec2 maskUv=(vTerrainWorldPosition.xz+vec2(1600.))/3200.;
  float maskCoverage=smoothstep(0.,.045,min(min(maskUv.x,maskUv.y),min(1.-maskUv.x,1.-maskUv.y)));
  vec4 landMask=texture2D(bjorliGroundMask,maskUv)*maskCoverage;
  float mappedForest=landMask.r,mappedMeadow=landMask.g;
  float mappedClear=landMask.a;
  float fieldRows=landMask.b-maskCoverage*(128./255.);
  diffuseColor.rgb*=1.+fieldRows*.16*(1.-terrainPhotoOnly)*(1.-smoothstep(550.,1400.,detailDistance));
  float seasonMask=lowland*localRange*(1.-smoothstep(750.,1800.,detailDistance))*(1.-rockMask)*(1.-terrainPhotoOnly)*(1.-mappedClear);
  float groundMacro=groundNoise(vTerrainWorldPosition.xz*.065)*.6+groundNoise(vTerrainWorldPosition.xz*.014)*.4;
  float photoLuma=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
  vec3 woodlandGround=vec3(.057,.071,.033)*mix(.75,1.3,groundMacro)*clamp(photoLuma*3.,.65,1.4);
  vec3 meadowGround=vec3(.12,.15,.065)*mix(.82,1.2,groundMacro);
  diffuseColor.rgb=mix(diffuseColor.rgb,woodlandGround,mappedForest*seasonMask*.78);
  diffuseColor.rgb=mix(diffuseColor.rgb,meadowGround,mappedMeadow*seasonMask*.5);
  `:''}
  float grassMask=(1.-rockMask)*smoothstep(-.015,.075,diffuseColor.g-(diffuseColor.r+diffuseColor.b)*.5);
  float groundHeight=0.;
  if(detailFade>.001){
   float coarse=${scannedGround?'groundNoise(vTerrainWorldPosition.xz*.7)':'groundTriNoise(vTerrainWorldPosition*1.3,detailWeights)'}-.5;
   float fine=${scannedGround?'0.':'(groundTriNoise(vTerrainWorldPosition*9.,detailWeights)-.5)*(1.-smoothstep(.035,.16,detailFootprint))'};
   groundHeight=(coarse*mix(.009,.034,rockMask)+fine*mix(.004,.008,rockMask))*detailFade;
   diffuseColor.rgb*=1.+(coarse*.13+fine*.08)*detailFade;
   diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.98,1.015,.97),grassMask*detailFade);
  }
  ${scannedGround?`
  // Only vegetated pixels/shoulders, never roofs, roads, water or photo-only view.
  vec2 scanDelta=vTerrainWorldPosition.xz-vec2(230.8,233.1);
  vec2 scanLocal=vec2(-.85793*scanDelta.x-.51376*scanDelta.y,.51376*scanDelta.x-.85793*scanDelta.y);
  float scanClear=step(-48.,scanLocal.x)*step(scanLocal.x,35.)*step(-12.,scanLocal.y)*step(scanLocal.y,89.);
  vec2 scanRunway=vTerrainWorldPosition.xz-runwayCenter;
  float scanAcross=abs(dot(scanRunway,vec2(-runwayAxis.y,runwayAxis.x))),scanAlong=abs(dot(scanRunway,runwayAxis));
  float scanVerge=smoothstep(8.,13.,scanAcross)*(1.-smoothstep(42.,52.,scanAcross))*(1.-smoothstep(410.,435.,scanAlong));
  float vergeMaterial=scanVerge*(1.-scanClear)*(1.-terrainPhotoOnly);
  vec3 dryTurf=mix(vec3(.075,.105,.033),vec3(.16,.195,.078),groundMacro);
  diffuseColor.rgb=mix(diffuseColor.rgb,dryTurf,vergeMaterial*.64);
  float scanForest=mappedForest;
  float scanUnmapped=(1.-max(mappedForest,mappedMeadow))*maskCoverage;
  float bareGround=scanUnmapped*smoothstep(.11,.3,photoLuma)*(1.-smoothstep(350.,600.,length(vTerrainWorldPosition.xz-vec2(230.8,233.1))));
  float scanMask=max(max(max(grassMask,scanVerge),scanForest*.8),bareGround*.85)*(1.-scanClear)*(1.-terrainPhotoOnly)*(1.-mappedClear);
  scanMask*=(1.-smoothstep(250.,1100.,detailDistance))*(1.-smoothstep(.5,2.,detailFootprint));
  scanMask*=1.-smoothstep(.2,.4,rockMask);
  vec3 scanNormal=vec3(0.,0.,1.),scanArm=vec3(1.,.97,0.);
  // Avoid three texture fetches on distant terrain and non-vegetated pixels.
  if(scanMask>.001){
  vec2 scanUv=vTerrainWorldPosition.xz*.5;
  vec2 mediumUv=mat2(.83,-.55,.55,.83)*vTerrainWorldPosition.xz*.065+vec2(.37,.19);
  float organicCover=max(max(mappedForest,mappedMeadow),max(grassMask,scanVerge));
  vec3 scanColor;
  if(scanVerge>.1){
   float turfGrain=clamp(dot(texture2D(bjorliGrassColor,scanUv).rgb,vec3(.2126,.7152,.0722))/.12,.65,1.45);
   scanColor=diffuseColor.rgb*turfGrain;
  }else if(organicCover>.1){
   // Filter by actual pixel footprint, keeping the two-metre scan sharp
   // across the field instead of replacing it with a magnified scan at 100 m.
   float scanMinification=smoothstep(.25,1.2,detailFootprint);
   if(scanMinification<.01)scanColor=texture2D(bjorliGroundColor,scanUv).rgb;
   else if(scanMinification>.99)scanColor=texture2D(bjorliGroundColor,mediumUv).rgb;
   else scanColor=mix(texture2D(bjorliGroundColor,scanUv).rgb,texture2D(bjorliGroundColor,mediumUv).rgb,scanMinification);
   scanColor*=mix(vec3(.78,.81,.71),vec3(.53,.72,.40),max(mappedMeadow,scanVerge));
  }else scanColor=texture2D(bjorliGravelColor,scanUv*.7).rgb*.82;
  float scanLuma=dot(scanColor,vec3(.2126,.7152,.0722));
  diffuseColor.rgb*=mix(1.,clamp(scanLuma*3.2,.5,1.5),scanMask*.65);
  diffuseColor.rgb=mix(diffuseColor.rgb,scanColor*.95,scanMask*.86);
  if(detailDistance<75.){
  scanNormal=texture2D(bjorliGroundNormal,scanUv).xyz*2.-1.;
  scanArm=texture2D(bjorliGroundArm,scanUv).rgb;
  scanNormal.xy*=(1.-scanVerge)*(1.-smoothstep(45.,75.,detailDistance));
  diffuseColor.rgb*=mix(1.,mix(.8,1.,scanArm.r),scanMask);
  }
  }
  `:''}
  ${aerialVegetation?`
  // Aerial-scale surface relief, attached to the terrain itself. The colour
  // classifier is deliberately conservative, not a mapped tree inventory.
  float greenExcess=diffuseColor.g-max(diffuseColor.r,diffuseColor.b);
  float coverMask=smoothstep(.006,.052,greenExcess)*(1.-rockMask)*(1.-smoothstep(.13,.31,diffuseColor.g));
  float coverFade=smoothstep(1400.,4400.,detailDistance)*(1.-smoothstep(15000.,26000.,detailDistance));
  float coverFilter=1.-smoothstep(5.,24.,detailFootprint);
  ${useCrownTexture?`
  vec3 stand=texture2D(forestRelief,vTerrainWorldPosition.xz/624.).rgb;
  float standLight=dot(stand.rg-.5,forestSun.xz)*1.2+(stand.b-.38)*.63;
  diffuseColor.rgb*=1.+standLight*coverMask*smoothstep(650.,2700.,detailDistance)*coverFilter;
  `:''}
  float coverLarge=groundNoise(vTerrainWorldPosition.xz*.029);
  float coverSmall=groundNoise(vTerrainWorldPosition.xz*.073+vec2(17.3,83.1));
  float coverRelief=(coverLarge-.5)*.65+(coverSmall-.5)*.35;
  // Differentiate the smooth relief, never the photograph's building edges.
  groundHeight+=coverRelief*3.2*coverFade*coverFilter*coverMask;
  diffuseColor.rgb*=1.+(coverRelief*.52-.12)*coverMask*coverFade*coverFilter;
  `:''}
 `);
 shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
  // Surface-gradient bump mapping in view space works on steep slopes too.
  vec3 groundDx=dFdx(-vViewPosition),groundDy=dFdy(-vViewPosition);
  vec3 groundR1=cross(groundDy,normal),groundR2=cross(normal,groundDx);
  float groundDet=dot(groundDx,groundR1);
  vec3 groundGradient=sign(groundDet)*(dFdx(groundHeight)*groundR1+dFdy(groundHeight)*groundR2);
  ${aerialVegetation?'groundGradient*=mix(1.,max(.08,coverMask),coverFade);':''}
  ${scannedGround?`
  // Tangent basis from the world projection, transformed into view space.
  vec3 scanT=normalize((viewMatrix*vec4(1.,0.,0.,0.)).xyz);
  vec3 scanB=normalize((viewMatrix*vec4(0.,0.,1.,0.)).xyz);
  normal=normalize(normal+(scanT*scanNormal.x+scanB*scanNormal.y)*scanMask*.3);
  `:''}
  normal=normalize(abs(groundDet)*normal-groundGradient+normal*1e-8);
 `);
 shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
  roughnessFactor=mix(roughnessFactor,mix(.86,.98,grassMask),detailFade*.55);
  ${scannedGround?'roughnessFactor=mix(roughnessFactor,scanArm.g,scanMask*.6);':''}
 `);
}

// Local, metre-scaled surface detail: it stays fixed to the panel during turns.
// The original atlas remains bound, but its baked illumination is compressed
// on the two bare panel surfaces. Gauge artwork and labels are separate meshes.
export function applyAsk21PanelFinish(material,{rim=false,vinylTexture=null,albedo=null}={}){
 material.roughness=rim?.8:.7;
 material.envMapIntensity=rim?.48:.42;
 material.clearcoat=rim?0:.06;material.clearcoatRoughness=.55;
 material.normalMap=null; // Do not stretch the shared composite grain atlas.
 const previous=material.onBeforeCompile,key=material.customProgramCacheKey();
 material.onBeforeCompile=shader=>{
  previous.call(material,shader);
  if(vinylTexture)shader.uniforms.uAskVinyl={value:vinylTexture};
  shader.vertexShader='varying vec3 vAskPanelLocal; varying vec3 vAskObjectNormal;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvAskPanelLocal=position;vAskObjectNormal=normal;');
  shader.fragmentShader=`${vinylTexture?'uniform sampler2D uAskVinyl;':''}
   varying vec3 vAskPanelLocal; varying vec3 vAskObjectNormal;
   float askSurfaceHash(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
   float askSurfaceNoise(vec3 p){
    vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
    return mix(mix(mix(askSurfaceHash(i),askSurfaceHash(i+vec3(1,0,0)),f.x),mix(askSurfaceHash(i+vec3(0,1,0)),askSurfaceHash(i+vec3(1,1,0)),f.x),f.y),mix(mix(askSurfaceHash(i+vec3(0,0,1)),askSurfaceHash(i+vec3(1,0,1)),f.x),mix(askSurfaceHash(i+vec3(0,1,1)),askSurfaceHash(i+vec3(1,1,1)),f.x),f.y),f.z);
   }
  `+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
   float askFootprint=max(length(dFdx(vAskPanelLocal)),length(dFdy(vAskPanelLocal)));
   float askResolved=1.-smoothstep(.0005,.0018,askFootprint);
   float askPores=askSurfaceNoise(vAskPanelLocal*${rim?'620.':'1050.'});
   float askBroad=askSurfaceNoise(vAskPanelLocal*${rim?'145.':'260.'});
   float askBroadResolved=1.-smoothstep(.002,.007,askFootprint);
   // Keep the larger embossed vinyl grain readable after fine pores become
   // subpixel. Filtering each scale separately avoids sparkles during flight.
   float askEmboss=${rim?'1.-abs(askBroad*2.-1.)':'askBroad'};
   float askGrain=.5+(askEmboss-.5)*askBroadResolved*.7+(askPores-.5)*askResolved*.3;
   ${vinylTexture?`vec4 askVinyl=texture2D(uAskVinyl,vAskPanelLocal.xy/${rim?'.048':'.060'});
   ${rim?`// Horizontal padding cannot use a collapsed XY projection. Blend a
   // second local projection across the curved top, with no extra render pass.
   float askTop=pow(abs(normalize(vAskObjectNormal).y),4.);
   askVinyl=mix(askVinyl,texture2D(uAskVinyl,vAskPanelLocal.xz/.048),askTop);`:''}
   askGrain=mix(.5,askVinyl.a,${rim?'.8':'.8'});`:''}
   // Remove most painted-in light/shadow, retain restrained authored variation.
   float askAtlasLuma=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
   diffuseColor.rgb=vec3(${albedo?albedo.join(','):rim?'.13,.12,.107':'.155,.15,.14'})
    *mix(${rim?'.78,1.22':'.88,1.12'},askGrain)*mix(.96,1.04,smoothstep(.015,.35,askAtlasLuma));
   // Low-frequency dye variation survives shade, without baking directional
   // illumination into the albedo. Micrograin still supplies normal detail.
   diffuseColor.rgb*=mix(.96,1.04,askSurfaceNoise(vAskPanelLocal*18.));
  `).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
   roughnessFactor=clamp(${rim?'.8':'.7'}+(askGrain-.5)*${rim?'.16':'.12'},.55,.93);
   ${vinylTexture?rim?'roughnessFactor=askVinyl.b;':'roughnessFactor=.7+(askVinyl.b-.8)*.3;':''}
  `).replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
   vec3 askDx=dFdx(-vViewPosition),askDy=dFdy(-vViewPosition);
   vec3 askR1=cross(askDy,normal),askR2=cross(normal,askDx);
   float askDet=dot(askDx,askR1);
   float askHeight=askGrain*${rim?'.00016':vinylTexture?'0.':'.000035'};
   normal=normalize(abs(askDet)*normal-sign(askDet)*(dFdx(askHeight)*askR1+dFdy(askHeight)*askR2)+normal*1e-12);
   ${vinylTexture?`vec2 askUvDx=dFdx(vAskPanelLocal.xy),askUvDy=dFdy(vAskPanelLocal.xy);
   vec3 askT=askR1*askUvDx.x+askR2*askUvDy.x,askB=askR1*askUvDx.y+askR2*askUvDy.y;
   float askBasis=inversesqrt(max(max(dot(askT,askT),dot(askB,askB)),1e-20));
   normal=normalize(normal+(askT*(askVinyl.r*2.-1.)+askB*(askVinyl.g*2.-1.))*askBasis*${rim?'.32':'.55'});`:''}
  `);
 };
 material.customProgramCacheKey=()=>`${key}-ask21-${rim?'padded-rim':'painted-panel'}-${!!vinylTexture}-${albedo?.join(',')??'original'}-v10`;
}

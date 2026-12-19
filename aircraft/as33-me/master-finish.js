import {Vector3} from 'three';

// Interleave the aircraft finish with the existing three.js PBR shaders.
// Both direct and environment light use the resulting normals/roughness.
function layer(material,tag,decorate){
 const before=material.onBeforeCompile,key=material.customProgramCacheKey();
 material.onBeforeCompile=function(shader,renderer){
  before.call(this,shader,renderer);decorate(shader);
 };
 material.customProgramCacheKey=()=>key+'-me12-'+tag;
}

function carbon(m){
 const variation=m.userData.resinVariation??.12;
 m.userData.meFinish={kind:'twill',variation};
 m.anisotropy=.61;
 m.envMapIntensity=.83;
 layer(m,'twill',shader=>{
  // Red holds weave direction, green is the calibrated resin roughness.
  // Mip-filtered mask loses direction as the weave becomes sub-pixel.
  shader.fragmentShader=shader.fragmentShader.replace('#include <lights_physical_fragment>',`
   #include <lights_physical_fragment>
   #if defined(USE_ANISOTROPY) && defined(USE_ROUGHNESSMAP)
    float bundle=texelRoughness.r*2.-1.;
    float angle=(1.-smoothstep(-.32,.32,bundle))*1.57079633;
    vec2 axis=vec2(cos(angle),sin(angle));
    material.clearcoatRoughness+=${variation.toFixed(4)}*(texelRoughness.b-.5);
    material.anisotropy*=abs(bundle);
    material.alphaT=mix(pow2(material.roughness),1.,pow2(material.anisotropy));
    material.anisotropyT=tbn[0]*axis.x+tbn[1]*axis.y;
    material.anisotropyB=tbn[1]*axis.x-tbn[0]*axis.y;
   #endif
  `);
 });
}

// Microtexture is anchored in part space. Avoid introducing an animated
// sparkling pattern when a thread, flute or leather pore fits inside a pixel.
const surface= `
 varying vec3 vMeSurface;
 float meHash(vec2 p){
  vec3 a=fract(p.xyx*vec3(.1031,.11369,.13787));
  a+=dot(a,a.yzx+19.19);
  return fract((a.x+a.y)*a.z);
 }
 float meGrain(vec2 p){
  vec2 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(meHash(i),meHash(i+vec2(1,0)),f.x),
             mix(meHash(i+vec2(0,1)),meHash(i+1.),f.x),f.y)-.5;
 }
`;
function detail(m,kind,code,center=null){
 m.userData.meFinish={kind,center};
 layer(m,kind,shader=>{
  let extra='';
  if(center){
   shader.uniforms.meCentre={value:center};
   extra='uniform vec3 meCentre; varying vec3 meX,meY;\n';
   shader.vertexShader='varying vec3 meX,meY;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    meX=normalize(normalMatrix*vec3(1.,0.,0.));
    meY=normalize(normalMatrix*vec3(0.,1.,.157));
   `);
  }
  shader.vertexShader='varying vec3 vMeSurface;\n'+shader.vertexShader.replace('#include <begin_vertex>',
   '#include <begin_vertex>\n vMeSurface=position*1000.;');
  shader.fragmentShader=surface+extra+shader.fragmentShader.replace('#include <normal_fragment_maps>',`
   #include <normal_fragment_maps>
   vec2 plane=vMeSurface.xy+vMeSurface.z*vec2(.357,.791);
   float detailFade=1.-smoothstep(.42,1.6,length(fwidth(plane)));
   float textureGrain=meGrain(plane*1.8)*detailFade;
   float broad=meGrain(plane*.119);
   ${code}
   // Limit highlights narrower than a pixel on nickel, flutes and hide.
   vec3 nx=dFdx(normal),ny=dFdy(normal);
   roughnessFactor=sqrt(roughnessFactor*roughnessFactor+min(.058,.19*(dot(nx,nx)+dot(ny,ny))));
  `);
 });
}

function knob(mesh){
 mesh.geometry.computeBoundingBox();
 const centre=mesh.geometry.boundingBox.getCenter(new Vector3()).multiplyScalar(1000);
 // Each encoder rotates around its own local axis.
 const m=mesh.material=mesh.material.clone();
 m.envMapIntensity=.76;
 detail(m,'flutes',`
   vec3 rel=vMeSurface-meCentre;
   vec2 knobP=vec2(rel.x,dot(rel.yz,normalize(vec2(1.,.157))));
   float radius=length(knobP);
   float phase=atan(knobP.y,knobP.x+.00001)*64.;
   // Do not carry the knurl normal, colour or roughness onto the cap.
   float shoulder=smoothstep(.18,.87,abs(dot(normal,normalize(cross(meX,meY)))));
   float coverage=(1.-shoulder)*(1.-smoothstep(1.1,3.4,fwidth(phase)))*smoothstep(2.5,4.5,radius);
   float flute=cos(phase)*coverage;
   float thumb=meGrain(knobP*.37+meCentre.xy);
   float polished=smoothstep(3.2,6.,radius)*(.92+.56*thumb);
   roughnessFactor+=.024*shoulder-.082*polished*shoulder;
   roughnessFactor=clamp(roughnessFactor+.056*flute+.06*textureGrain-.07*polished,.27,.67);
   diffuseColor.rgb*=1.+.092*flute+.075*broad;
   vec3 inPlane=normalize(vec3(-knobP.y,knobP.x,.157*knobP.x)+vec3(.0001));
   normal=normalize(normal+(meX*inPlane.x+meY*inPlane.y)*(.089*sin(phase)*coverage));
 `,centre);
}

const hide=`
 float pores=meGrain(plane*.79)*detailFade;
 float soft=smoothstep(.26,.9,1.-abs(dot(normal,normalize(vViewPosition))));
 float pressure=meGrain(plane*.052);
 diffuseColor.rgb*=1.+.085*broad+.12*pores+.045*textureGrain;
 roughnessFactor=clamp(roughnessFactor+pores*.14+pressure*.10+textureGrain*.088,.24,.87);
`;
const painted=`
 roughnessFactor=clamp(roughnessFactor+.08*textureGrain+.038*broad,.21,.93);
 diffuseColor.rgb*=1.+.056*broad+.075*textureGrain;
`;

export function finishCabin(model){
 const done=new Set();
 model.traverse(mesh=>{
  if(!mesh.isMesh)return;
  const m=mesh.material,name=mesh.userData.name??'';
  if(!m.isMeshStandardMaterial||!m.name.startsWith('R2 |')||m.transparent)return;
  if(/^R2 (Selector grip|ACD57 (inner|outer) knob|LX9070 .* wheel|CU34 OK wheel)/.test(name)){
   knob(mesh);return;
  }
  if(/^R2 (Selector (ferrule|socket)|Button (ferrule|rim|cap)|Toggle washer)/.test(name)){
   mesh.geometry.computeBoundingBox();
   const c=mesh.geometry.boundingBox.getCenter(new Vector3()).multiplyScalar(1000);
   const turned=mesh.material=m.clone();
   detail(turned,'turned',`
    vec3 r=vMeSurface-meCentre;
    float radius=length(vec2(r.x,dot(r.yz,normalize(vec2(1.,.157)))));
    float tool=sin(radius*36.)*(1.-smoothstep(.025,.11,fwidth(radius)));
    float worn=smoothstep(2.,6.,radius)*(.72+.46*meGrain(plane*.3));
    roughnessFactor=clamp(roughnessFactor-.028*worn+.031*tool+.054*textureGrain,.21,.79);
    diffuseColor.rgb*=1.+.052*broad;
   `,c);
   return;
  }
  if(done.has(m))return;
  done.add(m);
  if(m.name.includes('Panel carbon')){carbon(m);return;}
  if(/tailored leather|Graphite leather|black hide|supple gaiter|upper sleeve/.test(m.name)){
   m.envMapIntensity=.58;
   if(m.normalMap)m.normalScale.multiplyScalar(1.28);
   detail(m,'leather',hide);
   layer(m,'sheen',shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <aomap_fragment>',`
     reflectedLight.indirectSpecular+=reflectedLight.indirectDiffuse*(.31*soft);
     #include <aomap_fragment>
    `);
   });
  }else if(/flock|Canopy lining|Lining underside|Canopy handle|Slate moulding|Sill|Soft touch|powdercoat|black turned|cut bevel|stove black|phenolic|polymer|elastomer|adjuster|red moulding|moulded grip|Titanium|Nickel|turned nickel|painted surround|Anodized charcoal/.test(m.name)){
   m.envMapIntensity=m.metalness>.55 ? .98 :
    /elastomer|flock/.test(m.name) ? .37 : /lining|Soft touch|moulded grip/.test(m.name) ? .54 : .73;
   detail(m,'matte',painted);
  }else if(m.name.startsWith('R2 | Print ')){
   m.envMapIntensity=.68;
  }
 });
}

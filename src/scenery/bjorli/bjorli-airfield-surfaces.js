import {createApronWearTexture} from './bjorli-apron-wear.js';
import {refreshGroundVertices} from './bjorli-ground-changes.js';
import {calibrateBjorliPavement} from './bjorli-pavement.js';
import * as THREE from 'three';

export const AIRFIELD_FRAME={x:230.8,z:233.1,angle:2.602};
export function airfieldPoint(x,z){const a=AIRFIELD_FRAME.angle;return {x:AIRFIELD_FRAME.x+Math.cos(a)*x+Math.sin(a)*z,z:AIRFIELD_FRAME.z-Math.sin(a)*x+Math.cos(a)*z};}
export function bjorliApronTerrainHeight(x,z,height){
 const dx=x-AIRFIELD_FRAME.x,dz=z-AIRFIELD_FRAME.z,c=Math.cos(AIRFIELD_FRAME.angle),s=Math.sin(AIRFIELD_FRAME.angle),lx=c*dx-s*dz,lz=s*dx+c*dz;
 const outside=Math.max(-46-lx,lx-41,-10-lz,lz-81,0),t=Math.min(1,outside/12),blend=t*t*(3-2*t);
 return height*blend;
}
export function isBjorliApronArea(x,z){
 const dx=x-AIRFIELD_FRAME.x,dz=z-AIRFIELD_FRAME.z,c=Math.cos(AIRFIELD_FRAME.angle),s=Math.sin(AIRFIELD_FRAME.angle),lx=c*dx-s*dz,lz=s*dx+c*dz;
 return lx>-49&&lx<35&&lz>-12&&lz<89;
}
export function isBjorliRunwayRoute([x0,z0,x1,z1,width]){
 const dx=x1-x0,dz=z1-z0,length=Math.hypot(dx,dz),h=120*Math.PI/180;
 const across=(x0+x1)*.5*Math.cos(h)+(z0+z1)*.5*Math.sin(h),along=(x0+x1)*.5*Math.sin(h)-(z0+z1)*.5*Math.cos(h);
 return width>=10&&length>20&&Math.abs(across)<22&&Math.abs(along)<500&&Math.abs((dx*Math.sin(h)-dz*Math.cos(h))/length)>.98;
}
export function weatherAirfieldMaterial(material,baseHeight={value:0}){
 if(!material.isMeshStandardMaterial)return;
 const siding=/Weathered pale grey timber/.test(material.name),roof=/Standing seam graphite/.test(material.name),wood=/Oiled terrace|Training platform/.test(material.name);
 if(siding||roof)material.envMapIntensity=siding?.72:.8;
 if(/Hangar cream insulated lining/.test(material.name)){material.emissive.setRGB(.12,.10,.07);material.emissiveIntensity=1;}
 material.onBeforeCompile=shader=>{
  shader.uniforms.bjorliGround=baseHeight;
  shader.vertexShader='varying vec3 vBjorliWorld;varying vec3 vBjorliLocal;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvBjorliLocal=transformed;vBjorliWorld=(modelMatrix*vec4(transformed,1.0)).xyz;');
  shader.fragmentShader=`varying vec3 vBjorliWorld;varying vec3 vBjorliLocal;uniform float bjorliGround;
  float bjHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
  float bjNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(bjHash(i),bjHash(i+vec2(1,0)),f.x),mix(bjHash(i+vec2(0,1)),bjHash(i+vec2(1,1)),f.x),f.y);}
  `+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
  vec2 bp=vBjorliWorld.xz;
  float patina=bjNoise(bp*.65)*.65+bjNoise(bp*7.)*.35;
  float streak=bjNoise(bp*vec2(12.,.17));
  float damp=(1.-smoothstep(.08,.7,vBjorliWorld.y-bjorliGround))*(.35+.65*patina);
  diffuseColor.rgb*=.89+patina*.16-damp*.20;
  diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.77,.82,.65),damp*.35);
  diffuseColor.rgb*=.97+.03*streak;
  ${siding?`vec3 lp=vBjorliLocal;
  float along=abs(dFdx(lp.x))+abs(dFdy(lp.x))>abs(dFdx(lp.z))+abs(dFdy(lp.z))?lp.x:lp.z;
  float board=floor((along+40.)/.23);
  float boardTone=bjHash(vec2(board,17.));
  float grain=bjNoise(vec2(along*105.,lp.y*.55));
  float boardEdge=min(fract(along/.23),1.-fract(along/.23));
  float filteredJoint=(1.-smoothstep(.015,.065+fwidth(along)*3.,boardEdge))*(1.-smoothstep(.04,.18,fwidth(along)));
  float rain=bjNoise(vec2(along*8.,lp.y*.12));
  float grainFilter=1.-smoothstep(.004,.04,fwidth(along));
  diffuseColor.rgb*=.80+.15*boardTone+.10*mix(.5,grain,grainFilter)-.13*filteredJoint;
  diffuseColor.rgb*=1.-.16*rain*(1.-smoothstep(.0,1.4,lp.y));
`:''}
  ${roof?`float roofPanel=floor((vBjorliLocal.x+30.)/.95);
  diffuseColor.rgb*=.77+.18*bjHash(vec2(roofPanel,41.))+.08*patina;
`:''}
  ${wood?`float woodGrain=bjNoise(vBjorliLocal.xz*vec2(85.,.7));diffuseColor.rgb*=.72+.32*woodGrain;`:''}
  `);
  if(siding)shader.fragmentShader=shader.fragmentShader.replace('#include <aomap_fragment>',`#include <aomap_fragment>
   // Restrained static occlusion: retain sunlight while grounding sky-lit walls.
   float contactAO=mix(.62,1.,smoothstep(.02,.85,vBjorliLocal.y));
   reflectedLight.indirectDiffuse*=contactAO;
   reflectedLight.indirectSpecular*=contactAO;
  `);
 };
 material.customProgramCacheKey=()=> `bjorli-weather-v4-${siding}-${roof}-${wood}`;material.needsUpdate=true;
}

// Metre-spaced pavement follows the same height sampler as the surrounding land.
export function createBjorliApron(sampleHeight,loader=new THREE.TextureLoader()){
 const group=new THREE.Group();group.name='Bjorli apron and taxi access';
 const asphalt=loader.load('/textures/runway/clean_asphalt_diff_1k.jpg');asphalt.colorSpace=THREE.SRGBColorSpace;asphalt.wrapS=asphalt.wrapT=THREE.RepeatWrapping;asphalt.anisotropy=8;
 const normalPixels=new Uint8Array(128*128*4),roughPixels=new Uint8Array(128*128*4);let textureSeed=9741;
 for(let i=0;i<normalPixels.length;i+=4){textureSeed=(Math.imul(textureSeed,1664525)+1013904223)>>>0;const r=textureSeed>>>24;normalPixels.set([112+(r%32),112+((r*7)%32),253,255],i);roughPixels.set([220,195+(r%50),220,255],i);}
 const normal=new THREE.DataTexture(normalPixels,128,128),rough=new THREE.DataTexture(roughPixels,128,128);
 for(const t of [normal,rough]){t.wrapS=t.wrapT=THREE.RepeatWrapping;t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter;t.generateMipmaps=true;t.needsUpdate=true;}
 const mat=new THREE.MeshStandardMaterial({map:asphalt,normalMap:normal,normalScale:new THREE.Vector2(.17,.17),roughnessMap:rough,color:0xb2b3ad,roughness:.96,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-3});
 calibrateBjorliPavement(mat,{apron:true,wear:createApronWearTexture()});
 function patch(x0,z0,x1,z1){
  const nx=Math.ceil((x1-x0)/2),nz=Math.ceil((z1-z0)/2),p=[],uv=[],indices=[],colors=[];
  for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){
   const x=x0+(x1-x0)*i/nx,z=z0+(z1-z0)*j/nz,w=airfieldPoint(x,z);
   p.push(w.x,sampleHeight(w.x,w.z)+.075,w.z);uv.push(x/3,z/3);
   const edge=Math.min(x-x0,x1-x,z-z0,z1-z),variation=.95+.035*Math.sin(x*.24+z*.11)*Math.sin(z*.33);
   const c=new THREE.Color().setRGB(variation,variation,variation*.97);if(edge<1)c.multiplyScalar(.94);colors.push(c.r,c.g,c.b);
  }
  for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){const a=j*(nx+1)+i;indices.push(a,a+nx+1,a+1,a+1,a+nx+1,a+nx+2);}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.setIndex(indices);g.computeVertexNormals();
  const m=new THREE.Mesh(g,mat);m.receiveShadow=true;group.add(m);
 }
 mat.vertexColors=true;patch(-46,10,24,66);patch(18,66,33,69);
 // Two-line yellow lettering traced in size/orientation against the map photo.
 const lettering=document.createElement('canvas');lettering.width=2048;lettering.height=1024;const paintCtx=lettering.getContext('2d');paintCtx.fillStyle='#d5b84e';paintCtx.textAlign='center';paintCtx.textBaseline='middle';paintCtx.font='900 440px Arial, sans-serif';
 paintCtx.fillText('SKYDIVE',1024,275,1900);paintCtx.fillText('BJORLI',1024,750,1680);
 let paintSeed=941;const paintRandom=()=>{paintSeed=(Math.imul(paintSeed,1664525)+1013904223)>>>0;return paintSeed/4294967296;};paintCtx.globalCompositeOperation='destination-out';
 for(let i=0;i<9000;i++){paintCtx.globalAlpha=.1+paintRandom()*.5;paintCtx.fillRect(paintRandom()*2048,paintRandom()*1024,1+paintRandom()*5,1+paintRandom()*9);}
 const letteringMap=new THREE.CanvasTexture(lettering);letteringMap.colorSpace=THREE.SRGBColorSpace;letteringMap.anisotropy=8;
 const letteringMaterial=new THREE.MeshStandardMaterial({map:letteringMap,transparent:true,opacity:.76,alphaTest:.03,depthWrite:false,roughness:.97,polygonOffset:true,polygonOffsetFactor:-6,polygonOffsetUnits:-6});
 const label=new THREE.Mesh(new THREE.PlaneGeometry(22,13),letteringMaterial),labelAnchor=airfieldPoint(-1,49);label.name='SKYDIVE BJORLI · photographed tarmac lettering';label.rotation.set(-Math.PI/2,0,AIRFIELD_FRAME.angle);label.position.set(labelAnchor.x,sampleHeight(labelAnchor.x,labelAnchor.z)+.24,labelAnchor.z);label.userData.paintLabel=true;label.receiveShadow=true;group.add(label);
 group.userData.updateGround=()=>{
  let changed=false;
  for(const child of group.children){
   if(child.userData.paintLabel){
    const {position}=child;
    const y=sampleHeight(position.x,position.z)+.24;
    if(position.y!==y){position.y=y;changed=true;}
   }else if(refreshGroundVertices(child.geometry,sampleHeight,.20,true))changed=true;
  }
  return changed;
 };
 return group;
}

import * as THREE from 'three';
import {createExteriorCanopyMaterial} from '../aircraft-exterior.js';

function surfaceTile(){
 const size=128,data=new Uint8Array(size*size*4);let seed=237;
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  const grain=seed/4294967296,weave=.5+.25*Math.sin(x*Math.PI/4)+.25*Math.sin(y*Math.PI/4),i=(y*size+x)*4;
  data[i]=Math.round(255*(.35+.3*grain));data[i+1]=Math.round(255*weave);data[i+2]=data[i];data[i+3]=255;
 }
 const texture=new THREE.DataTexture(data,size,size);texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
 texture.generateMipmaps=true;texture.minFilter=THREE.LinearMipmapLinearFilter;texture.magFilter=THREE.LinearFilter;texture.needsUpdate=true;
 return texture;
}
// Object-local metre coordinates keep the finish attached to moving doors and
// controls. Atlas UVs remain unchanged; exterior shading normals are repaired separately.
function microSurface(material,tile,{kind='paint',roughness=.025,height=.000006,scale=70}={}){
 const previous=material.onBeforeCompile,key=material.customProgramCacheKey();
 material.onBeforeCompile=function(shader,renderer){
  previous.call(this,shader,renderer);
  shader.uniforms.eurofoxTile={value:tile};
  shader.vertexShader='varying vec3 vEurofoxSurface;\nvarying vec3 vEurofoxNormal;\n'+shader.vertexShader;
  shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvEurofoxSurface=position;vEurofoxNormal=normal;');
  shader.fragmentShader=`uniform sampler2D eurofoxTile;varying vec3 vEurofoxSurface;varying vec3 vEurofoxNormal;
   float eurofoxMicro(){vec3 w=pow(abs(normalize(vEurofoxNormal)),vec3(4.));w/=max(w.x+w.y+w.z,.0001);
    vec3 p=vEurofoxSurface*${scale.toFixed(4)};
    return dot(vec3(texture2D(eurofoxTile,p.yz).${kind==='cloth'?'g':'r'},texture2D(eurofoxTile,p.xz).${kind==='cloth'?'g':'r'},texture2D(eurofoxTile,p.xy).${kind==='cloth'?'g':'r'}),w);}
   `+shader.fragmentShader;
  const range=kind==='paint'?['.20','.36']:kind==='fabric'?['.27','.46']:kind==='metal'?['.22','.48']:kind==='panel'?['.35','.90']:['.60','.98'];
  shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
   roughnessFactor=clamp(roughnessFactor+(eurofoxMicro()-.5)*${roughness.toFixed(5)},${range[0]},${range[1]});`);
  shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
   float eurofoxHeight=eurofoxMicro()*${height.toFixed(8)};
   vec2 eurofoxDh=vec2(dFdx(eurofoxHeight),dFdy(eurofoxHeight));
   vec3 eurofoxDx=dFdx(-vViewPosition),eurofoxDy=dFdy(-vViewPosition);
   vec3 eurofoxR1=cross(eurofoxDy,normal),eurofoxR2=cross(normal,eurofoxDx);
   float eurofoxDet=dot(eurofoxDx,eurofoxR1)*faceDirection;
   vec3 eurofoxGradient=sign(eurofoxDet)*(eurofoxDh.x*eurofoxR1+eurofoxDh.y*eurofoxR2);
   normal=normalize(max(abs(eurofoxDet),1e-15)*normal-eurofoxGradient);`);
 };
 material.customProgramCacheKey=()=>`${key}:eurofox-finish-v2:${kind}`;
 material.userData.eurofoxFinish=kind;material.needsUpdate=true;
}
export function repairEurofoxOpticalNormals(source,{angleWeighted=false}={}){
 const geometry=source.clone(),position=geometry.attributes.position,old=source.attributes.normal;
 const index=geometry.index,raw=new Float64Array(position.count*3),a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3(),cross=new THREE.Vector3();
 for(let i=0;i<(index?.count??position.count);i+=3){
  const ids=[0,1,2].map(k=>index?index.getX(i+k):i+k);
  a.fromBufferAttribute(position,ids[0]);b.fromBufferAttribute(position,ids[1]);c.fromBufferAttribute(position,ids[2]);cross.crossVectors(b.sub(a),c.sub(a));
  for(let k=0;k<3;k++){
   const id=ids[k];let weight=1;
   if(angleWeighted){
    const origin=new THREE.Vector3().fromBufferAttribute(position,id);
    const u=new THREE.Vector3().fromBufferAttribute(position,ids[(k+1)%3]).sub(origin).normalize();
    const v=new THREE.Vector3().fromBufferAttribute(position,ids[(k+2)%3]).sub(origin).normalize();
    weight=Math.acos(THREE.MathUtils.clamp(u.dot(v),-1,1))/Math.max(cross.length(),1e-20);
   }
   raw[id*3]+=cross.x*weight;raw[id*3+1]+=cross.y*weight;raw[id*3+2]+=cross.z*weight;
  }
 }
 const groups=new Map(),directions=[];
 for(let i=0;i<position.count;i++){
  const normal=new THREE.Vector3(raw[i*3],raw[i*3+1],raw[i*3+2]);if(normal.lengthSq()<1e-22)normal.fromBufferAttribute(old,i);directions.push(normal.clone().normalize());
  const key=[position.getX(i),position.getY(i),position.getZ(i)].map(v=>Math.round(v*1e6)).join(',');
  let buckets=groups.get(key);if(!buckets){buckets=[];groups.set(key,buckets);}
  let bucket=buckets.find(b=>b.direction.dot(directions[i])>.75);
  if(!bucket){bucket={direction:directions[i].clone(),sum:new THREE.Vector3(),ids:[]};buckets.push(bucket);}
  bucket.sum.add(normal);bucket.ids.push(i);
 }
 const result=new Float32Array(position.count*3);
 for(const buckets of groups.values())for(const bucket of buckets){const n=bucket.sum.normalize();for(const i of bucket.ids){result[i*3]=n.x;result[i*3+1]=n.y;result[i*3+2]=n.z;}}
 geometry.setAttribute('normal',new THREE.BufferAttribute(result,3));return geometry;
}
export function finishEurofox(model,{reflection=null,transmission=null}={}){
 const tile=surfaceTile(),copies=new Map(),originals=new Set(),rest=[],geometryRest=[];
 const counts={paint:0,fabric:0,glass:0,lenses:0,metal:0,rubber:0,cloth:0,panel:0};
 function finish(source){
  if(copies.has(source))return copies.get(source);
  const name=source.name,glass=/R237 thin optical/.test(name);let m;
  if(glass){
   const lens=/instrument optical/.test(name),canopy=/polycarbonate|acrylic screen|lower door smoke/.test(name);
   m=createExteriorCanopyMaterial(reflection,canopy?transmission:null);m.name=name;
   m.side=THREE.DoubleSide;m.forceSinglePass=true;m.roughness=lens?.035:.045;m.envMapIntensity=lens?.3:.9;
   m.userData.eurofoxGlazing=canopy;m.userData.eurofoxInstrumentLens=lens;
   if(/lower door smoke/.test(name)){
    const previous=m.onBeforeCompile,cache=m.customProgramCacheKey();
    m.onBeforeCompile=function(shader,renderer){previous.call(this,shader,renderer);shader.fragmentShader=shader.fragmentShader.replace('vec3(.998,.999,1.)','vec3(.64,.68,.72)');};
    m.customProgramCacheKey=()=>cache+':eurofox-smoke';
   }
   counts[lens?'lenses':'glass']++;
  }else{
   m=new THREE.MeshPhysicalMaterial();THREE.MeshStandardMaterial.prototype.copy.call(m,source);
   if(source.isMeshPhysicalMaterial)m.copy(source);
   m.name=name;if(reflection)m.envMap=reflection;
   const paint=/cobalt polyurethane|blue composite polyurethane|R198 \||painted taut fabric|fabric finishing tape|ivory livery|painted composite leaf/.test(name);
   if(paint){
    const fabric=/R198 \||painted taut fabric|fabric finishing tape/.test(name);
    m.metalness=0;m.ior=1.5;m.specularIntensity=1;m.roughness=fabric?.32:.26;
    m.clearcoat=fabric?.12:.24;m.clearcoatRoughness=fabric?.32:.25;m.envMapIntensity=.85;
    // Remove legacy tangent-space bake: its triangulation conflicts with repaired
    // vertex normals. Preserve colour/marking maps and their authored UVs.
    m.normalMap=null;m.bumpMap=null;m.flatShading=false;
    m.transparent=false;m.opacity=1;m.depthWrite=true;
    microSurface(m,tile,{kind:fabric?'fabric':'paint',roughness:.018,height:0,scale:70});counts[fabric?'fabric':'paint']++;
   }else if(/tyre rubber|rubber glazing|bearing liner|dark upholstery piping/.test(name)){
    m.metalness=0;m.roughness=.86;m.clearcoat=0;m.specularIntensity=.55;m.envMapIntensity=.55;
    microSurface(m,tile,{kind:'rubber',roughness:.07,height:.000025,scale:45});counts.rubber++;
   }else if(/woven|upholster|sewing thread/.test(name)){
    m.metalness=0;m.roughness=.88;m.clearcoat=0;m.sheen=.18;m.sheenColor.setHex(0x70777c);m.sheenRoughness=.85;m.envMapIntensity=.45;
    microSurface(m,tile,{kind:'cloth',roughness:.09,height:.00009,scale:22});counts.cloth++;
   }else if(/steel|alloy|attachment hardware|machined brake|bronze|aluminium|heat tint/.test(name)){
    m.metalness=.92;m.roughness=/reflector/.test(name)?.14:/cast/.test(name)?.38:.29;m.envMapIntensity=.9;
    if(!/reflector/.test(name))microSurface(m,tile,{kind:'metal',roughness:.035,height:.000004,scale:90});counts.metal++;
   }else if(/dashboard housing|powder coat|satin bezel|carbon composite|flocked/.test(name)){
    m.metalness=/bezel/.test(name)?.18:0;m.roughness=/bezel/.test(name)?.42:.78;m.clearcoat=0;m.envMapIntensity=.4;
    microSurface(m,tile,{kind:'panel',roughness:.045,height:.000015,scale:55});counts.panel++;
   }else if(/R236 \| LIVE/.test(name)&&!/PROPELLER/.test(name)){
    m.roughness=.8;m.envMapIntensity=.08;
   }
  }
  originals.add(source);copies.set(source,m);return m;
 }
 model.traverse(mesh=>{if(!mesh.isMesh)return;rest.push([mesh,mesh.material]);mesh.material=Array.isArray(mesh.material)?mesh.material.map(finish):finish(mesh.material);
  const list=Array.isArray(mesh.material)?mesh.material:[mesh.material];
  const paintSurface=list.some(m=>['paint','fabric'].includes(m.userData.eurofoxFinish))&&(mesh.geometry.index?.count??mesh.geometry.attributes.position.count)>300;
  if((list.some(m=>m.userData.eurofoxGlazing)||paintSurface)&&!mesh.userData.eurofoxAuthoredSurfaceNormals){geometryRest.push([mesh,mesh.geometry]);mesh.geometry=repairEurofoxOpticalNormals(mesh.geometry);mesh.userData.eurofoxRepairedNormals=true;}
  if(list.some(m=>m.userData.eurofoxGlazing)){mesh.userData.eurofoxGlazing=true;mesh.userData.foregroundCastsShadow=false;mesh.castShadow=mesh.receiveShadow=false;}
 });
 let disposed=false;
 // The supplied visual adapter owns the installed materials and loaded maps.
 // Only our generated tile and replaced source materials are released here.
 return {counts,dispose(){if(disposed)return;disposed=true;tile.dispose();for(const [mesh,geometry]of geometryRest){mesh.geometry=geometry;geometry.dispose();}for(const [mesh,material]of rest)mesh.material=material;for(const m of originals)m.dispose();}};
}

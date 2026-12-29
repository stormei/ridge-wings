import {expanded} from '../arcus/arcus-geometry.js';
import {loadAircraftMap} from '../gltf-materials.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {readPoint} from '../arcus/arcus-geometry.js';
import {FlightStream} from '../flight-geometry.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';

const pointKey=p=>p.map(v=>Math.round(v*1000)).join(',');
const triangleKey=points=>points.map(pointKey).sort().join('|');
const cellKey=p=>p.map(v=>Math.floor(v/.02)).join(',');
const permutations=[[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]];
function receiver(mesh){for(let o=mesh;o;o=o.parent){const name=(o.userData.simulator_node_name??o.name).replace(/[^A-Za-z0-9]+/g,'_');if(/^FUSELAGE_Arcus/i.test(name)||/^(WING_[LR]|WING_ROOT_FAIRING_[LR]|VERTICAL_STABILIZER|HORIZONTAL_STABILIZER_[LR]|WINGLET_[LR])(?:_\d+)?$/.test(name))return true;}return false;}
// Neutral-space triangle bindings preserve every authored position, normal,
// UV and pivot. Only vertices at new AO chart seams need duplication.
export function createArcusExteriorAo(texture,manifest,buffer){
 if(manifest.version!==1||manifest.stride!==15)throw Error('Unsupported Arcus AO bindings');
 const data=buffer instanceof Float32Array?buffer:new Float32Array(buffer);
 const total=manifest.lods.reduce((n,l)=>n+l.triangles,0);
 if(data.length!==total*15||data.some(v=>!Number.isFinite(v)))throw Error('Invalid Arcus AO triangle data');
 texture.gammaSpace=false;texture.flipY=false;texture.generateMipmaps=true;
 texture.samplingMode=Constants.TEXTURE_TRILINEAR_SAMPLINGMODE;texture.anisotropy=4;
 const maps=new Map(),stats={matched:[0,0,0],triangles:[0,0,0]};let disposed=false;
 function lookup(lod){
  if(maps.has(lod))return maps.get(lod);
  const entry=manifest.lods.find(l=>l.lod===lod);if(!entry)throw Error(`Missing Arcus AO LOD ${lod}`);
  const exact=new Map(),cells=new Map();
  for(let i=entry.offset;i<entry.offset+entry.triangles;i++){
   const at=i*15,points=[0,1,2].map(j=>Array.from(data.subarray(at+j*3,at+j*3+3))),row={points,uv:Array.from(data.subarray(at+9,at+15))};
   const key=triangleKey(points),cell=cellKey([0,1,2].map(k=>points.reduce((v,p)=>v+p[k]/3,0)));
   if(!exact.has(key))exact.set(key,[]);exact.get(key).push(row);
   if(!cells.has(cell))cells.set(cell,[]);cells.get(cell).push(row);
  }
  const result={exact,cells};maps.set(lod,result);return result;
 }
 const point=new Vector3();
 return {stats,
  bindMesh(mesh,lod=0){
   const source=mesh.geometry,p=source.attributes.position,ix=source.index,count=ix?.count??p.count;
   const materials=Array.isArray(mesh.material)?mesh.material:[mesh.material];
   if(!materials.some(m=>/^Arcus \| polished white gelcoat|^LIVERY \|/.test(m.name)))return;
   if(!receiver(mesh)){mesh.geometry.setAttribute('arcusExteriorAo',new FlightStream(new Float32Array(p.count*3),3));return;}
   const values=new Float32Array(count*3),{exact,cells}=lookup(lod);let matches=0;
   for(let i=0;i<count;i+=3){
    const points=[0,1,2].map(j=>Vector3.TransformCoordinates(readPoint(p,ix?ix.getX(i+j):i+j,point),mesh.node.getWorldMatrix()).asArray());
    const center=[0,1,2].map(k=>points.reduce((v,p)=>v+p[k]/3,0));let candidates=exact.get(triangleKey(points));
    if(!candidates){const c=center.map(v=>Math.floor(v/.02));candidates=[];for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++)for(let z=-1;z<=1;z++)candidates.push(...(cells.get([c[0]+x,c[1]+y,c[2]+z].join(','))??[]));}
    let chosen,order;
    for(const row of candidates){
     let best=Infinity,ids;
     for(const permutation of permutations){let error=0,valid=true;for(let j=0;j<3;j++)for(let k=0;k<3;k++){const d=points[j][k]-row.points[permutation[j]][k];if(Math.abs(d)>.00005)valid=false;error+=d*d;}if(valid&&error<best){best=error;ids=permutation;}}
     if(!ids)continue;chosen=row;order=ids;break;
    }
    if(!chosen)continue;
    for(let j=0;j<3;j++)values.set([chosen.uv[order[j]*2],chosen.uv[order[j]*2+1],1],(i+j)*3);matches++;
   }
   if(matches){
    mesh.geometry=ix?expanded(source):source.clone();mesh.geometry.setAttribute('arcusExteriorAo',new FlightStream(values,3));
    mesh.userData.arcusExteriorAoTriangles=matches;stats.matched[lod]+=matches;stats.triangles[lod]+=count/3;
   }else mesh.geometry.setAttribute('arcusExteriorAo',new FlightStream(new Float32Array(p.count*3),3));
  },
  finishLod(lod){maps.delete(lod);},
  apply(material){
   if(!/^Arcus \| polished white gelcoat|^LIVERY \|/.test(material.name))return;
   const previous=material.onBeforeCompile,key=material.customProgramCacheKey();
   material.onBeforeCompile=shader=>{
    previous.call(material,shader);shader.uniforms.uArcusExteriorAo={value:texture};
    shader.vertexShader='attribute vec3 arcusExteriorAo;varying vec3 vArcusExteriorAo;\n'+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvArcusExteriorAo=arcusExteriorAo;');
    shader.fragmentShader='uniform sampler2D uArcusExteriorAo;varying vec3 vArcusExteriorAo;\n'+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <aomap_fragment>',`#include <aomap_fragment>
     vec2 arcusAoDx=dFdx(vArcusExteriorAo.xy),arcusAoDy=dFdy(vArcusExteriorAo.xy);
     if(vArcusExteriorAo.z>.5){
      vec2 arcusAo=textureGrad(uArcusExteriorAo,vArcusExteriorAo.xy,arcusAoDx,arcusAoDy).rg;
      // Two distance scales describe the same sheltered sky. Take their
      // minimum rather than multiply them and count contact darkness twice.
      // Close to the original restrained response: preserve smooth gradients
      // instead of amplifying finite bake noise with a contrast power curve.
      float arcusContact=mix(1.,clamp(arcusAo.r,0.,1.),.80);
      float arcusBroad=mix(1.,clamp(arcusAo.g,0.,1.),.95);
      float arcusShelter=max(.26,min(arcusContact,arcusBroad));
      reflectedLight.indirectDiffuse*=arcusShelter;
     }`);
   };
   material.customProgramCacheKey=()=>`${key}-arcus-assembled-ao-v3`;material.needsUpdate=true;
  },
  dispose(){if(disposed)return;disposed=true;maps.clear();texture.dispose();}
 };
}
export async function loadArcusExteriorAo(loader=loadAircraftMap){
 const root='/textures/aircraft/arcus-s/';
 const results=await Promise.allSettled([loader(root+'exterior-ao-v1.png'),fetch(root+'exterior-ao-v1.json').then(r=>{if(!r.ok)throw Error('Arcus AO manifest unavailable');return r.json();}),fetch(root+'exterior-ao-bindings-v1.bin').then(r=>{if(!r.ok)throw Error('Arcus AO bindings unavailable');return r.arrayBuffer();})]);
 if(results.some(r=>r.status==='rejected')){if(results[0].status==='fulfilled')results[0].value.dispose();throw Error('Arcus assembled AO failed to load');}
 try{return createArcusExteriorAo(...results.map(r=>r.value));}catch(error){results[0].value.dispose();throw error;}
}

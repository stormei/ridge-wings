import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import data from '../../../public/scenery/molde/urban-buildings.json' with {type:'json'};
import airportAdditions from '../../../public/scenery/molde/airport-additions.json' with {type:'json'};
import {overlandGeometry} from '../terrain/overland-geometry.js';
import surfaceHeights from './molde-surface-heights.json' with {type:'json'};
import {buildUrbanGeometry} from '../urban-building-geometry.js';

const validColour=c=>typeof c==='string'&&(/^#[0-9a-f]{6}$/i.test(c)||['white','grey','gray','red','brown','black','beige'].includes(c));
export function urbanSlateRoof(b){
 if(!b.home||b.roof!=='gabled'||validColour(b.roofColour))return false;
 const c=urbanRoofColour(b); // Preserve red tile roofs and mapped colours.
 return c.r<c.g*1.08&&((Math.imul(b.id,2654435761)>>>0)%100)<45;
}
export function finishUrbanRoofs(material,roofLayers){
 material.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec2 vUrbanUV;attribute vec4 facadeDetail;varying vec4 vFacadeDetail;\nattribute vec3 roofDetail;varying vec3 vRoofDetail;\n'+shader.vertexShader;
  shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvRoofDetail=roofDetail;vFacadeDetail=facadeDetail;vUrbanUV=uv;');
  shader.fragmentShader='varying vec2 vUrbanUV;varying vec4 vFacadeDetail;\nvarying vec3 vRoofDetail;\n'+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
   vec2 slateUV=vRoofDetail.xy/vec2(.32,.24);
   float row=floor(slateUV.y);slateUV.x+=mod(row,2.)*.5;
   vec2 aa=max(fwidth(slateUV),vec2(.001)),cell=fract(slateUV);
   float seam=(1.-smoothstep(.025,.025+aa.x,cell.x))+(1.-smoothstep(.04,.04+aa.y,cell.y));
   float tile=fract(sin(dot(floor(slateUV),vec2(127.1,311.7)))*43758.5453);
   float detail=step(.5,vRoofDetail.z)*(1.-step(2.5,vRoofDetail.z))*(1.-smoothstep(.15,.65,max(aa.x,aa.y)));
   diffuseColor.rgb*=mix(1.,.94+tile*.12-min(seam,1.)*.16,detail);
   float isRoof=step(.5,vRoofDetail.z);
   vec2 metric=vRoofDetail.xy;
   float weathering=sin(metric.x*.43+sin(metric.y*.31)+vUrbanUV.y*19.)*sin(metric.y*.61+metric.x*.12);
   float macroFilter=1.-smoothstep(2.,9.,max(length(dFdx(metric)),length(dFdy(metric))));
   diffuseColor.rgb*=1.+isRoof*weathering*.055*macroFilter;
   // Standing seams on metal roofs, broad felt sheets on flat roofs.
   float panelScale=vRoofDetail.z>3.5?1.4:.55;
   float panelUV=metric.x/panelScale,pa=max(fwidth(panelUV),.001);
   float panelSeam=1.-smoothstep(.015,.015+pa,abs(fract(panelUV)-.5));
   diffuseColor.rgb*=1.-step(2.5,vRoofDetail.z)*panelSeam*.12*(1.-smoothstep(.15,.8,pa));
   // Window rhythm and pale frames share the wall surface: no cards, draw calls
   // or depth fighting. Filter away below a pixel instead of distant shimmer.
   vec2 fa=max(fwidth(vFacadeDetail.xy),vec2(.001));
   float visibility=(1.-smoothstep(.12,.4,max(fa.x,fa.y)))*step(.5,vFacadeDetail.z);
   vec2 cellPosition=abs(fract(vFacadeDetail.xy-vec2(0.,.12))-.5);
   vec2 windowSize=vFacadeDetail.z>2.5?vec2(.33,.13):vFacadeDetail.z>1.5?vec2(.12,.13):vec2(mix(.15,.23,vUrbanUV.y),mix(.19,.25,vUrbanUV.y));
   float frontage=step(3.5,vFacadeDetail.z);
   float street=frontage*(1.-step(1.,vFacadeDetail.y));
   windowSize=mix(windowSize,vec2(.32,.28),frontage);
   windowSize=mix(windowSize,vec2(.43,.36),street);
   float glass=(1.-smoothstep(windowSize.x-fa.x,windowSize.x+fa.x,cellPosition.x))*(1.-smoothstep(windowSize.y-fa.y,windowSize.y+fa.y,cellPosition.y));
   float frame=(1.-smoothstep(windowSize.x+.025-fa.x,windowSize.x+.025+fa.x,cellPosition.x))*(1.-smoothstep(windowSize.y+.025-fa.y,windowSize.y+.025+fa.y,cellPosition.y));
   visibility*=1.-smoothstep(vFacadeDetail.w-.06,vFacadeDetail.w+.02,vFacadeDetail.y);
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.64,.65,.62),frame*visibility*.65);
   float room=fract(sin(dot(floor(vFacadeDetail.xy),vec2(21.7,53.1))+vUrbanUV.y*71.)*43758.54);
   vec3 paneColour=mix(vec3(.028,.045,.054),vec3(.17,.21,.23),room*.65+cellPosition.y*.4);
   // Some muted curtains rather than identical empty black squares everywhere.
   paneColour=mix(paneColour,vec3(.28,.27,.23),step(.82,room)*.6);
   diffuseColor.rgb=mix(diffuseColor.rgb,paneColour,glass*visibility*.9);
   float mullion=1.-smoothstep(.013,.013+fa.x,cellPosition.x);
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.32,.34,.34),street*glass*mullion*visibility);
   // Soft foundation darkening replaces the hard painted-looking base band.
   // This is local material shading, not an additional shadow-map pass.
   float plinth=(1.-smoothstep(0.,.26,max(vFacadeDetail.y,0.)))*step(.5,vFacadeDetail.z);
   float eaveShade=exp(-max(vUrbanUV.x,0.)*3.)*step(.5,vFacadeDetail.z);
   diffuseColor.rgb*=1.-plinth*.28-eaveShade*.22;
   // Restrained clapboard relief, derivative filtered for low-altitude passes.
   float boardUV=vFacadeDetail.y*17.,ba=max(fwidth(boardUV),.001);
   float board=1.-smoothstep(.02,.02+ba,fract(boardUV));
   diffuseColor.rgb*=1.-board*.09*(1.-smoothstep(.15,.7,ba))*step(.5,vFacadeDetail.z)*(1.-step(2.5,vFacadeDetail.z));`);
  roofLayers?.bind(shader);
 shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
   roughnessFactor=mix(roughnessFactor,.44,glass*visibility*.8);
   float roofRoughness=vRoofDetail.z>3.5?.94:vRoofDetail.z>2.5?.72:.87;
   roughnessFactor=mix(roughnessFactor,roofRoughness,isRoof);`);
 };
 material.customProgramCacheKey=()=> 'urban-facades-roofs-v6-'+Boolean(roofLayers);return material;
}
// Estimated roof colours only. Hash IDs so neighbouring sequential OSM IDs do
// not produce repeating stripes; the same building keeps its colour on reload.
export function urbanRoofColour(b){
 if(validColour(b.roofColour))return new THREE.Color(b.roofColour);
 let hash=2166136261;
 for(const c of String(b.id))hash=Math.imul(hash^c.charCodeAt(0),16777619);
 hash^=hash>>>16;hash=Math.imul(hash,0x7feb352d);hash^=hash>>>15;
 const pick=(hash>>>0)%100,variant=((hash>>>8)>>>0)%3;
 const reds=[0x984b3b,0xa85a43,0x864437];
 const greys=[0x64696b,0x777b7c,0x858783];
 const charcoal=[0x34383b,0x414447,0x4c5052];
 // Warm tiles among homes; larger commercial roofs stay grey/charcoal.
 const palette=b.home&&pick<38?reds:pick<(b.home?75:70)?greys:charcoal;
 return new THREE.Color(palette[variant]);
}

export function urbanGeometry(b,site,height=0){
 const block=overlandGeometry(b.id,site,height);
 if(block)return block;
 const measured=surfaceHeights[b.id];
 const building=b.estimated && measured ? {...b,h:measured,estimated:false} : b;
 return buildUrbanGeometry(building,site,height,urbanRoofColour(b),urbanSlateRoof(b));
}

// Low-detail coverage is intentionally separate from the authored landmarks.
// One draw per spatial cell, bounded work per update and distance-based residency.
export function createMoldeUrban(scene,site,sampleHeight,roofLayers,preview){
 const airportIds=new Set(airportAdditions.buildings.map(b=>b.id));
 const buildings=data.buildings.filter(b=>!airportIds.has(b.id));
 if(!preview)return createUrbanCells(scene,site,sampleHeight,buildings,urbanGeometry,'Molde',roofLayers);
 const existingIds=new Set([...airportIds,...buildings.map(b=>b.id)]);
 buildings.push(...preview.buildings.filter(b=>!existingIds.has(b.id)));
 const geometry=(b,site,height)=>b.observedRoof?
  preview.observedRoofGeometry(b,site,height,urbanRoofColour(b)):urbanGeometry(b,site,height);
 return createUrbanCells(scene,site,sampleHeight,buildings,geometry,'Molde',roofLayers);
}

export function createUrbanCells(scene,site,sampleHeight,buildings,geometryForBuilding,name,roofLayers,overrideMaterial){
 const sx=111320*Math.cos(site.lat*Math.PI/180),cells=new Map();
 for(const b of buildings){
  const x=b.p.reduce((s,p)=>s+(p[0]-site.lon)*sx,0)/b.p.length,z=b.p.reduce((s,p)=>s+(site.lat-p[1])*111320,0)/b.p.length;
  const key=`${Math.floor(x/350)},${Math.floor(z/350)}`;
  if(!cells.has(key))cells.set(key,{x:Math.floor(x/350)*350+175,z:Math.floor(z/350)*350+175,items:[],mesh:null,next:0});
  cells.get(key).items.push({b,x,z,height:null});
 }
 const material=overrideMaterial??finishUrbanRoofs(new THREE.MeshStandardMaterial({vertexColors:true,roughness:.88,metalness:0}),roofLayers);let disposed=false;
 return {update(time,camera){
  if(disposed||!camera)return;
  let candidate=null,best=Infinity;
  for(const cell of cells.values()){
   const d=Math.hypot(cell.x-camera.x,cell.z-camera.z);
   if(d>8000){if(cell.mesh){cell.mesh.removeFromParent();cell.mesh.geometry.dispose();cell.mesh=null;}continue;}
   if(cell.mesh){cell.mesh.visible=d<7000;cell.mesh.castShadow=d<1800;}
   if(d<7000&&time>=cell.next){const score=d+(cell.mesh?9000:0);if(score<best){best=score;candidate=cell;}}
  }
  if(!candidate)return;const cell=candidate;cell.next=time+20;
  let changed=!cell.mesh;
  for(const item of cell.items){const h=sampleHeight(item.x,item.z);if(Number.isFinite(h)&&h!==null&&(item.height===null||Math.abs(item.height-h)>.5)){item.height=h;changed=true;}}
  if(!changed)return;
  const parts=cell.items.filter(i=>i.height!==null).map(i=>geometryForBuilding(i.b,site,i.height));
  if(!parts.length){cell.next=time+2;return;}
  const geometry=mergeGeometries(parts);parts.forEach(g=>g.dispose());geometry.computeBoundingSphere();
  if(cell.mesh){cell.mesh.geometry.dispose();cell.mesh.geometry=geometry;}else{cell.mesh=new THREE.Mesh(geometry,material);cell.mesh.name=name+' generic urban cell';cell.mesh.receiveShadow=true;scene.add(cell.mesh);}
 },dispose(){disposed=true;for(const c of cells.values())if(c.mesh){c.mesh.removeFromParent();c.mesh.geometry.dispose();}material.dispose();},count:buildings.length};
}

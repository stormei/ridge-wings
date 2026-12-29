import {readPoint} from '../arcus/arcus-geometry.js';
import {FlightStream} from '../flight-geometry.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {buildArcusProminentPlacards} from './arcus-placard-geometry.js';

const placardMaterial=name=>/^(PBR19 \| cockpit operating signs|Placards25 \| matte operating legends|Cockpit \| operating placard atlas(?:\.\d+)?)$/.test(name);
// A per-card metric frame, independent of the artwork atlas. Keep every
// authored position, UV and triangle; only add a small static vertex attribute.
export function prepareArcusPlacards(mesh,{solid=true}={}){
 if(Array.isArray(mesh.material)||!placardMaterial(mesh.material.name))return false;
 const g=mesh.geometry.clone(),p=g.attributes.position,n=g.attributes.normal,count=p.count,parent=Array.from({length:count},(_,i)=>i);
 const root=i=>{while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}return i;};
 const join=(a,b)=>{parent[root(b)]=root(a);},weld=new Map();
 for(let i=0;i<count;i++){const key=[p.getX(i),p.getY(i),p.getZ(i)].map(x=>Math.round(x*1e6)).join(',');if(weld.has(key))join(i,weld.get(key));else weld.set(key,i);}
 const index=g.index,entries=index?.count??count,at=i=>index?index.getX(i):i;
 for(let i=0;i<entries;i+=3){join(at(i),at(i+1));join(at(i),at(i+2));}
 const groups=new Map();for(let i=0;i<count;i++){const key=root(i);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(i);}
 const data=new Float32Array(count*4),point=new Vector3();
 for(const ids of groups.values()){
  const normal=readPoint(n,ids[0],new Vector3()).normalize(),u=Math.abs(normal.x)<.8?new Vector3(1,0,0):new Vector3(0,1,0);u.addInPlace(normal.scale(-u.dot(normal))).normalize();const v=Vector3.Cross(normal,u);
  let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
  for(const i of ids){readPoint(p,i,point);const x=point.dot(u),y=point.dot(v);x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);}
  for(const i of ids){readPoint(p,i,point);data.set([point.dot(u)-x0,point.dot(v)-y0,Math.max(1e-5,x1-x0),Math.max(1e-5,y1-y0)],i*4);}
 }
 g.setAttribute('arcusPlacardFrame',new FlightStream(data,4));
 let finalGeometry=g;if(solid&&mesh.material.name==='PBR19 | cockpit operating signs'&&[...groups.values()].some(ids=>data[ids[0]*4+2]>.10&&data[ids[0]*4+3]>.02)){finalGeometry=buildArcusProminentPlacards(g);g.dispose();mesh.userData.arcusSolidPlacards=true;}else g.setAttribute('arcusPlacardProfile',new FlightStream(Float32Array.from(new Float32Array(count)),1));
 mesh.geometry=finalGeometry;mesh.userData.arcusPlacardFinish=true;mesh.material.userData.arcusPlacardFinish=true;return true;
}
export function applyArcusPlacardSurface(material){
 if(!material.userData.arcusPlacardFinish)return;
 material.metalness=0;material.roughness=.50;material.envMapIntensity=.32;material.specularIntensity=.65;material.clearcoat=.10;material.clearcoatRoughness=.34;
 const previous=material.onBeforeCompile,key=material.customProgramCacheKey();
 material.onBeforeCompile=shader=>{
  previous.call(material,shader);
  shader.vertexShader='attribute vec4 arcusPlacardFrame;attribute float arcusPlacardProfile;varying float vPlacardProfile;varying vec4 vPlacardFrame;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvPlacardFrame=arcusPlacardFrame;vPlacardProfile=arcusPlacardProfile;');
  shader.fragmentShader='varying float vPlacardProfile;varying vec4 vPlacardFrame;\n'+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
   vec2 labelEdgeDistance=min(vPlacardFrame.xy,vPlacardFrame.zw-vPlacardFrame.xy);
   float labelDistance=min(labelEdgeDistance.x,labelEdgeDistance.y);
   float labelPixel=max(length(dFdx(vPlacardFrame.xy)),length(dFdy(vPlacardFrame.xy)));
   float labelResolved=1.-smoothstep(.00035,.0015,labelPixel);
   float labelLip=smoothstep(0.,max(.00035,labelPixel),labelDistance);
   float labelGrainResolved=1.-smoothstep(.00004,.00012,labelPixel);
   float labelGrain=sin(vPlacardFrame.x*19000.)*sin(vPlacardFrame.y*17300.)*labelGrainResolved;
   diffuseColor.rgb*=mix(1.,mix(.84,1.,labelLip),labelResolved);
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.026,.028,.030),step(.75,vPlacardProfile));
  `).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
   roughnessFactor=mix(mix(.50,.43,step(.25,vPlacardProfile)),.64,(1.-labelLip)*labelResolved)+labelGrain*.018*labelResolved;
  `).replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
   // 0.16 mm laminate edge; micron-scale satin grain, no displaced lettering.
   float labelHeight=(labelLip*.00016+labelGrain*.0000015)*labelResolved*(1.-step(.75,vPlacardProfile));
   vec3 labelDx=dFdx(-vViewPosition),labelDy=dFdy(-vViewPosition),labelR1=cross(labelDy,normal),labelR2=cross(normal,labelDx);
   float labelDet=dot(labelDx,labelR1);vec3 labelGradient=labelR1*dFdx(labelHeight)+labelR2*dFdy(labelHeight);
   normal=normalize(max(abs(labelDet),1e-15)*normal-sign(labelDet)*labelGradient);
  `);
 };
 material.customProgramCacheKey=()=>`${key}-arcus-laminated-placard-v2`;
}

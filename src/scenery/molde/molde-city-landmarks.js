import {projectLandmarkRoofs} from './molde-roof-imagery.js';
import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import data from '../../../public/scenery/molde/city-landmarks.json' with {type:'json'};
import {landmarkMaterial,metricTextureUV} from '../landmark-materials.js';
import {buildBrunvoll} from '../brunvoll-landmarks.js';
import {buildMoldeAirportBuilding,MOLDE_AIRPORT_IDS} from './molde-airport-buildings.js';
import airportAdditions from '../../../public/scenery/molde/airport-additions.json' with {type:'json'};
import {removeUpwardCaps} from '../landmark-geometry.js';

export function cityFrame(building,site){
 const points=building.geometry.slice(0,-1).map(p=>new THREE.Vector2((p.lon-site.lon)*111320*Math.cos(site.lat*Math.PI/180),(site.lat-p.lat)*111320));
 const bounds=new THREE.Box2().setFromPoints(points),center=bounds.getCenter(new THREE.Vector2());
 return {x:center.x,z:center.y,points:points.map(p=>p.sub(center)),size:bounds.getSize(new THREE.Vector2())};
}
export function buildCityLandmark(building,frame){
 if(MOLDE_AIRPORT_IDS.has(building.id))return buildMoldeAirportBuilding(building,frame);
 if(building.id===182591186||building.id===297520245)return buildBrunvoll(building,frame);
 const root=new THREE.Group();root.name=building.name;
 const kind=building.kind,h=building.height,p=frame.points;
 const materials=[landmarkMaterial(kind==='apartments'?0xb5a99a:kind==='factory'?0xa5a9a7:0xd6d5cc),
  new THREE.MeshStandardMaterial({color:0x354b59,roughness:.28,metalness:.25}),
  landmarkMaterial(0x636969,'metal'),landmarkMaterial(0x975a50),
  new THREE.MeshStandardMaterial({color:0xdbd9ca,roughness:.78}),
  new THREE.MeshStandardMaterial({color:0x245283,roughness:.85}),
  new THREE.MeshStandardMaterial({color:0x3a6235,roughness:1})];
 const batches=materials.map(()=>[]);
 const appearance=building.appearance;
 if(appearance){materials[0].color.setHex(appearance.wall);materials[2].color.setHex(appearance.roof);if(appearance.trim)materials[3].color.setHex(appearance.trim);}
 function add(g,m,x=0,y=0,z=0,angle=0){g.rotateY(angle);g.translate(x,y,z);batches[m].push(g);}
 function box(w,height,d,x,y,z,m=0,angle=0){add(new THREE.BoxGeometry(w,height,d),m,x,y,z,angle);}
 function slab(points,y,height,m,hole){
  const s=new THREE.Shape(points.map(v=>new THREE.Vector2(v.x,-v.y)));
  if(hole)s.holes.push(new THREE.Path(hole.map(v=>new THREE.Vector2(v.x,-v.y))));
  let g=new THREE.ExtrudeGeometry(s,{depth:height,bevelEnabled:false,steps:1});g.rotateX(-Math.PI/2);if(building.id===183284347&&y===0)g=removeUpwardCaps(g);add(g,m,0,y,0);
 }
 const scaled=s=>p.map(v=>v.clone().multiplyScalar(s));
 function edges(fn){for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length],delta=b.clone().sub(a),len=delta.length();if(len<2)continue;fn(a,b,delta.multiplyScalar(1/len),len,Math.atan2(-(b.y-a.y),b.x-a.x));}}
 if(kind==='stadium'){
  materials[0].color.setHex(0xaaa9a2);materials[2].color.setHex(0x535d64);
  materials[3].color.setHex(0x4c5053);materials[2].roughness=.48;
  // Open bowl, never a solid extruded stadium footprint.
  slab(p,0,10,0,scaled(.73));
  for(let i=0;i<9;i++)slab(scaled(.74+i*.018),2+i*1.1,.5,5,scaled(.72+i*.018));
  // Rounded metal canopy: higher at the inner lip, rolling down to the
  // exterior fascia. The old flat extrusion lost the defining silhouette.
  const roofVertices=[];
  const roofY=t=>h-3.2+3.2*Math.sin(t*Math.PI*.5);
  for(let i=0;i<p.length;i++)for(let j=0;j<12;j++){
   const a=p[i],b=p[(i+1)%p.length],t=j/12,u=(j+1)/12;
   const point=(v,k)=>[v.x*(1-.28*k),roofY(k),v.y*(1-.28*k)];
   const A=point(a,t),B=point(b,t),C=point(b,u),D=point(a,u);
   roofVertices.push(...A,...B,...C,...A,...C,...D);
  }
  const roof=new THREE.BufferGeometry();roof.setAttribute('position',new THREE.Float32BufferAttribute(roofVertices,3));roof.setAttribute('uv',new THREE.Float32BufferAttribute(new Float32Array(roofVertices.length/3*2),2));roof.computeVertexNormals();
  // Polygon winding is data-dependent: physical roof must face upward.
  if(roof.attributes.normal.getY(0)<0){const v=roof.attributes.position;for(let i=0;i<v.count;i+=3){const b=new THREE.Vector3().fromBufferAttribute(v,i+1),c=new THREE.Vector3().fromBufferAttribute(v,i+2);v.setXYZ(i+1,c.x,c.y,c.z);v.setXYZ(i+2,b.x,b.y,b.z);}roof.computeVertexNormals();}add(roof,2);
  slab(p,9.8,.35,4,scaled(.975));
  slab(p,4.6,.3,4,scaled(.975));
  slab(scaled(.71),.1,.05,6);
  edges((a,b,d,len,yaw)=>{for(let t=1.3;t<len-1;t+=4){const q=a.clone().addScaledVector(d,t);for(const y of [3,7])box(2.9,2,.16,q.x,y,q.y,1,yaw);}});
  edges((a,b,d,len,yaw)=>{
   const n=new THREE.Vector2(-d.y,d.x),mid=a.clone().add(b).multiplyScalar(.5);if(n.dot(mid)<0)n.negate();
   for(let t=2;t<len-2;t+=7){const q=a.clone().addScaledVector(d,t).addScaledVector(n,.13);box(.45,9,.25,q.x,4.5,q.y,4,yaw);box(4.5,2.1,.18,q.x,1.1,q.y,3,yaw);}
   // Floodlights are attached to the inside roof edge, not oversized towers.
   for(let t=2;t<len;t+=8){const q=a.clone().addScaledVector(d,t).multiplyScalar(.722);box(1.4,.35,.6,q.x,h-.2,q.y,4,yaw);}
  });
  // Pitch orientation follows the mapped long side, not an arbitrary heading.
  let longest={length:0};edges((a,b,d,len,yaw)=>{if(len>longest.length)longest={length:len,yaw};});
  const field=new THREE.Group();field.rotation.y=longest.yaw;
  const lineMat=new THREE.MeshStandardMaterial({color:0xd9dfca,roughness:1});
  for(const [w,d,x,z] of [[105,.12,0,-34],[105,.12,0,34],[.12,68,-52.5,0],[.12,68,52.5,0],[.12,68,0,0]]){const m=new THREE.Mesh(new THREE.BoxGeometry(w,.03,d),lineMat);m.position.set(x,.22,z);field.add(m);}
  const circle=new THREE.Mesh(new THREE.RingGeometry(9.08,9.2,48),lineMat);circle.rotation.x=-Math.PI/2;circle.position.y=.24;field.add(circle);
  const fieldBox=(w,hh,d,x,y,z)=>{const m=new THREE.Mesh(new THREE.BoxGeometry(w,hh,d),lineMat);m.position.set(x,y,z);field.add(m);};
  for(const sign of [-1,1]){
   for(const [depth,width] of [[16.5,40.32],[5.5,18.32]]){
    fieldBox(.12,.03,width,sign*(52.5-depth),.25,0);
    for(const z of [-width/2,width/2])fieldBox(depth,.03,.12,sign*(52.5-depth/2),.25,z);
   }
   for(const z of [-3.66,3.66])fieldBox(.12,2.44,.12,sign*52.5,1.32,z);
   fieldBox(.12,.12,7.44,sign*52.5,2.54,0);
  }
  const lines=field.children.map(m=>{m.updateMatrix();const g=m.geometry.toNonIndexed();g.applyMatrix4(m.matrix);m.geometry.dispose();return g;});field.clear();field.add(new THREE.Mesh(mergeGeometries(lines),lineMat));lines.forEach(g=>g.dispose());root.add(field);
 }else{
  const base=kind==='skybridge'?6:0;
  slab(p,base,h,kind==='skybridge'?1:0);slab(p,base+h,.25,2);
  if(kind==='skybridge'){
   slab(p,base,.35,4);
   edges((a,b,d,len,yaw)=>{for(let t=1;t<len;t+=2.6){const q=a.clone().addScaledVector(d,t);box(.09,h,.09,q.x,base+h/2,q.y,4,yaw);}});
   // Supports at the two building ends; road span stays unobstructed.
   for(const i of [0,14])box(.65,6,.65,p[i].x,3,p[i].y,4);
  }else{
   const headquarters=building.id===182591186;
   const floors=headquarters?2:appearance?(appearance.floors??1):kind==='apartments'?9:kind==='office'?Math.round(h/3.5):kind==='tower'?1:2;
   edges((a,b,d,len,yaw)=>{
    if(len<5)return;
    const midpoint=a.clone().add(b).multiplyScalar(.5);
    // Plane sits just outside the mapped wall on either winding.
    const normal=new THREE.Vector2(-d.y,d.x);if(normal.dot(midpoint)<0)normal.negate();
    for(let floor=0;floor<floors;floor++){
     const y=headquarters?(floor===0?2:8.4):appearance?(floors===1?h*.62:(floor+.55)*h/floors):kind==='tower'?h-2:2+floor*(h-2)/floors;
     const spacing=appearance?.windowSpacing??(kind==='factory'||kind==='hangar'?6:3.3);
     for(let t=1.6;t<len-1;t+=spacing){const q=a.clone().addScaledVector(d,t).addScaledVector(normal,.09);const width=Math.min(spacing-(headquarters ? .15 : .7),len-t,...(appearance?[2*(t-.3),2*(len-t-.3)]:[])),wh=headquarters&&floor===1?5.4:appearance?.windowHeight??(kind==='factory'?1.2:1.7);if(appearance?.trim)box(width+.18,wh+.18,.1,q.x,y,q.y,3,yaw);box(width,wh,.16,q.x,y,q.y,1,yaw);}
     if(kind==='apartments'&&len>30){
      const q=midpoint.clone().addScaledVector(normal,.5);
      box(len,.2,1.3,q.x,y-1.1,q.y,4,yaw);
      box(len,.75,.15,q.x,y-.65,q.y,3,yaw);
      for(let t=0;t<len;t+=3.3){const v=a.clone().addScaledVector(d,t).addScaledVector(normal,.5);box(.12,2.85,1.25,v.x,y+.1,v.y,4,yaw);}
     }
    }
   });
   if(building.id===182591186){
    // South-facing central glazed rotunda, based on the published façade.
    const q=p[0].clone().add(p[7]).multiplyScalar(.5);
    add(new THREE.CylinderGeometry(9,9,7,40),1,q.x,8,q.y);
    add(new THREE.CylinderGeometry(9.3,9.3,.25,40),4,q.x,11.65,q.y);
    for(let i=0;i<32;i++){const a=i*Math.PI/16;box(.12,7,.12,q.x+9.04*Math.cos(a),8,q.y+9.04*Math.sin(a),4);}
   }
   if(kind==='hangar'){
    // Broad recessed apron-facing doors on the longest footprint edge.
    let edge;edges((a,b,d,len,yaw)=>{if(!edge||len>edge.len)edge={a,b,len,yaw};});
    const q=edge.a.clone().add(edge.b).multiplyScalar(.5);box(edge.len*.75,h*.72,.14,q.x,h*.36,q.y,2,edge.yaw);
   }
  }
 }
 if(appearance){
  // Align roof details to the longest mapped edge, never world north. Reject
  // cells crossing concave footprint edges so panels cannot float over yards.
  let axis=new THREE.Vector2(1,0),longest=0;
  edges((a,b,d,len)=>{if(len>longest){longest=len;axis=d.clone();}});
  const cross=new THREE.Vector2(-axis.y,axis.x),yaw=Math.atan2(-axis.y,axis.x);
  const local=p.map(q=>new THREE.Vector2(q.dot(axis),q.dot(cross)));
  const bounds=new THREE.Box2().setFromPoints(local);
  if(appearance.roofRise){
   // Clip each roof half to the mapped outline. Ridge direction follows the
   // long building axis; twin gables retain the warehouse's observed silhouette.
   const clip=(poly,cut,above)=>{const out=[];for(let i=0;i<poly.length;i++){
    const a=poly[i],b=poly[(i+1)%poly.length],ai=above?a.y>=cut:a.y<=cut,bi=above?b.y>=cut:b.y<=cut;
    if(ai)out.push(a.clone());if(ai!==bi)out.push(a.clone().lerp(b,(cut-a.y)/(b.y-a.y)));
   }return out;};
   const count=appearance.gables??1,width=(bounds.max.y-bounds.min.y)/count;
   for(let k=0;k<count;k++)for(let side=0;side<2;side++){
    const low=bounds.min.y+k*width,middle=low+width/2,start=low+side*width/2,end=start+width/2;
    const poly=clip(clip(local,start,true),end,false);if(poly.length<3)continue;
    const shape=new THREE.Shape(poly.map(q=>{const v=axis.clone().multiplyScalar(q.x).addScaledVector(cross,q.y);return new THREE.Vector2(v.x,-v.y);}));
    const g=new THREE.ExtrudeGeometry(shape,{depth:.2,bevelEnabled:false});g.rotateX(-Math.PI/2);
    const pos=g.attributes.position;
    for(let i=0;i<pos.count;i++){const z=pos.getX(i)*cross.x+pos.getZ(i)*cross.y,y=pos.getY(i);pos.setY(i,y+h+.25+(y>.1?appearance.roofRise*Math.max(0,1-Math.abs(z-middle)/(width/2)):0));}
    g.computeVertexNormals();add(g,2);
   }
  }
  const inside=(x,z)=>{let yes=false;for(let i=0,j=local.length-1;i<local.length;j=i++){
   const a=local[i],b=local[j];if((a.y>z)!==(b.y>z)&&x<(b.x-a.x)*(z-a.y)/(b.y-a.y)+a.x)yes=!yes;
  }return yes;};
  const fits=(x,z,w,d)=>{for(let u=-w/2-.6;u<=w/2+.6;u+=1)for(let v=-d/2-.6;v<=d/2+.6;v+=1)if(!inside(x+u,z+v))return false;return true;};
  const roofBox=(x,z,w,d,height,m)=>{const q=axis.clone().multiplyScalar(x).addScaledVector(cross,z);box(w,height,d,q.x,h+.25+height/2,q.y,m,yaw);};
  if(appearance.solar){
   const index=materials.length;materials.push(new THREE.MeshStandardMaterial({color:0x253947,roughness:.38,metalness:.3}));batches.push([]);
   // Distributed arrays with access lanes, not a single shiny black slab.
   for(let x=bounds.min.x+7;x<bounds.max.x-6;x+=12)for(let z=bounds.min.y+7;z<bounds.max.y-6;z+=9){
    const depth=bounds.max.y-bounds.min.y;
    if(z>bounds.min.y+depth*.3&&z<bounds.max.y-depth*.3)continue;
    if(!fits(x,z,8,5))continue;
    roofBox(x,z,8.2,5.2,.12,2);
    for(let u=-3;u<=3;u+=2)for(let v=-1.6;v<=1.6;v+=1.6)roofBox(x+u,z+v,1.86,1.46,.2,index);
   }
  }else if(appearance.rooflights){
   for(let x=bounds.min.x+10;x<bounds.max.x-8;x+=15)for(let z=bounds.min.y+9;z<bounds.max.y-8;z+=17)if(fits(x,z,2.5,1.5))roofBox(x,z,2.5,1.5,.4,4);
  }else if(!appearance.roofRise){
   // Sparse low rooftop plant; retain silhouette and avoid invented tall towers.
   let count=0;
   for(let x=bounds.min.x+10;x<bounds.max.x-10&&count<4;x+=18){const z=(bounds.min.y+bounds.max.y)/2;if(fits(x,z,2.8,2)){roofBox(x,z,2.8,2,.7,2);count++;}}
  }
  if(appearance.roofAlternate){
   // One roof surface, two finishes. The old 16 mm overlay fought the base roof.
   const split=(bounds.min.y+bounds.max.y)/2,base=materials[2].color.clone(),alternate=new THREE.Color(appearance.roofAlternate);
   materials[2].onBeforeCompile=shader=>{
    shader.uniforms.roofAlternateRatio={value:new THREE.Vector3(alternate.r/base.r,alternate.g/base.g,alternate.b/base.b)};
    shader.uniforms.roofSplit={value:new THREE.Vector3(cross.x,cross.y,split)};
    shader.vertexShader='varying vec2 vRoofLocal;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvRoofLocal=position.xz;');
    shader.fragmentShader='uniform vec3 roofAlternateRatio;uniform vec3 roofSplit;varying vec2 vRoofLocal;\n'+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
     float boundary=dot(vRoofLocal,roofSplit.xy)-roofSplit.z;
     float blend=1.-smoothstep(-fwidth(boundary),fwidth(boundary)+.001,boundary);
     diffuseColor.rgb*=mix(vec3(1.),roofAlternateRatio,blend);`);
   };
   materials[2].customProgramCacheKey=()=> 'single-surface-two-tone-roof-v1';
  }
 }
 batches.forEach((parts,i)=>{if(!parts.length){materials[i].userData.ownedTexture?.dispose();materials[i].dispose();return;}const flat=parts.map(g=>g.index?g.toNonIndexed():g);const geometry=mergeGeometries(flat);if(materials[i].map)metricTextureUV(geometry);const mesh=new THREE.Mesh(geometry,materials[i]);new Set([...parts,...flat]).forEach(g=>g.dispose());mesh.castShadow=mesh.receiveShadow=true;root.add(mesh);});
 return root;
}
export function createMoldeCityLandmarks(scene,site,sampleHeight,roofLayers){
 const entries=[...data.buildings,...airportAdditions.buildings].map(b=>{const frame=cityFrame(b,site),model=buildCityLandmark(b,frame);projectLandmarkRoofs(model,roofLayers);model.visible=false;scene.add(model);return {frame,model};});
 let next=0,disposed=false;
 return {update(time){if(disposed||time<next)return;next=time+2;for(const {frame,model} of entries){const h=sampleHeight(frame.x,frame.z);if(h===null||!Number.isFinite(h))continue;model.position.set(frame.x,h-.35,frame.z);model.visible=true;}},dispose(){disposed=true;const mats=new Set();for(const {model} of entries){model.removeFromParent();model.traverse(o=>{o.geometry?.dispose();if(o.material)mats.add(o.material);});}for(const m of mats){m.userData.ownedTexture?.dispose();m.dispose();}}};
}

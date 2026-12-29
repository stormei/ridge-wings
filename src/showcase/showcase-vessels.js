import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Clamp} from '@babylonjs/core/Maths/math.scalar.functions.js';
import {GroundPart,groundGeometry,groundStyle,attachGround} from '../scenery/airfield/ground.js';
import {TransportBatch} from '../scenery/transport.js';
import {vesselTemplate} from './vessel-assets.js';
import {createVesselWake,ferryWaterShadow} from './vessel-wake.js';
export {createVesselWake};
import {createFerryDeckCars} from '../scenery/ferry-deck-cars.js';
const origin={lat:62.30,lon:8.10};
export const vesselPoint=(lat,lon,site=origin)=>new Vector3((lon-site.lon)*111320*Math.cos(site.lat*Math.PI/180),.5-(site.elevationM??0),(site.lat-lat)*111320);
export function makeVesselRoute(geometry,site=origin){
 const points=geometry.map(p=>vesselPoint(p.lat,p.lon,site)),lengths=[0];
 for(let i=1;i<points.length;i++)lengths.push(lengths.at(-1)+Vector3.Distance(points[i],points[i-1]));
 return {points,lengths,length:lengths.at(-1)};
}
function atDistance(route,distance){
 const d=Clamp(distance,0,route.length);let i=1;
 while(i<route.lengths.length-1&&route.lengths[i]<d)i++;
 return Vector3.Lerp(route.points[i-1],route.points[i],(d-route.lengths[i-1])/(route.lengths[i]-route.lengths[i-1]));
}
export function vesselPose(route,seconds,crossingSeconds,phase=0){
 const hold=60,leg=crossingSeconds+hold,clock=((seconds+phase*leg*2)%(leg*2)+leg*2)%(leg*2);
 const reverse=clock>=leg,t=clock%leg;
 const u=Clamp((t-hold)/crossingSeconds,0,1);
 // Constant-speed passage, slowing over the final/first 5% of each leg.
 const ramp=.05;
 const travel=u<ramp?u*u/(2*ramp):u>1-ramp?1-ramp-(1-u)*(1-u)/(2*ramp):u-ramp/2;
 const fraction=travel/(1-ramp),d=(reverse?1-fraction:fraction)*route.length;
 const position=atDistance(route,d),ahead=atDistance(route,d+(reverse?-25:25)),behind=atDistance(route,d+(reverse?25:-25));
 const direction=ahead.subtract(behind).normalize();
 const speedFactor=t<=hold?0:Math.min(1,u/ramp,(1-u)/ramp);
 return {position,heading:Math.atan2(direction.x,direction.z),moving:t>hold&&u<1,speedFactor,distance:d,travelSign:reverse?-1:1};
}

function assemble(batches,materials){
 const root=new GroundPart();
 for(let i=0;i<batches.length;i++){
  const mesh=new GroundPart(batches[i].finish(),materials[i]);
  mesh.castShadow=mesh.receiveShadow=true;
  root.add(mesh);
 }
 return root;
}

export function createFerry(length=84){
 const materials=[0xedece5,0x253b48,0x565b5b,0x182b35,0xc67d32].map(color=>groundStyle({color,roughness:.65,metalness:.12}));
 const batches=materials.map(()=>new TransportBatch());
 const box=(w,h,d,x,y,z,m=0)=>batches[m].box(w,h,d,x,y,z);
 // Original double-ended coastal car ferry, not a specific operator's vessel.
 const contour=[[-5,-42],[5,-42],[8,-32],[8,32],[5,42],[-5,42],[-8,32],[-8,-32]],pos=[],idx=[];
 for(const [y,s] of [[-1.3,.75],[.7,1],[3,1]])for(const [x,z] of contour)pos.push(x*s,y,z);
 for(let k=0;k<2;k++)for(let j=0;j<8;j++){const a=k*8+j,b=k*8+(j+1)%8;idx.push(a,a+8,b,b,a+8,b+8);}
 const hull=groundGeometry(pos,{indices:idx});
 batches[1].positions.push(...pos);batches[1].normals.push(...hull.attributes.normal.array);batches[1].indices.push(...idx);
 box(15.6,.3,65,0,3,0,2);
 for(const s of [-1,1]){
  box(2.5,3.2,48,s*6.2,4.65,0);box(.18,.25,68,s*7.6,4.1,0);
  for(let z=-30;z<=30;z+=5)box(.14,1.1,.14,s*7.6,3.7,z,2);
  box(10,.3,9,0,3.15,s*36,2);
  box(2,1.2,5,s*6,6.8,14,4);
  for(let z=-20;z<=20;z+=3)box(.06,1,1.8,s*7.48,5.15,z,3);
 }
 box(15,1,17,0,7,0);box(7,3,8,0,9,0);box(8,.3,9,0,10.65,0);
 for(const z of [-4.02,4.02])box(6.4,1.3,.07,0,9.35,z,3);
 for(const x of [-3.52,3.52])box(.07,1.3,6.8,x,9.35,0,3);
 box(.22,4,.22,0,12.7,0,2);box(4,.15,.15,0,13.4,0);
 for(let i=0;i<8;i++){const x=i%2?2:-2,z=-22+Math.floor(i/2)*12;box(1.8,1.2,4,x,3.8,z,i%3===0?1:0);box(1.55,.65,2,x,4.55,z,3);}
 const root=assemble(batches,materials);
 root.scale.setAll(length/84);
 return root;
}

// Convex hull with the same six stations on each quadratic bow curve.
export function createCoastalShip(){
 const materials=[0x263b49,0xf1eee5,0x344e5d].map(color=>groundStyle({color,roughness:.58,metalness:.15}));
 const batches=materials.map(()=>new TransportBatch());
 const box=(x,y,z,w,h,d,m)=>batches[m].box(w,h,d,x,y,z);
 const outline=[[-8,-56],[8,-56],[10,-43],[10,33]];
 function arc(bx,bz,cx,cz){
  const [ax,az]=outline.at(-1);
  for(let i=1;i<=6;i++){
   const t=i/6,u=1-t;
   outline.push([u*u*ax+2*t*u*bx+t*t*cx,u*u*az+2*t*u*bz+t*t*cz]);
  }
 }
 arc(8,48,0,56);arc(-8,48,-10,33);outline.push([-10,-43]);
 const hull=batches[0];
 for(let i=0;i<outline.length;i++){
  const [x,z]=outline[i],[a,b]=outline[(i+1)%outline.length],j=hull.positions.length/3;
  const n=new Vector3(b-z,0,x-a).normalize();
  hull.positions.push(x,-1,z,x,4,z,a,-1,b,a,4,b);
  for(let k=0;k<4;k++)hull.normals.push(n.x,0,n.z);
  hull.indices.push(j,j+1,j+2,j+2,j+1,j+3);
  hull.positions.push(0,4,0,a,4,b,x,4,z,0,-1,0,x,-1,z,a,-1,b);
  for(let k=0;k<6;k++){hull.normals.push(0,k<3?1:-1,0);hull.indices.push(j+4+k);}
 }
 for(let deck=0;deck<3;deck++){
  const y=5.5+deck*2.7;box(0,y,-5-deck*3,18-deck*2,2.6,82-deck*12,1);
  for(const side of [-1,1])for(let z=-36+deck*3;z<27-deck*3;z+=3.2)box(side*(9-deck+.025),y+.3,z,.06,1.05,1.9,2);
 }
 box(0,14,17,13,2.5,8,1);box(0,14.4,21.05,11,1,.08,2);
 box(0,14,-20,5,5,6,0);box(0,17,16,.25,4,.25,1);
 const root=assemble(batches,materials);
 root.name='Coastal passenger ship · 112 m';
 return root;
}
export function createShowcaseVessels(scene,{renderer,site=origin,extraBoats=0,waterDemo=false,legacyFerry=false,airportTraffic=false,coastalShip=false,coastalShipCount=1,deferInitialVisibility=false}={}){
 const root=attachGround(scene,new GroundPart());root.name='Moldefjord ferry and leisure traffic';root.visible=false;
 const featured={ferry:null};
 let mainFerry=null;
 const entries=[],resources=new Set(),abort=new AbortController();let disposed=false;
 async function load(name){
  const template=await vesselTemplate(renderer,name,abort.signal);
  if(disposed){template.dispose();throw new Error('Vessel scene closed');}
  resources.add(template);
  return template;
 }
 const add=(model,route,crossing,phase,length,mooring=null)=>{
  const group=new GroundPart();
  if(deferInitialVisibility)group.visible=false;
  const foam=createVesselWake(length*(length>40?6:3.5),length*(length>40?4.8:2.9));
  foam.position.z-=length*.48;
  const shadow=model===mainFerry?ferryWaterShadow():null;
  if(shadow)group.add(shadow);
  group.add(model);group.add(foam);foam.visible=!mooring;root.add(group);
  entries.push({group,model,foam,route,crossing,phase,length,mooring,shadow,baseHeight:model.position.y});
  return group;
 };
 const ready=(async()=>{
  const response=await fetch('/scenery/molde/ferry-routes.json',{signal:abort.signal});if(!response.ok)throw Error('Ferry route data unavailable');
  const data=await response.json();if(disposed)return;
  // Gameplay starts the two Molde services near the town end of their REAL
  // routes. Showcase staging is preserved; no ferry is relocated off-route.
  const moldeVestnesId=16797483;
  let vestrefjord=null;
  try {
   const template=await load(legacyFerry?'mf-vestrefjord':'mf-vestrefjord-r6');
   vestrefjord=template.instantiate();
   if(!legacyFerry)vestrefjord.position.y=-.46;
   vestrefjord.add(createFerryDeckCars(!legacyFerry));
  }catch(error){
   if(disposed)return;
   console.warn('MF Vestrefjord unavailable, using procedural ferry',error);
  }
  mainFerry=vestrefjord;
  const mainCrossing=[moldeVestnesId,108.8,2100,waterDemo ? .25 : airportTraffic ? .43 : .15];
  const specs=waterDemo?[mainCrossing]:[mainCrossing,[73267813,60,2400,airportTraffic?.075:.62],[44935360,65,900,.35]];
  for(const [id,length,crossing,phase] of specs){
   const source=data.elements.find(r=>r.id===id);
   if(!source)continue;
   const model=(id===moldeVestnesId&&vestrefjord)||createFerry(length);
   const group=add(model,makeVesselRoute(source.geometry,site),crossing,phase,length);
   if(waterDemo&&id===moldeVestnesId)featured.ferry=group.position;
  }
  if(waterDemo)return;
  if(coastalShip){
   const source=data.elements.find(r=>r.id===16797483);
   if(source){const route=makeVesselRoute(source.geometry,site);
    // Reuse the established water corridor, stopping offshore instead of
    // sending a larger hull into the ferry berth. This is scenic traffic.
    if(route.length>1600){
     const points=[atDistance(route,600),...route.points.filter((_,i)=>route.lengths[i]>600&&route.lengths[i]<route.length-600),atDistance(route,route.length-600)];
     const lengths=[0];for(let i=1;i<points.length;i++)lengths.push(lengths.at(-1)+Vector3.Distance(points[i],points[i-1]));
     const corridor={points,lengths,length:lengths.at(-1)},template=createCoastalShip();
     // Share geometry/materials; stagger the ships along the offshore corridor.
     const fleet=[[112,.29],[120,.05],[132,.17],[144,.41]];
     for(const [length,phase] of fleet.slice(0,Math.max(1,Math.min(4,Math.floor(coastalShipCount))))){
      const ship=new GroundPart();
      for(const batch of template.children){
       const part=new GroundPart(batch.geometry,batch.material);
       part.castShadow=part.receiveShadow=true;ship.add(part);
      }
      ship.scale.setAll(length/112);ship.name=`Coastal passenger ship · ${length} m`;
      add(ship,corridor,2200,phase,length);
     }
    }
   }
  }
  const paths=await (await fetch('/scenery/molde/boat-paths.json',{signal:abort.signal})).json();
  if(airportTraffic){const response=await fetch('/scenery/molde/airport-boat-paths.json',{signal:abort.signal});if(!response.ok)throw Error('Airport boat routes unavailable');paths.push(...await response.json());}
  const moorings=await (await fetch('/scenery/molde/harbour-boats.json',{signal:abort.signal})).json();
  // Extra traffic shares validated water-only paths, never random land offsets.
  const trafficCount=paths.length+Math.max(0,Math.min(24,Math.floor(extraBoats)));
  const names=['boat-speed-a','boat-sail-a','boat-fishing-small'];
  for(let k=0;k<names.length;k++){
   const template=await load(names[k]);
   const {center,size}=template;
   for(let i=k;i<trafficCount+moorings.length;i+=3){
    const mooring=i>=trafficCount?moorings[i-trafficCount]:null;
    const model=template.instantiate(),length=k===0?8:k===1?11:10,s=length/size.z;
    model.scale.setAll(s);model.position.set(-center.x*s,-.18*size.y*s,-center.z*s);
    const route=mooring?null:makeVesselRoute(paths[i%paths.length],site);
    add(model,route,k===0?330:650,i*.073,length,mooring);
   }
  }
 })().catch(e=>{if(!disposed)console.warn('Showcase vessel loading:',e);});
 const sun=renderer?.sun;
 return {root,ready,featured,update(seconds,visible,viewer=null){
  root.visible=visible;
  if(!visible)return;
  for(const e of entries){
   const p=e.mooring?{position:vesselPoint(e.mooring.lat,e.mooring.lon,site),heading:e.mooring.heading,moving:false}:vesselPose(e.route,seconds,e.crossing,e.phase);
   e.group.visible=!viewer||((p.position.x-viewer.x)**2+(p.position.y-viewer.y)**2+(p.position.z-viewer.z)**2)<(e.crossing>800?20000:8000)**2;
   if(!e.group.visible)continue;
   const bob=.035*Math.sin(seconds*.7+e.phase*20);
   e.group.position.copyFrom(p.position);e.group.rotation.y=p.heading;
   e.model.position.y=e.baseHeight+bob;
   e.model.rotation.z=.008*Math.sin(seconds*.55+e.phase*20);
   if(e.shadow&&sun){
    const {x,y,z}=sun.direction;
    const c=Math.cos(p.heading),s=Math.sin(p.heading);
    e.shadow.material.uniforms.offset.value.set(x*c-z*s,-x*s-z*c).scaleInPlace(1/Math.max(.24,-y));
    e.shadow.visible=y<0;
   }
   e.foam.visible=!!p.moving;
   if(!p.moving)continue;
   const foam=e.foam,geometry=foam.geometry,length=geometry.parameters.height;
   foam.scale.y=.18+.82*p.speedFactor;
   foam.position.z=-length*.5*foam.scale.y-e.length*.48;
   foam.material.uniforms.time.value=seconds;
   foam.material.uniforms.strength.value=p.speedFactor;
   // Trace the travelled channel at each row of the ribbon. Older foam stays
   // in the previous heading through bends instead of swinging with the stern.
   if(geometry.parameters.heightSegments>1&&Math.floor(seconds*5)!==e.trailTick){
    e.trailTick=Math.floor(seconds*5);
    const positions=geometry.attributes.position,rows=geometry.parameters.heightSegments;
    const sin=Math.sin(p.heading),cos=Math.cos(p.heading);
    for(let row=0;row<=rows;row++){
     const age=1-row/rows,astern=age*length*foam.scale.y;
     const d=p.distance-p.travelSign*(astern+e.length*.48);
     const past=atDistance(e.route,d).subtract(p.position);
     const lateral=past.x*cos-past.z*sin;
     const forward=past.x*sin+past.z*cos;
     // Across a berth the planned route ends. Let the contracted trail fade
     // straight out instead of folding the strip onto the endpoint.
     const inRoute=d>=0&&d<=e.route.length;
     const y=inRoute?(-forward+foam.position.z)/foam.scale.y:(age-.5)*length;
     for(let edge=0;edge<2;edge++)
      positions.array.set([(edge-.5)*geometry.parameters.width+(inRoute?lateral:0),y],3*(row*2+edge));
    }
    positions.needsUpdate=true;geometry.computeBoundingSphere();
   }
  }
 },dispose(){if(disposed)return;
  disposed=true;abort.abort();
  const styles=new Set();
  root.traverse(part=>{
   part.onRelease?.();
   if(part.material?.userData)styles.add(part.material);
  });
  root.removeFromParent();
  for(const style of styles)style.dispose();
  for(const resource of resources)resource.dispose();
  entries.length=root.children.length=0;
  resources.clear();}};
}

import {batchStaticProp} from './static-batches.js';
import {createBuildingContact} from './bjorli-building-contact.js';
import {createGroundChangeTracker} from './bjorli-ground-changes.js';
import {createSceneryRefreshGate} from '../scenery-refresh.js';
import {createBjorliGroundDetails,createContactTexture} from './bjorli-airfield-details.js';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {parkGlider} from '../../aircraft/parked-glider.js';
import {airfieldPoint,createBjorliApron,weatherAirfieldMaterial,AIRFIELD_FRAME} from './bjorli-airfield-surfaces.js';

// Footprints from the existing OSM extract; facade and apron details interpreted.
export const BJORLI_BUILDINGS=[
 {asset:'hangar',x:229.0,z:230.8,angle:2.616,mapX:230.8,mapZ:233.1},
 {asset:'clubhouse',x:264.4,z:241.0,angle:1.035,mapX:266.9,mapZ:241.1},
];
export const BJORLI_PARKED_AIRCRAFT=[
 {asset:'discus2b',localX:-18,localZ:38,span:15,heading:.08},
 {asset:'discus2b',localX:4,localZ:38,span:15,heading:-.10},
 {asset:'eurofox2k',localX:18,localZ:60,span:9.125,heading:.3},
];
// The scene's normal matrix walk also descends into invisible groups.
// Keep the parked models resident, but defer the walk while the entire
// airfield is out of range. Terrain and asset updates can still arrive.
export class BjorliFacilities extends THREE.Group {
 updateMatrixWorld(force){
  if(!this.visible){
   this.matrixWorldNeedsUpdate=true;
   return;
  }
  super.updateMatrixWorld(force);
 }
}

export function createBjorliAirfield({scene,sampleHeight,sampleWind,windClock,sceneryLoader,isReady,onReplace,terrainRings,getTerrainRevision=()=>undefined,onGroundRefresh=()=>{}}){
 const batch=new URLSearchParams(globalThis.location?.search).get('m75')!=='0';
 const root=new BjorliFacilities();root.name='Bjorli authored club facilities';root.userData.sceneryShadowRevision=0;scene.add(root);
 root.userData.cacheAirfieldCasters=batch;
 const loader=new GLTFLoader(),pending=[],errors=[];let disposed=false,apron=null,buildingContact=null,groundRefreshes=0,enabled=true;
 const groundRefresh=createSceneryRefreshGate();
 const changedArea=createGroundChangeTracker(terrainRings);
 const status={loaded:0,total:BJORLI_BUILDINGS.length+BJORLI_PARKED_AIRCRAFT.length+1,errors,grounded:false};
 const urls={discus2b:'/models/discus-2b/discus-2b-lod2.glb',eurofox2k:'/models/eurofox-2k/eurofox-2k.glb'};
 const cache=new Map();
 const equipment=createBjorliGroundDetails();root.add(equipment);
 const contactMaterial=new THREE.MeshBasicMaterial({map:createContactTexture(),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-5,polygonOffsetUnits:-5});
 const contactGeometry=new THREE.PlaneGeometry(1,1);
 function contact(x,z,width,depth,angle){const shadow=new THREE.Mesh(contactGeometry,contactMaterial);shadow.rotation.set(-Math.PI/2,0,0);shadow.rotation.z=-angle;shadow.scale.set(width,depth,1);shadow.position.set(x,0,z);root.add(shadow);return shadow;}

 const load=url=>{if(!cache.has(url))cache.set(url,loader.loadAsync(url));return cache.get(url);};
 function finish(model){model.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});}
 async function building(spec){
  const {scene:model}=await load(`/models/bjorli/${spec.asset}.glb?v=surface-pass-5`);
  if(disposed){release(model);return;}
  const ground={value:0};
  model.traverse(o=>{for(const m of Array.isArray(o.material)?o.material:[o.material])if(m)weatherAirfieldMaterial(m,ground);});
  finish(model);model.name=`Bjorli ${spec.asset}`;model.rotation.y=spec.angle;model.position.set(spec.x,0,spec.z);
  if(batch)batchStaticProp(model);
  pending.push({model,spec,ground});root.add(model);status.loaded++;
 }
 async function aircraft(spec){
  const source=await load(urls[spec.asset]),model=source.scene.clone(true);
  if(disposed){release(source.scene);return;}
  // Remove in-flight crew and instrumentation that cannot be seen from outside.
  model.traverse(o=>{if(/pilot|crew|camera|collision|shadow|propdisk|prop_disc/i.test(o.name))o.visible=false;});
  model.updateMatrixWorld(true);const bounds=new THREE.Box3().setFromObject(model),size=bounds.getSize(new THREE.Vector3());model.scale.multiplyScalar(spec.span/size.x);
  // Existing models have the same +Z flight frame as the runtime aircraft.
  model.rotation.y=Math.PI;model.updateMatrixWorld(true);
  let parked;
  if(spec.asset==='discus2b')parked=parkGlider(model);
  else{parked=new THREE.Group();parked.add(model);model.rotation.x=-.18;model.updateMatrixWorld(true);const box=new THREE.Box3().setFromObject(model),center=box.getCenter(new THREE.Vector3());model.position.x-=center.x;model.position.z-=center.z;model.position.y-=box.min.y;}
  const holder=new THREE.Group();holder.add(parked);holder.rotation.y=AIRFIELD_FRAME.angle+spec.heading;
  const pos=airfieldPoint(spec.localX,spec.localZ);holder.position.set(pos.x,0,pos.z);holder.name=`Bjorli parked ${spec.asset}`;finish(holder);root.add(holder);
  if(batch)batchStaticProp(holder);
  pending.push({model:holder,spec:{...pos,asset:spec.asset},aircraft:true,contact:contact(pos.x,pos.z,spec.asset==='eurofox2k'?5:3,spec.asset==='eurofox2k'?5:7,holder.rotation.y)});status.loaded++;
 }
 const ready=Promise.allSettled([
  ...[...BJORLI_BUILDINGS,{asset:'community',x:230.8,z:233.1,angle:2.602}].map(building),
  ...BJORLI_PARKED_AIRCRAFT.map(aircraft),
 ]).then(results=>{for(const result of results)if(result.status==='rejected'){errors.push(String(result.reason));console.warn('Bjorli detail asset unavailable',result.reason);}});
 root.visible=false;
 function update(viewer,time=performance.now()*.001){
  if(disposed||!isReady())return;
  if(!apron){buildingContact=createBuildingContact(BJORLI_BUILDINGS,sampleHeight);root.add(buildingContact);apron=createBjorliApron(sampleHeight,sceneryLoader);root.add(apron);}
  const refresh=groundRefresh(getTerrainRevision(),status.loaded,time);
  if(refresh){
   // All apron vertices, contact patches and equipment anchors lie within
   // 100 m of the authored origin. New models can arrive between revisions.
   const {x,z}=AIRFIELD_FRAME;
   const local=refresh.terrainChanged&&changedArea()(x-100,z-100,x+100,z+100);
   let surfaceChanged=false,castersChanged=refresh.assetsChanged;
   if(local||!status.grounded){
    const contactChanged=buildingContact.userData.refresh();
    surfaceChanged=apron.userData.updateGround()||contactChanged;
    if(equipment.userData.updateGround(sampleHeight))castersChanged=true;
   }
   if(local||refresh.assetsChanged)for(const item of pending){
    if(item.placed&&!local)continue;
    const ground=sampleHeight(item.spec.x,item.spec.z),h=ground+(item.aircraft ? .21 : .02);
    if(item.placed&&item.model.position.y===h)continue;
    castersChanged=true;
    item.model.position.y=h;
    if(item.contact)item.contact.position.y=ground+.23;
    if(item.ground)item.ground.value=h;
    if(!item.placed&&BJORLI_BUILDINGS.some(b=>b.asset===item.spec.asset))
     onReplace?.(item.spec.mapX??item.spec.x,item.spec.mapZ??item.spec.z);
    item.placed=true;
   }
   // Pavement and building contact receive light but do not cast shadows.
   if(castersChanged)root.userData.sceneryShadowRevision++;
   if(castersChanged||surfaceChanged)onGroundRefresh(++groundRefreshes);
   status.grounded=true;
  }
  if(enabled&&sampleWind&&(!viewer||Math.hypot(viewer.x-245,viewer.z-235)<1200))equipment.userData.updateWind(windClock?.()??time,sampleWind);
  root.visible=enabled&&(!viewer||Math.hypot(viewer.x-245,viewer.z-235)<4500);
 }
 function release(model){const geometries=new Set(),materials=new Set(),textures=new Set();model.traverse(o=>{if(o.geometry)geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])if(m){materials.add(m);for(const v of [...Object.values(m),...Object.values(m.userData||{})])if(v?.isTexture)textures.add(v);}});geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());textures.forEach(t=>t.dispose());}
 function dispose(){disposed=true;scene.remove(root);release(root);}
 return {root,ready,status,update,dispose,setVisible(value){enabled=Boolean(value);root.visible=enabled;}};
}

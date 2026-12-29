import {GroundPart,attachGround} from '../airfield/ground.js';
import {m75,m79} from './field-features.js';
import {batchStaticProp} from './static-batches.js';
import {sampleLodSurfaceHeight} from '../terrain/terrain-clipmap.js';
import {createBuildingContact} from './bjorli-building-contact.js';
import {createGroundChangeTracker} from './bjorli-ground-changes.js';
import {createSceneryRefreshGate} from '../scenery-refresh.js';
import {createBjorliGroundDetails} from './bjorli-airfield-details.js';
import {loadFacility} from './facility-glb.js';
import {createBjorliApron,AIRFIELD_FRAME} from './bjorli-airfield-surfaces.js';

import {BJORLI_BUILDINGS} from './building-sites.js';
export {BJORLI_BUILDINGS};
export const BJORLI_FACILITIES=[
 ...BJORLI_BUILDINGS,
 {asset:'community',...AIRFIELD_FRAME},
];
export function createBjorliAirfield({scene,loadModel=loadFacility,sampleHeight,sampleWind,windClock,sceneryLoader,apronWear,isReady,onReplace,terrainRings,getTerrainRevision=()=>undefined,onGroundRefresh=()=>{}}){
 const batch=new URLSearchParams(globalThis.location?.search).get('m75')!=='0';
 const root=attachGround(scene,new GroundPart());root.name='Bjorli authored club facilities';root.userData.sceneryShadowRevision=0;
 root.userData.cacheAirfieldCasters=batch;
 const controller=new AbortController(),pending=[],errors=[];let disposed=false,apron=null,buildingContact=null,groundRefreshes=0,enabled=true;
 const groundRefresh=createSceneryRefreshGate();
 const changedArea=createGroundChangeTracker(terrainRings);
 const status={loaded:0,total:BJORLI_FACILITIES.length,errors,grounded:false};
 const equipment=apronWear?.equipment??createBjorliGroundDetails();
 if(apronWear)apronWear.equipment=null;
 attachGround(root,equipment);
 async function building(spec){
  const model=await loadModel(`/models/bjorli/${spec.asset}.glb?v=baked-6`,controller.signal);
  if(disposed){model.dispose();return;}
  if(m75&&spec.asset!=='community')model.traverse(o=>{
   if(!o.material)return;
   const m=o.material;
   if(m.name.startsWith('Standing seam')){m.roughness=.36;m.metalness=.38;}
   if(m.name.startsWith('Weathered pale')){m.aoMapIntensity=1.18;m.userData.analyticalLightAO=.74;}
   if(m.name.startsWith('Blue grey glazing')){m.roughness=.095;m.metalness=.08;}
  });
  model.name=`Bjorli ${spec.asset}`;model.rotation.y=spec.angle;model.position.set(spec.x,0,spec.z);
  if(batch)batchStaticProp(model);
  pending.push({model,spec});attachGround(root,model);status.loaded++;
 }
 const ready=Promise.allSettled(BJORLI_FACILITIES.map(building)).then(results=>{for(const result of results)if(!disposed&&result.status==='rejected'){errors.push(String(result.reason));console.warn('Bjorli detail asset unavailable',result.reason);}});
 root.visible=false;
 // Seat roadside plants on the displayed near grid. The swale lies
 // wholly within the flat 55 m runway grading band.
 // Resolve local ring getters once per synchronous ground refresh. Keep
 // the original interpolation, order and fallback for every sampled point.
 let bankRings=[];
 function snapshotBanks(){
  bankRings=[];
  for(const {mesh,bounds,segments,heightOffset} of terrainRings??[]){
   if(mesh?.visible&&bounds)bankRings.push({mesh,bounds,segments,heightOffset});
  }
 }
 function bankHeight(x,z){
  for(const ring of bankRings){
   const b=ring.bounds;
   if(x<b.minX||x>b.maxX||z<b.minZ||z>b.maxZ)continue;
   const h=sampleLodSurfaceHeight(ring,x,z);
   if(Number.isFinite(h))return h;
  }
  return sampleHeight(x,z);
 }
 function prepareApron(){
  if(disposed||apron)return;
  buildingContact=createBuildingContact(BJORLI_BUILDINGS,sampleHeight);
  attachGround(root,buildingContact);
  snapshotBanks();
  apron=createBjorliApron(sampleHeight,sceneryLoader,bankHeight,apronWear);
  attachGround(root,apron);
 }
 function update(viewer,time=performance.now()*.001){
  if(disposed||!isReady())return;
  prepareApron();
  const refresh=groundRefresh(getTerrainRevision(),status.loaded,time);
  if(refresh){
   // All apron vertices, contact patches and equipment anchors lie within
   // 100 m of the authored origin. New models can arrive between revisions.
   const {x,z}=AIRFIELD_FRAME;
   const affected=refresh.terrainChanged&&changedArea();
   const local=affected&&affected(x-100,z-100,x+100,z+100);
   const banksChanged=m79&&affected&&affected(-397,-286,397,286);
   if(banksChanged||local||!status.grounded)snapshotBanks();
   if(banksChanged&&!local&&status.grounded)apron.userData.refreshBanks();
   let surfaceChanged=false,castersChanged=refresh.assetsChanged;
   if(local||!status.grounded){
    const contactChanged=buildingContact.userData.refresh();
    surfaceChanged=apron.userData.updateGround()||contactChanged;
    if(equipment.userData.updateGround(sampleHeight))castersChanged=true;
   }
   if(local||refresh.assetsChanged)for(const item of pending){
    if(item.placed&&!local)continue;
    const h=sampleHeight(item.spec.x,item.spec.z)+.02;
    if(item.placed&&item.model.position.y===h)continue;
    castersChanged=true;
    item.model.position.y=h;
    if(!item.placed&&BJORLI_BUILDINGS.some(b=>b.asset===item.spec.asset))
     onReplace?.(item.spec.mapX??item.spec.x,item.spec.mapZ??item.spec.z);
    item.placed=true;
   }
   // Pavement and building contact receive light but do not cast shadows.
   if(castersChanged)root.userData.sceneryShadowRevision++;
   if(castersChanged||surfaceChanged)onGroundRefresh(++groundRefreshes);
   status.grounded=true;
  }
  equipment.userData.updateDetail(viewer);
  if(enabled&&sampleWind&&(!viewer||Math.hypot(viewer.x-245,viewer.z-235)<1200))equipment.userData.updateWind(windClock?.()??time,sampleWind);
  root.visible=enabled&&(!viewer||Math.hypot(viewer.x-245,viewer.z-235)<4500);
 }
 function dispose(){
  if(disposed)return;
  disposed=true;
  controller.abort();
  root.dispose();
  pending.length=0;
  bankRings.length=0;
 }
 return {root,ready,status,prepareApron,update,dispose,setVisible(value){enabled=Boolean(value);root.visible=enabled;}};
}

import {loadYards,yardEnabled} from '../bjorli/yard-map.js';
import {localForest} from '../bjorli/bjorli-forest.js';
import {field} from '../bjorli/field-features.js';
import {m79} from '../bjorli/m79.js';
import {m78,approachPriority} from '../bjorli/m78.js';
import {createRegionalForest} from './regional-forest.js';
import {Quaternion,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {viewpoint,rotationOf,forwardOf} from './forest-view.js';
import {loadBotanical} from './botanical-models.js';
import {loadTreePhoto} from './forest-texture.js';
import {createHabitat,TILE,SAMPLES,STRIDE,GRAVEL,LITTER,FLOOR_PROBE} from './habitat.js';
import {enlbMaterials,enlbRegional} from '../bjorli/te3-trial.js';
import {vegetationCandidates} from './vegetation-studio-data.js';
import {createRegionalCover} from './regional-cover.js';
import {loadWorldCover} from './worldcover.js';
import {loadSR16,sr16TilesAt} from './sr16.js';
import {forestMaterials,foliageColour,loadPlantMaps} from './foliage.js';
import {crownRelief} from './forest-relief.js';
import {createForestGroup,createForestBatches} from './forest-batches.js';
import {detailMask,MID_LIMIT,GRASS_FADE,LOCAL_GRASS,LOCAL_MEADOW,floorWindow,DEBRIS_FADE} from './forest-detail.js';
import {advanceVegetationWork} from './vegetation-work.js';
import {createGroundChangeTracker} from '../bjorli/bjorli-ground-changes.js';
export {createVegetationExclusionIndex,isMappedVegetationExclusion} from './habitat.js';

export const QUALITY={
  low:{budget:40000,density:.34,detail:.57,range:5100,halfDensity:1620},
  medium:{budget:100000,density:.63,detail:.77,range:7600,halfDensity:1820},
  high:{budget:250000,density:1,detail:1,range:10000,halfDensity:2260},
  ultra:{budget:410000,density:1.36,detail:1.22,range:10000,halfDensity:2730}
};
const norwegianTrees=[0x454f39,0x626638,0x838963,0x848660,0x707852];
const defaults={quality:'high',adaptive:false,density:1,height:1,species:'auto',variation:1,shadows:1,lodScale:1,debug:false,onlyLod:-1};
const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
function retention(density,d,halfDensity){
  const r=d/halfDensity;
  return density/(1+r*r*r);
}
const tileId=(x,z)=>x+z*65536;
const CONTACT_RANGE=850;
// Keep the same ranked positions in every direction out to the local hills.
// Only the camera sector gets the long tail of the regional forest.
function cacheRadius(preset){
  return Math.min(3328,Math.sqrt(preset.budget)*6.4);
}
const empty=()=>({generated:0,submitted:0,visible:0,groundCover:0,heather:0,shrubs:0,gravel:0,litter:0,shadowInstances:0,tiles:0,turnInstances:0,
  lod:[0,0,0,0],batches:0,treeTriangles:0,mappedRejected:0,classifierRejected:0});
function inside(planes,x,y,z,pad) {
  for(let i=0;i<6;i++){
    const {normal:n,d:c}=planes[i];
    if(x*n.x+y*n.y+z*n.z+c < -pad)return false;
  }
  return true;
}
function shifted(a,camera,metres,cosine) {
  return !a||a.aspect!==camera.aspect||((a.position.x-camera.position.x)**2+(a.position.y-camera.position.y)**2+(a.position.z-camera.position.z)**2)>metres*metres||
    Math.abs(Quaternion.Dot(a.rotation,rotationOf(camera)))<Math.sqrt((1+cosine)*.5)||Math.abs(camera.projectionMatrix.elements[5]-a.fov)>.025;
}
// Start filling a leading edge a few frames before it crosses the guard
// band. Ordinary flight never needs the supplementary pages.
const corner=new Vector3();
function exposed(view,camera,motion){
  const e=camera.projectionMatrix.elements;
  for(let x=-1;x<=1;x+=2)for(let y=-1;y<=1;y+=2){
    corner.set((x+e[8])/e[0],(y+e[9])/e[5],-1).normalize().applyRotationQuaternionInPlace(rotationOf(camera));
    for(let i=0;i<4;i++){
      const n=view.padded[i].normal;
      const lead=Math.min(.42,6*(Math.max(0,-Vector3.Dot(n,motion.turn))+motion.roll));
      if(Vector3.Dot(n,corner)<lead-.095)return true;
    }
  }
  return false;
}

function covered(view,x,y,z,height){
  const dx=x-view.position.x,dy=y-view.position.y,dz=z-view.position.z;
  return inside(view.padded,x,y,z,view.reserve+6+height+.115*Math.sqrt(dx*dx+dy*dy+dz*dz));
}

// Bound all possible crown centres in a tile, including height adjustments.
// Stale bounds are ignored during the terrain contact pass.
function boundTile(tile){
  const a=tile.data;
  let min=Infinity,max=-Infinity,height=0;
  for(let i=0;i<a.length;i+=STRIDE){
    min=Math.min(min,a[i+1]);max=Math.max(max,a[i+1]);height=Math.max(height,a[i+3]);
  }
  tile.minY=min;tile.maxY=max;tile.maxHeight=height;
}

export function createVegetation(options){
  const {scene,renderer,camera,location,sampleHeight,isReady=()=>true,terrainRevision=()=>0,onCounts,studioOnly=false}=options;
  const settings={...defaults,...options.settings};
  // Only Bjorli uses the surveyed stands, yards and local pigments.
  // Flight sites share the detailed mesh, spray and grass fade paths.
  const params=new URLSearchParams(globalThis.location?.search);
  const features=location.icao==='ENLB'&&!studioOnly?field:null;
  const forestRealism=location.icao==='ENLB'&&!!options.terrainRings&&!studioOnly&&
    params.get('forestRealism')!=='0';
  const understory=forestRealism&&!options.cinematicTrees&&params.get('scenery12')!=='0';
  const detailedFlora=forestRealism&&params.get('scenery12')!=='0'&&params.get('scenery13')!=='0';
  const norwegian=detailedFlora&&options.scenery26&&params.get('scenery35')!=='0';
  const bjorliForest=localForest&&detailedFlora;
  const te3Forest=bjorliForest&&enlbMaterials(params);
  const needleDetail=bjorliForest&&enlbRegional(params);
  // All rendered sites share the same mesh and atlas convention. Terrain
  // trial flags still control local data, never the tree pack selection.
  const botanical=!!renderer&&params.get('botanical')!=='0';
  const regionalFlora=!!options.flightFlora&&location.icao!=='ENLB'&&!studioOnly&&
    ['forestRealism','scenery12','scenery13'].every(key=>params.get(key)!=='0');
  const naturalFlora=bjorliForest||regionalFlora;
  const rockPlants=norwegian&&options.rockPlants===true;
  const closeFlora=(rockPlants||regionalFlora)&&params.get('scenery54')!=='0';
  const floraDetail=closeFlora&&params.get('scenery55')!=='0'&&params.get('floraDetail')!=='0';
  const summer=!regionalFlora&&floraDetail&&params.get('scenery56')==='1';
  const floorRange=naturalFlora?LOCAL_GRASS.end:options.cinematicTrees&&location.icao==='ENLB'&&!studioOnly?GRASS_FADE.end:77;
  const meadowEnd=naturalFlora?LOCAL_MEADOW.end:23;
  const small=naturalFlora?floorWindow(16,meadowEnd,14):{steps:2,radius:39};
  const large=naturalFlora?floorWindow(64,floorRange,42):{steps:3,radius:179};
  const root=createForestGroup(scene);
  renderer?.forests?.add(root);
  const {uniforms:u,materials}=forestMaterials(options);
  if(renderer&&!options.cinematicTrees)u.branchMap.value=options.reliefMap??crownRelief();
  if(features)for(const material of materials)material.userData.fieldFeatures=features;
  if(forestRealism||regionalFlora)for(const material of materials)material.userData.forestRealism=true;
  if(naturalFlora)for(const material of materials)material.userData.naturalFlora=true;
  if(bjorliForest)for(const material of materials)material.userData.bjorliForest=true;
  // The colour response spans close shoots, cluster meshes and both
  // impostor levels. Keep the projected shadow material unchanged.
  function syncReferenceForest(){
    if(te3Forest)for(const material of materials){
      if(material.forestLevel<4)material.userData.te3Forest=settings.species==='auto';
    }
  }
  syncReferenceForest();
  if(detailedFlora){
    // Share the foliage colours across mesh levels and impostors. Keep
    // spruce cooler than pine and the bilberry/heather layer in shade.
    // Shift toward the muted olive of ENLB aerial woodland crops. Leave
    // sky fill and per-stand photo chroma in the shared lighting path.
    const palette=needleDetail?
      [...norwegianTrees,0x6a7044,0x645d36,0x748441]:summer?
      [0x224638,0x465f39,0x709139,0x788c40,0x507d38,0x596d33,0x666435,0x74873e]:norwegian?
      [0x354f3c,0x536738,0x71913f,0x798b3e,0x557d37,0x5f7038,0x645d36,0x748441]:
      [0x36543f,0x526843,0x759348,0x7b8b49,0x638441,0x626d36,0x505e2f,0x748840];
    palette
      .forEach((colour,i)=>u.palette.value[i]=foliageColour(colour));
  }
  if(detailedFlora||regionalFlora)for(const material of materials)material.userData.detailedFlora=true;
  if(rockPlants)for(const material of materials)material.userData.rockPlants=true;
  if(closeFlora)materials[0].userData.closeFlora=true;
  if(closeFlora&&params.get('scenery55')!=='0')materials[0].userData.foldedSprays=true;
  if(floraDetail)materials[0].userData.floraDetail=true;
  if(summer)materials[0].userData.summer=true;
  if(understory||regionalFlora)materials[0].userData.understory=true;
  const batches=createForestBatches(root,materials,forestRealism||regionalFlora,options.siteFrame,renderer?.engine?.isWebGPU);
  let front=batches.a,back=batches.b;
  const stats={...empty(),forestRealism,understory,detailedFlora,naturalFlora,pending:true,bytes:0,workMs:0,mode:'instanced-forest'};
  const controller=new AbortController(),signal=controller.signal;
  const cache=new Map();
  const canopy=options.canopy;
  if(canopy)for(const material of materials)material.userData.canopy=canopy;
  function canopyTile(x,z){
    const tile=cache.get(tileId(x,z));
    return tile??null;
  }
  const changedArea=options.terrainRings&&createGroundChangeTracker(options.terrainRings);
  if(changedArea)stats.reusedGroundTiles=0;
  let cover=options.worldCover,mapsReady=!renderer,atlasBytes=0;
  let regional,coverRevision=0,forest,forestRevision=0;
  let inventory=options.sr16;
  let inventoryReady=!!inventory||studioOnly||!sr16TilesAt(location).length;
  stats.sr16=inventory?.tiles?.map(t=>t.id)??[];
  let generation=null,packing=null,plan=[],planView,packedView,lastPack=0,dirty=true,revision,revisionTime=0,epoch=0;
  let published,turn,covering=false;
  let habitat,author=[],exclusions=[],explicit=null,adaptive=1,targetQuality=1,frameStart=0,frameCount=0;
  const motion={forward:forwardOf(camera,new Vector3()),turn:new Vector3(),roll:0};
  const previousUp=new Vector3(0,1,0).applyRotationQuaternionInPlace(rotationOf(camera));
  const delta=new Vector3(),up=new Vector3();
  let lastFrame=0;
  let resident=0,serial=0,version=0,lastReport=0;
  // Streamed masks and inventory arrive independently. An epoch marks
  // work to redo, not a visibility boundary. Keep the last complete stand
  // and let any in-flight bank finish while replacements are generated.
  function refresh(){
    epoch++;generation=null;planView=null;habitat=null;dirty=true;
  }
  function invalidate(){
    clearTurn();
    canopy?.clear();
    cache.clear();resident=0;plan=[];packing=null;explicit=null;
    refresh();
  }
  function setData(data){
    author=vegetationCandidates(data);
    exclusions=data.areas.filter(area=>area.type==='exclude');
    invalidate();
  }
  if(options.studioData)setData(options.studioData);
  let yards;
  async function loadTrees(useModels){
    // Publish the entire set before making pages. Mixing legacy projections
    // with botanical meshes would select the wrong rows at both far levels.
    const attempt=new AbortController();
    const active=AbortSignal.any([signal,attempt.signal]);
    const detail=useModels||needleDetail;
    const treePhotos=detail?['fir-detail','fir-relief','bark']:['fir','fir-mask','bark'];
    try{
      return await Promise.all([
        loadPlantMaps(active,options.cinematicTrees,useModels||closeFlora,useModels||floraDetail,
          !useModels&&summer,detail,useModels),
        useModels?loadBotanical(active):null,
        (useModels||naturalFlora||(features?.m79??m79))?Promise.all(treePhotos.map(name=>loadTreePhoto(renderer.scene,name,active))):null
      ]);
    }catch(error){
      attempt.abort();
      if(!useModels||signal.aborted)throw error;
      console.warn('Falling back to procedural vegetation',error);
      return loadTrees(false);
    }
  }
  const ready=Promise.all([
    renderer&&bjorliForest&&yardEnabled?loadYards().then(bytes=>{
      if(!signal.aborted&&bytes){yards=bytes;refresh();}
    }):null,
    cover?null:loadWorldCover(location,{signal}).then(value=>{
      if(signal.aborted)return;
      cover=value;
      if(location.icao==='ENLB'&&options.terrainRings&&!studioOnly&&options.regionalCover!==false&&params.get('scenery14')!=='0'){
        regional=createRegionalCover(location,cover,{signal});
        stats.regionalCover=regional.stats;
      }
    }),
    inventoryReady?null:loadSR16(location,{signal}).then(value=>{
      if(signal.aborted)return;
      inventory=value;
      if(options.scenery26&&location.icao==='ENLB'){
        forest=createRegionalForest(location,inventory,{signal});
        stats.regionalForest=forest.stats;
      }
      stats.sr16=value.tiles.map(t=>t.id);
      inventoryReady=true;
    }),
    !renderer?null:loadTrees(botanical).then(([[crowns,sprays,branches,depth],models,photos])=>{
      if(photos&&!signal.aborted)u.firPhotos={value:photos};
      if(signal.aborted){crowns.dispose();sprays.dispose();branches?.dispose();depth?.dispose();return;}
      if(models){
        for(const material of materials)material.userData.botanical=true;
        Object.assign(materials[0].userData,{botanicalGeometry:models,closeFlora:true,floraDetail:true,summer:false});
        if(materials[0].userData.norway){
          norwegianTrees.forEach((colour,i)=>u.palette.value[i]=foliageColour(colour));
        }
      }
      stats.botanical=!!models;
      if(depth)u.crownDepth.value=depth;
      if(branches)u.branchMap.value=branches;
      u.crownMap.value=crowns;u.sprayMap.value=sprays;mapsReady=true;
      atlasBytes=Math.ceil(((photos?(models||needleDetail?9:3)*1024*1024*4:0)+crowns.image.data.byteLength+sprays.image.data.byteLength+(branches?.image.data.byteLength??0)+(depth?.image.data.byteLength??0))*4/3);
    })
  ]).catch(error=>{if(!signal.aborted)console.error('Vegetation resources unavailable',error);});
  function setSettings(values){
    clearTurn();
    const regenerate=values.species!==undefined&&settings.species!==values.species;
    Object.assign(settings,values);
    if(regenerate){syncReferenceForest();invalidate();}
    else{planView=null;packing=null;dirty=true;}
  }
  function setEnabled(value){
    clearTurn();
    root.visible=!!value;
    if(!value)canopy?.clear();
    if(!value)Object.assign(stats,empty(),{pending:false});
    else {packedView=null;dirty=true;}
  }
  function* stream(view,preset,density,halfDensity){
    const {x,y,z}=view.position,queue=[],run=++serial;
    const surround=cacheRadius(preset);
    // Snapshot the forecast for this entire resumable plan. Positions here
    // are local to the arrival site, while the prediction uses world metres.
    const lead=view.track?.near;
    const dx=lead?lead.x/(options.siteFrame?.sx??1):0,dz=lead?.z??0;
    const forward=(features?.m78??m78)?new Vector3(0,0,-1).applyRotationQuaternionInPlace(view.rotation):null;
    const corridorAGL=forward?y-(sampleHeight(x,z)??-Infinity):0;
    const tx=Math.floor(x/TILE),tz=Math.floor(z/TILE),radius=Math.ceil(preset.range/TILE)+1;
    if(!habitat)habitat=createHabitat({...options,yards,bjorliForest,te3Forest,regionalFlora,summer,norwegian,forestRealism,understory,settings,worldCover:regional?.sample??cover,sr16:forest?.sample??inventory,exclusions});
    if(explicit?.epoch!==epoch){
      const authorSurface=revision;
      const trees=author.concat(studioOnly?[]:options.treesNear?.(x,z,13500)??[]);
      const data=new Float32Array(trees.length*STRIDE);
      let used=0;
      for(let i=0;i<trees.length;i++){
        if(!(i%32))yield;
        const t=trees[i];
        if(!habitat.plant(data,used,t.x,t.z,Math.round(t.x*58+t.z*71),0,false,t))used+=STRIDE;
      }
      stats.authoredTrees=used/STRIDE;
      explicit={epoch,data:data.slice(0,used),revision:authorSurface,mappedRejected:trees.length-used/STRIDE,classifierRejected:0};
    }
    if(!studioOnly&&density>0){
      // Cache around the pilot, even behind the wings. Keep a single tile
      // and deterministic sample order when it turns into the main view.
      for(let j=tz-radius;j<=tz+radius;j++){
        yield;
        for(let i=tx-radius;i<=tx+radius;i++){
          const cx=(i+.5)*TILE,cz=(j+.5)*TILE,flat=Math.hypot(cx-x,cz-z);
          if(flat>preset.range+190)continue;
          if(flat>surround&&!inside(view.padded,cx,0,cz,460+.14*flat+Math.min(1750,flat*.34)))continue;
          const id=tileId(i,j),old=cache.get(id);
          const h=old?.epoch===epoch&&old.revision===revision?old.altitude:sampleHeight(cx,cz);
          if(!Number.isFinite(h))continue;
          const d=Math.hypot(flat,h-y);
          if(d>preset.range+270)continue;
          const rear=!inside(view.padded,cx,h,cz,315+.22*d);
          if(rear&&d>surround)continue;
          const target=clamp(Math.ceil(retention(density,Math.max(0,d-290),halfDensity)*SAMPLES/32)*32,32,SAMPLES);
          // Terrain revisions can arrive faster than a pass over the hills.
          // Fill approaching stands before revisiting distant, full ones.
          const refresh=old?.epoch===epoch&&old.revision!==revision&&old.samples>=target&&
            old.data.length>0&&Math.abs(old.altitude-h)<=1.5&&flat>CONTACT_RANGE+TILE;
          const priority=forward&&!rear&&!refresh?
            approachPriority(d,(cx-x)*forward.x+(cz-z)*forward.z,flat,corridorAGL):
            d+(rear?1800:refresh?2400:0);
          const inView=!rear&&inside(view.planes,cx,h,cz,185);
          // Finish visible slopes before extending the padded cache behind
          // the glider. Keep the local turn reserve ahead of distant work.
          let delay=inView||flat<650?0:Math.min(4600,flat*1.4);
          if(lead&&flat>650){
            const ahead=flat-Math.hypot(cx-x-dx,cz-z-dz);
            // Only promote approaching cells. Keep camera-visible terrain
            // and the immediate turn reserve ahead of speculative cache work.
            delay-=Math.min(inView?180:delay*.5,Math.max(0,ahead)*.45);
          }
          queue.push({tx:i,tz:j,id,d,target,altitude:h,rear,inView,priority:priority+delay});
        }
      }
      const agl=forward?corridorAGL:y-(sampleHeight(x,z)??-Infinity);
      view.onGround=agl<(naturalFlora?floorRange+100:152);
      view.meadow=(options.cinematicTrees||summer||naturalFlora&&floraDetail)&&agl<(naturalFlora?meadowEnd+42:30);
      if(view.onGround){
        // Independent world-anchored cells keep blade positions fixed
        // while moving. Reuse the floor stream's work and memory limits.
        if(view.meadow){
          const mx=Math.floor(x/16),mz=Math.floor(z/16);
          for(let i=mx-small.steps;i<=mx+small.steps;i++)for(let j=mz-small.steps;j<=mz+small.steps;j++){
            const d=Math.hypot((i+.5)*16-x,(j+.5)*16-z);
            if(d<small.radius)queue.push({tx:i,tz:j,id:'m'+tileId(i,j),d:d+42,target:Math.ceil(SAMPLES*(options.cinematicTrees?.43:naturalFlora?.25:.11)*Math.min(1,density)),ground:true,meadow:true});
          }
        }
        const a=Math.floor(x/64),b=Math.floor(z/64);
        for(let i=a-large.steps;i<=a+large.steps;i++)for(let j=b-large.steps;j<=b+large.steps;j++){
          const d=Math.hypot((i+.5)*64-x,(j+.5)*64-z);
          if(d<large.radius)queue.push({tx:i,tz:j,id:'g'+tileId(i,j),d:d+100,target:Math.ceil(SAMPLES*Math.min(1,density)),ground:true});
        }
      }
    }
    queue.sort((a,b)=>a.d-b.d);
    plan=queue;dirty=true;
    for(const item of queue){
      const prior=cache.get(item.id);
      if(prior)prior.run=run;
    }
    // Evict old camera sectors first. No cache growth along a cross-country leg.
    for(const [key,tile] of cache)if(tile.run<run-1||tile.run!==run&&resident>preset.budget*STRIDE*8){
      cache.delete(key);resident-=tile.data.byteLength;
    }
    // Give the uncovered foreground first access to the time slice. Fill
    // the off-axis cache before spending time on the most distant ridges.
    const work=queue.slice().sort((a,b)=>(a.priority??a.d)-(b.priority??b.d));
    // Cover visible terrain before extending individual tiles to full density.
    // Preserve the immediate foreground on low approaches. The normal pass
    // below resumes each tile at its next seed, including after a replan.
    covering=true;
    for(const item of work){
      // A refreshed mask must not restart this pass on every empty tile.
      // The full pass revalidates all cached habitat, including bare ground.
      if(cache.has(item.id)||(!item.ground&&!item.inView)||item.d>6200)continue;
      const tile={...item,epoch,run,revision,samples:0,mappedRejected:0,classifierRejected:0};
      const prefix=item.ground||item.d<1000?512:item.d<2800?256:item.d<4500?128:64;
      yield* habitat.generate(tile,Math.min(prefix,item.target),item.ground);
      resident+=tile.data.byteLength;
      if(tile.data.length)boundTile(tile);
      cache.set(item.id,tile);
      dirty=true;
    }
    covering=false;
    let count=0,rearCount=0;
    for(const item of work){
      if(item.rear?rearCount>=preset.budget*1.15:count>=preset.budget*2.65)continue;
      const prior=cache.get(item.id);
      const surface=revision;
      let tile=prior?.epoch===epoch?prior:null;
      // A rear tile can wait for a terrain refresh until it enters the
      // planning cone. Never resample the entire ring on every clipmap swap.
      if(item.rear&&tile?.samples>=item.target&&Math.abs(tile.altitude-item.altitude)<=1.5){
        rearCount+=tile.data.length/STRIDE;
        continue;
      }
      if(tile&&tile.revision!==surface){
        // Newly loaded or materially different terrain can change habitat,
        // including water, slope and previously empty ground.
        if(!tile.data.length||Math.abs(tile.altitude-item.altitude)>1.5)tile=null;
      }
      tile??={...item,epoch,run,samples:0,mappedRejected:0,classifierRejected:0,
        arrival:prior?.data.length?prior.arrival:undefined};
      const changed=tile.revision!==surface||tile.samples<item.target;
      if(tile.samples&&tile.revision!==revision){
        const a=tile.data;
        for(let i=0;i<a.length;i+=STRIDE){
          if((i&1023)===0)yield;
          const h=sampleHeight(a[i],a[i+2]);
          if(Number.isFinite(h)&&Math.abs(h-a[i+1])>.005){
            a[i+1]=h;
            const probe=tile.ground&&(options.cinematicTrees||rockPlants||regionalFlora&&tile.meadow) ? FLOOR_PROBE : 6;
            const hx=sampleHeight(a[i]+probe,a[i+2]),hz=sampleHeight(a[i],a[i+2]+probe);
            if(Number.isFinite(hx)&&Number.isFinite(hz)){a[i+8]=(hx-h)/probe;a[i+9]=(hz-h)/probe;}
          }
        }
        dirty=true;
      }
      if(tile.samples<item.target){
        const previous=prior?.data?.byteLength||0;
        yield* habitat.generate(tile,item.target,item.ground);
        resident+=tile.data.byteLength-previous;
        cache.set(item.id,tile);
        if(!item.rear)dirty=true;
      }
      if(changed&&tile.data.length){
        boundTile(tile);
        // A hidden tile may finish its dissolve off camera. Waiting until
        // it reaches the draw list would expose a bare sector during a pan.
        if(tile.arrival===undefined&&!inside(view.planes,(tile.tx+.5)*TILE,item.altitude,(tile.tz+.5)*TILE,240)&&!item.ground)
          tile.arrival=u.streamClock.value;
      }
      tile.revision=surface;tile.altitude=item.altitude;
      if(item.rear)rearCount+=tile.data.length/STRIDE;
      else count+=tile.data.length/STRIDE;
      if((item.id&31)===0)yield;
    }
    // A tile can be seen up close and later far away. Retire unused prefixes
    // after the move rather than holding the near density across the whole map.
    for(const item of queue){
      const tile=cache.get(item.id);
      if(!tile||tile.samples<=item.target*3)continue;
      let end=0;
      while(end<tile.data.length&&tile.data[end+11]*SAMPLES<item.target)end+=STRIDE;
      resident-=tile.data.byteLength-end*4;tile.data=tile.data.slice(0,end);tile.samples=item.target;
    }
    dirty=true;
  }
  function* compact(view,preset,density,scale,projection,halfDensity,extra=null){
    const target=extra?batches.turn:back;
    target.begin();
    const entering=[];
    const packSurface=revision;
    const next=extra?.counts??empty(),eye=view.position,budget=preset.budget,only=settings.onlyLod;
    const queue=plan,submitLimit=Math.floor(budget*1.85)-(extra?published.submitted:0);
    const reserve=view.reserve;
    const extension=options.cinematicTrees ? .38 : 0;
    const midLimit=scale*1.22*MID_LIMIT*(1+extension)+reserve;
    let promoted=0;
    const pad=reserve+6;
    for(let k=-1;k<queue.length;k++){
      if(extra&&k>=0&&queue[k].d>cacheRadius(preset))break;
      const tile=k===-1?explicit:cache.get(queue[k].id);
      if(!tile)continue;
      // Keep the old stand until its replacement has finished. A newly
      // loaded terrain ring can change a tile centre by several metres.
      // Dropping it here would cut a rectangular hole into the hillside.
      const regrade=k>=0&&tile.revision!==revision&&Math.abs(tile.altitude-queue[k].altitude)>1.5;
      const data=tile.data;
      next.generated+=data.length/STRIDE;
      next.mappedRejected+=tile.mappedRejected;next.classifierRejected+=tile.classifierRejected;
      if(k>=0)next.tiles++;
      if(!data.length||next.visible>=budget||next.submitted>=submitLimit)continue;
      let full=false,maxRank=1,overlap=extra;
      const span=tile.meadow?16:tile.ground?64:TILE;
      const x=(tile.tx+.5)*span,z=(tile.tz+.5)*span;
      // Outside the contact pass a stand awaiting a minor height refresh
      // still uses its cached positions, so its bounds remain valid too.
      if(k>=0&&(tile.revision===revision||!regrade&&
          (x-eye.x)**2+(z-eye.z)**2>(CONTACT_RANGE+span)**2)){
        const height=tile.maxHeight*settings.height;
        const y=(tile.minY+tile.maxY+height*.5)*.5;
        const radius=Math.sqrt(span*span*.5+(y-tile.minY)**2);
        const dx=x-eye.x,dy=y-eye.y,dz=z-eye.z;
        const d=Math.sqrt(dx*dx+dy*dy+dz*dz);
        if(d-radius>(tile.ground?floorRange+reserve:preset.range))continue;
        full=inside(view.planes,x,y,z,-radius);
        if(!full&&!inside(view.padded,x,y,z,radius+pad+height+.115*(d+radius)))continue;
        if(extra){
          if(inside(packedView.padded,x,y,z,packedView.reserve+6-radius))continue;
          const eyeOffset=Vector3.Distance(packedView.position,eye);
          overlap=inside(packedView.padded,x,y,z,radius+packedView.reserve+6+height+.115*(d+radius+eyeOffset));
        }
        maxRank=retention(density,Math.max(0,d-radius-55),halfDensity);
      }
      // The first visible bank starts a tile's clock. Extending its
      // deterministic prefix or updating terrain must not restart that clock.
      const arrival=k<0?0:tile.arrival??-1;
      if(extra&&arrival<0)continue;
      if(arrival<0)entering.push(tile);
      for(let i=0;i<data.length;i+=STRIDE){
        if((i&2047)===0)yield;
        // Generated positions are in increasing, camera-independent rank.
        if(data[i+11]>maxRank)break;
        const x=data[i],h=data[i+3]*settings.height,z=data[i+2],kind=data[i+6];
        const dx=x-eye.x,dz=z-eye.z,flat2=dx*dx+dz*dz;
        let baseY=data[i+1];
        if(tile.revision!==revision&&(regrade||flat2<CONTACT_RANGE*CONTACT_RANGE)){
          const current=sampleHeight(x,z);
          if(!Number.isFinite(current))continue;
          baseY=current;
        }
        const y=baseY+h*.5,dy=y-eye.y,d=Math.sqrt(flat2+dy*dy);
        const ground=kind>=6;
        if(d>preset.range||ground&&d>(tile.meadow?meadowEnd:kind>=GRAVEL?DEBRIS_FADE.end:floorRange)+reserve||data[i+11]>retention(density,Math.max(0,d-55),halfDensity))continue;
        if(!full&&!inside(view.padded,x,y,z,pad+h+d*.115))continue;
        // The turn buffer is the strict complement of the front frustum.
        // Each stem, its detail overlap and its shadow belong to one set.
        if(overlap&&covered(packedView,x,y,z,h))continue;
        if(ground){
          if(only<1){
            target.add(0,data,i,baseY,arrival,tile.meadow?1:0);next.groundCover++;
            if(options.cinematicTrees&&kind===7&&d<18&&settings.shadows>0&&only<0){
              target.add(4,data,i,baseY,arrival);next.shadowInstances++;
            }
            if(kind===6)next.heather++;
            if(kind===GRAVEL)next.gravel++;
            if(kind===LITTER)next.litter++;
          }
          continue;
        }
        if(options.cinematicTrees&&d>3000&&h*projection<.68*d)continue;
        if(d>midLimit){
          const level=d<3000?2:3;
          if(only>=0&&only!==level)continue;
          target.add(level,data,i,baseY,arrival);next.lod[level]++;next.submitted++;
        }else{
          const multiplier=scale*clamp(Math.sqrt(h*projection/9800),.62,1.22);
          // Promote isolated, tall silhouettes first. Store the decision
          // with both instances so the shader dissolves are complementary.
          const boost=extension&&promoted<960&&d>350&&h*projection>12*d&&
            data[i+5]<.10+.21*(1-data[i+10])?extension:0;
          if(boost)promoted++;
          const mask=detailMask(d,multiplier,data[i+5],reserve,1+boost);
          if(only>=0&&!(mask&(1<<only)))continue;
          for(let l=0;l<3;l++)if(mask&(1<<l)&&(only<0||only===l)){
            target.add(l,data,i,baseY,arrival,boost);next.lod[l]++;next.submitted++;
          }
        }
        if(kind===5)next.shrubs++;
        if((full||inside(view.planes,x,y,z,h*.74))&&data[i+11]<retention(density,d,halfDensity))next.visible++;
        if(d<1355&&settings.shadows>0&&only<0){
          target.add(4,data,i,baseY,arrival);next.shadowInstances++;
        }
        if(next.visible>=budget||next.submitted>=submitLimit)break;
      }
    }
    if(extra)return;
    clearTurn();
    if(packSurface!==revision)back.refreshContact(camera.position,sampleHeight,CONTACT_RANGE);
    u.bankStart.value=u.streamClock.value;
    for(const tile of entering)tile.arrival=u.bankStart.value;
    front.display(false);back.display(true,next);[front,back]=[back,front];
    Object.assign(stats,next,{near:next.lod[0],mid:next.lod[1]+next.lod[2]+next.lod[3]});
    published=next;packedView=view;version++;
  }
  function clearTurn(){
    if(!turn)return;
    batches.turn.display(false);
    turn=null;Object.assign(stats,published);
  }
  function fillTurn(preset,density,scale,projection,halfDensity,ms){
    if(!packedView||studioOnly||!exposed(packedView,camera,motion)){
      clearTurn();return;
    }
    if(!turn||shifted(turn.view,camera,24,.86)){
      const view=viewpoint(camera,motion);
      view.reserve=packedView.reserve;
      turn={view,counts:empty()};
      turn.iterator=compact(view,preset,density,scale,projection,halfDensity,turn);
    }
    if(!turn.iterator)return;
    if(advanceVegetationWork(turn.iterator,{budgetMs:ms,maxSteps:1400}).done)turn.iterator=null;
    const counts=turn.counts;
    counts.batches=counts.treeTriangles=0;
    batches.turn.display(true,counts);
    for(const key of ['submitted','treeTriangles','batches','groundCover','shrubs','heather','gravel','litter','shadowInstances'])
      stats[key]=published[key]+counts[key];
    stats.lod=counts.lod.map((n,i)=>n+published.lod[i]);
    stats.near=stats.lod[0];stats.mid=stats.submitted-stats.near;
    stats.turnInstances=counts.submitted;
  }
  function update(){
    if(signal.aborted||!root.visible||!mapsReady||!inventoryReady||!cover||!isReady())return;
    const now=performance.now();
    if(forest){
      forest.update(camera.position.x,camera.position.z,now);
      if(forestRevision!==forest.stats.revision){
        forestRevision=forest.stats.revision;
        refresh();
      }
    }
    if(regional){
      regional.update(camera.position.x,camera.position.z,now);
      // A cold start or a teleport may have sampled an unloaded area.
      // Refresh once the window settles. Ordinary prefetch keeps all stands.
      if(!regional.stats.pending&&coverRevision!==regional.stats.revision){
        coverRevision=regional.stats.revision;
        refresh();
      }
    }
    u.streamClock.value=now*.001;
    const dt=clamp((now-lastFrame)*.001,0,.08);
    lastFrame=now;
    delta.copyFrom(motion.forward);
    forwardOf(camera,motion.forward);
    motion.forward.subtractToRef(delta,delta);
    Vector3.LerpToRef(motion.turn,delta,.34,motion.turn);
    up.set(0,1,0).applyRotationQuaternionInPlace(rotationOf(camera));
    motion.roll+=.34*(Math.abs(Vector3.Dot(Vector3.CrossToRef(up,previousUp,delta),motion.forward))-motion.roll);
    previousUp.copyFrom(up);
    const current=terrainRevision();
    if(current!==revision){
      const affected=changedArea?.();
      const surveyed=affected&&options.stableSurveyArea?.();
      if(revision!==undefined){
        // A recentered inner ring cannot move distant stands. Carry forward
        // only tiles sampled against the previous revision, including the
        // six-metre slope probes. Older, unfinished work still needs checking.
        if(affected)for(const tile of cache.values()){
          if(tile.epoch!==epoch||tile.revision!==revision)continue;
          const span=tile.meadow?16:tile.ground?64:TILE,x=tile.tx*span,z=tile.tz*span;
          // Within a changed ring only populated stands can use the survey
          // shortcut. Empty tiles must retry the current habitat masks.
          if(affected(x,z,x+span+6,z+span+6)&&
             !(tile.data?.length&&surveyed?.(x,z,x+span+6,z+span+6)))continue;
          tile.revision=current;
          stats.reusedGroundTiles++;
        }
        front.refreshContact(camera.position,sampleHeight,CONTACT_RANGE);
        if(turn)batches.turn.refreshContact(camera.position,sampleHeight,CONTACT_RANGE);
        revisionTime=now+180;
      }
      revision=current;
    }
    if(revisionTime&&now>=revisionTime){
      revisionTime=0;
      // Recheck contact in near-first order. Preserve cached stands on tiles
      // whose actual triangular surface did not move across the revision.
      planView=null;explicit=null;
    }
    if(settings.adaptive&&frameCount++>=120){
      const fps=120000/(now-frameStart);
      if(frameStart){
        targetQuality=clamp(targetQuality+(fps<29?-.12:fps>54?.045:0),.55,1);
      }
      frameStart=now;frameCount=0;
    }
    // Ease performance changes. Keep the previous overlap until the next
    // bank is ready instead of changing every tree's detail in a single frame.
    adaptive+=clamp(targetQuality-adaptive,-dt*.065,dt*.035);
    const preset=QUALITY[settings.quality]??QUALITY.high,factor=settings.adaptive?adaptive:1;
    const density=settings.density*preset.density*factor;
    // Reserve more frame time for the full flight and cinematic compositors.
    const halfDensity=settings.adaptive?Math.min(1510,preset.halfDensity):preset.halfDensity;
    u.halfDensity.value=halfDensity;
    const scale=clamp(settings.lodScale*preset.detail*factor,.25,1.72);
    const projection=(renderer?.domElement.height??900)*camera.projectionMatrix.elements[5]*.5;
    u.projection.value=projection;u.rangeEnd.value=preset.range;u.growth.value=settings.height;u.shadowPower.value=settings.shadows;
    u.variation.value=settings.variation;u.debugLod.value=Number(settings.debug);u.lodScale.value=scale;u.density.value=density;
    const scheduler=renderer?.frameBudget?.world;
    const world=options.workMs==null&&!studioOnly&&scheduler?.stats.frames?scheduler:null;
    const onGround=planView?.onGround;
    const turning=motion.turn.length()+motion.roll;
    if(shifted(planView,camera,planView?.meadow?12:onGround?38:90,.978)||Math.abs(planView.factor-factor)>.038||
       turning>.006&&planView.turning<.003){
      planView=viewpoint(camera,motion,true);
      planView.turning=turning;planView.factor=factor;planView.track=world?.track;
      covering=false;
      generation=stream(planView,preset,density,halfDensity);
    }
    // Reserve a roughly constant amount of work per second during a look
    // around, even when the scene is running at 30 instead of 60 Hz.
    const steer=clamp((turning-.0025)*115,0,1);
    // Keep work per second from collapsing at 30 Hz during a cold approach.
    const lead=covering?clamp(dt*60,.5,1.4):0;
    const request=options.workMs??(settings.adaptive?1.65+lead+steer*clamp(dt*90,1.25,2.35):3.6+steer*.6);
    // During a turn prioritise handing the next view to the GPU. Planning
    // or packing alone can use all remaining time in the slice.
    const busy=turning>.0025;
    const budget=world?world.slice(request,covering?1.65:1):request;
    const due=shifted(packedView,camera,onGround?11:20,busy ? .9976 : .996)||
      Math.abs(packedView.factor-factor)>.015;
    const share=(packing||due)&&packedView ? (busy?.30:.5) : .86;
    // An overdue pack used to suspend generation entirely. Keep a small
    // slice for new tiles even when the camera continually outruns the pack.
    const urgent=!busy&&packing&&packedView&&shifted(packedView,camera,onGround?17:26,.975);
    if(generation){
      const step=advanceVegetationWork(generation,{budgetMs:budget*(urgent?.22:share),maxSteps:700});
      if(world)world.stats.generationMs+=step.elapsedMs;
      if(step.done)generation=null;
    }
    if(!packing&&((dirty&&(!generation||now-lastPack>(covering?150:190)))||due)){
      const view=viewpoint(camera,motion);
      view.factor=factor;view.reserve=(onGround?30:36)+(settings.adaptive?8:0);
      packing=compact(view,preset,density,scale,projection,halfDensity);
      dirty=false;lastPack=now;
    }
    if(packing){
      const step=advanceVegetationWork(packing,{budgetMs:Math.max(.14,budget-(performance.now()-now)),maxSteps:5500});
      if(world)world.stats.packingMs+=step.elapsedMs;
      if(step.done)packing=null;
      else if(world&&!world.pressure&&renderer.forests?.stage)back.stage(renderer.forests.stage);
    }
    if(turn||due){
      const start=performance.now(),turnBudget=options.workMs??clamp(dt*155,1.5,5);
      const remaining=world?world.slice(turnBudget,.85,start-now):turnBudget;
      fillTurn(preset,density,scale,projection,halfDensity,remaining);
      if(world)world.stats.turnMs+=performance.now()-start;
    }
    const wasPending=stats.pending,updates=stats.canopyUpdates;
    stats.pending=!!(generation||packing||dirty||turn?.iterator||regional?.stats.pending||forest?.stats.pending);
    if(canopy&&published){
      // A gather begun mid-stream can miss tiles added later in the pass.
      // Signal readiness only after a scan of the completed generation.
      canopy.update(now,camera.position,planView?.onGround,canopyTile,settings.shadows,
        {density,halfDensity,height:settings.height,revision:generation?0:serial});
      stats.canopyTiles=canopy.cells;
      stats.canopyUpdates=canopy.updates;
      stats.pending||=canopy.pending;
    }
    stats.workMs=performance.now()-now;
    world?.charge(stats.workMs);
    stats.bytes=(forest?.stats.bytes??0)+(regional?.stats.bytes??0)+resident+batches.bytes+atlasBytes+(cover.byteLength||0)+(inventory?.byteLength||0)+(explicit?.data.byteLength||0);
    root.userData.buildSliceMs=stats.workMs;
    if(lastReport!==version||wasPending!==stats.pending||(canopy&&updates!==stats.canopyUpdates)){
      lastReport=version;onCounts?.(stats);
    }
  }
  function dispose(){
    controller.abort();renderer?.forests?.remove(root);generation=packing=turn=null;cache.clear();plan=[];
    batches.dispose();materials.forEach(m=>m.dispose());
    u.crownDepth.value?.dispose();u.crownMap.value?.dispose();u.sprayMap.value?.dispose();
    if(options.cinematicTrees||!options.reliefMap)u.branchMap.value?.dispose();
    cover=inventory=explicit=habitat=null;
  }
  return {root,ready,update,refresh,invalidate,dispose,setEnabled,setSettings,setData,stats,
    get landCover(){return regional?.sample??cover;},get count(){return author.length;}};
}

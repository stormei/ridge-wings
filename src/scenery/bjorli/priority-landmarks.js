import {loadFacility} from './facility-glb.js';
import {createBuildingContact} from './bjorli-building-contact.js';
import {secondarySites,secondaryObjects,secondaryCorridors} from './secondary-landmarks.js';
import {buildSecondary} from './secondary-models.js';
import {cascadeSurface} from '../../rendering/babylon/cascade.js';
import {GroundPart,groundStyle,attachGround} from '../airfield/ground.js';
import {kyllingBridge} from './kylling-bridge.js';
import {sampleLodSurfaceHeight} from '../terrain/terrain-clipmap.js';
import {buildLandmark} from './landmark-models.js';
import paths from './landmark-paths.json' with {type:'json'};
import {approaches} from './kylling-track.js';

const villageAssets={
 station:[new URL('../../../assets/source/bjorli/station.glb',import.meta.url),-2271.8,-2624.1],
 bjorliheimen:[new URL('../../../assets/source/bjorli/bjorliheimen.glb',import.meta.url),-1511.4,-1903.6]
};

export const sites=[
 ['kylling',-9630,-11476,6000],['overdal',-9167,-11199,4200],
 ['einbu',1488,-105,2200],['station',-2272,-2624,3400],
 ['ski',-1300,-4450,5500],['lesjaChurch',5281,209,4100],
 ['lake',10800,3000,6800],['slettafossen',-8687,-9979,3400],
 ['vermafossen',-10894,-11997,5300],['mardalsfossen',-6495,-26302,6800],
 ['stigfossen',-29751,-24545,5400],['trollstigen',-29707,-24490,4900],
 ['nesaksla',-27397,-36281,4200]
];

const allSites=[...sites,...secondaryObjects,
 ['bjorliheimen',-1511,-1904,4800],['forecourt',-2050,-2625,4800]];

// The regional ELVIS strip cuts straight across the lower free flight.
// Leave both ends under the taper of the replacement rapids.
export function inMardalChannel(x,z){
 if(x<-6540||x>-6300||z<-26788||z>-26246)return false;
 const path=paths.mardalsfossen;
 for(let i=1;i<path.length;i++){
  const [a,b]=path[i-1],[u,v]=path[i],dx=u-a,dz=v-b;
  const t=Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz)));
  if((x-a-t*dx)**2+(z-b-t*dz)**2<22**2)return true;
 }
 return false;
}

export function clearCorridors(){
 const cells=new Map();
 function line(path,width){
  for(let i=1;i<path.length;i++){
   const [x,z]=path[i-1],[u,v]=path[i],dx=u-x,dz=v-z,len=dx*dx+dz*dz;
   if(!len)continue;
   for(let a=Math.floor((Math.min(x,u)-width)/64);a<=Math.floor((Math.max(x,u)+width)/64);a++)
    for(let b=Math.floor((Math.min(z,v)-width)/64);b<=Math.floor((Math.max(z,v)+width)/64);b++){
     const key=a+b*65536;
     if(!cells.has(key))cells.set(key,[]);
     cells.get(key).push({x,z,dx,dz,len,r2:width*width});
    }
  }
 }
 secondaryCorridors(line);
 line([[-1522,-1923],[-1502,-1889]],23);
 line([[-2035,-2645],[-2061,-2615]],13);
 paths.runs.forEach(p=>line(p,15));
 paths.lifts.forEach(p=>line(p,5));
 approaches.forEach(p=>line(p,7));
 line([approaches[0].at(-1),approaches[1][0]],10);
 line(approaches[0].slice(0,2),10);
 line(paths.station,5);
 line(paths.gondola,7);
 line([paths.gondola.at(-1),[-27376,-36268]],13);
 line(paths.einbu,9);
 for(const id of ['mardalsfossen','slettafossen','vermafossen','stigfossen'])line(paths[id],id==='mardalsfossen'?22:11);
 return (x,z)=>{
  const cell=cells.get(Math.floor(x/64)+Math.floor(z/64)*65536);
  if(cell)for(const s of cell){
   const a=x-s.x,b=z-s.z,t=Math.max(0,Math.min(1,(a*s.dx+b*s.dz)/s.len));
   if((a-s.dx*t)**2+(b-s.dz*t)**2<s.r2)return true;
  }
  return false;
 };
}

export function createPriorityLandmarks(scene,rings,onStatus,sun={y:.5}){
 const root=attachGround(scene,new GroundPart()),resident=new Map();
 root.name='ENLB landmarks';
 // The shadow collector visits registered roots only. Keep distant bridges,
 // rivers and the ski runs out of the settlement depth pass.
 const villageRoot=attachGround(scene,new GroundPart());
 villageRoot.name='ENLB village casters';
 villageRoot.userData.sceneryShadowRevision=0;
 const villageStyle=groundStyle({vertexColors:true,roughness:.84,side:2});
 const material=groundStyle({vertexColors:true,roughness:.84,side:2});
 const water=groundStyle(),state={seconds:0,sun};
 water.transparent=true;water.depthWrite=false;water.side=2;
 water.userData.createBabylonMaterial=scene=>cascadeSurface(scene,state);
 const snowmelt=groundStyle({transparent:true,depthWrite:false,side:2});
 snowmelt.userData.createBabylonMaterial=scene=>cascadeSurface(scene,state,true);
 // Stream each Blender asset once. The procedural version remains
 // visible during loading or if an export cannot be decoded.
 const village=new Map(),cancel=new AbortController();
 function loadVillage(id){
  const [url]=villageAssets[id];
  if(village.has(id)||url.protocol==='file:')return;
  village.set(id,null);
  loadFacility(url,cancel.signal).then(model=>{
   if(disposed){model.dispose();return;}
   village.set(id,model);
  }).catch(error=>{if(!disposed)console.warn('Using procedural '+id,error);});
 }
 let cursor=0;
 let bridge,pending=false,disposed=false,next=0,retry=0;
 function release(model){
  model.removeFromParent();
  model.traverse(o=>{if(o.geometry){o.onRelease?.();o.geometry.dispose();if(o.material!==material&&o.material!==villageStyle&&o.material!==water&&o.material!==snowmelt)o.material.dispose();}});
 }
 function loadBridge(now){
  if(pending||bridge||now<retry)return;
  pending=true;
  fetch(new URL('../../../assets/source/bjorli/kyllingbrua.glb',import.meta.url).href)
   .then(response=>{if(!response.ok)throw Error(response.statusText);return response.arrayBuffer();})
   .then(kyllingBridge).then(model=>{
    if(disposed){release(model);return;}
    bridge=model;
    bridge.name='Kyllingbrua';
    bridge.position.set(-9630,258.74-583,-11476);
    root.add(bridge);
   }).catch(error=>{retry=now+15000;console.warn('Kyllingbrua unavailable',error);})
   .finally(()=>{pending=false;});
 }
 function ground(x,z){
  for(const lod of rings)if(lod.mesh?.visible){
   const h=sampleLodSurfaceHeight(lod,x,z);
   if(Number.isFinite(h))return h;
  }
  return null;
 }
 function update(position,now){
  state.seconds=now*.001;
  if(disposed||now<next)return;
  next=now+300;
  let rebuilt=false;
  const start=cursor;
  for(let n=0;n<allSites.length;n++){
   const index=(start+n)%allSites.length;
   const [id,x,z,radius]=allSites[index];
   const site=secondarySites[id];
   const old=resident.get(id);
   const active=Math.hypot(position.x-x,position.z-z)<radius+(old?450:0);
   if(id==='kylling'){
    if(active)loadBridge(now);
    if(bridge)bridge.visible=active;
   }
   if(active&&villageAssets[id])loadVillage(id);
   const model=village.get(id);
   if(!active){
    if(old){
     if(old.mesh.parent===villageRoot)villageRoot.userData.sceneryShadowRevision++;
     old.model?.removeFromParent();release(old.mesh);resident.delete(id);
    }
    continue;
   }
   if(rebuilt)continue;
   const lod=rings.find(r=>r.mesh?.visible&&sampleLodSurfaceHeight(r,x,z)!=null);
   if(!lod)continue;
   // Long runs span multiple rings. Refit when the local surface changes,
   // without retaining references to retired terrain meshes.
   const key=id==='lake'||id==='kylling'?'fixed':rings.filter(r=>{
    const b=r.bounds;
    const margin=site?.kind==='ice'?2200:site?850:id==='ski'||id==='trollstigen'?1600:id.endsWith('fossen')?850:200;
    return b&&r.mesh?.visible&&x>b.minX-margin&&x<b.maxX+margin&&z>b.minZ-margin&&z<b.maxZ+margin;
   }).map(r=>{
    const p=r.mesh.geometry.attributes.position;
    return [r.mesh.id,r.key,p.id,p.version].join(':');
   }).join('/');
   if(old?.key===key&&old.model===model)continue;
   const h=ground(x,z);
   if(h==null)continue;
   const height=(u,v)=>ground(u,v)??h;
   const contacts=[];
   const geometry=site?buildSecondary(id,site,height):
    model&&id==='bjorliheimen'?null:buildLandmark(id,height,contacts,!!model);
   const flowing=site?.kind==='cascade'||id.endsWith('fossen');
   const local=!!villageAssets[id]||id==='forecourt';
   const mesh=new GroundPart(geometry,local?villageStyle:id==='mardalsfossen'?snowmelt:flowing?water:material);
   if(model){
    const [,u,v]=villageAssets[id];
    model.removeFromParent();
    model.position.set(u,height(u,v),v);
    mesh.add(model);
   }
   if(contacts.length){
    const shade=createBuildingContact(contacts,height);
    shade.material.addEventListener('dispose',()=>shade.material.map.dispose(),{once:true});
    mesh.add(shade);
   }
   if(flowing)mesh.renderOrder=4;
   if(site?.river){
    const flow=buildSecondary(id,{kind:'cascade',path:site.river,width:10},height);
    const rapids=new GroundPart(flow,water);
    rapids.name='Valldøla';rapids.renderOrder=4;
    mesh.add(rapids);
   }
   mesh.name='ENLB '+id;
   mesh.receiveShadow=true;
   mesh.castShadow=!flowing&&site?.kind!=='ice';
   if(local){
    villageRoot.add(mesh);
    villageRoot.userData.sceneryShadowRevision++;
   }else root.add(mesh);
   if(old)release(old.mesh);
   resident.set(id,{mesh,key,model});
   cursor=(index+1)%allSites.length;
   rebuilt=true;
  }
  onStatus?.({models:[...resident.keys()],bridge:!!bridge?.visible});
 }
 return {update,isExcluded:clearCorridors(),dispose(){
  disposed=true;cancel.abort();
  for(const model of village.values())model?.dispose();
  for(const {mesh} of resident.values())release(mesh);
  villageRoot.removeFromParent();villageStyle.dispose();
  resident.clear();if(bridge)release(bridge);material.dispose();water.dispose();snowmelt.dispose();root.removeFromParent();
 }};
}

import {cascadeSurface} from '../../rendering/babylon/cascade.js';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {sampleLodSurfaceHeight} from '../terrain/terrain-clipmap.js';
import {buildLandmark} from './landmark-models.js';
import paths from './landmark-paths.json' with {type:'json'};
import {approaches} from './kylling-track.js';

export const sites=[
 ['kylling',-9630,-11476,6000],['overdal',-9167,-11199,4200],
 ['einbu',1488,-105,2200],['station',-2272,-2624,3400],
 ['ski',-1300,-4450,5500],['lesjaChurch',5281,209,4100],
 ['lake',10800,3000,6800],['slettafossen',-8687,-9979,3400],
 ['vermafossen',-10894,-11997,5300],['mardalsfossen',-6495,-26302,6800],
 ['stigfossen',-29751,-24545,5400],['trollstigen',-29707,-24490,4900],
 ['nesaksla',-27397,-36281,4200]
];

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
 paths.runs.forEach(p=>line(p,15));
 paths.lifts.forEach(p=>line(p,5));
 approaches.forEach(p=>line(p,7));
 line([approaches[0].at(-1),approaches[1][0]],10);
 line(approaches[0].slice(0,2),10);
 line(paths.station,5);
 line(paths.gondola,7);
 line([paths.gondola.at(-1),[-27376,-36268]],13);
 line(paths.einbu,9);
 for(const id of ['mardalsfossen','slettafossen','vermafossen','stigfossen'])line(paths[id],11);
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
 const root=new T.Group(),resident=new Map();
 root.name='ENLB landmarks';
 scene.add(root);
 const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.84,side:T.DoubleSide});
 const water=new T.Material(),state={seconds:0,sun};
 water.transparent=true;water.depthWrite=false;water.side=T.DoubleSide;
 water.userData.createBabylonMaterial=scene=>cascadeSurface(scene,state);
 let bridge,pending=false,disposed=false,next=0,retry=0;
 function release(model){
  model.removeFromParent();
  model.traverse(o=>{if(o.isMesh){o.geometry.dispose();if(o.material!==material&&o.material!==water)o.material.dispose();}});
 }
 function loadBridge(now){
  if(pending||bridge||now<retry)return;
  pending=true;
  new GLTFLoader().loadAsync(new URL('../../../assets/source/bjorli/kyllingbrua.glb',import.meta.url).href)
   .then(({scene:model})=>{
    if(disposed){release(model);return;}
    bridge=model;
    bridge.name='Kyllingbrua';
    bridge.position.set(-9630,258.74-583,-11476);
    bridge.traverse(o=>{if(o.isMesh)o.castShadow=o.receiveShadow=true;});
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
  for(const [id,x,z,radius] of sites){
   const old=resident.get(id);
   const active=Math.hypot(position.x-x,position.z-z)<radius+(old?450:0);
   if(id==='kylling'){
    if(active)loadBridge(now);
    if(bridge)bridge.visible=active;
   }
   if(!active){
    if(old){release(old.mesh);resident.delete(id);}
    continue;
   }
   const lod=rings.find(r=>r.mesh?.visible&&sampleLodSurfaceHeight(r,x,z)!=null);
   if(!lod||rebuilt)continue;
   // Long runs span multiple rings. Refit when the local surface changes,
   // without retaining references to retired terrain meshes.
   const key=id==='lake'||id==='kylling'?'fixed':rings.filter(r=>{
    const b=r.bounds;
    const margin=id==='ski'||id==='trollstigen'?1600:id.endsWith('fossen')?850:200;
    return b&&r.mesh?.visible&&x>b.minX-margin&&x<b.maxX+margin&&z>b.minZ-margin&&z<b.maxZ+margin;
   }).map(r=>r.mesh.id).join('/');
   if(old?.key===key)continue;
   const h=ground(x,z);
   if(h==null)continue;
   const geometry=buildLandmark(id,(u,v)=>ground(u,v)??h);
   const mesh=new T.Mesh(geometry,id.endsWith('fossen')?water:material);
   if(mesh.material===water)mesh.renderOrder=4;
   mesh.name='ENLB '+id;
   mesh.receiveShadow=true;
   mesh.castShadow=!id.endsWith('fossen');
   root.add(mesh);
   if(old)release(old.mesh);
   resident.set(id,{mesh,key});
   rebuilt=true;
  }
  onStatus?.({models:[...resident.keys()],bridge:!!bridge?.visible});
 }
 return {update,isExcluded:clearCorridors(),dispose(){
  disposed=true;
  for(const {mesh} of resident.values())release(mesh);
  resident.clear();if(bridge)release(bridge);material.dispose();water.dispose();root.removeFromParent();
 }};
}

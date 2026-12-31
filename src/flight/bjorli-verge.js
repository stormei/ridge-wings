import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {m79} from '../scenery/bjorli/field-features.js';
import {smoothstep,groundGeometry,groundStyle,GroundPart} from '../scenery/airfield/ground.js';

import {grassStrokes,sward} from './bjorli-sward.js';
import {meadowClumps,meadowLeaves} from './bjorli-meadow.js';
import {flora,swath} from './bjorli-flora.js';

const span=25, depth=18;

// Opaque tapered blades share a dark root and diverge towards the light.
// Reuse the same small set of meshes all along the flattened runway strip.
function meadow(seed,enhanced,count=9500){
 const positions=[],colors=[];
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 function vertex(x,y,z,shade,dry){
  positions.push(x,y,z);
  if(m79){
   colors.push(shade*(.053+.105*dry),shade*(.164+.073*dry),shade*(.028+.026*dry));
   return;
  }
  colors.push(shade*(.102+.159*dry),shade*(.155+.072*dry),shade*(.035+.048*dry));
 }
 for(let i=0;i<count;i++){
  const x=.55+rand()*(depth-.65),z=(rand()-.5)*span;
  const patch=.5+.25*Math.sin(1.7*x+.8*z)+.25*Math.sin(.7*x-2*z);
  const rough=smoothstep(x,11,16);
  const cut=enhanced?swath(x,z):1;
  const h=(m79?1.48:1)*cut*(.077+.10*rand()+rough*(.1+.19*rand()))*(.67+.65*patch);
  const dry=.52*patch+.48*rand(),light=(.65+.48*rand())*(.7+.3*cut);
  for(let j=0;j<4;j++){
   const a=rand()*Math.PI*2,s=Math.sin(a),c=Math.cos(a);
   const r=.085*rand(),w=(.028+.042*rand())*(enhanced?1.25:1);
   const u=x+c*r,v=z+s*r,bend=r+h*(.2+rand()*.6);
   vertex(u-s*w,-.01,v+c*w,.27*light,dry);
   vertex(u+s*w,-.01,v-c*w,.34*light,dry);
   vertex(x+c*bend+.18*h,h*(.56+.58*rand()),z+s*bend,light*(1.1+.42*rand()),dry);
  }
 }
 const geometry=groundGeometry(positions,{colors});
 return geometry;
}

// Smooth over scheduler noise. Recover more slowly than we shed work.
// Use frame pacing even when GPU timestamps are absent or delayed.
export function densityBudget(){
 let average=16,quality=1;
 return (dt,gpuMs)=>{
  average+=(Math.max(dt*1000,gpuMs||0)-average)*(1-Math.exp(-dt*2));
  if(average>21)quality=Math.max(0,quality-dt*.55);
  if(average<18)quality=Math.min(1,quality+dt*.17);
  return quality;
 };
}

export function* vergeTemplates(enhanced,natural=enhanced&&new URLSearchParams(globalThis.location?.search).get('vergeFlora')!=='0'){
 const templates=[],detail=[];
 for(const seed of [73,178,357]){
  templates.push(natural?meadowClumps(seed):meadow(seed,enhanced,enhanced?6800:9500));
  yield;
 }
 if(enhanced)for(const seed of [847,287]){
  detail.push(flora(seed));
  yield;
 }
 return {templates,detail,natural,fill:enhanced?sward(natural):null};
}

export function bjorliVerge(runway,width,length,enhanced=true,prepared){
 const material=groundStyle({unlit:true,vertexColors:true,side:2});
 if(!prepared){
  const work=vergeTemplates(enhanced);
  let next;
  do{next=work.next();}while(!next.done);
  prepared=next.value;
 }
 const {templates,detail,fill,natural}=prepared;
 const leaf=enhanced?groundStyle({unlit:true,
  map:natural?meadowLeaves():grassStrokes(),alphaTest:natural?.36:.42,vertexColors:true,side:2
 }):null;
 const under=natural?groundStyle({unlit:true,map:leaf.map,alphaTest:.36,vertexColors:true,side:2}):leaf;
 if(natural){
  leaf.userData.vergeFade=[38,196];
  material.userData.vergeFade=[19,78];
  under.userData.vergeFade=[9,56];
 }
 const tiles=[],eye=new Vector3(),owner=Matrix.Identity(),inverse=Matrix.Identity(),budget=densityBudget();
 function patch(g,side,z,name){
  const tile=new GroundPart(g,g===fill?under:natural&&templates.includes(g)?leaf:material);
  tile.name='Bjorli '+name+' '+side+' '+z;
  tile.rotation.y=side<0?Math.PI:0;
  tile.position.set(side*width/2,.04,z);
  tile.visible=false;
  runway.add(tile);
  return tile;
 }
 for(const side of [-1,1]){
  for(let i=0;i<length/span;i++){
   const z=(i+.5)*span-length/2;
   // The apron spans roughly 288–368 m in this frame. Reserve the
   // enclosing sections for access but keep the threshold grass.
   if(side<0&&(enhanced?z>275&&z<375:z>250&&z<400))continue;
   tiles.push({
    grass:patch(templates[(i+side+1)%3],side,z,'verge'),
    plants:enhanced&&patch(detail[i%2],side,z,'flora'),
    dense:enhanced&&patch(fill,side,z,'undergrowth')
   });
  }
 }
 let time=0,sample=0,age=Infinity;
 function show(mesh,distance,start,end,windX,windZ){
  mesh.visible=distance<end;
  if(!mesh.visible)return;
  const height=1-smoothstep(distance,start,end);
  mesh.scale.y=height;

  // Shear the vertical axis in runway coordinates. Roots stay fixed.
  mesh.shearX=windX*height;
  mesh.shearZ=windZ*height;
 }
 return {
  near:false,quality:1,
  update(position,dt=0,east=0,north=0,stats,speedMps=0){
   if(runway.parent){
    runway.parent.updateWorldMatrix(true,false);
    Matrix.FromArrayToRef(runway.parent.matrixWorld.elements,0,owner);
   }
   runway.updateWorld(owner);
   runway.world.invertToRef(inverse);
   Vector3.TransformCoordinatesFromFloatsToRef(position.x,position.y,position.z,inverse,eye);
   this.near=Math.abs(eye.y)<34&&Math.abs(eye.x)<85&&Math.abs(eye.z)<length/2+68;
   // Reuse the renderer's asynchronous main pass readings. Sampling
   // separately can keep timestamp queries active across every pass.
   age+=dt;
   if(stats?.gpuSamples&&sample!==stats.gpuSamples){sample=stats.gpuSamples;age=0;}
   const gpuMs=age<2.5&&stats?stats.gpuMs:0;
   const rolling=smoothstep(speedMps,5,19);
   const q=this.quality=enhanced&&this.near?budget(dt,gpuMs)*(1-rolling):1;
   time+=dt;
   const c=Math.cos(runway.rotation.y),s=Math.sin(runway.rotation.y);
   const speed=Math.hypot(east,north);
   const strength=enhanced ? .032/Math.max(1,speed/9) : 0;
   for(const {grass,plants,dense} of tiles){
    if(!natural&&!this.near){
     grass.visible=false;
     if(enhanced)plants.visible=dense.visible=false;
     continue;
    }
    const dx=eye.x-grass.position.x-Math.sign(grass.position.x)*depth/2;
    const distance=Math.hypot(dx,eye.z-grass.position.z,eye.y*2);
    const gust=strength*(.68+.22*Math.sin(time*1.8+grass.position.z*.12)+.1*Math.sin(time*3.1));
    const wx=gust*(c*east+s*north),wz=gust*(s*east-c*north);
    if(natural){
     // Keep whole sections until even the nearest corner is fully buried.
     const centre=Math.hypot(dx,eye.z-grass.position.z,eye.y*1.65);
     for(const mesh of [grass,plants,dense]){
      mesh.visible=centre<mesh.material.userData.vergeFade[1]+20;
      if(mesh===dense){
       // Rolling changes the secondary layer uniformly across sections.
       mesh.scale.y=(1-rolling)*(.96+.04*q);
       mesh.position.y=.04-.08*(1-mesh.scale.y);
       mesh.visible=mesh.visible&&mesh.scale.y>.001;
      }
      const bend=mesh===plants?.25:mesh===dense?1.24*mesh.scale.y:1;
      mesh.shearX=wx*bend;
      mesh.shearZ=wz*bend;
     }
     continue;
    }
    else show(grass,distance,30,enhanced?54+14*q:68,wx,wz);
    if(enhanced){
     show(plants,distance,m79?32:22,(m79?47:39)+17*q,.25*wx,.25*wz);
     show(dense,distance,6+12*(1-rolling)+2*q,12+16*(1-rolling)+11*q,wx*1.24,wz*1.24);
    }
   }
  },
  dispose(){
   for(const {grass,plants,dense} of tiles){
    grass.onRelease?.();
    plants.onRelease?.();
    dense.onRelease?.();
    grass.removeFromParent();
    if(enhanced){plants.removeFromParent();dense.removeFromParent();}
   }
   for(const geometry of [...templates,...detail])geometry.dispose();
   fill?.dispose();
   leaf?.map.dispose();
   if(natural)under.dispose();
   leaf?.dispose();
   material.dispose();
  },
 };
}

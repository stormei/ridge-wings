import {groundGeometry,groundStyle,GroundPart,GroundMap,smoothstep,floats} from '../airfield/ground.js';
import {meadowLeaves} from '../../flight/bjorli-meadow.js';
import {sprayMask} from '../vegetation/species.js';
import {sampleLodSurfaceHeight} from '../terrain/terrain-clipmap.js';
import {releaseRiverPart} from '../water/river-streams.js';
import {riverBanks} from './m16-banks.js';
import {channelAt} from './m16-channel.js';
import {LESJASKOGSVATNET_WATER} from './bjorli-water-data.js';

const span=96,tau=2*Math.PI;
const key=(i,j)=>i+j*65536;

// Split long survey segments before indexing. Outward points towards land
// on both continental shores and islands, regardless of ring winding.
export function shorelineCells(rivers=riverBanks,lakes=LESJASKOGSVATNET_WATER){
 const cells=new Map();
 let seed=0;
 function add(ring,hole,lake){
  let area=0,[x,z]=ring.at(-1);
  for(const [u,v] of ring){area+=x*v-z*u;x=u;z=v;}
  const sign=Math.sign(area)*(hole?-1:1);
  for(const [u,v] of ring){
   const length=Math.hypot(u-x,v-z);
   if(!length)continue;
   const dx=(u-x)/length,dz=(v-z)/length;
   const count=Math.ceil(length/2.7),step=length/count;
   for(let n=0;n<count;n++){
    const a=x+dx*(n+.5)*step,b=z+dz*(n+.5)*step;
    const i=Math.floor(a/span),j=Math.floor(b/span),id=key(i,j);
    let cell=cells.get(id);
    if(!cell){
     cell={id,x:(i+.5)*span,z:(j+.5)*span,points:[]};
     cells.set(id,cell);
    }
    cell.points.push({x:a,z:b,nx:sign*dz,nz:-sign*dx,step,lake,seed:Math.imul(++seed,0x9e3779b1)});
   }
   x=u;z=v;
  }
 }
 for(const polygons of [rivers,lakes])for(const {outer,holes} of polygons){
  add(outer,false,polygons===lakes);
  for(const ring of holes)add(ring,true,polygons===lakes);
 }
 return cells;
}

function batch(){
 const positions=[],colors=[],uv=[],indices=[];
 return {positions,colors,uv,indices,
  vertex(x,y,z,r,g,b,u=(x+.48*y)*.42,v=(z-.76*y)*.42){
   positions.push(x,y,z);colors.push(r,g,b);uv.push(u,v);
   return positions.length/3-1;
  }
 };
}

// Broad, low fans have a submerged toe and a buried rim. The actual terrain
// triangles under each vertex determine the height, including on steep banks.
function shingle(out,chips,ground,x,z,nx,nz,level,width,random){
 const along=2.4+random()*4.6,rise=.21+random()*.27;
 const tilt=random()-.5;
 const start=out.positions.length/3;
 for(let i=-6;i<=6;i++)for(let j=-4;j<=4;j++){
  const a=i/6,b=j/4;
  const u=a*along+.16*(random()-.5),v=width*(b+.32*a*tilt)+.24*(random()-.5);
  const px=x+nz*u+nx*v,pz=z-nx*u+nz*v;
  const h=ground(px,pz)??level-.6;
  const rim=Math.abs(i)===6||Math.abs(j)===4;
  // Spread gravel into shallow water. Roll the toe under the waterline
  // and leave the middle of deep channels entirely open.
  const lens=1-a*a-b*b;
  const apron=Math.min(1.3,Math.max(0,level+.16-h))*smoothstep(lens,0,.49);
  const y=h+rise*lens+apron+.117*(random()-.5)-(rim?.16:0);
  const dry=smoothstep(y-level,-.12,.56),tint=(.39+.42*dry)*(.55+.89*random());
  // Fade before the triangulated deposit cuts through the bank. Keep
  // a broken, soil-coloured fringe on the exposed side of each bar.
  const cover=smoothstep(y-h,.022,.16)*smoothstep(1-a*a-b*b,0,.58);
  const soil=dry*(1-cover);
  out.alpha.push(cover);
  const k=out.vertex(px,y,pz,tint*(1+.17*soil),tint*(.95-.03*dry+.11*soil),tint*(.87-.09*dry-.08*soil));
  if(i>-6&&j>-4)out.indices.push(k-10,k,k-1,k-10,k-9,k);
 }
 // Place small chips directly on the draped fan, including along its
 // ragged perimeter. Sampling the original terrain would bury them.
 const end=out.positions.length/3;
 for(let i=start;i<end;i++){
  const px=out.positions[3*i],py=out.positions[3*i+1],pz=out.positions[3*i+2];
  if(py<level-.09||random()>.64)continue;
  const r=.043+.112*random()**2,tone=.49+random();
  // Sink chips into the exposed soil as the gravel cover thins out.
  const top=py-(1-out.alpha[i])*Math.max(0,py-(ground(px,pz)??py));
  const k=chips.vertex(px,top+.62*r,pz,tone,tone*.96,tone*.91);
  const turn=random()*tau;
  for(let j=0;j<5;j++){
   const angle=turn+tau*j/5;
   chips.vertex(px+r*Math.cos(angle),top-.043,pz+.72*r*Math.sin(angle),.14,.13,.12);
   chips.indices.push(k,k+1+(j+1)%5,k+1+j);
  }
 }
}

// Asymmetric, tilted caps over a buried foot. Keep the texture in metres,
// darken the contact and expose lighter, drier mineral faces above the spray.
function stone(out,x,y,z,level,r,random,contacts){
 const sides=r>.44?9:r>.22?7:5,angle=tau*random(),c=Math.cos(angle),s=Math.sin(angle);
 const width=.53+.44*random(),height=r*(.37+.62*random());
 if(r>.38&&y>level-.19)contacts.push({x,z,r,c,s,width,level});
 const slope=random()*.48-.24;
 const tint=.68+.87*random(),warm=random()*.24-.11;
 function point(a,b,h,ao){
  const py=y+h,wet=1.-smoothstep(py-level,.02,.53);
  const light=tint*ao*(1.-.45*wet);
  return out.vertex(x+c*a-s*b,py,z+s*a+c*b,light*(1.+warm),light,light*(.96-warm+.13*wet));
 }
 const start=point(.21*r*(random()-.5),0,height,1.08);
 const rings=r>.22?3:2,block=.59+.4*random(),lean=.29*(random()-.5);
 for(let k=0;k<sides;k++){
  const phase=tau*(k+.32*random())/sides;
  // Superellipse sections alternate split blocks with rounded cobbles.
  const shape=t=>Math.sign(t)*Math.abs(t)**block;
  const radius=r*(.82+.28*random());
  const a=radius*shape(Math.cos(phase)),b=radius*width*shape(Math.sin(phase));
  const f=.42+.36*random(),shade=.78+.32*random();
  point(a*f+lean*r,b*f,height*(.81+.16*random())+a*slope*.62,shade);
  if(rings===3)point(a,b,height*(.23+.25*random())+a*slope,.71*shade);
  point(a*.93,b*.93,-r*(.54+.44*random()),.24);
  const i=start+1+rings*k,j=start+1+rings*((k+1)%sides);
  out.indices.push(start,j,i);
  for(let n=0;n<rings-1;n++)out.indices.push(i+n,j+n,j+n+1,i+n,j+n+1,i+n+1);
 }
}

// Tufts of sedge on moist soil. Splay the tips from a narrow rooted base.
function sedge(out,x,y,z,h,dry,random){
 const width=h*(.44+.29*random()),turn=random()*tau;
 for(let i=0;i<3;i++){
  const a=turn+i*2.094,c=Math.cos(a),s=Math.sin(a),top=h*(.76+.45*random());
  const lean=.22+.51*random(),twist=random()-.5;
  const k=out.positions.length/3;
  for(const t of [0,1])for(const side of [-1,1]){
   const u=side*width*(.35+.65*t),v=(top*lean+u*twist)*t,light=t?1.23+.52*random():.48;
   out.vertex(x+u*c-v*s,y+(t?top*(1.+side*twist*.56):-.13),z+u*s+v*c,
    (.105+.115*dry)*light,(.205+.056*dry)*light,(.042+.04*dry)*light,(1+side)*.5,t);
  }
  out.indices.push(k,k+1,k+2,k+2,k+1,k+3);
 }
}

// The broadleaf channel of the existing forest twig mask retains individual
// leaves and a woody stem. Fill transparent texels with a neutral leaf tone
// to keep the mip chain from developing a dark fringe.
function willowMap(){
 const mask=sprayMask(true),data=new Uint8Array(256*256*4);
 for(let i=0;i<256*256;i++){
  const value=mask[2*i+1];
  data[4*i]=data[4*i+1]=data[4*i+2]=value||174;
  data[4*i+3]=value?255:0;
 }
 return new GroundMap(data,256,256,{anisotropy:4});
}

// Arch the outer shoots towards open water. Offset their forks along the
// stem so they overlap in profile without forming a flat star from above.
function willow(out,x,y,z,nx,nz,h,random){
 const turn=random()*tau,warm=random(),shoots=8+Math.floor(random()*7);
 const tint=[.084+.063*warm,.168+.051*warm,.057-.023*warm];
 function spray(px,py,pz,dx,dy,dz,angle,width,light){
  const c=Math.cos(angle)*width,s=Math.sin(angle)*width;
  const k=out.positions.length/3;
  const twist=(random()-.5)*.66;
  for(let j=0;j<=2;j++)for(const side of [-1,1]){
   const t=j*.5,offset=side*(j===0?.39:1);
   const lum=light*(.24+1.08*t+.09*side);
   out.vertex(px+dx*t*t+offset*c,py+dy*t+offset*twist*width*t,pz+dz*t*t+offset*s,
    tint[0]*lum,tint[1]*lum,tint[2]*lum,(1+side)*.5,t);
  }
  for(const a of [k,k+2])out.indices.push(a,a+1,a+2,a+2,a+1,a+3);
 }
 for(let i=0;i<shoots;i++){
  const a=turn+i*2.4,c=Math.cos(a),s=Math.sin(a);
  const reach=.22+.64*random(),dx=h*(reach*c-.19*nx),dz=h*(reach*s-.19*nz);
  const dy=h*(1.16-.52*reach)*(.76+.51*random());
  spray(x,y-.11,z,dx,dy,dz,a+1.57,h*.29,.94);
  for(const side of [-1,1]){
   const t=.32+random()*.32,w=h*(.23+.18*random());
   spray(x+dx*t*t,y-.11+dy*t,z+dz*t*t,dx*.39-side*s*w,h*(.26+.26*random()),
    dz*.39+side*c*w,a+side*.84,w*.87,.79+.47*random());
  }
 }
}

function streams({positions,colors,uv,indices}){return {positions,colors,uv,indices};}

export function buildShore(cell,ground,origin,lakeLevel){
 const contacts=[],gravel=batch(),grass=batch(),shrubs=batch(),fans={...batch(),alpha:[]};
 for(const point of cell.points){
  const {x,z,nx,nz,lake,step}=point;
  const channel=lake?null:channelAt(x,z);
  if(!lake&&(!channel||channel.distance>65))continue;
  const level=lake?lakeLevel-origin+.04:channel.level-origin+.06;
  const at=d=>ground(x+d*nx,z+d*nz);
  // Find the actual intersection on the rendered mesh. Do not bridge
  // missing grids or put river details on unrelated high tributaries.
  const low=at(-1.6),high=at(4.5);
  if(low==null||high==null||low>level+.24||high<level-.12||high>level+10)continue;
  let a=-1.6,b=4.5;
  for(let i=0;i<5;i++){
   const mid=(a+b)/2;
   if(at(mid)<level)a=mid;else b=mid;
  }
  const px=x+nx*b,pz=z+nz*b;
  let seed=point.seed;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  // A broad reach crowded with gravel gives way to short eroded cuts.
  const reach=Math.sin(.044*x+.063*z)+.79*Math.cos(.087*x-.034*z);
  const gravelly=smoothstep(reach+.45*Math.sin(.22*x-.18*z),-.79,1.14);
  const green=smoothstep(Math.sin(.29*x-.18*z)+.72*Math.cos(.077*x+.13*z),-.92,.83);
  const bar=random()<step*(.014+.24*gravelly);
  if(bar)shingle(fans,gravel,ground,px-.78*nx,pz-.78*nz,nx,nz,level,1.48+3.28*gravelly,random);
  const groups=Math.floor(step*(.31+1.14*gravelly)+random());
  for(let n=0;n<groups;n++){
   const d=random()**1.46*6.7-2.75,u=(random()-.5)*step;
   const size=.21+random()**2*(lake?1.76:1.31)*(.73+.57*gravelly);
   const fragments=3+Math.floor(random()*8);
   for(let i=0;i<fragments;i++){
    const r=i===0?size:(.097+.52*size*random())/(1.+.095*i);
    const v=d+(random()-.5)*(i?1.5:0),w=u+(random()-.5)*(i?2.7:0);
    const ex=px+nx*v+nz*w,ez=pz+nz*v-nx*w,h=ground(ex,ez);
    if(h==null||h+r<level-.1||h>level+3.5)continue;
    // Fill the high part of the gravel fan too, without lifting a
    // pebble free of its foot when it falls outside the deposit.
    const lift=bar?Math.min(.17,r*.39)*Math.max(0.,1.-v*v*.4-w*w*.14):0;
    stone(gravel,ex,h+lift,ez,level,r,random,contacts);
   }
  }
  const tufts=Math.floor(step*(1.34+8.3*green)*(1.-.44*gravelly)+random());
  for(let i=0;i<tufts;i++){
   const d=.08+random()**1.6*(lake?3.8:5.4),u=(random()-.5)*step;
   const ex=px+nx*d+nz*u,ez=pz+nz*d-nx*u,h=ground(ex,ez);
   if(h==null||h<level-.045||h>level+4.2)continue;
   const dry=smoothstep(h-level,.15,2.4)*random();
   sedge(grass,ex,h,ez,(.28+.86*random())*(.68+.62*green),dry,random);
  }
  // Leave open gravel and several metres of clear bank between thickets.
  if(random()<step*green*(lake?.32:.29)*(1.-.62*gravelly)){
   const size=.94+random()*1.64,depth=.56+random()*2.84;
   const count=2+Math.floor(4*random());
   for(let i=0;i<count;i++){
    const u=(random()-.5)*3.7,d=depth+random()-.5;
    const ex=px+nx*d+nz*u,ez=pz+nz*d-nx*u,h=ground(ex,ez);
    if(h==null||h<level+.05||h>level+3.8)continue;
    willow(shrubs,ex,h,ez,nx,nz,size*(.56+.61*random()),random);
   }
  }
 }
 // Reuse the translucent deposit draw call for a soft contact footprint.
 // Sample both rings separately so the shade follows the terrain and
 // disappears under the water instead of projecting over the channel.
 const fanVertices=fans.alpha.length;
 for(const {x,z,r,c,s,width,level} of contacts){
  const start=fans.alpha.length;
  for(let j=0;j<9;j++){
   const a=tau*j/9,dx=r*Math.cos(a),dz=r*width*Math.sin(a);
   for(const scale of [.62,1.47]){
    const u=x+scale*(dx*c-dz*s),v=z+scale*(dx*s+dz*c);
    const y=ground(u,v)??level-.5;
    fans.vertex(u,y+.043,v,.031,.026,.021);
    fans.alpha.push(scale>1?0:.63*smoothstep(y-level,-.04,.14));
   }
   const i=start+2*j,k=start+2*((j+1)%9);
   fans.indices.push(i,k,k+1,i,k+1,i+1);
  }
 }
 return {gravel:streams(gravel),fans:{...streams(fans),alpha:fans.alpha,fanVertices},grass:streams(grass),shrubs:streams(shrubs)};
}

export function createShoreDetails({root,origin,lakeLevel,terrainRings,focus,getTerrainRevision,gravel}){
 const cells=shorelineCells(),resident=new Map();
 const mineral={map:gravel,color:0xb6b2a8,vertexColors:true,roughness:.93,side:2,specularIntensity:.28};
 const materials={
  gravel:groundStyle(mineral),
  fans:groundStyle({...mineral,transparent:true,depthWrite:false}),
  grass:groundStyle({map:meadowLeaves(),vertexColors:true,side:2,alphaTest:.36}),
  shrubs:groundStyle({map:willowMap(),vertexColors:true,side:2,alphaTest:.29,specularIntensity:.25})
 };
 materials.gravel.userData.weatheredStone=true;
 for(const material of Object.values(materials))material.userData.sceneryReceiver=true;
 let revision,queue=[],lastX=Infinity,lastZ=Infinity,surfaces=[];
 function ground(x,z){
  for(const ring of surfaces){
   const y=sampleLodSurfaceHeight(ring,x,z);
   if(Number.isFinite(y))return y;
  }
  return null;
 }
 function release(id){
  for(const part of resident.get(id)?.parts??[])releaseRiverPart(part);
  resident.delete(id);
 }
 function update(eye){
  const rev=getTerrainRevision()+'|'+(focus?.stats.key??'');
  if(revision!==rev||Math.hypot(eye.x-lastX,eye.z-lastZ)>36){
   lastX=eye.x;lastZ=eye.z;revision=rev;
   surfaces=[...(focus?.patches??[]),...terrainRings].filter(r=>r.mesh?.visible&&r.zoom>=16);
   const radius=5,ix=Math.floor(eye.x/span),iz=Math.floor(eye.z/span);
   for(const [id,{cell}] of resident)if(Math.hypot(cell.x-eye.x,cell.z-eye.z)>480)release(id);
   queue=[];
   for(let j=iz-radius;j<=iz+radius;j++)for(let i=ix-radius;i<=ix+radius;i++){
    const cell=cells.get(key(i,j));
    if(!cell)continue;
    const distance=Math.hypot(cell.x-eye.x,cell.z-eye.z);
    if(distance>405)continue;
    const old=resident.get(cell.id);
    if(old&&old.samples.every(([x,z,y])=>{
     const current=ground(x,z);
     return current===y||(current!=null&&y!=null&&Math.abs(current-y)<.065);
    }))continue;
    queue.push({cell,distance});
   }
   queue.sort((a,b)=>a.distance-b.distance);
  }
  if(!queue.length)return;
  const {cell}=queue.shift();
  release(cell.id);
  // Check both the waterline and the higher dry bank on a revision.
  const samples=[];
  for(let i=0;i<cell.points.length;i+=5){
   const {x,z,nx,nz}=cell.points[i];
   samples.push([x,z,ground(x,z)],[x+3*nx,z+3*nz,ground(x+3*nx,z+3*nz)]);
  }
  if(!samples.some(s=>s[2]!=null))return;
  const parts=[];
  const layout=buildShore(cell,ground,origin,lakeLevel);
  for(const [name,{positions,colors,alpha,uv,indices}] of Object.entries(layout)){
   if(!indices.length)continue;
   const geometry=groundGeometry(positions,{colors:alpha?null:colors,uv,indices});
   const part=new GroundPart(geometry,materials[name]);
   if(alpha){
    const rgba=new Float32Array(alpha.length*4);
    for(let i=0;i<alpha.length;i++){
     rgba[4*i]=colors[3*i];rgba[4*i+1]=colors[3*i+1];rgba[4*i+2]=colors[3*i+2];rgba[4*i+3]=alpha[i];
    }
    geometry.attributes.color=floats(rgba,4);
    part.renderOrder=1;
   }
   part.name='Bjorli shore '+name;
   part.receiveShadow=true;
   root.add(part);parts.push(part);
  }
  resident.set(cell.id,{cell,parts,samples});
 }
 return {update,dispose(){
  for(const id of resident.keys())release(id);
  materials.grass.map.dispose();
  materials.shrubs.map.dispose();
  for(const material of Object.values(materials))material.dispose();
 }};
}

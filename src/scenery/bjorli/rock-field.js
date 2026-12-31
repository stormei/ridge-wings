import {smoothstep,groundGeometry,plane,groundStyle,GroundPart,attachGround} from '../airfield/ground.js';
import {sampleLodSurfaceHeight} from '../terrain/terrain-clipmap.js';

// Each 80 m cell owns one possible erratic and up to three fans of
// nine stones. Even a fully covered window fits without evicting a rock.
const span=80,outer=16,inner=6,capacity=33**2+13**2*27;

export function rockFade(distance,range){
 const t=Math.max(0,Math.min(1,(range-distance)/(.38*range)));
 return t*t*(3-2*t);
}

export function rockCell(i,j,bytes,near){
 const index=4*((j+1400)*2800+i+1400);
 const wall=bytes[index]/255,blocks=bytes[index+1]/255,scree=bytes[index+2]/255;
 const density=Math.min(1,blocks*1.65+scree+.22*wall);
 if(!density)return [];
 let seed=Math.imul(i,73856093)^Math.imul(j,19349663)^0x315ae1;
 function random(){
  seed=(seed+0x9e3779b9)|0;
  let h=Math.imul(seed^(seed>>>16),0x21f0aaad);
  h=Math.imul(h^(h>>>15),0x735a2d97);
  return ((h^(h>>>15))>>>0)/4294967296;
 }
 const out=[];
 function stone(x,z,r,range){
  const angle=6.283185*random();
  out.push({x,z,r,range,s:Math.sin(angle),c:Math.cos(angle),
   height:r*(.44+.59*random()),width:r*(.55+.39*random()),born:null});
 }
 if(random()<density*.82){
  const r=1.45+random()**2*3.8;
  stone((i+random())*span,(j+random())*span,r,Math.min(1150,365+r*155));
 }
 if(near)for(let group=0;group<3;group++){
  const core=group===0&&out[0];
  if(!core&&random()>density)continue;
  const x=core?core.x:(i+random())*span,z=core?core.z:(j+random())*span;
  const axis=random()*Math.PI,dx=Math.cos(axis),dz=Math.sin(axis);
  // A coarse centre with smaller, irregular fragments along the apron.
  const scale=.72+random()*.92;
  for(let k=0;k<9;k++){
   const u=core?(core.r+random()**2*11)*(random()<.5?-1:1):k===0?0:(random()-.5)*32;
   const v=!core&&k===0?0:(random()-.5)*(5+Math.abs(u)*.6);
   const r=scale*(k===0?1:.26+.65*random()**2);
   stone(x+dx*u-dz*v,z+dz*u+dx*v,r,Math.min(395,112+r*250));
  }
 }
 return out;
}

// A chipped, asymmetric slab. Flat normals split the sunlit planes. Darken
// the buried corners for contact shading without another shadow caster.
function slab(){
 // Unit dodecahedron with five corners per plane. Keep separate
 // triangle vertices for hard facets and unwrap each seam independently.
 const phi=(1+Math.sqrt(5))/2,points=[],positions=[],colors=[],uv=[];
 for(const x of [-1,1])for(const y of [-1,1])for(const z of [-1,1])points.push([x,y,z]);
 for(let axis=0;axis<3;axis++)for(const a of [-1,1])for(const b of [-1,1]){
  const v=[0,a/phi,b*phi];
  points.push(v.slice(axis).concat(v.slice(0,axis)));
 }
 const faces=[[3,11,7,15,13],[7,19,17,6,15],[17,4,8,10,6],[8,0,16,2,10],
  [0,12,1,18,16],[6,10,2,13,15],[2,16,18,3,13],[18,1,9,11,3],
  [4,14,12,0,8],[11,9,5,19,7],[19,5,14,4,17],[1,12,14,5,9]];
 for(const face of faces)for(let i=1;i<=3;i++){
  const first=uv.length;
  let sumZ=0;
  for(const k of [face[i],face[i+1],face[0]]){
   const [x,y,z]=points[k].map(n=>Math.fround(n/Math.sqrt(3)));
   const a=Math.min(.68,y+.13*x-.18*z);
   positions.push(x+.17*y*z,a,z-.18*x*y);
   const value=.28+.72*smoothstep(a,-.15,.62);
   colors.push(value,value,value);
   const [u,v,w]=points[k];
   sumZ+=w;
   uv.push(.5+Math.atan2(w,-u)/(2*Math.PI),.5+Math.atan2(v,Math.hypot(u,w))/Math.PI);
  }
  if(sumZ<0)for(let j=first;j<uv.length;j+=2)if(uv[j]===1)uv[j]=0;
  if(Math.max(uv[first],uv[first+2],uv[first+4])>.9&&Math.min(uv[first],uv[first+2],uv[first+4])<.1){
   for(let j=first;j<uv.length;j+=2)if(uv[j]<.2)uv[j]++;
  }
 }
 return groundGeometry(positions,{colors,uv});
}

export function createRockField({scene,textures,rings,focus,cover,excluded}){
 const {rocks:map,gravel}=textures;
 if(!map)return null;
 const material=groundStyle({color:0x939699,roughness:.94,vertexColors:true,map:gravel?.value??null});
 material.specularIntensity=.38;
 material.userData.sceneryReceiver=true;
 material.userData.weatheredStone=true;
 const mesh=new GroundPart(slab(),material);
 mesh.instances={array:new Float32Array(capacity*16),version:0};
 mesh.name='ENLB_BLOCK_FIELD';
 mesh.count=0;
 mesh.receiveShadow=true;
 mesh.visible=false;
 attachGround(scene,mesh);
 const stats={count:0,peak:0};
 // Ring buffer: one fixed slot per cell in the moving square. A cell
 // is regenerated only on entry or when it crosses the apron boundary.
 const side=2*outer+1,cells=new Array(side*side),groups=[];
 let ix,iz;
 function shift(x,z,bytes){
  ix=x;iz=z;groups.length=0;
  for(let j=z-outer;j<=z+outer;j++){
   const row=((j+side*48)%side)*side;
   for(let i=x-outer;i<=x+outer;i++){
    const slot=row+(i+side*48)%side,key=i+j*4096;
    const near=Math.max(Math.abs(i-x),Math.abs(j-z))<=inner;
    let list=cells[slot];
    if(list?.key!==key||list.near!==near){
     const index=4*((j+1400)*2800+i+1400);
     const stones=(bytes[index]|bytes[index+1]|bytes[index+2])?rockCell(i,j,bytes,near):null;
     if(list?.key===key&&list.stones?.[0]?.range>395)stones[0].born=list.stones[0].born;
     if(!list)cells[slot]=list={};
     list.key=key;list.near=near;list.stones=stones;
    }
    if(list.stones?.length)groups.push(list.stones);
   }
  }
 }
 // The regular Babylon pipeline warmer excludes instanced vertex streams.
 // Submit the real PBR layout beyond the far plane for a short startup
 // window, after the shared scan is resident. Never count it as scenery.
 let warmFrames=gravel?45:0;
 const m=mesh.instances.array;
 function update(eye,now){
  const image=map.value.image;
  if(image.width!==2800)return;
  if(eye.x**2+eye.z**2>107500**2){
   mesh.visible=false;stats.count=0;return;
  }
  const x=Math.floor(eye.x/span),z=Math.floor(eye.z/span);
  if(ix!==x||iz!==z)shift(x,z,image.data);
  const surfaces=focus?.patches.length?[...focus.patches,...rings]:rings;
  let count=0;
  for(const group of groups)for(const b of group){
   const horizontal=(eye.x-b.x)**2+(eye.z-b.z)**2;
   if(horizontal>=b.range*b.range)continue;
   let y=null;
   for(const ring of surfaces){
    if(!ring.mesh?.visible)continue;
    y=sampleLodSurfaceHeight(ring,b.x,b.z);
    if(Number.isFinite(y))break;
   }
   if(!Number.isFinite(y))continue;
   const distance=Math.sqrt(horizontal+(eye.y-y)**2);
   if(distance>=b.range)continue;
   const land=cover(b.x,b.z);
   if((land!==60&&land!==100)||excluded(b.x,b.z,y)){b.born=null;continue;}
   b.born??=now;
   const fade=rockFade(distance,b.range)*smoothstep(now-b.born,0,420);
   if(fade<.001)continue;
   const w=b.width*fade,h=b.height*fade,r=b.r*fade;
   const k=16*count++;
   m[k]=b.c*r;m[k+2]=b.s*r;m[k+5]=h;m[k+8]=-b.s*w;m[k+10]=b.c*w;
   m[k+12]=b.x;m[k+13]=y-.09*h;m[k+14]=b.z;m[k+15]=1;
  }
  if(count)warmFrames=0;
  if(warmFrames&&gravel.value.image?.width){
   if(warmFrames===45){
    m[0]=m[5]=m[10]=m[15]=1;m[13]=-200000;
    mesh.instances.version++;
   }
   warmFrames--;
   mesh.visible=true;
   mesh.count=1;
   return;
  }
  mesh.visible=count>0;
  stats.count=mesh.count=count;
  stats.peak=Math.max(stats.peak,count);
  if(count)mesh.instances.version++;
 }
 return {stats,update,dispose(){
  mesh.dispose();cells.length=groups.length=0;
 }};
}

// Independent of the regional block map. Use actual uplift on the current
// near grid to find exposed ribs. World cells keep their strike and fracture
// pattern when the camera or clipmap moves. Reject protected vertices and
// sink each fragment into the visible triangles, including on sloping ground.
const fanSpan=14,fanRadius=10,fanCapacity=(2*fanRadius+1)**2*9;
export function fractureFans(ring,cx,cz){
 const {geometry}=ring.mesh;
 const {upland}=geometry.userData.relief;
 const stones=[];
 for(let j=cz-fanRadius;j<=cz+fanRadius;j++)for(let i=cx-fanRadius;i<=cx+fanRadius;i++){
  let seed=Math.imul(i,73856093)^Math.imul(j,19349663)^0x5dd193;
  function roll(){
   seed=(Math.imul(seed,1664525)+1013904223)|0;
   return (seed>>>0)/4294967296;
  }
  const x=(i+roll())*fanSpan,z=(j+roll())*fanSpan;
  const y=sampleLodSurfaceHeight(ring,x,z);
  if(y===null||y<upland+40)continue;
  const rise=y-sampleLodSurfaceHeight(ring,x,z,true);
  if(rise<.12)continue;
  const angle=.53+(roll()-.5)*.82,c=Math.cos(angle),s=Math.sin(angle);
  const size=(.5+1.45*roll())*smoothstep(rise,.12,.46)*smoothstep(y-upland,40,200);
  if(size<.12)continue;
  for(let k=0;k<9;k++){
   const a=angle+(roll()-.5)*(k?.94:.26);
   const u=k?(roll()-.5)*10:0,v=k?(roll()-.5)*5:0;
   const east=x+c*u-s*v,south=z+s*u+c*v;
   const radius=size*(k?.09+.52*roll()**2:1);
   const h=radius*(.32+.54*roll()),w=radius*(.42+.47*roll());
   const ground=sampleLodSurfaceHeight(ring,east,south);
   if(ground===null||Math.abs(ground-sampleLodSurfaceHeight(ring,east,south,true))<.04)continue;
   stones.push({x:east,y:ground,z:south,c:Math.cos(a),s:Math.sin(a),radius,h,w});
  }
 }
 return stones;
}

export function createFractureFans(scene,ring,gravel){
 const material=groundStyle({color:0x96938b,roughness:.92,vertexColors:true,map:gravel});
 material.userData.sceneryReceiver=true;
 material.userData.weatheredStone=true;
 const mesh=new GroundPart(slab(),material);
 const m=new Float32Array(fanCapacity*16);
 mesh.instances={array:m,version:0};
 mesh.name='UPLAND_FRACTURES';
 mesh.receiveShadow=true;
 mesh.visible=false;
 attachGround(scene,mesh);
 let oldHeights,oldX,oldZ,stones=[];
 function update(eye){
  const data=ring.mesh?.geometry.userData;
  mesh.visible=false;
  if(!ring.mesh?.visible||!data?.relief?.landform||!data.contactHeights||eye.y<data.relief.upland-90)return;
  const cx=Math.floor(eye.x/fanSpan),cz=Math.floor(eye.z/fanSpan);
  if(oldHeights!==data.contactHeights||cx!==oldX||cz!==oldZ){
   oldX=cx;oldZ=cz;oldHeights=data.contactHeights;
   stones=fractureFans(ring,cx,cz);
  }
  let count=0;
  for(const b of stones){
   const d2=(eye.x-b.x)**2+(eye.y-b.y)**2+(eye.z-b.z)**2;
   const range=Math.min(129,43+86*b.radius);
   if(d2>=range*range)continue;
   const f=rockFade(Math.sqrt(d2),range),k=16*count++;
   m[k]=b.c*b.radius*f;m[k+2]=b.s*b.radius*f;m[k+5]=b.h*f;
   m[k+8]=-b.s*b.w*f;m[k+10]=b.c*b.w*f;
   m[k+12]=b.x;m[k+13]=b.y-.19*b.h*f;m[k+14]=b.z;m[k+15]=1;
  }
  mesh.visible=count>0;
  mesh.count=count;
  if(count)mesh.instances.version++;
 }
 return {update,dispose:()=>mesh.dispose()};
}

import {GroundPart,attachGround,groundStyle} from '../airfield/ground.js';
import {BJORLI_RUNWAY} from '../bjorli/bjorli-airfield-layout.js';
import {bjorliApronTerrainHeight} from '../bjorli/bjorli-apron-height.js';
import {sampleLodSurfaceHeight} from './terrain-clipmap.js';
import {smoothstep} from './terrain-math.js';
import {clump,cobble,deadfall,sward,fern,meadow,hayfield,woodland} from './clutter-templates.js';
import {channelAt} from '../bjorli/m16-channel.js';
import {enlbMaterials,enlbGroundClutter,enlbMaterialRadius} from '../bjorli/te3-trial.js';
import {swaleCentre} from './drainage.js';

// Each world cell owns three irregular colonies. Their satellites travel
// at most 3.6 m into a neighbour. The last one fades before its owner can
// leave this cache. A small moving window also bounds the initial upload.
const span=10,radius=9,side=2*radius+1,limit=80,capacity=side*side*3*6;
const offsets=[];
for(let z=-radius;z<=radius;z++)for(let x=-radius;x<=radius;x++)offsets.push([x,z]);
offsets.sort(([a,b],[c,d])=>a*a+b*b-c*c-d*d);

function randomSequence(i,j){
 let seed=Math.imul(i,0x9e3779b9)^Math.imul(j,0x5bd1e995)^0x716816a;
 return ()=>{
  seed=(seed+0x9e3779b9)|0;
  let h=Math.imul(seed^(seed>>>16),0x21f0aaad);
  h=Math.imul(h^(h>>>15),0x735a2d97);
  return ((h^(h>>>15))>>>0)/4294967296;
 };
}

// Negative spans protect access and foundations. Zero-radius bank traces
// are handled by the external water mask. Keep only this cell's overlaps.
function nearbySpans(spans,x,z,width=span,subset){
 const list=[];
 const count=subset?subset.length:spans.length/5;
 for(let row=0;row<count;row++){
  const i=subset?subset[row]:row*5;
  const r=Math.abs(spans[i+4]);
  if(!r)continue;
  const a=spans[i],b=spans[i+1],u=spans[i+2],v=spans[i+3],pad=r+7;
  if(Math.min(a,u)>x+width+pad||Math.max(a,u)<x-pad||
     Math.min(b,v)>z+width+pad||Math.max(b,v)<z-pad)continue;
  list.push(i);
 }
 return list;
}

function clearance(x,z,spans,list){
 let d=12;
 for(const i of list){
  const a=x-spans[i],b=z-spans[i+1],u=spans[i+2]-spans[i],v=spans[i+3]-spans[i+1];
  const t=Math.max(0,Math.min(1,(a*u+b*v)/(u*u+v*v||1)));
  d=Math.min(d,Math.sqrt((a-u*t)**2+(b-v*t)**2)-Math.abs(spans[i+4]));
 }
 return d;
}

function runwayDistance(x,z,strips){
 let d=Infinity;
 for(const s of strips){
  const u=(x-s.x)/s.sx,v=z-s.z;
  if(s.enlb&&bjorliApronTerrainHeight(u,v,1)<1)return -1;
  const a=u-(s.enlb?BJORLI_RUNWAY.centerX:0),b=v-(s.enlb?BJORLI_RUNWAY.centerZ:0);
  const across=Math.abs(a*s.c+b*s.s)-s.halfWidth;
  const along=Math.abs(a*s.s-b*s.c)-s.length*.5;
  d=Math.min(d,Math.max(across,along));
 }
 return d;
}

// Align the instance tangent plane with the very same triangle used by
// sampleLodSurfaceHeight. The Y shears preserve the upright growth axis.
function place(ring,x,y,z,u,v,type,a,w,h,b,tint,range,slope){
 const n=ring.segments,gx=u*n,gz=v*n,i=Math.floor(gx),j=Math.floor(gz);
 const row=n+1,p=ring.mesh.geometry.attributes.position.array;
 const k=3*(j*row+i)+1,step=3*row;
 const dx=n/(ring.bounds.maxX-ring.bounds.minX),dz=n/(ring.bounds.maxZ-ring.bounds.minZ);
 const upper=gx-i+gz-j<=1;
 const sx=dx*(slope?slope.x:upper?p[k+3]-p[k]:p[k+step+3]-p[k+step]);
 const sz=dz*(slope?slope.z:upper?p[k+step]-p[k]:p[k+step+3]-p[k+3]);
 if(sx*sx+sz*sz>1.28)return null;
 const c=Math.cos(a),s=Math.sin(a);
 return {x,y,z,type,w,h,b,c,s,tx:c*sx+s*sz,tz:c*sz-s*sx,tint,range};
}

// This is the same signed station and side as the drainage earthworks.
// Leave the hangar crossing clear and feather both ends of the channel.
function drainWeight(x,z,strips){
 for(const s of strips){
  if(!s.enlb)continue;
  const a=(x-s.x)/s.sx-BJORLI_RUNWAY.centerX,b=z-s.z-BJORLI_RUNWAY.centerZ;
  const across=a*s.c+b*s.s,station=a*s.s-b*s.c,side=-Math.sign(across);
  if(Math.abs(across)<21||Math.abs(across)>36||Math.abs(station)>=410)continue;
  if(side<0&&station>252&&station<402)continue;
  const edge=Math.abs(Math.abs(across)-swaleCentre(station,side));
  return (1-smoothstep(edge,.58,3.8))*(1-smoothstep(Math.abs(station),370,410));
 }
 return 0;
}

export function clutterCell(options,i,j,subset,terrainM3=options.terrainM3,trial=options){
 const {ring,cover,excluded,terrainDetail}=options;
 const {terrainM5,materialRadius=500}=trial;
 const {mesh,bounds}=ring;
 const {photo,spans=[],strips,upland}=mesh.geometry.userData.relief;
 // One scratch gradient per cell, returned by the same triangle lookup.
 const slope=mesh.geometry.userData.adaptive?{x:0,z:0}:null;
 const next=randomSequence(i,j),out=[];
 const roads=nearbySpans(spans,i*span,j*span,span,subset);
 for(let group=0;group<3;group++){
  const x0=(i+next())*span,z0=(j+next())*span;
  const yaw=next()*Math.PI*2,c=Math.cos(yaw),s=Math.sin(yaw),choice=next();
  const tone=next(),size=next(),extent=1.1+next()*2.5;
  for(let k=0;k<6;k++){
   // Consume all random numbers before masking so a missing photo pixel
   // or a new building never reshuffles the rest of the colony.
   const along=k?(next()*2-1)*extent:0,across=k?(next()*2-1):0;
   const x=x0+c*along-s*across,z=z0+s*along+c*across;
   const turn=next()*Math.PI*2,scale=next(),blend=next(),aspect=next();
   const u=(x-bounds.minX)/(bounds.maxX-bounds.minX),v=(z-bounds.minZ)/(bounds.maxZ-bounds.minZ);
   if(u<=0||v<=0||u>=1||v>=1)continue;
   const q=4*(Math.floor(v*256)*256+Math.floor(u*256));
   const r=photo[q],g=photo[q+1],b=photo[q+2];
   if(!photo[q+3]||b>g+3||Math.min(r,g,b)>194)continue;
   const airport=runwayDistance(x,z,strips);
   if(airport<2.2)continue;
   const road=clearance(x,z,spans,roads);
   if(road<.9)continue;
   const code=cover?.(x,z);
   if(code===50||code===70||code===80||code===95)continue;
   const y=sampleLodSurfaceHeight(ring,x,z,false,slope);
   const high=y>upland+50,wood=code===10&&!high;
   const green=g-.46*r-.54*b;
   const edge=terrainM3?materialRadius-Math.max(Math.abs(x),Math.abs(z)):0;
   // Feather by stable individual selection, never by a cell centre.
   const survey=edge>0&&blend<smoothstep(edge,0,62);
   if(survey&&channelAt(x,z)?.bank>-1.25)continue;
   if(green<3&&Math.abs(r-b)<17&&!high&&road>6&&!survey)continue;
   const verge=airport<33,cut=road<5;
   const stones=code===60||code===100||high;
   // Keep mown grass free of logs and rocks. Sparse low seed heads and
   // bent leaves are confined to patches, especially on ditch margins.
   const drain=(terrainDetail||survey)&&verge?drainWeight(x,z,strips):0;
   // More low growth near the broken ditch lip. Keep open strips between
   // colonies in the cut grass. Vary the density with aerial hue only.
   const turf=terrainDetail||survey?smoothstep(green,3,24):0;
   if(!survey&&(verge||code===40)&&choice>(terrainDetail?.45+.15*turf+.39*drain:.32))continue;
   let type,w,h,width,angle=turn,range,basalRange=0,stump=false;
   if(wood&&!verge&&road>2.7&&choice<.22){
    if(k>2)continue;
    type='wood';
    w=k?.15+.43*scale:.52+.98*size;
    h=width=w*(k?.054:.089);
    range=k?39:79;
    angle=yaw+turn*.19;
    // Retain both satellites as fallen limbs. An occasional main stem
    // broke close to ground level, with the forks still rooted in soil.
    if(terrainM5&&survey&&k===0&&choice<.072){
     stump=true;
     w=.105+.131*size;
     width=w*(.73+.33*aspect);
     h=.14+.23*scale;
     range=48+17*size;
    }
   }else if(!verge&&code!==40&&choice<(stones?.79:cut?.71:wood?.39:.063)){
    type='stone';
    w=(k?.06+.18*scale**2:.21+.45*size)*(cut?.54:stones?1:.5);
    h=w*(.24+.48*blend);
    width=w*(.5+.43*aspect);
    range=Math.min(limit,24+105*w);
   }else if(survey&&!stones){
    // World-aligned patches tie neighbouring tussocks together. Preserve
    // the low mown foreground, then raise culms along the drainage lip.
    const patch=.5+.26*Math.sin(.32*x-.17*z)+.24*Math.sin(.095*x+.53*z);
    const shade=wood&&!verge;
    const frond=shade&&tone+.4*patch>.49;
    type=frond?'fern':'meadow';
    const vigour=.33*size+.35*scale+.32*patch;
    const clipped=verge||code===40;
    w=(frond?.35:.48)+.53*vigour;
    w=Math.min(w,.77*road);
    // Emerging ferns are narrow and upright. Mature fronds spread
    // out as they bow. Mix shorter and taller culms within each colony.
    width=w*(frond?.51+.3*scale+.18*aspect:.55+.44*aspect);
    h=(frond?.34+.55*vigour:clipped?.085+.19*vigour:.18+.39*vigour)+.267*drain;
    h*=frond?1.16-.29*scale:.8+.36*blend;
    if(terrainM5&&!frond){
     // Spread growth along the same wet edges that produce high culms.
     // Older grass in open fields forms low mats below the flowering
     // stems. Shade and mowing keep both strata sparse.
     const lush=.41*patch+.24*turf+.22*drain+.13*size;
     const spread=shade?.86:1.09+.41*lush;
     w=Math.min(w*spread,.77*road);
     width=Math.min(width*spread,.77*road);
     h*=shade?.63:clipped?1+.47*drain:.94+.33*lush;
     if(!shade&&aspect<.22+.72*lush)basalRange=19+10*lush;
    }
    angle=frond?turn:yaw+1.3*Math.sin(turn)+k*2.4;
    range=frond?33+9*scale:48+20*vigour;
   }else{
    if(stones&&choice<.9||!wood&&!verge&&!cut&&!stones&&choice>.71)continue;
    type='herb';
    const short=verge||code===40;
    w=(.17+.36*size)*(.65+scale*.62)*(short?.52:1);
    h=w*(short?.44:.48+.54*aspect);
    width=w*(.57+.41*blend);
    if(terrainDetail){
     // Mown grass forms wide, low mats. Taller plants follow depressions
     // and roadside cuts. A slight common lean gives colonies direction.
     const margin=short?drain:cut?.6:0;
     const spread=short?1.96:1.15;
     w=Math.min(.72,w*spread);
     width=Math.min(.72,width*spread);
     if(short)h=Math.min(.14,.03+1.13*h)+margin*(.085+.13*aspect);
     else h*=1+.27*margin;
     angle=yaw+.57*Math.sin(turn)+k*1.31;
    }
    range=Math.min(77,26+100*h);
   }
   if(excluded?.(x,z,y,code))continue;
   const item=place(ring,x,y,z,u,v,type,angle,w,h,width,.65+.43*tone+.22*blend,range,slope);
   if(item){
    // Vary dry straw against cool, fresh growth without imprinting the
    // brightness of baked aerial shadows on the live lighting model.
    if(terrainDetail&&type==='herb')item.straw=(1-.79*turf)*(.41+.59*tone)*(1-.74*drain);
    if(type==='meadow')item.straw=(.95-.62*turf)*(.23+.77*tone)*(1-.78*drain);
    if(basalRange)item.basalRange=basalRange;
    if(stump)item.stump=true;
    out.push(item);
   }
  }
 }
 return out;
}

function createBatch(scene,type,template,map,slots=capacity){
 const material=groundStyle({vertexColors:true,roughness:.94,map,side:type==='wood'||type==='stone'?0:2});
 material.specularIntensity=.26;
 material.userData.sceneryReceiver=true;
 if(type==='stone')material.userData.weatheredStone=true;
 const mesh=new GroundPart(template(),material);
 mesh.instances={array:new Float32Array(slots*16),colors:new Float32Array(slots*4),dynamicColors:true,version:0};
 mesh.name='GROUND_'+type.toUpperCase();
 mesh.receiveShadow=true;
 mesh.visible=false;
 mesh.count=0;
 attachGround(scene,mesh);
 return mesh;
}

function submit(part,item,f,basal=false){
 const {array:m,colors:rgb}=part.instances;
 const k=part.count++*16,l=k/4;
 const {x,y,z,tint}=item;
 let {c,s,tx,tz,w,h,b}=item;
 if(basal){
  // A quarter turn about the same root. Rotate the two terrain
  // derivatives too, or the low blades float on a cross slope.
  c=-item.s;s=item.c;tx=item.tz;tz=-item.tx;
  w*=.83;b*=.83;h*=.52;
 }
 // Wood shares a stream between fallen and upright stems. Rewrite
 // every basis component that can change when a slot is recycled.
 if(item.stump){
  // Map the log's broken negative X end to the top. Keep a positive
  // determinant and shear the radial plane onto the supporting slope.
  m[k]=0;m[k+1]=-h*f;m[k+2]=0;
  m[k+4]=c*w*f;m[k+5]=tx*w*f;m[k+6]=s*w*f;
  const offset=.59*w*f;
  m[k+12]=x-c*offset;m[k+13]=y-tx*offset+.19*h*f;m[k+14]=z-s*offset;
 }else{
  m[k]=c*w*f;m[k+1]=tx*w*f;m[k+2]=s*w*f;
  m[k+4]=0;m[k+5]=h*f;m[k+6]=0;
  m[k+12]=x;m[k+13]=y;m[k+14]=z;
 }
 m[k+8]=-s*b*f;m[k+9]=tz*b*f;m[k+10]=c*b*f;
 m[k+15]=1;
 rgb[l]=tint;rgb[l+1]=.42+.58*tint;rgb[l+2]=.88*tint;rgb[l+3]=1;
 if(item.straw){
  rgb[l]*=1+.48*item.straw;
  rgb[l+1]*=1-.08*item.straw;
 }
}

// Reject whole colonies before the moving camera touches individual rows.
// Bound the actual roots, including those across the nominal cell edge.
// The per-object fade and cone still run on every surviving item.
function boundCell(cell){
 const {items}=cell;
 if(!items.length)return;
 const x=cell.x=(cell.i+.5)*span,y=cell.y=items[0].y,z=cell.z=(cell.j+.5)*span;
 let square=0,range=0;
 for(const p of items){
  square=Math.max(square,(p.x-x)**2+(p.y-y)**2+(p.z-z)**2);
  range=Math.max(range,p.range);
 }
 cell.radius=Math.sqrt(square);
 cell.reach2=(cell.radius+range)**2;
}

export function createGroundClutter(options){
 const {scene,ring,scans,terrainDetail}=options;
 const terrainM3=enlbMaterials(),terrainM5=terrainDetail&&enlbGroundClutter();
 const trial={terrainM5,materialRadius:enlbMaterialRadius()};
 // Any cell with a visible plant fits entirely inside the range, plus
 // maximum satellite offset and one cell diagonal. Partition the original
 // three instance streams by that conservative disk area. Wood uses at
 // most three slots per group. All five buffers together stay below M2.
 const slots=(range,count=18)=>terrainM3?
  count*Math.ceil(Math.PI*((range+Math.hypot(3.6,1)+Math.SQRT2*span)/span)**2):capacity;
 const parts={wood:createBatch(scene,'wood',()=>deadfall(terrainDetail),scans.color.value,slots(79,9)),
  stone:createBatch(scene,'stone',cobble,scans.gravel.value,slots(limit)),
  herb:createBatch(scene,'herb',terrainDetail?sward:clump,null,slots(77))};
 if(terrainM3){
  parts.meadow=createBatch(scene,'meadow',terrainM5?hayfield:meadow,null,slots(68));
  parts.fern=createBatch(scene,'fern',terrainM5?woodland:fern,null,slots(42));
 }
 const batches=Object.values(parts),cells=new Array(side*side);
 const stats={wood:0,stone:0,herb:0,count:0};
 if(terrainM3)stats.meadow=stats.fern=0;
 let previousX,previousY,previousZ,settled=false;
 let oldX,oldY,oldZ,oldCone;
 let oldHeights,hasCover=false,generation=0;
 let sourceSpans,subset,anchorX,anchorZ;
 function refresh(){generation++;settled=false;}
 function update(eye,now,forward,cone=0){
  const data=ring.mesh?.geometry.userData;
  const ground=ring.mesh?.visible&&data?.relief&&sampleLodSurfaceHeight(ring,eye.x,eye.z);
  if(!Number.isFinite(ground)||eye.y-ground>115){
   for(const mesh of batches)mesh.visible=false;
   stats.wood=stats.stone=stats.herb=stats.count=0;
   if(terrainM3)stats.meadow=stats.fern=0;
   sourceSpans=subset=undefined;
   settled=false;
   return;
  }
  // A retained tile can change height or resolve its survey/land cover
  // while the eye is paused. Never retain all its old height buffers.
  const available=options.cover?.(eye.x,eye.z)!=null;
  if(data.contactHeights!==oldHeights||available!==hasCover||
     terrainDetail&&sourceSpans!==data.relief.spans){
   oldHeights=data.contactHeights;
   hasCover=available;
   if(terrainDetail){
    sourceSpans=data.relief.spans;
    subset=undefined;
   }
   refresh();
  }
  if(settled&&eye.x===previousX&&eye.y===previousY&&eye.z===previousZ&&
     forward?.x===oldX&&forward?.y===oldY&&forward?.z===oldZ&&cone===oldCone)return;
  oldX=forward?.x;oldY=forward?.y;oldZ=forward?.z;oldCone=cone;
  previousX=eye.x;previousY=eye.y;previousZ=eye.z;
  const cx=Math.floor(eye.x/span),cz=Math.floor(eye.z/span);
  // Survey arrays also cover the distant parts of the moving terrain mesh.
  // Scan those once per source revision or 80 m of travel rather than once
  // per new 10 m cell. Keep the original indices and full clearance radii.
  if(sourceSpans&&(!subset||Math.abs(cx-anchorX)>8||Math.abs(cz-anchorZ)>8)){
   anchorX=cx;anchorZ=cz;
   const r=radius+8;
   subset=nearbySpans(sourceSpans,(cx-r)*span,(cz-r)*span,(2*r+1)*span);
  }
  for(const mesh of batches)mesh.count=0;
  let budget=14;
  settled=true;
  for(const [a,b] of offsets){
   const i=cx+a,j=cz+b,slot=((j%side+side)%side)*side+((i%side+side)%side);
   let cell=cells[slot];
   const resident=cell?.i===i&&cell.j===j;
   if(!resident||cell.generation!==generation){
    if(budget){
     budget--;
     cells[slot]=cell={i,j,generation,items:clutterCell(options,i,j,subset,terrainM3,trial),start:resident?cell.start:now};
     if(terrainDetail)boundCell(cell);
    }else{
     // Keep the previous mesh's colony until its replacement is ready.
     // Never let a ring update empty all but the first few cells at once.
     settled=false;
     if(!resident)continue;
    }
   }
   const birth=smoothstep(now-cell.start,0,320);
   if(birth<1)settled=false;
   if(terrainDetail){
    if(!cell.items.length)continue;
    const x=cell.x-eye.x,y=cell.y-eye.y,z=cell.z-eye.z,d2=x*x+y*y+z*z;
    if(d2>=cell.reach2)continue;
    // The view direction is unit length. The largest possible dot product
    // rises by radius, and the smallest possible distance falls by radius.
    if(forward&&x*oldX+y*oldY+z*oldZ<(Math.sqrt(d2)-cell.radius)*cone-cell.radius-4)continue;
   }
   for(const item of cell.items){
    const x=item.x-eye.x,y=item.y-eye.y,z=item.z-eye.z;
    const d2=x*x+y*y+z*z;
    if(d2>=item.range*item.range)continue;
    const distance=Math.sqrt(d2);
    // The camera diagonal encloses every corner, also when banked.
    // Allow 4 m for a sheared log, including its fork and broken ends.
    if(forward&&x*oldX+y*oldY+z*oldZ<distance*cone-4)continue;
    const f=birth*(1-smoothstep(distance/item.range,.58,1));
    if(f>.015)submit(parts[item.type],item,f);
    // A root is either an ordinary herb or a meadow plant. At most one
    // transform per root enters the existing herb stream, even in M5.
    if(terrainM5&&distance<item.basalRange){
     const low=birth*(1-smoothstep(distance/item.basalRange,.42,1));
     if(low>.015)submit(parts.herb,item,low,true);
    }
   }
  }
  stats.count=0;
  for(const mesh of batches){
   mesh.visible=mesh.count>0;
   if(mesh.count)mesh.instances.version++;
   stats.count+=mesh.count;
  }
  stats.wood=parts.wood.count;
  stats.stone=parts.stone.count;
  stats.herb=stats.count-stats.wood-stats.stone;
  if(terrainM3){
   stats.meadow=parts.meadow.count;
   stats.fern=parts.fern.count;
  }
 }
 return {update,refresh,stats,dispose(){
  for(const part of batches)part.dispose();
  cells.length=0;
  sourceSpans=subset=oldHeights=undefined;
 }};
}

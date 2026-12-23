import {BufferGeometry,Float32BufferAttribute} from 'three';
import {random,boulders,obstacleField} from '../bjorli/rapids.js';

// Worker only. Refine the triangles left after channel trimming. A shared
// lattice on each row preserves both the fitted diagonal and any missing rows.
export function regionalRapids(base,id,origin,eye){
 const src=base.attributes,index=base.index.array;
 const stride=index[2]-index[0],cells=stride-1;
 const target=cells===1?Math.max(3,Math.ceil(src.channelWidth.array[0]*.75)):4;
 const n=Math.min(target,Math.max(1,Math.floor(Math.sqrt(48000/(index.length/6)))));
 const columns=cells*n+1;
 const positions=[],uv=[],flow=[],grade=[],width=[],coverage=[],strength=[],indices=[];
 const rocks=[],field=[],effect=[0,0,0,0];
 const seed=[...id].reduce((h,c)=>Math.imul(h,31)+c.charCodeAt(0)|0,0);
 let lastRow=-1,lastBin=-1,partial=false;
 function row(start,next,t){
  const offset=grade.length;
  for(let i=0;i<columns;i++){
   const cell=Math.min(cells-1,Math.floor(i/n)),s=i/n-cell;
   const a=start+cell,b=next+cell;
   const diagonal=s+t>1;
   const p=diagonal?b+1:a,q=a+1,r=b;
   const v=diagonal?1-t:s,w=diagonal?1-s:t;
   function blend(attr,size=1,k=0){
    const data=attr.array;
    return data[p*size+k]*(1-v-w)+data[q*size+k]*v+data[r*size+k]*w;
   }
   const x=blend(src.position,3),y=blend(src.position,3,1),z=blend(src.position,3,2);
   positions.push(x,y,z);
   uv.push(blend(src.uv,2),blend(src.uv,2,1));
   flow.push(blend(src.flowDirection,2),blend(src.flowDirection,2,1));
   grade.push(blend(src.riverSlope));
   width.push(blend(src.channelWidth));
   coverage.push(src.reachEnd?blend(src.reachEnd):1);
   strength.push(Math.max(0,Math.min(1,(105000-Math.hypot(x,z))/10,(y+origin-.2)/2)));
  }
  const end=offset+columns-1;
  const span=Math.hypot(positions[end*3]-positions[offset*3],positions[end*3+2]-positions[offset*3+2]);
  const station=uv[offset*2+1],bin=Math.floor(station/8);
  const slope=grade[offset];
  const scale=Math.min(1,span/5);
  for(let k=offset;k<=end;k++)strength[k]*=scale;
  if(bin!==lastBin&&station-bin*8>=2+3*random(seed,bin,0)&&span>=1.6&&slope>.012){
   lastBin=bin;
   const lanes=Math.max(1,Math.floor(span/7));
   for(let lane=0;lane<lanes;lane++){
    const rand=k=>random(seed+lane,bin,k);
    if(rand(1)>Math.min(.65,(slope-.012)*32))continue;
    const u=(lane+.23+.54*rand(2))/lanes;
    const k=offset+Math.round(u*(columns-1));
    const radius=Math.min(span*.18,.62+1.02*rand(3)**2);
    if(coverage[k]<.65||strength[k]<scale||Math.min(uv[k*2],1-uv[k*2])*span<radius*1.35)continue;
    const x=positions[k*3],z=positions[k*3+2];
    rocks.push({own:true,x,z,level:positions[k*3+1]+origin,station,radius,
     height:radius*(.42+.44*rand(4)),seed:rand(5),dx:flow[k*2],dz:flow[k*2+1]});
   }
  }
  return offset;
 }
 // Keep distant cells on the original triangles in the same draw. End
 // the refined patch well beyond the 265 m fade and prefetch its successor.
 const coarse=new Map();
 function original(k){
  if(coarse.has(k))return coarse.get(k);
  const v=grade.length;
  coarse.set(k,v);
  const p=src.position.array,f=src.flowDirection.array,u=src.uv.array;
  positions.push(p[3*k],p[3*k+1],p[3*k+2]);
  flow.push(f[2*k],f[2*k+1]);uv.push(u[2*k],u[2*k+1]);
  grade.push(src.riverSlope.array[k]);width.push(src.channelWidth.array[k]);
  coverage.push(src.reachEnd?.array[k]??1);strength.push(0);
  return v;
 }
 for(let i=0;i<index.length;i+=6*cells){
  const a=index[i],b=index[i+2];
  if(eye){
   const p=src.position.array,mid=(a+Math.floor(cells/2))*3;
   const radius=440+src.channelWidth.array[a];
   if((p[mid]-eye.x)**2+(p[mid+2]-eye.z)**2>radius**2){
    partial=true;
    for(let k=i;k<i+6*cells;k++)indices.push(original(index[k]));
    lastRow=-1;
    continue;
   }
  }
  let prev=a===lastRow?grade.length-columns:row(a,b,0);
  for(let j=1;j<=n;j++){
   const next=row(a,b,j/n);
   for(let k=0;k<columns-1;k++){
    const p=prev+k,q=next+k;
    indices.push(p,p+1,q,p+1,q+1,q);
   }
   prev=next;
  }
  lastRow=b;
 }
 // Chainage is monotonic even at tight bends. Only visit nearby obstacles.
 let first=0;
 for(let k=0;k<grade.length;k++){
  if(!strength[k]){field.push(0,0,0,0);continue;}
  const station=uv[2*k+1];
  while(first<rocks.length&&rocks[first].station<station-14)first++;
  let deflect=0,drag=0,lift=0,wake=0;
  for(let j=first;j<rocks.length&&rocks[j].station<=station+8;j++){
   const {x,z,dx,dz,radius}=rocks[j];
   const u=(positions[k*3]-x)/radius,v=(positions[k*3+2]-z)/radius;
   obstacleField(u*dx+v*dz,v*dx-u*dz,effect);
   deflect+=effect[0];drag+=effect[1];lift+=effect[2];wake+=effect[3];
  }
  field.push(deflect,drag,lift,wake);
 }
 const water=new BufferGeometry();
 for(const [key,data,size] of [['position',positions,3],['uv',uv,2],['flowDirection',flow,2],
  ['riverSlope',grade,1],['channelWidth',width,1],['reachEnd',coverage,1],
  ['waterClearance',strength,1],['color',field,4]])water.setAttribute(key,new Float32BufferAttribute(data,size));
 water.setIndex(indices);
 return {water,stones:boulders(rocks,origin),partial};
}

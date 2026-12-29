import {TerrainStreamAttribute as Stream} from '../terrain/terrain-surface.js';
import {smoothstep} from '../airfield/ground.js';
import {Clamp as clamp,Lerp as lerp} from '@babylonjs/core/Maths/math.scalar.functions.js';

// The M14 tile builder stores complete downstream ELVIS polylines, duplicated
// where they cross tiles. Build the small local index once per tile handoff.
export const origins=['-1_-1','-1_0','0_-1','0_0'];
const radius=48,cell=64;
function index(tiles){
 const bins=new Map(),seen=new Set(),segments=[];
 for(const key of origins)for(const r of tiles.get(key)?.reaches??[]){
  if(seen.has(r.id)||Math.max(r.minX,-r.maxX,r.minZ,-r.maxZ)>1600+radius)continue;
  seen.add(r.id);
  const lengths=[0];
  for(let i=1;i<r.points.length;i++){
   const [u,v]=r.points[i-1],[x,z]=r.points[i],dx=x-u,dz=z-v;
   const length=Math.hypot(dx,dz);
   lengths.push(lengths[i-1]+length);
   if(!length||Math.max(Math.min(u,x),Math.min(v,z),-Math.max(u,x),-Math.max(v,z))>1600+radius)continue;
   const s={u,v,dx:dx/length,dz:dz/length,length,width:r.width,points:r.points,lengths,i,id:segments.length};
   segments.push(s);
   for(let a=Math.floor((Math.min(u,x)-radius)/cell);a<=Math.floor((Math.max(u,x)+radius)/cell);a++)
    for(let b=Math.floor((Math.min(v,z)-radius)/cell);b<=Math.floor((Math.max(v,z)+radius)/cell);b++){
     const id=a+b*65536;
     if(!bins.has(id))bins.set(id,[]);
     bins.get(id).push(s);
    }
  }
 }
 return {bins,segments};
}

// Follow the centre line around bends. A 72 m baseline damps metre-scale
// terrain fluctuations. A lateral minimum limits false drops from bank pixels.
function profile(s,height){
 const {points,lengths,i}=s;

 function sample(d){
  let j=i;
  while(j>1&&d<lengths[j-1])j--;
  while(j<points.length-1&&d>lengths[j])j++;
  const [x,z]=points[j-1],[u,v]=points[j];
  const length=lengths[j]-lengths[j-1]||1,dx=(u-x)/length,dz=(v-z)/length;
  const east=x+dx*(d-lengths[j-1]),south=z+dz*(d-lengths[j-1]);
  const offset=Math.min(6,s.width*.3);
  let h=Infinity;
  for(const k of [-offset,0,offset]){
   const value=height(east-dz*k,south+dx*k);
   if(Number.isFinite(value))h=Math.min(h,value);
  }
  return h;
 }
 const n=Math.ceil(s.length/12),start=lengths[i-1],step=s.length/n;
 const values=[];
 for(let j=-1;j<=n+1;j++)values.push(sample(clamp(start+j*step,0,lengths.at(-1))));
 const levels=[],grades=[];
 for(let j=0;j<=n;j++){
  const mid=values[j+1];
  const before=Number.isFinite(values[j])?values[j]:mid;
  const after=Number.isFinite(values[j+2])?values[j+2]:mid;
  levels.push((before+2*mid+after)*.25);
  const lo=Math.max(0,start+j*step-36),hi=Math.min(lengths.at(-1),start+j*step+36);
  const a=sample(lo),b=sample(hi);
  grades.push(hi-lo>=16&&Number.isFinite(a)&&Number.isFinite(b)?clamp((a-b)/(hi-lo),0,.08):0);
 }
 return {grades,levels,n};
}

// Extend weak vectors only along rendered triangles, attenuating each hop.
// A detached pool without any ELVIS support remains still.
function bridge(geometry,vectors){
 const pairs=[];
 if(!geometry.index)return pairs;
 const tri=geometry.index.array;
 const count=vectors.length/2,source=new Int32Array(count),strength=new Float32Array(count);
 for(let i=0;i<count;i++)strength[i]=vectors[2*i]**2+vectors[2*i+1]**2;
 const candidate=new Float32Array(count);
 for(let pass=0;pass<8;pass++){
  source.fill(-1);
  candidate.set(strength);
  for(let k=0;k<tri.length;k++){
   const a=tri[k],b=tri[k-k%3+(k%3+1)%3];
   if(strength[a]<.25&&candidate[a]<strength[b]*.81){source[a]=b;candidate[a]=strength[b]*.81;}
   if(strength[b]<.25&&candidate[b]<strength[a]*.81){source[b]=a;candidate[b]=strength[a]*.81;}
  }
  const start=pairs.length;
  // Stronger donors first in the search. Copy outwards from the weakest
  // recipients so each pass advances by at most one triangle edge.
  const recipients=[];
  for(let i=0;i<count;i++)if(source[i]>=0)recipients.push(i);
  recipients.sort((a,b)=>strength[a]-strength[b]);
  for(const i of recipients){
   const j=source[i];
   vectors[2*i]=vectors[2*j]*.9;vectors[2*i+1]=vectors[2*j+1]*.9;
   pairs.push(i,j);
  }
  if(start===pairs.length)break;
  strength.set(candidate);
 }
 return pairs;
}

export function channelDirections(geometry,tiles,height){
 const p=geometry.attributes.position;
 const {bins,segments}=index(tiles);
 const vectors=new Float32Array(p.count*2),slopes=new Float32Array(p.count);
 const contributions=[],indices=[],stations=[];
 const levelSum=new Float64Array(p.count),weights=new Float32Array(p.count);
 for(let k=0;k<p.count;k++){
  const x=p.getX(k),z=p.getZ(k);
  const list=bins.get(Math.floor(x/cell)+Math.floor(z/cell)*65536);
  if(!list)continue;
  const start=contributions.length;
  let sum=0,dx=0,dz=0,best=radius**2;
  for(const s of list){
   const t=clamp((x-s.u)*s.dx+(z-s.v)*s.dz,0,s.length);
   const d=(x-s.u-t*s.dx)**2+(z-s.v-t*s.dz)**2;
   if(d>=radius**2)continue;
   // Smooth tangent changes, but give a wider main channel more influence
   // than a short lateral tributary or a tiny segment at the same junction.
   best=Math.min(best,d);
   const w=s.width*Math.min(1,s.length/12)*(1-d/radius**2)**2/(36+d);
   sum+=w;dx+=s.dx*w;dz+=s.dz*w;
   indices.push(k,s.id);contributions.push(w);stations.push(t/s.length);
  }
  if(!sum)continue;
  for(let i=start;i<contributions.length;i++)contributions[i]/=sum;
  const scale=(1-smoothstep(best,24**2,radius**2))/Math.max(.5*sum,Math.hypot(dx,dz));
  vectors[k*2]=dx*scale;vectors[k*2+1]=dz*scale;
 }
 const pairs=bridge(geometry,vectors);
 geometry.dynamicFields=['flowDirection','riverSlope','waterClearance'];
 geometry.attributes.flowDirection=new Stream(vectors,2);
 const attr=new Stream(slopes,1);
 geometry.attributes.riverSlope=attr;
 const clearance=new Stream(new Float32Array(p.count),1);
 geometry.attributes.waterClearance=clearance;
 function refresh(sampleHeight){
  const profiles=segments.map(s=>profile(s,sampleHeight));
  slopes.fill(0);levelSum.fill(0);weights.fill(0);
  for(let i=0;i<contributions.length;i++){
   const k=indices[i*2],{grades,levels,n}=profiles[indices[i*2+1]];
   const t=stations[i]*n,j=Math.min(n-1,Math.floor(t)),weight=contributions[i];
   slopes[k]+=lerp(grades[j],grades[j+1],t-j)*weight;
   const level=lerp(levels[j],levels[j+1],t-j);
   if(Number.isFinite(level)){levelSum[k]+=level*weight;weights[k]+=weight;}
  }
  for(let i=0;i<pairs.length;i+=2)slopes[pairs[i]]=slopes[pairs[i+1]];
  attr.needsUpdate=true;
  // Keep high banks above the fitted water. Permit only a small rise above
  // a low cell and restore the original drape in unsupported locations.
  let changed=false;
  for(let i=0;i<p.count;i++){
   const local=sampleHeight(p.getX(i),p.getZ(i));
   if(!Number.isFinite(local))continue;
   const support=smoothstep(vectors[2*i]**2+vectors[2*i+1]**2,.04,.85);
   const centre=weights[i]?levelSum[i]/weights[i]:local;
   // Small terrain ripples can punch holes in an otherwise smooth surface.
   // Limit the correction to 18 cm and let larger banks emerge.
   const fitted=Math.min(local+.3,centre+clamp(local-centre-.125,0,.18));
   const water=lerp(local,fitted,support);
   const y=Math.fround(water+.21);
   clearance.array[i]=y-local;
   if(y!==p.getY(i)){p.setY(i,y);changed=true;}
  }
  clearance.needsUpdate=true;
  if(changed||!geometry.attributes.normal){
   p.needsUpdate=true;
   if(geometry.index)geometry.computeVertexNormals();
   geometry.computeBoundingSphere();
  }
 }
 if(height)refresh(height);
 return refresh;
}

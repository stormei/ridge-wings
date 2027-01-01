// Offline single-tree projection, run with one or more build roots (default public).
// Example: node scripts/forest-overdraw.mjs tmp/p1/te39 --fixed public
// --fixed applies the botanical shoot's material tag selector to all following roots.
// areaPx accumulates absolute triangle areas (both windings). visiblePx counts
// occupied pixels after the cutout test. overdraw is raster hits per occupied
// pixel. behindPct is the fraction of all raster hits that pass cutout but
// would fail depth in index order. depthPassPx counts surviving hits including
// those hidden by a later draw. All counts are per view, fractions pooled.
// No inter-tree occlusion, wind, LOD dissolve, or GPU early-Z assumption. LOD0
// uses trilinear CPU estimates of packed mask cutouts. LOD1 counts the entire
// hull before the view-dependent noise test. Bark is excluded at both levels.
// Report the new shoot mask separately to keep raw overlap comparable.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {inflateSync} from 'node:zlib';
import {execFileSync} from 'node:child_process';
import {decodeBotanical} from '../src/scenery/vegetation/botanical-models.js';

const clamp=(x,hi=1)=>Math.max(0,Math.min(hi,x));
function mips(bytes,n,stride,channel){
 assert.equal(bytes.length,n*n*stride);
 let field=new Float32Array(n*n);
 for(let i=0;i<field.length;i++)field[i]=bytes[i*stride+channel]/255;
 const levels=[field];
 while(n>1){
  const h=n/2,next=new Float32Array(h*h);
  for(let j=0;j<h;j++)for(let i=0;i<h;i++){
   const k=2*(j*n+i);
   next[j*h+i]=(field[k]+field[k+1]+field[k+n]+field[k+n+1])/4;
  }
  levels.push(next);
  field=next;n=h;
 }
 return levels;
}

function sample(maps,u,v,lod){
 const floor=Math.floor(lod);
 let sum=0;
 for(let i=0;i<2;i++){
  const n=1<<(maps.length-1-floor-i),f=maps[floor+i];
  const x=clamp(u*n-.5,n-1),y=clamp(v*n-.5,n-1);
  const a=Math.floor(x),b=Math.floor(y),c=Math.min(a+1,n-1),d=Math.min(b+1,n-1);
  const s=x-a,t=y-b;
  const row=(1-s)*f[b*n+a]+s*f[b*n+c];
  const next=(1-s)*f[d*n+a]+s*f[d*n+c];
  sum+=(row*(1-t)+next*t)*(i?lod-floor:1-(lod-floor));
 }
 return sum;
}

function measure(tree,kind,variant,level,angle,tilt,maps){
 const {position:p,part,uv}=tree.attributes,indices=tree.index.array;
 const height=level?64:256,size=height*2,diameter=[.40,.48,.54,.73,.65][kind];
 const x=[],y=[],depth=[],zBuffer=new Float32Array(size*size).fill(-Infinity);
 const c=Math.cos(angle),s=Math.sin(angle),a=Math.cos(tilt),b=Math.sin(tilt);
 for(let i=0;i<p.count;i++){
  const across=c*p.getX(i)+s*p.getZ(i),along=c*p.getZ(i)-s*p.getX(i),h=p.getY(i)-.5;
  x[i]=height*(1+diameter*across);
  y[i]=height*(1+h*a-diameter*along*b);
  depth[i]=h*b+diameter*along*a;
 }
 const photo=level&&kind<2&&part.array.some((tag,i)=>tag===2&&!Number.isInteger(uv.getX(i)));
 const result={primaryHits:0,primaryCut:0,shootHits:0,shootCut:0,views:1,triangles:0,areaPx:0,fragments:0,cutout:0,behind:0,visible:0};
 const seed=(variant+.5)/4;
 for(let i=0;i<indices.length;i+=3){
  const l=indices[i],m=indices[i+1],n=indices[i+2],tag=part.getX(l);
  if(tag<.5)continue;
  const dx=x[m]-x[l],dy=y[m]-y[l],ex=x[n]-x[l],ey=y[n]-y[l],det=dx*ey-dy*ex;
  result.triangles++;
  result.areaPx+=.5*Math.abs(det);
  if(Math.abs(det)<1e-9)continue;
  const left=Math.min(x[l],x[m],x[n]),right=Math.max(x[l],x[m],x[n]);
  const bottom=Math.min(y[l],y[m],y[n]),top=Math.max(y[l],y[m],y[n]);
  assert.ok(left>=0&&bottom>=0&&top<size&&right<size);
  const u=uv.getX(l),v=uv.getY(l);
  const du=uv.getX(m)-u,dv=uv.getY(m)-v,eu=uv.getX(n)-u,ev=uv.getY(n)-v;
  const primary=photo&&tag===2,scale=primary?2:1;
  const footprint=Math.max(Math.hypot(scale*(du*ey-eu*dy),dv*ey-ev*dy),Math.hypot(scale*(eu*dx-du*ex),ev*dx-dv*ex))/Math.abs(det);
  const lod=kind<2?Math.log2(1820/height):Math.log2(Math.max(1,256*Math.min(.04,footprint*2**-.65)));
  const mirror=maps.fixed?tag>1.02:(seed*31.77+tag*6.31)%1>.54;
  for(let j=Math.ceil(bottom-.5);j<=top-.5;j++)for(let k=Math.ceil(left-.5);k<=right-.5;k++){
   const r=k+.5-x[l],t=j+.5-y[l];
   const A=(r*ey-t*ex)/det,B=(dx*t-dy*r)/det;
   if(A<0||B<0||A+B>1)continue;
   result.fragments++;
   if(primary||level&&kind<2&&tag>=3){
    const across=scale*(u+A*du+B*eu-(primary?Math.round(u):.5)),t=v+A*dv+B*ev;
    const right=primary?Math.round(u)%2===1:tag>3.02;
    const su=right?.82-.32*(.78*across+.11-.13*t):.81+.36*(.83*across+.01+.05*t);
    const sv=right?.798-.346*(.105+.805*t):.395-.39*(.12+.70*t);
    const density=sample(maps.fir,su,sv,clamp(Math.log2(576*footprint)-.5,6));
    const smooth=x=>clamp(x)**2*(3-2*clamp(x));
    const wing=Math.abs(across),detail=smooth((height-18)/47);
    if(primary){
     result.primaryHits++;
     const arc=t*(1-t)*(right?.18:-.18);
     const leader=(1-smooth((Math.abs(across-arc)/(1-.55*t)-.009)/.035))*(1-smooth((t-.70)/.28));
     const rib=(1-smooth((Math.abs(t-wing*(across>0?1.24:1.16)-.95*wing*(.5-wing))-.006)/.019))*(1-smooth((wing-.43)/.12));
     if(Math.max(density,leader,rib)<.085+.07*detail)result.primaryCut++;
    }else{
     result.shootHits++;
     const spine=(1-smooth((wing-.012)/.052))*(1-smooth((t-.28)/.52));
     if(Math.max(density,spine)<.17+.06*detail)result.shootCut++;
    }
   }
   if(!level){
    const U=u+A*du+B*eu,V=v+A*dv+B*ev;
    let rejected;
    if(kind<2){
     const alpha=sample(maps.fir,mirror?.82-.32*(U-.5):.81+.36*(U-.5),mirror?.798-.346*V:.395-.39*V,lod);
     const f=clamp((height-65)/245);
     rejected=alpha<.145+.145*f*f*(3-2*f);
    }else{
     const f=clamp((Math.abs(U-.5)-.24)/.25);
     rejected=sample(maps.leaves,U,V,lod)<.283+.19*f*f*(3-2*f);
    }
    if(rejected){result.cutout++;continue;}
   }
   const z=(1-A-B)*depth[l]+A*depth[m]+B*depth[n],key=j*size+k;
   if(zBuffer[key]===-Infinity)result.visible++;
   if(z<=zBuffer[key])result.behind++;
   else zBuffer[key]=z;
  }
 }
 return result;
}

function summarize(rows){
 const sum={};
 for(const key of Object.keys(rows[0]))sum[key]=rows.reduce((s,row)=>s+row[key],0);
 const {fragments,cutout,behind,visible,views,triangles,areaPx}=sum;
 assert.ok(visible&&visible<=fragments-cutout-behind);
 return {views,primaryMaskRejectPct:sum.primaryHits?100*sum.primaryCut/sum.primaryHits:undefined,shootMaskRejectPct:sum.shootHits?100*sum.shootCut/sum.shootHits:undefined,triangles:triangles/views,areaPx:areaPx/views,visiblePx:visible/views,
  overdraw:fragments/visible,cutoutPct:100*cutout/fragments,behindPct:100*behind/fragments,
  depthPassPx:(fragments-cutout-behind)/views};
}

const roots=process.argv.slice(2);
let fixed=false;
if(!roots.length||roots.at(-1)==='--fixed')roots.push('public');
for(const root of roots){
 if(root==='--fixed'){fixed=true;continue;}
 const read=name=>inflateSync(readFileSync(join(root,'vegetation',name+'.bin')));
 const get=decodeBotanical(read('botanical-models'));
 const rgb=execFileSync('ffmpeg',['-v','error','-i',join(root,'textures/m79/fir-relief.jpg'),
  '-pix_fmt','rgb24','-f','rawvideo','-'],{maxBuffer:14e6});
 const maps={fixed,fir:mips(rgb,2048,3,0),leaves:mips(read('enlb-leaves'),256,4,1)};
 for(const level of [0,1]){
  const groups=[];
  for(let kind=0;kind<5;kind++){
   const views=[];
   for(let variant=0;variant<4;variant++)for(const tilt of [0,Math.PI/6])for(let i=0;i<4;i++)
    views.push(measure(get(kind,level,variant),kind,variant,level,i*Math.PI/4,tilt,maps));
   groups.push(views);
  }
  for(const [name,rows] of [['all',groups.flat()],['conifers',groups.slice(0,2).flat()],['broadleaf',groups.slice(2).flat()]]){
   console.log(JSON.stringify({root,fixed,level,name,...summarize(rows)},(_,v)=>typeof v==='number'?+v.toFixed(3):v));
  }
 }
}

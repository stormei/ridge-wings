import * as T from 'three';
import {isBjorliApronArea} from './bjorli/bjorli-apron-height.js';
import {isBjorliRunwayRoute} from './bjorli/bjorli-airfield-surfaces.js';

export function roadsEnabled(){
 const q=new URLSearchParams(globalThis.location?.search);
 return ['terrainstream','scenery23','scenery25'].every(k=>q.get(k)!=='0');
}

// Road records carry endpoints, width, surface, chainage, signed speed
// (negative for one-way), route seed, end mitres and optional span data.
export function deckHeight([x,z,u,v,start,length],station,ground){
 const t=T.MathUtils.clamp((station-start)/length,0,1);
 const a=ground(x,z),b=ground(u,v);
 if(a==null||b==null)return null;
 return a+(b-a)*t+4*t*(1-t)*Math.min(5,length*.042);
}

function geometry(positions,indices,name,values,size){
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 g.setAttribute(name,new T.Float32BufferAttribute(values,size));
 g.setIndex(indices);
 return g;
}

export function roadNetwork(roads,bridgeEnds=null){
 const joins=new Set();
 const positions=[],uv=[],indices=[],spans=[],lanes=[];
 const abutments=new Set();
 for(const r of roads)if(r[11]){
  const [x,z,u,v]=r[11];
  abutments.add(x+','+z);abutments.add(u+','+v);
 }
 const concrete=[],colors=[],faces=[],supports=[];
 const steel=new T.Color(0x929a9a),cement=new T.Color(0x847f76);
 // Reference the actual carriageway vertices for all deck components.
 function quad(a,b,c,d,color){
  const i=concrete.length/3;
  for(const [point,lift,inset] of [a,b,c,d]){
   const x=T.MathUtils.lerp(positions[3*point],positions[3*(point^1)],inset);
   const z=T.MathUtils.lerp(positions[3*point+2],positions[3*(point^1)+2],inset);
   concrete.push(x,0,z);supports.push(point,lift);
   colors.push(color.r,color.g,color.b);
  }
  faces.push(i,i+1,i+2,i,i+2,i+3);
 }
 for(const road of roads){
  const [x,z,u,v,width,style,station,speed,seed,entry,exit,deck]=road;
  const length=Math.hypot(u-x,v-z);
  if(length<.01||isBjorliRunwayRoute(road))continue;
  const dx=(u-x)/length,dz=(v-z)/length;
  const apron=Math.hypot(x-230,z-233)<210;
  const start=bridgeEnds?.get(x+','+z),end=bridgeEnds?.get(u+','+v);
  const approach=start||end||abutments.has(x+','+z)||abutments.has(u+','+v);
  const n=Math.ceil(length/(apron||approach?2:deck?4:6)),first=positions.length/3;
  for(let i=0;i<=n;i++){
   const t=i/n,s=station+t*length;
   const cx=x+t*(u-x),cz=z+t*(v-z);
   const m=i===0?entry:i===n?-exit:0;
   const k=positions.length/3;
   // The same cross-section and level at the last approach vertex and
   // first deck vertex prevent gaps on skewed or steep banks.
   const join=i===0?start:i===n?end:null;
   if(join)joins.add(k);
   for(const side of [-1,1]){
    const w=side*width*.5;
    if(join){
     const sign=side*(join[1]*dx-join[0]*dz>0?1:-1);
     positions.push(cx+sign*join[0],0,cz+sign*join[1]);
    }else positions.push(cx+w*(-dz+m*dx),0,cz+w*(dx+m*dz));
    uv.push(s,style*2+side*.999);
   }
   if(!i||apron&&isBjorliApronArea(cx-dx*length/n/2,cz-dz*length/n/2))continue;
   indices.push(k-2,k-1,k,k-1,k+1,k);
   if(!deck)continue;
   for(const side of [0,1]){
    const a=k-2+side,b=k+side;
    for(const [lo,hi,color] of [[-.78,.12,cement],[.66,.83,steel],[.97,1.05,steel]]){
     quad([a,lo,0],[b,lo,0],[b,hi,0],[a,hi,0],color);
    }
    quad([b,.09,0],[b,1.05,0],[b,1.05,.15/width],[b,.09,.15/width],steel);
   }
   quad([k-2,-.78,0],[k,-.78,0],[k+1,-.78,0],[k-1,-.78,0],cement);
   const offset=s-deck[4];
   if(offset>10&&offset<deck[5]-10&&offset%32<length/n){
    quad([k,-.76,.2],[k,-60,.2],[k+1,-60,.2],[k+1,-.76,.2],cement);
   }
  }
  if(deck)spans.push({first,n,deck});
  if(speed)lanes.push({first,n,station,speed,seed,length,width,x,z});
 }
 const surface=geometry(positions,indices,'uv',uv,2);
 const structures=faces.length?geometry(concrete,faces,'color',colors,3):null;
 function refresh(g){
  g.attributes.position.needsUpdate=true;
  g.computeVertexNormals();g.computeBoundingSphere();
 }
 function align(ground){
  const p=surface.attributes.position;
  let changed=!surface.attributes.normal;
  function set(i,value){
   if(p.getY(i)!==Math.fround(value)){p.setY(i,value);changed=true;}
  }
  let span=0;
  // Sample both shoulders and the centre. Clamp the crossfall near the
  // abutments and let the span clear any bank higher than the deck chord.

  for(let i=0;i<p.count;i+=2){
   const x=p.getX(i),z=p.getZ(i),u=p.getX(i+1),v=p.getZ(i+1);
   const crossing=spans[span];
   if(crossing&&i===crossing.first+2*crossing.n)span++;
   const a=ground(x,z),b=ground(u,v);
   if(a==null||b==null)continue;
   const mid=ground((x+u)/2,(z+v)/2)??(a+b)/2;
   const floor=Math.max(mid,(a+b)/2);
   if(joins.has(i)){
    const y=Math.max(a,b,mid)+.24;
    set(i,y);set(i+1,y);
   }else if(crossing&&i>=crossing.first){
    const deck=deckHeight(crossing.deck,uv[i*2],ground);
    const y=Math.max(a,b,mid,deck??mid)+.24;
    set(i,y);set(i+1,y);

   }else{
    const lift=floor-(a+b)/2+.24;
    set(i,a+lift);set(i+1,b+lift);
   }
  }
  if(!changed)return;
  refresh(surface);
  if(structures){
   const q=structures.attributes.position;
   for(let i=0;i<q.count;i++){
    const base=p.getY(supports[2*i]),lift=supports[2*i+1];
    q.setY(i,lift===-60?Math.min(base-1,(ground(q.getX(i),q.getZ(i))??base-60)-3):base+lift);
   }
   refresh(structures);
  }
 }
 return {surface,structures,align,lanes,bridges:spans.length};
}

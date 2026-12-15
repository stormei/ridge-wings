import * as T from 'three';
// Only the large checklist cards: small labels retain their original faces.
// Two-segment rounded corners, 0.55 mm laminate plate, open mounting back.
export function buildArcusProminentPlacards(source){
 const p=source.attributes.position,n=source.attributes.normal,f=source.attributes.arcusPlacardFrame,ix=source.index,at=i=>ix?ix.getX(i):i;
 const attrs=Object.fromEntries(Object.entries(source.attributes).map(([k,a])=>[k,{size:a.itemSize,data:[]}]));attrs.arcusPlacardProfile={size:1,data:[]};
 const push=(values,profile)=>{for(const[k,a]of Object.entries(attrs))a.data.push(...(k==='arcusPlacardProfile'?[profile]:values[k]));};
 const vertex=i=>Object.fromEntries(Object.entries(source.attributes).map(([k,a])=>[k,Array.from({length:a.itemSize},(_,c)=>a.array[i*a.itemSize+c])]));
 const large=new Map();
 for(let j=0;j<(ix?.count??p.count);j+=3){const ids=[at(j),at(j+1),at(j+2)],a=ids[0];
  if(f.getZ(a)>.10&&f.getW(a)>.02){const no=new T.Vector3().fromBufferAttribute(n,a).normalize(),axisV=new T.Vector3().crossVectors(no,new T.Vector3(1,0,0)),origin=new T.Vector3().fromBufferAttribute(p,a).addScaledVector(new T.Vector3(1,0,0),-f.getX(a)).addScaledVector(axisV,-f.getY(a));const key=origin.toArray().map(x=>x.toFixed(5)).join(',');if(!large.has(key))large.set(key,new Set());for(const i of ids)large.get(key).add(i);}
  else for(const i of ids)push(vertex(i),0);
 }
 // These cards are XY-aligned in the authored host coordinates. A per-card
 // affine UV frame keeps every character at the original physical scale.
 for(const set of large.values()){
  const ids=[...set],a=ids[0],normal=new T.Vector3().fromBufferAttribute(n,a).normalize(),u=new T.Vector3(1,0,0),v=new T.Vector3().crossVectors(normal,u),w=f.getZ(a),h=f.getW(a),origin=new T.Vector3().fromBufferAttribute(p,a).addScaledVector(u,-f.getX(a)).addScaledVector(v,-f.getY(a));
  let triple;for(let j=1;j<ids.length&&!triple;j++)for(let k=j+1;k<ids.length;k++){const b=ids[j],c=ids[k],det=(f.getX(b)-f.getX(a))*(f.getY(c)-f.getY(a))-(f.getY(b)-f.getY(a))*(f.getX(c)-f.getX(a));if(Math.abs(det)>1e-9){triple=[b,c,det];break;}}
  if(!triple)throw Error('Arcus checklist has no planar UV frame');const[b,c,det]=triple;
  const make=(x,y,z,sideNormal=normal)=>{const dx=x-f.getX(a),dy=y-f.getY(a),wb=(dx*(f.getY(c)-f.getY(a))-dy*(f.getX(c)-f.getX(a)))/det,wc=((f.getX(b)-f.getX(a))*dy-(f.getY(b)-f.getY(a))*dx)/det,wa=1-wb-wc,values={};
   for(const[k,attr]of Object.entries(source.attributes))values[k]=Array.from({length:attr.itemSize},(_,j)=>wa*attr.array[a*attr.itemSize+j]+wb*attr.array[b*attr.itemSize+j]+wc*attr.array[c*attr.itemSize+j]);
   values.position=origin.clone().addScaledVector(u,x).addScaledVector(v,y).addScaledVector(normal,z).toArray();values.normal=sideNormal.toArray();values.arcusPlacardFrame=[x,y,w,h];return values;};
  const r=.0008,outline=[];for(const[cx,cy,start]of[[w-r,r,-90],[w-r,h-r,0],[r,h-r,90],[r,r,180]])for(let j=0;j<=2;j++){const a=(start+j*45)*Math.PI/180;outline.push([cx+r*Math.cos(a),cy+r*Math.sin(a)]);}
  for(let j=1;j<outline.length-1;j++)for(const point of[outline[0],outline[j],outline[j+1]])push(make(...point,.00055),.5);
  for(let j=0;j<outline.length;j++){const q=outline[j],t=outline[(j+1)%outline.length],edge=u.clone().multiplyScalar(t[0]-q[0]).addScaledVector(v,t[1]-q[1]),out=new T.Vector3().crossVectors(edge,normal).normalize();
   for(const point of[[...q,.00004],[...t,.00004],[...t,.00055],[...q,.00004],[...t,.00055],[...q,.00055]])push(make(...point,out),1);
  }
 }
 const result=new T.BufferGeometry();for(const[k,a]of Object.entries(attrs))result.setAttribute(k,new T.Float32BufferAttribute(a.data,a.size));result.computeBoundingBox();result.computeBoundingSphere();return result;
}

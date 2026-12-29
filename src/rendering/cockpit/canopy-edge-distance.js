import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Clamp} from '@babylonjs/core/Maths/math.scalar.functions.js';
import {FlightStream} from '../../aircraft/flight-geometry.js';

// Distance to real open shell boundaries, not texture-atlas seams. Computed
// once at load time; runtime shading adds no geometry or rendering passes.
export function addCanopyEdgeDistance(geometry){
 if(geometry.attributes.canopyEdgeDistance)return;
 const position=geometry.attributes.position,index=geometry.index,edges=new Map();
 const point=i=>new Vector3(position.getX(i),position.getY(i),position.getZ(i));
 const key=p=>p.asArray().map(v=>Math.round(v*1e5)).join(',');
 for(let i=0;i<(index?.count??position.count);i+=3){
  const points=[0,1,2].map(j=>point(index?index.getX(i+j):i+j));
  for(let j=0;j<3;j++){
   const a=points[j],b=points[(j+1)%3],id=[key(a),key(b)].sort().join('|');
   const existing=edges.get(id);
   if(existing)existing.count++;else edges.set(id,{a,b,count:1});
  }
 }
 const boundaries=[...edges.values()].filter(e=>e.count===1);
 const values=new Float32Array(position.count),delta=new Vector3(),offset=new Vector3(),nearest=new Vector3();
 for(let i=0;i<position.count;i++){
  const p=point(i);let distance=1;
  for(const {a,b}of boundaries){
   b.subtractToRef(a,delta);p.subtractToRef(a,offset);const length2=delta.lengthSquared();
   const t=length2?Clamp(Vector3.Dot(offset,delta)/length2,0,1):0;
   Vector3.LerpToRef(a,b,t,nearest);distance=Math.min(distance,Vector3.Distance(p,nearest));
  }
  values[i]=distance;
 }
 geometry.setAttribute('canopyEdgeDistance',new FlightStream(values,1));
}

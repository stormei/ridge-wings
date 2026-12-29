import {sillGeometry} from '../arcus/arcus-geometry.js';
import {readPoint} from '../arcus/arcus-geometry.js';
import {FlightStream,FlightGeometry} from '../flight-geometry.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {reshapeArcusPaddedRim} from './arcus-rim-geometry.js';


const name=o=>o.userData.simulator_node_name??o.parent?.userData.simulator_node_name??o.name;
const empty=source=>{const g=new FlightGeometry({},null);for(const[k,a]of Object.entries(source.attributes))g.setAttribute(k,new FlightStream(new Float32Array(0),a.itemSize));return g;};
export function buildArcusLiningShell(source){
 const attrs=source.attributes,p=attrs.position,ix=source.index,keys=Object.keys(attrs),output=Object.fromEntries(keys.map(k=>[k,[]])),edges=new Map();let returnEdges=0;
 const vertex=i=>Object.fromEntries(keys.map(k=>[k,Array.from({length:attrs[k].itemSize},(_,j)=>attrs[k].getComponent(i,j))]));
 const interpolate=(a,b,t)=>Object.fromEntries(keys.map(k=>[k,a[k].map((v,i)=>v+(b[k][i]-v)*t)]));
 const split=(poly,y)=>{const above=[],below=[];for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length],da=a.position[1]-y,db=b.position[1]-y;if(da>=0)above.push(a);if(da<=0)below.push(a);if(da*db<0){const v=interpolate(a,b,-da/(db-da));above.push(v);below.push(v);}}return[above,below].filter(p=>p.length>=3);};
 const deformed=v=>{const data=Object.fromEntries(keys.map(k=>[k,[...v[k]]])),point=Vector3.FromArray(v.position),n=Vector3.FromArray(v.normal).normalize(),distance=point.y+.11,h=.0015*Math.max(0,1-Math.abs(distance)/.006);point.addInPlace(n.scale(h));data.position=point.asArray();data.normal=n.asArray();return data;};
 const emit=(a,b,c,slope=0)=>{for(const original of[a,b,c]){const v=deformed(original);if(slope){const n=Vector3.FromArray(v.normal),tangent=new Vector3(0,1,0).addInPlace(n.scale(-n.y));n.addInPlace(tangent.scale(-slope)).normalize();v.normal=n.asArray();}for(const k of keys)output[k].push(...v[k]);}};
 const key=i=>[p.getX(i),p.getY(i),p.getZ(i)].map(v=>Math.round(v*1e6)).join(',');
 for(let i=0;i<(ix?.count??p.count);i+=3){const ids=[0,1,2].map(j=>ix?ix.getX(i+j):i+j);let polygons=[ids.map(vertex)];
  for(const y of[-.116,-.11,-.104])polygons=polygons.flatMap(poly=>split(poly,y));
  for(const poly of polygons){const y=poly.reduce((sum,v)=>sum+v.position[1],0)/poly.length,slope=y>-.116&&y<-.11?.25:y>-.11&&y<-.104?-.25:0;for(let j=1;j<poly.length-1;j++)emit(poly[0],poly[j],poly[j+1],slope);}
  for(let j=0;j<3;j++){const a=ids[j],b=ids[(j+1)%3],ka=key(a),kb=key(b),k=ka<kb?ka+'|'+kb:kb+'|'+ka;if(edges.has(k))edges.get(k).count++;else edges.set(k,{a,b,count:1});}
 }
 // Real 1.6 mm return on the exposed middle upper edges. The seated outline
 // stays in place; the return goes toward the existing outer-shell cavity.
 for(const e of edges.values())if(e.count===1){const y=(p.getY(e.a)+p.getY(e.b))/2,z=(p.getZ(e.a)+p.getZ(e.b))/2;if(y<=-.05||z<=1||z>=2.9)continue;
  const a=vertex(e.a),b=vertex(e.b),c=vertex(e.b),d=vertex(e.a),pa=Vector3.FromArray(a.position),pb=Vector3.FromArray(b.position),na=Vector3.FromArray(a.normal).normalize(),nb=Vector3.FromArray(b.normal).normalize();
  c.position=pb.clone().addInPlace(nb.scale(.0016)).asArray();d.position=pa.clone().addInPlace(na.scale(.0016)).asArray();const side=pb.subtract(pa).cross(na).normalize().asArray();for(const v of[a,b,c,d])v.normal=[...side];
  // Return vertices sit away from the seam and retain the source UVs.
  for(const tri of[[a,b,c],[a,c,d]])for(const v of tri)for(const k of keys)output[k].push(...v[k]);returnEdges++;
 }
 const geometry=new FlightGeometry({},null);for(const k of keys)geometry.setAttribute(k,new FlightStream(new Float32Array(output[k]),attrs[k].itemSize));geometry.computeBoundingBox();geometry.computeBoundingSphere();return{geometry,returnEdges};
}
export function refineArcusInteriorShell(mesh){
 const n=name(mesh),source=mesh.geometry;
 if(mesh.userData.arcusInstrumentRole==='retired-slots'||n==='BATCH | CANOPY_HINGE | Arcus | safety red'){
  mesh.geometry=empty(source);mesh.visible=false;mesh.userData.arcusShellRole='retired';return true;
 }
 if(n==='COCKPIT_TUB'){
  const result=buildArcusLiningShell(source);mesh.geometry=result.geometry;mesh.userData.arcusShellRole='lining';mesh.material.userData.arcusModeledLining=true;mesh.userData.arcusShellReturns=result.returnEdges;return true;
 }
 if(/^(FRONT|REAR) \| Nextel panel coaming$/.test(n)){
  // Same authored topology, with photo-guided crown/bend/end shaping.
  const geometry=reshapeArcusPaddedRim(source);
  geometry.computeBoundingBox();geometry.computeBoundingSphere();mesh.geometry=geometry;mesh.userData.arcusShellRole='panel-coaming';return true;
 }
 if(/^COCKPIT_COAMING_[LR]$/.test(n)){
  const result=sillGeometry(source);source.computeBoundingBox();result.computeBoundingBox();
  if(Vector3.Distance(result.boundingBox.min,source.boundingBox.min)>.0005||Vector3.Distance(result.boundingBox.max,source.boundingBox.max)>.0005){result.dispose();throw Error('Arcus sill simplification exceeds outline tolerance');}
  result.computeBoundingSphere();mesh.geometry=result;mesh.userData.arcusShellRole='sill';return true;
 }
 return false;
}

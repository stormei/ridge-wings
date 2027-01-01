import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {plantGeometry} from '../src/scenery/vegetation/species.js';

const model=(kind,level,form,regional)=>plantGeometry(kind,level,form,
 true,true,true,true,true,true,true,true,true,true,regional);

// Orthographic binary coverage in a fixed 1.6-crown-diameter window.
// This detects coverage jumps in geometry only. Leaves in the flight
// shader have additional clipping, wind and instance-dependent offsets.
function projected(mesh,angle){
 const size=96,mask=new Uint8Array(size*size);
 const {position:p,part}=mesh.attributes;
 const x=[],y=[],indices=mesh.index.array;
 for(let i=0;i<p.count;i++){
  x.push(size*(.5+(p.getX(i)*Math.cos(angle)+p.getZ(i)*Math.sin(angle))/1.6));
  y.push(size*p.getY(i));
 }
 for(let i=0;i<indices.length;i+=3){
  const a=indices[i],b=indices[i+1],c=indices[i+2];
  if(part.getX(a)<.5)continue;
  const bx=x[b]-x[a],cx=x[c]-x[a],by=y[b]-y[a],cy=y[c]-y[a],det=bx*cy-cx*by;
  if(!det)continue;
  const left=Math.max(0,Math.floor(Math.min(x[a],x[b],x[c])));
  const top=Math.max(0,Math.floor(Math.min(y[a],y[b],y[c])));
  const right=Math.min(size,Math.max(x[a],x[b],x[c]));
  const bottom=Math.min(size,Math.max(y[a],y[b],y[c]));
  for(let j=top;j<bottom;j++)for(let k=left;k<right;k++){
   const s=k+.5-x[a],t=j+.5-y[a],v=(s*cy-t*cx)/det,u=(t*bx-s*by)/det;
   if(v>=0&&u>=0&&v+u<=1)mask[j*size+k]=1;
  }
 }
 return mask.reduce((sum,n)=>sum+n,0)/mask.length;
}

test('M6 foliage retains side coverage and the existing per-template geometry budget',()=>{
 for(let kind=0;kind<5;kind++)for(const level of [0,1]){
  const count=level?8:kind<3?4:3;
  const coverage=[0,0];
  for(let form=0;form<count;form++){
   const baseline=model(kind,level,form,false),tree=model(kind,level,form,true);
   assert.ok(tree.index.count<baseline.index.count);
   assert.ok(tree.attributes.position.count<=baseline.attributes.position.count);
   assert.equal(tree.boundingBox.min.y,baseline.boundingBox.min.y);
   assert.ok(tree.boundingBox.max.y>=.99&&tree.boundingBox.max.y<=1.036);
   for(const attribute of Object.values(tree.attributes))assert.ok(attribute.array.every(Number.isFinite));
   assert.ok(tree.index.array.every(i=>i<tree.attributes.position.count));
   assert.deepEqual(tree.attributes.position.array,model(kind,level,form,true).attributes.position.array);
   for(let i=0;i<4;i++){
    coverage[0]+=projected(baseline,i*Math.PI/4);
    coverage[1]+=projected(tree,i*Math.PI/4);
   }
  }
  assert.ok(Math.abs(coverage[1]/coverage[0]-1)<.09,JSON.stringify({kind,level,coverage}));
 }
});

test('all M6 mid crown clusters are closed, outward and independently deformable',()=>{
 for(let kind=0;kind<5;kind++)for(let form=0;form<8;form++){
  const tree=model(kind,1,form,true);
  const {position,uv,part}=tree.attributes;
  const edges=new Map(),volumes=new Map(),ids=tree.index.array;
  for(let i=0;i<ids.length;i+=3){
   const tri=ids.subarray(i,i+3);
   if(part.getX(tri[0])!==2)continue;
   const group=uv.getX(tri[0]);
   const [a,b,c]=Array.from(tri,n=>Vector3.FromArray(position.array,n*3));
   const normal=b.subtract(a).cross(c.subtract(a));
   assert.ok(normal.lengthSquared()>1e-12);
   volumes.set(group,(volumes.get(group)||0)+normal.dot(a));
   for(let j=0;j<3;j++){
    const u=tri[j],v=tri[(j+1)%3];
    assert.equal(uv.getX(u),group);
    const key=Math.min(u,v)*position.count+Math.max(u,v);
    const edge=edges.get(key)??{balance:0,count:0};
    edge.balance+=u<v?1:-1;
    edge.count++;
    edges.set(key,edge);
   }
  }
  assert.ok(volumes.size>=5);
  for(const volume of volumes.values())assert.ok(volume>0);
  for(const edge of edges.values())assert.deepEqual(edge,{balance:0,count:2});
 }
});

test('M6 terminal shoots have distinct folded faces and stable leaf atlas IDs',()=>{
 for(let kind=0;kind<5;kind++){
  const tree=model(kind,0,0,true),{position,normal,part,uv}=tree.attributes;
  let pairs=0;
  const point=i=>Vector3.FromArray(position.array,i*3);
  for(let i=0;i<position.count;){
   if(part.getX(i)<1){i++;continue;}
   const start=i;
   while(i<position.count&&part.getX(i)>=1)i++;
   if(i-start!==12)continue;
   pairs++;
   for(const j of [start,start+6]){
    for(let k=j;k<j+6;k++){
     assert.equal(part.getX(k),part.getX(j));
     assert.equal(uv.getX(k),(k-j)%3*.5);
     assert.equal(uv.getY(k),k<j+3?0:1);
     assert.ok(Math.abs(Vector3.FromArray(normal.array,k*3).length()-1)<1e-5);
    }
    const mid=Vector3.Lerp(point(j),point(j+2),.5);
    assert.ok(Vector3.Distance(mid,point(j+1))>.00001);
   }
   assert.ok(Vector3.Distance(point(start+4),point(start+10))>.0001);
  }
  assert.ok(pairs>100);
 }
});
